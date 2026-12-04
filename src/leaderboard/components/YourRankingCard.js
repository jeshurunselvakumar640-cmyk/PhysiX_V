/**
 * YourRankingCard Component — Logged-In Student Performance Card (All-Time only)
 */

import { formatMetricValue } from "../utils/leaderboardCalculations.js";
import { escapeHtml } from "./RankMovement.js";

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
          Sign in with Google or Email to sync your XP, experiment completions, and climb the PhysiX Leaderboard.
        </p>
        <div class="lb-your-actions">
          <button type="button" class="edu-btn edu-btn-primary edu-btn-pill" id="btn-lb-signin">Sign In / Join</button>
        </div>
      </aside>
    `;
  }

  const entry = globalRanking?.entry || categoryRanking?.entry || {};
  const globalRankDisplay = globalRanking?.rank ? `#${globalRanking.rank}` : "Unranked";
  const totalXp = entry.totalXP ?? localFallbackStats.totalXP ?? 0;
  const level = entry.level ?? localFallbackStats.level ?? 1;
  const badges = entry.badgesCount ?? localFallbackStats.badgesCount ?? 0;

  const scoreUnit = categoryMeta?.scoreUnit || "XP";

  return `
    <aside class="lb-your-card" aria-label="Your Performance Summary">
      <div class="lb-your-header">
        <div>
          <span class="lb-your-kicker">YOUR PERFORMANCE</span>
          <h3 class="lb-your-name">${escapeHtml(entry.displayName || userDisplayName)}</h3>
        </div>
        <div class="lb-your-rank-badge">
          <span class="lb-your-rank-label">${escapeHtml(categoryMeta?.label || "Global")} Rank</span>
          <strong class="lb-your-rank-val">${globalRankDisplay}</strong>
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
      </div>

      <div class="lb-your-actions">
        <button type="button" class="edu-btn edu-btn-primary edu-btn-pill" id="btn-lb-open-profile">View Detailed Profile</button>
      </div>
    </aside>
  `;
}
