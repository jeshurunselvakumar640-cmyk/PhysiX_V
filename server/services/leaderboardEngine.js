/**
 * PhysiX — Independent Server-Side Leaderboard Engine
 *
 * Isolates all ranking state, idempotency checks, anti-cheat validation,
 * Asia/Kolkata weekly rollovers, and multi-category leaderboard persistence
 * using trusted Firebase Admin Firestore operations.
 */

import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore } from "../firebase-admin.js";
import { getQuizBank, calculateQuizXpReward } from "../../src/quiz-data.js";
import { getKolkataWeekInfo } from "./leaderboardTime.js";

export const LEADERBOARD_COLLECTIONS = {
  GLOBAL: "leaderboard_global",
  WEEKLY: "leaderboard_weekly",
  EXPERIMENTS: "leaderboard_experiments",
  QUIZ: "leaderboard_quiz",
  SEASONS: "leaderboard_seasons",
  HISTORY: "leaderboard_history",
  XP_EVENTS: "leaderboard_xp_events",
  DAILY_SNAPSHOTS: "leaderboard_daily_snapshots",
  DAILY_STATS: "leaderboard_daily_stats",
  DAILY_CHAMPIONS: "leaderboard_daily_champions",
  DAILY_CLIMBERS: "leaderboard_daily_climbers"
};

export const VALID_CATEGORIES = ["global", "weekly", "experiments", "quiz"];
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 50;

export const AUTHORITATIVE_CHALLENGE_XP = Object.freeze({
  "projectile.target": 50,
  "projectile.complementary": 75,
  "projectile.apex": 100,
  "optical.spotMatch": 100,
  "optical.rapidCalib": 125,
  "optical.multiSweep": 150,
  "colour-sensor.primaryCalib": 100,
  "colour-sensor.mysteryDetective": 125,
  "colour-sensor.distanceSweep": 150,
  "hall-effect.carrierType": 100,
  "hall-effect.linearSweep": 125,
  "hall-effect.carrierDensity": 150,
  "hall-effect.zeroOffsetCalib": 100,
  "hall-effect.carrierIdentification": 125,
  "hall-effect.mobilityExtraction": 150,
  "sandbox.thrust": 100,
  "sandbox.kick": 125,
  "sandbox.zerog": 150,
  "diffraction.firstOrder": 100,
  "diffraction.highDensity": 125,
  "diffraction.secondOrder": 150,
  "diffraction.wavelengthShift": 175,
  "diffraction.spectroscopyMaster": 200,
  "diode.setRangesFwd": 60,
  "diode.connectFwd": 100,
  "diode.recordFwd": 75,
  "diode.setRangesRev": 60,
  "diode.connectRev": 100,
  "diode.recordRev": 75,
  "diode.generateFwdCurve": 120,
  "diode.generateRevCurve": 120,
  "pof-attenuation.pof-chal-pin": 100,
  "pof-attenuation.pof-chal-connect": 100,
  "pof-attenuation.pof-chal-pout": 125,
  "pof-attenuation.pof-chal-calc": 150,
  "pof-attenuation.pof-chal-multi": 175,
  "pof-attenuation.pof-chal-bend": 150,
  "planck.zeroNullStopping": 100,
  "planck.multiFrequencySweep": 125,
  "planck.planckConstantExtraction": 150,
  "plancks-constant-led.firstLed": 100,
  "plancks-constant-led.multiWavelength": 150,
  "plancks-constant-led.tangentMethod": 125,
  "plancks-constant-led.lowErrorMaster": 225,
  "laser-divergence.singleStep": 100,
  "laser-divergence.multiSweep": 125,
  "laser-divergence.wavelengthLaw": 150,
  "ultrasonic-sensor.echoLocator": 50,
  "ultrasonic-sensor.calibrationMaster": 100,
  "ultrasonic-sensor.thermalVelocity": 75,
  "wf-ch-1": 50,
  "wf-ch-2": 100,
  "wf-ch-3": 75,
  "nr.alignRing": 150,
  "nr.extractLambda": 200,
  "nr.mysteryMedium": 250,
  "rtd.calibrationSweep": 100,
  "rtd.determineTcr": 200,
  "rtd.leadCompensation": 150
});

export const AUTHORITATIVE_MILESTONE_REWARDS = Object.freeze({
  guidedTour: Object.freeze({ key: "guidedTour", eventId: "milestone_guidedTour", challengeId: "milestone.guidedTour", xp: 100 }),
  pdfExport: Object.freeze({ key: "pdfExport", eventId: "milestone_pdfExport", challengeId: "milestone.pdfExport", xp: 100 }),
  csvExport: Object.freeze({ key: "csvExport", eventId: "milestone_csvExport", challengeId: "milestone.csvExport", xp: 100 }),
  observation: Object.freeze({ key: "observation", eventId: "milestone_observation", challengeId: "milestone.observation", xp: 100 }),
  allExperiments: Object.freeze({ key: "allExperiments", eventId: "milestone_allExperiments", challengeId: "milestone.allExperiments", xp: 2000, requiredExperiments: 14 })
});

export const AUTHORITATIVE_EXPERIMENT_XP = Object.freeze({
  projectile: 225,
  optical: 375,
  "colour-sensor": 375,
  "hall-effect": 375,
  sandbox: 375,
  diffraction: 750,
  diode: 710,
  "pof-attenuation": 800,
  planck: 375,
  "laser-divergence": 375,
  "ultrasonic-sensor": 225,
  "wedge-film": 300,
  "newtons-rings": 300,
  "rtd-sensor": 450
});

export const ALLOWED_XP_EVENT_TYPES = Object.freeze(["challenge", "milestone", "experiment"]);

/**
 * Resolves a leaderboard XP event purely from server-authoritative catalogs and
 * derives a deterministic eventId. Rejects unknown events, disallowed event types,
 * and client-inflated XP values.
 */
export function resolveAuthoritativeXpEvent(payload = {}) {
  const eventType = String(payload.eventType || "").trim().toLowerCase();
  if (!ALLOWED_XP_EVENT_TYPES.includes(eventType)) {
    throw new Error(`Unsupported or disallowed XP eventType: "${eventType || "unknown"}".`);
  }

  if (eventType === "challenge") {
    const rawEventId = String(payload.eventId || "").trim();
    const rawChallengeId = String(payload.challengeId || "").trim() ||
      (rawEventId.startsWith("ch_") ? rawEventId.slice(3) : rawEventId);

    if (!rawChallengeId || !Object.prototype.hasOwnProperty.call(AUTHORITATIVE_CHALLENGE_XP, rawChallengeId)) {
      throw new Error(`Unrecognized challengeId: "${rawChallengeId || ""}".`);
    }

    const authoritativeXp = AUTHORITATIVE_CHALLENGE_XP[rawChallengeId];
    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== authoritativeXp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for challenge "${rawChallengeId}".`);
      }
    }

    return {
      eventType: "challenge",
      challengeId: rawChallengeId,
      eventId: sanitizeKeySegment(`ch_${rawChallengeId}`, 100),
      xpDelta: authoritativeXp
    };
  }

  // eventType === "milestone"
  if (eventType === "milestone") {
    const rawEventId = String(payload.eventId || "").trim();
    const rawKey = String(payload.milestoneKey || "").trim() ||
      (rawEventId.startsWith("milestone_") ? rawEventId.slice("milestone_".length) : rawEventId);

    if (!rawKey || !Object.prototype.hasOwnProperty.call(AUTHORITATIVE_MILESTONE_REWARDS, rawKey)) {
      throw new Error(`Invalid milestone event "${rawEventId || rawKey}".`);
    }

    const spec = AUTHORITATIVE_MILESTONE_REWARDS[rawKey];
    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== spec.xp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for milestone "${spec.eventId}".`);
      }
    }

    return {
      eventType: "milestone",
      milestoneKey: spec.key,
      challengeId: spec.challengeId,
      requiredExperiments: spec.requiredExperiments || 0,
      eventId: spec.eventId,
      xpDelta: spec.xp
    };
  }

  // eventType === "experiment"
  if (eventType === "experiment") {
    const rawExperimentId = String(payload.experimentId || payload.eventId || "").trim();
    const canonExperimentId = normalizeExperimentId(rawExperimentId);
    if (!canonExperimentId) {
      throw new Error(`Unrecognized experimentId: "${rawExperimentId || ""}".`);
    }

    const authoritativeXp = AUTHORITATIVE_EXPERIMENT_XP[canonExperimentId];
    if (authoritativeXp === undefined) {
      throw new Error(`No authoritative XP defined for experiment "${canonExperimentId}".`);
    }

    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== authoritativeXp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for experiment "${canonExperimentId}".`);
      }
    }

    return {
      eventType: "experiment",
      experimentId: canonExperimentId,
      eventId: sanitizeKeySegment(`exp_${canonExperimentId}`, 100),
      xpDelta: authoritativeXp
    };
  }
}

export const CANONICAL_EXPERIMENT_MAP = {
  projectile: "projectile",
  "exp-projectile": "projectile",
  optical: "optical",
  "optical-fibre": "optical",
  "exp-optical": "optical",
  "colour-sensor": "colour-sensor",
  "color-sensor": "colour-sensor",
  "exp-colour-sensor": "colour-sensor",
  "hall-effect": "hall-effect",
  hall: "hall-effect",
  "exp-hall-effect": "hall-effect",
  diffraction: "diffraction",
  "diffraction-grating": "diffraction",
  "exp-diffraction": "diffraction",
  sandbox: "sandbox",
  "physics-sandbox": "sandbox",
  "exp-sandbox": "sandbox",
  diode: "diode",
  "diode-vi": "diode",
  "pn-junction": "diode",
  "pof-attenuation": "pof-attenuation",
  pof: "pof-attenuation",
  "optical-attenuation": "pof-attenuation",
  planck: "planck",
  "plancks-constant": "planck",
  "planck-constant": "planck",
  "laser-divergence": "laser-divergence",
  laser: "laser-divergence",
  "laser-beam-divergence": "laser-divergence",
  "ultrasonic-sensor": "ultrasonic-sensor",
  ultrasonic: "ultrasonic-sensor",
  udm: "ultrasonic-sensor",
  "ultrasonic-distance": "ultrasonic-sensor",
  "wedge-film": "wedge-film",
  wedge: "wedge-film",
  "wedge-shaped-film": "wedge-film",
  "newtons-rings": "newtons-rings",
  newton: "newtons-rings",
  "newtons-ring": "newtons-rings",
  "newton-rings": "newtons-rings",
  "rtd-sensor": "rtd-sensor",
  rtd: "rtd-sensor",
  "rtd-sensors": "rtd-sensor",
  pt100: "rtd-sensor"
};

/**
 * Exact mirror of PhysiX progressive doubling level formula from totalXP.
 */
export function calculateLevelFromXp(totalXp = 0) {
  const score = Math.max(0, Number(totalXp) || 0);
  let level = 1;
  let currentThreshold = 0;
  let delta = 1000;
  let nextThreshold = 1000;
  while (score >= nextThreshold) {
    level += 1;
    currentThreshold = nextThreshold;
    delta *= 2;
    nextThreshold = currentThreshold + delta;
  }
  return level;
}

/**
 * Strip private PII (never expose emails or raw private user fields in public leaderboards).
 */
export function sanitizeDisplayName(name, fallback = "PhysiX Scholar") {
  if (typeof name !== "string") return fallback;
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned.includes("@")) {
    if (cleaned.includes("@")) {
      const localPart = cleaned.split("@")[0].trim();
      return (localPart || fallback).slice(0, 48);
    }
    return fallback;
  }
  return cleaned.slice(0, 48);
}

export function sanitizePhotoUrl(url) {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.slice(0, 500);
  }
  return null;
}

function sanitizeKeySegment(val, maxLen = 80) {
  return String(val || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, maxLen);
}

function normalizeExperimentId(expId) {
  const key = String(expId || "").trim().toLowerCase();
  return CANONICAL_EXPERIMENT_MAP[key] || null;
}

function toEpochMs(ts, fallbackMs = Date.now()) {
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (ts && typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts === "string") {
    const parsed = Date.parse(ts);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function resolveDb(dbOverride = null) {
  const db = dbOverride || getAdminFirestore();
  return db;
}

/**
 * Reads authoritative public metadata for a user from users/{uid}.
 * Never trusts client-provided totalXP or private email fields.
 */
async function readAuthoritativeUserSnapshot(db, uid) {
  const userSnap = await db.collection("users").doc(uid).get();
  const raw = userSnap.exists ? (userSnap.data() || {}) : {};

  const expSnaps = await db.collection("users").doc(uid).collection("experiments").get();
  const completedSet = new Set();
  expSnaps.forEach((docSnap) => {
    const d = docSnap.data() || {};
    if (d.completed === true) {
      const canon = normalizeExperimentId(docSnap.id);
      if (canon) completedSet.add(canon);
    }
  });

  const totalXP = Math.max(0, Number(raw.totalXP ?? raw.xp ?? 0) || 0);
  const level = calculateLevelFromXp(totalXP);
  const badgesCount = Array.isArray(raw.badges) ? new Set(raw.badges).size : 0;
  const displayName = sanitizeDisplayName(raw.name || raw.displayName);
  const photoURL = sanitizePhotoUrl(raw.photoURL);
  const quizzesCompleted = Math.max(0, Number(raw.quizzesCompleted || 0) || 0);
  const totalQuizScore = Math.max(0, Number(raw.totalQuizScore || 0) || 0);

  return {
    exists: userSnap.exists,
    userId: uid,
    displayName,
    photoURL,
    totalXP,
    level,
    badgesCount,
    experimentsCompleted: completedSet.size,
    completedExperimentIds: Array.from(completedSet),
    quizzesCompleted,
    quizPoints: totalQuizScore * 10
  };
}

/**
 * Deterministic comparators matching Firestore composite indexes.
 */
export function compareEntries(category, a, b) {
  if (category === "weekly") {
    const diff = (Number(b.weeklyXP) || 0) - (Number(a.weeklyXP) || 0);
    if (diff !== 0) return diff;
    const tDiff = (Number(a.xpReachedAt) || 0) - (Number(b.xpReachedAt) || 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  if (category === "experiments") {
    const diff = (Number(b.experimentsCompleted) || 0) - (Number(a.experimentsCompleted) || 0);
    if (diff !== 0) return diff;
    const xpDiff = (Number(b.totalXP) || 0) - (Number(a.totalXP) || 0);
    if (xpDiff !== 0) return xpDiff;
    const tDiff = (Number(a.completedAt) || 0) - (Number(b.completedAt) || 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  if (category === "quiz") {
    const diff = (Number(b.quizPoints) || 0) - (Number(a.quizPoints) || 0);
    if (diff !== 0) return diff;
    const avgDiff = (Number(b.avgScore) || 0) - (Number(a.avgScore) || 0);
    if (avgDiff !== 0) return avgDiff;
    const tDiff = toEpochMs(a.updatedAt, 0) - toEpochMs(b.updatedAt, 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  // Default: global
  const diff = (Number(b.totalXP) || 0) - (Number(a.totalXP) || 0);
  if (diff !== 0) return diff;
  const tDiff = (Number(a.xpReachedAt) || 0) - (Number(b.xpReachedAt) || 0);
  if (tDiff !== 0) return tDiff;
  return String(a.userId || "").localeCompare(String(b.userId || ""));
}

/**
 * Syncs authoritative profile metadata + global ranking entry for an authenticated user.
 * Handles display name / photoURL updates cleanly across collections without letting clients
 * overwrite scores or XP directly.
 */
export async function syncProfileAndGlobal(uid, profileHint = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  const displayName = sanitizeDisplayName(profileHint.displayName || authUser.displayName, authUser.displayName);
  const photoURL = profileHint.photoURL !== undefined ? sanitizePhotoUrl(profileHint.photoURL) : authUser.photoURL;
  const nowMs = Date.now();
  const weekInfo = getKolkataWeekInfo(nowMs);

  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const globalEntry = await db.runTransaction(async (tx) => {
    const gSnap = await tx.get(globalRef);
    const prev = gSnap.exists ? (gSnap.data() || {}) : {};
    const prevXp = Number(prev.totalXP || 0);
    const targetXp = Math.max(prevXp, authUser.totalXP);
    const xpIncreased = !gSnap.exists || targetXp > prevXp;

    const existingQuizSnap = await tx.get(db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid));
    const existingQuizPoints = existingQuizSnap.exists
      ? Math.max(0, Number(existingQuizSnap.data()?.quizPoints || 0))
      : authUser.quizPoints;

    const nextGlobal = {
      userId: uid,
      displayName,
      photoURL,
      totalXP: targetXp,
      level: calculateLevelFromXp(targetXp),
      badgesCount: Math.max(Number(prev.badgesCount || 0), authUser.badgesCount),
      experimentsCompleted: Math.max(Number(prev.experimentsCompleted || 0), authUser.experimentsCompleted),
      quizPoints: Math.max(Number(prev.quizPoints || 0), existingQuizPoints),
      xpReachedAt: xpIncreased ? nowMs : Number(prev.xpReachedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(globalRef, nextGlobal, { merge: true });

    // Propagate updated displayName/photoURL to current week, experiments, and quiz docs if they exist
    const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);
    const wSnap = await tx.get(weeklyRef);
    if (wSnap.exists) {
      tx.set(weeklyRef, { displayName, photoURL, level: nextGlobal.level, badgesCount: nextGlobal.badgesCount }, { merge: true });
    }

    const expRef = db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc(uid);
    const eSnap = await tx.get(expRef);
    if (eSnap.exists) {
      tx.set(expRef, { displayName, photoURL, level: nextGlobal.level, totalXP: targetXp, badgesCount: nextGlobal.badgesCount }, { merge: true });
    } else if (authUser.experimentsCompleted > 0) {
      tx.set(expRef, {
        userId: uid,
        displayName,
        photoURL,
        experimentsCompleted: authUser.experimentsCompleted,
        completedExperimentIds: authUser.completedExperimentIds,
        level: nextGlobal.level,
        totalXP: targetXp,
        badgesCount: nextGlobal.badgesCount,
        completedAt: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
    }

    if (existingQuizSnap.exists) {
      tx.set(db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid), { displayName, photoURL, level: nextGlobal.level }, { merge: true });
    }

    return nextGlobal;
  });

  return {
    synced: true,
    globalEntry,
    weekId: weekInfo.weekId
  };
}

/**
 * Processes an idempotent, server-authoritative XP event for Global, Weekly (Asia/Kolkata), and Season rankings.
 * Weekly XP ONLY increments from verified, deduplicated challenge/milestone completions — never trusts client XP amounts
 * or unverified activity/count claims.
 */
export async function processXpEvent(uid, payload = {}, dbOverride = null, nowOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const resolvedEvent = resolveAuthoritativeXpEvent(payload);
  const { eventType, eventId, xpDelta } = resolvedEvent;

  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  if (!authUser.exists) {
    throw new Error("Authoritative user profile does not exist in Firestore.");
  }

  if (eventType === "milestone" && resolvedEvent.requiredExperiments > 0) {
    // Strictly trust authoritative Firestore users/{uid}/experiments count, never payload.completedCount
    if (authUser.experimentsCompleted < resolvedEvent.requiredExperiments) {
      throw new Error("All 14 experiments must be completed before claiming the 2000 XP milestone.");
    }
  }

  if (eventType === "experiment") {
    // Strictly trust authoritative Firestore users/{uid}/experiments/{experimentId} completion record
    if (!authUser.completedExperimentIds.includes(resolvedEvent.experimentId)) {
      throw new Error(`Experiment "${resolvedEvent.experimentId}" is not marked completed in authoritative user records.`);
    }
  }

  const displayName = sanitizeDisplayName(payload.displayName || authUser.displayName, authUser.displayName);
  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;

  const weekInfo = getKolkataWeekInfo(nowMs);
  const ledgerDocId = `${uid}_${eventId}`;
  const userRef = db.collection("users").doc(uid);
  const eventRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(ledgerDocId);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
  const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);
  const seasonMetaRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(weekInfo.seasonId);
  const seasonEntryRef = seasonMetaRef.collection("entries").doc(uid);

  const txResult = await db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      throw new Error("Authoritative user profile does not exist in Firestore.");
    }
    const uData = userSnap.data() || {};
    const completedChallenges = Array.isArray(uData.completedChallenges) ? uData.completedChallenges : [];

    // Validate challenge / milestone / experiment eligibility against trusted Firestore records
    if (eventType === "challenge") {
      if (!completedChallenges.includes(resolvedEvent.challengeId)) {
        throw new Error(`Challenge "${resolvedEvent.challengeId}" is not completed in authoritative user records.`);
      }
    } else if (eventType === "milestone") {
      const rewardRecorded = Boolean(
        completedChallenges.includes(resolvedEvent.challengeId) ||
        (uData.oneTimeRewards && uData.oneTimeRewards[resolvedEvent.milestoneKey] === true)
      );
      if (!rewardRecorded) {
        throw new Error(`Milestone "${resolvedEvent.milestoneKey}" is not completed in authoritative user records.`);
      }
    } else if (eventType === "experiment") {
      const completedExps = Array.isArray(uData.completedExperimentIds) ? uData.completedExperimentIds : [];
      if (!completedExps.includes(resolvedEvent.experimentId)) {
        throw new Error(`Experiment "${resolvedEvent.experimentId}" is not completed in authoritative user records.`);
      }
    }

    const evSnap = await tx.get(eventRef);
    if (evSnap.exists) {
      const wExisting = await tx.get(weeklyRef);
      const gExisting = await tx.get(globalRef);
      return {
        duplicate: true,
        eventId,
        weekId: weekInfo.weekId,
        weeklyXP: wExisting.exists ? Number(wExisting.data()?.weeklyXP || 0) : 0,
        totalXP: gExisting.exists ? Number(gExisting.data()?.totalXP || 0) : authUser.totalXP
      };
    }

    const gSnap = await tx.get(globalRef);
    const wSnap = await tx.get(weeklyRef);
    const sSnap = await tx.get(seasonEntryRef);

    const prevGlobal = gSnap.exists ? (gSnap.data() || {}) : {};
    const prevGlobalXp = Number(prevGlobal.totalXP || 0);
    // Authoritative lifetime XP comes from users/{uid} (already incremented before sync) or monotonic max
    const authoritativeTotalXp = Math.max(prevGlobalXp, authUser.totalXP);
    const level = calculateLevelFromXp(authoritativeTotalXp);
    const xpIncreasedGlobal = !gSnap.exists || authoritativeTotalXp > prevGlobalXp;

    const prevWeeklyXp = wSnap.exists ? Number(wSnap.data()?.weeklyXP || 0) : 0;
    const nextWeeklyXp = prevWeeklyXp + xpDelta;

    const prevSeasonXp = sSnap.exists ? Number(sSnap.data()?.seasonalXP || 0) : 0;
    const nextSeasonXp = prevSeasonXp + xpDelta;

    tx.set(eventRef, {
      userId: uid,
      eventId,
      eventType,
      xpDelta,
      weekId: weekInfo.weekId,
      seasonId: weekInfo.seasonId,
      ...(eventType === "experiment" ? { experimentId: resolvedEvent.experimentId } : {}),
      reason: typeof payload.reason === "string" ? payload.reason.slice(0, 140) : "",
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    tx.set(globalRef, {
      userId: uid,
      displayName,
      photoURL,
      totalXP: authoritativeTotalXp,
      level,
      badgesCount: Math.max(Number(prevGlobal.badgesCount || 0), authUser.badgesCount),
      experimentsCompleted: Math.max(Number(prevGlobal.experimentsCompleted || 0), authUser.experimentsCompleted),
      quizPoints: Math.max(Number(prevGlobal.quizPoints || 0), authUser.quizPoints),
      xpReachedAt: xpIncreasedGlobal ? nowMs : Number(prevGlobal.xpReachedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    tx.set(weeklyRef, {
      userId: uid,
      displayName,
      photoURL,
      weeklyXP: nextWeeklyXp,
      weekId: weekInfo.weekId,
      level,
      badgesCount: authUser.badgesCount,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    tx.set(seasonMetaRef, {
      seasonId: weekInfo.seasonId,
      status: "active",
      timezone: weekInfo.timezone,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    tx.set(seasonEntryRef, {
      userId: uid,
      displayName,
      photoURL,
      seasonalXP: nextSeasonXp,
      seasonId: weekInfo.seasonId,
      level,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    return {
      duplicate: false,
      eventId,
      xpDelta,
      weekId: weekInfo.weekId,
      seasonId: weekInfo.seasonId,
      weeklyXP: nextWeeklyXp,
      totalXP: authoritativeTotalXp,
      level
    };
  });

  return txResult;
}

/**
 * Syncs verified unique experiment completions from users/{uid}/experiments (where completed === true).
 * Never counts uncompleted page visits or duplicate completions of the same experiment.
 */
export async function syncExperimentCompletion(uid, payload = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = Date.now();
  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  const displayName = sanitizeDisplayName(payload.displayName || authUser.displayName, authUser.displayName);
  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;

  const targetCanon = payload.experimentId ? normalizeExperimentId(payload.experimentId) : null;
  if (payload.experimentId && !targetCanon) {
    throw new Error(`Invalid experimentId: "${payload.experimentId}".`);
  }

  // Server checks Firestore subcollection for genuine completion record
  if (targetCanon && !authUser.completedExperimentIds.includes(targetCanon)) {
    return {
      synced: false,
      reason: "Experiment is not marked completed in authoritative user records.",
      experimentsCompleted: authUser.experimentsCompleted
    };
  }

  const expRef = db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const entry = await db.runTransaction(async (tx) => {
    const eSnap = await tx.get(expRef);
    const gSnap = await tx.get(globalRef);
    const prev = eSnap.exists ? (eSnap.data() || {}) : {};
    const prevIds = Array.isArray(prev.completedExperimentIds) ? prev.completedExperimentIds : [];
    const mergedIds = Array.from(new Set([...prevIds, ...authUser.completedExperimentIds]));
    const countIncreased = !eSnap.exists || mergedIds.length > prevIds.length;

    const prevGlobalXp = gSnap.exists ? Number(gSnap.data()?.totalXP || 0) : 0;
    const totalXP = Math.max(prevGlobalXp, authUser.totalXP);
    const level = calculateLevelFromXp(totalXP);

    const nextExpDoc = {
      userId: uid,
      displayName,
      photoURL,
      experimentsCompleted: mergedIds.length,
      completedExperimentIds: mergedIds,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      completedAt: countIncreased ? nowMs : Number(prev.completedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(expRef, nextExpDoc, { merge: true });
    tx.set(globalRef, {
      userId: uid,
      displayName,
      photoURL,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      experimentsCompleted: mergedIds.length,
      xpReachedAt: gSnap.exists ? Number(gSnap.data()?.xpReachedAt || nowMs) : nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    return nextExpDoc;
  });

  return {
    synced: true,
    entry
  };
}

/**
 * Validates and records quiz performance on the backend.
 * Rejects arbitrary client scores unless backed either by:
 *   1) server-side answer verification against quiz banks, OR
 *   2) an authentic Firestore attempt document in users/{uid}/quizAttempts/{attemptId}.
 * Prevents duplicate point awards for the same submission/attemptId.
 */
export async function syncQuizSubmission(uid, payload = {}, dbOverride = null, nowOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const submissionKey = sanitizeKeySegment(payload.attemptId || payload.submissionId);
  if (!submissionKey) {
    throw new Error("submissionId or attemptId is required for idempotent quiz synchronization.");
  }

  let validatedScore = 0;
  let validatedTotal = 10;
  let validatedQuizId = String(payload.quizId || "").trim();

  if (Array.isArray(payload.answers) && payload.answers.length > 0) {
    // Mode A: Full server-side answer validation against authoritative 10-question quiz scale
    const bank = getQuizBank(payload.experimentId || payload.quizId || "projectile");
    validatedQuizId = bank.quizId || validatedQuizId || `${bank.experimentId}-mastery-quiz`;
    const byId = new Map(bank.questions.map((q) => [String(q.id), q]));

    const seenQIds = new Set();
    let correct = 0;
    for (const ans of payload.answers.slice(0, 10)) {
      const qId = String(ans?.questionId ?? ans?.id ?? "");
      if (!qId || seenQIds.has(qId)) continue;
      seenQIds.add(qId);
      const qObj = byId.get(qId);
      if (qObj && ans.chosenOption === (qObj.correct_option || qObj.answer)) {
        correct += 1;
      }
    }
    validatedTotal = 10;
    validatedScore = Math.min(correct, validatedTotal);
  } else if (payload.attemptId) {
    // Mode B: Verify persisted Firestore attempt document in users/{uid}/quizAttempts/{attemptId}
    const attemptSnap = await db.collection("users").doc(uid).collection("quizAttempts").doc(String(payload.attemptId)).get();
    if (!attemptSnap.exists) {
      throw new Error("Authoritative quiz attempt record not found in Firestore.");
    }
    const attempt = attemptSnap.data() || {};
    validatedTotal = Math.min(10, Math.max(1, Number(attempt.totalQuestions || 10)));
    const rawScore = Number(attempt.score);
    if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > validatedTotal) {
      throw new Error("Invalid quiz attempt score bounds.");
    }
    validatedScore = Math.floor(rawScore);
    validatedQuizId = String(attempt.quizId || validatedQuizId || "kinematics-mastery-quiz");
  } else {
    throw new Error("Quiz submission must provide answers or a verified Firestore attemptId.");
  }

  const earnedPoints = calculateQuizXpReward(validatedScore, validatedTotal);
  const pct = Math.round((validatedScore / validatedTotal) * 100);
  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  const displayName = sanitizeDisplayName(payload.displayName || authUser.displayName, authUser.displayName);
  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;
  const weekInfo = getKolkataWeekInfo(nowMs);

  const ledgerRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(`${uid}_quiz_${submissionKey}`);
  const quizLbRef = db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
  const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);

  const result = await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    const qSnap = await tx.get(quizLbRef);
    if (ledgerSnap.exists) {
      return {
        duplicate: true,
        entry: qSnap.exists ? qSnap.data() : null
      };
    }

    const gSnap = await tx.get(globalRef);
    const wSnap = await tx.get(weeklyRef);
    const prevQ = qSnap.exists ? (qSnap.data() || {}) : {};
    const prevCount = Number(prevQ.quizzesCompleted || 0);
    const prevPoints = Number(prevQ.quizPoints || 0);
    const prevSumPct = Number(prevQ.cumulativePercentage || (Number(prevQ.avgScore || 0) * prevCount));

    const nextCount = prevCount + 1;
    const nextPoints = prevPoints + earnedPoints;
    const nextSumPct = prevSumPct + pct;
    const nextAvg = Math.round((nextSumPct / nextCount) * 10) / 10;
    const nextBest = Math.max(Number(prevQ.bestScore || 0), validatedScore);

    const prevGlobalXp = gSnap.exists ? Number(gSnap.data()?.totalXP || 0) : 0;
    const totalXP = Math.max(prevGlobalXp, authUser.totalXP);
    const level = calculateLevelFromXp(totalXP);

    const prevWeeklyXp = wSnap.exists ? Number(wSnap.data()?.weeklyXP || 0) : 0;
    const nextWeeklyXp = prevWeeklyXp + earnedPoints;

    tx.set(ledgerRef, {
      userId: uid,
      eventType: "quiz",
      submissionId: submissionKey,
      quizId: validatedQuizId,
      score: validatedScore,
      totalQuestions: validatedTotal,
      earnedPoints,
      weekId: weekInfo.weekId,
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    const nextQuizDoc = {
      userId: uid,
      displayName,
      photoURL,
      quizPoints: nextPoints,
      quizzesCompleted: nextCount,
      avgScore: nextAvg,
      cumulativePercentage: nextSumPct,
      bestScore: nextBest,
      lastQuizId: validatedQuizId,
      level,
      badgesCount: authUser.badgesCount,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(quizLbRef, nextQuizDoc, { merge: true });
    tx.set(globalRef, {
      userId: uid,
      displayName,
      photoURL,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      quizPoints: nextPoints,
      xpReachedAt: gSnap.exists ? Number(gSnap.data()?.xpReachedAt || nowMs) : nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    if (earnedPoints > 0) {
      tx.set(weeklyRef, {
        userId: uid,
        displayName,
        photoURL,
        weeklyXP: nextWeeklyXp,
        weekId: weekInfo.weekId,
        level,
        badgesCount: authUser.badgesCount,
        xpReachedAt: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
    }

    return {
      duplicate: false,
      validatedScore,
      validatedTotal,
      earnedPoints,
      entry: nextQuizDoc
    };
  });

  return result;
}

/**
 * Strips any accidental private fields and converts timestamps into serializable numbers/ISO strings.
 */
export function formatPublicLeaderboardRow(docData, rank, movement = null) {
  if (!docData) return null;
  return {
    rank,
    userId: docData.userId,
    displayName: sanitizeDisplayName(docData.displayName),
    photoURL: sanitizePhotoUrl(docData.photoURL),
    totalXP: Math.max(0, Number(docData.totalXP || 0)),
    weeklyXP: Math.max(0, Number(docData.weeklyXP || 0)),
    level: Math.max(1, Number(docData.level || calculateLevelFromXp(docData.totalXP || 0))),
    badgesCount: Math.max(0, Number(docData.badgesCount || 0)),
    experimentsCompleted: Math.max(0, Number(docData.experimentsCompleted || 0)),
    quizPoints: Math.max(0, Number(docData.quizPoints || 0)),
    quizzesCompleted: Math.max(0, Number(docData.quizzesCompleted || 0)),
    avgScore: Math.max(0, Number(docData.avgScore || 0)),
    weekId: docData.weekId || null,
    movement,
    updatedAtMs: Number(docData.updatedAtMs || toEpochMs(docData.updatedAt, 0))
  };
}

function buildCategoryQuery(db, category, limitCount, weekId) {
  if (category === "weekly") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
      .where("weekId", "==", weekId)
      .orderBy("weeklyXP", "desc")
      .orderBy("xpReachedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  if (category === "experiments") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS)
      .orderBy("experimentsCompleted", "desc")
      .orderBy("totalXP", "desc")
      .orderBy("completedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  if (category === "quiz") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.QUIZ)
      .orderBy("quizPoints", "desc")
      .orderBy("avgScore", "desc")
      .orderBy("updatedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  return db
    .collection(LEADERBOARD_COLLECTIONS.GLOBAL)
    .orderBy("totalXP", "desc")
    .orderBy("xpReachedAt", "asc")
    .orderBy("userId", "asc")
    .limit(limitCount);
}

function getCollectionNameForCategory(category) {
  if (category === "weekly") return LEADERBOARD_COLLECTIONS.WEEKLY;
  if (category === "experiments") return LEADERBOARD_COLLECTIONS.EXPERIMENTS;
  if (category === "quiz") return LEADERBOARD_COLLECTIONS.QUIZ;
  return LEADERBOARD_COLLECTIONS.GLOBAL;
}

function getPrimaryScoreField(category) {
  if (category === "weekly") return "weeklyXP";
  if (category === "experiments") return "experimentsCompleted";
  if (category === "quiz") return "quizPoints";
  return "totalXP";
}

/**
 * Looks up a single user's rank, movement (strictly from real historical data when available),
 * and gap to overtake the next-ranked user without loading the entire user collection.
 */
export async function getUserRankLookup(category, uid, options = {}, dbOverride = null) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw new Error(`Invalid leaderboard category "${category}".`);
  }
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      ranked: false,
      category,
      userId: uid,
      rank: null,
      movement: null,
      xpToNextRank: null,
      nextRival: null,
      entry: null
    };
  }
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const targetWeekId = options.weekId || weekInfo.weekId;
  const collName = getCollectionNameForCategory(category);
  const docId = category === "weekly" ? `${targetWeekId}_${uid}` : uid;

  const userSnap = await db.collection(collName).doc(docId).get();
  if (!userSnap.exists) {
    // Also attach global stats snapshot if available
    let globalStats = null;
    if (category !== "global") {
      const gSnap = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid).get();
      if (gSnap.exists) globalStats = formatPublicLeaderboardRow(gSnap.data(), null, null);
    }
    return {
      ranked: false,
      category,
      userId: uid,
      rank: null,
      movement: null,
      xpToNextRank: null,
      nextRival: null,
      entry: globalStats
    };
  }

  const userData = userSnap.data() || {};
  const primaryField = getPrimaryScoreField(category);
  const userPrimaryVal = Number(userData[primaryField] || 0);

  // Count strictly ahead by primary metric using indexed count query when supported
  let aheadCount = 0;
  try {
    let baseAhead = db.collection(collName);
    if (category === "weekly") baseAhead = baseAhead.where("weekId", "==", targetWeekId);
    const higherQuery = baseAhead.where(primaryField, ">", userPrimaryVal);
    if (typeof higherQuery.count === "function") {
      const countRes = await higherQuery.count().get();
      aheadCount += Number(countRes.data().count || 0);
    } else {
      const higherSnaps = await higherQuery.get();
      aheadCount += higherSnaps.size;
    }

    // Check deterministic ties at the exact same primary score
    let tieQuery = db.collection(collName);
    if (category === "weekly") tieQuery = tieQuery.where("weekId", "==", targetWeekId);
    const tieSnaps = await tieQuery.where(primaryField, "==", userPrimaryVal).get();
    tieSnaps.forEach((tDoc) => {
      const tData = tDoc.data() || {};
      if (tData.userId !== uid && compareEntries(category, tData, userData) < 0) {
        aheadCount += 1;
      }
    });
  } catch (_) {
    // Fallback if composite index missing in local setup: sort ordered query slice
    const allSnaps = await db.collection(collName).get();
    const list = [];
    allSnaps.forEach((d) => {
      const dd = d.data() || {};
      if (category !== "weekly" || dd.weekId === targetWeekId) list.push(dd);
    });
    list.sort((a, b) => compareEntries(category, a, b));
    const idx = list.findIndex((x) => x.userId === uid);
    aheadCount = idx >= 0 ? idx : 0;
  }

  const rank = aheadCount + 1;

  // Determine real rank movement strictly from historical data when available (never fabricated)
  let movement = null;
  if (category === "weekly") {
    const prevDocId = `${weekInfo.previousWeekId}_${uid}`;
    const prevSnap = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(prevDocId).get();
    if (prevSnap.exists) {
      const prevRank = await computeRankInPeriod(db, "weekly", uid, weekInfo.previousWeekId);
      if (prevRank) {
        movement = prevRank - rank;
      }
    }
  } else {
    const histSnap = await db.collection(LEADERBOARD_COLLECTIONS.HISTORY).doc(`${category}_latest_${uid}`).get();
    if (histSnap.exists && typeof histSnap.data()?.rank === "number") {
      movement = histSnap.data().rank - rank;
    }
  }

  // Compute score needed to overtake the student immediately above
  let xpToNextRank = null;
  let nextRival = null;
  if (rank > 1) {
    try {
      let aboveBase = db.collection(collName);
      if (category === "weekly") aboveBase = aboveBase.where("weekId", "==", targetWeekId);
      const aboveSnaps = await aboveBase
        .where(primaryField, ">", userPrimaryVal)
        .orderBy(primaryField, "asc")
        .limit(1)
        .get();
      if (!aboveSnaps.empty) {
        const rival = aboveSnaps.docs[0].data();
        const gap = Math.max(1, Number(rival[primaryField] || 0) - userPrimaryVal);
        xpToNextRank = gap;
        nextRival = {
          displayName: sanitizeDisplayName(rival.displayName),
          score: Number(rival[primaryField] || 0)
        };
      }
    } catch (_) {
      // Optional enrichment if secondary asc index is not built
    }
  }

  const entry = formatPublicLeaderboardRow(userData, rank, movement);

  // Merge user's current weekly XP when viewing Global Your Ranking card
  let currentWeeklyXP = entry.weeklyXP;
  if (category !== "weekly") {
    const wSnap = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`).get();
    if (wSnap.exists) currentWeeklyXP = Number(wSnap.data()?.weeklyXP || 0);
  }

  return {
    ranked: true,
    category,
    userId: uid,
    rank,
    movement,
    xpToNextRank,
    nextRival,
    entry: {
      ...entry,
      weeklyXP: currentWeeklyXP
    }
  };
}

async function computeRankInPeriod(db, category, uid, weekId) {
  const collName = getCollectionNameForCategory(category);
  const docSnap = await db.collection(collName).doc(`${weekId}_${uid}`).get();
  if (!docSnap.exists) return null;
  const userData = docSnap.data() || {};
  const primaryField = getPrimaryScoreField(category);
  const userVal = Number(userData[primaryField] || 0);
  const higher = await db
    .collection(collName)
    .where("weekId", "==", weekId)
    .where(primaryField, ">", userVal)
    .get();
  let ahead = higher.size;
  const ties = await db
    .collection(collName)
    .where("weekId", "==", weekId)
    .where(primaryField, "==", userVal)
    .get();
  ties.forEach((t) => {
    const td = t.data() || {};
    if (td.userId !== uid && compareEntries(category, td, userData) < 0) ahead += 1;
  });
  return ahead + 1;
}

/**
 * Fetches paginated rankings (default 50, max 50) using Firestore orderBy + limit + startAfter cursor.
 */
export async function fetchLeaderboard(category = "global", options = {}, dbOverride = null) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw new Error(`Invalid leaderboard category "${category}".`);
  }
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      category,
      entries: [],
      pagination: { limit: 50, cursor: null, nextCursor: null, nextOffset: 0, hasMore: false },
      meta: {
        timezone: "Asia/Kolkata",
        weekId: null,
        activeWeekId: null,
        previousWeekId: null,
        seasonId: null,
        weekStartAt: null,
        weekEndAt: null,
        msUntilReset: 0,
        weeklyChampion: null
      },
      myRanking: null
    };
  }
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const targetWeekId = options.weekId || weekInfo.weekId;
  const limitNum = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(options.limit || DEFAULT_PAGE_SIZE)));
  const cursorId = options.cursor ? String(options.cursor) : null;
  const collName = getCollectionNameForCategory(category);

  let docsList = [];
  let startOffset = 0;

  try {
    // Query limit + 1 to detect hasMore cleanly without counting entire database
    let q = buildCategoryQuery(db, category, limitNum + 1, targetWeekId);
    if (cursorId) {
      const cursorSnap = await db.collection(collName).doc(cursorId).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
      if (Number.isFinite(Number(options.offset))) {
        startOffset = Math.max(0, Number(options.offset));
      }
    }
    const snaps = await q.get();
    snaps.forEach((d) => docsList.push({ id: d.id, data: d.data() }));
  } catch (err) {
    // Graceful indexed fallback when composite index is still provisioning
    let baseQ = db.collection(collName);
    if (category === "weekly") baseQ = baseQ.where("weekId", "==", targetWeekId);
    const snaps = await baseQ.get();
    const all = [];
    snaps.forEach((d) => all.push({ id: d.id, data: d.data() }));
    all.sort((a, b) => compareEntries(category, a.data, b.data));
    if (cursorId) {
      const idx = all.findIndex((item) => item.id === cursorId);
      if (idx >= 0) {
        startOffset = idx + 1;
        docsList = all.slice(startOffset, startOffset + limitNum + 1);
      } else {
        docsList = all.slice(0, limitNum + 1);
      }
    } else {
      docsList = all.slice(0, limitNum + 1);
    }
  }

  const hasMore = docsList.length > limitNum;
  const pageDocs = hasMore ? docsList.slice(0, limitNum) : docsList;
  const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

  // Build weekly movement map from real previousWeek data for visible page rows (when category === "weekly")
  const prevRanksByUid = new Map();
  if (category === "weekly" && pageDocs.length > 0) {
    try {
      const prevTopSnaps = await db
        .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
        .where("weekId", "==", weekInfo.previousWeekId)
        .orderBy("weeklyXP", "desc")
        .orderBy("xpReachedAt", "asc")
        .orderBy("userId", "asc")
        .limit(100)
        .get();
      let r = 1;
      prevTopSnaps.forEach((d) => {
        const dd = d.data() || {};
        if (dd.userId) prevRanksByUid.set(dd.userId, r++);
      });
    } catch (_) {
      const prevSnaps = await db
        .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
        .where("weekId", "==", weekInfo.previousWeekId)
        .get();
      const prevList = [];
      prevSnaps.forEach((d) => prevList.push(d.data() || {}));
      prevList.sort((a, b) => compareEntries("weekly", a, b));
      prevList.forEach((item, idx) => {
        if (item.userId) prevRanksByUid.set(item.userId, idx + 1);
      });
    }
  }

  const entries = pageDocs.map((item, idx) => {
    const rank = startOffset + idx + 1;
    let movement = null;
    if (category === "weekly" && prevRanksByUid.has(item.data?.userId)) {
      movement = prevRanksByUid.get(item.data.userId) - rank;
    }
    return formatPublicLeaderboardRow(item.data, rank, movement);
  });

  // Determine Weekly Champion (current week top 1, plus previous week champion if available)
  let weeklyChampion = null;
  if (category === "weekly") {
    if (!cursorId && entries.length > 0) {
      weeklyChampion = { ...entries[0], period: targetWeekId, status: targetWeekId === weekInfo.weekId ? "leading" : "champion" };
    } else {
      try {
        const champSnaps = await buildCategoryQuery(db, "weekly", 1, weekInfo.previousWeekId).get();
        if (!champSnaps.empty) {
          weeklyChampion = { ...formatPublicLeaderboardRow(champSnaps.docs[0].data(), 1, null), period: weekInfo.previousWeekId, status: "champion" };
        }
      } catch (_) {}
    }
  }

  let myRanking = null;
  if (options.uid) {
    myRanking = await getUserRankLookup(category, options.uid, { weekId: targetWeekId, now: options.now }, db);
  }

  // If Global / All-Time Leadership ranking is requested alongside non-global tabs, include user's allTimeRank lookup
  const globalRankMap = new Map();
  if (entries.length > 0 && category !== "global") {
    try {
      const gTopSnaps = await buildCategoryQuery(db, "global", 100).get();
      let gr = 1;
      gTopSnaps.forEach((gd) => {
        const d = gd.data() || {};
        if (d.userId) globalRankMap.set(d.userId, gr++);
      });
    } catch (_) {}
  }

  const enrichedEntries = entries.map((e) => ({
    ...e,
    allTimeRank: category === "global" ? e.rank : (globalRankMap.get(e.userId) || null)
  }));

  return {
    category,
    entries: enrichedEntries,
    pagination: {
      limit: limitNum,
      cursor: cursorId,
      nextCursor,
      nextOffset: startOffset + pageDocs.length,
      hasMore
    },
    meta: {
      timezone: weekInfo.timezone,
      weekId: targetWeekId,
      activeWeekId: weekInfo.weekId,
      previousWeekId: weekInfo.previousWeekId,
      seasonId: weekInfo.seasonId,
      weekStartAt: weekInfo.weekStartAt,
      weekEndAt: weekInfo.weekEndAt,
      msUntilReset: weekInfo.msUntilReset,
      weeklyChampion
    },
    myRanking
  };
}

/**
 * Verifies if the authenticated user finished Rank #1 in the previous Asia/Kolkata week
 * and atomically awards +100 XP ONCE for that weekId (`weekly_champion_<previousWeekId>`).
 */
export async function claimWeeklyChampionReward(uid, dbOverride = null, nowOverride = null) {
  if (!uid) {
    throw new Error("Authenticated uid is required to claim weekly champion reward.");
  }
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const weekInfo = getKolkataWeekInfo(nowMs);
  const prevWeekId = weekInfo.previousWeekId;

  let prevEntries = [];
  try {
    const snaps = await buildCategoryQuery(db, "weekly", 3, prevWeekId).get();
    snaps.forEach((d) => prevEntries.push(d.data() || {}));
  } catch (_) {
    const snaps = await db
      .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
      .where("weekId", "==", prevWeekId)
      .get();
    snaps.forEach((d) => prevEntries.push(d.data() || {}));
    prevEntries.sort((a, b) => compareEntries("weekly", a, b));
  }

  const winner = prevEntries[0];
  if (!winner || Number(winner.weeklyXP || 0) <= 0 || winner.userId !== uid) {
    return {
      awarded: false,
      eligible: false,
      xpAwarded: 0,
      previousWeekId: prevWeekId
    };
  }

  const rewardXp = 100;
  const eventId = `weekly_champion_${prevWeekId}`;
  const ledgerRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(`${uid}_${eventId}`);
  const userRef = db.collection("users").doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const txRes = await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (ledgerSnap.exists) {
      return { awarded: false, eligible: true, alreadyAwarded: true, xpAwarded: 0, previousWeekId: prevWeekId };
    }

    const userSnap = await tx.get(userRef);
    const globalSnap = await tx.get(globalRef);
    const currentUserXp = userSnap.exists ? Math.max(0, Number(userSnap.data()?.totalXP ?? userSnap.data()?.xp ?? 0)) : 0;
    const prevGlobalXp = globalSnap.exists ? Math.max(0, Number(globalSnap.data()?.totalXP || 0)) : 0;
    const baseTotalXp = Math.max(currentUserXp, prevGlobalXp);
    const nextTotalXp = baseTotalXp + rewardXp;
    const nextLevel = calculateLevelFromXp(nextTotalXp);

    tx.set(ledgerRef, {
      userId: uid,
      eventId,
      eventType: "weekly_champion",
      xpDelta: rewardXp,
      weekId: prevWeekId,
      reason: `Weekly #1 Champion Reward (${prevWeekId})`,
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    tx.set(userRef, {
      totalXP: nextTotalXp,
      level: nextLevel,
      weeklyChampionWeeks: FieldValue.arrayUnion(prevWeekId),
      updatedAt: new Date(nowMs).toISOString()
    }, { merge: true });

    const gData = globalSnap.exists ? (globalSnap.data() || {}) : {};
    tx.set(globalRef, {
      userId: uid,
      displayName: sanitizeDisplayName(gData.displayName || winner.displayName),
      photoURL: gData.photoURL !== undefined ? sanitizePhotoUrl(gData.photoURL) : sanitizePhotoUrl(winner.photoURL),
      totalXP: nextTotalXp,
      level: nextLevel,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    return {
      awarded: true,
      eligible: true,
      alreadyAwarded: false,
      xpAwarded: rewardXp,
      previousWeekId: prevWeekId,
      totalXP: nextTotalXp,
      level: nextLevel
    };
  });

  return txRes;
}

/**
 * Retrieves seasonal metadata and recent season leader entries.
 */
export async function getSeasonsOverview(options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const seasonsSnap = await db.collection(LEADERBOARD_COLLECTIONS.SEASONS).limit(8).get();
  const seasons = [];
  seasonsSnap.forEach((docSnap) => {
    seasons.push({ id: docSnap.id, ...(docSnap.data() || {}) });
  });

  return {
    current: weekInfo,
    seasons
  };
}

// ============================================================================
// DAILY LEADERBOARD FUNCTIONS
// ============================================================================

const DAILY_COLLECTIONS = {
  DAILY_SNAPSHOTS: "leaderboard_daily_snapshots",
  DAILY_STATS: "leaderboard_daily_stats",
  DAILY_CHAMPIONS: "leaderboard_daily_champions",
  DAILY_CLIMBERS: "leaderboard_daily_climbers",
  HISTORY: "leaderboard_history"
};

function getDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const yyyy = istDate.getUTCFullYear();
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(istDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getPreviousDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const prevDate = new Date(istDate.getTime() - 24 * 60 * 60 * 1000);
  const yyyy = prevDate.getUTCFullYear();
  const mm = String(prevDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(prevDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Fetches the daily leaderboard snapshot for a specific period.
 */
export async function fetchDailySnapshot(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      success: true,
      periodId: periodId || getDailyPeriodId(options.now || Date.now()),
      snapshot: null,
      entries: [],
      champion: null,
      biggestClimber: null,
      meta: { exists: false }
    };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_SNAPSHOTS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return {
      success: true,
      periodId: targetPeriodId,
      snapshot: null,
      entries: [],
      champion: null,
      biggestClimber: null,
      meta: { exists: false }
    };
  }

  const data = snap.data() || {};
  const entries = data.topEntries || [];
  const champion = data.champion || null;
  const biggestClimber = data.biggestClimber || null;

  // Attach global rank to champion
  if (champion) {
    try {
      const globalLookup = await getUserRankLookup("global", champion.userId, { now: options.now }, db);
      if (globalLookup.ranked) {
        champion.globalRank = globalLookup.rank;
      }
    } catch (_) {}
  }

  return {
    success: true,
    periodId: targetPeriodId,
    snapshot: data,
    entries,
    champion,
    biggestClimber,
    meta: {
      exists: true,
      processed: data.processed || false,
      processedAtMs: data.processedAtMs || 0,
      totalStudentsTracked: data.totalStudentsTracked || 0
    }
  };
}

/**
 * Fetches the daily champion for a specific period.
 */
export async function fetchDailyChampion(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), champion: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_CHAMPIONS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, champion: null };
  }

  const champion = snap.data() || {};

  // Attach global rank
  try {
    const globalLookup = await getUserRankLookup("global", champion.userId, { now: options.now }, db);
    if (globalLookup.ranked) {
      champion.globalRank = globalLookup.rank;
    }
  } catch (_) {}

  return { success: true, periodId: targetPeriodId, champion };
}

/**
 * Fetches the biggest climber for a specific period.
 */
export async function fetchBiggestClimber(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), climber: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_CLIMBERS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, climber: null };
  }

  return { success: true, periodId: targetPeriodId, climber: snap.data() };
}

/**
 * Fetches daily stats for a specific period.
 */
export async function fetchDailyStats(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), stats: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_STATS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, stats: null };
  }

  return { success: true, periodId: targetPeriodId, stats: snap.data() };
}

/**
 * Fetches historical daily ranks for a specific user.
 */
export async function fetchUserDailyHistory(uid, options = {}, dbOverride = null) {
  if (!uid) throw new Error("User ID is required.");

  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, userId: uid, history: [] };
  }
  const limit = Math.min(50, Math.max(1, Number(options.limit || 30)));

  let docsList = [];
  try {
    const snaps = await db.collection(DAILY_COLLECTIONS.HISTORY)
      .where("userId", "==", uid)
      .where("category", "==", "daily")
      .orderBy("periodId", "desc")
      .limit(limit)
      .get();
    snaps.forEach((docSnap) => docsList.push(docSnap.data()));
  } catch (_) {
    const rawSnaps = await db.collection(DAILY_COLLECTIONS.HISTORY)
      .where("userId", "==", uid)
      .get();
    rawSnaps.forEach((docSnap) => {
      const d = docSnap.data() || {};
      if (d.category === "daily") docsList.push(d);
    });
    docsList.sort((a, b) => String(b.periodId || "").localeCompare(String(a.periodId || "")));
    docsList = docsList.slice(0, limit);
  }

  return { success: true, userId: uid, history: docsList };
}

/**
 * Fetches the latest daily rank for a specific user (quick lookup).
 */
export async function fetchUserLatestDailyRank(uid, options = {}, dbOverride = null) {
  if (!uid) throw new Error("User ID is required.");

  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, userId: uid, latest: null };
  }

  const snap = await db.collection(DAILY_COLLECTIONS.HISTORY).doc(`daily_latest_${uid}`).get();

  if (!snap.exists) {
    return { success: true, userId: uid, latest: null };
  }

  return { success: true, userId: uid, latest: snap.data() };
}

/**
 * Gets the current day's period ID and previous day's period ID.
 */
export function getDailyPeriodInfo(nowMs = Date.now()) {
  return {
    currentPeriodId: getDailyPeriodId(nowMs),
    previousPeriodId: getPreviousDailyPeriodId(nowMs)
  };
}

/**
 * One-time server-side backfill: populates leaderboard_global (and leaderboard_weekly,
 * leaderboard_seasons/entries) from verified server-side XP event records in
 * leaderboard_xp_events.
 *
 * SECURITY: users/{uid}.totalXP is client-writable (Firestore rules allow owner write)
 * and is therefore NOT trusted. Verified XP is derived exclusively from
 * leaderboard_xp_events, which is write-protected (allow read, write: if false) and
 * can only be written by the Firebase Admin SDK via processXpEvent(). Each event's
 * xpDelta is validated against AUTHORITATIVE_CHALLENGE_XP / AUTHORITATIVE_MILESTONE_REWARDS
 * server-side catalogs before being recorded.
 *
 * Users with no verified leaderboard_xp_events records are EXCLUDED rather than
 * publishing potentially manipulated scores.
 *
 * Idempotent: safe to run multiple times. Uses merge:true so it never duplicates records.
 * Never overwrites existing leaderboard records with lower or unverified XP.
 * Protected by cronAuthMiddleware on the route.
 */
export async function backfillLeaderboard(options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: false, error: "Firestore unavailable.", backfilled: 0, skipped: 0 };
  }

  try {
    const nowMs = Date.now();
    const weekInfo = getKolkataWeekInfo(nowMs);

    // Trusted source: leaderboard_xp_events (server-only write-protected ledger)
    const eventsSnap = await db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).get();
    const eventDocs = eventsSnap.docs;

    // Aggregate verified XP per user from server-validated events
    const userVerifiedXp = new Map();    // uid -> { totalXp, weeklyXp: Map<weekId, xp>, seasonalXp: Map<seasonId, xp>, displayName, photoURL, eventCount }
    for (const docSnap of eventDocs) {
      const data = docSnap.data() || {};
      const uid = data.userId;
      const xpDelta = Number(data.xpDelta || 0);
      const weekId = data.weekId;
      const seasonId = data.seasonId;
      const displayName = data.displayName || null;
      const photoURL = data.photoURL || null;

      if (!uid || !Number.isFinite(xpDelta) || xpDelta <= 0) continue;

      let userAgg = userVerifiedXp.get(uid);
      if (!userAgg) {
        userAgg = {
          totalXp: 0,
          weeklyXp: new Map(),
          seasonalXp: new Map(),
          displayName,
          photoURL,
          eventCount: 0
        };
        userVerifiedXp.set(uid, userAgg);
      }

      userAgg.totalXp += xpDelta;
      if (weekId) {
        userAgg.weeklyXp.set(weekId, (userAgg.weeklyXp.get(weekId) || 0) + xpDelta);
      }
      if (seasonId) {
        userAgg.seasonalXp.set(seasonId, (userAgg.seasonalXp.get(seasonId) || 0) + xpDelta);
      }
      userAgg.eventCount++;
    }

    if (userVerifiedXp.size === 0) {
      return {
        success: true,
        backfilled: 0,
        skipped: 0,
        totalUsers: 0,
        weekId: weekInfo.weekId,
        message: "No verified XP events found. Nothing to backfill."
      };
    }

    // Read existing leaderboard_global records to avoid overwriting with lower/unverified XP
    const existingGlobalDocs = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).get();
    const existingGlobal = new Map();
    existingGlobalDocs.forEach((d) => {
      existingGlobal.set(d.id, d.data() || {});
    });

    let backfilled = 0;
    let skipped = 0;
    const errors = [];
    let batch = db.batch();
    let batchOps = 0;

    const commitBatch = async () => {
      if (batchOps === 0) return;
      try {
        await batch.commit();
      } catch (err) {
        errors.push({ error: `Batch commit failed: ${err.message}` });
      }
      batch = db.batch();
      batchOps = 0;
    };

    for (const [uid, agg] of userVerifiedXp) {
      const verifiedTotalXp = agg.totalXp;
      const level = calculateLevelFromXp(verifiedTotalXp);

      // Check existing leaderboard_global record — never overwrite with lower/unverified XP
      const existing = existingGlobal.get(uid);
      const existingTotalXp = existing ? Number(existing.totalXP || 0) : 0;
      if (existing && existingTotalXp > verifiedTotalXp) {
        // Existing record has higher XP (from a newer verified event); skip to avoid regression
        skipped++;
        continue;
      }

      // Global leaderboard entry — only write verified XP
      const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
      batch.set(globalRef, {
        userId: uid,
        displayName: agg.displayName,
        photoURL: agg.photoURL,
        totalXP: verifiedTotalXp,
        level,
        badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
        experimentsCompleted: existing ? Number(existing.experimentsCompleted || 0) : 0,
        quizPoints: existing ? Number(existing.quizPoints || 0) : 0,
        xpReachedAt: existing ? Number(existing.xpReachedAt || nowMs) : nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
      batchOps++;

      // Weekly leaderboard entries — one doc per week the user earned verified XP
      for (const [wkId, wkXp] of agg.weeklyXp) {
        const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${wkId}_${uid}`);
        batch.set(weeklyRef, {
          userId: uid,
          displayName: agg.displayName,
          photoURL: agg.photoURL,
          weeklyXP: wkXp,
          weekId: wkId,
          level,
          badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
          xpReachedAt: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
          updatedAtMs: nowMs
        }, { merge: true });
        batchOps++;
      }

      // Seasonal leaderboard entries — one doc per season
      for (const [seasonId, seasonXp] of agg.seasonalXp) {
        const seasonMetaRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(seasonId);
        batch.set(seasonMetaRef, {
          seasonId,
          status: "active",
          timezone: weekInfo.timezone,
          updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });
        batchOps++;

        const seasonEntryRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(seasonId).collection("entries").doc(uid);
        batch.set(seasonEntryRef, {
          userId: uid,
          displayName: agg.displayName,
          photoURL: agg.photoURL,
          seasonalXP: seasonXp,
          seasonId,
          level,
          xpReachedAt: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
          updatedAtMs: nowMs
        }, { merge: true });
        batchOps++;
      }

      backfilled++;

      if (batchOps >= 450) {
        await commitBatch();
      }
    }

    await commitBatch();

    return {
      success: true,
      backfilled,
      skipped,
      totalVerifiedUsers: userVerifiedXp.size,
      weekId: weekInfo.weekId,
      errors: errors.length > 0 ? errors : undefined
    };
  } catch (err) {
    return {
      success: false,
      error: `Backfill failed: ${err.message}`,
      backfilled: 0,
      skipped: 0
    };
  }
}

export { getDailyPeriodId, getPreviousDailyPeriodId };
