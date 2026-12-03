/**
 * LeaderboardTable Component — Ranking Table with Skeleton, Empty, Error & Pagination States
 */

import { extractCategoryDisplayScore } from "../utils/leaderboardCalculations.js";
import { renderLeaderboardUserCell } from "./LeaderboardUserCard.js";
import { escapeHtml, renderRankMovement } from "./RankMovement.js";

export function renderLeaderboardSkeleton() {
  const rows = Array.from({ length: 6 }, () => `
    <tr class="lb-skeleton-row">
      <td><div class="lb-skel lb-skel-sm"></div></td>
      <td><div class="lb-skel lb-skel-lg"></div></td>
      <td><div class="lb-skel lb-skel-sm"></div></td>
      <td><div class="lb-skel lb-skel-md"></div></td>
      <td><div class="lb-skel lb-skel-sm"></div></td>
    </tr>
  `).join("");

  return `
    <div class="lb-table-card" aria-busy="true" aria-label="Loading leaderboard rankings">
      <div class="lb-table-scroll">
        <table class="lb-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Student</th>
              <th>Level</th>
              <th>Score</th>
              <th>Badges</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderLeaderboardError(message, { isConfigMissing = false } = {}) {
  return `
    <div class="lb-state-card lb-state-error" role="alert">
      <div class="lb-state-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>
      <h3>Unable to Load Rankings</h3>
      <p>${escapeHtml(message || "A temporary issue prevented fetching leaderboard data.")}</p>
      ${isConfigMissing ? `<p class="lb-state-hint">Ensure the Express backend and Firebase Admin credentials are running.</p>` : ""}
      <button type="button" class="edu-btn edu-btn-primary edu-btn-pill" id="btn-lb-retry">Try Again</button>
    </div>
  `;
}

export function renderLeaderboardEmpty(categoryLabel = "Leaderboard") {
  return `
    <div class="lb-state-card lb-state-empty">
      <div class="lb-state-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
          <path d="M4 22h16"></path>
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
        </svg>
      </div>
      <h3>No ${escapeHtml(categoryLabel)} Entries Yet</h3>
      <p>Complete virtual experiments, challenges, and randomized quizzes to claim the top spot on the podium.</p>
    </div>
  `;
}

export function renderLeaderboardTable({
  rows = [],
  category = "global",
  categoryMeta,
  currentUid = null,
  pagination = {},
  isLoadingMore = false
}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return "";
  }

  const scoreHeading = categoryMeta?.scoreLabel || "Score";

  return `
    <div class="lb-table-card">
      <div class="lb-table-scroll">
        <table class="lb-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Student</th>
              <th>Level</th>
              <th>${escapeHtml(scoreHeading)}</th>
              <th>Badges</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((entry) => {
              const isMe = Boolean(currentUid && entry.userId === currentUid);
              const score = extractCategoryDisplayScore(entry, category);
              return `
                <tr class="lb-table-row ${isMe ? "is-current-user" : ""}">
                  <td class="lb-col-rank">
                    <span class="lb-rank-num">#${entry.rank}</span>
                    ${renderRankMovement(entry.movement, { compact: true })}
                  </td>
                  <td class="lb-col-student">
                    ${renderLeaderboardUserCell(entry, { isCurrentUser: isMe, category })}
                  </td>
                  <td class="lb-col-level">
                    <span class="lb-level-badge">Lvl ${entry.level || 1}</span>
                  </td>
                  <td class="lb-col-score">
                    <div class="lb-score-wrap">
                      <strong>${escapeHtml(score.primary)} ${escapeHtml(score.unit)}</strong>
                      ${score.secondary ? `<span class="lb-score-sub">${escapeHtml(score.secondary)}</span>` : ""}
                    </div>
                  </td>
                  <td class="lb-col-badges">
                    <span class="lb-badges-count">${entry.badgesCount || 0}</span>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>

      ${pagination?.hasMore ? `
        <div class="lb-pagination-bar">
          <button type="button" class="edu-btn edu-btn-outline edu-btn-pill" id="btn-lb-load-more" ${isLoadingMore ? "disabled" : ""}>
            ${isLoadingMore ? "Loading More Rankings..." : "Load More Rankings"}
          </button>
        </div>
      ` : ""}
    </div>
  `;
}
