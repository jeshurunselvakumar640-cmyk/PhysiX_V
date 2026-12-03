/**
 * RankMovement Component — Displays genuine rank delta compared to prior recorded snapshot.
 */

import { formatRankMovement } from "../utils/leaderboardCalculations.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderRankMovement(movement, { compact = false } = {}) {
  const info = formatRankMovement(movement);
  if (info.direction === "none") {
    return `<span class="lb-move lb-move-none" title="No historical baseline yet" aria-label="${info.ariaLabel}">—</span>`;
  }
  const label = compact && info.shortText ? info.shortText : info.text;
  return `<span class="lb-move lb-move-${info.direction}" aria-label="${escapeHtml(info.ariaLabel)}">${escapeHtml(label)}</span>`;
}
