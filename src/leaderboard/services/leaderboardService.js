/**
 * PhysiX Leaderboard Engine — Data Fetching Service
 *
 * Fetches the single All-Time leaderboard from the trusted backend API
 * (/api/leaderboard/global) which reads users/{uid}.totalXP as the
 * authoritative ranking source.
 *
 * - Short-TTL memory caching
 * - Firebase ID Token attachment for personalized user rank lookup
 * - Safe direct read-only Firestore query fallback from users/ collection
 */

import { auth, db, collection, getDocs, doc, getDoc, query, orderBy, limit, startAfter } from "../../firebase.js";
import { LEADERBOARD_CONFIG } from "../config/leaderboardConfig.js";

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
 * Fallback direct read-only Firestore query from users/ collection.
 * Fetches all users (paginated by document name), treats missing totalXP as 0,
 * and sorts by totalXP descending client-side so every user appears.
 */
async function fallbackReadUsersLeaderboard({ pageSize, uid, cursor }) {
  if (!db) throw new Error("Leaderboard database service is unavailable.");

  let q = query(collection(db, "users"), orderBy("__name__"), limit(pageSize * 3));
  if (cursor) {
    const cursorSnap = await doc(db, "users", cursor).get();
    if (cursorSnap.exists()) {
      q = query(collection(db, "users"), orderBy("__name__"), startAfter(cursorSnap), limit(pageSize * 3));
    }
  }

  const snaps = await getDocs(q);
  const allUsers = [];
  snaps.forEach((docSnap) => {
    const d = docSnap.data() || {};
    allUsers.push({
      userId: d.userId || docSnap.id,
      displayName: d.displayName || d.name || "PhysiX Scholar",
      photoURL: d.photoURL || null,
      totalXP: Number(d.totalXP || 0),
      level: Number(d.level || 1),
      badgesCount: Array.isArray(d.badges) ? new Set(d.badges).size : 0,
      experimentsCompleted: Number(d.experimentsCompleted || 0)
    });
  });

  allUsers.sort((a, b) => (b.totalXP || 0) - (a.totalXP || 0) || String(a.userId).localeCompare(String(b.userId)));

  const startOffset = cursor ? 0 : 0;
  const pageEntries = allUsers.slice(0, pageSize);
  const hasMore = allUsers.length > pageSize;
  const nextCursor = hasMore ? pageEntries[pageEntries.length - 1].userId : null;

  const entries = pageEntries.map((e, idx) => ({
    rank: idx + 1,
    ...e,
    movement: null
  }));

  let myRanking = null;
  if (uid && uid !== "guest") {
    const inList = entries.find((e) => e.userId === uid);
    if (inList) {
      myRanking = { ranked: true, category: "global", userId: uid, rank: inList.rank, movement: null, xpToNextRank: null, entry: inList };
    } else {
      const mySnap = await getDoc(doc(db, "users", uid));
      if (mySnap.exists()) {
        const d = mySnap.data() || {};
        myRanking = {
          ranked: true,
          category: "global",
          userId: uid,
          rank: null,
          movement: null,
          xpToNextRank: null,
          entry: { ...d, userId: uid, totalXP: Number(d.totalXP || 0) }
        };
      }
    }
  }

  return {
    success: true,
    category: "global",
    entries,
    pagination: { limit: pageSize, cursor: null, nextCursor, hasMore },
    meta: {
      timezone: LEADERBOARD_CONFIG.timezone
    },
    myRanking
  };
}

export async function fetchLeaderboardCategory(category = "global", options = {}) {
  if (category !== "global") {
    throw new Error(`Unsupported category "${category}". Only "global" is available.`);
  }

  const pageSize = Math.min(LEADERBOARD_CONFIG.pageSize, Math.max(1, Number(options.limit || LEADERBOARD_CONFIG.pageSize)));
  const cursor = options.cursor || "";
  const uid = options.uid || auth?.currentUser?.uid || "";
  const cacheKey = `global|${cursor}|${pageSize}|${uid}`;

  if (!options.forceRefresh && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    if (Date.now() - cached.savedAt < LEADERBOARD_CONFIG.cacheTtlMs) {
      return cached.data;
    }
  }

  const params = new URLSearchParams({ limit: String(pageSize) });
  if (cursor) params.set("cursor", cursor);
  if (uid && uid !== "guest") params.set("uid", uid);

  let payload;
  try {
    payload = await fetchBackendJson(`/global?${params.toString()}`);
  } catch (apiErr) {
    try {
      payload = await fallbackReadUsersLeaderboard({ pageSize, uid, cursor });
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
  return fetchBackendJson(`/user/${encodeURIComponent(targetUid)}/rank?category=global`);
}
