/**
 * PhysiX — Independent Leaderboard Engine Express API Router
 *
 * Read endpoints: Public paginated rankings & rank lookup.
 * Write/Sync endpoints: Strictly require verified Firebase ID token via Firebase Admin SDK
 * and validate all gamification events server-side.
 */

import { Router } from "express";
import { isFirebaseAdminConfigured } from "../firebase-admin.js";
import { requireFirebaseAuth, optionalFirebaseAuth } from "../middleware/firebaseAuth.js";
import { cronAuthMiddleware } from "./cron.js";
import {
  VALID_CATEGORIES,
  fetchLeaderboard,
  getUserRankLookup,
  syncProfileAndGlobal,
  processXpEvent,
  syncExperimentCompletion,
  syncQuizSubmission,
  recordVerifiedCompletion,
  getSeasonsOverview,
  fetchDailySnapshot,
  fetchDailyChampion,
  fetchBiggestClimber,
  fetchDailyStats,
  fetchUserDailyHistory,
  fetchUserLatestDailyRank,
  getDailyPeriodInfo,
  claimWeeklyChampionReward,
  backfillLeaderboard,
  backfillLeaderboardResume
} from "../services/leaderboardEngine.js";

const router = Router();

function ensureAdminAvailable(res) {
  if (!isFirebaseAdminConfigured()) {
    res.status(503).json({
      success: false,
      error: "Leaderboard backend requires Firebase Admin credentials."
    });
    return false;
  }
  return true;
}

// GET /api/leaderboard/seasons - Current Asia/Kolkata week, season & historical metadata
router.get("/seasons", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const data = await getSeasonsOverview();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/daily/info - Current and previous daily period IDs
router.get("/daily/info", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const data = getDailyPeriodInfo(req.query.now ? Number(req.query.now) : undefined);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/daily/snapshot - Daily leaderboard snapshot (top 50)
router.get("/daily/snapshot", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const periodId = req.query.periodId ? String(req.query.periodId) : undefined;
    const data = await fetchDailySnapshot(periodId, { now: req.query.now ? Number(req.query.now) : undefined });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/daily/champion - Daily champion
router.get("/daily/champion", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const periodId = req.query.periodId ? String(req.query.periodId) : undefined;
    const data = await fetchDailyChampion(periodId, { now: req.query.now ? Number(req.query.now) : undefined });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/daily/biggest-climber - Biggest rank climber
router.get("/daily/biggest-climber", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const periodId = req.query.periodId ? String(req.query.periodId) : undefined;
    const data = await fetchBiggestClimber(periodId, { now: req.query.now ? Number(req.query.now) : undefined });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/daily/stats - Daily activity statistics
router.get("/daily/stats", async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const periodId = req.query.periodId ? String(req.query.periodId) : undefined;
    const data = await fetchDailyStats(periodId, { now: req.query.now ? Number(req.query.now) : undefined });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/user/:uid/daily-history - User's historical daily ranks
router.get("/user/:uid/daily-history", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = String(req.params.uid || req.authUser?.uid || "").trim();
    if (!uid || uid === "guest") {
      return res.status(400).json({ success: false, error: "Valid authenticated user ID is required." });
    }
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const data = await fetchUserDailyHistory(uid, { limit });
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/user/:uid/latest-daily-rank - User's latest daily rank
router.get("/user/:uid/latest-daily-rank", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = String(req.params.uid || req.authUser?.uid || "").trim();
    if (!uid || uid === "guest") {
      return res.status(400).json({ success: false, error: "Valid authenticated user ID is required." });
    }
    const data = await fetchUserLatestDailyRank(uid);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/user/:uid/rank - Individual rank, movement & next-rival gap lookup
router.get("/user/:uid/rank", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const category = String(req.query.category || "global").toLowerCase();
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, error: "Invalid leaderboard category." });
    }
    const uid = String(req.params.uid || req.authUser?.uid || "").trim();
    if (!uid || uid === "guest") {
      return res.status(400).json({ success: false, error: "Valid authenticated user ID is required." });
    }
    const result = await getUserRankLookup(category, uid, {
      weekId: req.query.weekId ? String(req.query.weekId) : undefined
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/:category - Paginated rankings (global | weekly | experiments | quiz)
router.get("/:category", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const category = String(req.params.category || "global").toLowerCase();
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        error: `Unsupported category "${category}". Use one of: ${VALID_CATEGORIES.join(", ")}.`
      });
    }

    const uid = req.authUser?.uid || (req.query.uid ? String(req.query.uid) : null);
    const data = await fetchLeaderboard(category, {
      limit: req.query.limit,
      cursor: req.query.cursor,
      offset: req.query.offset,
      weekId: req.query.weekId ? String(req.query.weekId) : undefined,
      uid: uid && uid !== "guest" ? uid : null
    });
    res.json({ success: true, ...data });
  } catch (err) {
    console.error(`[Leaderboard API] GET /${req.params.category} error:`, err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/sync/profile - Sync displayName/photoURL & authoritative users/{uid} totals
router.post("/sync/profile", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await syncProfileAndGlobal(uid, {
      displayName: req.body?.displayName || req.authUser.name,
      photoURL: req.body?.photoURL !== undefined ? req.body.photoURL : req.authUser.picture
    });
    res.json({ success: true, ...result });
  } catch (err) {
    const isConfigError = err.message.includes("not available") || err.message.includes("misconfigured") || err.message.includes("not configured");
    if (isConfigError) {
      return res.status(503).json({ success: false, error: err.message });
    }
    console.error("[Leaderboard API] POST /sync/profile error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/sync/xp-event - Idempotent server-authoritative XP event for Global + Weekly + Season
router.post("/sync/xp-event", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await processXpEvent(uid, {
      eventId: req.body?.eventId,
      eventType: req.body?.eventType,
      challengeId: req.body?.challengeId,
      milestoneKey: req.body?.milestoneKey,
      xpDelta: req.body?.xpDelta,
      reason: req.body?.reason,
      displayName: req.body?.displayName || req.authUser.name,
      photoURL: req.body?.photoURL !== undefined ? req.body.photoURL : req.authUser.picture
    });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /sync/xp-event error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/sync/verified-completion - Record a server-trusted completion record
// that clients cannot forge. Used as the authoritative source for processXpEvent validation.
router.post("/sync/verified-completion", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const { type, completionId, evidence } = req.body || {};
    if (!type || !completionId) {
      return res.status(400).json({ success: false, error: "type and completionId are required." });
    }
    if (type !== "challenge" && type !== "experiment") {
      return res.status(400).json({ success: false, error: "type must be 'challenge' or 'experiment'." });
    }
    // Client-supplied xpDelta is never trusted — authoritative XP comes exclusively from server catalogs.
    const result = await recordVerifiedCompletion(uid, type, completionId, evidence || {});
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /sync/verified-completion error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/sync/experiment - Sync unique verified experiment completion
router.post("/sync/experiment", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await syncExperimentCompletion(uid, {
      ...(req.body || {}),
      displayName: req.body?.displayName || req.authUser.name,
      photoURL: req.body?.photoURL !== undefined ? req.body.photoURL : req.authUser.picture
    });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /sync/experiment error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/sync/quiz - Validate and sync quiz score & quiz points
router.post("/sync/quiz", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await syncQuizSubmission(uid, {
      ...(req.body || {}),
      displayName: req.body?.displayName || req.authUser.name,
      photoURL: req.body?.photoURL !== undefined ? req.body.photoURL : req.authUser.picture
    });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /sync/quiz error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/claim-weekly-champion - Idempotent +100 XP reward for previous week #1
router.post("/claim-weekly-champion", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await claimWeeklyChampionReward(uid);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /claim-weekly-champion error:", err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/leaderboard/backfill - Resumable, paginated backfill of leaderboard_global
// from verified XP events and users collection. Protected by cron auth.
// Call repeatedly until `completed` is true. Each call processes one page of events
// and one page of users, persisting cursors between invocations.
router.post("/backfill", cronAuthMiddleware, async (req, res) => {
  if (!isFirebaseAdminConfigured()) {
    return res.status(503).json({
      success: false,
      error: "Firebase Admin is not configured on the server. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (valid PEM) or FIREBASE_SERVICE_ACCOUNT_KEY."
    });
  }
  try {
    const { eventsCursor, usersCursor, pageSize } = req.body || {};
    const result = await backfillLeaderboardResume({ eventsCursor, usersCursor, pageSize });
    if (!result.success) {
      return res.status(500).json({ success: false, error: result.error });
    }
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[Leaderboard API] POST /backfill error:", err.message);
    console.error("[Leaderboard API] POST /backfill stack:", err.stack);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Explicitly reject direct arbitrary score manipulation attempts
router.all("/{*any}", (req, res) => {
  res.status(403).json({
    success: false,
    error: "Forbidden: Direct score or rank modification is not permitted."
  });
});

export default router;
