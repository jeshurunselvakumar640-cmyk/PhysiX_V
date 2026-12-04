import { describe, test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  setMockFirebaseAdmin,
  _resetAdminStateForTesting
} from "../server/firebase-admin.js";
import {
  backfillLeaderboard,
  backfillLeaderboardResume,
  LEADERBOARD_COLLECTIONS,
  AUTHORITATIVE_CHALLENGE_XP,
  AUTHORITATIVE_EXPERIMENT_XP
} from "../server/services/leaderboardEngine.js";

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
    batch: () => {
      const ops = [];
      return {
        set: (ref, data, opts = {}) => ops.push({ type: "set", ref, data, opts }),
        commit: async () => {
          for (const op of ops) {
            if (op.type === "set") await op.ref.set(op.data, op.opts);
          }
          ops.length = 0;
        }
      };
    },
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

describe("PhysiX Leaderboard Backfill Engine", () => {
  let db;

  beforeEach(() => {
    _resetAdminStateForTesting();
    db = createMockFirestore();
    setMockFirebaseAdmin({
      app: { name: "[DEFAULT]" },
      firestore: db,
      messaging: null
    });
  });

  afterEach(() => {
    _resetAdminStateForTesting();
  });

  describe("backfillLeaderboard — zero-XP users and weekly/seasonal", () => {
    test("includes users with no verified XP events as 0-XP entries", async () => {
      // Seed a user with no XP events
      await db.collection("users").doc("uid-zero").set({ name: "Zero User", totalXP: 0 });

      // Seed an XP event for another user
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_1").set({
        userId: "uid-xp",
        xpDelta: 100,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        displayName: "XP User",
        eventType: "challenge",
        challengeId: "sandbox.kick",
        processedAtMs: Date.now()
      });

      const result = await backfillLeaderboard({ pageSize: 500 }, db);

      assert.equal(result.success, true);
      assert.equal(result.backfilled, 2);
      assert.equal(result.totalVerifiedUsers, 2);

      // Verify zero-XP user got an entry
      const zeroSnap = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-zero").get();
      assert.equal(zeroSnap.exists, true);
      assert.equal(zeroSnap.data().totalXP, 0);
      assert.equal(zeroSnap.data().displayName, "Zero User");

      // Verify XP user got an entry
      const xpSnap = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-xp").get();
      assert.equal(xpSnap.exists, true);
      assert.equal(xpSnap.data().totalXP, 100);
    });

    test("weekly leaderboard entries are created per week from verified XP events", async () => {
      await db.collection("users").doc("uid-w").set({ name: "Weekly User" });

      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_w1").set({
        userId: "uid-w",
        xpDelta: 100,
        weekId: "week_2026_48",
        seasonId: "season_2026",
        eventType: "challenge",
        challengeId: "sandbox.kick",
        processedAtMs: Date.now()
      });
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_w2").set({
        userId: "uid-w",
        xpDelta: 150,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        eventType: "challenge",
        challengeId: "optical.rapidCalib",
        processedAtMs: Date.now()
      });

      const result = await backfillLeaderboard({ pageSize: 500 }, db);
      assert.equal(result.success, true);

      // Check weekly entries exist for both weeks
      const w48 = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc("week_2026_48_uid-w").get();
      assert.equal(w48.exists, true);
      assert.equal(w48.data().weeklyXP, 100);

      const w49 = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc("week_2026_49_uid-w").get();
      assert.equal(w49.exists, true);
      assert.equal(w49.data().weeklyXP, 150);

      // Global total should be 250
      const g = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-w").get();
      assert.equal(g.data().totalXP, 250);
    });

    test("seasonal leaderboard entries are created per season", async () => {
      await db.collection("users").doc("uid-s").set({ name: "Seasonal User" });

      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_s1").set({
        userId: "uid-s",
        xpDelta: 200,
        weekId: "week_2026_48",
        seasonId: "season_2026_q1",
        eventType: "challenge",
        challengeId: "sandbox.kick",
        processedAtMs: Date.now()
      });

      const result = await backfillLeaderboard({ pageSize: 500 }, db);
      assert.equal(result.success, true);

      const seasonEntry = await db
        .collection(LEADERBOARD_COLLECTIONS.SEASONS)
        .doc("season_2026_q1")
        .collection("entries")
        .doc("uid-s")
        .get();
      assert.equal(seasonEntry.exists, true);
      assert.equal(seasonEntry.data().seasonalXP, 200);

      const seasonMeta = await db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc("season_2026_q1").get();
      assert.equal(seasonMeta.exists, true);
      assert.equal(seasonMeta.data().status, "active");
    });

    test("never overwrites existing leaderboard record with lower XP", async () => {
      await db.collection("users").doc("uid-existing").set({ name: "Existing User" });

      // Existing leaderboard record with higher XP
      await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-existing").set({
        userId: "uid-existing",
        totalXP: 5000,
        level: 5
      });

      // Verified event only adds 100 XP — should NOT overwrite 5000 with 100
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_low").set({
        userId: "uid-existing",
        xpDelta: 100,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        eventType: "challenge",
        challengeId: "sandbox.kick",
        processedAtMs: Date.now()
      });

      const result = await backfillLeaderboard({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.skipped, 1);

      const g = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-existing").get();
      assert.equal(g.data().totalXP, 5000); // Unchanged
    });
  });

  describe("backfillLeaderboardResume — pagination and resume", () => {
    test("processes events in pages and respects pageSize", async () => {
      await db.collection("users").doc("uid-p1").set({ name: "P1" });
      await db.collection("users").doc("uid-p2").set({ name: "P2" });
      await db.collection("users").doc("uid-p3").set({ name: "P3" });

      // Create 3 XP events
      for (let i = 1; i <= 3; i++) {
        await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(`evt_p${i}`).set({
          userId: `uid-p${i}`,
          xpDelta: 100,
          weekId: "week_2026_49",
          seasonId: "season_2026",
          eventType: "challenge",
          challengeId: "sandbox.kick",
          processedAtMs: Date.now()
        });
      }

      // Page size 2 — should process only 2 events, return nextPageToken
      const page1 = await backfillLeaderboardResume({ pageSize: 2 }, db);
      assert.equal(page1.success, true);
      assert.equal(page1.eventsProcessed, 2);
      assert.equal(page1.eventsCompleted, false);
      assert.ok(page1.eventsCursor);

      // Resume with cursor — process remaining 1 event
      const page2 = await backfillLeaderboardResume({
        pageSize: 2,
        eventsCursor: page1.eventsCursor
      }, db);
      assert.equal(page2.success, true);
      assert.equal(page2.eventsProcessed, 1);
      assert.equal(page2.eventsCompleted, true);
      // Cursor points to last processed doc even when completed; eventsCompleted signals done.
      assert.ok(page2.eventsCursor);
    });

    test("idempotent: running backfill twice does not duplicate or regress", async () => {
      await db.collection("users").doc("uid-idem").set({ name: "Idempotent User" });

      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_idem").set({
        userId: "uid-idem",
        xpDelta: 100,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        eventType: "challenge",
        challengeId: "sandbox.kick",
        processedAtMs: Date.now()
      });

      const run1 = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(run1.completed, true);
      assert.equal(run1.backfilled, 1);

      const run2 = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(run2.completed, true);
      // backfilled is cumulative across invocations; incremental should be 0 on re-run.
      assert.equal(run2.backfilled, run1.backfilled);
      assert.equal(run2.skipped, 0);

      const g = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-idem").get();
      assert.equal(g.data().totalXP, 100); // Still 100, not 200
    });
  });

  describe("backfillLeaderboardResume — concurrency lock", () => {
    test("rejects concurrent invocations while lock is held", async () => {
      await db.collection("users").doc("uid-lock").set({ name: "Lock User" });

      // Manually set a lock in the state doc
      await db.collection("leaderboard_backfill_state").doc("backfill_progress").set({
        lockedAt: Date.now(),
        lockedBy: "other_invocation",
        locked: true,
        updatedAtMs: Date.now()
      });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, false);
      assert.equal(result.error, "Backfill already in progress by another invocation.");
    });
  });

  describe("backfillLeaderboardResume — reconciliation pass", () => {
    test("reconciliation pass runs and completes when all initial scans done", async () => {
      await db.collection("users").doc("uid-recon-1").set({ name: "Recon 1" });
      await db.collection("users").doc("uid-recon-2").set({ name: "Recon 2" });

      // No XP events — initial scan finds all users with 0 XP, reconciliation runs after
      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.usersCompleted, true);
      assert.equal(result.reconciliationComplete, true);
      assert.equal(result.completed, true);

      // Both users should have global entries
      const g1 = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-recon-1").get();
      const g2 = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-recon-2").get();
      assert.equal(g1.exists, true);
      assert.equal(g2.exists, true);
      assert.equal(g1.data().totalXP, 0);
      assert.equal(g2.data().totalXP, 0);
    });

    test("reconciliation completes when no new users found on re-run", async () => {
      await db.collection("users").doc("uid-recon-only").set({ name: "Recon Only" });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.reconciliationComplete, true);
      assert.equal(result.completed, true);
    });

    test("reconciliation discovers new users added between paginated backfill calls", async () => {
      await db.collection("users").doc("uid-recon-a").set({ name: "Recon A" });

      // Pre-populate state as if users phase already completed, but reconciliation pending.
      // This simulates the state between paginated backfill calls.
      await db.collection("leaderboard_backfill_state").doc("backfill_progress").set({
        eventsCompleted: true,
        usersCompleted: true,
        quizCompleted: true,
        experimentsCompleted: true,
        reconciliationComplete: false,
        reconUsersCursor: null,
        updatedAtMs: Date.now()
      });

      // Add a new user after the users phase completed
      await db.collection("users").doc("uid-recon-b").set({ name: "Recon B" });

      // Run backfill — reconciliation phase should discover uid-recon-b
      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.ok(result.reconUsersProcessed >= 1);
      assert.equal(result.reconciliationComplete, true);
      assert.equal(result.completed, true);

      // Both users should have global entries
      const g1 = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-recon-a").get();
      const g2 = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc("uid-recon-b").get();
      assert.equal(g1.exists, true);
      assert.equal(g2.exists, true);
    });
  });

  describe("backfillLeaderboardResume — quiz historical coverage", () => {
    test("populates quiz leaderboard from server-verified quiz XP events", async () => {
      await db.collection("users").doc("uid-quiz").set({ name: "Quiz User" });

      // Server-verified quiz event in leaderboard_xp_events
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_quiz_1").set({
        userId: "uid-quiz",
        eventType: "quiz",
        submissionId: "quiz-sub-1",
        earnedPoints: 35,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        processedAtMs: Date.now()
      });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.quizProcessed, 1);
      assert.equal(result.quizCompleted, true);

      const quizEntry = await db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc("uid-quiz").get();
      assert.equal(quizEntry.exists, true);
      assert.equal(quizEntry.data().quizPoints, 35);
      assert.equal(quizEntry.data().quizzesCompleted, 1);
    });

    test("quiz leaderboard idempotent on duplicate submission keys", async () => {
      await db.collection("users").doc("uid-quiz2").set({ name: "Quiz User 2" });

      const quizEvent = {
        userId: "uid-quiz2",
        eventType: "quiz",
        submissionId: "quiz-sub-dup",
        earnedPoints: 50,
        weekId: "week_2026_49",
        seasonId: "season_2026",
        processedAtMs: Date.now()
      };

      // Same submissionId twice — should only count once
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_quiz_dup_1").set(quizEvent);
      await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc("evt_quiz_dup_2").set(quizEvent);

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.quizProcessed, 1); // deduplicated

      const quizEntry = await db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc("uid-quiz2").get();
      assert.equal(quizEntry.data().quizPoints, 50); // Not 100
    });
  });

  describe("backfillLeaderboardResume — experiment historical coverage", () => {
    test("populates experiment leaderboard from server-verified completion records", async () => {
      await db.collection("users").doc("uid-exp").set({ name: "Experiment User" });

      // Server-verified experiment completion records
      await db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc("uid-exp_experiment_sandbox").set({
        userId: "uid-exp",
        type: "experiment",
        completionId: "sandbox",
        xpDelta: AUTHORITATIVE_EXPERIMENT_XP.sandbox,
        verificationMethod: "server_verified",
        verifiedAtMs: Date.now()
      });
      await db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc("uid-exp_experiment_optical").set({
        userId: "uid-exp",
        type: "experiment",
        completionId: "optical",
        xpDelta: AUTHORITATIVE_EXPERIMENT_XP.optical,
        verificationMethod: "server_verified",
        verifiedAtMs: Date.now()
      });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.experimentsProcessed, 2);
      assert.equal(result.experimentsCompleted, true);

      const expEntry = await db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc("uid-exp").get();
      assert.equal(expEntry.exists, true);
      assert.equal(expEntry.data().experimentsCompleted, 2);
      assert.deepEqual(expEntry.data().completedExperimentIds, ["sandbox", "optical"]);
    });

    test("ignores non-experiment verified completion records", async () => {
      await db.collection("users").doc("uid-exp2").set({ name: "Experiment User 2" });

      // A challenge completion (not experiment) should be ignored for experiment leaderboard
      await db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc("uid-exp2_challenge_sandbox.kick").set({
        userId: "uid-exp2",
        type: "challenge",
        completionId: "sandbox.kick",
        xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"],
        verificationMethod: "server_verified",
        verifiedAtMs: Date.now()
      });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.experimentsProcessed, 0);

      const expEntry = await db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc("uid-exp2").get();
      assert.equal(expEntry.exists, false); // No experiment entry created
    });
  });

  describe("backfillLeaderboardResume — completion state", () => {
    test("returns completed=true when all phases done", async () => {
      await db.collection("users").doc("uid-complete").set({ name: "Complete User" });

      const result = await backfillLeaderboardResume({ pageSize: 500 }, db);
      assert.equal(result.success, true);
      assert.equal(result.completed, true);
      assert.equal(result.eventsCompleted, true);
      assert.equal(result.usersCompleted, true);
      assert.equal(result.quizCompleted, true);
      assert.equal(result.experimentsCompleted, true);
      assert.equal(result.reconciliationComplete, true);
    });

    test("persists state document for resume", async () => {
      await db.collection("users").doc("uid-state").set({ name: "State User" });

      await backfillLeaderboardResume({ pageSize: 500 }, db);

      const stateSnap = await db.collection("leaderboard_backfill_state").doc("backfill_progress").get();
      assert.equal(stateSnap.exists, true);
      const state = stateSnap.data();
      assert.equal(state.completed, true);
      assert.equal(state.backfilled, 1);
    });
  });
});
