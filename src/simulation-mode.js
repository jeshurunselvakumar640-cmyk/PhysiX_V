/**
 * PhysiX — Reusable Global Simulation Mode & Lifecycle Coordinator
 * Provides unified 66/34 Desktop & 70/30 Mobile Landscape Split-Screen Simulation Shell,
 * Categorized Right-Half Scrollable Advanced Controls Drawer, Real-Node Binding (Zero Duplicate State),
 * User-Gesture Fullscreen/Landscape Fallback, and rAF/ResizeObserver Coordinator across all 14 labs.
 */

export function ensureDprCanvas(canvas, ctx, logicalW, logicalH) {
  if (!canvas || !ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(logicalW));
  const h = Math.max(1, Math.round(logicalH));
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function observeElementResize(targetEl, callback) {
  if (!targetEl || typeof ResizeObserver === "undefined") return () => {};
  let rafId = null;
  let lastW = 0;
  let lastH = 0;
  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const w = Math.round(entry.contentRect?.width || 0);
      const h = Math.round(entry.contentRect?.height || 0);
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => callback(w, h));
    }
  });
  ro.observe(targetEl);
  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    ro.disconnect();
  };
}

/**
 * Device capability detection (Part 6):
 * Uses pointer precision, hover capability, touch points, and UA fallback rather than viewport width alone,
 * so narrow desktop windows NEVER falsely enter Mobile Simulation Mode while real mobile devices always do.
 */
export function detectMobileDevice() {
  if (typeof window === "undefined") return false;
  const coarsePointer = Boolean(
    window.matchMedia?.("(pointer: coarse)")?.matches ||
      window.matchMedia?.("(any-pointer: coarse)")?.matches
  );
  const noHover = Boolean(
    window.matchMedia?.("(hover: none)")?.matches ||
      window.matchMedia?.("(any-hover: none)")?.matches
  );
  const maxTouch = (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0) > 0;
  const mobileUa = typeof navigator !== "undefined" && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "");

  if (coarsePointer && (noHover || maxTouch)) return true;
  if (maxTouch && mobileUa) return true;
  return false;
}

class SimulationModeManager {
  constructor() {
    this.activeExpId = null;
    this.activeSection = null;
    this.configs = new Map();
    this.lifecycles = new Map();
    this.mountedShells = new Map();
    this.drawerEl = null;
    this.drawerBodyEl = null;
    this.drawerTitleEl = null;
    this.drawerSubEl = null;
    this.isDrawerOpen = false;
    this.isSimModeActive = false;
    this.statusTimer = null;
    this.onStartGuided = null;
    this.onExitSimulation = null;
    this.onShowToast = () => {};
    this._boundGlobalListeners = false;
    this._placedNodes = []; // [{ node, marker }] for clean drawer restore
  }

  init({ onStartGuided, onExitSimulation, showToast } = {}) {
    if (onStartGuided) this.onStartGuided = onStartGuided;
    if (onExitSimulation) this.onExitSimulation = onExitSimulation;
    if (showToast) this.onShowToast = showToast;
    if (detectMobileDevice()) this._ensureDrawerDom();
    if (!this._boundGlobalListeners) {
      this._boundGlobalListeners = true;
      document.addEventListener("visibilitychange", () => this._handleVisibilityChange());
      document.addEventListener("fullscreenchange", () => this._handleFullscreenChange());
      window.addEventListener("resize", () => this._updateOrientationHint());
    }
  }

  registerConfig(expId, config) {
    if (expId && config) this.configs.set(expId, config);
  }

  registerLifecycle(expId, hooks = {}) {
    if (!expId) return;
    const prev = this.lifecycles.get(expId) || {};
    this.lifecycles.set(expId, { ...prev, ...hooks });
  }

  _ensureDrawerDom() {
    if (this.drawerEl && document.body.contains(this.drawerEl)) return;
    const drawer = document.createElement("aside");
    drawer.id = "physix-advanced-drawer";
    drawer.className = "sm-adv-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "false");
    drawer.setAttribute("aria-label", "Advanced Controls Panel");
    drawer.innerHTML = `
      <div class="sm-adv-header">
        <div>
          <h3 id="sm-adv-title">Advanced Controls</h3>
          <p id="sm-adv-subtitle">Precision parameters, calibration, and instrument configuration</p>
        </div>
        <div class="sm-adv-header-actions">
          <button type="button" id="sm-adv-reset-btn" class="sm-btn">Reset Defaults</button>
          <button type="button" id="sm-adv-close-btn" class="sm-btn sm-btn-primary" aria-label="Close Advanced Controls">Close</button>
        </div>
      </div>
      <div id="sm-adv-body" class="sm-adv-body"></div>
    `;
    document.body.appendChild(drawer);
    this.drawerEl = drawer;
    this.drawerBodyEl = drawer.querySelector("#sm-adv-body");
    this.drawerTitleEl = drawer.querySelector("#sm-adv-title");
    this.drawerSubEl = drawer.querySelector("#sm-adv-subtitle");

    drawer.querySelector("#sm-adv-close-btn")?.addEventListener("click", () => this.closeAdvancedDrawer());
    drawer.querySelector("#sm-adv-reset-btn")?.addEventListener("click", () => {
      const cfg = this.configs.get(this.activeExpId);
      if (cfg?.resetSelector) {
        const resetBtn = document.querySelector(cfg.resetSelector);
        if (resetBtn) {
          resetBtn.click();
          this.onShowToast("Experiment settings restored to defaults.");
          return;
        }
      }
      if (typeof cfg?.onReset === "function") {
        cfg.onReset();
        this.onShowToast("Experiment settings restored to defaults.");
      }
    });
  }

  _restoreDrawerNodes() {
    while (this._placedNodes.length > 0) {
      const { node, marker } = this._placedNodes.pop();
      if (marker && marker.parentNode) {
        marker.parentNode.insertBefore(node, marker);
        marker.remove();
      }
    }
  }

  activateExperiment(expId, sectionEl) {
    this.init();
    if (!sectionEl) return;

    // Pause previous experiment animation loop cleanly
    if (this.activeExpId && this.activeExpId !== expId) {
      const prevHook = this.lifecycles.get(this.activeExpId);
      try { prevHook?.pause?.(); } catch {}
    }

    // Close advanced drawer cleanly and restore moved nodes if switching experiments
    if (this.activeExpId !== expId) {
      this.closeAdvancedDrawer();
      this._restoreDrawerNodes();
    }

    this.activeExpId = expId;
    this.activeSection = sectionEl;

    // Resume newly active experiment animation if paused (runs on BOTH desktop and mobile)
    const nextHook = this.lifecycles.get(expId);
    try { nextHook?.resume?.(); } catch {}

    // ARCHITECTURE RULE: Desktop/Laptop keeps the normal simulator UI with ALL controls visible.
    // Never mount Simulation Mode header, Basic Controls panel, or Advanced Controls drawer on desktop!
    if (!detectMobileDevice()) {
      this.teardownMobileShellOnDesktop(expId, sectionEl);
      return;
    }

    const cfg = this.configs.get(expId);
    if (!cfg) return;

    let shell = this.mountedShells.get(expId);
    if (!shell || !sectionEl.contains(shell.headerEl)) {
      shell = this._buildExperimentShell(expId, sectionEl, cfg);
      this.mountedShells.set(expId, shell);
    }

    // Populate summary values & status immediately and keep lightweight interval synced
    this.refreshHeaderAndSummary();
    if (this.statusTimer) clearInterval(this.statusTimer);
    this.statusTimer = setInterval(() => {
      if (this.activeExpId === expId && !document.hidden) {
        this.refreshHeaderAndSummary();
      }
    }, 350);
  }

  teardownMobileShellOnDesktop(expId, sectionEl) {
    document.body.classList.remove("sim-mode-active", "sm-needs-landscape");
    if (this.statusTimer) {
      clearInterval(this.statusTimer);
      this.statusTimer = null;
    }
    this.closeAdvancedDrawer();
    sectionEl?.querySelectorAll(":scope > .sm-header-bar, :scope > .sm-rotate-hint").forEach((el) => el.remove());
    // Restore original controls panel visibility if previously stripped on mobile
    const orig = sectionEl?.querySelector('[data-sm-original-controls="true"]');
    if (orig) {
      orig.classList.remove("hidden");
      orig.removeAttribute("data-sm-original-controls");
    }
    const basicPanel = sectionEl?.querySelector(`#sm-basic-panel-${expId}`);
    if (basicPanel) basicPanel.remove();
  }

  _moveWithPlaceholder(el, targetContainer, recordInDrawer = false) {
    if (!el || !targetContainer || el.parentElement === targetContainer) return;
    if (recordInDrawer) {
      const marker = document.createComment("sm-node-marker");
      el.parentNode?.insertBefore(marker, el);
      this._placedNodes.push({ node: el, marker });
    }
    targetContainer.appendChild(el);
  }

  _buildExperimentShell(expId, sectionEl, cfg) {
    // Remove any stale shell header first
    sectionEl.querySelectorAll(":scope > .sm-header-bar, :scope > .sm-rotate-hint").forEach((el) => el.remove());

    const hint = document.createElement("div");
    hint.className = "sm-rotate-hint";
    hint.innerHTML = `
      <span>For the widest bench view on phones, rotate your device to landscape or use Fullscreen.</span>
      <button type="button" class="sm-btn" data-sm-dismiss-hint>Dismiss</button>
    `;
    hint.querySelector("[data-sm-dismiss-hint]")?.addEventListener("click", () => {
      document.body.classList.remove("sm-needs-landscape");
    });

    const header = document.createElement("div");
    header.className = "sm-header-bar";
    header.id = `sm-header-${expId}`;
    header.innerHTML = `
      <div class="sm-header-left">
        <span class="sm-code-badge">${cfg.code}</span>
        <h2 class="sm-title">${cfg.title}</h2>
        <span class="sm-status-pill" id="sm-status-${expId}">
          <span class="sm-status-dot"></span>
          <span class="sm-status-text">Ready</span>
        </span>
      </div>
      <div class="sm-header-actions">
        <button type="button" class="sm-btn" id="sm-btn-guided-${expId}" data-sm-action="guided">Guided Experiment</button>
        <button type="button" class="sm-btn sm-btn-advanced" id="sm-btn-adv-${expId}" data-sm-action="advanced" aria-expanded="false">Advanced Controls</button>
        <button type="button" class="sm-btn" id="sm-btn-fs-${expId}" data-sm-action="fullscreen">Fullscreen</button>
        <button type="button" class="sm-btn sm-btn-exit-sim" id="sm-btn-exit-${expId}" data-sm-action="exit-sim">Exit Simulation</button>
      </div>
    `;

    sectionEl.prepend(header);
    sectionEl.prepend(hint);

    header.querySelector(`[data-sm-action="guided"]`)?.addEventListener("click", () => {
      this.closeAdvancedDrawer();
      this.onStartGuided?.(expId);
    });
    header.querySelector(`[data-sm-action="advanced"]`)?.addEventListener("click", () => {
      this.toggleAdvancedDrawer();
    });
    header.querySelector(`[data-sm-action="fullscreen"]`)?.addEventListener("click", () => {
      this.toggleFullscreen(sectionEl);
    });
    header.querySelector(`[data-sm-action="exit-sim"]`)?.addEventListener("click", () => {
      this.exitSimulationMode();
    });

    // If experiment defines an explicit stage reorganization config, mount minimal Basic Panel cleanly
    if (cfg.stageRootSelector && cfg.leftCardSelector && cfg.rightCardSelector && !sectionEl.querySelector(`#sm-basic-panel-${expId}`)) {
      const stageRoot = sectionEl.querySelector(cfg.stageRootSelector);
      const leftEl = sectionEl.querySelector(cfg.leftCardSelector);
      const rightEl = sectionEl.querySelector(cfg.rightCardSelector);

      if (stageRoot && leftEl && rightEl && Array.isArray(cfg.basicControlSelectors) && cfg.basicControlSelectors.length > 0) {
        stageRoot.classList.add("sm-stage");
        leftEl.classList.add("sm-left-sim");

        // Build clean minimal right Basic Panel alongside existing full panel (moved to Advanced or preserved)
        const basicPanel = document.createElement("aside");
        basicPanel.className = "sm-basic-panel";
        basicPanel.id = `sm-basic-panel-${expId}`;
        basicPanel.innerHTML = `
          <div class="sm-basic-head">
            <h3>Basic Controls</h3>
            <span class="sm-basic-tag">Essential</span>
          </div>
          <div class="sm-basic-body" id="sm-basic-body-${expId}"></div>
          <div class="sm-basic-actions" id="sm-basic-actions-${expId}"></div>
          <div class="sm-basic-summary" id="sm-basic-summary-${expId}"></div>
          <div class="sm-basic-footer">
            <button type="button" class="sm-btn sm-open-adv-cta" data-sm-open-adv>Open Advanced Controls</button>
          </div>
        `;

        const basicBody = basicPanel.querySelector(`#sm-basic-body-${expId}`);
        const basicActions = basicPanel.querySelector(`#sm-basic-actions-${expId}`);

        // Resolve ALL selectors BEFORE moving any DOM nodes (preserves :nth-of-type accuracy)
        const basicNodes = (cfg.basicControlSelectors || [])
          .map((sel) => sectionEl.querySelector(sel))
          .filter(Boolean);
        const actionNodes = (cfg.basicActionSelectors || [])
          .map((sel) => sectionEl.querySelector(sel))
          .filter(Boolean);
        const advTagMap = [];
        (cfg.advancedCategories || []).forEach((cat, idx) => {
          const catId = cat.id || `cat-${idx}`;
          (cat.selectors || []).forEach((sel) => {
            const el = sectionEl.querySelector(sel);
            if (el) advTagMap.push({ el, catId });
          });
        });

        basicNodes.forEach((el) => basicBody.appendChild(el));
        actionNodes.forEach((el) => basicActions.appendChild(el));
        advTagMap.forEach(({ el, catId }) => el.setAttribute("data-sm-adv-cat", catId));

        basicPanel.querySelector("[data-sm-open-adv]")?.addEventListener("click", () => {
          this.openAdvancedDrawer();
        });

        // Hide the now-stripped redundant full controls card shell from clogging right column;
        // remaining controls inside it are rendered inside Advanced Controls when opened!
        rightEl.classList.add("hidden");
        rightEl.setAttribute("data-sm-original-controls", "true");
        rightEl.parentNode?.insertBefore(basicPanel, rightEl);
      }
    }

    return {
      headerEl: header,
      statusTextEl: header.querySelector(".sm-status-text"),
      statusPillEl: header.querySelector(".sm-status-pill"),
      advBtnEl: header.querySelector(`[data-sm-action="advanced"]`),
      fsBtnEl: header.querySelector(`[data-sm-action="fullscreen"]`),
      summaryEl: sectionEl.querySelector(`#sm-basic-summary-${expId}`)
    };
  }

  refreshHeaderAndSummary() {
    if (!this.activeExpId || !this.activeSection) return;
    const cfg = this.configs.get(this.activeExpId);
    const shell = this.mountedShells.get(this.activeExpId);
    if (!cfg || !shell) return;

    if (shell.statusTextEl && typeof cfg.getStatus === "function") {
      try {
        const st = cfg.getStatus(this.activeSection);
        if (st?.text) shell.statusTextEl.textContent = st.text;
        if (shell.statusPillEl) {
          shell.statusPillEl.style.background = st?.active === false ? "#fef2f2" : "var(--sm-success-soft)";
          shell.statusPillEl.style.color = st?.active === false ? "#b91c1c" : "var(--sm-success)";
          shell.statusPillEl.style.borderColor = st?.active === false ? "#fca5a5" : "#86efac";
        }
      } catch {}
    }

    if (shell.summaryEl && Array.isArray(cfg.summaryItems)) {
      shell.summaryEl.innerHTML = cfg.summaryItems
        .map((item) => {
          const val = document.querySelector(item.selector)?.textContent?.trim() || "--";
          return `<div class="sm-summary-chip"><span>${item.label}</span><strong>${val}</strong></div>`;
        })
        .join("");
    }
  }

  populateAdvancedDrawer() {
    if (!this.drawerBodyEl || !this.activeExpId || !this.activeSection) return;
    this._restoreDrawerNodes();
    this.drawerBodyEl.innerHTML = "";

    const cfg = this.configs.get(this.activeExpId);
    if (!cfg) return;

    this.drawerTitleEl.textContent = `${cfg.title} — Advanced Controls`;
    this.drawerSubEl.textContent = "Synchronized directly with live apparatus state and Basic Controls.";

    const categories = Array.isArray(cfg.advancedCategories) ? cfg.advancedCategories : [];
    let renderedCount = 0;

    categories.forEach((cat, idx) => {
      const catId = cat.id || `cat-${idx}`;
      const taggedNodes = Array.from(this.activeSection.querySelectorAll(`[data-sm-adv-cat="${catId}"]`));
      const fallbackNodes = taggedNodes.length > 0
        ? taggedNodes
        : (cat.selectors || []).map((sel) => this.activeSection.querySelector(sel)).filter(Boolean);
      const nodes = [...new Set(fallbackNodes)];
      if (nodes.length === 0) return;

      renderedCount += 1;
      const details = document.createElement("details");
      details.className = "sm-adv-group";
      details.setAttribute("data-adv-cat", cat.id || `cat-${idx}`);
      if (cat.defaultOpen || idx === 0) details.open = true;

      const summary = document.createElement("summary");
      summary.textContent = cat.title;
      details.appendChild(summary);

      const content = document.createElement("div");
      content.className = "sm-adv-group-content";
      if (cat.description) {
        const desc = document.createElement("p");
        desc.style.cssText = "margin:0;font-size:11.5px;color:#475569;";
        desc.textContent = cat.description;
        content.appendChild(desc);
      }

      nodes.forEach((n) => this._moveWithPlaceholder(n, content, true));
      details.appendChild(content);
      this.drawerBodyEl.appendChild(details);
    });

    // Fallback: if experiment doesn't split controls yet, expose its original right control card inside Advanced Drawer
    if (renderedCount === 0 && cfg.rightCardSelector) {
      const origRight = this.activeSection.querySelector(cfg.rightCardSelector);
      if (origRight) {
        const details = document.createElement("details");
        details.className = "sm-adv-group";
        details.open = true;
        const summary = document.createElement("summary");
        summary.textContent = "Apparatus & Experiment Parameters";
        details.appendChild(summary);
        const content = document.createElement("div");
        content.className = "sm-adv-group-content";
        origRight.classList.remove("hidden");
        this._moveWithPlaceholder(origRight, content, true);
        details.appendChild(content);
        this.drawerBodyEl.appendChild(details);
      }
    }
  }

  openAdvancedDrawer() {
    if (!detectMobileDevice()) return;
    this._ensureDrawerDom();
    this.populateAdvancedDrawer();
    this.isDrawerOpen = true;
    this.drawerEl.classList.add("is-open");
    const shell = this.mountedShells.get(this.activeExpId);
    if (shell?.advBtnEl) {
      shell.advBtnEl.classList.add("is-open");
      shell.advBtnEl.setAttribute("aria-expanded", "true");
    }
  }

  closeAdvancedDrawer() {
    this.isDrawerOpen = false;
    this.drawerEl?.classList.remove("is-open");
    // Ensure hidden state on any original right wrapper if temporarily shown inside drawer
    this._restoreDrawerNodes();
    if (this.activeSection) {
      const orig = this.activeSection.querySelector('[data-sm-original-controls="true"]');
      if (orig) orig.classList.add("hidden");
    }
    const shell = this.mountedShells.get(this.activeExpId);
    if (shell?.advBtnEl) {
      shell.advBtnEl.classList.remove("is-open");
      shell.advBtnEl.setAttribute("aria-expanded", "false");
    }
  }

  toggleAdvancedDrawer() {
    if (this.isDrawerOpen) this.closeAdvancedDrawer();
    else this.openAdvancedDrawer();
  }

  /**
   * Called by Guided Experiment Tour whenever a step targets a selector that might live inside
   * Advanced Controls or a collapsed <details> panel. Automatically opens & scrolls to target!
   */
  ensureControlVisible(targetEl) {
    if (!detectMobileDevice() || !targetEl || !this.activeSection) return false;
    const origControls = targetEl.closest('[data-sm-original-controls="true"]');
    const inAdv = origControls || this.drawerEl?.contains(targetEl);
    if (origControls || this.configs.get(this.activeExpId)?.advancedCategories?.some((c) => (c.selectors || []).some((s) => this.activeSection.querySelector(s)?.contains(targetEl) || this.activeSection.querySelector(s) === targetEl))) {
      if (!this.isDrawerOpen) this.openAdvancedDrawer();
      const parentDetails = targetEl.closest("details.sm-adv-group");
      if (parentDetails) parentDetails.open = true;
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      return true;
    }
    if (inAdv && !this.isDrawerOpen) {
      this.openAdvancedDrawer();
    }
    return false;
  }

  async enterSimulationMode(expId, { fromUserGesture = false } = {}) {
    if (!detectMobileDevice()) {
      this.isSimModeActive = false;
      document.body.classList.remove("sim-mode-active", "sm-needs-landscape");
      return;
    }
    this.isSimModeActive = true;
    document.body.classList.add("sim-mode-active");

    if (fromUserGesture) {
      const targetEl = this.activeSection || document.documentElement;
      try {
        if (targetEl?.requestFullscreen && !document.fullscreenElement) {
          await targetEl.requestFullscreen();
        }
      } catch {}
      try {
        if (screen?.orientation?.lock) {
          await screen.orientation.lock("landscape");
        }
      } catch {}
    }
    this._updateOrientationHint();
    const shell = this.mountedShells.get(expId || this.activeExpId);
    if (shell?.fsBtnEl) {
      shell.fsBtnEl.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
    }
  }

  async exitSimulationMode({ returnToDetails = true } = {}) {
    const prevExp = this.activeExpId;
    const wasSimActive = this.isSimModeActive;
    this.isSimModeActive = false;
    document.body.classList.remove("sim-mode-active", "sm-needs-landscape");
    this.closeAdvancedDrawer();

    // Pause continuous animation safely without clearing settings/observations
    if (prevExp) {
      const hook = this.lifecycles.get(prevExp);
      try { hook?.pause?.(); } catch {}
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
    try {
      if (screen?.orientation?.lock) {
        await screen.orientation.lock("portrait").catch(() => {});
      }
      screen?.orientation?.unlock?.();
    } catch {}

    const shell = this.mountedShells.get(prevExp);
    if (shell?.fsBtnEl) shell.fsBtnEl.textContent = "Fullscreen";

    if (returnToDetails && wasSimActive && detectMobileDevice() && prevExp && typeof this.onExitSimulation === "function") {
      this.onExitSimulation(prevExp);
    }
  }

  async toggleFullscreen(sectionEl) {
    if (document.fullscreenElement) {
      await this.exitSimulationMode();
    } else {
      this.activeSection = sectionEl || this.activeSection;
      await this.enterSimulationMode(this.activeExpId, { fromUserGesture: true });
      try {
        const target = sectionEl || document.documentElement;
        if (target?.requestFullscreen && !document.fullscreenElement) {
          await target.requestFullscreen();
        }
      } catch {}
    }
  }

  _updateOrientationHint() {
    if (!this.isSimModeActive) {
      document.body.classList.remove("sm-needs-landscape");
      return;
    }
    const isNarrowPortrait = window.innerWidth <= 700 && window.innerHeight > window.innerWidth;
    document.body.classList.toggle("sm-needs-landscape", isNarrowPortrait);
  }

  _handleFullscreenChange() {
    const shell = this.mountedShells.get(this.activeExpId);
    if (shell?.fsBtnEl) {
      shell.fsBtnEl.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
    }
    if (!document.fullscreenElement && this.isSimModeActive && (window.innerWidth <= 960 || window.matchMedia?.("(pointer: coarse)")?.matches)) {
      this._updateOrientationHint();
    }
  }

  _handleVisibilityChange() {
    if (!this.activeExpId) return;
    const hook = this.lifecycles.get(this.activeExpId);
    if (!hook) return;
    try {
      if (document.hidden) hook.pause?.();
      else hook.resume?.();
    } catch {}
  }
}

export const simulationModeManager = new SimulationModeManager();
