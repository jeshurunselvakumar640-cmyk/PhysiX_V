/**
 * PhysiX Leaderboard Engine — Trusted Synchronization Client
 *
 * Listens to completed PhysiX gamification events (XP awards, unique experiment completions,
 * validated quiz attempts, profile updates) and delivers authenticated, idempotent sync requests
 * to the backend leaderboard engine with offline queueing & exponential backoff retries.
 *
 * Never calculates or awards XP on its own; preserves existing PhysiX gamification untouched.
 */

import { auth } from "../../firebase.js";
import { LEADERBOARD_CONFIG } from "../config/leaderboardConfig.js";
import { invalidateLeaderboardCache } from "./leaderboardService.js";

const QUEUE_STORAGE_PREFIX = "physix_lb_pending_sync_";
let flushInProgress = false;

function buildEventId(prefix = "evt") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function postSyncEndpoint(endpointPath, bodyPayload) {
  const user = auth?.currentUser;
  if (!user || !user.uid) return { skipped: "unauthenticated" };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("Offline");
  }

  const idToken = await user.getIdToken();
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${idToken}`
  };

  const payload = JSON.stringify({
    ...bodyPayload,
    userId: user.uid
  });

  const urls = [
    `${LEADERBOARD_CONFIG.apiBasePath}${endpointPath}`,
    `${LEADERBOARD_CONFIG.directApiFallback}${endpointPath}`
  ];

  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, { method: "POST", headers, body: payload });
      if (res.ok) {
        invalidateLeaderboardCache();
        return await res.json();
      }
      const errBody = await res.json().catch(() => ({}));
      lastErr = new Error(errBody?.error || `HTTP ${res.status}`);
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
        // Non-retryable validation or auth rejection
        return { success: false, nonRetryable: true, error: lastErr.message };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Network failure during leaderboard sync.");
}

function getPendingQueue(uid) {
  if (!uid || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${QUEUE_STORAGE_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function savePendingQueue(uid, queue) {
  if (!uid || typeof localStorage === "undefined") return;
  try {
    if (!queue || queue.length === 0) {
      localStorage.removeItem(`${QUEUE_STORAGE_PREFIX}${uid}`);
    } else {
      localStorage.setItem(`${QUEUE_STORAGE_PREFIX}${uid}`, JSON.stringify(queue.slice(-30)));
    }
  } catch (_) {}
}

function enqueuePendingSync(uid, item) {
  const q = getPendingQueue(uid);
  const exists = q.some((entry) => entry.id === item.id);
  if (!exists) {
    q.push(item);
    savePendingQueue(uid, q);
  }
}

async function sendWithRetry(endpointPath, bodyPayload, queueId) {
  const user = auth?.currentUser;
  if (!user || !user.uid) return null;

  for (let attempt = 0; attempt < LEADERBOARD_CONFIG.retryAttempts; attempt++) {
    try {
      const res = await postSyncEndpoint(endpointPath, bodyPayload);
      return res;
    } catch (_) {
      if (attempt < LEADERBOARD_CONFIG.retryAttempts - 1) {
        const delay = LEADERBOARD_CONFIG.retryBaseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  // Persist for automatic flush when connection/session recovers
  enqueuePendingSync(user.uid, {
    id: queueId,
    endpointPath,
    bodyPayload,
    queuedAt: Date.now()
  });
  return null;
}

export async function flushPendingLeaderboardSyncs() {
  const user = auth?.currentUser;
  if (!user || !user.uid || flushInProgress) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  const queue = getPendingQueue(user.uid);
  if (queue.length === 0) return;

  flushInProgress = true;
  try {
    const remaining = [];
    for (const item of queue) {
      try {
        const res = await postSyncEndpoint(item.endpointPath, item.bodyPayload);
        if (!res || (res.success === false && !res.nonRetryable)) {
          remaining.push(item);
        }
      } catch (_) {
        remaining.push(item);
      }
    }
    savePendingQueue(user.uid, remaining);
  } finally {
    flushInProgress = false;
  }
}

export function syncLeaderboardProfile({ displayName, photoURL } = {}) {
  if (!auth?.currentUser) return Promise.resolve(null);
  const payload = {};
  if (displayName) payload.displayName = displayName;
  if (photoURL !== undefined) payload.photoURL = photoURL;
  return sendWithRetry("/sync/profile", payload, `prof_${auth.currentUser.uid}`).catch(() => null);
}

export function syncLeaderboardXpEvent({ eventId, eventType, challengeId, milestoneKey, experimentId, xpDelta, reason = "", displayName, photoURL } = {}) {
  const normalizedType = String(eventType || "").trim().toLowerCase();
  if (!auth?.currentUser || (normalizedType !== "challenge" && normalizedType !== "milestone" && normalizedType !== "experiment")) {
    return Promise.resolve(null);
  }
  const deterministicId = eventId ||
    (normalizedType === "challenge" && challengeId ? `ch_${challengeId}` : "") ||
    (normalizedType === "milestone" && milestoneKey ? `milestone_${milestoneKey}` : "") ||
    (normalizedType === "experiment" && experimentId ? `exp_${experimentId}` : "");
  if (!deterministicId) return Promise.resolve(null);

  return sendWithRetry("/sync/xp-event", {
    eventId: deterministicId,
    eventType: normalizedType,
    ...(challengeId ? { challengeId } : {}),
    ...(milestoneKey ? { milestoneKey } : {}),
    ...(experimentId ? { experimentId } : {}),
    ...(xpDelta !== undefined && Number(xpDelta) > 0 ? { xpDelta: Math.floor(Number(xpDelta)) } : {}),
    reason,
    displayName,
    photoURL
  }, deterministicId).catch(() => null);
}

export async function claimWeeklyChampionReward() {
  if (!auth?.currentUser) return null;
  try {
    return await postSyncEndpoint("/claim-weekly-champion", {});
  } catch (_) {
    return null;
  }
}

export function syncLeaderboardExperimentCompletion(experimentId, { displayName, photoURL } = {}) {
  if (!auth?.currentUser || !experimentId) return Promise.resolve(null);
  return sendWithRetry("/sync/experiment", {
    experimentId,
    displayName,
    photoURL
  }, `exp_${experimentId}`).catch(() => null);
}

export function syncLeaderboardQuizAttempt({ experimentId, quizId, attemptId, answers, submissionId, displayName, photoURL } = {}) {
  if (!auth?.currentUser) return Promise.resolve(null);
  const key = submissionId || attemptId || buildEventId("quiz");
  return sendWithRetry("/sync/quiz", {
    experimentId,
    quizId,
    attemptId,
    answers,
    submissionId: key,
    displayName,
    photoURL
  }, `quiz_${key}`).catch(() => null);
}
