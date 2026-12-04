/**
 * LeaderboardUserCard Component — Renders safe student avatar & display name.
 */

import { getInitials } from "../utils/leaderboardCalculations.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardAvatar(entry, sizeClass = "lb-avatar-sm") {
  const name = entry?.displayName || "Student";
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
  return `
    <div class="lb-user-cell">
      ${renderLeaderboardAvatar(entry, "lb-avatar-sm")}
      <div class="lb-user-meta">
        <span class="lb-user-name">${escapeHtml(name)}</span>
        ${isCurrentUser ? `<span class="lb-you-pill">You</span>` : ""}
      </div>
    </div>
  `;
}
