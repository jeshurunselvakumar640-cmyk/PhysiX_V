/**
 * LeaderboardTabs Component — Four Category Tabs (Global, Weekly, Experiments, Quiz Masters)
 */

import { LEADERBOARD_CATEGORIES } from "../utils/leaderboardConstants.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardTabs(activeCategory = "global", { isLoading = false } = {}) {
  return `
    <div class="lb-tabs-bar" role="tablist" aria-label="Leaderboard Categories">
      <div class="lb-tabs-group">
        ${LEADERBOARD_CATEGORIES.map((cat) => {
          const active = cat.id === activeCategory;
          return `
            <button type="button"
              class="lb-tab-btn ${active ? "is-active" : ""}"
              role="tab"
              aria-selected="${active ? "true" : "false"}"
              data-lb-tab="${escapeHtml(cat.id)}">
              ${escapeHtml(cat.label)}
            </button>
          `;
        }).join("")}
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
