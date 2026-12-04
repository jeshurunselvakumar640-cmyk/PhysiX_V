/**
 * LeaderboardPage Controller — Manages /leaderboard UI State for the
 * single All-Time leaderboard using users/{uid}.totalXP as the ranking source.
 */

import { auth } from "../../firebase.js";
import { loadLeaderboardViewModel } from "../services/rankingService.js";
import { invalidateLeaderboardCache } from "../services/leaderboardService.js";
import { flushPendingLeaderboardSyncs, syncLeaderboardProfile } from "../services/leaderboardSyncService.js";
import {
  subscribeToLeaderboardCategory,
  unsubscribeAllLeaderboardListeners
} from "../services/leaderboardRealtimeService.js";
import { LEADERBOARD_CONFIG } from "../config/leaderboardConfig.js";
import { getCategoryMeta } from "../utils/leaderboardConstants.js";
import { splitPodiumAndTable } from "../utils/leaderboardCalculations.js";
import { renderLeaderboardTabs } from "../components/LeaderboardTabs.js";
import { renderLeaderboardStats } from "../components/LeaderboardStats.js";
import { renderLeaderboardPodium } from "../components/LeaderboardPodium.js";
import {
  renderLeaderboardSkeleton,
  renderLeaderboardEmpty,
  renderLeaderboardError,
  renderLeaderboardTable
} from "../components/LeaderboardTable.js";
import { renderYourRankingCard } from "../components/YourRankingCard.js";
import { renderLastUpdated, initLastUpdatedAutoUpdate, renderConnectionStatus } from "../components/LastUpdated.js";

export function createLeaderboardPageController({
  containerEl,
  onOpenProfile = () => {},
  onOpenLogin = () => {},
  getLocalFallbackStats = () => ({})
} = {}) {
  const state = {
    activeCategory: "global",
    entries: [],
    pagination: { limit: LEADERBOARD_CONFIG.pageSize, hasMore: false, nextCursor: null },
    meta: {},
    categoryRanking: null,
    globalRanking: null,
    isLoading: false,
    isLoadingMore: false,
    error: null,
    realtimeUnsubscribes: [],
    lastUpdatedAutoUpdate: null,
    lastUpdatedTimestamp: null,
    isRealtimeConnected: false,
    isRealtimeConnecting: true,
    realtimeError: null,
    activeRealtimeKey: null
  };

  function getAuthContext() {
    const user = auth?.currentUser;
    const isAuthenticated = Boolean(user && user.uid);
    return {
      isAuthenticated,
      uid: isAuthenticated ? user.uid : null,
      displayName: user?.displayName || getLocalFallbackStats()?.name || "Student Physicist"
    };
  }

  function clearRealtimeSubscriptions() {
    state.realtimeUnsubscribes.forEach((unsub) => {
      try { unsub(); } catch (_) {}
    });
    state.realtimeUnsubscribes = [];
    state.activeRealtimeKey = null;
    if (state.lastUpdatedAutoUpdate) {
      state.lastUpdatedAutoUpdate();
      state.lastUpdatedAutoUpdate = null;
    }
  }

  function updateLastUpdated(timestamp) {
    state.lastUpdatedTimestamp = timestamp;
    const el = containerEl?.querySelector(".lb-last-updated");
    if (el) {
      const timeEl = el.querySelector(".lb-last-updated-time");
      if (timeEl) {
        const now = Date.now();
        const diffMs = now - timestamp;
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHour = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHour / 24);

        let timeAgo;
        if (diffSec < 60) timeAgo = "Just now";
        else if (diffMin < 60) timeAgo = `${diffMin}m ago`;
        else if (diffHour < 24) timeAgo = `${diffHour}h ago`;
        else timeAgo = `${diffDay}d ago`;

        timeEl.textContent = timeAgo;
      }
    }
  }

  function setupRealtimeSubscriptions() {
    const authCtx = getAuthContext();
    const subKey = `global|${authCtx.uid || "guest"}`;
    if (state.activeRealtimeKey === subKey) return;

    clearRealtimeSubscriptions();
    state.activeRealtimeKey = subKey;
    state.isRealtimeConnected = false;
    state.isRealtimeConnecting = true;
    state.realtimeError = null;

    const catUnsub = subscribeToLeaderboardCategory("global", {}, {
      onInitial: (entries) => {
        if (state.activeCategory !== "global") return;
        state.entries = entries;
        state.isLoading = false;
        state.error = null;
        state.isRealtimeConnecting = false;
        state.isRealtimeConnected = true;
        state.realtimeError = null;
        state.lastUpdatedTimestamp = Date.now();
        render();
      },
      onUpdate: (entries) => {
        if (state.activeCategory !== "global") return;
        if (Array.isArray(entries)) {
          if (entries.length === 0 && state.entries.length > 0) return;
          state.entries = entries;
          state.isRealtimeConnected = true;
          state.isRealtimeConnecting = false;
          state.realtimeError = null;
          state.lastUpdatedTimestamp = Date.now();
          render();
        }
      },
      onError: (err) => {
        if (state.activeCategory !== "global") return;
        state.isRealtimeConnected = false;
        state.isRealtimeConnecting = false;
        const errType = err?.code || "unknown";
        const errMsg = err?.message || "Connection error";
        state.realtimeError = { type: errType, message: errMsg };
        render();
      }
    });
    state.realtimeUnsubscribes.push(catUnsub);
  }

  function render() {
    if (!containerEl) return;
    const authCtx = getAuthContext();
    const categoryMeta = getCategoryMeta("global");
    const { podium, tableRows } = splitPodiumAndTable(state.entries);
    const localStats = getLocalFallbackStats(authCtx.uid) || {};

    let contentHtml = "";
    if (state.isLoading && state.entries.length === 0) {
      contentHtml = renderLeaderboardSkeleton();
    } else if (state.error && state.entries.length === 0) {
      const isCfg = String(state.error).toLowerCase().includes("admin") || String(state.error).toLowerCase().includes("credentials");
      contentHtml = renderLeaderboardError(state.error, { isConfigMissing: isCfg });
    } else if (state.entries.length === 0) {
      contentHtml = renderLeaderboardEmpty(categoryMeta.label);
    } else {
      contentHtml = `
        ${renderLeaderboardPodium(podium, { category: "global", currentUid: authCtx.uid })}
        ${renderLeaderboardTable({
          rows: tableRows,
          category: "global",
          categoryMeta,
          currentUid: authCtx.uid,
          pagination: state.pagination,
          isLoadingMore: state.isLoadingMore
        })}
      `;
    }

    const lastUpdatedHtml = state.lastUpdatedTimestamp
      ? renderLastUpdated(state.lastUpdatedTimestamp, { showLive: true, label: "Rankings updated" })
      : renderLastUpdated(null, { showLive: true, label: "Rankings updated" });

    const connectionStatusHtml = renderConnectionStatus(state.isRealtimeConnected, {
      isConnecting: state.isRealtimeConnecting
    });

    containerEl.innerHTML = `
      ${renderLeaderboardTabs("global", { isLoading: state.isLoading })}
      ${renderLeaderboardStats({ categoryMeta, meta: state.meta, totalLoaded: state.entries.length })}
      <div class="lb-layout-grid">
        <div class="lb-main-col">
          ${contentHtml}
        </div>
        <div class="lb-side-col">
          ${renderYourRankingCard({
            isAuthenticated: authCtx.isAuthenticated,
            userDisplayName: authCtx.displayName,
            activeCategory: "global",
            categoryMeta,
            globalRanking: state.globalRanking,
            categoryRanking: state.categoryRanking,
            localFallbackStats: localStats
          })}
          <div class="lb-last-updated-container">
            ${lastUpdatedHtml}
            ${connectionStatusHtml}
          </div>
        </div>
      </div>
    `;

    bindEvents();
    if (state.lastUpdatedAutoUpdate) {
      state.lastUpdatedAutoUpdate();
    }
    state.lastUpdatedAutoUpdate = initLastUpdatedAutoUpdate(containerEl);
  }

  function bindEvents() {
    if (!containerEl) return;
    containerEl.querySelector("#btn-lb-refresh")?.addEventListener("click", () => {
      loadCategory({ forceRefresh: true });
    });

    containerEl.querySelector("#btn-lb-retry")?.addEventListener("click", () => {
      loadCategory({ forceRefresh: true });
    });

    containerEl.querySelector("#btn-lb-load-more")?.addEventListener("click", () => {
      loadMore();
    });

    containerEl.querySelector("#btn-lb-open-profile")?.addEventListener("click", () => {
      onOpenProfile("overview");
    });

    containerEl.querySelector("#btn-lb-signin")?.addEventListener("click", () => {
      onOpenLogin();
    });
  }

  async function loadCategory({ forceRefresh = false } = {}) {
    state.isLoading = true;
    state.error = null;
    if (forceRefresh) {
      invalidateLeaderboardCache();
    }
    render();
    setupRealtimeSubscriptions();

    const authCtx = getAuthContext();
    try {
      if (authCtx.isAuthenticated) {
        await flushPendingLeaderboardSyncs().catch(() => {});
        await syncLeaderboardProfile({
          displayName: authCtx.displayName,
          photoURL: auth?.currentUser?.photoURL || null
        }).catch(() => {});
      }

      const vm = await loadLeaderboardViewModel({
        uid: authCtx.uid,
        limit: LEADERBOARD_CONFIG.pageSize,
        forceRefresh
      });

      state.entries = vm.allEntries || [];
      state.pagination = vm.pagination || { limit: LEADERBOARD_CONFIG.pageSize, hasMore: false, nextCursor: null };
      state.meta = vm.meta || {};
      state.categoryRanking = vm.categoryRanking;
      state.globalRanking = vm.globalRanking;
      state.lastUpdatedTimestamp = Date.now();
      state.error = null;
    } catch (err) {
      state.error = err?.message || "Failed to fetch leaderboard rankings.";
      state.entries = [];
    } finally {
      state.isLoading = false;
      render();
    }
  }

  async function loadMore() {
    if (state.isLoadingMore || !state.pagination?.hasMore || !state.pagination?.nextCursor) return;
    state.isLoadingMore = true;
    render();

    const authCtx = getAuthContext();
    try {
      const vm = await loadLeaderboardViewModel({
        uid: authCtx.uid,
        limit: LEADERBOARD_CONFIG.pageSize,
        cursor: state.pagination.nextCursor
      });
      const existingIds = new Set(state.entries.map((e) => e.userId));
      const newRows = (vm.allEntries || []).filter((e) => !existingIds.has(e.userId));
      state.entries = [...state.entries, ...newRows];
      state.pagination = vm.pagination || { hasMore: false, nextCursor: null };
    } catch (_) {
      // Keep already-loaded rows visible
    } finally {
      state.isLoadingMore = false;
      render();
    }
  }

  return {
    open() {
      loadCategory();
    },
    refresh() {
      loadCategory({ forceRefresh: true });
    },
    destroy() {
      clearRealtimeSubscriptions();
    }
  };
}
