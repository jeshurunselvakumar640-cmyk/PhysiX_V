/**
 * PhysiX — Daily Leaderboard Processing HTTP Endpoint
 * 
 * Provides authenticated server-side endpoint for manual triggering of daily leaderboard processing.
 * Protected by the same cron authorization as other scheduled tasks.
 */

import { Router } from "express";
import { cronAuthMiddleware } from "./cron.js";
import { isFirebaseAdminConfigured } from "../firebase-admin.js";
import { LEADERBOARD_DAILY_COLLECTIONS, processDailyLeaderboardHttp } from "../services/dailyLeaderboardProcessor.js";

const router = Router();

// Manual trigger for daily leaderboard processing (protected by cron auth)
router.post("/daily-leaderboard", cronAuthMiddleware, async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const dryRun = req.query.dryRun === "true" || req.body?.dryRun === true;
    const forcePeriod = req.query.periodId ? String(req.query.periodId) : null;

    if (dryRun) {
      return res.status(200).json({
        success: true,
        message: "Dry-run mode: Daily leaderboard processing would execute.",
        periodId: forcePeriod || "current"
      });
    }

    await processDailyLeaderboardHttp(req, res);
  } catch (err) {
    console.error("[Daily Leaderboard API] Error:", err);
    res.status(500).json({
      success: false,
      error: err.message || "Internal server error processing daily leaderboard."
    });
  }
});

// GET endpoint for Vercel Cron compatibility
router.get("/daily-leaderboard", cronAuthMiddleware, async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    await processDailyLeaderboardHttp(req, res);
  } catch (err) {
    console.error("[Daily Leaderboard API] Error:", err);
    res.status(500).json({
      success: false,
      error: err.message || "Internal server error processing daily leaderboard."
    });
  }
});

// Get daily leaderboard snapshot for a specific date
router.get("/daily-snapshot/:periodId", async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const { getAdminFirestore } = await import("../firebase-admin.js");

    const db = getAdminFirestore();
    const periodId = req.params.periodId;

    const snap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_SNAPSHOTS).doc(periodId).get();

    if (!snap.exists) {
      return res.status(404).json({
        success: false,
        error: `Daily snapshot for ${periodId} not found.`
      });
    }

    res.json({ success: true, snapshot: snap.data() });
  } catch (err) {
    console.error("[Daily Leaderboard API] Error fetching snapshot:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get daily champion for a specific date
router.get("/daily-champion/:periodId", async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const { getAdminFirestore } = await import("../firebase-admin.js");

    const db = getAdminFirestore();
    const periodId = req.params.periodId;

    const snap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_CHAMPIONS).doc(periodId).get();

    if (!snap.exists) {
      return res.status(404).json({
        success: false,
        error: `Daily champion for ${periodId} not found.`
      });
    }

    res.json({ success: true, champion: snap.data() });
  } catch (err) {
    console.error("[Daily Leaderboard API] Error fetching champion:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get biggest climber for a specific date
router.get("/biggest-climber/:periodId", async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const { getAdminFirestore } = await import("../firebase-admin.js");

    const db = getAdminFirestore();
    const periodId = req.params.periodId;

    const snap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_CLIMBERS).doc(periodId).get();

    if (!snap.exists) {
      return res.status(404).json({
        success: false,
        error: `Biggest climber for ${periodId} not found.`
      });
    }

    res.json({ success: true, climber: snap.data() });
  } catch (err) {
    console.error("[Daily Leaderboard API] Error fetching climber:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get daily stats for a specific date
router.get("/daily-stats/:periodId", async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const { getAdminFirestore } = await import("../firebase-admin.js");

    const db = getAdminFirestore();
    const periodId = req.params.periodId;

    const snap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_STATS).doc(periodId).get();

    if (!snap.exists) {
      return res.status(404).json({
        success: false,
        error: `Daily stats for ${periodId} not found.`
      });
    }

    res.json({ success: true, stats: snap.data() });
  } catch (err) {
    console.error("[Daily Leaderboard API] Error fetching stats:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get historical daily ranks for a user
router.get("/user/:uid/daily-history", async (req, res) => {
  try {
    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        error: "Firebase Admin is not configured on the server."
      });
    }

    const { getAdminFirestore } = await import("../firebase-admin.js");

    const db = getAdminFirestore();
    const uid = req.params.uid;
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));

    const snaps = await (async () => {
      try {
        return await db.collection(LEADERBOARD_DAILY_COLLECTIONS.HISTORY)
          .where("userId", "==", uid)
          .where("category", "==", "daily")
          .orderBy("periodId", "desc")
          .limit(limit)
          .get();
      } catch (_) {
        const raw = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.HISTORY)
          .where("userId", "==", uid)
          .get();
        const docs = [];
        raw.forEach((d) => {
          if (d.data()?.category === "daily") docs.push(d);
        });
        docs.sort((a, b) => String(b.data()?.periodId || "").localeCompare(String(a.data()?.periodId || "")));
        return docs.slice(0, limit);
      }
    })();

    const history = [];
    snaps.forEach((doc) => history.push(doc.data()));

    res.json({ success: true, history });
  } catch (err) {
    console.error("[Daily Leaderboard API] Error fetching user history:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;