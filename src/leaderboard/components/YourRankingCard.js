/**
 * YourRankingCard Component — Logged-In Student Performance Card
 */

import { formatMetricValue } from "../utils/leaderboardCalculations.js";
import { escapeHtml, renderRankMovement } from "./RankMovement.js";

export function renderYourRankingCard({
  isAuthenticated = false,
  userDisplayName = "Student",
  activeCategory = "global",
  categoryMeta,
  globalRanking = null,
  categoryRanking = null,
  localFallbackStats = {}
}) {
  if (!isAuthenticated) {
    return `
      <aside class="lb-your-card lb-your-guest" aria-label="Your Performance Summary">
        <div class="lb-your-header">
          <span class="lb-your-kicker">YOUR PERFORMANCE</span>
          <span class="lb-guest-pill">Guest Session</span>
        </div>
        <h3 class="lb-your-title">Sign in to join the rankings</h3>
        <p class="lb-your-desc">
          Sign in with Google or Email to sync your XP, experiment completions, weekly progress, and climb the PhysiX Leaderboard.
        </p>
        <div class="lb-your-actions">
          <button type="button" class="edu-btn edu-btn-primary edu-btn-pill" id="btn-lb-signin">Sign In / Join</button>
        </div>
      </aside>
    `;
  }

  const gEntry = globalRanking?.entry || categoryRanking?.entry || {};
  const globalRankDisplay = globalRanking?.rank ? `#${globalRanking.rank}` : "Unranked";
  const totalXp = gEntry.totalXP ?? localFallbackStats.totalXP ?? 0;
  const level = gEntry.level ?? localFallbackStats.level ?? 1;
  const badges = gEntry.badgesCount ?? localFallbackStats.badgesCount ?? 0;
  const weeklyXp = gEntry.weeklyXP ?? categoryRanking?.entry?.weeklyXP ?? 0;

  const activeRank = categoryRanking?.rank;
  const movement = categoryRanking?.movement ?? globalRanking?.movement ?? null;
  const xpToNext = categoryRanking?.xpToNextRank;
  const nextRivalName = categoryRanking?.nextRival?.displayName;
  const scoreUnit = categoryMeta?.scoreUnit || "XP";

  return `
    <aside class="lb-your-card" aria-label="Your Performance Summary">
      <div class="lb-your-header">
        <div>
          <span class="lb-your-kicker">YOUR PERFORMANCE</span>
          <h3 class="lb-your-name">${escapeHtml(gEntry.displayName || userDisplayName)}</h3>
        </div>
        <div class="lb-your-rank-badge">
          <span class="lb-your-rank-label">${escapeHtml(categoryMeta?.label || "Global")} Rank</span>
          <strong class="lb-your-rank-val">${activeRank ? `#${activeRank}` : globalRankDisplay}</strong>
        </div>
      </div>

      <div class="lb-your-stats-grid">
        <div class="lb-your-stat">
          <span class="lb-stat-k">All-Time Leadership</span>
          <strong class="lb-stat-v">${globalRankDisplay}</strong>
        </div>
        <div class="lb-your-stat">
          <span class="lb-stat-k">Total XP</span>
          <strong class="lb-stat-v">${formatMetricValue(totalXp)}</strong>
        </div>
        <div class="lb-your-stat">
          <span class="lb-stat-k">Current Level</span>
          <strong class="lb-stat-v">${level}</strong>
        </div>
        <div class="lb-your-stat">
          <span class="lb-stat-k">Badges</span>
          <strong class="lb-stat-v">${badges}</strong>
        </div>
        <div class="lb-your-stat">
          <span class="lb-stat-k">Weekly XP</span>
          <strong class="lb-stat-v">${formatMetricValue(weeklyXp)}</strong>
        </div>
        <div class="lb-your-stat">
          <span class="lb-stat-k">Rank Movement</span>
          <div class="lb-stat-v">${renderRankMovement(movement)}</div>
        </div>
      </div>

      ${xpToNext ? `
        <div class="lb-next-rival-bar">
          <span><strong>${formatMetricValue(xpToNext)} ${escapeHtml(scoreUnit)}</strong> needed to overtake ${escapeHtml(nextRivalName || "the next student")}</span>
        </div>
      ` : ""}

      <div class="lb-your-actions">
        <button type="button" class="edu-btn edu-btn-primary edu-btn-pill" id="btn-lb-open-profile">View Detailed Profile</button>
      </div>
    </aside>
  `;
}
