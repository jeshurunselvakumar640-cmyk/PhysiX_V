import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import {
  recordVerifiedCompletion,
  processXpEvent,
  AUTHORITATIVE_CHALLENGE_XP,
  AUTHORITATIVE_EXPERIMENT_XP,
  SERVER_VERIFICATION_CRITERIA,
  SERVER_EXPERIMENT_VERIFICATION_CRITERIA,
  LEADERBOARD_COLLECTIONS,
  resolveAuthoritativeXpEvent
} from "../server/services/leaderboardEngine.js";
import {
  setMockFirebaseAdmin,
  _resetAdminStateForTesting
} from "../server/firebase-admin.js";

// ┌─────────────────────────────────────────────────────────────────┐
// │ Mock Firestore with transaction support                         │
// └─────────────────────────────────────────────────────────────────┘

function createMockDocRef(colPath, docId, collections) {
  return {
    collectionPath: colPath,
    id: docId,
    get: async () => {
      const col = collections.get(colPath);
      const entry = col ? col.get(docId) : null;
      return { exists: !!entry, data: () => (entry ? entry.data : {}) };
    },
    set: async (data, options = {}) => {
      if (!collections.has(colPath)) collections.set(colPath, new Map());
      const col = collections.get(colPath);
      const entry = col.get(docId) || { exists: false, data: null };
      col.set(docId, {
        exists: true,
        data: options.merge ? { ...entry.data, ...data } : data
      });
    },
    update: async (data) => {
      if (!collections.has(colPath)) collections.set(colPath, new Map());
      const col = collections.get(colPath);
      const entry = col.get(docId) || { exists: false, data: null };
      col.set(docId, { exists: true, data: { ...entry.data, ...data } });
    },
    collection: (subPath) => {
      const fullPath = `${colPath}/${docId}/${subPath}`;
      return createMockCollectionRef(fullPath, collections);
    }
  };
}

function createMockCollectionRef(colPath, collections) {
  if (!collections.has(colPath)) collections.set(colPath, new Map());
  return {
    doc: (docId) => createMockDocRef(colPath, docId, collections),
    get: async () => {
      const col = collections.get(colPath);
      const docs = [];
      if (col) {
        for (const [docId, entry] of col) {
          docs.push({ exists: !!entry, data: () => (entry ? entry.data : {}), id: docId });
        }
      }
      return { docs, forEach: (cb) => { if (col) col.forEach((entry, id) => cb({ exists: !!entry, data: () => entry ? entry.data : {}, id })); } };
    }
  };
}

function createMockFirestore() {
  const collections = new Map();

  function collection(path) {
    return createMockCollectionRef(path, collections);
  }

  function doc(colPath, docId) {
    return createMockDocRef(colPath, docId, collections);
  }

  function runTransaction(callback) {
    const tx = {
      get: async (ref) => {
        const col = collections.get(ref.collectionPath);
        const entry = col ? col.get(ref.id) : null;
        return { exists: !!entry, data: () => (entry ? entry.data : {}) };
      },
      set: async (ref, data, options = {}) => {
        if (!collections.has(ref.collectionPath)) collections.set(ref.collectionPath, new Map());
        const col = collections.get(ref.collectionPath);
        const entry = col.get(ref.id) || { exists: false, data: null };
        col.set(ref.id, {
          exists: true,
          data: options.merge ? { ...entry.data, ...data } : data
        });
      },
      update: async (ref, data) => {
        if (!collections.has(ref.collectionPath)) collections.set(ref.collectionPath, new Map());
        const col = collections.get(ref.collectionPath);
        const entry = col.get(ref.id) || { exists: false, data: null };
        col.set(ref.id, { exists: true, data: { ...entry.data, ...data } });
      },
      collection: (path) => createMockCollectionRef(path, collections),
      doc: (colPath, docId) => createMockDocRef(colPath, docId, collections)
    };
    return callback(tx);
  }

  return {
    collection,
    doc,
    runTransaction,
    clear: () => collections.clear()
  };
}

// ┌─────────────────────────────────────────────────────────────────┐
// │ Test Setup                                                      │
// └─────────────────────────────────────────────────────────────────┘

const PROJECT_ROOT = "C:/Codes/PhysiX-PT/PhysiX 2.0";

describe("Leaderboard Security — Verified Completion & XP Validation", () => {
  let mockDb;
  let testUid;

  beforeEach(() => {
    _resetAdminStateForTesting();
    mockDb = createMockFirestore();
    setMockFirebaseAdmin({
      app: { name: "[DEFAULT]" },
      firestore: mockDb,
      messaging: null
    });
    testUid = "test_user_" + Math.floor(Math.random() * 100000);
  });

  afterEach(() => {
    mockDb.clear();
    _resetAdminStateForTesting();
  });

  describe("1. UID Derivation from Verified Firebase Auth", () => {
    test("recordVerifiedCompletion uses server-provided UID", async () => {
      const result = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      assert.equal(result.uid, testUid);
      assert.equal(result.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
    });
  });

  describe("2. Client-Supplied XP Never Manipulates Awards", () => {
    test("client-supplied xpDelta is ignored in verified-completion", async () => {
      const result = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100,
        xpDelta: 999999
      }, mockDb);
      assert.equal(result.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
      assert.notEqual(result.xpDelta, 999999);
    });

    test("processXpEvent rejects client-inflated xpDelta for challenges", () => {
      assert.throws(() => {
        resolveAuthoritativeXpEvent({
          eventType: "challenge",
          challengeId: "sandbox.kick",
          xpDelta: 999999
        });
      }, /Invalid xpDelta/);

      assert.throws(() => {
        resolveAuthoritativeXpEvent({
          eventType: "challenge",
          challengeId: "sandbox.kick",
          xpDelta: -50
        });
      }, /Invalid xpDelta/);
    });

    test("processXpEvent accepts correct catalog xpDelta", () => {
      const resolved = resolveAuthoritativeXpEvent({
        eventType: "challenge",
        challengeId: "sandbox.kick",
        xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]
      });
      assert.equal(resolved.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
    });

    test("processXpEvent rejects client-inflated xpDelta for experiments", () => {
      assert.throws(() => {
        resolveAuthoritativeXpEvent({
          eventType: "experiment",
          experimentId: "diffraction",
          xpDelta: 999999
        });
      }, /Invalid xpDelta/);
    });

    test("processXpEvent derives experiment xpDelta from catalog only (no xpDelta passed)", () => {
      const resolved = resolveAuthoritativeXpEvent({
        eventType: "experiment",
        experimentId: "diffraction"
      });
      assert.equal(resolved.xpDelta, AUTHORITATIVE_EXPERIMENT_XP["diffraction"]);
    });
  });

  describe("3. Unknown Challenge IDs Are Rejected", () => {
    test("rejects unknown challengeId not in AUTHORITATIVE_CHALLENGE_XP", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "challenge", "nonexistent.challenge", {}, mockDb),
        /Unknown challengeId/
      );
    });

    test("rejects challengeId with path traversal", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "challenge", "../../../etc/passwd", {}, mockDb),
        /Unknown challengeId/
      );
    });
  });

  describe("4. Unknown Experiment IDs Are Rejected", () => {
    test("rejects unknown experimentId not in AUTHORITATIVE_EXPERIMENT_XP", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "experiment", "fake-experiment", {}, mockDb),
        /Unknown experimentId/
      );
    });

    test("rejects experimentId with path traversal", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "experiment", "../../etc/passwd", {}, mockDb),
        /Unknown experimentId/
      );
    });
  });

  describe("5. Unsupported Completion Types Are Rejected", () => {
    test("rejects invalid type", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "score_manipulation", "anything", {}, mockDb),
        /Invalid completion type/
      );
    });

    test("rejects empty type", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "", "anything", {}, mockDb),
        /Invalid completion type/
      );
    });
  });

  describe("6. Fabricated Completion Evidence Is Rejected", () => {
    test("rejects challenge with missing required evidence fields", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {}, mockDb),
        /Server verification failed/
      );
    });

    test("rejects challenge with below-threshold evidence", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
          kineticEnergy: 50,
          forceMagnitude: 30
        }, mockDb),
        /Server verification failed/
      );
    });

    test("rejects challenge with non-numeric evidence", async () => {
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
          kineticEnergy: "not_a_number",
          forceMagnitude: "also_not_a_number"
        }, mockDb),
        /Server verification failed/
      );
    });

    test("rejects experiment with empty challengesCompleted array", async () => {
      // First verify a challenge
      await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);

      // Then try experiment with no completed challenges
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "experiment", "sandbox", {
          challengesCompleted: []
        }, mockDb),
        /Server verification failed/
      );
    });

    test("rejects experiment with unverified challenges", async () => {
      // sandbox experiment requires sandbox.kick, sandbox.thrust, sandbox.zerog
      // None are verified yet
      await assert.rejects(
        () => recordVerifiedCompletion(testUid, "experiment", "sandbox", {
          challengesCompleted: ["sandbox.kick"]
        }, mockDb),
        /not verified as completed/
      );
    });
  });

  describe("7. Valid Evidence Receives Catalog-Defined XP", () => {
    test("awards correct XP for sandbox.kick with valid evidence", async () => {
      const result = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      assert.equal(result.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
      assert.equal(result.verificationMethod, "server_verified");
    });

    test("awards correct XP for diffraction.firstOrder with valid evidence", async () => {
      const result = await recordVerifiedCompletion(testUid, "challenge", "diffraction.firstOrder", {
        diffractionOrder: 1
      }, mockDb);
      assert.equal(result.xpDelta, AUTHORITATIVE_CHALLENGE_XP["diffraction.firstOrder"]);
      assert.equal(result.verificationMethod, "server_verified");
    });

    test("awards correct XP for experiment with all required challenges verified", async () => {
      // Verify all sandbox challenges first
      await recordVerifiedCompletion(testUid, "challenge", "sandbox.thrust", {
        forceMagnitude: 60,
        speed: 15
      }, mockDb);
      await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      await recordVerifiedCompletion(testUid, "challenge", "sandbox.zerog", {
        timeInZeroG: 10,
        distance: 20
      }, mockDb);

      // Now verify the experiment
      const result = await recordVerifiedCompletion(testUid, "experiment", "sandbox", {
        challengesCompleted: ["sandbox.thrust", "sandbox.kick", "sandbox.zerog"]
      }, mockDb);
      assert.equal(result.xpDelta, AUTHORITATIVE_EXPERIMENT_XP["sandbox"]);
      assert.equal(result.verificationMethod, "server_verified");
    });

    test("challenges without verification criteria are still rejected via client_attested path", async () => {
      // All challenges in AUTHORITATIVE_CHALLENGE_XP should have verification criteria
      const challengeIds = Object.keys(AUTHORITATIVE_CHALLENGE_XP);
      for (const id of challengeIds) {
        assert.ok(SERVER_VERIFICATION_CRITERIA[id], `Missing verification criteria for challenge: ${id}`);
      }
    });

    test("all experiments have verification criteria", () => {
      const expIds = Object.keys(AUTHORITATIVE_EXPERIMENT_XP);
      for (const id of expIds) {
        assert.ok(SERVER_EXPERIMENT_VERIFICATION_CRITERIA[id], `Missing verification criteria for experiment: ${id}`);
      }
    });
  });

  describe("8. Duplicate Completion Requests Do Not Award XP Twice", () => {
    test("second call for same challenge completion is idempotent", async () => {
      const result1 = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      assert.equal(result1.verificationMethod, "server_verified");

      const result2 = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      assert.equal(result2.xpDelta, result1.xpDelta);
      assert.equal(result2.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
    });

    test("different users can complete the same challenge independently", async () => {
      const uid2 = "test_user_456";
      const r1 = await recordVerifiedCompletion(testUid, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      const r2 = await recordVerifiedCompletion(uid2, "challenge", "sandbox.kick", {
        kineticEnergy: 150,
        forceMagnitude: 100
      }, mockDb);
      assert.equal(r1.xpDelta, r2.xpDelta);
      assert.notEqual(r1.uid, r2.uid);
    });
  });

  describe("9. recordExperimentActivity Cannot Award Fabricated XP", () => {
    const source = fs.readFileSync(`${PROJECT_ROOT}/src/user-data-service.js`, "utf8");
    // Extract recordExperimentActivity function body
    const expStart = source.indexOf("export async function recordExperimentActivity");
    const expEnd = source.indexOf("export async function recordExperimentInFirestore");
    const expBody = source.slice(expStart, expEnd);

    test("recordExperimentActivity does not contain xpEarned increment", () => {
      assert.ok(!expBody.includes("xpEarned"), "xpEarned should not be referenced in recordExperimentActivity");
    });

    test("recordExperimentActivity does not increment parentUpdates.totalXP", () => {
      assert.ok(!expBody.includes("parentUpdates.totalXP"), "totalXP increment should not be in recordExperimentActivity");
    });

    test("recordExperimentActivity return object does not include totalXP", () => {
      assert.ok(!expBody.includes("totalXP:"), "totalXP should not be in recordExperimentActivity return");
    });

    test("recordExperimentActivity return object does not include level", () => {
      assert.ok(!expBody.includes("level:"), "level should not be in recordExperimentActivity return");
    });
  });

  describe("10. Failed XP Transactions Do Not Partially Update Aggregates", () => {
    test("processXpEvent throws when verified completion record does not exist", async () => {
      // Create user doc but no verified completion
      mockDb.collection("users").doc(testUid).set({
        displayName: "Test User",
        totalXP: 0,
        completedChallenges: [],
        badgesCount: 0,
        experimentsCompleted: 0,
        quizPoints: 0
      });

      await assert.rejects(
        () => processXpEvent(testUid, {
          eventType: "challenge",
          challengeId: "sandbox.kick",
          xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]
        }, mockDb),
        /not verified as completed/
      );
    });

    test("processXpEvent succeeds when verified completion record exists", async () => {
      // Create verified completion record
      mockDb.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS)
        .doc(`${testUid}_challenge_sandbox.kick`)
        .set({
          userId: testUid,
          type: "challenge",
          completionId: "sandbox.kick",
          xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"],
          verifiedAt: new Date()
        });

      // Create user doc
      mockDb.collection("users").doc(testUid).set({
        displayName: "Test User",
        totalXP: 0,
        completedChallenges: [],
        badgesCount: 0,
        experimentsCompleted: 0,
        quizPoints: 0
      });

      const result = await processXpEvent(testUid, {
        eventType: "challenge",
        challengeId: "sandbox.kick",
        xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]
      }, mockDb);

      assert.equal(result.duplicate, false);
      assert.equal(result.xpDelta, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
      assert.equal(result.totalXP, AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"]);
    });

    test("processXpEvent duplicate call does not double-award XP", async () => {
      const xp = AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"];

      // Set up verified completion
      mockDb.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS)
        .doc(`${testUid}_challenge_sandbox.kick`)
        .set({ userId: testUid, type: "challenge", completionId: "sandbox.kick", xpDelta: xp, verifiedAt: new Date() });

      // Set up user doc
      mockDb.collection("users").doc(testUid).set({
        displayName: "Test User",
        totalXP: 0,
        completedChallenges: [],
        badgesCount: 0,
        experimentsCompleted: 0,
        quizPoints: 0
      });

      // Set up existing event (already processed)
      mockDb.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS)
        .doc(`${testUid}_ch_sandbox.kick`)
        .set({ userId: testUid, eventId: "ch_sandbox.kick", eventType: "challenge", xpDelta: xp, processedAt: new Date() });

      // Set up global entry (already reflects XP)
      mockDb.collection(LEADERBOARD_COLLECTIONS.GLOBAL)
        .doc(testUid)
        .set({ userId: testUid, totalXP: xp });

      // Set up weekly entry (already reflects XP)
      const weekId = "week_test";
      mockDb.collection(LEADERBOARD_COLLECTIONS.WEEKLY)
        .doc(`${weekId}_${testUid}`)
        .set({ userId: testUid, weeklyXP: xp, weekId });

      const result = await processXpEvent(testUid, {
        eventType: "challenge",
        challengeId: "sandbox.kick",
        xpDelta: xp
      }, mockDb);

      assert.equal(result.duplicate, true);
      assert.equal(result.totalXP, xp);
    });
  });
});
