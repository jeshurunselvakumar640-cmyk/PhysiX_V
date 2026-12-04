/**
 * LeaderboardTabs Component — All-Time Leadership indicator (single category).
 */

import { LEADERBOARD_CATEGORIES } from "../utils/leaderboardConstants.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardTabs(activeCategory = "global", { isLoading = false } = {}) {
  const cat = LEADERBOARD_CATEGORIES.find((c) => c.id === activeCategory) || LEADERBOARD_CATEGORIES[0];
  return `
    <div class="lb-tabs-bar" role="tablist" aria-label="Leaderboard Category">
      <div class="lb-tabs-group">
        <button type="button"
          class="lb-tab-btn is-active"
          role="tab"
          aria-selected="true"
          data-lb-tab="${escapeHtml(cat.id)}" disabled>
          ${escapeHtml(cat.label)}
        </button>
      </div>
      <button type="button" class="lb-refresh-btn" id="btn-lb-refresh" title="Refresh rankings" ${isLoading ? "disabled" : ""}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="23 4 23 10 17 10"></polyline>
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
        </svg>
        <span>${isLoading ? "Syncing..." : "Refresh"}</span>
      </button>
    </div>
  `;
}
