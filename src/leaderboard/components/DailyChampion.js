/**
 * DailyChampion Component — Displays the Daily Champion section
 * Shows: Student name, Profile avatar, XP earned today, Activities completed, Current global rank
 */

import { formatMetricValue, getInitials } from "../utils/leaderboardCalculations.js";
import { escapeHtml } from "./RankMovement.js";

export function renderDailyChampion(champion, { currentPeriodId = null, isLoading = false } = {}) {
  if (!champion && !isLoading) {
    return `
      <section class="lb-daily-champion-section" aria-label="Daily Champion">
        <div class="lb-daily-champion-card lb-empty">
          <div class="lb-champion-header">
            <span class="lb-champion-kicker">DAILY CHAMPION</span>
            <span class="lb-champion-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-champion-placeholder">
            <div class="lb-champion-avatar-placeholder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <circle cx="12" cy="8" r="5"></circle>
                <path d="M20 21c0-3.5-2.5-6.5-6-6.5S8 17.5 8 21"></path>
              </svg>
            </div>
            <h3 class="lb-champion-placeholder-text">No champion yet</h3>
            <p class="lb-champion-placeholder-desc">Complete experiments and quizzes to become today's champion!</p>
          </div>
        </div>
      </section>
    `;
  }

  if (isLoading) {
    return `
      <section class="lb-daily-champion-section" aria-label="Daily Champion" aria-busy="true">
        <div class="lb-daily-champion-card lb-loading">
          <div class="lb-champion-header">
            <span class="lb-champion-kicker">DAILY CHAMPION</span>
            <span class="lb-champion-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-champion-skeleton">
            <div class="lb-skel lb-skel-lg lb-champion-skel-avatar"></div>
            <div class="lb-skel lb-skel-md lb-champion-skel-name"></div>
            <div class="lb-skel lb-skel-sm lb-champion-skel-xp"></div>
            <div class="lb-skel lb-skel-sm lb-champion-skel-rank"></div>
          </div>
        </div>
      </section>
    `;
  }

  const initials = getInitials(champion.displayName);
  const hasPhoto = champion.photoURL && champion.photoURL.startsWith("http");

  return `
    <section class="lb-daily-champion-section" aria-label="Daily Champion">
      <article class="lb-daily-champion-card" aria-label="Daily Champion: ${escapeHtml(champion.displayName)}">
        <div class="lb-champion-header">
          <div>
            <span class="lb-champion-kicker">DAILY CHAMPION</span>
            <span class="lb-champion-date">${currentPeriodId ? formatDailyDate(currentPeriodId) : "Today"}</span>
          </div>
          <div class="lb-champion-crown" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor" width="28" height="28">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
            </svg>
          </div>
        </div>

        <div class="lb-champion-main">
          <div class="lb-champion-avatar-wrap">
            ${hasPhoto 
              ? `<img src="${escapeHtml(champion.photoURL)}" alt="" class="lb-champion-avatar-img" loading="lazy">`
              : `<div class="lb-champion-avatar-initials">${escapeHtml(initials)}</div>`
            }
            <span class="lb-champion-rank-badge">#1</span>
          </div>

          <div class="lb-champion-info">
            <h3 class="lb-champion-name">${escapeHtml(champion.displayName)}</h3>
            <div class="lb-champion-meta">
              <span class="lb-champion-level">Level ${champion.level || 1}</span>
              <span class="lb-champion-badges">${champion.badgesCount || 0} Badges</span>
            </div>
          </div>
        </div>

        <div class="lb-champion-stats">
          <div class="lb-champion-stat">
            <span class="lb-champion-stat-label">XP Earned Today</span>
            <strong class="lb-champion-stat-value">${formatMetricValue(champion.dailyXP || 0)} XP</strong>
          </div>
          <div class="lb-champion-stat-divider" aria-hidden="true"></div>
          <div class="lb-champion-stat">
            <span class="lb-champion-stat-label">Activities</span>
            <strong class="lb-champion-stat-value">${champion.activitiesCompleted || "—"}</strong>
          </div>
          <div class="lb-champion-stat-divider" aria-hidden="true"></div>
          <div class="lb-champion-stat">
            <span class="lb-champion-stat-label">Global Rank</span>
            <strong class="lb-champion-stat-value">${champion.globalRank ? `#${champion.globalRank}` : "Unranked"}</strong>
          </div>
        </div>
      </article>
    </section>
  `;
}

function formatDailyDate(periodId) {
  // periodId is YYYY-MM-DD
  const parts = periodId.split("-");
  if (parts.length !== 3) return periodId;
  const [yyyy, mm, dd] = parts;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${dd} ${months[parseInt(mm, 10) - 1]} ${yyyy}`;
}

export function renderDailyChampionCompact(champion, { currentPeriodId = null } = {}) {
  if (!champion) return "";

  const initials = getInitials(champion.displayName);
  const hasPhoto = champion.photoURL && champion.photoURL.startsWith("http");

  return `
    <div class="lb-daily-champion-compact" aria-label="Daily Champion: ${escapeHtml(champion.displayName)}">
      <div class="lb-champion-compact-avatar">
        ${hasPhoto 
          ? `<img src="${escapeHtml(champion.photoURL)}" alt="" class="lb-champion-compact-img" loading="lazy">`
          : `<span class="lb-champion-compact-initials">${escapeHtml(initials)}</span>`
        }
        <span class="lb-champion-compact-crown" aria-hidden="true">👑</span>
      </div>
      <div class="lb-champion-compact-info">
        <span class="lb-champion-compact-name">${escapeHtml(champion.displayName)}</span>
        <span class="lb-champion-compact-xp">${formatMetricValue(champion.dailyXP || 0)} XP today</span>
      </div>
      ${champion.globalRank ? `<span class="lb-champion-compact-rank">Global #${champion.globalRank}</span>` : ""}
    </div>
  `;
}