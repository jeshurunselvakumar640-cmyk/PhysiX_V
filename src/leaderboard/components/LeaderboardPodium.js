/**
 * LeaderboardPodium Component — Top 3 Podium Layout (1st Gold/Crown, 2nd Silver, 3rd Bronze)
 */

import { renderLeaderboardAvatar } from "./LeaderboardUserCard.js";
import { escapeHtml } from "./RankMovement.js";

export function renderLeaderboardPodium(podiumEntries = [], { category = "global", currentUid = null } = {}) {
  if (!Array.isArray(podiumEntries) || podiumEntries.length === 0) {
    return "";
  }

  const first = podiumEntries.find((e) => e.rank === 1) || null;
  const second = podiumEntries.find((e) => e.rank === 2) || null;
  const third = podiumEntries.find((e) => e.rank === 3) || null;

  const slots = [
    second ? { entry: second, tier: "silver", medal: "2", label: "2nd Place" } : null,
    first ? { entry: first, tier: "gold", medal: "1", label: "1st Place" } : null,
    third ? { entry: third, tier: "bronze", medal: "3", label: "3rd Place" } : null
  ].filter(Boolean);

  return `
    <section class="lb-podium-section" aria-label="Top 3 Students Podium">
      <div class="lb-podium-grid">
        ${slots.map(({ entry, tier, medal, label }) => {
          const totalXP = Number(entry.totalXP || 0);
          const isMe = Boolean(currentUid && entry.userId === currentUid);
          const isGold = tier === "gold";
          return `
            <article class="lb-podium-card lb-tier-${tier} ${isMe ? "is-current-user" : ""}" aria-label="${label}: ${escapeHtml(entry.displayName)}">
              <div class="lb-podium-top">
                <span class="lb-rank-pill lb-pill-${tier}">
                  ${isGold ? `
                    <svg class="lb-crown-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/>
                    </svg>
                  ` : ""}
                  #${medal}
                </span>
                ${isMe ? `<span class="lb-you-pill">You</span>` : ""}
              </div>

              <div class="lb-podium-avatar-wrap">
                ${renderLeaderboardAvatar(entry, isGold ? "lb-avatar-lg" : "lb-avatar-md")}
              </div>

              <h3 class="lb-podium-name">${escapeHtml(entry.displayName)}</h3>
              <div class="lb-podium-level">Level ${entry.level || 1} &bull; ${entry.badgesCount || 0} Badges</div>

              <div class="lb-podium-score-box">
                <span class="lb-podium-score-val">${totalXP.toLocaleString("en-IN")}</span>
                <span class="lb-podium-score-unit">XP</span>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}
