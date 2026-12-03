/**
 * PhysiX Leaderboard Engine — Data Fetching Service
 *
 * Fetches paginated leaderboards from trusted backend API (/api/leaderboard/*) with:
 * - Short-TTL memory caching (avoids redundant queries while navigating tabs)
 * - Firebase ID Token attachment for personalized user rank lookup
 * - Safe direct read-only Firestore query fallback (limit + orderBy + startAfter) if Express API is offline
 */

import { auth, db, collection, getDocs, getDoc, doc, query, where, orderBy, limit } from "../../firebase.js";
import { LEADERBOARD_CONFIG } from "../config/leaderboardConfig.js";
import { getClientKolkataWeekWindow } from "../utils/leaderboardCalculations.js";

const responseCache = new Map();

export function invalidateLeaderboardCache() {
  responseCache.clear();
}

async function getAuthHeaders() {
  try {
    if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
      const token = await auth.currentUser.getIdToken();
      if (token) return { Authorization: `Bearer ${token}` };
    }
  } catch (_) {}
  return {};
}

async function fetchBackendJson(pathAndQuery) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("You appear to be offline. Reconnect to view live leaderboard rankings.");
  }

  const headers = {
    "Content-Type": "application/json",
    ...(await getAuthHeaders())
  };

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

  const candidates = isLocalHost
    ? [`${LEADERBOARD_CONFIG.apiBasePath}${pathAndQuery}`, `${LEADERBOARD_CONFIG.directApiFallback}${pathAndQuery}`]
    : [`${LEADERBOARD_CONFIG.apiBasePath}${pathAndQuery}`];

  let lastErr = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { method: "GET", headers });
      if (res.ok) {
        return await res.json();
      }
      const errBody = await res.json().catch(() => ({}));
      lastErr = new Error(errBody?.error || `HTTP ${res.status}`);
      if (res.status >= 400 && res.status < 500) {
        throw lastErr;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Unable to contact leaderboard server.");
}

/**
 * Fallback direct read-only Firestore query (uses strict limit & composite orderBy,
 * strictly respects read-only leaderboard_* collections).
 */
async function fallbackReadFirestoreLeaderboard(category, { pageSize, uid, weekId }) {
  if (!db) throw new Error("Leaderboard database service is unavailable.");

  const weekWin = getClientKolkataWeekWindow();
  const targetWeekId = weekId || weekWin.weekId;
  const collName = LEADERBOARD_CONFIG.collections[category] || LEADERBOARD_CONFIG.collections.global;
  const collRef = collection(db, collName);

  let q;
  if (category === "weekly") {
    q = query(collRef, where("weekId", "==", targetWeekId), orderBy("weeklyXP", "desc"), limit(pageSize));
  } else if (category === "experiments") {
    q = query(collRef, orderBy("experimentsCompleted", "desc"), limit(pageSize));
  } else if (category === "quiz") {
    q = query(collRef, orderBy("quizPoints", "desc"), limit(pageSize));
  } else {
    q = query(collRef, orderBy("totalXP", "desc"), limit(pageSize));
  }

  const snaps = await getDocs(q);
  const entries = [];
  let r = 1;
  snaps.forEach((docSnap) => {
    const d = docSnap.data() || {};
    entries.push({
      rank: r++,
      userId: d.userId || docSnap.id,
      displayName: d.displayName || "PhysiX Scholar",
      photoURL: d.photoURL || null,
      totalXP: Number(d.totalXP || 0),
      weeklyXP: Number(d.weeklyXP || 0),
      level: Number(d.level || 1),
      badgesCount: Number(d.badgesCount || 0),
      experimentsCompleted: Number(d.experimentsCompleted || 0),
      quizPoints: Number(d.quizPoints || 0),
      quizzesCompleted: Number(d.quizzesCompleted || 0),
      avgScore: Number(d.avgScore || 0),
      weekId: d.weekId || null,
      movement: null
    });
  });

  let myRanking = null;
  if (uid && uid !== "guest") {
    const inList = entries.find((e) => e.userId === uid);
    if (inList) {
      myRanking = { ranked: true, category, userId: uid, rank: inList.rank, movement: null, xpToNextRank: null, entry: inList };
    } else {
      const targetDocId = category === "weekly" ? `${targetWeekId}_${uid}` : uid;
      const mySnap = await getDoc(doc(db, collName, targetDocId));
      if (mySnap.exists()) {
        myRanking = {
          ranked: true,
          category,
          userId: uid,
          rank: null,
          movement: null,
          xpToNextRank: null,
          entry: { ...mySnap.data(), userId: uid }
        };
      }
    }
  }

  return {
    success: true,
    category,
    entries,
    pagination: { limit: pageSize, cursor: null, nextCursor: null, hasMore: false },
    meta: {
      timezone: LEADERBOARD_CONFIG.timezone,
      weekId: targetWeekId,
      activeWeekId: weekWin.weekId,
      msUntilReset: weekWin.msUntilReset,
      weeklyChampion: category === "weekly" && entries.length > 0 ? entries[0] : null
    },
    myRanking
  };
}

export async function fetchLeaderboardCategory(category = "global", options = {}) {
  const pageSize = Math.min(LEADERBOARD_CONFIG.pageSize, Math.max(1, Number(options.limit || LEADERBOARD_CONFIG.pageSize)));
  const cursor = options.cursor || "";
  const offset = Number(options.offset || 0);
  const weekId = options.weekId || "";
  const uid = options.uid || auth?.currentUser?.uid || "";
  const cacheKey = `${category}|${weekId}|${cursor}|${offset}|${pageSize}|${uid}`;

  if (!options.forceRefresh && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    if (Date.now() - cached.savedAt < LEADERBOARD_CONFIG.cacheTtlMs) {
      return cached.data;
    }
  }

  const params = new URLSearchParams({ limit: String(pageSize) });
  if (cursor) params.set("cursor", cursor);
  if (offset > 0) params.set("offset", String(offset));
  if (weekId) params.set("weekId", weekId);
  if (uid && uid !== "guest") params.set("uid", uid);

  let payload;
  try {
    payload = await fetchBackendJson(`/${encodeURIComponent(category)}?${params.toString()}`);
  } catch (apiErr) {
    // Attempt read-only Firestore fallback if API is unreachable
    try {
      payload = await fallbackReadFirestoreLeaderboard(category, { pageSize, uid, weekId });
    } catch (_) {
      throw apiErr;
    }
  }

  responseCache.set(cacheKey, { savedAt: Date.now(), data: payload });
  return payload;
}

export async function fetchUserRank(category = "global", uid = null) {
  const targetUid = uid || auth?.currentUser?.uid;
  if (!targetUid || targetUid === "guest") return null;
  return fetchBackendJson(`/user/${encodeURIComponent(targetUid)}/rank?category=${encodeURIComponent(category)}`);
}

// ============================================================================
// DAILY LEADERBOARD API FUNCTIONS
// ============================================================================

export async function fetchDailySnapshot(periodId = null) {
  const params = periodId ? `?periodId=${encodeURIComponent(periodId)}` : "";
  return fetchBackendJson(`/daily/snapshot${params}`);
}

export async function fetchDailyChampion(periodId = null) {
  const params = periodId ? `?periodId=${encodeURIComponent(periodId)}` : "";
  return fetchBackendJson(`/daily/champion${params}`);
}

export async function fetchBiggestClimber(periodId = null) {
  const params = periodId ? `?periodId=${encodeURIComponent(periodId)}` : "";
  return fetchBackendJson(`/daily/biggest-climber${params}`);
}

export async function fetchDailyStats(periodId = null) {
  const params = periodId ? `?periodId=${encodeURIComponent(periodId)}` : "";
  return fetchBackendJson(`/daily/stats${params}`);
}

export async function fetchUserDailyHistory(uid, limit = 30) {
  if (!uid || uid === "guest") return { success: true, history: [] };
  return fetchBackendJson(`/user/${encodeURIComponent(uid)}/daily-history?limit=${limit}`);
}

export async function fetchUserLatestDailyRank(uid) {
  if (!uid || uid === "guest") return { success: true, latest: null };
  return fetchBackendJson(`/user/${encodeURIComponent(uid)}/latest-daily-rank`);
}

export async function fetchDailyPeriodInfo() {
  return fetchBackendJson(`/daily/info`);
}
