/**
 * PhysiX Leaderboard Engine — Ranking Coordinator Service (Global Only)
 *
 * Combines paginated global leaderboard data, current authenticated user's
 * global rank, into a unified view model for the single All-Time leaderboard.
 */

import { fetchLeaderboardCategory, fetchUserRank } from "./leaderboardService.js";
import { getCategoryMeta } from "../utils/leaderboardConstants.js";
import { splitPodiumAndTable } from "../utils/leaderboardCalculations.js";

export async function loadLeaderboardViewModel(options = {}) {
  const data = await fetchLeaderboardCategory("global", options);
  const categoryMeta = getCategoryMeta("global");
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  const { podium, tableRows } = splitPodiumAndTable(entries);

  const uid = options.uid || null;
  let globalUserRanking = null;
  if (uid && uid !== "guest") {
    globalUserRanking = data.myRanking || null;
    if (!globalUserRanking) {
      try {
        globalUserRanking = await fetchUserRank("global", uid);
      } catch (_) {}
    }
  }

  return {
    category: "global",
    categoryMeta,
    podium,
    tableRows,
    allEntries: entries,
    pagination: data.pagination || { limit: 50, hasMore: false, nextCursor: null },
    meta: data.meta || {},
    categoryRanking: data.myRanking || null,
    globalRanking: globalUserRanking
  };
}
