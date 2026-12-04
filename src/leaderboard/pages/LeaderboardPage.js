/**
 * LeaderboardPage Controller — Manages /leaderboard UI State, Tab Switching,
 * Pagination, Countdown Timer, Real-Time Updates, Daily Champion, Biggest Climber,
 * Historical Ranking & Live Auth Synchronization
 */

import { auth, db, onSnapshot, doc, collection, query, where, orderBy, limit } from "../../firebase.js";
import { loadLeaderboardViewModel } from "../services/rankingService.js";
import { invalidateLeaderboardCache, fetchUserDailyHistory, fetchDailySnapshot, fetchDailyChampion, fetchBiggestClimber, fetchDailyStats, fetchDailyPeriodInfo } from "../services/leaderboardService.js";
import { flushPendingLeaderboardSyncs, syncLeaderboardProfile, claimWeeklyChampionReward } from "../services/leaderboardSyncService.js";
import {
  subscribeToLeaderboardCategory,
  subscribeToDailySnapshot,
  subscribeToDailyChampion,
  subscribeToBiggestClimber,
  unsubscribeAllLeaderboardListeners,
  getCurrentDailyPeriodId,
  getPreviousDailyPeriodId
} from "../services/leaderboardRealtimeService.js";
import { LEADERBOARD_CONFIG } from "../config/leaderboardConfig.js";
import { getCategoryMeta } from "../utils/leaderboardConstants.js";
import { formatResetCountdown, splitPodiumAndTable, getClientKolkataWeekWindow } from "../utils/leaderboardCalculations.js";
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
import { renderDailyChampion } from "../components/DailyChampion.js";
import { renderBiggestClimber } from "../components/BiggestClimber.js";
import { renderHistoricalRanking, renderPreviousChampions } from "../components/HistoricalRanking.js";
import { renderLastUpdated, initLastUpdatedAutoUpdate } from "../components/LastUpdated.js";

export function createLeaderboardPageController({
  containerEl,
  onOpenProfile = () => {},
  onOpenLogin = () => {},
  getLocalFallbackStats = () => ({})
} = {}) {
  const state = {
    activeCategory: "global",
    entries: [],
    pagination: { limit: LEADERBOARD_CONFIG.pageSize, hasMore: false, nextCursor: null, nextOffset: 0 },
    meta: {},
    categoryRanking: null,
    globalRanking: null,
    isLoading: false,
    isLoadingMore: false,
    error: null,
    countdownTimer: null,
    realtimeUnsubscribes: [],
    lastUpdatedAutoUpdate: null,
    dailyChampion: null,
    biggestClimber: null,
    dailySnapshot: null,
    dailyLoaded: false,
    userDailyHistory: null,
    previousChampions: null,
    weeklyClaimResult: null,
    checkedWeeklyClaimUid: null,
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

  function clearCountdownTimer() {
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }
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

  function startCountdownIfWeekly() {
    clearCountdownTimer();
    if (state.activeCategory !== "weekly" || !state.meta?.weekEndAt) return;
    const targetMs = Date.parse(state.meta.weekEndAt);
    if (!Number.isFinite(targetMs)) return;

    state.countdownTimer = setInterval(() => {
      const el = containerEl?.querySelector("#lb-countdown-text");
      if (!el) return;
      const remaining = Math.max(0, targetMs - Date.now());
      el.textContent = formatResetCountdown(remaining);
    }, 30000);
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
    const weekWin = getClientKolkataWeekWindow();
    const subKey = `${state.activeCategory}|${weekWin.weekId}|${authCtx.uid || "guest"}`;
    if (state.activeRealtimeKey === subKey) return;

    clearRealtimeSubscriptions();
    state.activeRealtimeKey = subKey;
    state.isRealtimeConnected = false;
    state.isRealtimeConnecting = true;
    state.realtimeError = null;
    updateConnectionStatus(false);

    const subscribedCategory = state.activeCategory;
    const currentPeriodId = getCurrentDailyPeriodId();

    // 1. Subscribe to category leaderboard (top 50)
    const catUnsub = subscribeToLeaderboardCategory(subscribedCategory, {
      weekId: weekWin.weekId
    }, {
      onInitial: (entries) => {
        if (state.activeCategory !== subscribedCategory) return;
        state.entries = entries;
        state.isLoading = false;
        state.error = null;
        state.isRealtimeConnecting = false;
        state.isRealtimeConnected = true;
        state.realtimeError = null;
        state.lastUpdatedTimestamp = Date.now();
        updateConnectionStatus(true);
        render();
      },
      onUpdate: (entries) => {
        if (state.activeCategory !== subscribedCategory) return;
        if (Array.isArray(entries)) {
          if (entries.length === 0 && state.entries.length > 0) return;
          state.entries = entries;
          state.isRealtimeConnected = true;
          state.isRealtimeConnecting = false;
          state.realtimeError = null;
          state.lastUpdatedTimestamp = Date.now();
          updateConnectionStatus(true);
          updatePodiumAndTable();
          render();
        }
      },
      onError: (err) => {
        if (state.activeCategory !== subscribedCategory) return;
        state.isRealtimeConnected = false;
        state.isRealtimeConnecting = false;
        const errType = err?.code || "unknown";
        const errMsg = err?.message || "Connection error";
        state.realtimeError = { type: errType, message: errMsg };
        // Keep activeRealtimeKey so the page can retry on user action
        updateConnectionStatus(false);
        render();
      }
    });
    state.realtimeUnsubscribes.push(catUnsub);

    // 2. Subscribe to daily snapshot
    const snapshotUnsub = subscribeToDailySnapshot(currentPeriodId, {
      onInitial: (data) => {
        if (data) {
          state.dailySnapshot = data;
          state.dailyChampion = data.champion;
          state.biggestClimber = data.biggestClimber;
          renderDailySections();
        }
      },
      onUpdate: (data) => {
        if (data) {
          state.dailySnapshot = data;
          state.dailyChampion = data.champion;
          state.biggestClimber = data.biggestClimber;
          renderDailySections();
        }
      },
      onError: () => {}
    });
    state.realtimeUnsubscribes.push(snapshotUnsub);

    // 3. Subscribe to daily champion (backup)
    const championUnsub = subscribeToDailyChampion(currentPeriodId, {
      onUpdate: (champion) => {
        if (champion) {
          state.dailyChampion = champion;
          renderDailySections();
        }
      },
      onError: () => {}
    });
    state.realtimeUnsubscribes.push(championUnsub);

    // 4. Subscribe to biggest climber (backup)
    const climberUnsub = subscribeToBiggestClimber(currentPeriodId, {
      onUpdate: (climber) => {
        if (climber) {
          state.biggestClimber = climber;
          renderDailySections();
        }
      },
      onError: () => {}
    });
    state.realtimeUnsubscribes.push(climberUnsub);
  }

  async function loadUserDailyHistory(uid) {
    try {
      const data = await fetchUserDailyHistory(uid, 30);
      if (data?.success) {
        state.userDailyHistory = data.history || [];
        renderHistoricalSection();
      }
    } catch (_) {
      state.userDailyHistory = [];
    }
  }

  async function loadPreviousChampions() {
    try {
      const champions = [];
      for (let i = 1; i <= 7; i++) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const periodId = getCurrentDailyPeriodId(date.getTime());
        const data = await fetchDailyChampion(periodId);
        if (data?.success && data.champion) {
          champions.push({ ...data.champion, periodId });
        }
      }
      state.previousChampions = champions;
      renderHistoricalSection();
    } catch (_) {
      state.previousChampions = [];
    }
  }

  function updateConnectionStatus(connected) {
    if (connected !== undefined) state.isRealtimeConnected = connected;
    const el = containerEl?.querySelector(".lb-connection-status");
    if (el) {
      let statusClass, statusText;
      if (state.isRealtimeConnected) {
        statusClass = "connected";
        statusText = "Connected";
      } else if (state.isRealtimeConnecting) {
        statusClass = "connecting";
        statusText = "Connecting...";
      } else if (state.realtimeError) {
        statusClass = "error";
        const typeLabels = {
          permission: "Permission denied",
          authentication: "Authentication required",
          index: "Database index missing",
          network: "Network error",
          unknown: "Connection error"
        };
        statusText = typeLabels[state.realtimeError.type] || state.realtimeError.message || "Error";
      } else {
        statusClass = "disconnected";
        statusText = "Disconnected";
      }
      el.className = `lb-connection-status ${statusClass}`;
      const textEl = el.querySelector(".lb-connection-text");
      if (textEl) textEl.textContent = statusText;
    }
  }

  function updatePodiumAndTable() {
    if (!containerEl) return;
    const authCtx = getAuthContext();
    const { podium, tableRows } = splitPodiumAndTable(state.entries);

    const podiumEl = containerEl.querySelector(".lb-podium-section");
    if (podiumEl) {
      podiumEl.innerHTML = renderLeaderboardPodium(podium, { category: state.activeCategory, currentUid: authCtx.uid });
    }

    const tableBodyEl = containerEl.querySelector(".lb-table tbody");
    if (tableBodyEl) {
      tableBodyEl.innerHTML = tableRows.map((entry) => {
        const isMe = Boolean(authCtx.uid && entry.userId === authCtx.uid);
        const score = extractCategoryDisplayScore(entry, state.activeCategory);
        return `
          <tr class="lb-table-row ${isMe ? "is-current-user" : ""}">
            <td class="lb-col-rank">
              <span class="lb-rank-num">#${entry.rank}</span>
              ${renderRankMovement(entry.movement, { compact: true })}
            </td>
            <td class="lb-col-student">
              ${renderLeaderboardUserCell(entry, { isCurrentUser: isMe, category: state.activeCategory })}
            </td>
            <td class="lb-col-level">
              <span class="lb-level-badge">Lvl ${entry.level || 1}</span>
            </td>
            <td class="lb-col-score">
              <div class="lb-score-wrap">
                <strong>${score.primary} ${score.unit}</strong>
                ${score.secondary ? `<span class="lb-score-sub">${score.secondary}</span>` : ""}
              </div>
            </td>
            <td class="lb-col-badges">
              <span class="lb-badges-count">${entry.badgesCount || 0}</span>
            </td>
          </tr>
        `;
      }).join("");
    }
  }

  function renderDailySections() {
    if (!containerEl) return;

    const dailyChampionEl = containerEl.querySelector("#lb-daily-champion");
    if (dailyChampionEl) {
      dailyChampionEl.innerHTML = renderDailyChampion(state.dailyChampion, {
        currentPeriodId: getCurrentDailyPeriodId(),
        isLoading: false
      });
    }

    const biggestClimberEl = containerEl.querySelector("#lb-biggest-climber");
    if (biggestClimberEl) {
      biggestClimberEl.innerHTML = renderBiggestClimber(state.biggestClimber, {
        currentPeriodId: getCurrentDailyPeriodId(),
        isLoading: false
      });
    }
  }

  function renderHistoricalSection() {
    if (!containerEl) return;

    const historicalEl = containerEl.querySelector("#lb-historical-ranking");
    if (historicalEl) {
      const authCtx = getAuthContext();
      historicalEl.innerHTML = renderHistoricalRanking(state.userDailyHistory || [], {
        currentUid: authCtx.uid,
        limit: 7
      });
    }

    const championsEl = containerEl.querySelector("#lb-previous-champions");
    if (championsEl) {
      championsEl.innerHTML = renderPreviousChampions(state.previousChampions || [], { limit: 5 });
    }
  }

  function render() {
    if (!containerEl) return;
    const authCtx = getAuthContext();
    const categoryMeta = getCategoryMeta(state.activeCategory);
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
        ${renderLeaderboardPodium(podium, { category: state.activeCategory, currentUid: authCtx.uid })}
        ${renderLeaderboardTable({
          rows: tableRows,
          category: state.activeCategory,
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
      ${renderLeaderboardTabs(state.activeCategory, { isLoading: state.isLoading })}
      ${renderLeaderboardStats({ categoryMeta, meta: state.meta, totalLoaded: state.entries.length })}
      ${state.weeklyClaimResult?.awarded ? `
        <div class="lb-weekly-claim-banner" role="status">
          <strong>Weekly Champion Bonus Claimed!</strong> You placed #1 in week ${state.weeklyClaimResult.previousWeekId} and earned <strong>+${state.weeklyClaimResult.xpAwarded} Bonus XP</strong>!
        </div>
      ` : ""}
      <div class="lb-layout-grid">
        <div class="lb-main-col">
          ${contentHtml}
          <div class="lb-daily-sections">
            <div id="lb-daily-champion" class="lb-daily-champion-container">
              ${renderDailyChampion(state.dailyChampion, {
                currentPeriodId: getCurrentDailyPeriodId(),
                isLoading: !state.dailyLoaded
              })}
            </div>
            <div id="lb-biggest-climber" class="lb-biggest-climber-container">
              ${renderBiggestClimber(state.biggestClimber, {
                currentPeriodId: getCurrentDailyPeriodId(),
                isLoading: !state.dailyLoaded
              })}
            </div>
            <div id="lb-historical-ranking" class="lb-historical-ranking-container">
              ${renderHistoricalRanking(state.userDailyHistory || [], {
                currentUid: authCtx.uid,
                limit: 7
              })}
            </div>
            <div id="lb-previous-champions" class="lb-previous-champions-container">
              ${renderPreviousChampions(state.previousChampions || [], { limit: 5 })}
            </div>
          </div>
        </div>
        <div class="lb-side-col">
          ${renderYourRankingCard({
            isAuthenticated: authCtx.isAuthenticated,
            userDisplayName: authCtx.displayName,
            activeCategory: state.activeCategory,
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
    startCountdownIfWeekly();
    if (state.lastUpdatedAutoUpdate) {
      state.lastUpdatedAutoUpdate();
    }
    state.lastUpdatedAutoUpdate = initLastUpdatedAutoUpdate(containerEl);
  }

  function bindEvents() {
    if (!containerEl) return;
    containerEl.querySelectorAll("[data-lb-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextCat = btn.getAttribute("data-lb-tab");
        if (nextCat && nextCat !== state.activeCategory) {
          switchCategory(nextCat);
        }
      });
    });

    containerEl.querySelector("#btn-lb-refresh")?.addEventListener("click", () => {
      loadCategory(state.activeCategory, { forceRefresh: true });
    });

    containerEl.querySelector("#btn-lb-retry")?.addEventListener("click", () => {
      loadCategory(state.activeCategory, { forceRefresh: true });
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

  async function loadCategory(category = state.activeCategory, { forceRefresh = false } = {}) {
    state.activeCategory = category;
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
        if (state.checkedWeeklyClaimUid !== authCtx.uid) {
          state.checkedWeeklyClaimUid = authCtx.uid;
          const claimRes = await claimWeeklyChampionReward().catch(() => null);
          if (claimRes?.awarded) {
            state.weeklyClaimResult = claimRes;
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("physix:xp-synced", {
                detail: { uid: authCtx.uid, totalXP: claimRes.totalXP, awarded: claimRes.xpAwarded, reason: `Weekly #1 Champion (${claimRes.previousWeekId})` }
              }));
            }
          }
        }
      }

      const vm = await loadLeaderboardViewModel(category, {
        uid: authCtx.uid,
        limit: LEADERBOARD_CONFIG.pageSize,
        forceRefresh
      });

      if (state.activeCategory !== category) return;
      state.entries = vm.allEntries || [];
      state.pagination = vm.pagination || { limit: LEADERBOARD_CONFIG.pageSize, hasMore: false, nextCursor: null };
      state.meta = vm.meta || {};
      state.categoryRanking = vm.categoryRanking;
      state.globalRanking = vm.globalRanking;
      state.lastUpdatedTimestamp = Date.now();
      state.error = null;

      // Fetch daily leaderboard data (only once per session, not on every tab switch)
      if (!state.dailyLoaded) {
        try {
          const [snapshotData, championData, climberData] = await Promise.all([
            fetchDailySnapshot(),
            fetchDailyChampion(),
            fetchBiggestClimber()
          ].map(p => p.catch(() => null)));

          if (snapshotData?.success) {
            state.dailySnapshot = snapshotData.snapshot;
            state.dailyChampion = snapshotData.champion || championData?.champion || null;
            state.biggestClimber = snapshotData.biggestClimber || climberData?.climber || null;
          } else {
            state.dailyChampion = championData?.champion || null;
            state.biggestClimber = climberData?.climber || null;
          }
        } catch (err) {
          console.warn("[Leaderboard] Failed to fetch daily data:", err);
        } finally {
          state.dailyLoaded = true;
        }
      }

      // Fetch user's daily history and previous champions if authenticated
      if (authCtx.isAuthenticated && state.userDailyHistory === null) {
        loadUserDailyHistory(authCtx.uid);
        if (state.dailySnapshot) {
          loadPreviousChampions();
        } else {
          state.previousChampions = [];
        }
      }
    } catch (err) {
      if (state.activeCategory !== category) return;
      state.error = err?.message || "Failed to fetch leaderboard rankings.";
      state.entries = [];
    } finally {
      if (state.activeCategory === category) {
        state.isLoading = false;
        render();
      }
    }
  }

  async function loadMore() {
    if (state.isLoadingMore || !state.pagination?.hasMore || !state.pagination?.nextCursor) return;
    state.isLoadingMore = true;
    render();

    const authCtx = getAuthContext();
    try {
      const vm = await loadLeaderboardViewModel(state.activeCategory, {
        uid: authCtx.uid,
        limit: LEADERBOARD_CONFIG.pageSize,
        cursor: state.pagination.nextCursor,
        offset: state.pagination.nextOffset || state.entries.length,
        weekId: state.meta?.weekId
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

  function switchCategory(category) {
    if (!category || state.activeCategory === category) return;
    state.entries = [];
    state.pagination = { limit: LEADERBOARD_CONFIG.pageSize, hasMore: false, nextCursor: null, nextOffset: 0 };
    loadCategory(category);
  }

  return {
    open() {
      loadCategory(state.activeCategory);
    },
    refresh() {
      loadCategory(state.activeCategory, { forceRefresh: true });
    },
    destroy() {
      clearCountdownTimer();
      clearRealtimeSubscriptions();
    },
    switchCategory
  };
}

// Import required functions for render()
import { extractCategoryDisplayScore } from "../utils/leaderboardCalculations.js";
import { renderLeaderboardUserCell } from "../components/LeaderboardUserCard.js";
import { renderRankMovement } from "../components/RankMovement.js";
import { renderConnectionStatus } from "../components/LastUpdated.js";