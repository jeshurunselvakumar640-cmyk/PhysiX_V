/**
 * BiggestClimber Component — Displays the Biggest Climber section
 * Shows: Student who gained the most positions compared to previous day
 */

import { formatMetricValue, getInitials } from "../utils/leaderboardCalculations.js";
import { escapeHtml, renderRankMovement } from "./RankMovement.js";

export function renderBiggestClimber(climber, { currentPeriodId = null, isLoading = false } = {}) {
  if (!climber && !isLoading) {
    return `
      <section class="lb-biggest-climber-section" aria-label="Biggest Climber">
        <div class="lb-biggest-climber-card lb-empty">
          <div class="lb-climber-header">
            <span class="lb-climber-kicker">BIGGEST CLIMBER</span>
            <span class="lb-climber-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-climber-placeholder">
            <div class="lb-climber-avatar-placeholder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <path d="M18 15l-6-6-6 6"></path>
              </svg>
            </div>
            <h3 class="lb-climber-placeholder-text">No climber yet</h3>
            <p class="lb-climber-placeholder-desc">Rank movements will appear once daily snapshots are generated.</p>
          </div>
        </div>
      </section>
    `;
  }

  if (isLoading) {
    return `
      <section class="lb-biggest-climber-section" aria-label="Biggest Climber" aria-busy="true">
        <div class="lb-biggest-climber-card lb-loading">
          <div class="lb-climber-header">
            <span class="lb-climber-kicker">BIGGEST CLIMBER</span>
            <span class="lb-climber-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-climber-skeleton">
            <div class="lb-skel lb-skel-lg lb-climber-skel-avatar"></div>
            <div class="lb-skel lb-skel-md lb-climber-skel-name"></div>
            <div class="lb-skel lb-skel-sm lb-climber-skel-movement"></div>
            <div class="lb-skel lb-skel-sm lb-climber-skel-rank"></div>
          </div>
        </div>
      </section>
    `;
  }

  const initials = getInitials(climber.displayName);
  const hasPhoto = climber.photoURL && climber.photoURL.startsWith("http");
  const positionsGained = climber.positionsGained || climber.movement || 0;
  const previousRank = climber.currentRank + positionsGained;

  return `
    <section class="lb-biggest-climber-section" aria-label="Biggest Climber">
      <article class="lb-biggest-climber-card" aria-label="Biggest Climber: ${escapeHtml(climber.displayName)}">
        <div class="lb-climber-header">
          <div>
            <span class="lb-climber-kicker">BIGGEST CLIMBER</span>
            <span class="lb-climber-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-climber-arrow" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="28" height="28">
              <path d="M18 15l-6-6-6 6"></path>
            </svg>
          </div>
        </div>

        <div class="lb-climber-main">
          <div class="lb-climber-avatar-wrap">
            ${hasPhoto 
              ? `<img src="${escapeHtml(climber.photoURL)}" alt="" class="lb-climber-avatar-img" loading="lazy">`
              : `<div class="lb-climber-avatar-initials">${escapeHtml(initials)}</div>`
            }
            <span class="lb-climber-current-rank">#${climber.currentRank || "?"}</span>
          </div>

          <div class="lb-climber-info">
            <h3 class="lb-climber-name">${escapeHtml(climber.displayName)}</h3>
            <div class="lb-climber-meta">
              <span class="lb-climber-level">Level ${climber.level || 1}</span>
              <span class="lb-climber-badges">${climber.badgesCount || 0} Badges</span>
            </div>
          </div>
        </div>

        <div class="lb-climber-movement-display">
          <div class="lb-climber-movement-main">
            ${renderRankMovement(positionsGained, { compact: false })}
          </div>
          <div class="lb-climber-movement-detail">
            <span class="lb-climber-prev-rank">From #${previousRank}</span>
            <span class="lb-climber-arrow-mini" aria-hidden="true">→</span>
            <span class="lb-climber-curr-rank">#${climber.currentRank}</span>
          </div>
        </div>

        <div class="lb-climber-stats">
          <div class="lb-climber-stat">
            <span class="lb-climber-stat-label">XP Today</span>
            <strong class="lb-climber-stat-value">${formatMetricValue(climber.dailyXP || 0)} XP</strong>
          </div>
          <div class="lb-climber-stat-divider" aria-hidden="true"></div>
          <div class="lb-climber-stat">
            <span class="lb-climber-stat-label">Total XP</span>
            <strong class="lb-climber-stat-value">${formatMetricValue(climber.totalXP || 0)}</strong>
          </div>
        </div>
      </article>
    </section>
  `;
}

function formatDailyDate(periodId) {
  const parts = periodId.split("-");
  if (parts.length !== 3) return periodId;
  const [yyyy, mm, dd] = parts;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${dd} ${months[parseInt(mm, 10) - 1]} ${yyyy}`;
}

export function renderBiggestClimberCompact(climber, { currentPeriodId = null } = {}) {
  if (!climber) return "";

  const initials = getInitials(climber.displayName);
  const hasPhoto = climber.photoURL && climber.photoURL.startsWith("http");
  const positionsGained = climber.positionsGained || climber.movement || 0;

  return `
    <div class="lb-biggest-climber-compact" aria-label="Biggest Climber: ${escapeHtml(climber.displayName)}">
      <div class="lb-climber-compact-avatar">
        ${hasPhoto 
          ? `<img src="${escapeHtml(climber.photoURL)}" alt="" class="lb-climber-compact-img" loading="lazy">`
          : `<span class="lb-climber-compact-initials">${escapeHtml(initials)}</span>`
        }
        <span class="lb-climber-compact-arrow" aria-hidden="true">↑</span>
      </div>
      <div class="lb-climber-compact-info">
        <span class="lb-climber-compact-name">${escapeHtml(climber.displayName)}</span>
        <span class="lb-climber-compact-movement">↑ ${positionsGained} positions</span>
      </div>
      <span class="lb-climber-compact-rank">Now #${climber.currentRank}</span>
    </div>
  `;
}