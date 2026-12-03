/**
 * LeaderboardStats Component — Category subtitle + weekly reset / season banner
 */

import { formatResetCountdown, formatMetricValue } from "../utils/leaderboardCalculations.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardStats({ categoryMeta, meta = {}, totalLoaded = 0 }) {
  const isWeekly = categoryMeta?.id === "weekly";
  const countdown = isWeekly && meta?.msUntilReset !== undefined
    ? formatResetCountdown(meta.msUntilReset)
    : null;
  const champion = isWeekly ? meta?.weeklyChampion : null;

  return `
    <div class="lb-stats-strip">
      <div class="lb-stats-info">
        <span class="lb-stats-desc">${escapeHtml(categoryMeta?.description || "")}</span>
        ${meta?.seasonId ? `<span class="lb-season-chip">Season ${escapeHtml(meta.seasonId)}</span>` : ""}
        ${totalLoaded > 0 ? `<span class="lb-count-chip">Showing Top ${totalLoaded}</span>` : ""}
      </div>
      ${isWeekly ? `
        <div class="lb-weekly-highlights">
          <div class="lb-countdown-pill" id="lb-weekly-countdown-pill" title="Weekly leaderboard resets every Monday at 00:00 Asia/Kolkata">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            <span>Resets in <strong id="lb-countdown-text">${escapeHtml(countdown || "—")}</strong> (IST)</span>
          </div>
          ${champion ? `
            <div class="lb-champion-pill">
              <span class="lb-champion-ico" aria-hidden="true">★</span>
              <span>${champion.status === "leading" ? "Current Leader:" : "Weekly Champion:"} <strong>${escapeHtml(champion.displayName)}</strong> (${formatMetricValue(champion.weeklyXP)} XP)</span>
            </div>
          ` : ""}
        </div>
      ` : ""}
    </div>
  `;
}
