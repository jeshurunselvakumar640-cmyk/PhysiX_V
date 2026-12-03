/**
 * PhysiX — Asia/Kolkata Timezone & Weekly Rollover Utilities
 *
 * All weekly leaderboard periods run Monday 00:00:00 IST -> Sunday 23:59:59.999 IST
 * (Asia/Kolkata, fixed UTC+05:30 offset with no daylight saving transitions).
 */

export const KOLKATA_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000; // +05:30
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Convert a JS Date (or timestamp ms) into an "IST wall-clock" Date whose UTC getters
 * (.getUTCFullYear(), .getUTCMonth(), .getUTCDate(), .getUTCDay(), etc.) match Asia/Kolkata time.
 */
function toIstWallDate(input = new Date()) {
  const ms = input instanceof Date ? input.getTime() : Number(input);
  return new Date((Number.isFinite(ms) ? ms : Date.now()) + IST_OFFSET_MS);
}

/**
 * Convert IST wall-clock components back into real UTC epoch milliseconds.
 */
function fromIstWallToUtcMs(year, monthIndex, day, hour = 0, minute = 0, second = 0, ms = 0) {
  return Date.UTC(year, monthIndex, day, hour, minute, second, ms) - IST_OFFSET_MS;
}

/**
 * Compute ISO-8601 week year and week number for a Monday-starting week in Asia/Kolkata.
 */
export function getKolkataWeekInfo(nowInput = new Date()) {
  const nowMs = nowInput instanceof Date ? nowInput.getTime() : Number(nowInput || Date.now());
  const ist = toIstWallDate(nowMs);

  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const d = ist.getUTCDate();
  const dayOfWeek = ist.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = (dayOfWeek + 6) % 7;

  // Monday 00:00:00 IST of current week (in real UTC ms)
  const weekStartUtcMs = fromIstWallToUtcMs(y, m, d - daysSinceMonday, 0, 0, 0, 0);
  const weekEndUtcMs = weekStartUtcMs + 7 * DAY_MS;

  // Thursday of the current week determines ISO week-year & week number
  const thursdayWall = new Date(weekStartUtcMs + IST_OFFSET_MS + 3 * DAY_MS);
  const isoYear = thursdayWall.getUTCFullYear();
  const jan4Wall = Date.UTC(isoYear, 0, 4);
  const jan4Day = (new Date(jan4Wall).getUTCDay() + 6) % 7;
  const isoWeek1MondayWall = jan4Wall - jan4Day * DAY_MS;
  const weekNumber = Math.floor((thursdayWall.getTime() - isoWeek1MondayWall) / (7 * DAY_MS)) + 1;
  const weekId = `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;

  // Previous week ID
  const prevWeekInfo = computeSimpleWeekId(weekStartUtcMs - DAY_MS);

  const monthId = `${y}-${String(m + 1).padStart(2, "0")}`;
  const quarter = Math.floor(m / 3) + 1;
  const seasonId = `${y}-Q${quarter}`;

  return {
    timezone: KOLKATA_TIMEZONE,
    weekId,
    previousWeekId: prevWeekInfo,
    weekNumber,
    weekYear: isoYear,
    monthId,
    seasonId,
    weekStartAt: new Date(weekStartUtcMs).toISOString(),
    weekEndAt: new Date(weekEndUtcMs).toISOString(),
    msUntilReset: Math.max(0, weekEndUtcMs - nowMs)
  };
}

function computeSimpleWeekId(utcMs) {
  const ist = toIstWallDate(utcMs);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const d = ist.getUTCDate();
  const daysSinceMonday = (ist.getUTCDay() + 6) % 7;
  const mondayWallMs = Date.UTC(y, m, d - daysSinceMonday);
  const thursdayWall = new Date(mondayWallMs + 3 * DAY_MS);
  const isoYear = thursdayWall.getUTCFullYear();
  const jan4Wall = Date.UTC(isoYear, 0, 4);
  const jan4Day = (new Date(jan4Wall).getUTCDay() + 6) % 7;
  const isoWeek1MondayWall = jan4Wall - jan4Day * DAY_MS;
  const weekNumber = Math.floor((thursdayWall.getTime() - isoWeek1MondayWall) / (7 * DAY_MS)) + 1;
  return `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;
}
