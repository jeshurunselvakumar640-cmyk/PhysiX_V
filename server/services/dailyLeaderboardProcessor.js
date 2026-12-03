/**
 * PhysiX — Daily Leaderboard Processing Core Service
 *
 * Framework-agnostic daily XP & snapshot processor used by both:
 * - Express / Vercel serverless API endpoints (server/routes/dailyLeaderboard.js)
 * - Firebase Scheduled Cloud Functions wrapper (server/functions/dailyLeaderboard.js)
 *
 * Idempotent: Uses date-based document IDs to prevent duplicate processing.
 * Never resets lifetime XP or global rankings.
 */

import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore, isFirebaseAdminConfigured } from "../firebase-admin.js";

export const LEADERBOARD_DAILY_COLLECTIONS = {
  DAILY_SNAPSHOTS: "leaderboard_daily_snapshots",
  DAILY_STATS: "leaderboard_daily_stats",
  DAILY_CHAMPIONS: "leaderboard_daily_champions",
  DAILY_CLIMBERS: "leaderboard_daily_climbers",
  HISTORY: "leaderboard_history",
  GLOBAL: "leaderboard_global",
  WEEKLY: "leaderboard_weekly",
  XP_EVENTS: "leaderboard_xp_events"
};

/**
 * Determines the daily period ID in format YYYY-MM-DD for Asia/Kolkata timezone.
 */
export function getDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const yyyy = istDate.getUTCFullYear();
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(istDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Gets the previous day's period ID.
 */
export function getPreviousDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const prevDate = new Date(istDate.getTime() - 24 * 60 * 60 * 1000);
  const yyyy = prevDate.getUTCFullYear();
  const mm = String(prevDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(prevDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Calculates daily XP earned by each student from xp_events.
 */
async function calculateDailyXpFromEvents(db, periodId) {
  const dayStartIst = new Date(`${periodId}T00:00:00+05:30`).getTime();
  const dayEndIst = dayStartIst + 24 * 60 * 60 * 1000;

  const eventsSnap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.XP_EVENTS)
    .where("processedAtMs", ">=", dayStartIst)
    .where("processedAtMs", "<", dayEndIst)
    .get();

  const dailyXpByUser = new Map();
  const dailyActivityByUser = new Map();

  eventsSnap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const uid = data.userId;
    const xpDelta = Number(data.xpDelta || 0);

    if (!uid || xpDelta <= 0) return;

    dailyXpByUser.set(uid, (dailyXpByUser.get(uid) || 0) + xpDelta);
    dailyActivityByUser.set(uid, (dailyActivityByUser.get(uid) || 0) + 1);
  });

  return { dailyXpByUser, dailyActivityByUser };
}

/**
 * Generates the daily leaderboard ranking based on daily XP.
 */
async function generateDailyRanking(db, dailyXpByUser, limitCount = 50) {
  const entries = [];

  for (const [uid, dailyXp] of dailyXpByUser.entries()) {
    const globalSnap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.GLOBAL).doc(uid).get();
    const globalData = globalSnap.exists ? globalSnap.data() : {};

    entries.push({
      userId: uid,
      displayName: globalData.displayName || "PhysiX Scholar",
      photoURL: globalData.photoURL || null,
      dailyXP: dailyXp,
      totalXP: Number(globalData.totalXP || 0),
      level: Number(globalData.level || 1),
      badgesCount: Number(globalData.badgesCount || 0),
      weeklyXP: Number(globalData.weeklyXP || 0)
    });
  }

  entries.sort((a, b) => {
    const diff = b.dailyXP - a.dailyXP;
    if (diff !== 0) return diff;
    return a.userId.localeCompare(b.userId);
  });

  return entries.slice(0, limitCount).map((entry, idx) => ({
    ...entry,
    rank: idx + 1
  }));
}

/**
 * Loads previous day's snapshot for rank movement calculation.
 */
async function loadPreviousDaySnapshot(db, prevPeriodId) {
  const snapshots = new Map();

  try {
    const snap = await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_SNAPSHOTS)
      .doc(prevPeriodId)
      .get();

    if (snap.exists) {
      const data = snap.data() || {};
      const topEntries = data.topEntries || [];
      topEntries.forEach((entry) => {
        if (entry.userId) snapshots.set(entry.userId, entry.rank);
      });
    }
  } catch (e) {
    console.warn(`[Daily Leaderboard] Could not load previous snapshot for ${prevPeriodId}:`, e.message);
  }

  return snapshots;
}

/**
 * Calculates rank movement compared to previous day.
 */
function calculateRankMovement(currentEntries, previousRanks) {
  return currentEntries.map((entry) => {
    const prevRank = previousRanks.get(entry.userId);
    if (prevRank === undefined) return { ...entry, movement: null, isNew: true };
    const movement = prevRank - entry.rank;
    return { ...entry, movement, isNew: false };
  });
}

/**
 * Identifies the daily champion (highest daily XP).
 */
function identifyDailyChampion(entries) {
  if (entries.length === 0) return null;
  const champion = entries[0];
  return {
    userId: champion.userId,
    displayName: champion.displayName,
    photoURL: champion.photoURL,
    dailyXP: champion.dailyXP,
    totalXP: champion.totalXP,
    level: champion.level,
    badgesCount: champion.badgesCount,
    globalRank: null
  };
}

/**
 * Identifies the biggest climber (largest positive rank movement).
 */
function identifyBiggestClimber(entries) {
  const climbers = entries
    .filter((e) => e.movement !== null && e.movement > 0)
    .sort((a, b) => b.movement - a.movement);

  if (climbers.length === 0) return null;
  const climber = climbers[0];
  return {
    userId: climber.userId,
    displayName: climber.displayName,
    photoURL: climber.photoURL,
    dailyXP: climber.dailyXP,
    totalXP: climber.totalXP,
    level: climber.level,
    badgesCount: climber.badgesCount,
    positionsGained: climber.movement,
    currentRank: climber.rank
  };
}

/**
 * Saves the daily snapshot with idempotency.
 */
async function saveDailySnapshot(db, periodId, entries, champion, climber, dailyXpByUser) {
  const snapshotRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_SNAPSHOTS).doc(periodId);
  const existingSnap = await snapshotRef.get();

  if (existingSnap.exists) {
    const existing = existingSnap.data() || {};
    if (existing.processed === true) {
      console.log(`[Daily Leaderboard] Snapshot for ${periodId} already processed, skipping.`);
      return { duplicate: true };
    }
  }

  await snapshotRef.set({
    periodId,
    date: periodId,
    topEntries: entries.map((e) => ({
      userId: e.userId,
      rank: e.rank,
      dailyXP: e.dailyXP,
      totalXP: e.totalXP,
      displayName: e.displayName,
      photoURL: e.photoURL,
      level: e.level,
      badgesCount: e.badgesCount,
      movement: e.movement || null
    })),
    champion,
    biggestClimber: climber,
    totalStudentsTracked: dailyXpByUser.size,
    processed: true,
    processedAt: FieldValue.serverTimestamp(),
    processedAtMs: Date.now()
  }, { merge: true });

  return { duplicate: false };
}

/**
 * Saves daily champion record.
 */
async function saveDailyChampion(db, periodId, champion) {
  if (!champion) return;

  const championRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_CHAMPIONS).doc(periodId);
  await championRef.set({
    periodId,
    ...champion,
    createdAt: FieldValue.serverTimestamp(),
    createdAtMs: Date.now()
  }, { merge: true });
}

/**
 * Saves biggest climber record.
 */
async function saveBiggestClimber(db, periodId, climber) {
  if (!climber) return;

  const climberRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_CLIMBERS).doc(periodId);
  await climberRef.set({
    periodId,
    ...climber,
    createdAt: FieldValue.serverTimestamp(),
    createdAtMs: Date.now()
  }, { merge: true });
}

/**
 * Updates daily activity statistics.
 */
async function updateDailyStats(db, periodId, dailyXpByUser, dailyActivityByUser, entries) {
  const statsRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_STATS).doc(periodId);

  let totalDailyXp = 0;
  let totalActivities = 0;
  dailyXpByUser.forEach((xp) => { totalDailyXp += xp; });
  dailyActivityByUser.forEach((count) => { totalActivities += count; });

  const activeStudents = dailyXpByUser.size;
  const avgXpPerStudent = activeStudents > 0 ? totalDailyXp / activeStudents : 0;
  const avgActivitiesPerStudent = activeStudents > 0 ? totalActivities / activeStudents : 0;

  const top10Xp = entries.slice(0, 10).reduce((sum, e) => sum + e.dailyXP, 0);
  const top50Xp = entries.slice(0, 50).reduce((sum, e) => sum + e.dailyXP, 0);

  await statsRef.set({
    periodId,
    activeStudents,
    totalDailyXp,
    totalActivities,
    avgXpPerStudent: Math.round(avgXpPerStudent * 10) / 10,
    avgActivitiesPerStudent: Math.round(avgActivitiesPerStudent * 10) / 10,
    top10Xp,
    top50Xp,
    updatedAt: FieldValue.serverTimestamp(),
    updatedAtMs: Date.now()
  }, { merge: true });
}

/**
 * Updates historical rank tracking for each student in the top 50.
 */
async function updateHistoricalRanks(db, periodId, entries) {
  const batch = db.batch();

  for (const entry of entries) {
    if (!entry.userId) continue;

    const historyId = `daily_${entry.userId}_${periodId}`;
    const historyRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.HISTORY).doc(historyId);

    batch.set(historyRef, {
      userId: entry.userId,
      displayName: entry.displayName,
      photoURL: entry.photoURL,
      category: "daily",
      periodId,
      rank: entry.rank,
      dailyXP: entry.dailyXP,
      totalXP: entry.totalXP,
      level: entry.level,
      badgesCount: entry.badgesCount,
      movement: entry.movement || null,
      recordedAt: FieldValue.serverTimestamp(),
      recordedAtMs: Date.now()
    }, { merge: true });

    const latestRef = db.collection(LEADERBOARD_DAILY_COLLECTIONS.HISTORY).doc(`daily_latest_${entry.userId}`);
    batch.set(latestRef, {
      userId: entry.userId,
      displayName: entry.displayName,
      photoURL: entry.photoURL,
      category: "daily",
      periodId,
      rank: entry.rank,
      dailyXP: entry.dailyXP,
      totalXP: entry.totalXP,
      level: entry.level,
      badgesCount: entry.badgesCount,
      movement: entry.movement || null,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: Date.now()
    }, { merge: true });
  }

  await batch.commit();
}

/**
 * Main daily processing function.
 */
export async function processDailyLeaderboard() {
  if (!isFirebaseAdminConfigured()) {
    throw new Error("Firebase Admin not configured. Cannot process daily leaderboard.");
  }

  const db = getAdminFirestore();
  const nowMs = Date.now();
  const periodId = getDailyPeriodId(nowMs);
  const prevPeriodId = getPreviousDailyPeriodId(nowMs);

  console.log(`[Daily Leaderboard] Starting processing for ${periodId} (previous: ${prevPeriodId})`);

  const { dailyXpByUser, dailyActivityByUser } = await calculateDailyXpFromEvents(db, periodId);
  console.log(`[Daily Leaderboard] Found ${dailyXpByUser.size} students with daily XP`);

  if (dailyXpByUser.size === 0) {
    console.log(`[Daily Leaderboard] No daily activity for ${periodId}, creating empty snapshot`);
    const emptySnapshot = {
      periodId,
      date: periodId,
      topEntries: [],
      champion: null,
      biggestClimber: null,
      totalStudentsTracked: 0,
      processed: true,
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    };
    await db.collection(LEADERBOARD_DAILY_COLLECTIONS.DAILY_SNAPSHOTS).doc(periodId).set(emptySnapshot, { merge: true });
    return { success: true, periodId, entriesProcessed: 0, message: "No daily activity" };
  }

  const rankedEntries = await generateDailyRanking(db, dailyXpByUser, 50);
  const previousRanks = await loadPreviousDaySnapshot(db, prevPeriodId);
  const entriesWithMovement = calculateRankMovement(rankedEntries, previousRanks);
  const champion = identifyDailyChampion(entriesWithMovement);
  const climber = identifyBiggestClimber(entriesWithMovement);

  await saveDailySnapshot(db, periodId, entriesWithMovement, champion, climber, dailyXpByUser);
  await saveDailyChampion(db, periodId, champion);
  await saveBiggestClimber(db, periodId, climber);
  await updateDailyStats(db, periodId, dailyXpByUser, dailyActivityByUser, entriesWithMovement);
  await updateHistoricalRanks(db, periodId, entriesWithMovement);

  console.log(`[Daily Leaderboard] Completed processing for ${periodId}: ${entriesWithMovement.length} entries, champion: ${champion?.displayName}, climber: ${climber?.displayName}`);

  return {
    success: true,
    periodId,
    entriesProcessed: entriesWithMovement.length,
    champion,
    biggestClimber: climber,
    totalStudentsTracked: dailyXpByUser.size
  };
}

/**
 * Express HTTP handler for manual triggering.
 */
export const processDailyLeaderboardHttp = async (req, res) => {
  try {
    const result = await processDailyLeaderboard();
    res.json({ success: true, ...result });
  } catch (error) {
    console.error("[Daily Leaderboard] HTTP trigger failed:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};
