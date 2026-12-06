/**
 * PhysiX — Mobile-Only Simulation Mode & Global Lifecycle Coordinator
 * ARCHITECTURE GUARANTEE:
 * - Desktop / Laptop (!detectMobileDevice): Normal PhysiX simulator UI with ALL controls visible.
 *   Never mounts Simulation Mode UI, split-screen overrides, Basic Controls, or Advanced Controls.
 * - Mobile Devices (detectMobileDevice): Compact full-viewport Simulation Mode with:
 *   Left (65-70%) Simulation Visualization + Right (30-35%) Independently Scrollable Controls Column
 *   containing slim Basic | Advanced | Guide | Fullscreen | Exit header bar inside the right column.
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
 * Device capability detection:
 * Evaluates pointer precision, hover capability, touch points, and mobile UA rather than width alone,
 * so narrow desktop windows NEVER receive Mobile Simulation Mode while mobile devices always do.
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
  const mobileUa =
    typeof navigator !== "undefined" &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "");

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
    this.isAdvancedOpen = false;
    this.isSimModeActive = false;
    this.statusTimer = null;
    this.onStartGuided = null;
    this.onExitSimulation = null;
    this.onShowToast = () => {};
    this._boundGlobalListeners = false;
    this.landscapeLockRequest = null;
  }

  init({ onStartGuided, onExitSimulation, showToast } = {}) {
    if (onStartGuided) this.onStartGuided = onStartGuided;
    if (onExitSimulation) this.onExitSimulation = onExitSimulation;
    if (showToast) this.onShowToast = showToast;
    if (detectMobileDevice()) this._ensureLandscapeRestrictionScreen();
    if (!this._boundGlobalListeners) {
      this._boundGlobalListeners = true;
      document.addEventListener("visibilitychange", () => this._handleVisibilityChange());
      document.addEventListener("fullscreenchange", () => this._handleFullscreenChange());
      window.addEventListener("resize", () => this._handleViewportResize());
      window.addEventListener("orientationchange", () => this._handleOrientationChange());
      window.screen?.orientation?.addEventListener?.("change", () => this._handleOrientationChange());
    }
  }

  _ensureLandscapeRestrictionScreen() {
    if (document.getElementById("sm-landscape-restriction")) return;
    const restriction = document.createElement("div");
    restriction.id = "sm-landscape-restriction";
    restriction.className = "sm-landscape-restriction";
    restriction.setAttribute("role", "alert");
    restriction.setAttribute("aria-live", "assertive");
    restriction.innerHTML = "<p>Simulation Mode requires landscape orientation. Rotate your device to continue.</p>";
    document.body.appendChild(restriction);
  }

  registerConfig(expId, config) {
    if (expId && config) this.configs.set(expId, config);
  }

  registerLifecycle(expId, hooks = {}) {
    if (!expId) return;
    const prev = this.lifecycles.get(expId) || {};
    this.lifecycles.set(expId, { ...prev, ...hooks });
  }

  pauseActiveExperiment() {
    if (!this.activeExpId) return;
    try {
      this.lifecycles.get(this.activeExpId)?.pause?.();
    } catch (error) {
      console.error(`Failed to pause active experiment "${this.activeExpId}".`, error);
    }
  }

  activateExperiment(expId, sectionEl) {
    this.init();
    if (!sectionEl) return;

    if (this.activeExpId && this.activeExpId !== expId) {
      const prevHook = this.lifecycles.get(this.activeExpId);
      try {
        prevHook?.pause?.();
      } catch {}
    }

    this.activeExpId = expId;
    this.activeSection = sectionEl;
    this.isAdvancedOpen = false;

    const nextHook = this.lifecycles.get(expId);
    try {
      nextHook?.resume?.();
    } catch {}

    // Desktop Protection: never mount mobile Simulation Mode UI on desktop/laptop
    if (!detectMobileDevice()) {
      this.teardownMobileShellOnDesktop(expId, sectionEl);
      return;
    }

    const cfg = this.configs.get(expId);
    if (!cfg) return;

    let shell = this.mountedShells.get(expId);
    if (!shell || !sectionEl.contains(shell.rootEl)) {
      shell = this._buildMobileExperimentShell(expId, sectionEl, cfg);
      this.mountedShells.set(expId, shell);
    }

    // Default to Basic view cleanly whenever entering experiment
    this.showBasicView(expId);

    this.refreshSummary();
    if (this.statusTimer) clearInterval(this.statusTimer);
    this.statusTimer = setInterval(() => {
      if (this.activeExpId === expId && !document.hidden) {
        this.refreshSummary();
      }
    }, 350);
  }

  teardownMobileShellOnDesktop(expId, sectionEl) {
    this.isSimModeActive = false;
    this.isAdvancedOpen = false;
    document.body.classList.remove("sim-mode-active", "sm-needs-landscape", "sm-portrait-fallback", "sm-portrait-blocked");
    if (this.statusTimer) {
      clearInterval(this.statusTimer);
      this.statusTimer = null;
    }
    sectionEl?.querySelectorAll(":scope > .sm-rotate-hint, .sm-floating-corner").forEach((el) => el.remove());
    const orig = sectionEl?.querySelector('[data-sm-original-controls="true"]');
    this.mountedShells.get(expId)?.restoreMovedNodes?.();
    if (orig) {
      orig.classList.remove("hidden");
      orig.removeAttribute("data-sm-original-controls");
    }
    document.getElementById(`sm-right-panel-${expId}`)?.remove();
    document.getElementById("physix-advanced-drawer")?.remove();
    const cfg = this.configs.get(expId);
    if (cfg?.stageRootSelector) sectionEl?.querySelector(cfg.stageRootSelector)?.classList.remove("sm-stage");
    if (cfg?.leftCardSelector) sectionEl?.querySelector(cfg.leftCardSelector)?.classList.remove("sm-left-sim");
    this.mountedShells.get(expId)?.supportEl?.remove();
    this.mountedShells.delete(expId);
  }

  _buildMobileExperimentShell(expId, sectionEl, cfg) {
    // Clean any legacy oversized header/drawer artifacts
    sectionEl.querySelectorAll(":scope > .sm-header-bar, :scope > .sm-rotate-hint, .sm-floating-corner").forEach((el) => el.remove());
    document.getElementById("physix-advanced-drawer")?.remove();

    const hasSplitConfig =
      Boolean(cfg.stageRootSelector && cfg.leftCardSelector && cfg.rightCardSelector) &&
      Boolean(sectionEl.querySelector(cfg.stageRootSelector)) &&
      Boolean(sectionEl.querySelector(cfg.leftCardSelector)) &&
      Boolean(sectionEl.querySelector(cfg.rightCardSelector));

    if (hasSplitConfig) {
      const stageRoot = sectionEl.querySelector(cfg.stageRootSelector);
      const leftEl = sectionEl.querySelector(cfg.leftCardSelector);
      const rightEl = sectionEl.querySelector(cfg.rightCardSelector);

      stageRoot.classList.add("sm-stage");
      leftEl.classList.add("sm-left-sim");

      // Single compact Right-Hand Panel hosting slim action bar + independently scrollable Basic & Advanced views
      const rightPanel = document.createElement("aside");
      rightPanel.className = "sm-right-panel";
      rightPanel.id = `sm-right-panel-${expId}`;
      rightPanel.innerHTML = `
        <div class="sm-panel-topbar">
          <div class="sm-mode-tabs" role="tablist" aria-label="Controls Mode">
            <button type="button" role="tab" aria-selected="true" class="sm-tab-btn is-active" id="sm-tab-basic-${expId}" data-sm-tab="basic">Basic</button>
            <button type="button" role="tab" aria-selected="false" class="sm-tab-btn" id="sm-tab-adv-${expId}" data-sm-tab="adv">Advanced</button>
          </div>
          <div class="sm-panel-icon-actions">
            <button type="button" class="sm-mini-btn sm-mini-guide" id="sm-btn-guided-${expId}" data-sm-action="guided" title="Start Guided Experiment">Guide</button>
            <button type="button" class="sm-mini-btn sm-mini-quiz" id="sm-btn-quiz-${expId}" data-sm-action="quiz" aria-label="Open experiment quiz" title="Open experiment quiz">?</button>
            <button type="button" class="sm-mini-btn" id="sm-btn-fs-${expId}" data-sm-action="fullscreen" aria-label="Toggle Fullscreen" title="Fullscreen">&#x26F6;</button>
            <button type="button" class="sm-mini-btn sm-mini-exit" id="sm-btn-exit-${expId}" data-sm-action="exit-sim" aria-label="Exit Simulation" title="Exit Simulation">&#10005;</button>
          </div>
        </div>
        <div class="sm-right-scroll" id="sm-right-scroll-${expId}">
          <div class="sm-basic-view" id="sm-basic-view-${expId}">
            <div class="sm-basic-body" id="sm-basic-body-${expId}"></div>
            <div class="sm-basic-actions" id="sm-basic-actions-${expId}"></div>
            <div class="sm-basic-summary" id="sm-basic-summary-${expId}"></div>
            <div class="sm-view-switch-row">
              <button type="button" class="sm-btn sm-open-adv-cta" id="sm-btn-open-adv-${expId}" data-sm-action="open-adv">Advanced Controls</button>
            </div>
          </div>
          <div class="sm-adv-view hidden" id="sm-adv-view-${expId}">
            <div class="sm-adv-subbar">
              <button type="button" class="sm-btn sm-back-basic-btn" id="sm-btn-back-basic-${expId}" data-sm-action="back-basic">&larr; Basic Controls</button>
              <button type="button" class="sm-mini-btn" id="sm-adv-reset-${expId}" data-sm-action="reset-adv">Reset</button>
            </div>
            <div class="sm-adv-body" id="sm-adv-body-${expId}"></div>
          </div>
        </div>
      `;

      const basicBody = rightPanel.querySelector(`#sm-basic-body-${expId}`);
      const basicActions = rightPanel.querySelector(`#sm-basic-actions-${expId}`);
      const advBody = rightPanel.querySelector(`#sm-adv-body-${expId}`);
      if (cfg.basicControlLayout === "two-column") {
        basicBody?.classList.add("sm-basic-columns");
      }

      // Resolve ALL Basic + Advanced selectors upfront BEFORE moving any node (:nth-of-type accuracy!)
      const basicNodes = (cfg.basicControlSelectors || [])
        .map((sel) => sectionEl.querySelector(sel))
        .filter(Boolean);
      const basicGroups = (cfg.basicSections || [])
        .map((group) => ({
          ...group,
          nodes: (group.selectors || [])
            .map((sel) => sectionEl.querySelector(sel))
            .filter(Boolean)
        }))
        .filter((group) => group.nodes.length > 0);
      const actionNodes = (cfg.basicActionSelectors || [])
        .map((sel) => sectionEl.querySelector(sel))
        .filter(Boolean);

      const resolvedAdvGroups = (cfg.advancedCategories || [])
        .map((cat, idx) => {
          const nodes = (cat.selectors || [])
            .map((sel) => sectionEl.querySelector(sel))
            .filter(Boolean);
          return { ...cat, id: cat.id || `cat-${idx}`, nodes };
        })
        .filter((g) => g.nodes.length > 0);

      const originalPositions = new Map();
      const moveIntoMobileShell = (node, target) => {
        if (!originalPositions.has(node) && node.parentNode) {
          const placeholder = document.createComment("mobile simulation position");
          node.parentNode?.insertBefore(placeholder, node);
          originalPositions.set(node, placeholder);
        }
        target.appendChild(node);
      };

      // Move Basic controls & actions into Basic View
      const movedSet = new Set();
      basicNodes.forEach((el) => {
        movedSet.add(el);
        moveIntoMobileShell(el, basicBody);
      });
      basicGroups.forEach((group) => {
        const section = document.createElement("section");
        section.className = "sm-basic-section";
        const heading = document.createElement("h3");
        heading.className = "sm-basic-section-title";
        heading.textContent = group.title;
        section.appendChild(heading);
        group.nodes.forEach((el) => {
          if (!movedSet.has(el)) {
            movedSet.add(el);
            moveIntoMobileShell(el, section);
          }
        });
        if (section.children.length > 1) basicBody.appendChild(section);
      });
      if (cfg.basicActionTitle && actionNodes.length > 0) {
        const heading = document.createElement("h3");
        heading.className = "sm-basic-section-title";
        heading.textContent = cfg.basicActionTitle;
        basicActions.appendChild(heading);
      }
      actionNodes.forEach((el) => {
        movedSet.add(el);
        moveIntoMobileShell(el, basicActions);
      });

      // Move Categorized Advanced controls directly into Advanced View (<details> inside right panel!)
      resolvedAdvGroups.forEach((grp, idx) => {
        const details = document.createElement("details");
        details.className = "sm-adv-group";
        details.setAttribute("data-adv-cat", grp.id);
        details.open = Boolean(grp.defaultOpen || idx === 0);

        const summary = document.createElement("summary");
        summary.textContent = grp.title;
        details.appendChild(summary);

        const content = document.createElement("div");
        content.className = "sm-adv-group-content";
        if (grp.description) {
          const desc = document.createElement("p");
          desc.className = "sm-adv-desc";
          desc.textContent = grp.description;
          content.appendChild(desc);
        }

        grp.nodes.forEach((n) => {
          if (!movedSet.has(n)) {
            movedSet.add(n);
            moveIntoMobileShell(n, content);
          }
        });

        if (content.children.length > (grp.description ? 1 : 0)) {
          details.appendChild(content);
          advBody.appendChild(details);
        }
      });

      // Also capture any extra non-heading interactive control block still in rightEl so ZERO controls are orphaned/hidden
      const remainingControls = cfg.skipRemainingControls ? [] : Array.from(rightEl.children).filter((child) => {
        if (movedSet.has(child)) return false;
        const tag = child.tagName?.toLowerCase();
        if (["h1", "h2", "h3", "header"].includes(tag)) return false;
        if (child.classList.contains("panel-heading") || child.classList.contains("controls-header")) return false;
        return Boolean(child.querySelector("input, select, button"));
      });

      if (remainingControls.length > 0) {
        const extraDetails = document.createElement("details");
        extraDetails.className = "sm-adv-group";
        extraDetails.setAttribute("data-adv-cat", "extra");
        extraDetails.open = advBody.children.length === 0;
        const summary = document.createElement("summary");
        summary.textContent = "Additional Parameters & Actions";
        extraDetails.appendChild(summary);
        const content = document.createElement("div");
        content.className = "sm-adv-group-content";
        remainingControls.forEach((el) => moveIntoMobileShell(el, content));
        extraDetails.appendChild(content);
        advBody.appendChild(extraDetails);
      }

      const leftContentNodes = (cfg.leftContentSelectors || [])
        .map((sel) => sectionEl.querySelector(sel))
        .filter(Boolean);
      leftContentNodes.forEach((el) => moveIntoMobileShell(el, leftEl));

      const supportingNodes = (cfg.supportingContentSelectors || [])
        .map((sel) => sectionEl.querySelector(sel))
        .filter(Boolean);
      let supportEl = null;
      if (supportingNodes.length > 0) {
        supportEl = document.createElement("div");
        supportEl.className = "sm-support-content";
        supportEl.id = `sm-support-content-${expId}`;
        stageRoot.parentNode?.insertBefore(supportEl, stageRoot.nextSibling);
        supportingNodes.forEach((el) => moveIntoMobileShell(el, supportEl));
      }

      rightEl.classList.add("hidden");
      rightEl.setAttribute("data-sm-original-controls", "true");
      if (leftEl.contains(rightEl)) {
        stageRoot.insertBefore(rightPanel, leftEl.nextSibling);
      } else {
        rightEl.parentNode?.insertBefore(rightPanel, rightEl);
      }

      // Bind panel events directly once
      rightPanel.querySelector(`[data-sm-tab="basic"]`)?.addEventListener("click", () => this.showBasicView(expId));
      rightPanel.querySelector(`[data-sm-tab="adv"]`)?.addEventListener("click", () => this.showAdvancedView(expId));
      rightPanel.querySelector(`[data-sm-action="open-adv"]`)?.addEventListener("click", () => this.showAdvancedView(expId));
      rightPanel.querySelector(`[data-sm-action="back-basic"]`)?.addEventListener("click", () => this.showBasicView(expId));
      rightPanel.querySelector(`[data-sm-action="guided"]`)?.addEventListener("click", () => {
        this.onStartGuided?.(expId);
      });
      rightPanel.querySelector(`[data-sm-action="quiz"]`)?.addEventListener("click", () => {
        window.openQuizForExperiment?.(expId);
      });
      rightPanel.querySelector(`[data-sm-action="fullscreen"]`)?.addEventListener("click", () => {
        this.toggleFullscreen();
      });
      rightPanel.querySelector(`[data-sm-action="exit-sim"]`)?.addEventListener("click", () => {
        this.exitSimulationMode();
      });
      rightPanel.querySelector(`[data-sm-action="reset-adv"]`)?.addEventListener("click", () => {
        if (cfg.resetSelector) {
          document.querySelector(cfg.resetSelector)?.click();
          this.onShowToast("Experiment settings restored to defaults.");
        }
      });

      return {
        rootEl: rightPanel,
        scrollEl: rightPanel.querySelector(`#sm-right-scroll-${expId}`),
        basicViewEl: rightPanel.querySelector(`#sm-basic-view-${expId}`),
        advViewEl: rightPanel.querySelector(`#sm-adv-view-${expId}`),
        tabBasicEl: rightPanel.querySelector(`#sm-tab-basic-${expId}`),
        tabAdvEl: rightPanel.querySelector(`#sm-tab-adv-${expId}`),
        summaryEl: rightPanel.querySelector(`#sm-basic-summary-${expId}`),
        fsBtnEl: rightPanel.querySelector(`[data-sm-action="fullscreen"]`),
        leftEl,
        supportEl,
        restoreMovedNodes: () => {
          let pending = Array.from(originalPositions.entries());
          while (pending.length > 0) {
            let restoredAny = false;
            pending = pending.filter(([node, placeholder]) => {
              if (!placeholder.parentNode) return true;
              placeholder.parentNode.insertBefore(node, placeholder);
              placeholder.remove();
              restoredAny = true;
              return false;
            });
            if (!restoredAny) break;
          }
        }
      };
    }

    // Fallback compact floating mini-pill for non-split hardware layout (e.g. Diode hardware deck)
    const miniCorner = document.createElement("div");
    miniCorner.className = "sm-floating-corner";
    miniCorner.id = `sm-right-panel-${expId}`;
    miniCorner.innerHTML = `
      <button type="button" class="sm-mini-btn sm-mini-guide" data-sm-action="guided">Guide</button>
      <button type="button" class="sm-mini-btn" data-sm-action="fullscreen" aria-label="Fullscreen">&#x26F6;</button>
      <button type="button" class="sm-mini-btn sm-mini-exit" data-sm-action="exit-sim" aria-label="Exit Simulation">&#10005;</button>
    `;
    sectionEl.prepend(miniCorner);
    miniCorner.querySelector(`[data-sm-action="guided"]`)?.addEventListener("click", () => this.onStartGuided?.(expId));
    miniCorner.querySelector(`[data-sm-action="fullscreen"]`)?.addEventListener("click", () => this.toggleFullscreen());
    miniCorner.querySelector(`[data-sm-action="exit-sim"]`)?.addEventListener("click", () => this.exitSimulationMode());

    return {
      rootEl: miniCorner,
      fsBtnEl: miniCorner.querySelector(`[data-sm-action="fullscreen"]`)
    };
  }

  showBasicView(expId = this.activeExpId) {
    const shell = this.mountedShells.get(expId);
    if (!shell || !shell.basicViewEl || !shell.advViewEl) return;
    this.isAdvancedOpen = false;
    shell.basicViewEl.classList.remove("hidden");
    shell.advViewEl.classList.add("hidden");
    shell.tabBasicEl?.classList.add("is-active");
    shell.tabBasicEl?.setAttribute("aria-selected", "true");
    shell.tabAdvEl?.classList.remove("is-active");
    shell.tabAdvEl?.setAttribute("aria-selected", "false");
    if (shell.scrollEl) shell.scrollEl.scrollTop = 0;
  }

  showAdvancedView(expId = this.activeExpId) {
    if (!detectMobileDevice()) return;
    const shell = this.mountedShells.get(expId);
    if (!shell || !shell.basicViewEl || !shell.advViewEl) return;
    this.isAdvancedOpen = true;
    shell.basicViewEl.classList.add("hidden");
    shell.advViewEl.classList.remove("hidden");
    shell.tabBasicEl?.classList.remove("is-active");
    shell.tabBasicEl?.setAttribute("aria-selected", "false");
    shell.tabAdvEl?.classList.add("is-active");
    shell.tabAdvEl?.setAttribute("aria-selected", "true");
    if (shell.scrollEl) shell.scrollEl.scrollTop = 0;
  }

  // Backward-compatible method aliases
  openAdvancedDrawer() {
    this.showAdvancedView();
  }
  closeAdvancedDrawer() {
    this.showBasicView();
  }
  toggleAdvancedDrawer() {
    if (this.isAdvancedOpen) this.showBasicView();
    else this.showAdvancedView();
  }

  refreshSummary() {
    if (!this.activeExpId || !this.activeSection) return;
    const cfg = this.configs.get(this.activeExpId);
    const shell = this.mountedShells.get(this.activeExpId);
    if (!cfg || !shell?.summaryEl || !Array.isArray(cfg.summaryItems)) return;

    shell.summaryEl.innerHTML = cfg.summaryItems
      .map((item) => {
        const val = document.querySelector(item.selector)?.textContent?.trim() || "--";
        return `<div class="sm-summary-chip"><span>${item.label}</span><strong>${val}</strong></div>`;
      })
      .join("");
  }

  /**
   * Automatically switches to Basic or Advanced tab inside the right controls panel,
   * expands any parent <details.sm-adv-group>, and scrolls target control into view cleanly!
   */
  ensureControlVisible(targetEl) {
    if (!detectMobileDevice() || !targetEl || !this.activeSection) return false;
    const shell = this.mountedShells.get(this.activeExpId);
    if (!shell) return false;

    if (shell.advViewEl?.contains(targetEl)) {
      this.showAdvancedView(this.activeExpId);
      const group = targetEl.closest("details.sm-adv-group");
      if (group) group.open = true;
      try {
        targetEl.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
      } catch {
        targetEl.scrollIntoView();
      }
      return true;
    }

    if (shell.basicViewEl?.contains(targetEl)) {
      this.showBasicView(this.activeExpId);
      try {
        targetEl.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
      } catch {
        targetEl.scrollIntoView();
      }
      return true;
    }

    return false;
  }

  async enterSimulationMode(expId, { fromUserGesture = false } = {}) {
    if (!detectMobileDevice()) {
      this.isSimModeActive = false;
      document.body.classList.remove("sim-mode-active", "sm-needs-landscape", "sm-portrait-fallback", "sm-portrait-blocked");
      return;
    }

    this.isSimModeActive = true;
    document.body.classList.add("sim-mode-active");
    this._handleViewportResize();

    if (fromUserGesture) {
      // Request fullscreen on documentElement so overlay elements (Guided Tour, toasts) stay in Top Layer!
      try {
        if (document.documentElement?.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch (error) {
        console.info("Simulation Mode could not enter fullscreen; the landscape restriction remains active.", error);
      }
    }

    await this._requestLandscapeOrientation();
    this._handleViewportResize();
  }

  async exitSimulationMode({ returnToDetails = true } = {}) {
    const prevExp = this.activeExpId;
    const wasSimActive = this.isSimModeActive;
    this.isSimModeActive = false;
    this.isAdvancedOpen = false;
    document.body.classList.remove("sim-mode-active", "sm-needs-landscape", "sm-portrait-fallback", "sm-portrait-blocked");

    if (prevExp) {
      const hook = this.lifecycles.get(prevExp);
      try {
        hook?.pause?.();
      } catch {}
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn("Simulation Mode could not exit fullscreen cleanly.", error);
    }
    try {
      window.screen?.orientation?.unlock?.();
    } catch (error) {
      console.warn("Simulation Mode could not release the orientation lock.", error);
    }

    if (!returnToDetails && prevExp) {
      try {
        this.lifecycles.get(prevExp)?.resume?.();
      } catch {}
    }

    if (returnToDetails && wasSimActive && detectMobileDevice() && prevExp && typeof this.onExitSimulation === "function") {
      this.onExitSimulation(prevExp);
    }
  }

  async toggleFullscreen() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        console.warn("Could not exit fullscreen.", error);
      }
    } else {
      try {
        await document.documentElement?.requestFullscreen?.();
        if (this.isSimModeActive) await this._requestLandscapeOrientation();
      } catch (error) {
        console.warn("Could not enter fullscreen.", error);
      }
    }
  }

  _isPortraitViewport() {
    const portraitQuery = window.matchMedia?.("(orientation: portrait)");
    return portraitQuery ? portraitQuery.matches : window.innerHeight > window.innerWidth;
  }

  _requestLandscapeOrientation() {
    if (!this.isSimModeActive || !detectMobileDevice()) return Promise.resolve(false);
    if (this.landscapeLockRequest) return this.landscapeLockRequest;

    const orientation = window.screen?.orientation;
    if (typeof orientation?.lock !== "function") return Promise.resolve(false);

    let request;
    try {
      request = orientation.lock("landscape");
    } catch (error) {
      console.info("Landscape orientation lock is unavailable; the portrait restriction screen will remain active.", error);
      return Promise.resolve(false);
    }

    this.landscapeLockRequest = Promise.resolve(request)
      .then(() => true)
      .catch((error) => {
        console.info("Landscape orientation lock was denied; the portrait restriction screen will remain active.", error);
        return false;
      })
      .finally(() => {
        this.landscapeLockRequest = null;
      });
    return this.landscapeLockRequest;
  }

  _handleOrientationChange() {
    this._handleViewportResize();
    if (this.isSimModeActive && this._isPortraitViewport()) {
      this._requestLandscapeOrientation();
    }
  }

  _handleViewportResize() {
    if (!this.isSimModeActive || !detectMobileDevice()) {
      document.body.classList.remove("sm-needs-landscape", "sm-portrait-fallback", "sm-portrait-blocked");
      return;
    }
    document.body.classList.toggle("sm-portrait-blocked", this._isPortraitViewport());
  }

  _handleFullscreenChange() {
    const shell = this.mountedShells.get(this.activeExpId);
    if (shell?.fsBtnEl) {
      shell.fsBtnEl.title = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
    }
    this._handleViewportResize();
  }

  _handleVisibilityChange() {
    if (!this.activeExpId) return;
    const hook = this.lifecycles.get(this.activeExpId);
    if (!hook) return;
    try {
      if (document.hidden) hook.pause?.();
      else if (this.activeSection && !this.activeSection.classList.contains("hidden") && !this.activeSection.hasAttribute("hidden")) {
        hook.resume?.();
      } else {
        hook.pause?.();
      }
    } catch {}
  }
}

export const simulationModeManager = new SimulationModeManager();
