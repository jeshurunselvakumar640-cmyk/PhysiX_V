/**
 * PhysiX Leaderboard Engine — Configuration & Modular Phase-11 Feature Registry
 */

export const LEADERBOARD_CONFIG = {
  pageSize: 50,
  timezone: "Asia/Kolkata",
  cacheTtlMs: 30000,
  retryAttempts: 3,
  retryBaseDelayMs: 900,
  apiBasePath: "/api/leaderboard",
  directApiFallback: "http://localhost:3001/api/leaderboard",
  collections: {
    global: "leaderboard_global",
    weekly: "leaderboard_weekly",
    experiments: "leaderboard_experiments",
    quiz: "leaderboard_quiz",
    seasons: "leaderboard_seasons",
    history: "leaderboard_history",
    dailySnapshots: "leaderboard_daily_snapshots",
    dailyStats: "leaderboard_daily_stats",
    dailyChampions: "leaderboard_daily_champions",
    dailyClimbers: "leaderboard_daily_climbers",
    xpEvents: "leaderboard_xp_events"
  },
  // Modular gamification enhancement hooks (evaluated non-intrusively)
  milestoneTiers: {
    weeklyChampion: { id: "lb_weekly_champion", label: "Weekly Champion", rankRequired: 1 },
    monthlyChampion: { id: "lb_monthly_champion", label: "Monthly Champion", rankRequired: 1 },
    top3Podium: { id: "lb_top_3", label: "Top 3 Podium", rankRequired: 3 },
    top10Scholar: { id: "lb_top_10", label: "Top 10 Scholar", rankRequired: 10 },
    dailyChampion: { id: "lb_daily_champion", label: "Daily Champion", rankRequired: 1 },
    biggestClimber: { id: "lb_biggest_climber", label: "Biggest Climber", rankRequired: 1 }
  }
};
