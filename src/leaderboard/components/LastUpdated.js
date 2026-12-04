/**
 * LastUpdated Component — Displays the last updated timestamp with live indicator
 */

import { escapeHtml } from "./RankMovement.js";

export function renderLastUpdated(timestamp, { showLive = true, label = "Last updated" } = {}) {
  if (!timestamp) {
    return `
      <div class="lb-last-updated" aria-live="polite">
        <span class="lb-last-updated-label">${escapeHtml(label)}</span>
        <span class="lb-last-updated-time">—</span>
        ${showLive ? `<span class="lb-live-indicator" aria-hidden="true"><span class="lb-live-pulse"></span> Live</span>` : ""}
      </div>
    `;
  }

  const date = new Date(timestamp);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  let timeAgo;
  if (diffSec < 60) {
    timeAgo = "Just now";
  } else if (diffMin < 60) {
    timeAgo = `${diffMin}m ago`;
  } else if (diffHour < 24) {
    timeAgo = `${diffHour}h ago`;
  } else {
    timeAgo = `${diffDay}d ago`;
  }

  const formattedTime = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const formattedDate = date.toLocaleDateString([], { month: "short", day: "numeric" });

  return `
    <div class="lb-last-updated" aria-live="polite" data-timestamp="${date.toISOString()}">
      <span class="lb-last-updated-label">${escapeHtml(label)}</span>
      <span class="lb-last-updated-time" title="${formattedDate} at ${formattedTime}">${escapeHtml(timeAgo)}</span>
      ${showLive ? `<span class="lb-live-indicator" aria-hidden="true"><span class="lb-live-pulse"></span> Live</span>` : ""}
    </div>
  `;
}

export function renderConnectionStatus(isConnected, { showDetails = false, isConnecting = false } = {}) {
  const statusClass = isConnected ? "connected" : isConnecting ? "connecting" : "disconnected";
  const statusText = isConnected ? "Connected" : isConnecting ? "Connecting..." : "Reconnecting...";
  return `
    <div class="lb-connection-status ${statusClass}" aria-live="polite">
      <span class="lb-connection-indicator" aria-hidden="true"></span>
      <span class="lb-connection-text">${statusText}</span>
      ${showDetails && !isConnected ? `<span class="lb-connection-retry">${isConnecting ? "Establishing connection..." : "Retrying..."}</span>` : ""}
    </div>
  `;
}

/**
 * Creates a self-updating last updated element that refreshes the "time ago" text every minute.
 * Call this after rendering to start the auto-update.
 */
export function initLastUpdatedAutoUpdate(containerEl, selector = ".lb-last-updated") {
  const element = containerEl?.querySelector(selector);
  if (!element) return () => {};

  const timestampAttr = element.getAttribute("data-timestamp");
  if (!timestampAttr) return () => {};

  const baseTime = new Date(timestampAttr).getTime();

  const update = () => {
    const now = Date.now();
    const diffMs = now - baseTime;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    let timeAgo;
    if (diffSec < 60) {
      timeAgo = "Just now";
    } else if (diffMin < 60) {
      timeAgo = `${diffMin}m ago`;
    } else if (diffHour < 24) {
      timeAgo = `${diffHour}h ago`;
    } else {
      timeAgo = `${diffDay}d ago`;
    }

    const timeEl = element.querySelector(".lb-last-updated-time");
    if (timeEl) {
      timeEl.textContent = timeAgo;
    }
  };

  // Initial update
  update();

  // Update every 30 seconds
  const intervalId = setInterval(update, 30000);

  return () => clearInterval(intervalId);
}