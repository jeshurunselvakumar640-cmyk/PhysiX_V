/**
 * PhysiX Leaderboard Engine — Pure Ranking, Timezone & Formatting Calculations
 */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Formats score numbers consistently.
 */
export function formatMetricValue(num) {
  const n = Math.max(0, Number(num) || 0);
  return n.toLocaleString("en-IN");
}

/**
 * Computes Asia/Kolkata week metadata on the client for countdown rendering & offline previews.
 */
export function getClientKolkataWeekWindow(nowInput = Date.now()) {
  const nowMs = nowInput instanceof Date ? nowInput.getTime() : Number(nowInput || Date.now());
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const d = ist.getUTCDate();
  const daysSinceMonday = (ist.getUTCDay() + 6) % 7;

  const weekStartUtcMs = Date.UTC(y, m, d - daysSinceMonday, 0, 0, 0, 0) - IST_OFFSET_MS;
  const weekEndUtcMs = weekStartUtcMs + 7 * DAY_MS;

  const thursdayWall = new Date(weekStartUtcMs + IST_OFFSET_MS + 3 * DAY_MS);
  const isoYear = thursdayWall.getUTCFullYear();
  const jan4Wall = Date.UTC(isoYear, 0, 4);
  const jan4Day = (new Date(jan4Wall).getUTCDay() + 6) % 7;
  const weekNumber = Math.floor((thursdayWall.getTime() - (jan4Wall - jan4Day * DAY_MS)) / (7 * DAY_MS)) + 1;
  const weekId = `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;

  return {
    weekId,
    weekStartUtcMs,
    weekEndUtcMs,
    msUntilReset: Math.max(0, weekEndUtcMs - nowMs)
  };
}

/**
 * Formats remaining milliseconds until Monday 00:00 IST reset.
 */
export function formatResetCountdown(msRemaining) {
  const totalSec = Math.max(0, Math.floor((Number(msRemaining) || 0) / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * Interprets historical rank movement cleanly without fabricating data.
 */
export function formatRankMovement(movement) {
  if (movement === null || movement === undefined || Number.isNaN(Number(movement))) {
    return { direction: "none", text: "—", ariaLabel: "No previous week data" };
  }
  const delta = Math.trunc(Number(movement));
  if (delta > 0) {
    return {
      direction: "up",
      text: `↑ ${delta} ${delta === 1 ? "position" : "positions"}`,
      shortText: `↑ ${delta}`,
      ariaLabel: `Up ${delta} positions`
    };
  }
  if (delta < 0) {
    const abs = Math.abs(delta);
    return {
      direction: "down",
      text: `↓ ${abs} ${abs === 1 ? "position" : "positions"}`,
      shortText: `↓ ${abs}`,
      ariaLabel: `Down ${abs} positions`
    };
  }
  return {
    direction: "flat",
    text: "— No change",
    shortText: "—",
    ariaLabel: "No change in rank"
  };
}

/**
 * Splits ranked entries cleanly into Top 3 podium and remaining table rows.
 */
export function splitPodiumAndTable(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  const podium = list.filter((e) => e.rank >= 1 && e.rank <= 3);
  const tableRows = list.filter((e) => e.rank > 3 || podium.length === 0);
  return { podium, tableRows };
}

/**
 * Extracts category-specific primary metric & formatted subtitle for display.
 */
export function extractCategoryDisplayScore(entry, category = "global") {
  if (!entry) return { primary: "0", unit: "XP", secondary: "" };
  if (category === "weekly") {
    return {
      primary: formatMetricValue(entry.weeklyXP || 0),
      unit: "XP",
      secondary: entry.weekId ? `Week ${entry.weekId}` : ""
    };
  }
  if (category === "experiments") {
    const count = Number(entry.experimentsCompleted || 0);
    return {
      primary: String(count),
      unit: count === 1 ? "Lab" : "Labs",
      secondary: `${formatMetricValue(entry.totalXP || 0)} XP`
    };
  }
  if (category === "quiz") {
    const completed = Number(entry.quizzesCompleted || 0);
    const avg = Number(entry.avgScore || 0);
    return {
      primary: formatMetricValue(entry.quizPoints || 0),
      unit: "Pts",
      secondary: `${completed} ${completed === 1 ? "quiz" : "quizzes"} • ${avg}% avg`
    };
  }
  return {
    primary: formatMetricValue(entry.totalXP || 0),
    unit: "XP",
    secondary: `Level ${entry.level || 1}`
  };
}

/**
 * Generates deterministic initials for users without a profile photoURL.
 */
export function getInitials(displayName = "PhysiX Scholar") {
  const parts = String(displayName || "P").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Sanitizes display name for client-side use (mirrors server-side logic).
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

/**
 * Sanitizes photo URL for client-side use (mirrors server-side logic).
 */
export function sanitizePhotoUrl(url) {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.slice(0, 500);
  }
  return null;
}

/**
 * Calculates level from XP using the progressive doubling formula (mirrors server-side logic).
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
