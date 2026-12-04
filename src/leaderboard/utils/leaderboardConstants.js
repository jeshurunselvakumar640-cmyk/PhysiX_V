/**
 * PhysiX Leaderboard Engine — Category & Presentation Constants
 * Single All-Time leaderboard using users/{uid}.totalXP as the ranking source.
 */

export const LEADERBOARD_CATEGORIES = [
  {
    id: "global",
    label: "All-Time Leadership",
    scoreLabel: "Total XP",
    scoreUnit: "XP",
    description: "All-time cumulative leadership rankings across PhysiX."
  }
];

export const PODIUM_RANKS = [1, 2, 3];

export function getAllTimeLeadershipTier(rank) {
  const r = Number(rank);
  if (!Number.isFinite(r) || r <= 0) return null;
  if (r === 1) return { label: "Grand Leader #1", tier: "gold" };
  if (r <= 3) return { label: `All-Time Top ${r}`, tier: "silver" };
  if (r <= 10) return { label: "Top 10 Leader", tier: "purple" };
  if (r <= 25) return { label: "Top 25 Scholar", tier: "soft" };
  return { label: `All-Time #${r}`, tier: "neutral" };
}

export function getCategoryMeta(categoryId = "global") {
  return LEADERBOARD_CATEGORIES.find((c) => c.id === categoryId) || LEADERBOARD_CATEGORIES[0];
}
