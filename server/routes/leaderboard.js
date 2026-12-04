/**
 * PhysiX — Independent Leaderboard Engine Express API Router
 *
 * Read endpoints: Public paginated All-Time rankings & rank lookup.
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

// GET /api/leaderboard/global - Paginated All-Time rankings (users/{uid}.totalXP source)
router.get("/global", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser?.uid || (req.query.uid ? String(req.query.uid) : null);
    const data = await fetchLeaderboard("global", {
      limit: req.query.limit,
      cursor: req.query.cursor,
      offset: req.query.offset,
      uid: uid && uid !== "guest" ? uid : null
    });
    res.json({ success: true, ...data });
  } catch (err) {
    console.error(`[Leaderboard API] GET /global error:`, err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/leaderboard/user/:uid/rank - Individual rank lookup (global only)
router.get("/user/:uid/rank", optionalFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = String(req.params.uid || req.authUser?.uid || "").trim();
    if (!uid || uid === "guest") {
      return res.status(400).json({ success: false, error: "Valid authenticated user ID is required." });
    }
    const result = await getUserRankLookup("global", uid);
    res.json({ success: true, ...result });
  } catch (err) {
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

// POST /api/leaderboard/sync/xp-event - Idempotent server-authoritative XP event for Global
router.post("/sync/xp-event", requireFirebaseAuth, async (req, res) => {
  if (!ensureAdminAvailable(res)) return;
  try {
    const uid = req.authUser.uid;
    const result = await processXpEvent(uid, {
      eventId: req.body?.eventId,
      eventType: req.body?.eventType,
      challengeId: req.body?.challengeId,
      milestoneKey: req.body?.milestoneKey,
      experimentId: req.body?.experimentId,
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
