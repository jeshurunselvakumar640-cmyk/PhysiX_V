/**
 * LeaderboardStats Component — Category subtitle for All-Time leaderboard.
 */

import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardStats({ categoryMeta, meta = {}, totalLoaded = 0 }) {
  return `
    <div class="lb-stats-strip">
      <div class="lb-stats-info">
        <span class="lb-stats-desc">${escapeHtml(categoryMeta?.description || "")}</span>
        ${totalLoaded > 0 ? `<span class="lb-count-chip">Showing Top ${totalLoaded}</span>` : ""}
      </div>
    </div>
  `;
}
