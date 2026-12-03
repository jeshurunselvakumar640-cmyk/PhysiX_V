/**
 * HistoricalRanking Component — Displays historical rank comparison
 * Shows: Yesterday's rank, Today's rank, Positions gained/lost, Previous daily champions
 */

import { formatMetricValue, getInitials } from "../utils/leaderboardCalculations.js";
import { escapeHtml, renderRankMovement } from "./RankMovement.js";

export function renderHistoricalRanking(history = [], { currentUid = null, limit = 7 } = {}) {
  if (!Array.isArray(history) || history.length === 0) {
    return `
      <section class="lb-historical-ranking-section" aria-label="Rank History">
        <div class="lb-historical-ranking-card lb-empty">
          <div class="lb-historical-header">
            <span class="lb-historical-kicker">RANK HISTORY</span>
          </div>
          <div class="lb-historical-placeholder">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
            <h3 class="lb-historical-placeholder-text">No history yet</h3>
            <p class="lb-historical-placeholder-desc">Daily rank snapshots will appear here after the first daily processing.</p>
          </div>
        </div>
      </section>
    `;
  }

  const displayHistory = history.slice(0, limit);

  return `
    <section class="lb-historical-ranking-section" aria-label="Rank History">
      <header class="lb-historical-header">
        <span class="lb-historical-kicker">RANK HISTORY</span>
        <span class="lb-historical-subtitle">Last ${displayHistory.length} day${displayHistory.length !== 1 ? "s" : ""}</span>
      </header>
      <div class="lb-historical-table-wrap">
        <table class="lb-historical-table" aria-label="Daily rank history">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Rank</th>
              <th scope="col">Daily XP</th>
              <th scope="col">Movement</th>
            </tr>
          </thead>
          <tbody>
            ${displayHistory.map((record, idx) => {
              const isMe = Boolean(currentUid && record.userId === currentUid);
              const periodId = record.periodId;
              const formattedDate = formatPeriodDate(periodId);
              const rank = record.rank || "—";
              const dailyXP = record.dailyXP || 0;
              const movement = record.movement !== null && record.movement !== undefined ? record.movement : null;
              const isToday = idx === 0;

              return `
                <tr class="lb-historical-row ${isMe ? "is-current-user" : ""} ${isToday ? "is-today" : ""}">
                  <td class="lb-hist-col-date">
                    <span class="${isToday ? "lb-today-badge" : ""}">${escapeHtml(formattedDate)}${isToday ? " (Today)" : ""}</span>
                  </td>
                  <td class="lb-hist-col-rank">
                    <strong class="lb-hist-rank">${rank !== "—" ? `#${rank}` : "—"}</strong>
                  </td>
                  <td class="lb-hist-col-xp">
                    ${dailyXP > 0 ? `${formatMetricValue(dailyXP)} XP` : `<span class="lb-hist-no-xp">—</span>`}
                  </td>
                  <td class="lb-hist-col-movement">
                    ${renderRankMovement(movement, { compact: true })}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
      ${history.length > limit ? `
        <p class="lb-historical-more">Showing ${limit} of ${history.length} days</p>
      ` : ""}
    </section>
  `;
}

function formatPeriodDate(periodId) {
  if (!periodId) return "—";
  const parts = periodId.split("-");
  if (parts.length !== 3) return periodId;
  const [yyyy, mm, dd] = parts;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${dd} ${months[parseInt(mm, 10) - 1]}`;
}

export function renderPreviousChampions(champions = [], { limit = 5 } = {}) {
  if (!Array.isArray(champions) || champions.length === 0) {
    return `
      <section class="lb-previous-champions-section" aria-label="Previous Daily Champions">
        <div class="lb-previous-champions-card lb-empty">
          <div class="lb-champions-header">
            <span class="lb-champions-kicker">PREVIOUS CHAMPIONS</span>
          </div>
          <p class="lb-champions-placeholder">Daily champions will appear here after processing.</p>
        </div>
      </section>
    `;
  }

  const displayChampions = champions.slice(0, limit);

  return `
    <section class="lb-previous-champions-section" aria-label="Previous Daily Champions">
      <header class="lb-champions-header">
        <span class="lb-champions-kicker">PREVIOUS CHAMPIONS</span>
      </header>
      <div class="lb-champions-list">
        ${displayChampions.map((champion, idx) => {
          const initials = getInitials(champion.displayName);
          const hasPhoto = champion.photoURL && champion.photoURL.startsWith("http");
          const periodId = champion.periodId;
          const formattedDate = periodId ? formatPeriodDate(periodId) : "Unknown";
          const dailyXP = champion.dailyXP || 0;

          return `
            <article class="lb-champion-history-item" aria-label="${escapeHtml(champion.displayName)}, champion on ${escapeHtml(formattedDate)}">
              <div class="lb-champion-history-avatar">
                ${hasPhoto 
                  ? `<img src="${escapeHtml(champion.photoURL)}" alt="" class="lb-champion-history-img" loading="lazy">`
                  : `<span class="lb-champion-history-initials">${escapeHtml(initials)}</span>`
                }
                <span class="lb-champion-history-crown" aria-hidden="true">👑</span>
              </div>
              <div class="lb-champion-history-info">
                <span class="lb-champion-history-name">${escapeHtml(champion.displayName)}</span>
                <span class="lb-champion-history-date">${escapeHtml(formattedDate)}</span>
              </div>
              <div class="lb-champion-history-xp">${formatMetricValue(dailyXP)} XP</div>
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

export function renderRankComparison(currentRank, previousRank, { label = "Rank Change" } = {}) {
  if (currentRank === null && previousRank === null) {
    return `<span class="lb-rank-compare-none">—</span>`;
  }

  if (previousRank === null || previousRank === undefined) {
    return `
      <span class="lb-rank-compare-new" aria-label="New entry">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="16"></line>
          <line x1="8" y1="12" x2="16" y2="12"></line>
        </svg>
        New
      </span>
    `;
  }

  if (currentRank === null) {
    return `
      <span class="lb-rank-compare-dropped" aria-label="Dropped off leaderboard">
        Dropped
      </span>
    `;
  }

  const movement = previousRank - currentRank;
  return renderRankMovement(movement, { compact: false });
}