/**
 * PhysiX — Wedge-Shaped Film Interference Virtual Laboratory Controller
 *
 * Modular interactive controller driving:
 *  - Pure SI physics engine (src/wedge-film-physics.js)
 *  - Pixel-accurate straight parallel equal-thickness fringes I(x)
 *  - Side-view optical bench apparatus with exaggerated-angle annotation
 *  - Intensity vs Position & Position vs Fringe Order graphs
 *  - Travelling microscope carriage, Method A (consecutive) & Method B (N-interval) metrology
 *  - Unknown spacer thickness calculator, observation logbook, CSV & PDF export
 */

import { generateLabReportPdf } from "./pdf-export.js";
import {
  WAVELENGTH_PRESETS,
  MEDIUM_PRESETS,
  LIMITS,
  wavelengthToHex,
  wavelengthToRgbTuple,
  computeWedgeAngleFromSpacer,
  computeSpacerThicknessFromAngle,
  computeFringePosition,
  computeRelativeIntensity,
  calculateFringeWidthFromPositions,
  calculateSpacerThicknessFromFringes,
  computeAllMetrics
} from "./wedge-film-physics.js";

export function createWedgeFilmExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    unlockBadge,
    onChallengeCompleted
  } = callbacks;

  const state = {
    simStatus: "running",
    lightOn: true,
    wavelengthNm: 589,
    plateLengthMm: 50,
    spacerThicknessMm: 0.05,
    wedgeAngleRad: 0.001,
    coupledDriver: "spacer", // "spacer" | "angle"
    mediumKey: "air",
    mediumIndex: 1.0,
    incidentAngleDeg: 0,
    fringeOrder: 1,
    fringeType: "dark",
    observationMode: "reflected",
    microscopePosMm: 0.2945,

    // Interference Viewer Controls
    baseFovSpanMm: 4.0,
    zoomLevel: 1.0,
    viewStartMm: 0,
    showScale: true,
    showCrosshair: true,
    highlightSelected: true,

    // Metrics & Data
    validationError: null,
    metrics: null,
    observations: [],
    challengesCompleted: new Set(),
    hasSwitchedWavelength: false
  };

  let reticleCanvas = null;
  let reticleCtx = null;
  let setupCanvas = null;
  let setupCtx = null;
  let intensityCanvas = null;
  let intensityCtx = null;
  let graphCanvas = null;
  let graphCtx = null;
  let graphResizeObserver = null;

  let isInitialized = false;
  let eventsBound = false;

  const RETICLE_W = 680;
  const RETICLE_H = 270;
  const SETUP_W = 760;
  const SETUP_H = 260;
  const PLOT_W = 560;
  const PLOT_H = 260;

  function getPlotSize(canvas) {
    if (document.body.classList.contains("sim-mode-active")) {
      const availableWidth = Math.round(canvas.getBoundingClientRect().width);
      if (availableWidth > 0) {
        return { width: availableWidth, height: Math.round(availableWidth * PLOT_H / PLOT_W) };
      }
    }
    return { width: PLOT_W, height: PLOT_H };
  }

  function prepareDpi(canvas, ctx, w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getViewerWindow() {
    const viewSpanMm = state.baseFovSpanMm / state.zoomLevel;
    let startMm = 0;
    if (state.microscopePosMm > viewSpanMm * 0.85) {
      startMm = Math.max(0, Math.min(Math.max(0, state.plateLengthMm - viewSpanMm), state.microscopePosMm - viewSpanMm * 0.5));
    }
    return { viewStartMm: startMm, viewSpanMm, viewEndMm: startMm + viewSpanMm };
  }

  function recomputePhysics() {
    const win = getViewerWindow();
    state.viewStartMm = win.viewStartMm;

    const res = computeAllMetrics({
      wavelengthNm: state.wavelengthNm,
      wedgeAngleRad: state.wedgeAngleRad,
      mediumIndex: state.mediumIndex,
      plateLengthMm: state.plateLengthMm,
      spacerThicknessMm: state.spacerThicknessMm,
      incidentAngleDeg: state.incidentAngleDeg,
      fringeOrder: state.fringeOrder,
      fringeType: state.fringeType,
      observationMode: state.observationMode,
      microscopePosMm: state.microscopePosMm,
      viewerSpanMm: win.viewSpanMm
    });

    if (!res.valid) {
      state.validationError = res.error;
      state.metrics = null;
    } else {
      state.validationError = null;
      state.metrics = res;
    }
  }

  // =========================================================
  // 1. LIVE STRAIGHT PARALLEL INTERFERENCE VIEWER
  // =========================================================
  function renderReticleCanvas() {
    if (!reticleCanvas || !reticleCtx) return;
    prepareDpi(reticleCanvas, reticleCtx, RETICLE_W, RETICLE_H);

    const ctx = reticleCtx;
    const w = RETICLE_W;
    const h = RETICLE_H;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    if (!state.lightOn || state.validationError || !state.metrics) {
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 13px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        state.validationError ? "INVALID PARAMETER INPUT" : "ILLUMINATION SOURCE OFF",
        w / 2,
        h / 2
      );
      return;
    }

    const { viewStartMm, viewSpanMm, viewEndMm } = getViewerWindow();
    const renderScale = Math.min(2, window.devicePixelRatio || 1);
    const bufW = Math.round(w * renderScale);
    const bufH = Math.round(h * renderScale);

    const rect = reticleCanvas.getBoundingClientRect?.();
    const cssW = rect && rect.width > 40 ? rect.width : w;
    const displayScale = Math.min(1, cssW / w);
    const pxPerMmCss = (w / viewSpanMm) * displayScale;
    const displayPxSizeM = (1 / pxPerMmCss) * 1e-3;

    const wlM = state.wavelengthNm * 1e-9;
    const mData = state.metrics;
    const [rgbR, rgbG, rgbB] = wavelengthToRgbTuple(state.wavelengthNm);

    // Spatial frequency in cycles per display pixel along horizontal x (constant across uniform wedge!)
    const cyclesPerDisplayPx = (2 * state.mediumIndex * state.wedgeAngleRad * mData.cosR * displayPxSizeM) / wlM;
    let mod = 1;
    if (cyclesPerDisplayPx > 0.24) {
      const u = Math.min(1, (cyclesPerDisplayPx - 0.24) / (0.48 - 0.24));
      mod = 0.5 * (1 + Math.cos(Math.PI * u));
    }

    // Compute strict 1D horizontal intensity along x ONLY -> perfectly straight vertical parallel fringes
    const colR = new Uint8ClampedArray(bufW);
    const colG = new Uint8ClampedArray(bufW);
    const colB = new Uint8ClampedArray(bufW);

    for (let px = 0; px < bufW; px++) {
      const xMm = viewStartMm + (px / bufW) * viewSpanMm;
      const intensity = computeRelativeIntensity({
        positionMm: xMm,
        wavelengthNm: state.wavelengthNm,
        wedgeAngleRad: state.wedgeAngleRad,
        mediumIndex: state.mediumIndex,
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      });
      const bandLimited = 0.5 + (intensity - 0.5) * mod;
      const vis = Math.pow(bandLimited, 0.85);
      colR[px] = Math.round(rgbR * vis);
      colG[px] = Math.round(rgbG * vis);
      colB[px] = Math.round(rgbB * vis);
    }

    const imgData = new ImageData(bufW, bufH);
    const data = imgData.data;
    for (let y = 0; y < bufH; y++) {
      const rowOffset = y * bufW * 4;
      for (let x = 0; x < bufW; x++) {
        const idx = rowOffset + x * 4;
        data[idx] = colR[x];
        data[idx + 1] = colG[x];
        data[idx + 2] = colB[x];
        data[idx + 3] = 255;
      }
    }

    const tmpCanvas = renderReticleCanvas._tmp || (renderReticleCanvas._tmp = document.createElement("canvas"));
    tmpCanvas.width = bufW;
    tmpCanvas.height = bufH;
    tmpCanvas.getContext("2d").putImageData(imgData, 0, 0);
    ctx.drawImage(tmpCanvas, 0, 0, w, h);

    // Contact Edge Marker when x = 0 is in view
    if (viewStartMm <= 0.0001) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.fillRect(6, 8, 152, 20);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `x=0 Contact (${state.observationMode === "reflected" ? "Dark" : "Bright"})`,
        12,
        21
      );
      ctx.restore();
    }

    // Highlight Selected Fringe Order (without obscuring other fringes)
    const selXMm = mData.selectedPositionMm;
    if (state.highlightSelected && selXMm >= viewStartMm && selXMm <= viewEndMm) {
      const selX = ((selXMm - viewStartMm) / viewSpanMm) * w;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "rgba(9, 13, 22, 0.78)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(selX, 0);
      ctx.lineTo(selX, h);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(selX, 0);
      ctx.lineTo(selX, h);
      ctx.stroke();
      ctx.setLineDash([]);

      const labelX = Math.min(w - 134, Math.max(8, selX + 8));
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(labelX, 34, 126, 20, 4);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`m=${state.fringeOrder} (${state.fringeType.toUpperCase()})`, labelX + 6, 48);
      ctx.restore();
    }

    // Scale Overlay (mm ruler along bottom edge)
    if (state.showScale) {
      ctx.save();
      ctx.fillStyle = "rgba(9, 13, 22, 0.75)";
      ctx.fillRect(0, h - 28, w, 28);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h - 28);
      ctx.lineTo(w, h - 28);
      ctx.stroke();

      const stepMm = viewSpanMm <= 1.2 ? 0.1 : viewSpanMm <= 3.0 ? 0.25 : viewSpanMm <= 6.0 ? 0.5 : 1.0;
      const firstTick = Math.ceil(viewStartMm / stepMm) * stepMm;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      for (let xm = firstTick; xm <= viewEndMm + 1e-9; xm += stepMm) {
        const tx = ((xm - viewStartMm) / viewSpanMm) * w;
        ctx.beginPath();
        ctx.moveTo(tx, h - 28);
        ctx.lineTo(tx, h - 20);
        ctx.stroke();
        if (tx >= 18 && tx <= w - 18) {
          ctx.fillText(`${xm.toFixed(stepMm < 0.5 ? 2 : 1)}`, tx, h - 7);
        }
      }
      ctx.restore();
    }

    // Travelling Microscope Crosshair
    if (state.showCrosshair && state.microscopePosMm >= viewStartMm && state.microscopePosMm <= viewEndMm) {
      const mx = ((state.microscopePosMm - viewStartMm) / viewSpanMm) * w;
      const my = h / 2;
      ctx.save();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, h);
      ctx.moveTo(0, my);
      ctx.lineTo(w, my);
      ctx.stroke();

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================
  // 2. SIDE-VIEW EXPERIMENTAL APPARATUS DIAGRAM
  // =========================================================
  function renderSetupCanvas() {
    if (!setupCanvas || !setupCtx) return;
    prepareDpi(setupCanvas, setupCtx, SETUP_W, SETUP_H);

    const ctx = setupCtx;
    const w = SETUP_W;
    const h = SETUP_H;
    const wlColor = wavelengthToHex(state.wavelengthNm);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#faf9ff";
    ctx.fillRect(0, 0, w, h);

    // Subtle bench base
    ctx.fillStyle = "#ede9fe";
    ctx.fillRect(20, 212, w - 40, 18);
    ctx.strokeStyle = "#c4b5fd";
    ctx.lineWidth = 1;
    ctx.strokeRect(20, 212, w - 40, 18);

    // Left: Monochromatic Light Source + Collimator Lens
    ctx.fillStyle = state.lightOn ? wlColor : "#94a3b8";
    ctx.beginPath();
    ctx.roundRect(28, 72, 54, 34, 6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(state.lightOn ? `${state.wavelengthNm}nm` : "OFF", 55, 93);
    ctx.fillStyle = "#334155";
    ctx.fillText("Light Source", 55, 64);

    // Collimator Lens
    ctx.fillStyle = "rgba(109, 40, 217, 0.12)";
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(122, 89, 7, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#334155";
    ctx.font = "600 9.5px Inter, sans-serif";
    ctx.fillText("Collimator", 122, 56);

    // 45 deg Beam Splitter above wedge center
    const wedgeX0 = 230;
    const wedgeW = 360;
    const bsX = wedgeX0 + wedgeW * 0.45;
    const bsY = 89;

    ctx.save();
    ctx.strokeStyle = "#6366f1";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bsX - 24, bsY + 24);
    ctx.lineTo(bsX + 24, bsY - 24);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#4338ca";
    ctx.font = "600 9.5px Inter, sans-serif";
    ctx.fillText("45° Beam Splitter", bsX + 54, bsY - 12);

    // Glass Plates + Wedge Film + Spacer at Right Edge
    const baseY = 198;
    // Visually enlarged separation proportional to selected spacer thickness (0.001..0.500 mm)
    const gapPx = Math.max(4, Math.min(34, 4 + (state.spacerThicknessMm / 0.5) * 30));

    // Lower Flat Glass Plate
    ctx.fillStyle = "#dbeafe";
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 1.4;
    ctx.fillRect(wedgeX0, baseY, wedgeW, 13);
    ctx.strokeRect(wedgeX0, baseY, wedgeW, 13);

    // Film Medium Fill (Air / Water / Glycerin)
    const filmTint =
      state.mediumKey === "water"
        ? "rgba(56, 189, 248, 0.25)"
        : state.mediumKey === "glycerin"
        ? "rgba(167, 139, 250, 0.28)"
        : "rgba(226, 232, 240, 0.35)";
    ctx.fillStyle = filmTint;
    ctx.beginPath();
    ctx.moveTo(wedgeX0, baseY);
    ctx.lineTo(wedgeX0 + wedgeW, baseY);
    ctx.lineTo(wedgeX0 + wedgeW, baseY - gapPx);
    ctx.closePath();
    ctx.fill();

    // Upper Glass Plate tilted around contact point (wedgeX0, baseY)
    ctx.save();
    ctx.fillStyle = "rgba(191, 219, 254, 0.85)";
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(wedgeX0, baseY);
    ctx.lineTo(wedgeX0 + wedgeW, baseY - gapPx);
    ctx.lineTo(wedgeX0 + wedgeW, baseY - gapPx - 12);
    ctx.lineTo(wedgeX0, baseY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Spacer / Wire at right end (x = L)
    const spacerR = Math.max(2.5, gapPx / 2);
    ctx.fillStyle = "#f59e0b";
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(wedgeX0 + wedgeW - 4, baseY - gapPx / 2, spacerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Contact Point Marker (x = 0)
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(wedgeX0, baseY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Travelling Microscope above wedge scaled by microscopePosMm / plateLengthMm
    const xFrac = Math.max(0, Math.min(1, state.microscopePosMm / Math.max(1, state.plateLengthMm)));
    const scopeX = wedgeX0 + xFrac * wedgeW;
    ctx.fillStyle = "#475569";
    ctx.fillRect(scopeX - 11, 20, 22, 34);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(scopeX - 6, 54, 12, 10);
    ctx.fillStyle = "#6d28d9";
    ctx.font = "700 9.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Travelling Microscope", scopeX, 14);

    // Light Rays (Incident & Reflected / Transmitted)
    if (state.lightOn) {
      ctx.save();
      ctx.strokeStyle = wlColor;
      ctx.lineWidth = 1.7;
      // Horizontal rays from source -> beam splitter
      for (const dy of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(82, bsY + dy);
        ctx.lineTo(bsX - dy, bsY + dy);
        ctx.stroke();
      }
      // Downward incident rays (slanted by incidentAngleDeg inside drawing)
      const tiltDx = Math.tan((state.incidentAngleDeg * Math.PI) / 180) * 65;
      for (const offset of [-8, 0, 8]) {
        const hitX = bsX + offset;
        ctx.beginPath();
        ctx.moveTo(hitX - tiltDx, bsY + offset);
        ctx.lineTo(hitX, baseY - gapPx * 0.45);
        ctx.stroke();

        // Reflected rays upward toward microscope OR transmitted rays below lower plate
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        if (state.observationMode === "reflected") {
          ctx.moveTo(hitX, baseY - gapPx * 0.45);
          ctx.lineTo(hitX + tiltDx * 0.6, 62);
        } else {
          ctx.moveTo(hitX, baseY + 13);
          ctx.lineTo(hitX + tiltDx * 0.5, baseY + 42);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Educational Labels
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Incident light", 136, 78);
    ctx.fillText(
      state.observationMode === "reflected" ? "Reflected light" : "Transmitted light",
      bsX + 22,
      state.observationMode === "reflected" ? 48 : baseY + 42
    );
    ctx.fillText("Upper glass plate", wedgeX0 + 18, baseY - gapPx * 0.4 - 18);
    ctx.fillText("Lower glass plate", wedgeX0 + 18, baseY + 26);

    const medLabel = MEDIUM_PRESETS[state.mediumKey]?.name || `Medium (μ=${state.mediumIndex.toFixed(2)})`;
    ctx.fillStyle = "#6d28d9";
    ctx.fillText(medLabel, wedgeX0 + wedgeW * 0.58, baseY - gapPx * 0.52 + 3);

    ctx.fillStyle = "#b45309";
    ctx.fillText(`Spacer d=${state.spacerThicknessMm.toFixed(3)} mm`, wedgeX0 + wedgeW + 10, baseY - gapPx / 2 + 3);

    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.fillText("Contact point (x=0)", wedgeX0, baseY + 40);
    ctx.fillText(`Wedge angle θ = ${state.wedgeAngleRad.toFixed(5)} rad`, wedgeX0 + 96, baseY - gapPx * 0.15 - 6);

    // Explicit Exaggerated-Angle Disclaimer
    ctx.fillStyle = "#475569";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(
      `Note: Wedge angle visually enlarged for clarity (true θ = ${state.wedgeAngleRad.toFixed(5)} rad, L = ${state.plateLengthMm.toFixed(1)} mm)`,
      w - 22,
      h - 10
    );
  }

  // =========================================================
  // 3. GRAPH 1: INTENSITY VS POSITION
  // =========================================================
  function renderIntensityCanvas() {
    if (!intensityCanvas || !intensityCtx) return;
    const { width: w, height: h } = getPlotSize(intensityCanvas);
    prepareDpi(intensityCanvas, intensityCtx, w, h);

    const ctx = intensityCtx;
    const padL = 52;
    const padR = 20;
    const padT = 22;
    const padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const { viewStartMm, viewSpanMm, viewEndMm } = getViewerWindow();

    // Gridlines
    ctx.strokeStyle = "#ede9fe";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const x = padL + (plotW * i) / 8;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let i = 0; i <= 8; i += 2) {
      const val = viewStartMm + (i / 8) * viewSpanMm;
      ctx.fillText(val.toFixed(2), padL + (plotW * i) / 8, padT + plotH + 14);
    }
    ctx.fillText("Distance from Contact Point x (mm)", padL + plotW / 2, h - 6);

    ctx.textAlign = "right";
    ctx.fillText("1.0", padL - 6, padT + 4);
    ctx.fillText("0.5", padL - 6, padT + plotH / 2 + 4);
    ctx.fillText("0.0", padL - 6, padT + plotH + 4);

    if (!state.lightOn || state.validationError || !state.metrics) return;

    // Curve
    const steps = 600;
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const xMm = viewStartMm + (i / steps) * viewSpanMm;
      const intensity = computeRelativeIntensity({
        positionMm: xMm,
        wavelengthNm: state.wavelengthNm,
        wedgeAngleRad: state.wedgeAngleRad,
        mediumIndex: state.mediumIndex,
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      });
      const px = padL + (i / steps) * plotW;
      const py = padT + plotH - intensity * plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Highlight Selected Fringe Marker
    const selXMm = state.metrics.selectedPositionMm;
    if (selXMm >= viewStartMm && selXMm <= viewEndMm) {
      const sx = padL + ((selXMm - viewStartMm) / viewSpanMm) * plotW;
      const sy = padT + plotH - state.metrics.selectedIntensity * plotH;
      ctx.save();
      ctx.strokeStyle = "#dc2626";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx, padT);
      ctx.lineTo(sx, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // =========================================================
  // 4. GRAPH 2: FRINGE POSITION VS FRINGE ORDER
  // =========================================================
  function renderGraphCanvas() {
    if (!graphCanvas || !graphCtx) return;
    const { width: w, height: h } = getPlotSize(graphCanvas);
    prepareDpi(graphCanvas, graphCtx, w, h);

    const ctx = graphCtx;
    const padL = 54;
    const padR = 20;
    const padT = 26;
    const padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const maxOrder = 10;
    const beta = state.metrics ? state.metrics.fringeWidthMm : 0.2945;
    const maxY = Math.max(0.5, (maxOrder + 1) * beta);

    // Grid
    ctx.strokeStyle = "#ede9fe";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let m = 0; m <= maxOrder; m += 2) {
      const x = padL + (m / maxOrder) * plotW;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "600 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let m = 0; m <= maxOrder; m += 2) {
      ctx.fillText(`${m}`, padL + (m / maxOrder) * plotW, padT + plotH + 14);
    }
    ctx.fillText("Fringe Order m", padL + plotW / 2, h - 6);

    ctx.textAlign = "right";
    for (let i = 0; i <= 5; i++) {
      const val = (maxY * (5 - i)) / 5;
      ctx.fillText(val.toFixed(2), padL - 6, padT + (plotH * i) / 5 + 3);
    }

    if (!state.metrics) return;

    // Theoretical dark linear line (slope = beta)
    const d0 = computeFringePosition({
      wavelengthNm: state.wavelengthNm,
      mediumIndex: state.mediumIndex,
      wedgeAngleRad: state.wedgeAngleRad,
      fringeOrder: 0,
      fringeType: "dark",
      observationMode: state.observationMode,
      incidentAngleDeg: state.incidentAngleDeg
    }).positionMm;
    const dMax = computeFringePosition({
      wavelengthNm: state.wavelengthNm,
      mediumIndex: state.mediumIndex,
      wedgeAngleRad: state.wedgeAngleRad,
      fringeOrder: maxOrder,
      fringeType: "dark",
      observationMode: state.observationMode,
      incidentAngleDeg: state.incidentAngleDeg
    }).positionMm;

    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH - (d0 / maxY) * plotH);
    ctx.lineTo(padL + plotW, padT + plotH - (dMax / maxY) * plotH);
    ctx.stroke();

    // Separate Dark (circle) and Bright (diamond) markers
    for (let m = 0; m <= maxOrder; m++) {
      const px = padL + (m / maxOrder) * plotW;
      const posD = computeFringePosition({
        wavelengthNm: state.wavelengthNm,
        mediumIndex: state.mediumIndex,
        wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: m,
        fringeType: "dark",
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      }).positionMm;
      const pyD = padT + plotH - (posD / maxY) * plotH;
      ctx.fillStyle = "#5b21b6";
      ctx.beginPath();
      ctx.arc(px, pyD, 4, 0, Math.PI * 2);
      ctx.fill();

      const posB = computeFringePosition({
        wavelengthNm: state.wavelengthNm,
        mediumIndex: state.mediumIndex,
        wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: m,
        fringeType: "bright",
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      }).positionMm;
      const pyB = padT + plotH - (posB / maxY) * plotH;
      ctx.fillStyle = "#d97706";
      ctx.beginPath();
      ctx.moveTo(px, pyB - 4.5);
      ctx.lineTo(px + 4.5, pyB);
      ctx.lineTo(px, pyB + 4.5);
      ctx.lineTo(px - 4.5, pyB);
      ctx.closePath();
      ctx.fill();
    }

    // Legend
    ctx.font = "700 9.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#5b21b6";
    ctx.fillText("● Dark Fringes", padL + 8, padT + 12);
    ctx.fillStyle = "#d97706";
    ctx.fillText("◆ Bright Fringes", padL + 102, padT + 12);
  }

  // =========================================================
  // 5. DASHBOARD, MEASUREMENT METHODS & CALCULATOR
  // =========================================================
  function updateDashboardUI() {
    const setText = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };

    const errEl = document.getElementById("wf-validation-error");
    if (state.validationError) {
      if (errEl) {
        errEl.textContent = state.validationError;
        errEl.classList.remove("hidden");
      }
      return;
    } else if (errEl) {
      errEl.classList.add("hidden");
    }

    const m = state.metrics;
    if (!m) return;

    setText("wf-val-wavelength", `${m.wavelengthNm.toFixed(1)} nm`);
    setText("wf-val-diameter", `${m.spacerThicknessMm.toFixed(3)} mm (${(m.spacerThicknessMm * 1000).toFixed(1)} µm)`);
    setText("wf-val-angle", `${m.wedgeAngleRad.toFixed(5)} rad`);
    setText("wf-val-length", `${m.plateLengthMm.toFixed(1)} mm`);
    setText("wf-val-mu", `μ = ${m.mediumIndex.toFixed(3)}`);
    setText("wf-val-incident", m.incidentAngleDeg === 0 ? "0.0° (Normal)" : `${m.incidentAngleDeg.toFixed(1)}°`);
    setText("wf-val-pos", `${m.microscopePosMm.toFixed(3)} mm`);

    setText(
      "wf-coupling-badge",
      state.coupledDriver === "spacer"
        ? "Driver: Spacer d → updates θ = d/L"
        : "Driver: Angle θ → updates d = Lθ"
    );

    const statusPill = document.getElementById("wf-status-pill");
    if (statusPill) {
      statusPill.textContent = state.simStatus === "paused" ? "Paused" : "Running";
      statusPill.className = `wf-pill ${state.simStatus === "paused" ? "status-paused" : "status-running"}`;
    }
    setText("wf-power-pill", `Illumination: ${state.lightOn ? "ON" : "OFF"}`);

    // Light toggle button
    const lightBtn = document.getElementById("wf-btn-light-toggle");
    if (lightBtn) {
      lightBtn.textContent = state.lightOn ? "Source: ON" : "Source: OFF";
      lightBtn.classList.toggle("active", state.lightOn);
    }

    // Mode & Type buttons
    document.getElementById("wf-btn-type-dark")?.classList.toggle("active", state.fringeType === "dark");
    document.getElementById("wf-btn-type-bright")?.classList.toggle("active", state.fringeType === "bright");
    document.getElementById("wf-btn-mode-reflected")?.classList.toggle("active", state.observationMode === "reflected");
    document.getElementById("wf-btn-mode-transmitted")?.classList.toggle("active", state.observationMode === "transmitted");
    setText("wf-mode-badge", state.observationMode === "reflected" ? "Reflected Mode" : "Transmitted Mode");

    // Viewer HUD
    setText("wf-viewer-selection-info", `Order m = ${m.fringeOrder} • ${m.fringeType === "dark" ? "Dark" : "Bright"} • x = ${m.selectedPositionMm.toFixed(3)} mm`);
    setText("wf-hud-pos", `${m.microscopePosMm.toFixed(3)} mm`);
    const mainMm = Math.floor(m.microscopePosMm * 2) / 2;
    const vernDiv = Math.round(((m.microscopePosMm - mainMm) / 0.01));
    setText("wf-hud-vernier", `${mainMm.toFixed(1)} mm + ${vernDiv} div`);
    setText("wf-hud-order", `m = ${m.fringeOrder} (${m.fringeType === "dark" ? "Dark" : "Bright"})`);
    setText("wf-hud-intensity", `${m.microscopeIntensity.toFixed(3)}`);

    // 10 Dashboard Cards
    setText("wf-res-wl", `${m.wavelengthNm.toFixed(1)} nm`);
    setText("wf-res-angle", `${m.wedgeAngleRad.toFixed(5)} rad`);
    setText("wf-hud-angle", `${m.wedgeAngleArcSec.toFixed(1)}″`);
    setText("wf-res-mu", `${m.mediumIndex.toFixed(3)}`);
    setText("wf-res-cosr", `cos(r) = ${m.cosR.toFixed(4)}`);
    setText("wf-res-thickness", `${m.microscopeThicknessUm.toFixed(3)} µm`);
    setText("wf-hud-thickness", `At x = ${m.microscopePosMm.toFixed(2)} mm`);
    setText("wf-res-beta", `${m.fringeWidthMm.toFixed(4)} mm`);
    setText("wf-hud-beta", `β = ${(m.fringeWidthUm).toFixed(1)} µm`);
    setText("wf-res-order", `${m.fringeOrder} (${m.fringeType === "dark" ? "Dark" : "Bright"})`);
    setText("wf-res-mode-sub", m.observationMode === "reflected" ? "Reflected Mode" : "Transmitted Mode");
    setText("wf-res-pos", `${m.selectedPositionMm.toFixed(4)} mm`);
    setText("wf-res-intensity", `${m.selectedIntensity.toFixed(3)}`);
    setText("wf-res-visible-count", `${m.visibleInViewer}`);
    setText("wf-res-plate-count", `${m.visibleOnPlate} across plate L`);
    setText("wf-res-spacer", `${m.calculatedSpacerMm.toFixed(4)} mm`);
    setText("wf-hud-calc-diam", `${m.calculatedSpacerUm.toFixed(1)} µm (d = Lθ)`);

    // Formula badges
    setText("wf-int-badge", m.observationMode === "reflected" ? "I_ref/I₀ = sin²(2πμxθ cos r / λ)" : "I_trans/I₀ = cos²(2πμxθ cos r / λ)");
    setText("wf-graph-slope-badge", `Slope β = ${m.fringeWidthMm.toFixed(4)} mm/fringe`);
    setText("wf-stat-beta-th", `${m.fringeWidthMm.toFixed(4)} mm`);

    runMeasurementMethodsUI();
  }

  function runMeasurementMethodsUI() {
    const outA = document.getElementById("wf-method-a-output");
    const outB = document.getElementById("wf-method-b-output");
    if (!outA || !outB || !state.metrics) return;

    const mStart = parseInt(document.getElementById("wf-meas-m")?.value, 10) || 0;
    const nInterval = Math.max(2, parseInt(document.getElementById("wf-meas-n")?.value, 10) || 10);

    const getPos = (ord) =>
      computeFringePosition({
        wavelengthNm: state.wavelengthNm,
        mediumIndex: state.mediumIndex,
        wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: ord,
        fringeType: "dark",
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      }).positionMm;

    // Simulate travelling microscope least-count discretization (LC = 0.01 mm)
    const quantize = (val) => Math.round(val / 0.01) * 0.01;
    const xStartQ = quantize(getPos(mStart));
    const xNextQ = quantize(getPos(mStart + 1));
    const xEndNQ = quantize(getPos(mStart + nInterval));

    const betaA = xNextQ - xStartQ;
    const betaB = (xEndNQ - xStartQ) / nInterval;
    const lcErrA = 0.01;
    const lcErrB = 0.01 / nInterval;

    outA.innerHTML = `<strong>Method A (Consecutive m=${mStart} → ${mStart + 1}):</strong> x<sub>${mStart}</sub> = ${xStartQ.toFixed(2)} mm, x<sub>${mStart + 1}</sub> = ${xNextQ.toFixed(2)} mm &rArr; <strong>β = ${betaA.toFixed(4)} mm</strong> (&plusmn;${lcErrA.toFixed(3)} mm LC error)`;
    outB.innerHTML = `<strong>Method B (Across N=${nInterval} intervals, m=${mStart} → ${mStart + nInterval}):</strong> Δx = ${(xEndNQ - xStartQ).toFixed(2)} mm &rArr; <strong>β = ${betaB.toFixed(4)} mm</strong> (&plusmn;${lcErrB.toFixed(4)} mm reduced LC error)`;
  }

  function runSpacerCalculator() {
    const out = document.getElementById("wf-calc-output");
    if (!out) return;

    const wl = parseFloat(document.getElementById("wf-calc-wl")?.value);
    const mu = parseFloat(document.getElementById("wf-calc-mu")?.value);
    const L = parseFloat(document.getElementById("wf-calc-length")?.value);
    const m1 = parseInt(document.getElementById("wf-calc-m1")?.value, 10);
    const x1 = parseFloat(document.getElementById("wf-calc-x1")?.value);
    const m2 = parseInt(document.getElementById("wf-calc-m2")?.value, 10);
    const x2 = parseFloat(document.getElementById("wf-calc-x2")?.value);

    const span = calculateFringeWidthFromPositions({
      positionMm1: x1,
      order1: m1,
      positionMm2: x2,
      order2: m2
    });
    if (!span.valid) {
      out.innerHTML = `<span style="color:#b91c1c; font-weight:700;">Validation Error:</span> ${span.error}`;
      return;
    }

    const res = calculateSpacerThicknessFromFringes({
      wavelengthNm: wl,
      mediumIndex: mu,
      plateLengthMm: L,
      fringeWidthMm: span.fringeWidthMm,
      incidentAngleDeg: state.incidentAngleDeg
    });
    if (!res.valid) {
      out.innerHTML = `<span style="color:#b91c1c; font-weight:700;">Validation Error:</span> ${res.error}`;
      return;
    }

    out.innerHTML = `
      <div><strong>Step 1 (Fringe Width):</strong> β = (x<sub>2</sub> − x<sub>1</sub>) / (m<sub>2</sub> − m<sub>1</sub>) = (${x2.toFixed(3)} − ${x1.toFixed(3)}) / (${m2} − ${m1}) = <strong>${span.fringeWidthMm.toFixed(4)} mm</strong></div>
      <div><strong>Step 2 (Wedge Angle):</strong> θ = λ / (2μβ${state.incidentAngleDeg > 0 ? " cos r" : ""}) = ${res.wavelengthM.toExponential(3)} / (2 × ${mu.toFixed(3)} × ${res.fringeWidthM.toExponential(4)}${state.incidentAngleDeg > 0 ? ` × ${res.cosR.toFixed(4)}` : ""}) = <strong>${res.wedgeAngleRad.toFixed(5)} rad</strong> (${res.wedgeAngleArcSec.toFixed(1)}″)</div>
      <div style="margin-top:4px; color:#5b21b6; font-size:13.5px;"><strong>Result (Spacer d = λL / 2μβ):</strong> <strong>d = ${res.spacerThicknessMm.toFixed(4)} mm</strong> (${res.spacerThicknessUm.toFixed(2)} µm)</div>
    `;
  }

  // =========================================================
  // 6. OBSERVATIONS, LOGBOOK & EXPORTS
  // =========================================================
  function computeObservationStats() {
    const darkObs = [...state.observations].filter((o) => o.fringeType === "dark").sort((a, b) => a.order - b.order);
    const brightObs = [...state.observations].filter((o) => o.fringeType === "bright").sort((a, b) => a.order - b.order);
    const pool = darkObs.length >= 2 ? darkObs : brightObs;
    let meanBetaMm = 0;
    if (pool.length >= 2) {
      const first = pool[0];
      const last = pool[pool.length - 1];
      if (last.order !== first.order && last.positionMm > first.positionMm) {
        meanBetaMm = (last.positionMm - first.positionMm) / (last.order - first.order);
      }
    }
    const calc = meanBetaMm > 0
      ? calculateSpacerThicknessFromFringes({
          wavelengthNm: state.wavelengthNm,
          mediumIndex: state.mediumIndex,
          plateLengthMm: state.plateLengthMm,
          fringeWidthMm: meanBetaMm,
          incidentAngleDeg: state.incidentAngleDeg
        })
      : { valid: false };
    return { meanBetaMm, calc };
  }

  function recomputeObservationSteps() {
    const lastByType = { dark: null, bright: null };
    for (const o of state.observations) {
      const prev = lastByType[o.fringeType];
      if (prev && o.order !== prev.order && o.positionMm !== prev.positionMm) {
        o.stepBetaMm = Math.abs(o.positionMm - prev.positionMm) / Math.abs(o.order - prev.order);
      } else {
        o.stepBetaMm = null;
      }
      lastByType[o.fringeType] = o;
    }
  }

  function renderObservations() {
    recomputeObservationSteps();
    const tbody = document.getElementById("wf-obs-table-body");
    const table = document.getElementById("wf-obs-table");
    const empty = document.getElementById("wf-obs-empty");
    const countBadge = document.getElementById("wf-obs-count-badge");
    const headerCount = document.getElementById("wf-header-obs-count");

    if (countBadge) countBadge.textContent = `${state.observations.length} Reading${state.observations.length === 1 ? "" : "s"}`;
    if (headerCount) headerCount.textContent = `${state.observations.length} Observations`;

    if (state.observations.length === 0) {
      table?.classList.add("hidden");
      empty?.classList.remove("hidden");
    } else {
      table?.classList.remove("hidden");
      empty?.classList.add("hidden");
      if (tbody) {
        tbody.innerHTML = state.observations
          .map((o, idx) => `
            <tr>
              <td>#${idx + 1}</td>
              <td>m = ${o.order}</td>
              <td>${o.fringeType === "dark" ? "Dark" : "Bright"}</td>
              <td>${o.positionMm.toFixed(4)}</td>
              <td>${o.intensity.toFixed(3)}</td>
              <td>${o.stepBetaMm !== null ? o.stepBetaMm.toFixed(4) : "—"}</td>
              <td><button type="button" class="wf-control-btn" data-del-wf-obs="${idx}">Delete</button></td>
            </tr>
          `)
          .join("");
      }
    }

    const { meanBetaMm, calc } = computeObservationStats();
    const statBetaEl = document.getElementById("wf-stat-beta");
    const statCalcDEl = document.getElementById("wf-stat-calc-d");
    const statErrEl = document.getElementById("wf-stat-error");

    if (meanBetaMm > 0 && calc.valid) {
      const errPct = (Math.abs(calc.spacerThicknessMm - state.spacerThicknessMm) / state.spacerThicknessMm) * 100;
      if (statBetaEl) statBetaEl.textContent = `${meanBetaMm.toFixed(4)} mm`;
      if (statCalcDEl) statCalcDEl.textContent = `${calc.spacerThicknessMm.toFixed(4)} mm (${calc.spacerThicknessUm.toFixed(1)} µm)`;
      if (statErrEl) statErrEl.textContent = `${errPct.toFixed(2)}%`;
    } else {
      if (statBetaEl) statBetaEl.textContent = "—";
      if (statCalcDEl) statCalcDEl.textContent = "—";
      if (statErrEl) statErrEl.textContent = "—";
    }
  }

  function recordCurrentObservation() {
    if (!state.lightOn || state.validationError || !state.metrics) {
      showToast?.("Turn illumination ON with valid parameters before recording.");
      return;
    }
    const posMm = state.microscopePosMm;
    const beta = state.metrics.fringeWidthMm;
    const rawOrder = state.observationMode === "reflected"
      ? (state.fringeType === "dark" ? posMm / beta : posMm / beta - 0.5)
      : (state.fringeType === "bright" ? posMm / beta : posMm / beta - 0.5);
    const estOrder = Math.max(0, Math.round(rawOrder));
    const intensity = computeRelativeIntensity({
      positionMm: posMm,
      wavelengthNm: state.wavelengthNm,
      wedgeAngleRad: state.wedgeAngleRad,
      mediumIndex: state.mediumIndex,
      observationMode: state.observationMode,
      incidentAngleDeg: state.incidentAngleDeg
    });

    const prevSameType = [...state.observations].reverse().find((o) => o.fringeType === state.fringeType);
    let stepBetaMm = null;
    if (prevSameType && estOrder !== prevSameType.order && posMm !== prevSameType.positionMm) {
      stepBetaMm = Math.abs(posMm - prevSameType.positionMm) / Math.abs(estOrder - prevSameType.order);
    }

    state.observations.push({
      order: estOrder,
      fringeType: state.fringeType,
      positionMm: Number(posMm.toFixed(4)),
      intensity: Number(intensity.toFixed(3)),
      stepBetaMm,
      wavelengthNm: state.wavelengthNm,
      mediumIndex: state.mediumIndex
    });

    renderObservations();
    checkChallenges();

    if (typeof onExperimentRecorded === "function") {
      const { meanBetaMm, calc } = computeObservationStats();
      onExperimentRecorded("wedge-film", {
        wavelengthNm: state.wavelengthNm,
        wedgeAngleRad: state.wedgeAngleRad,
        plateLengthMm: state.plateLengthMm,
        spacerThicknessMm: state.spacerThicknessMm,
        measuredBetaMm: meanBetaMm,
        calculatedSpacerMm: calc.valid ? calc.spacerThicknessMm : null,
        observationsCount: state.observations.length
      });
    }
    showToast?.(`Recorded m = ${estOrder} (${state.fringeType}) at x = ${posMm.toFixed(3)} mm.`);
  }

  function exportObservationsCsv() {
    if (state.observations.length === 0) {
      showToast?.("No observations to export.");
      return;
    }
    recomputeObservationSteps();
    const { meanBetaMm, calc } = computeObservationStats();
    let csv = "Wedge-Shaped Film Interference Laboratory\n";
    csv += `Date,${new Date().toISOString()}\n`;
    csv += "Sr No,Fringe Order (m),Fringe Type,Measured Position (mm),Normalized Intensity (I/I0),Derived Fringe Width beta (mm)\n";
    state.observations.forEach((o, idx) => {
      csv += `${idx + 1},${o.order},${o.fringeType},${o.positionMm.toFixed(4)},${o.intensity.toFixed(3)},${o.stepBetaMm !== null ? o.stepBetaMm.toFixed(4) : ""}\n`;
    });
    csv += `\nParameters,Wavelength=${state.wavelengthNm.toFixed(1)} nm,Medium Index=${state.mediumIndex.toFixed(3)},Plate Length L=${state.plateLengthMm.toFixed(1)} mm,Incident Angle i=${state.incidentAngleDeg.toFixed(1)} deg,Setup Wedge Angle theta=${state.wedgeAngleRad.toFixed(5)} rad\n`;
    csv += `Equations,"theta = d/L; beta = lambda/(2*mu*theta*cos r); d = lambda*L/(2*mu*beta*cos r)"\n`;
    if (meanBetaMm > 0 && calc.valid) {
      csv += `Average Measured Fringe Width (mm),${meanBetaMm.toFixed(4)},Calculated Wedge Angle (rad),${calc.wedgeAngleRad.toFixed(5)},Calculated Spacer d (mm),${calc.spacerThicknessMm.toFixed(4)}\n`;
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Wedge_Shaped_Film_Logbook_${state.wavelengthNm}nm.csv`;
    a.click();
    URL.revokeObjectURL(url);
    window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast?.("Exported Wedge-Shaped Film logbook CSV.");
  }

  function exportObservationsPdf() {
    if (state.observations.length === 0) {
      showToast?.("Record at least one observation before exporting PDF.");
      return;
    }
    recomputeObservationSteps();
    const { meanBetaMm, calc } = computeObservationStats();
    const rows = state.observations.map((o, idx) => [
      `#${idx + 1}`,
      `m = ${o.order}`,
      o.fringeType === "dark" ? "Dark" : "Bright",
      `${o.positionMm.toFixed(4)} mm`,
      `${o.intensity.toFixed(3)}`,
      o.stepBetaMm !== null ? `${o.stepBetaMm.toFixed(4)} mm` : "—"
    ]);

    generateLabReportPdf({
      labTitle: "Wedge-Shaped Film Interference Laboratory",
      labSubtitle: "Straight Parallel Equal-Thickness Fringes & Spacer Thickness Determination",
      experimentCode: "PHYS-WEDGE",
      summaryCards: [
        { label: "Wavelength & Medium", value: `${state.wavelengthNm.toFixed(1)} nm | μ=${state.mediumIndex.toFixed(3)}` },
        { label: "Measured Mean β", value: meanBetaMm > 0 ? `${meanBetaMm.toFixed(4)} mm` : `${state.metrics?.fringeWidthMm.toFixed(4)} mm` },
        { label: "Calculated Angle θ", value: `${(calc.valid ? calc.wedgeAngleRad : state.wedgeAngleRad).toFixed(5)} rad` },
        { label: "Calculated Spacer d", value: calc.valid ? `${calc.spacerThicknessMm.toFixed(4)} mm` : `${state.spacerThicknessMm.toFixed(4)} mm` }
      ],
      columns: ["Sr. No.", "Order", "Type", "Position (mm)", "Intensity", "Fringe Width"],
      rows,
      conclusions: [
        `Equations: θ = d/L, β = λ/(2μθ cos r), x_dark = mβ, d = λL/(2μβ cos r).`,
        `Date: ${new Date().toLocaleDateString()} | L = ${state.plateLengthMm.toFixed(1)} mm | Incidence i = ${state.incidentAngleDeg.toFixed(1)} deg | Setup θ = ${state.wedgeAngleRad.toFixed(5)} rad.`,
        meanBetaMm > 0 && calc.valid
          ? `Measured mean β = ${meanBetaMm.toFixed(4)} mm yields θ = ${calc.wedgeAngleRad.toFixed(5)} rad and spacer d = ${calc.spacerThicknessMm.toFixed(4)} mm (${calc.spacerThicknessUm.toFixed(2)} µm).`
          : `Theoretical reference fringe width β = ${state.metrics?.fringeWidthMm.toFixed(4)} mm.`
      ]
    });
  }

  // =========================================================
  // 7. CHALLENGES & RESET
  // =========================================================
  function checkChallenges() {
    const n = state.observations.length;
    let earnedXp = 0;

    const handleCh = (id, tagId, cond, progressText, xp, rewardTitle, badgeId, badgeName) => {
      const chEl = document.getElementById(id);
      const tagEl = document.getElementById(tagId);
      if (tagEl) tagEl.textContent = cond ? "Completed ✓" : progressText;
      if (cond) {
        if (!state.challengesCompleted.has(id)) {
          state.challengesCompleted.add(id);
          if (typeof onChallengeCompleted === "function") {
            onChallengeCompleted({ challengeId: id, xp, name: rewardTitle, badgeId, badgeTitle: badgeName, title: rewardTitle });
          } else {
            onXpAwarded?.(xp, rewardTitle);
            unlockBadge?.(badgeId, badgeName);
          }
        }
        chEl?.classList.add("completed");
        if (tagEl) tagEl.className = "challenge-status-tag completed";
        earnedXp += xp;
      } else {
        chEl?.classList.remove("completed");
        if (tagEl) tagEl.className = "challenge-status-tag pending";
      }
    };

    handleCh("wf-ch-1", "wf-ch-tag-1", n >= 3, `${Math.min(n, 3)} / 3 Readings`, 50, "Wedge Film: Recorded 3+ Fringes", "badge-fringe-counter", "Fringe Counter");
    handleCh("wf-ch-2", "wf-ch-tag-2", n >= 6, `${Math.min(n, 6)} / 6 Readings`, 100, "Wedge Film: Fringe Regression Fit", "badge-fringe-regression", "Fringe Width Master");
    handleCh("wf-ch-3", "wf-ch-tag-3", state.hasSwitchedWavelength, "Pending", 75, "Wedge Film: Multi-Spectral Analysis", "badge-spectral-fringe", "Spectral Fringe Explorer");

    const countEl = document.getElementById("wf-challenges-completed-count");
    if (countEl) countEl.textContent = `${state.challengesCompleted.size} / 3 Complete`;
    const xpEl = document.getElementById("wf-user-total-challenge-xp");
    if (xpEl) xpEl.textContent = `+${earnedXp} XP`;
  }

  function resetExperiment() {
    state.simStatus = "running";
    state.lightOn = true;
    state.wavelengthNm = 589;
    state.plateLengthMm = 50;
    state.spacerThicknessMm = 0.05;
    state.wedgeAngleRad = 0.001;
    state.coupledDriver = "spacer";
    state.mediumKey = "air";
    state.mediumIndex = 1.0;
    state.incidentAngleDeg = 0;
    state.fringeOrder = 1;
    state.fringeType = "dark";
    state.observationMode = "reflected";
    state.microscopePosMm = 0.2945;
    state.zoomLevel = 1.0;
    state.showScale = true;
    state.showCrosshair = true;
    state.highlightSelected = true;

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("wf-slider-wavelength", "589");
    setVal("wf-input-wavelength", "589");
    setVal("wf-slider-diameter", "0.050");
    setVal("wf-input-diameter", "0.050");
    setVal("wf-slider-angle", "0.001");
    setVal("wf-input-angle", "0.0010");
    setVal("wf-slider-length", "50");
    setVal("wf-input-length", "50");
    setVal("wf-medium-select", "air");
    setVal("wf-input-mu", "1.000");
    setVal("wf-slider-incident", "0");
    setVal("wf-input-incident", "0");
    setVal("wf-order-select", "1");
    const posSlider = document.getElementById("wf-slider-pos");
    if (posSlider) { posSlider.max = "50"; posSlider.value = "0.2945"; }

    setVal("wf-meas-m", "1");
    setVal("wf-meas-n", "10");
    setVal("wf-calc-wl", "589");
    setVal("wf-calc-mu", "1.000");
    setVal("wf-calc-length", "50");
    setVal("wf-calc-m1", "1");
    setVal("wf-calc-x1", "0.295");
    setVal("wf-calc-m2", "11");
    setVal("wf-calc-x2", "3.240");
    const calcOut = document.getElementById("wf-calc-output");
    if (calcOut) {
      calcOut.textContent = "Enter two measured dark-fringe positions and orders to compute β, θ, and d step-by-step.";
    }

    document.querySelectorAll(".wf-wl-chip").forEach((c) => {
      c.classList.toggle("active", c.getAttribute("data-wl") === "589");
    });

    renderAll();
    showToast?.("Reset Wedge-Shaped Film to baseline (589 nm, θ=0.001 rad, L=50 mm, d=0.05 mm).");
  }

  // =========================================================
  // 8. EVENT BINDINGS
  // =========================================================
  function populateOrderDropdown() {
    const sel = document.getElementById("wf-order-select");
    if (!sel) return;
    sel.innerHTML = Array.from({ length: LIMITS.maxOrder + 1 }, (_, m) => `<option value="${m}">Order m = ${m}</option>`).join("");
    sel.value = String(state.fringeOrder);
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    // Header actions
    document.getElementById("wf-btn-start")?.addEventListener("click", () => { state.simStatus = "running"; state.lightOn = true; renderAll(); });
    document.getElementById("wf-btn-pause")?.addEventListener("click", () => { state.simStatus = state.simStatus === "paused" ? "running" : "paused"; renderAll(); });
    document.getElementById("wf-btn-reset")?.addEventListener("click", resetExperiment);
    document.getElementById("wf-btn-help")?.addEventListener("click", () => { document.getElementById("btn-open-help")?.click(); });
    document.getElementById("wf-btn-light-toggle")?.addEventListener("click", () => { state.lightOn = !state.lightOn; renderAll(); });

    // Wavelength presets + controls
    const wlSlider = document.getElementById("wf-slider-wavelength");
    const wlInput = document.getElementById("wf-input-wavelength");
    const setWavelength = (val) => {
      state.wavelengthNm = val;
      if (val !== 589) state.hasSwitchedWavelength = true;
      document.querySelectorAll(".wf-wl-chip").forEach((c) => {
        c.classList.toggle("active", Number(c.getAttribute("data-wl")) === val);
      });
      if (wlSlider && val >= 400 && val <= 700) wlSlider.value = String(val);
      if (wlInput && wlInput.value !== String(val)) wlInput.value = String(val);
      renderAll();
      checkChallenges();
    };
    document.querySelectorAll(".wf-wl-chip").forEach((chip) => {
      chip.addEventListener("click", () => setWavelength(parseFloat(chip.getAttribute("data-wl"))));
    });
    wlSlider?.addEventListener("input", (e) => setWavelength(parseFloat(e.target.value)));
    wlInput?.addEventListener("input", (e) => setWavelength(parseFloat(e.target.value)));

    // Coupled Wedge Geometry: d <-> theta = d/L
    const dSlider = document.getElementById("wf-slider-diameter");
    const dInput = document.getElementById("wf-input-diameter");
    const aSlider = document.getElementById("wf-slider-angle");
    const aInput = document.getElementById("wf-input-angle");
    const lSlider = document.getElementById("wf-slider-length");
    const lInput = document.getElementById("wf-input-length");
    const posSlider = document.getElementById("wf-slider-pos");

    const syncGeometryInputs = (activeTarget = null) => {
      if (dSlider && activeTarget !== dSlider) dSlider.value = String(state.spacerThicknessMm);
      if (dInput && activeTarget !== dInput) dInput.value = Number(state.spacerThicknessMm).toFixed(3);
      if (aSlider && activeTarget !== aSlider) aSlider.value = String(state.wedgeAngleRad);
      if (aInput && activeTarget !== aInput) aInput.value = Number(state.wedgeAngleRad).toFixed(5);
      if (lSlider && activeTarget !== lSlider) lSlider.value = String(state.plateLengthMm);
      if (lInput && activeTarget !== lInput) lInput.value = Number(state.plateLengthMm).toFixed(1);
      if (posSlider) posSlider.max = String(state.plateLengthMm);
    };

    const handleSpacerChange = (rawD, src) => {
      state.coupledDriver = "spacer";
      state.spacerThicknessMm = rawD;
      const ang = computeWedgeAngleFromSpacer(rawD, state.plateLengthMm);
      state.wedgeAngleRad = ang.valid ? ang.wedgeAngleRad : 0;
      syncGeometryInputs(src);
      renderAll();
    };
    dSlider?.addEventListener("input", (e) => handleSpacerChange(parseFloat(e.target.value), dSlider));
    dInput?.addEventListener("input", (e) => handleSpacerChange(parseFloat(e.target.value), dInput));

    const handleAngleChange = (rawTheta, src) => {
      state.coupledDriver = "angle";
      state.wedgeAngleRad = rawTheta;
      const sp = computeSpacerThicknessFromAngle(rawTheta, state.plateLengthMm);
      state.spacerThicknessMm = sp.valid ? sp.spacerThicknessMm : 0;
      syncGeometryInputs(src);
      renderAll();
    };
    aSlider?.addEventListener("input", (e) => handleAngleChange(parseFloat(e.target.value), aSlider));
    aInput?.addEventListener("input", (e) => handleAngleChange(parseFloat(e.target.value), aInput));

    const handleLengthChange = (rawL, src) => {
      state.plateLengthMm = rawL;
      if (state.coupledDriver === "spacer") {
        const ang = computeWedgeAngleFromSpacer(state.spacerThicknessMm, rawL);
        state.wedgeAngleRad = ang.valid ? ang.wedgeAngleRad : 0;
      } else {
        const sp = computeSpacerThicknessFromAngle(state.wedgeAngleRad, rawL);
        state.spacerThicknessMm = sp.valid ? sp.spacerThicknessMm : 0;
      }
      syncGeometryInputs(src);
      renderAll();
    };
    lSlider?.addEventListener("input", (e) => handleLengthChange(parseFloat(e.target.value), lSlider));
    lInput?.addEventListener("input", (e) => handleLengthChange(parseFloat(e.target.value), lInput));

    // Medium & Incident Angle
    const medSel = document.getElementById("wf-medium-select");
    const muInput = document.getElementById("wf-input-mu");
    medSel?.addEventListener("change", (e) => {
      const k = e.target.value;
      state.mediumKey = k;
      if (MEDIUM_PRESETS[k]) {
        state.mediumIndex = MEDIUM_PRESETS[k].mu;
        if (muInput) muInput.value = state.mediumIndex.toFixed(3);
      }
      renderAll();
    });
    muInput?.addEventListener("input", (e) => {
      state.mediumKey = "custom";
      if (medSel) medSel.value = "custom";
      state.mediumIndex = parseFloat(e.target.value);
      renderAll();
    });

    const incSlider = document.getElementById("wf-slider-incident");
    const incInput = document.getElementById("wf-input-incident");
    const handleIncident = (deg) => {
      state.incidentAngleDeg = deg;
      if (incSlider && deg >= 0 && deg <= 30) incSlider.value = String(deg);
      if (incInput && incInput.value !== String(deg)) incInput.value = String(deg);
      renderAll();
    };
    incSlider?.addEventListener("input", (e) => handleIncident(parseFloat(e.target.value)));
    incInput?.addEventListener("input", (e) => handleIncident(parseFloat(e.target.value)));

    // Fringe Order, Type, Observation Mode
    document.getElementById("wf-order-select")?.addEventListener("change", (e) => {
      state.fringeOrder = parseInt(e.target.value, 10) || 0;
      renderAll();
    });
    document.getElementById("wf-btn-type-dark")?.addEventListener("click", () => { state.fringeType = "dark"; renderAll(); });
    document.getElementById("wf-btn-type-bright")?.addEventListener("click", () => { state.fringeType = "bright"; renderAll(); });
    document.getElementById("wf-btn-mode-reflected")?.addEventListener("click", () => { state.observationMode = "reflected"; renderAll(); });
    document.getElementById("wf-btn-mode-transmitted")?.addEventListener("click", () => { state.observationMode = "transmitted"; renderAll(); });

    // Viewer Controls
    document.getElementById("wf-btn-zoom-in")?.addEventListener("click", () => { state.zoomLevel = Math.min(8, Number((state.zoomLevel * 1.5).toFixed(2))); renderAll(); });
    document.getElementById("wf-btn-zoom-out")?.addEventListener("click", () => { state.zoomLevel = Math.max(0.5, Number((state.zoomLevel / 1.5).toFixed(2))); renderAll(); });
    document.getElementById("wf-btn-zoom-reset")?.addEventListener("click", () => { state.zoomLevel = 1.0; renderAll(); });
    document.getElementById("wf-btn-view-contact")?.addEventListener("click", () => {
      state.microscopePosMm = 0;
      if (posSlider) posSlider.value = "0";
      renderAll();
    });
    document.getElementById("wf-btn-toggle-scale")?.addEventListener("click", (e) => {
      state.showScale = !state.showScale;
      e.currentTarget.classList.toggle("active", state.showScale);
      renderReticleCanvas();
    });
    document.getElementById("wf-btn-toggle-crosshair")?.addEventListener("click", (e) => {
      state.showCrosshair = !state.showCrosshair;
      e.currentTarget.classList.toggle("active", state.showCrosshair);
      renderReticleCanvas();
    });
    document.getElementById("wf-btn-toggle-highlight")?.addEventListener("click", (e) => {
      state.highlightSelected = !state.highlightSelected;
      e.currentTarget.classList.toggle("active", state.highlightSelected);
      renderReticleCanvas();
    });
    document.getElementById("wf-btn-fullscreen")?.addEventListener("click", () => {
      const card = document.getElementById("wf-viewer-card");
      if (card?.requestFullscreen) {
        if (document.fullscreenElement) document.exitFullscreen?.();
        else card.requestFullscreen();
      } else {
        showToast?.("Fullscreen API unavailable in this browser.");
      }
    });

    // Interactive Reticle Click -> Move Microscope & Select Nearest Fringe
    reticleCanvas?.addEventListener("click", (e) => {
      if (!state.lightOn || state.validationError || !state.metrics) return;
      const rect = reticleCanvas.getBoundingClientRect();
      if (!rect.width) return;
      const fracX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const { viewStartMm, viewSpanMm } = getViewerWindow();
      const xMm = viewStartMm + fracX * viewSpanMm;
      state.microscopePosMm = Number(xMm.toFixed(4));
      if (posSlider) posSlider.value = String(state.microscopePosMm);

      const beta = state.metrics.fringeWidthMm;
      const ordEst = state.observationMode === "reflected"
        ? (state.fringeType === "dark" ? Math.round(xMm / beta) : Math.round(xMm / beta - 0.5))
        : (state.fringeType === "bright" ? Math.round(xMm / beta) : Math.round(xMm / beta - 0.5));
      state.fringeOrder = Math.max(0, Math.min(LIMITS.maxOrder, ordEst));
      const ordSel = document.getElementById("wf-order-select");
      if (ordSel) ordSel.value = String(state.fringeOrder);
      renderAll();
    });

    // Travelling Microscope Stepper
    posSlider?.addEventListener("input", (e) => {
      state.microscopePosMm = parseFloat(e.target.value) || 0;
      renderAll();
    });
    const moveMicro = (delta) => {
      state.microscopePosMm = Math.max(0, Math.min(state.plateLengthMm, Number((state.microscopePosMm + delta).toFixed(4))));
      if (posSlider) posSlider.value = String(state.microscopePosMm);
      renderAll();
    };
    document.getElementById("wf-btn-step-back-coarse")?.addEventListener("click", () => moveMicro(-1.0));
    document.getElementById("wf-btn-step-med-back")?.addEventListener("click", () => moveMicro(-0.1));
    document.getElementById("wf-btn-step-back-fine")?.addEventListener("click", () => moveMicro(-0.01));
    document.getElementById("wf-btn-pos-reset")?.addEventListener("click", () => {
      state.microscopePosMm = 0;
      if (posSlider) posSlider.value = "0";
      renderAll();
    });
    document.getElementById("wf-btn-step-fwd-fine")?.addEventListener("click", () => moveMicro(0.01));
    document.getElementById("wf-btn-step-med-fwd")?.addEventListener("click", () => moveMicro(0.1));
    document.getElementById("wf-btn-step-fwd-coarse")?.addEventListener("click", () => moveMicro(1.0));
    document.getElementById("wf-btn-align-fringe")?.addEventListener("click", () => {
      if (!state.metrics) return;
      const beta = state.metrics.fringeWidthMm;
      const nearM = state.observationMode === "reflected"
        ? Math.max(0, Math.round(state.microscopePosMm / beta))
        : Math.max(0, Math.round(state.microscopePosMm / beta - 0.5));
      const snapped = computeFringePosition({
        wavelengthNm: state.wavelengthNm,
        mediumIndex: state.mediumIndex,
        wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: nearM,
        fringeType: "dark",
        observationMode: state.observationMode,
        incidentAngleDeg: state.incidentAngleDeg
      });
      if (snapped.valid) {
        state.fringeOrder = Math.min(LIMITS.maxOrder, nearM);
        state.fringeType = "dark";
        state.microscopePosMm = Number(snapped.positionMm.toFixed(4));
        const ordSel = document.getElementById("wf-order-select");
        if (ordSel) ordSel.value = String(state.fringeOrder);
        if (posSlider) posSlider.value = String(state.microscopePosMm);
        renderAll();
      }
    });

    // Measurement Methods & Calculator
    document.getElementById("wf-btn-measure-methods")?.addEventListener("click", runMeasurementMethodsUI);
    document.getElementById("wf-btn-calc-run")?.addEventListener("click", runSpacerCalculator);
    document.getElementById("wf-btn-calc-fill-setup")?.addEventListener("click", () => {
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      const x1 = computeFringePosition({
        wavelengthNm: state.wavelengthNm, mediumIndex: state.mediumIndex, wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: 1, fringeType: "dark", observationMode: state.observationMode, incidentAngleDeg: state.incidentAngleDeg
      }).positionMm;
      const x2 = computeFringePosition({
        wavelengthNm: state.wavelengthNm, mediumIndex: state.mediumIndex, wedgeAngleRad: state.wedgeAngleRad,
        fringeOrder: 11, fringeType: "dark", observationMode: state.observationMode, incidentAngleDeg: state.incidentAngleDeg
      }).positionMm;
      setVal("wf-calc-wl", state.wavelengthNm.toFixed(1));
      setVal("wf-calc-mu", state.mediumIndex.toFixed(3));
      setVal("wf-calc-length", state.plateLengthMm.toFixed(1));
      setVal("wf-calc-m1", "1");
      setVal("wf-calc-x1", x1.toFixed(4));
      setVal("wf-calc-m2", "11");
      setVal("wf-calc-x2", x2.toFixed(4));
      runSpacerCalculator();
    });
    document.getElementById("wf-btn-calc-fill-log")?.addEventListener("click", () => {
      const darkObs = [...state.observations].filter((o) => o.fringeType === "dark").sort((a, b) => a.order - b.order);
      if (darkObs.length < 2 || darkObs[0].order === darkObs[darkObs.length - 1].order) {
        showToast?.("Log at least 2 distinct dark fringe orders first.");
        return;
      }
      const first = darkObs[0];
      const last = darkObs[darkObs.length - 1];
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal("wf-calc-wl", state.wavelengthNm.toFixed(1));
      setVal("wf-calc-mu", state.mediumIndex.toFixed(3));
      setVal("wf-calc-length", state.plateLengthMm.toFixed(1));
      setVal("wf-calc-m1", String(first.order));
      setVal("wf-calc-x1", first.positionMm.toFixed(4));
      setVal("wf-calc-m2", String(last.order));
      setVal("wf-calc-x2", last.positionMm.toFixed(4));
      runSpacerCalculator();
    });

    // Observation Table Buttons + Delete
    document.getElementById("wf-btn-record")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("wf-btn-record-deck")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("wf-btn-export-csv")?.addEventListener("click", exportObservationsCsv);
    document.getElementById("wf-btn-export-pdf")?.addEventListener("click", exportObservationsPdf);
    document.getElementById("wf-btn-clear")?.addEventListener("click", () => {
      if (state.observations.length === 0) {
        showToast?.("No observations to clear.");
        return;
      }
      if (window.confirm("Clear all recorded Wedge-Shaped Film observations?")) {
        state.observations = [];
        renderAll();
        showToast?.("Observation logbook cleared.");
      }
    });
    document.getElementById("wf-obs-table-body")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del-wf-obs]");
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-del-wf-obs"), 10);
      if (!isNaN(idx) && idx >= 0 && idx < state.observations.length) {
        state.observations.splice(idx, 1);
        renderAll();
      }
    });
  }

  function renderAll() {
    recomputePhysics();
    renderReticleCanvas();
    renderSetupCanvas();
    renderIntensityCanvas();
    renderGraphCanvas();
    renderObservations();
    updateDashboardUI();
  }

  function init() {
    if (isInitialized) {
      renderAll();
      return;
    }
    isInitialized = true;

    reticleCanvas = document.getElementById("wf-reticle-canvas");
    if (reticleCanvas) reticleCtx = reticleCanvas.getContext("2d");
    setupCanvas = document.getElementById("wf-setup-canvas");
    if (setupCanvas) setupCtx = setupCanvas.getContext("2d");
    intensityCanvas = document.getElementById("wf-intensity-canvas");
    if (intensityCanvas) intensityCtx = intensityCanvas.getContext("2d");
    graphCanvas = document.getElementById("wf-graph-canvas");
    if (graphCanvas) graphCtx = graphCanvas.getContext("2d");

    populateOrderDropdown();
    bindEvents();
    checkChallenges();
    renderAll();
    if (!graphResizeObserver && typeof ResizeObserver !== "undefined" && intensityCanvas && graphCanvas) {
      graphResizeObserver = new ResizeObserver(() => {
        if (document.body.classList.contains("sim-mode-active")) {
          renderIntensityCanvas();
          renderGraphCanvas();
        }
      });
      graphResizeObserver.observe(intensityCanvas.parentElement);
      graphResizeObserver.observe(graphCanvas.parentElement);
    }
  }

  function hydrateChallenges(completedList) {
    if (!Array.isArray(completedList)) return;
    completedList.forEach((c) => {
      const id = typeof c === "string" ? c : c?.challengeId;
      if (id) state.challengesCompleted.add(id);
    });
    checkChallenges();
  }

  function destroy() {
    isInitialized = false;
  }

  return {
    init,
    renderAll,
    hydrateChallenges,
    getState: () => ({ ...state }),
    destroy
  };
}
