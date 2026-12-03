/**
 * LeaderboardUserCard Component — Renders safe student avatar & display name.
 */

import { getInitials } from "../utils/leaderboardCalculations.js";
import { getAllTimeLeadershipTier } from "../utils/leaderboardConstants.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardAvatar(entry, sizeClass = "lb-avatar-sm") {
  const name = entry?.displayName || "PhysiX Scholar";
  const initials = getInitials(name);
  if (entry?.photoURL) {
    return `
      <span class="lb-avatar ${sizeClass}">
        <img src="${escapeHtml(entry.photoURL)}" alt="${escapeHtml(name)}" loading="lazy"
          onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='flex';" />
        <span class="lb-avatar-fallback" style="display:none;">${escapeHtml(initials)}</span>
      </span>
    `;
  }
  return `
    <span class="lb-avatar ${sizeClass}" aria-hidden="true">
      <span class="lb-avatar-fallback">${escapeHtml(initials)}</span>
    </span>
  `;
}

export function renderLeaderboardUserCell(entry, { isCurrentUser = false, category = "global" } = {}) {
  const name = entry?.displayName || "PhysiX Scholar";
  const allTimeRank = category === "global" ? entry?.rank : entry?.allTimeRank;
  const leadership = getAllTimeLeadershipTier(allTimeRank);
  return `
    <div class="lb-user-cell">
      ${renderLeaderboardAvatar(entry, "lb-avatar-sm")}
      <div class="lb-user-meta">
        <span class="lb-user-name">${escapeHtml(name)}</span>
        ${leadership ? `<span class="lb-leadership-pill tier-${leadership.tier}" title="All-Time Leadership Rank">${escapeHtml(leadership.label)}</span>` : ""}
        ${isCurrentUser ? `<span class="lb-you-pill">You</span>` : ""}
      </div>
    </div>
  `;
}
