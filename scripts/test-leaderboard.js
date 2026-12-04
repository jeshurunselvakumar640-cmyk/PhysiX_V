import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { setMockFirebaseAdmin, _resetAdminStateForTesting } from "../server/firebase-admin.js";
import { requireFirebaseAuth } from "../server/middleware/firebaseAuth.js";
import telemetryRouter from "../server/routes/telemetry.js";
import { getKolkataWeekInfo } from "../server/services/leaderboardTime.js";
import {
  AUTHORITATIVE_CHALLENGE_XP,
  AUTHORITATIVE_MILESTONE_REWARDS,
  resolveAuthoritativeXpEvent,
  calculateLevelFromXp,
  sanitizeDisplayName,
  syncProfileAndGlobal,
  processXpEvent,
  syncExperimentCompletion,
  syncQuizSubmission,
  fetchLeaderboard,
  getUserRankLookup,
  claimWeeklyChampionReward
} from "../server/services/leaderboardEngine.js";
import { QUIZ_DATA, getQuizBank, calculateQuizXpReward } from "../src/quiz-data.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

/**
 * Lightweight In-Memory Firestore Admin Mock supporting collections, subcollections,
 * composite where/orderBy/limit/startAfter, count(), and atomic runTransaction().
 */
function createMockFirestore() {
  const store = new Map(); // path -> object

  function getDocData(docPath) {
    return store.has(docPath) ? structuredClone(store.get(docPath)) : undefined;
  }

  function resolveFieldVal(existing, incoming) {
    if (incoming && typeof incoming === "object" && incoming.constructor?.name === "ServerTimestampTransform") {
      return Date.now();
    }
    return incoming;
  }

  function sanitizeWriteObj(existing, data) {
    const out = {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        // Handle Firestore FieldValue sentinel reliably via string tag / constructor
        const ctorName = v.constructor?.name || "";
        if (ctorName.includes("ServerTimestamp") || v._methodName === "serverTimestamp") {
          out[k] = Date.now();
        } else {
          out[k] = sanitizeWriteObj(existing?.[k], v);
        }
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  function makeSnap(docPath) {
    const exists = store.has(docPath);
    const dataObj = exists ? getDocData(docPath) : undefined;
    const parts = docPath.split("/");
    return {
      id: parts[parts.length - 1],
      exists,
      ref: makeDocRef(docPath),
      data: () => (exists ? structuredClone(dataObj) : undefined)
    };
  }

  function makeDocRef(docPath) {
    const parts = docPath.split("/");
    return {
      id: parts[parts.length - 1],
      path: docPath,
      collection: (subName) => makeCollRef(`${docPath}/${subName}`),
      get: async () => makeSnap(docPath),
      set: async (data, opts = {}) => {
        const clean = sanitizeWriteObj(getDocData(docPath), data);
        if (opts.merge && store.has(docPath)) {
          store.set(docPath, { ...getDocData(docPath), ...clean });
        } else {
          store.set(docPath, clean);
        }
      },
      update: async (data) => {
        const cur = getDocData(docPath) || {};
        store.set(docPath, { ...cur, ...sanitizeWriteObj(cur, data) });
      }
    };
  }

  function makeCollRef(collPath) {
    const filters = [];
    const orders = [];
    let limitNum = null;
    let startAfterDoc = null;

    function buildQueryObj(st = { filters: [], orders: [], limitNum: null, startAfterDoc: null }) {
      const executeDocs = () => {
        const prefix = `${collPath}/`;
        const matched = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes("/")) continue; // direct children only
          matched.push({ id: rest, data: structuredClone(v), path: k });
        }

        let res = matched.filter(({ data }) => {
          return st.filters.every(({ field, op, val }) => {
            const dv = data[field];
            if (op === "==") return dv === val;
            if (op === ">") return Number(dv || 0) > Number(val || 0);
            if (op === "<") return Number(dv || 0) < Number(val || 0);
            return true;
          });
        });

        if (st.orders.length > 0) {
          res.sort((a, b) => {
            for (const { field, dir } of st.orders) {
              const av = a.data[field];
              const bv = b.data[field];
              let cmp = 0;
              if (typeof av === "string" || typeof bv === "string") {
                cmp = String(av || "").localeCompare(String(bv || ""));
              } else {
                cmp = (Number(av) || 0) - (Number(bv) || 0);
              }
              if (cmp !== 0) return dir === "desc" ? -cmp : cmp;
            }
            return 0;
          });
        }

        if (st.startAfterDoc) {
          const idx = res.findIndex((item) => item.id === st.startAfterDoc.id);
          if (idx >= 0) res = res.slice(idx + 1);
        }
        if (st.limitNum !== null) {
          res = res.slice(0, st.limitNum);
        }
        return res;
      };

      const qApi = {
        doc: (id) => makeDocRef(`${collPath}/${id}`),
        where: (field, op, val) => buildQueryObj({ ...st, filters: [...st.filters, { field, op, val }] }),
        orderBy: (field, dir = "asc") => buildQueryObj({ ...st, orders: [...st.orders, { field, dir }] }),
        limit: (n) => buildQueryObj({ ...st, limitNum: n }),
        startAfter: (snap) => buildQueryObj({ ...st, startAfterDoc: snap }),
        count: () => ({
          get: async () => ({
            data: () => ({ count: executeDocs().length })
          })
        }),
        get: async () => {
          const items = executeDocs();
          const docs = items.map((item) => makeSnap(item.path));
          return {
            empty: docs.length === 0,
            size: docs.length,
            docs,
            forEach: (cb) => docs.forEach(cb)
          };
        }
      };
      return qApi;
    }

    return buildQueryObj({ filters, orders, limitNum, startAfterDoc });
  }

  return {
    _rawStore: store,
    collection: (name) => makeCollRef(name),
    runTransaction: async (fn) => {
      const pendingOps = [];
      const tx = {
        get: async (ref) => makeSnap(ref.path),
        set: (ref, data, opts = {}) => pendingOps.push({ type: "set", ref, data, opts }),
        update: (ref, data) => pendingOps.push({ type: "update", ref, data })
      };
      const out = await fn(tx);
      for (const op of pendingOps) {
        if (op.type === "set") await op.ref.set(op.data, op.opts);
        else if (op.type === "update") await op.ref.update(op.data);
      }
      return out;
    }
  };
}

describe("PhysiX Independent Leaderboard Engine", () => {
  let db;

  beforeEach(() => {
    _resetAdminStateForTesting();
    db = createMockFirestore();
  });

  test("GLOBAL: Deterministic tie-breaking (XP desc -> earliest xpReachedAt -> userId asc) & pagination", async () => {
    await db.collection("users").doc("uid-b").set({ name: "Bob", email: "bob@secret.edu", totalXP: 1500, badges: ["b1"] });
    await db.collection("users").doc("uid-a").set({ name: "Alice@gmail.com", totalXP: 1500, badges: ["b1", "b2"] });
    await db.collection("users").doc("uid-c").set({ name: "Charlie", totalXP: 3200, badges: ["b1", "b2", "b3"] });

    // Seed Bob earlier than Alice at exact same 1500 XP
    await db.collection("leaderboard_global").doc("uid-b").set({
      userId: "uid-b",
      displayName: "Bob",
      totalXP: 1500,
      level: 2,
      badgesCount: 1,
      xpReachedAt: 1000
    });
    await db.collection("leaderboard_global").doc("uid-a").set({
      userId: "uid-a",
      displayName: sanitizeDisplayName("Alice@gmail.com"),
      totalXP: 1500,
      level: 2,
      badgesCount: 2,
      xpReachedAt: 2000
    });
    await syncProfileAndGlobal("uid-c", {}, db);

    const page1 = await fetchLeaderboard("global", { limit: 2, uid: "uid-a" }, db);
    assert.strictEqual(page1.entries.length, 2);
    assert.strictEqual(page1.entries[0].userId, "uid-c"); // Highest XP
    assert.strictEqual(page1.entries[1].userId, "uid-b"); // Tie broken by earlier xpReachedAt
    assert.strictEqual(page1.pagination.hasMore, true);
    assert.ok(page1.pagination.nextCursor);

    // Ensure PII like emails are never exposed
    assert.strictEqual(page1.entries.some((e) => JSON.stringify(e).includes("@secret.edu")), false);

    // Paginate via startAfter cursor
    const page2 = await fetchLeaderboard("global", {
      limit: 2,
      cursor: page1.pagination.nextCursor,
      offset: page1.pagination.nextOffset
    }, db);
    assert.strictEqual(page2.entries.length, 1);
    assert.strictEqual(page2.entries[0].userId, "uid-a");
    assert.strictEqual(page2.entries[0].rank, 3);
    assert.strictEqual(page2.entries[0].displayName, "Alice"); // Email stripped cleanly

    // Rank lookup & XP to overtake
    assert.strictEqual(page1.myRanking.rank, 3);
    assert.strictEqual(calculateLevelFromXp(3200), 3);
  });

  test("WEEKLY: Uses Asia/Kolkata Monday rollover, preserves historical weeks & does not copy totalXP", async () => {
    // Sunday 2026-12-06 23:55:00 IST == 2026-12-06T18:25:00.000Z
    const sundayIstMs = Date.parse("2026-12-06T18:25:00.000Z");
    // Monday 2026-12-07 00:05:00 IST == 2026-12-06T18:35:00.000Z
    const mondayIstMs = Date.parse("2026-12-06T18:35:00.000Z");

    const sunInfo = getKolkataWeekInfo(sundayIstMs);
    const monInfo = getKolkataWeekInfo(mondayIstMs);
    assert.notStrictEqual(sunInfo.weekId, monInfo.weekId);
    assert.strictEqual(monInfo.previousWeekId, sunInfo.weekId);

    // User already has 5000 lifetime totalXP and authoritative completed challenges
    await db.collection("users").doc("uid-w1").set({
      name: "Priya",
      totalXP: 5000,
      badges: ["a"],
      completedChallenges: ["optical.rapidCalib", "projectile.apex", "projectile.target"]
    });

    // Sunday XP event (server awards canonical 125 XP for optical.rapidCalib) lands in Sunday's week
    const evSun = await processXpEvent("uid-w1", {
      eventId: "ch_optical.rapidCalib",
      eventType: "challenge",
      challengeId: "optical.rapidCalib"
    }, db, sundayIstMs);
    assert.strictEqual(evSun.weekId, sunInfo.weekId);
    assert.strictEqual(evSun.weeklyXP, 125); // NOT 5000!
    assert.strictEqual(evSun.totalXP, 5000);

    // Duplicate eventId OR tampered alias eventId for same challenge MUST NOT double count
    const evSunDup = await processXpEvent("uid-w1", {
      eventId: "ch_optical.rapidCalib",
      eventType: "challenge"
    }, db, sundayIstMs);
    assert.strictEqual(evSunDup.duplicate, true);
    assert.strictEqual(evSunDup.weeklyXP, 125);

    const evSunSpoofedId = await processXpEvent("uid-w1", {
      eventId: "ch_optical.rapidCalib_replay_2",
      eventType: "challenge",
      challengeId: "optical.rapidCalib"
    }, db, sundayIstMs);
    assert.strictEqual(evSunSpoofedId.duplicate, true);
    assert.strictEqual(evSunSpoofedId.weeklyXP, 125);

    // Monday rollover (canonical 100 XP for projectile.apex) starts new week at 100 while keeping Sunday week & lifetime XP
    const evMon = await processXpEvent("uid-w1", {
      eventId: "ch_projectile.apex",
      eventType: "challenge",
      challengeId: "projectile.apex",
      xpDelta: 100
    }, db, mondayIstMs);
    assert.strictEqual(evMon.weekId, monInfo.weekId);
    assert.strictEqual(evMon.weeklyXP, 100);
    assert.strictEqual(evMon.totalXP, 5000);

    // Check Sunday historical week preserved
    const prevWeekBoard = await fetchLeaderboard("weekly", { weekId: sunInfo.weekId, now: mondayIstMs }, db);
    assert.strictEqual(prevWeekBoard.entries.length, 1);
    assert.strictEqual(prevWeekBoard.entries[0].weeklyXP, 125);
  });

  test("EXPERIMENTS: Counts unique completed=true experiments only, ignoring opens & duplicates", async () => {
    await db.collection("users").doc("uid-e1").set({ name: "Rohan", totalXP: 600, badges: [] });
    // Merely opening diffraction should NOT count
    await db.collection("users").doc("uid-e1").collection("experiments").doc("diffraction").set({
      completed: false,
      attempts: 4
    });

    const openRes = await syncExperimentCompletion("uid-e1", { experimentId: "diffraction" }, db);
    assert.strictEqual(openRes.synced, false);

    // Completing optical twice (including alias optical-fibre) counts as 1 unique experiment
    await db.collection("users").doc("uid-e1").collection("experiments").doc("optical").set({ completed: true });
    await db.collection("users").doc("uid-e1").collection("experiments").doc("optical-fibre").set({ completed: true });
    await db.collection("users").doc("uid-e1").collection("experiments").doc("projectile").set({ completed: true });

    const compRes = await syncExperimentCompletion("uid-e1", { experimentId: "projectile" }, db);
    assert.strictEqual(compRes.synced, true);
    assert.strictEqual(compRes.entry.experimentsCompleted, 2);

    const expBoard = await fetchLeaderboard("experiments", {}, db);
    assert.strictEqual(expBoard.entries.length, 1);
    assert.strictEqual(expBoard.entries[0].experimentsCompleted, 2);
  });

  test("QUIZZES: Server-side answer validation, idempotent submission, and invalid score rejection", async () => {
    await db.collection("users").doc("uid-q1").set({ name: "Ananya", totalXP: 300, badges: [] });
    const bank = getQuizBank("projectile");
    const sample10 = bank.questions.slice(0, 10);

    // 8 correct, 2 wrong
    const answers = sample10.map((q, idx) => ({
      questionId: q.id,
      chosenOption: idx < 8 ? (q.correct_option || q.answer) : "__wrong_answer__"
    }));

    const first = await syncQuizSubmission("uid-q1", {
      experimentId: "projectile",
      submissionId: "attempt-101",
      answers
    }, db);
    assert.strictEqual(first.duplicate, false);
    assert.strictEqual(first.validatedScore, 8);
    assert.strictEqual(first.earnedPoints, 35);
    assert.strictEqual(first.entry.quizPoints, 35);
    assert.strictEqual(first.entry.avgScore, 80);

    // Replaying exact same submissionId must NOT double points
    const dup = await syncQuizSubmission("uid-q1", {
      experimentId: "projectile",
      submissionId: "attempt-101",
      answers
    }, db);
    assert.strictEqual(dup.duplicate, true);
    assert.strictEqual(dup.entry.quizPoints, 35);

    // Out-of-bounds tampered Firestore attempt must be rejected
    await db.collection("users").doc("uid-q1").collection("quizAttempts").doc("fake-attempt").set({
      score: 999,
      totalQuestions: 10
    });
    await assert.rejects(() => syncQuizSubmission("uid-q1", { attemptId: "fake-attempt" }, db), /Invalid quiz attempt score/);
  });

  test("SECURITY: Auth middleware rejects unauthenticated, mismatched UID & inflated XP payloads, plus Firestore rules lock client writes", async () => {
    setMockFirebaseAdmin({
      auth: {
        verifyIdToken: async (token) => {
          if (token === "valid-user-1") return { uid: "uid-1", name: "User One" };
          throw new Error("Bad token");
        }
      },
      firestore: db
    });

    // 1. Missing Authorization header -> 401
    let status = 200;
    let jsonBody = null;
    const makeRes = () => ({
      status(code) { status = code; return this; },
      json(body) { jsonBody = body; return this; }
    });
    await requireFirebaseAuth({ headers: {}, body: {} }, makeRes(), () => { status = 200; });
    assert.strictEqual(status, 401);

    // 2. Spoofed body.userId mismatch -> 403
    status = 200;
    await requireFirebaseAuth({
      headers: { authorization: "Bearer valid-user-1" },
      body: { userId: "uid-victim" }
    }, makeRes(), () => { status = 200; });
    assert.strictEqual(status, 403);

    // 3. Authoritative server XP hardening: reject inflated, disallowed activity, unrecognized, or unverified challenge claims
    await db.collection("users").doc("uid-1").set({
      name: "User One",
      totalXP: 50,
      completedChallenges: ["projectile.target"]
    });
    await assert.rejects(() => processXpEvent("uid-1", {
      eventId: "ch_projectile.target",
      eventType: "challenge",
      challengeId: "projectile.target",
      xpDelta: 50000
    }, db), /Invalid xpDelta/);

    await assert.rejects(() => processXpEvent("uid-1", {
      eventId: "ch_projectile.target",
      eventType: "challenge",
      challengeId: "projectile.target",
      xpDelta: 300
    }, db), /Invalid xpDelta/);

    await assert.rejects(() => processXpEvent("uid-1", {
      eventId: "act_random_1",
      eventType: "activity",
      xpDelta: 150
    }, db), /Unsupported or disallowed XP eventType/);

    await assert.rejects(() => processXpEvent("uid-1", {
      eventId: "ch_projectile.apex",
      eventType: "challenge",
      challengeId: "projectile.apex",
      xpDelta: 100
    }, db), /is not completed in authoritative user records/);

    // 4. Reject single-question quiz scaling exploit (1/1 must score out of 10 = 0 XP, not 50 XP)
    const projBank = getQuizBank("projectile");
    const singleAns = [{ questionId: projBank.questions[0].id, chosenOption: projBank.questions[0].correct_option || projBank.questions[0].answer }];
    const singleRes = await syncQuizSubmission("uid-1", {
      experimentId: "projectile",
      submissionId: "single-q-bypass",
      answers: singleAns
    }, db);
    assert.strictEqual(singleRes.validatedScore, 1);
    assert.strictEqual(singleRes.validatedTotal, 10);
    assert.strictEqual(singleRes.earnedPoints, 0);

    // 5. Verify firestore.rules locks all leaderboard collections and user-data-service avoids blind fallback increment
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    for (const coll of [
      "leaderboard_global",
      "leaderboard_weekly",
      "leaderboard_experiments",
      "leaderboard_quiz",
      "leaderboard_seasons",
      "leaderboard_history"
    ]) {
      assert.ok(rules.includes(coll), `Missing ${coll} in firestore.rules`);
    }
    assert.ok(rules.includes("allow create, update, delete: if false;"));
    assert.ok(rules.includes("leaderboard_xp_events"));

    const udsSrc = fs.readFileSync(path.join(ROOT, "src", "user-data-service.js"), "utf8");
    const challengeFnStart = udsSrc.indexOf("export async function recordChallengeCompletionInFirestore");
    const challengeFnEnd = udsSrc.indexOf("export async function unlockBadgeInFirestore");
    const challengeFnBody = udsSrc.slice(challengeFnStart, challengeFnEnd);
    assert.strictEqual(challengeFnBody.includes("totalXP: increment("), false);
    assert.strictEqual(challengeFnBody.includes("fallback: true"), false);

    // 6. Verify /api/telemetry/xp handler rejects unauthenticated calls & enforces catalog XP amounts
    assert.strictEqual(AUTHORITATIVE_CHALLENGE_XP["projectile.target"], 50);
    assert.strictEqual(AUTHORITATIVE_MILESTONE_REWARDS.allExperiments.xp, 2000);
    assert.throws(() => resolveAuthoritativeXpEvent({ eventType: "activity", xpDelta: 100 }), /Unsupported or disallowed/);
    const xpLayer = telemetryRouter.stack.find((l) => l.route?.path === "/xp" && l.route.methods?.post);
    assert.ok(xpLayer, "POST /xp route exists");
    assert.ok(xpLayer.route.stack.length >= 2, "POST /xp must run requireFirebaseAuth middleware");
  });

  test("REWARDS: Quiz XP schedule (0..10), milestone validation, and weekly #1 +100 XP claim", async () => {
    // Verify exact 10-question quiz XP table
    const expected = [0, 0, 0, 10, 15, 20, 25, 30, 35, 40, 50];
    expected.forEach((xp, score) => {
      assert.strictEqual(calculateQuizXpReward(score, 10), xp, `Score ${score}/10 should yield ${xp} XP`);
    });

    // Reject forged allExperiments 2000 XP milestone even if client spoofs completedCount: 14 when Firestore < 14
    await db.collection("users").doc("uid-m1").set({
      name: "Meera",
      totalXP: 100,
      completedChallenges: ["milestone.allExperiments"],
      oneTimeRewards: { allExperiments: true }
    });
    for (const expId of ["projectile", "optical", "colour-sensor", "hall-effect"]) {
      await db.collection("users").doc("uid-m1").collection("experiments").doc(expId).set({ completed: true });
    }
    await assert.rejects(() => processXpEvent("uid-m1", {
      eventId: "milestone_allExperiments",
      eventType: "milestone",
      milestoneKey: "allExperiments",
      xpDelta: 2000,
      completedCount: 14
    }, db), /All 14 experiments must be completed/);

    // Allow +2000 XP once all 14 canonical experiments are completed in Firestore and block duplicate claims
    for (const expId of [
      "diffraction", "sandbox", "diode", "pof-attenuation", "planck",
      "laser-divergence", "ultrasonic-sensor", "wedge-film", "newtons-rings", "rtd-sensor"
    ]) {
      await db.collection("users").doc("uid-m1").collection("experiments").doc(expId).set({ completed: true });
    }
    const ok2k = await processXpEvent("uid-m1", {
      eventId: "milestone_allExperiments",
      eventType: "milestone",
      milestoneKey: "allExperiments",
      xpDelta: 2000
    }, db);
    assert.strictEqual(ok2k.duplicate, false);
    assert.strictEqual(ok2k.weeklyXP, 2000);
    const dup2k = await processXpEvent("uid-m1", {
      eventId: "milestone_allExperiments",
      eventType: "milestone",
      milestoneKey: "allExperiments",
      xpDelta: 2000
    }, db);
    assert.strictEqual(dup2k.duplicate, true);

    // Weekly #1 Champion +100 XP reward test (isolated week store)
    const dbChamp = createMockFirestore();
    const sundayIstMs = Date.parse("2026-12-06T18:25:00.000Z");
    const mondayIstMs = Date.parse("2026-12-06T18:35:00.000Z");
    await dbChamp.collection("users").doc("uid-champ").set({
      name: "Aarav",
      totalXP: 500,
      completedChallenges: ["nr.mysteryMedium"]
    });
    await dbChamp.collection("users").doc("uid-runner").set({
      name: "Rohan",
      totalXP: 400,
      completedChallenges: ["optical.rapidCalib"]
    });

    await processXpEvent("uid-champ", { eventId: "ch_nr.mysteryMedium", eventType: "challenge", challengeId: "nr.mysteryMedium" }, dbChamp, sundayIstMs);
    await processXpEvent("uid-runner", { eventId: "ch_optical.rapidCalib", eventType: "challenge", challengeId: "optical.rapidCalib" }, dbChamp, sundayIstMs);

    // Runner-up cannot claim #1 reward
    const runnerClaim = await claimWeeklyChampionReward("uid-runner", dbChamp, mondayIstMs);
    assert.strictEqual(runnerClaim.awarded, false);
    assert.strictEqual(runnerClaim.eligible, false);

    // #1 winner claims +100 XP once
    const champClaim = await claimWeeklyChampionReward("uid-champ", dbChamp, mondayIstMs);
    assert.strictEqual(champClaim.awarded, true);
    assert.strictEqual(champClaim.xpAwarded, 100);
    assert.strictEqual(champClaim.totalXP, 600);

    // Second claim for same week returns alreadyAwarded without double XP
    const dupClaim = await claimWeeklyChampionReward("uid-champ", dbChamp, mondayIstMs);
    assert.strictEqual(dupClaim.awarded, false);
    assert.strictEqual(dupClaim.alreadyAwarded, true);
  });
});
