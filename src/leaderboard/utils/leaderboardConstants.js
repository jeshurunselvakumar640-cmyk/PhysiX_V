/**
 * PhysiX Leaderboard Engine — Category & Presentation Constants
 */

export const LEADERBOARD_CATEGORIES = [
  {
    id: "global",
    label: "All-Time Leadership",
    scoreLabel: "Total XP",
    scoreUnit: "XP",
    description: "All-time cumulative leadership rankings across PhysiX."
  },
  {
    id: "weekly",
    label: "Weekly",
    scoreLabel: "Weekly XP",
    scoreUnit: "XP",
    description: "XP earned this week (Monday–Sunday, Asia/Kolkata). Weekly #1 earns +100 Bonus XP."
  },
  {
    id: "experiments",
    label: "Experiments",
    scoreLabel: "Completed Labs",
    scoreUnit: "Labs",
    description: "Ranked by unique verified laboratory experiments completed."
  },
  {
    id: "quiz",
    label: "Quiz Masters",
    scoreLabel: "Quiz Points",
    scoreUnit: "Pts",
    description: "Ranked by server-validated quiz performance and average accuracy."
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
