/**
 * PhysiX Leaderboard Engine — Ranking Coordinator Service
 *
 * Combines paginated category data, current authenticated user's global + category ranks,
 * rank movement deltas, and next-rival overtake gaps into a unified view model.
 */

import { fetchLeaderboardCategory, fetchUserRank } from "./leaderboardService.js";
import { getCategoryMeta } from "../utils/leaderboardConstants.js";
import { splitPodiumAndTable } from "../utils/leaderboardCalculations.js";

export async function loadLeaderboardViewModel(category = "global", options = {}) {
  const data = await fetchLeaderboardCategory(category, options);
  const categoryMeta = getCategoryMeta(category);
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  const { podium, tableRows } = splitPodiumAndTable(entries);

  let globalUserRanking = null;
  if (options.uid && options.uid !== "guest") {
    if (category === "global" && data.myRanking) {
      globalUserRanking = data.myRanking;
    } else {
      try {
        globalUserRanking = await fetchUserRank("global", options.uid);
      } catch (_) {}
    }
  }

  return {
    category,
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
