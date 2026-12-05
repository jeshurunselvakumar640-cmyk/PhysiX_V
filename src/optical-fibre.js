/**
 * PhysiX • Experiment 2: Optical Fibre Numerical Aperture (NA) Laboratory
 * Scientifically accurate step-index dielectric waveguide simulator with
 * interactive refractive indices (n1, n2, n0), incident angle (θi),
 * screen distance (L), TIR ray propagation, acceptance cone visualization,
 * live results dashboard, observation table, challenges & exports.
 */

import { api } from "./api.js";
import { generateLabReportPdf } from "./pdf-export.js";
import { OPTICAL_BOUNDS, calculateOpticalFibrePhysics } from "./optical-fibre-physics.js";

export function createOpticalFibreExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    getActiveUserId,
    getStoredUserProfile,
    unlockBadge,
    isUserAuthenticated,
    openLoginModal,
    onChallengeCompleted
  } = callbacks;

  // Scientific Model State (initialized to valid Standard Step-Index Glass Fibre defaults)
  const state = {
    // Apparatus Setup & Interactive Hardware State (active by default for immediate exploration)
    powerSupplyOn: true,
    lightSourceActive: true,
    fibreInputConnected: true,
    fibreOutputMounted: true,
    screenAligned: true,

    // Optical & Laser Parameters (Phase 2)
    wavelengthNm: 650,
    laserPowerMw: 5.0,
    coreIndex: OPTICAL_BOUNDS.coreIndex.default,         // n1 = 1.50
    claddingIndex: OPTICAL_BOUNDS.claddingIndex.default, // n2 = 1.45
    externalIndex: OPTICAL_BOUNDS.externalIndex.default, // n0 = 1.00
    incidentAngleDeg: OPTICAL_BOUNDS.incidentAngleDeg.default, // theta_i = 15 deg
    distanceL: OPTICAL_BOUNDS.distanceL.default,         // L = 20 cm

    // Computed Waveguide Physics Result
    physics: null,
    trueNA: 0.38405728739,

    // Compatibility fields used by shared PhysiX HUD / Vectra AI Copilot / Challenges
    currentSpotDiameter: 0,
    currentCalculatedNA: 0,
    currentAcceptanceAngleDeg: 0,

    // Matching status against Concentric Target Screen rings
    matchedRing: null,
    isPerfectMatch: false,
    isNearMatch: false,

    // Playback Animation State
    simRunning: true,
    animProgress: 1.0, // 0..1 when replaying ray entrance -> propagation -> exit
    animPhase: 0,
    lastFrameTime: 0,
    benchRafId: null,

    // Recorded Observations
    observations: [],

    // Mystery Fibre Mode compatibility
    isMysteryMode: false,
    mysteryFibreId: "alpha",
    mysteryFibres: {
      alpha: { name: "Specimen Alpha (Silica Step-Index)", trueNA: 0.2425, core: 1.48, clad: 1.46 },
      beta: { name: "Specimen Beta (Standard Borosilicate)", trueNA: 0.3841, core: 1.50, clad: 1.45 },
      gamma: { name: "Specimen Gamma (High-Delta Fibre)", trueNA: 0.5422, core: 1.52, clad: 1.42 }
    },

    // Trainer Kit Compatibility Sub-State
    trainer: {
      voltage: 5.0,
      voltageIndex: 1,
      voltageSteps: [3.3, 5.0, 9.0, 12.0],
      waveform: "sine",
      freqKhz: 4700,
      freqIndex: 2,
      freqSteps: [100, 1000, 4700, 10000],
      freqLabels: ["100 kHz", "1.0 MHz", "4.7 MHz", "10.0 MHz"],
      amplitudeV: 3.2,
      ampIndex: 2,
      ampSteps: [1.0, 2.0, 3.2, 5.0],
      modulation: "am",
      scopeCh1: true,
      scopeCh2: true,
      scopeRunning: true,
      scopeGrid: true,
      scopeTimebase: 1.0,
      timeOffset: 0,
      wlIndex: 0,
      wlPresets: [650, 532, 450, 850, 1310, 1550]
    },

    // Mastery Challenges (preserving exact challenge IDs & badge IDs)
    challenges: {
      spotMatch: { completed: false, xp: 100, targetDiameter: 10.0 },
      rapidCalib: { completed: false, xp: 125, currentStep: 0, targetSteps: [10.0, 20.0, 30.0], timerSeconds: 40, timerInterval: null, isRunning: false },
      multiSweep: { completed: false, xp: 150, zones: { zone1: false, zone2: false, zone3: false } }
    }
  };

  let benchCanvas = null;
  let benchCtx = null;
  let screenCanvas = null;
  let screenCtx = null;

  const BENCH_LOGICAL_W = 800;
  const BENCH_LOGICAL_H = 380;
  const SCREEN_LOGICAL_W = 380;
  const SCREEN_LOGICAL_H = 240;

  // Calibrated Concentric Target Rings (cm) scaled cleanly for L = 5..100 cm
  const CONCENTRIC_RINGS = [10.0, 20.0, 30.0, 40.0, 50.0, 60.0];

  function isSetupComplete() {
    return (
      state.powerSupplyOn &&
      state.lightSourceActive &&
      state.fibreInputConnected &&
      state.fibreOutputMounted &&
      state.screenAligned
    );
  }

  function getEffectiveNA() {
    if (state.physics && state.physics.valid && state.physics.na !== null) {
      return state.physics.na;
    }
    return state.trueNA;
  }

  function getWavelengthPalette(wl) {
    if (wl < 490) {
      return {
        primaryHex: "#3b82f6",
        beamStart: "rgba(59, 130, 246, 0.72)",
        beamMid: "rgba(96, 165, 250, 0.38)",
        beamEnd: "rgba(37, 99, 235, 0.14)",
        spotCore: "#ffffff",
        spotMid: "rgba(96, 165, 250, 0.85)",
        spotOuter: "rgba(59, 130, 246, 0.35)",
        spotFalloff: "rgba(37, 99, 235, 0.0)",
        spotBorder: "#1d4ed8",
        ledHex: "#3b82f6"
      };
    }
    if (wl < 580) {
      return {
        primaryHex: "#10b981",
        beamStart: "rgba(16, 185, 129, 0.72)",
        beamMid: "rgba(52, 211, 153, 0.38)",
        beamEnd: "rgba(5, 150, 105, 0.14)",
        spotCore: "#ffffff",
        spotMid: "rgba(52, 211, 153, 0.85)",
        spotOuter: "rgba(16, 185, 129, 0.35)",
        spotFalloff: "rgba(5, 150, 105, 0.0)",
        spotBorder: "#047857",
        ledHex: "#10b981"
      };
    }
    return {
      primaryHex: "#ef4444",
      beamStart: "rgba(239, 68, 68, 0.72)",
      beamMid: "rgba(248, 113, 113, 0.38)",
      beamEnd: "rgba(220, 38, 38, 0.14)",
      spotCore: "#ffffff",
      spotMid: "rgba(248, 113, 113, 0.85)",
      spotOuter: "rgba(239, 68, 68, 0.35)",
      spotFalloff: "rgba(185, 28, 28, 0.0)",
      spotBorder: "#dc2626",
      ledHex: "#ef4444"
    };
  }

  function updateOpticalCalculations() {
    const phys = calculateOpticalFibrePhysics({
      coreIndex: state.coreIndex,
      claddingIndex: state.claddingIndex,
      externalIndex: state.externalIndex,
      incidentAngleDeg: state.incidentAngleDeg,
      distanceL: state.distanceL
    });
    state.physics = phys;

    if (!phys.valid) {
      state.currentCalculatedNA = 0;
      state.currentAcceptanceAngleDeg = 0;
      state.currentSpotDiameter = 0;
      state.matchedRing = null;
      state.isPerfectMatch = false;
      state.isNearMatch = false;
      return;
    }

    state.trueNA = phys.na;
    state.currentCalculatedNA = phys.na;
    state.currentAcceptanceAngleDeg = phys.acceptanceAngleValid && phys.acceptanceAngleDeg !== null
      ? phys.acceptanceAngleDeg
      : 0;

    if (!isSetupComplete()) {
      state.currentSpotDiameter = 0;
      state.matchedRing = null;
      state.isPerfectMatch = false;
      state.isNearMatch = false;
      return;
    }

    state.currentSpotDiameter = phys.spotDiameterCm ?? 0;

    // Match active emerging beam spot diameter against target rings (within 0.6 cm exact / 1.8 cm near)
    state.matchedRing = null;
    state.isPerfectMatch = false;
    state.isNearMatch = false;
    if (phys.accepted && state.currentSpotDiameter > 0) {
      for (const ring of CONCENTRIC_RINGS) {
        const diff = Math.abs(state.currentSpotDiameter - ring);
        if (diff <= 0.6) {
          state.matchedRing = ring;
          state.isPerfectMatch = true;
          break;
        } else if (diff <= 1.8) {
          state.matchedRing = ring;
          state.isNearMatch = true;
          break;
        }
      }
    }

    checkSpotMatchChallenge();
    checkRapidCalibrationChallenge();
  }

  // ==========================================
  // HIGH-DPI CANVAS RENDERING (WAVEGUIDE + TIR + ACCEPTANCE CONE + OUTPUT)
  // ==========================================
  function prepareCanvasDpi(canvas, ctx, logicalW, logicalH) {
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
      canvas.width = logicalW * dpr;
      canvas.height = logicalH * dpr;
    }
    ctx.resetTransform();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }

  function renderBenchCanvas() {
    if (!benchCtx || !benchCanvas) return;
    prepareCanvasDpi(benchCanvas, benchCtx, BENCH_LOGICAL_W, BENCH_LOGICAL_H);

    const ctx = benchCtx;
    const W = BENCH_LOGICAL_W;
    const H = BENCH_LOGICAL_H;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const phys = state.physics || calculateOpticalFibrePhysics(state);
    const palette = getWavelengthPalette(state.wavelengthNm);

    ctx.clearRect(0, 0, W, H);

    // 1. Clean Laboratory Background & Grid
    ctx.fillStyle = isLight ? "#FAF8FF" : "#0b1120";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = isLight ? "rgba(139, 112, 214, 0.11)" : "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 25) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 25) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }

    // Core geometry coordinates
    const axisY = 172;
    const fibreStartX = 228;
    const fibreEndX = 482;
    const coreHalfH = 26;
    const cladHalfH = 60;
    const railY = 330;
    const railStartX = fibreEndX;
    const railEndX = 768;

    // Subtle external-medium tint on input and output zones
    const extAlpha = Math.min(0.18, Math.max(0.03, (state.externalIndex - 1.0) * 0.34));
    ctx.fillStyle = isLight
      ? `rgba(14, 165, 233, ${extAlpha})`
      : `rgba(56, 189, 248, ${extAlpha * 0.9})`;
    ctx.fillRect(14, 24, fibreStartX - 14, railY - 40);
    ctx.fillRect(fibreEndX, 24, W - fibreEndX - 14, railY - 40);

    // Region headers / Medium badges
    const drawBadge = (x, y, text, bg, border, fg) => {
      ctx.font = "700 10.5px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(text).width;
      const bw = tw + 14;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, bw, 20, 6);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + 7, y + 10);
      ctx.textBaseline = "alphabetic";
    };

    const extLabel =
      Math.abs(state.externalIndex - 1.0) < 0.005 ? "Air" :
      Math.abs(state.externalIndex - 1.33) < 0.02 ? "Water" : "Medium";

    drawBadge(
      20, 14,
      `External ${extLabel}: n₀ = ${state.externalIndex.toFixed(2)}`,
      isLight ? "#FFFFFF" : "#111827",
      isLight ? "#DFD5FA" : "#334155",
      isLight ? "#4C3494" : "#bae6fd"
    );

    // 2. Optical Fibre Cutaway: Cladding (n2) & Core (n1)
    // Outer protective jacket rim
    ctx.fillStyle = isLight ? "#EDE7FF" : "#1e1b4b";
    ctx.fillRect(fibreStartX, axisY - cladHalfH - 5, fibreEndX - fibreStartX, (cladHalfH + 5) * 2);

    // Upper & Lower Cladding Layers (n2)
    const cladGrad = ctx.createLinearGradient(0, axisY - cladHalfH, 0, axisY + cladHalfH);
    if (isLight) {
      cladGrad.addColorStop(0, "#D8DDF0");
      cladGrad.addColorStop(0.5, "#C7CFE8");
      cladGrad.addColorStop(1, "#D8DDF0");
    } else {
      cladGrad.addColorStop(0, "#1e293b");
      cladGrad.addColorStop(0.5, "#334155");
      cladGrad.addColorStop(1, "#1e293b");
    }
    ctx.fillStyle = cladGrad;
    ctx.fillRect(fibreStartX, axisY - cladHalfH, fibreEndX - fibreStartX, cladHalfH * 2);

    // Inner Fibre Core Channel (n1)
    const coreGrad = ctx.createLinearGradient(0, axisY - coreHalfH, 0, axisY + coreHalfH);
    if (!phys.valid) {
      coreGrad.addColorStop(0, isLight ? "#FEE2E2" : "#450a0a");
      coreGrad.addColorStop(1, isLight ? "#FECACA" : "#7f1d1d");
    } else if (isLight) {
      coreGrad.addColorStop(0, "#FFFFFF");
      coreGrad.addColorStop(0.5, "#F5F3FF");
      coreGrad.addColorStop(1, "#FFFFFF");
    } else {
      coreGrad.addColorStop(0, "#0f172a");
      coreGrad.addColorStop(0.5, "#172554");
      coreGrad.addColorStop(1, "#0f172a");
    }
    ctx.fillStyle = coreGrad;
    ctx.fillRect(fibreStartX, axisY - coreHalfH, fibreEndX - fibreStartX, coreHalfH * 2);

    // Core-Cladding Boundary Lines
    ctx.strokeStyle = !phys.valid ? "#dc2626" : (isLight ? "#5E43AA" : "#38bdf8");
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fibreStartX, axisY - coreHalfH);
    ctx.lineTo(fibreEndX, axisY - coreHalfH);
    ctx.moveTo(fibreStartX, axisY + coreHalfH);
    ctx.lineTo(fibreEndX, axisY + coreHalfH);
    ctx.stroke();

    // Outer Cladding Boundary + Cleaved End Facets
    ctx.strokeStyle = isLight ? "#777386" : "#64748b";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(fibreStartX, axisY - cladHalfH, fibreEndX - fibreStartX, cladHalfH * 2);

    // Core & Cladding Labels
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = isLight ? "#242033" : "#e2e8f0";
    ctx.fillText(`Cladding (n₂ = ${state.claddingIndex.toFixed(2)})`, (fibreStartX + fibreEndX) / 2, axisY - cladHalfH + 16);
    ctx.fillStyle = isLight ? "#4C3494" : "#93c5fd";
    ctx.fillText(`Core (n₁ = ${state.coreIndex.toFixed(2)})`, (fibreStartX + fibreEndX) / 2, axisY + coreHalfH + 20);

    // 3. Central Optical Axis (extending from left laser zone through screen)
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = isLight ? "rgba(78, 73, 96, 0.45)" : "rgba(148, 163, 184, 0.4)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(26, axisY);
    ctx.lineTo(railEndX, axisY);
    ctx.stroke();
    ctx.restore();

    ctx.font = "600 9.5px 'Inter', sans-serif";
    ctx.fillStyle = isLight ? "#4E4960" : "#94a3b8";
    ctx.textAlign = "left";
    ctx.fillText("Optical Axis", 26, axisY - 6);

    // 4. Acceptance Cone Visualization at Fibre Entrance (x = fibreStartX)
    const coneLen = 172;
    if (phys.valid && phys.acceptanceAngleValid && phys.acceptanceAngleDeg !== null) {
      const alphaRad = (phys.acceptanceAngleDeg * Math.PI) / 180;
      const dxC = Math.cos(alphaRad) * coneLen;
      const dyC = Math.sin(alphaRad) * coneLen;

      // Shaded Acceptance Cone interior
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fibreStartX, axisY);
      ctx.lineTo(fibreStartX - dxC, axisY - dyC);
      ctx.lineTo(fibreStartX - dxC, axisY + dyC);
      ctx.closePath();
      ctx.fillStyle = isLight ? "rgba(139, 112, 214, 0.14)" : "rgba(168, 85, 247, 0.16)";
      ctx.fill();

      // Upper & Lower Acceptance Cone Boundary Rays
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = isLight ? "#6E50C3" : "#c084fc";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(fibreStartX, axisY);
      ctx.lineTo(fibreStartX - dxC, axisY - dyC);
      ctx.moveTo(fibreStartX, axisY);
      ctx.lineTo(fibreStartX - dxC, axisY + dyC);
      ctx.stroke();
      ctx.restore();

      // Acceptance Half-Angle Arc (bottom half so it never collides with top incident ray)
      const arcR = 54;
      ctx.beginPath();
      ctx.arc(fibreStartX, axisY, arcR, Math.PI - alphaRad, Math.PI, false);
      ctx.strokeStyle = isLight ? "#5E43AA" : "#c084fc";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.font = "700 10.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = isLight ? "#5E43AA" : "#e9d5ff";
      ctx.textAlign = "right";
      ctx.fillText(`θₐ = ${phys.acceptanceAngleDeg.toFixed(2)}°`, fibreStartX - 60, axisY + 26);

      ctx.font = "600 9.5px 'Inter', sans-serif";
      ctx.fillStyle = isLight ? "#5E43AA" : "#c084fc";
      ctx.textAlign = "left";
      ctx.fillText("Acceptance Boundary", Math.max(14, fibreStartX - dxC + 6), axisY + Math.min(dyC + 14, 134));
    }

    // 5. Movable Screen Carrier & Graduated cm Rail (5 to 100 cm)
    const minL = OPTICAL_BOUNDS.distanceL.min;
    const maxL = OPTICAL_BOUNDS.distanceL.max;
    const L = Math.max(minL, Math.min(maxL, state.distanceL));
    const usableRailW = railEndX - (railStartX + 18);
    const screenX = railStartX + 18 + ((L - minL) / (maxL - minL)) * usableRailW;

    // Steel bench rail below right zone
    ctx.fillStyle = isLight ? "#DFD5FA" : "#1e293b";
    ctx.fillRect(railStartX, railY, railEndX - railStartX + 8, 8);
    ctx.strokeStyle = isLight ? "#8B70D6" : "#475569";
    ctx.lineWidth = 1;
    ctx.strokeRect(railStartX, railY, railEndX - railStartX + 8, 8);

    // Rail Scale Ticks (5, 20, 40, 60, 80, 100 cm)
    [5, 20, 40, 60, 80, 100].forEach((cmMark) => {
      const tx = railStartX + 18 + ((cmMark - minL) / (maxL - minL)) * usableRailW;
      ctx.beginPath();
      ctx.moveTo(tx, railY);
      ctx.lineTo(tx, railY + 12);
      ctx.strokeStyle = isLight ? "#4E4960" : "#94a3b8";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = isLight ? "#4E4960" : "#cbd5e1";
      ctx.textAlign = "center";
      ctx.fillText(`${cmMark}cm`, tx, railY + 24);
    });

    // Screen Carrier & Frosted Detector Screen
    const screenH = 192;
    const screenTop = axisY - screenH / 2;
    ctx.fillStyle = isLight ? "#5E43AA" : "#1e3a8a";
    ctx.fillRect(screenX - 11, railY - 12, 22, 12);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(screenX - 4, screenTop, 8, screenH);
    ctx.strokeStyle = isLight ? "#5E43AA" : "#38bdf8";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(screenX - 4, screenTop, 8, screenH);

    // Screen Distance Dimension Line (L)
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = isLight ? "#5E43AA" : "#38bdf8";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fibreEndX, screenTop - 10);
    ctx.lineTo(screenX, screenTop - 10);
    ctx.stroke();
    ctx.restore();

    drawBadge(
      Math.max(fibreEndX + 8, (fibreEndX + screenX) / 2 - 42),
      screenTop - 32,
      `L = ${L.toFixed(1)} cm`,
      isLight ? "#FFFFFF" : "#0f172a",
      isLight ? "#8B70D6" : "#38bdf8",
      isLight ? "#5E43AA" : "#7dd3fc"
    );

    // 6. Ray Tracing & Light Propagation (Incident -> Core TIR -> Emerging Output Beam)
    const beamActive = isSetupComplete();
    const rayProgress = state.animProgress; // 0..1

    // Laser source pivot position at angle theta_i above horizontal optical axis
    const thetaIRad = (state.incidentAngleDeg * Math.PI) / 180;
    const launchDist = 158;
    const laserX = fibreStartX - Math.cos(thetaIRad) * launchDist;
    const laserY = axisY - Math.sin(thetaIRad) * launchDist;

    // Draw Incident Angle Arc & Laser Pointer Nozzle
    if (state.incidentAngleDeg > 0.5) {
      ctx.beginPath();
      ctx.arc(fibreStartX, axisY, 72, Math.PI, Math.PI + thetaIRad, false);
      ctx.strokeStyle = !phys.valid || !phys.accepted ? "#dc2626" : "#059669";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "700 10.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = !phys.valid || !phys.accepted ? "#dc2626" : "#047857";
      ctx.textAlign = "right";
      ctx.fillText(`θᵢ = ${state.incidentAngleDeg.toFixed(1)}°`, fibreStartX - 78, axisY - Math.sin(thetaIRad * 0.5) * 76 - 4);
    }

    // Laser Emitter Housing angled along theta_i
    ctx.save();
    ctx.translate(laserX, laserY);
    ctx.rotate(thetaIRad);
    ctx.fillStyle = isLight ? "#242033" : "#334155";
    ctx.beginPath();
    ctx.roundRect(-24, -8, 28, 16, 4);
    ctx.fill();
    ctx.strokeStyle = beamActive ? palette.primaryHex : "#64748b";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = beamActive ? palette.primaryHex : "#475569";
    ctx.fillRect(4, -3, 5, 6);
    ctx.restore();

    if (beamActive) {
      const incidentColor = !phys.valid || !phys.accepted ? "#ef4444" : palette.primaryHex;
      const seg1End = {
        x: laserX + (fibreStartX - laserX) * Math.min(1, rayProgress / 0.25),
        y: laserY + (axisY - laserY) * Math.min(1, rayProgress / 0.25)
      };

      // A) Incident Ray from Laser -> Fibre Entrance
      ctx.save();
      ctx.strokeStyle = incidentColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(laserX, laserY);
      ctx.lineTo(seg1End.x, seg1End.y);
      ctx.stroke();

      // Arrowhead along incident ray
      if (rayProgress >= 0.15) {
        const mx = (laserX + seg1End.x) / 2;
        const my = (laserY + seg1End.y) / 2;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(thetaIRad);
        ctx.fillStyle = incidentColor;
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // B) Propagation Inside Fibre Waveguide
      if (rayProgress > 0.25) {
        const corePropProgress = Math.min(1, (rayProgress - 0.25) / 0.45);

        if (!phys.valid) {
          // n1 <= n2: Ray refracts out without guidance
          const failAngle = Math.max(0.22, thetaIRad);
          const escapeX = fibreStartX + 75 * corePropProgress;
          const escapeY = axisY + Math.tan(failAngle) * (escapeX - fibreStartX);
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = "#dc2626";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(fibreStartX, axisY);
          ctx.lineTo(escapeX, escapeY);
          ctx.stroke();
          ctx.restore();

          drawBadge(
            fibreStartX + 34, axisY - 12,
            "Invalid Guidance: n₁ ≤ n₂ (No TIR)",
            "#FEF2F2", "#FCA5A5", "#B91C1C"
          );
        } else if (phys.externalReflectionOnly) {
          // External TIR reflection back from entry face
          const rx = fibreStartX - 70 * Math.cos(thetaIRad) * corePropProgress;
          const ry = axisY + 70 * Math.sin(thetaIRad) * corePropProgress;
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = "#dc2626";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(fibreStartX, axisY);
          ctx.lineTo(rx, ry);
          ctx.stroke();
          ctx.restore();
        } else if (!phys.accepted) {
          // REJECTED RAY: Refracts into core, strikes upper/lower wall < critical angle, leaks into cladding!
          const thetaCoreRad = (phys.thetaCoreDeg * Math.PI) / 180;
          // Use physical slope scaled nicely so steep wall strike lands clearly on first quarter of core
          const slopeInCore = Math.max(0.32, Math.tan(thetaCoreRad) * 1.65);
          const dxHit = coreHalfH / slopeInCore;
          const hitX = Math.min(fibreStartX + dxHit, fibreStartX + 95);
          const hitY = axisY + coreHalfH;

          // Refracted ray inside core up to boundary hit
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(fibreStartX, axisY);
          ctx.lineTo(hitX, hitY);
          ctx.stroke();

          // Normal dashed line at cladding breach point
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = isLight ? "#4E4960" : "#94a3b8";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(hitX, hitY - 18);
          ctx.lineTo(hitX, hitY + 26);
          ctx.stroke();
          ctx.restore();

          // Leaky Refracted Ray escaping through Cladding
          const leakRad = ((90 - (phys.claddingLeakAngleDeg || 45)) * Math.PI) / 180;
          const leakDx = 90 * corePropProgress;
          const leakDy = Math.tan(Math.max(0.18, leakRad)) * leakDx;
          ctx.save();
          const leakGrad = ctx.createLinearGradient(hitX, hitY, hitX + leakDx, hitY + leakDy);
          leakGrad.addColorStop(0, "#ef4444");
          leakGrad.addColorStop(1, "rgba(239, 68, 68, 0.08)");
          ctx.strokeStyle = leakGrad;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          ctx.moveTo(hitX, hitY);
          ctx.lineTo(hitX + leakDx, hitY + leakDy);
          ctx.stroke();
          ctx.restore();

          drawBadge(
            hitX + 8, hitY + 12,
            `TIR Failed (φ=${phys.wallIncidenceDeg.toFixed(1)}° < θc=${phys.criticalAngleDeg.toFixed(1)}°): Leaked`,
            "#FEF2F2", "#FCA5A5", "#B91C1C"
          );
        } else {
          // ACCEPTED RAY: Total Internal Reflection zig-zag propagation along Core (n1)
          const thetaCoreRad = (phys.thetaCoreDeg * Math.PI) / 180;
          const points = [{ x: fibreStartX, y: axisY }];
          if (thetaCoreRad < 0.008) {
            points.push({ x: fibreEndX, y: axisY });
          } else {
            // Physically proportional horizontal aspect for clear classroom waveguide bounce trace
            const slope = Math.tan(thetaCoreRad) * 2.15;
            let curX = fibreStartX;
            let curY = axisY;
            let dirY = 1; // Going downward after refraction from above-axis source
            let bounceCount = 0;

            while (curX < fibreEndX - 1 && bounceCount < 24) {
              const targetY = dirY > 0 ? axisY + coreHalfH : axisY - coreHalfH;
              const dyToWall = Math.abs(targetY - curY);
              const dxNeeded = dyToWall / Math.max(0.05, slope);
              if (curX + dxNeeded >= fibreEndX) {
                const remDx = fibreEndX - curX;
                curY += dirY * remDx * slope;
                curX = fibreEndX;
                points.push({ x: curX, y: curY });
                break;
              } else {
                curX += dxNeeded;
                curY = targetY;
                points.push({ x: curX, y: curY });
                dirY *= -1;
                bounceCount++;
              }
            }
          }

          // Compute total polyline length and draw animated slice up to corePropProgress
          let totalLen = 0;
          const segLens = [];
          for (let i = 1; i < points.length; i++) {
            const dl = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
            segLens.push(dl);
            totalLen += dl;
          }

          const drawLenTarget = totalLen * corePropProgress;
          let drawn = 0;
          ctx.save();
          ctx.strokeStyle = palette.primaryHex;
          ctx.lineWidth = 2.6;
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(points[0].x, points[0].y);
          for (let i = 1; i < points.length; i++) {
            const dl = segLens[i - 1];
            if (drawn + dl <= drawLenTarget) {
              ctx.lineTo(points[i].x, points[i].y);
              drawn += dl;
            } else {
              const f = (drawLenTarget - drawn) / Math.max(1e-6, dl);
              ctx.lineTo(
                points[i - 1].x + (points[i].x - points[i - 1].x) * f,
                points[i - 1].y + (points[i].y - points[i - 1].y) * f
              );
              break;
            }
          }
          ctx.stroke();

          // Highlight first TIR bounce point with boundary normal & critical angle note
          if (points.length >= 3 && corePropProgress > 0.3) {
            const bp = points[1];
            ctx.beginPath();
            ctx.arc(bp.x, bp.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = "#10b981";
            ctx.fill();

            ctx.setLineDash([2.5, 2.5]);
            ctx.strokeStyle = "#10b981";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bp.x, bp.y - 16);
            ctx.lineTo(bp.x, bp.y + 12);
            ctx.stroke();
            ctx.setLineDash([]);

            const tirText = `TIR (φ=${phys.wallIncidenceDeg.toFixed(1)}° ≥ θc)`;
            ctx.font = "700 9px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(tirText).width;
            const tx = Math.max(fibreStartX + 42, Math.min(bp.x + 14, fibreEndX - tw / 2 - 8));
            const ty = bp.y > axisY ? bp.y + 15 : bp.y - 15;
            ctx.fillStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(15,23,42,0.9)";
            ctx.fillRect(tx - tw / 2 - 4, ty - 7, tw + 8, 14);
            ctx.fillStyle = isLight ? "#047857" : "#34d399";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(tirText, tx, ty);
            ctx.textBaseline = "alphabetic";
          }

          // Animated moving photon pulses along guided core path
          if (state.simRunning && corePropProgress >= 0.99 && totalLen > 0) {
            const pulseCount = 4;
            for (let p = 0; p < pulseCount; p++) {
              const dTarget = (((state.animPhase * 0.65 + p / pulseCount) % 1) * totalLen);
              let acc = 0;
              for (let i = 1; i < points.length; i++) {
                const dl = segLens[i - 1];
                if (acc + dl >= dTarget) {
                  const t = (dTarget - acc) / Math.max(1e-6, dl);
                  const px = points[i - 1].x + (points[i].x - points[i - 1].x) * t;
                  const py = points[i - 1].y + (points[i].y - points[i - 1].y) * t;
                  ctx.beginPath();
                  ctx.arc(px, py, 3.2, 0, Math.PI * 2);
                  ctx.fillStyle = "#ffffff";
                  ctx.fill();
                  ctx.strokeStyle = palette.primaryHex;
                  ctx.lineWidth = 1.5;
                  ctx.stroke();
                  break;
                }
                acc += dl;
              }
            }
          }
          ctx.restore();

          // C) Emerging Output Beam Expanding Toward Screen (when accepted)
          if (rayProgress > 0.7) {
            const exitFrac = Math.min(1, (rayProgress - 0.7) / 0.3);
            const propDistPx = (screenX - 4 - fibreEndX) * exitFrac;

            // Fixed visual radial scale: 1 cm radius = 1.45 px (caps gently at screen edge while reporting exact values)
            const pxPerCmRadius = 1.45;
            const fullSpotHalfPx = Math.min(screenH / 2 - 4, Math.max(3, (phys.spotRadiusCm || 0) * pxPerCmRadius));
            const curHalfPx = fullSpotHalfPx * exitFrac;

            // Subtle outer dashed max Acceptance Cone envelope (theta_a) if valid
            if (phys.acceptanceAngleValid && phys.coneSpotRadiusCm !== null) {
              const coneHalfPx = Math.min(screenH / 2 - 2, phys.coneSpotRadiusCm * pxPerCmRadius) * exitFrac;
              ctx.save();
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = isLight ? "rgba(110, 80, 195, 0.5)" : "rgba(192, 132, 252, 0.45)";
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(fibreEndX, axisY);
              ctx.lineTo(fibreEndX + propDistPx, axisY - coneHalfPx);
              ctx.moveTo(fibreEndX, axisY);
              ctx.lineTo(fibreEndX + propDistPx, axisY + coneHalfPx);
              ctx.stroke();
              ctx.restore();
            }

            // Active Volumetric Emerging Beam Cone
            const beamGrad = ctx.createLinearGradient(fibreEndX, axisY, fibreEndX + propDistPx, axisY);
            beamGrad.addColorStop(0, palette.beamStart);
            beamGrad.addColorStop(0.5, palette.beamMid);
            beamGrad.addColorStop(1, palette.beamEnd);

            ctx.beginPath();
            ctx.moveTo(fibreEndX, axisY - 2);
            ctx.lineTo(fibreEndX + propDistPx, axisY - curHalfPx);
            ctx.lineTo(fibreEndX + propDistPx, axisY + curHalfPx);
            ctx.lineTo(fibreEndX, axisY + 2);
            ctx.closePath();
            ctx.fillStyle = beamGrad;
            ctx.fill();

            // Upper & lower output boundary rays
            ctx.strokeStyle = palette.primaryHex;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(fibreEndX, axisY);
            ctx.lineTo(fibreEndX + propDistPx, axisY - curHalfPx);
            ctx.moveTo(fibreEndX, axisY);
            ctx.lineTo(fibreEndX + propDistPx, axisY + curHalfPx);
            ctx.stroke();

            // Illuminated spot bar on the projection screen
            if (exitFrac > 0.95) {
              ctx.strokeStyle = palette.primaryHex;
              ctx.lineWidth = 4.5;
              ctx.beginPath();
              ctx.moveTo(screenX - 4, axisY - fullSpotHalfPx);
              ctx.lineTo(screenX - 4, axisY + fullSpotHalfPx);
              ctx.stroke();

              // Output Spot Diameter annotation
              drawBadge(
                Math.min(W - 125, screenX - 46),
                axisY + screenH / 2 + 8,
                `D = ${phys.spotDiameterCm.toFixed(2)} cm`,
                isLight ? "#FFFFFF" : "#0f172a",
                palette.primaryHex,
                isLight ? "#242033" : "#f8fafc"
              );
            }
          }
        }
      }
    }
  }

  function renderScreenCanvas() {
    if (!screenCtx || !screenCanvas) return;
    prepareCanvasDpi(screenCanvas, screenCtx, SCREEN_LOGICAL_W, SCREEN_LOGICAL_H);

    const ctx = screenCtx;
    const width = SCREEN_LOGICAL_W;
    const height = SCREEN_LOGICAL_H;
    const cx = width / 2;
    const cy = height / 2;
    const phys = state.physics || calculateOpticalFibrePhysics(state);
    const palette = getWavelengthPalette(state.wavelengthNm);
    const isLight = document.documentElement.getAttribute("data-theme") === "light";

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = isLight ? "#FAF8FF" : "#0a0f1d";
    ctx.fillRect(0, 0, width, height);

    const screenRadius = Math.min(width, height) * 0.43;
    ctx.beginPath();
    ctx.arc(cx, cy, screenRadius, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = isLight ? "#8B70D6" : "#334155";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Auto-scale diameter cleanly so spots from 10cm up to 90cm+ are proportionally represented
    const activeDiam = phys.valid && phys.accepted ? (phys.spotDiameterCm || 0) : 0;
    const scaleMaxDiamCm = activeDiam > 60 ? Math.ceil(activeDiam / 20) * 20 : 60;
    const ringsToDraw = scaleMaxDiamCm > 60
      ? [20, 40, 60, 80, scaleMaxDiamCm]
      : CONCENTRIC_RINGS;
    const pxPerCmOnScreen = (screenRadius * 0.9) / (scaleMaxDiamCm / 2);

    // Crosshairs
    ctx.beginPath();
    ctx.strokeStyle = isLight ? "rgba(139, 112, 214, 0.28)" : "rgba(30, 41, 59, 0.4)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.moveTo(cx - screenRadius, cy);
    ctx.lineTo(cx + screenRadius, cy);
    ctx.moveTo(cx, cy - screenRadius);
    ctx.lineTo(cx, cy + screenRadius);
    ctx.stroke();
    ctx.setLineDash([]);

    // Concentric Rings
    ringsToDraw.forEach((diameterCm, idx) => {
      const radiusPx = (diameterCm / 2) * pxPerCmOnScreen;
      const isMatched = state.matchedRing === diameterCm && state.isPerfectMatch;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.strokeStyle = isMatched ? "#059669" : (isLight ? "rgba(139, 112, 214, 0.45)" : "rgba(56, 189, 248, 0.45)");
      ctx.lineWidth = isMatched ? 2.5 : 1.1;
      ctx.stroke();

      if (idx % 2 === 1 || diameterCm === scaleMaxDiamCm) {
        ctx.font = "600 9px 'JetBrains Mono', monospace";
        ctx.fillStyle = isMatched ? "#047857" : "#4E4960";
        ctx.textAlign = "left";
        ctx.fillText(`${diameterCm}cm`, cx + radiusPx * 0.72 + 2, cy - radiusPx * 0.68);
      }
    });

    // Emerging Output Spot & Max Acceptance Cone Dashed Reference
    if (isSetupComplete() && phys.valid && phys.accepted && activeDiam > 0) {
      const spotRadiusPx = (activeDiam / 2) * pxPerCmOnScreen;
      const spotGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, spotRadiusPx));
      spotGrad.addColorStop(0, palette.spotCore);
      spotGrad.addColorStop(0.35, palette.spotMid);
      spotGrad.addColorStop(0.75, palette.spotOuter);
      spotGrad.addColorStop(1, palette.spotFalloff);

      ctx.beginPath();
      ctx.arc(cx, cy, spotRadiusPx, 0, Math.PI * 2);
      ctx.fillStyle = spotGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, spotRadiusPx, 0, Math.PI * 2);
      ctx.strokeStyle = palette.spotBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (phys.acceptanceAngleValid && phys.coneSpotDiameterCm) {
        const coneRadPx = Math.min(screenRadius, (phys.coneSpotDiameterCm / 2) * pxPerCmOnScreen);
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, coneRadPx, 0, Math.PI * 2);
        ctx.strokeStyle = "#6E50C3";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const cardW = 210;
      const cardH = 44;
      ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(15, 23, 42, 0.94)";
      ctx.beginPath();
      ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 8);
      ctx.fill();
      ctx.strokeStyle = !phys.valid || (beamRejected(phys) && isSetupComplete()) ? "#fca5a5" : "#d7c9fa";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isLight ? "#242033" : "#f8fafc";
      ctx.font = "bold 11px 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const msg1 = !phys.valid ? "INVALID INDICES (n₁ ≤ n₂)" : (!isSetupComplete() ? "APPARATUS STANDBY" : (!phys.accepted ? "RAY REJECTED (NO TIR)" : "AXIAL RAY (θᵢ = 0°)"));
      const msg2 = !phys.valid ? "Set Core n₁ > Cladding n₂" : (!isSetupComplete() ? "Click ▶ Start or Auto Setup" : (!phys.accepted ? "Reduce θᵢ ≤ θₐ for output spot" : "Spot center D = 0.00 cm"));
      ctx.fillText(msg1, cx, cy - 8);
      ctx.fillStyle = isLight ? "#4E4960" : "#94a3b8";
      ctx.font = "600 10px 'Inter', sans-serif";
      ctx.fillText(msg2, cx, cy + 10);
      ctx.textBaseline = "alphabetic";
    }
  }

  function beamRejected(phys) {
    return phys && phys.valid && !phys.accepted;
  }

  function renderAll() {
    updateOpticalCalculations();
    renderBenchCanvas();
    renderScreenCanvas();
    updateDomHud();
    renderChallengesDom();
    ensureAnimationLoop();
  }

  function ensureAnimationLoop() {
    const prefersReduced = typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const shouldAnimate = state.simRunning && isSetupComplete() && (!prefersReduced || state.animProgress < 1);

    if (!shouldAnimate) {
      if (state.benchRafId) {
        cancelAnimationFrame(state.benchRafId);
        state.benchRafId = null;
      }
      return;
    }

    if (state.benchRafId) return;

    state.lastFrameTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
      state.lastFrameTime = now;

      if (state.animProgress < 1) {
        state.animProgress = Math.min(1, state.animProgress + dt * 0.85);
      } else {
        state.animPhase = (state.animPhase + dt) % 10;
      }

      renderBenchCanvas();

      if (state.simRunning && isSetupComplete()) {
        state.benchRafId = requestAnimationFrame(tick);
      } else {
        state.benchRafId = null;
      }
    };
    state.benchRafId = requestAnimationFrame(tick);
  }

  // ==========================================
  // DOM SYNC: INPUTS, VALIDATION, DASHBOARD & LIVE CALCULATIONS
  // ==========================================
  function syncInputPair(sliderId, inputId, val, decimals) {
    const sl = document.getElementById(sliderId);
    const ni = document.getElementById(inputId);
    if (sl && document.activeElement !== sl) {
      sl.value = String(val);
    }
    if (ni && document.activeElement !== ni) {
      ni.value = decimals !== undefined ? val.toFixed(decimals) : String(val);
    }
  }

  function updateDomHud() {
    const phys = state.physics || calculateOpticalFibrePhysics(state);

    // Sync sliders & numeric inputs
    syncInputPair("of-slider-n1", "of-input-n1", state.coreIndex, 2);
    syncInputPair("of-slider-n2", "of-input-n2", state.claddingIndex, 2);
    syncInputPair("of-slider-n0", "of-input-n0", state.externalIndex, 2);
    syncInputPair("of-slider-theta-i", "of-input-theta-i", state.incidentAngleDeg, 1);
    syncInputPair("of-slider-distance", "of-input-distance", state.distanceL, 1);

    const elDistLbl = document.getElementById("of-distance-val");
    if (elDistLbl) elDistLbl.textContent = `${state.distanceL.toFixed(1)} cm`;

    // Sync external medium quick buttons
    document.querySelectorAll(".of-medium-btn").forEach((b) => {
      const v = Number(b.getAttribute("data-n0"));
      b.classList.toggle("active", Math.abs(v - state.externalIndex) < 0.005);
    });

    // Sync distance quick buttons
    document.querySelectorAll(".of-preset-btn").forEach((b) => {
      const v = Number(b.getAttribute("data-dist"));
      b.classList.toggle("active", Math.abs(v - state.distanceL) < 0.05);
    });

    // Validation banner
    const valBanner = document.getElementById("of-validation-banner");
    if (valBanner) {
      const msgs = [...phys.errors, ...phys.warnings];
      if (msgs.length > 0) {
        valBanner.classList.remove("hidden");
        valBanner.classList.toggle("is-error", phys.errors.length > 0);
        valBanner.classList.toggle("is-warning", phys.errors.length === 0 && phys.warnings.length > 0);
        valBanner.innerHTML = msgs.map((m) => `<div>${m}</div>`).join("");
      } else {
        valBanner.classList.add("hidden");
        valBanner.innerHTML = "";
      }
    }

    // Playback bar status & button states
    const elPlayStatus = document.getElementById("of-sim-play-status");
    const btnStart = document.getElementById("of-btn-sim-start");
    const btnPause = document.getElementById("of-btn-sim-pause");
    if (elPlayStatus) {
      if (!phys.valid) {
        elPlayStatus.textContent = "Invalid Indices";
        elPlayStatus.className = "of-play-status-pill is-error";
      } else if (!isSetupComplete()) {
        elPlayStatus.textContent = "Standby";
        elPlayStatus.className = "of-play-status-pill is-paused";
      } else if (state.simRunning) {
        elPlayStatus.textContent = "Beam Running";
        elPlayStatus.className = "of-play-status-pill is-running";
      } else {
        elPlayStatus.textContent = "Paused";
        elPlayStatus.className = "of-play-status-pill is-paused";
      }
    }
    btnStart?.classList.toggle("active", state.simRunning && isSetupComplete());
    btnPause?.classList.toggle("active", !state.simRunning);

    // Light Acceptance & TIR status strip
    const accEl = document.getElementById("of-status-acceptance");
    const accValEl = document.getElementById("of-status-acceptance-val");
    const tirEl = document.getElementById("of-status-tir");
    const tirValEl = document.getElementById("of-status-tir-val");

    if (accValEl) accValEl.textContent = phys.acceptanceStatus;
    if (accEl) {
      accEl.classList.toggle("is-ok", phys.valid && phys.accepted);
      accEl.classList.toggle("is-bad", !phys.valid || !phys.accepted);
    }
    if (tirValEl) tirValEl.textContent = phys.tirStatus;
    if (tirEl) {
      tirEl.classList.toggle("is-ok", phys.valid && phys.tirOccurs);
      tirEl.classList.toggle("is-bad", !phys.valid || !phys.tirOccurs);
    }

    // Primary 5 Measurements Dashboard
    const elNa = document.getElementById("of-hud-na");
    const elAngle = document.getElementById("of-hud-angle");
    const elCone = document.getElementById("of-hud-cone");
    const elCrit = document.getElementById("of-hud-critical");
    const elSpot = document.getElementById("of-hud-spot");
    const elSpotSub = document.getElementById("of-hud-spot-sub");

    if (!phys.valid) {
      if (elNa) elNa.textContent = "Invalid";
      if (elAngle) elAngle.textContent = "--";
      if (elCone) elCone.textContent = "--";
      if (elCrit) elCrit.textContent = "--";
      if (elSpot) elSpot.textContent = "--";
      if (elSpotSub) elSpotSub.textContent = "Requires n₁ > n₂";
    } else {
      if (elNa) elNa.textContent = phys.na.toFixed(4);
      if (elAngle) {
        elAngle.textContent = phys.acceptanceAngleValid
          ? `${phys.acceptanceAngleDeg.toFixed(2)}°`
          : "N/A (NA/n₀ > 1)";
      }
      if (elCone) {
        elCone.textContent = phys.acceptanceAngleValid
          ? `${phys.acceptanceConeDeg.toFixed(2)}°`
          : "N/A";
      }
      if (elCrit) elCrit.textContent = `${phys.criticalAngleDeg.toFixed(2)}°`;
      if (elSpot) {
        if (!isSetupComplete()) elSpot.textContent = "0.00 cm";
        else if (!phys.accepted) elSpot.textContent = "0.00 cm";
        else elSpot.textContent = `${phys.spotDiameterCm.toFixed(2)} cm`;
      }
      if (elSpotSub) {
        elSpotSub.textContent = phys.accepted
          ? `r = ${(phys.spotRadiusCm || 0).toFixed(2)} cm at θ_out = ${(phys.outputAngleDeg || 0).toFixed(2)}°`
          : "Ray rejected — no guided output spot";
      }
    }

    // Secondary diagnostic strip
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt("of-readout-n1", state.coreIndex.toFixed(3));
    setTxt("of-readout-n2", state.claddingIndex.toFixed(3));
    setTxt("of-readout-n0", state.externalIndex.toFixed(3));
    setTxt("of-readout-theta-i", `${state.incidentAngleDeg.toFixed(1)}°`);
    setTxt("of-readout-theta-core", phys.valid && phys.thetaCoreDeg !== null ? `${phys.thetaCoreDeg.toFixed(2)}°` : "--");
    setTxt("of-readout-theta-out", phys.valid && phys.accepted && phys.outputAngleDeg !== null ? `${phys.outputAngleDeg.toFixed(2)}°` : "--");
    setTxt("of-hud-distance", `${state.distanceL.toFixed(1)} cm`);
    setTxt("of-readout-cone-diam", phys.valid && phys.coneSpotDiameterCm !== null ? `${phys.coneSpotDiameterCm.toFixed(2)} cm` : "N/A");
    setTxt("of-benchmark-na", phys.valid ? phys.na.toFixed(4) : "--");

    // Top right match / summary badge
    const elStatusBadge = document.getElementById("of-match-badge");
    if (elStatusBadge) {
      if (!phys.valid) {
        elStatusBadge.className = "of-status-pill pill-warning";
        elStatusBadge.textContent = "Invalid Indices (n₁ ≤ n₂)";
      } else if (!isSetupComplete()) {
        elStatusBadge.className = "of-status-pill pill-warning";
        elStatusBadge.textContent = "Trainer Standby";
      } else if (!phys.accepted) {
        elStatusBadge.className = "of-status-pill pill-warning";
        elStatusBadge.textContent = "Ray Rejected (TIR Failed)";
      } else if (state.isPerfectMatch) {
        elStatusBadge.className = "of-status-pill pill-perfect";
        elStatusBadge.textContent = `Spot Match (${state.matchedRing.toFixed(0)} cm Ring)`;
      } else {
        elStatusBadge.className = "of-status-pill pill-normal";
        elStatusBadge.textContent = `NA = ${phys.na.toFixed(4)} • Guided`;
      }
    }

    // Live Calculation Breakdown in Section 8
    const elCalcPre = document.getElementById("of-live-calc-breakdown");
    const elResSummary = document.getElementById("of-live-result-summary");
    if (elCalcPre) {
      if (!phys.valid) {
        elCalcPre.textContent = `Validation Error:\n${phys.errors.join("\n")}`;
      } else {
        const naLine = `1. NA = sqrt(${state.coreIndex.toFixed(3)}² - ${state.claddingIndex.toFixed(3)}²) = ${phys.na.toFixed(4)}`;
        const accLine = phys.acceptanceAngleValid
          ? `2. Acceptance Angle θₐ = sin⁻¹(${phys.na.toFixed(4)} / ${state.externalIndex.toFixed(3)}) = ${phys.acceptanceAngleDeg.toFixed(2)}°  (Cone 2θₐ = ${phys.acceptanceConeDeg.toFixed(2)}°)`
          : `2. Acceptance Angle: NA / n₀ = ${(phys.na / state.externalIndex).toFixed(4)} > 1 (Undefined upper arcsin cutoff)`;
        const critLine = `3. Critical Angle θc = sin⁻¹(${state.claddingIndex.toFixed(3)} / ${state.coreIndex.toFixed(3)}) = ${phys.criticalAngleDeg.toFixed(2)}°`;
        const tirLine = phys.thetaCoreDeg !== null
          ? `4. Core Angle θ_core = sin⁻¹((${state.externalIndex.toFixed(2)}/${state.coreIndex.toFixed(2)})·sin ${state.incidentAngleDeg.toFixed(1)}°) = ${phys.thetaCoreDeg.toFixed(2)}°  |  Wall φ = ${phys.wallIncidenceDeg.toFixed(2)}° ${phys.tirOccurs ? "≥" : "<"} θc`
          : `4. Entrance reflection (n₀ sin θᵢ ≥ n₁)`;
        const spotLine = phys.accepted && phys.outputAngleDeg !== null
          ? `5. Output Spot (L = ${state.distanceL.toFixed(1)} cm): θ_out = ${phys.outputAngleDeg.toFixed(2)}°, r = ${phys.spotRadiusCm.toFixed(2)} cm, D = ${phys.spotDiameterCm.toFixed(2)} cm`
          : `5. Output Spot: No guided ray at screen (TIR failed). Max Cone Diameter D(θₐ) = ${phys.coneSpotDiameterCm !== null ? phys.coneSpotDiameterCm.toFixed(2) + " cm" : "N/A"}`;
        elCalcPre.textContent = [naLine, accLine, critLine, tirLine, spotLine].join("\n");
      }
    }
    if (elResSummary && phys.valid) {
      elResSummary.textContent = phys.acceptanceAngleValid
        ? `For n₁ = ${state.coreIndex.toFixed(2)}, n₂ = ${state.claddingIndex.toFixed(2)}, n₀ = ${state.externalIndex.toFixed(2)}: NA = ${phys.na.toFixed(4)}, θₐ = ${phys.acceptanceAngleDeg.toFixed(2)}°, 2θₐ = ${phys.acceptanceConeDeg.toFixed(2)}°, θc = ${phys.criticalAngleDeg.toFixed(2)}°, and at L = ${state.distanceL.toFixed(1)} cm with θᵢ = ${state.incidentAngleDeg.toFixed(1)}°, Output Spot Diameter D = ${phys.spotDiameterCm.toFixed(2)} cm.`
        : `For n₁ = ${state.coreIndex.toFixed(2)}, n₂ = ${state.claddingIndex.toFixed(2)}, n₀ = ${state.externalIndex.toFixed(2)}: NA = ${phys.na.toFixed(4)}, θc = ${phys.criticalAngleDeg.toFixed(2)}° (NA/n₀ > 1).`;
    }

    updateHardwareSwitchesDom();
    updateProcedureRibbonDom();
  }

  // ==========================================
  // REALISTIC TRAINER KIT HARDWARE HOOKS
  // ==========================================
  function playClickAudio(type = "click") {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const actx = new AudioCtx();
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = type === "warning" ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(type === "power-on" ? 520 : type === "warning" ? 210 : 660, actx.currentTime);
      gain.gain.setValueAtTime(0.05, actx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(actx.destination);
      osc.start();
      osc.stop(actx.currentTime + 0.07);
    } catch { }
  }

  function updateFiberCableGeometry(mode = "both") {
    const svg = document.getElementById("of-fiber-cable-svg");
    const chassis = document.querySelector(".kit-chassis");
    const emitterEl = document.querySelector("#of-btn-cable-toggle .emitter-aperture") || document.getElementById("of-btn-cable-toggle");
    const clampEl = document.querySelector("#of-btn-jig-toggle .clamp-groove") || document.getElementById("of-btn-jig-toggle");
    const receiverEl = document.querySelector("#of-btn-sensor-toggle .receiver-aperture") || document.getElementById("of-btn-sensor-toggle");
    if (!svg || !chassis || !emitterEl || !clampEl || !receiverEl) return;

    const cRect = chassis.getBoundingClientRect();
    if (!cRect.width || !cRect.height) return;
    svg.setAttribute("viewBox", `0 0 ${cRect.width} ${cRect.height}`);

    const centerOf = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - cRect.left + r.width / 2, y: r.top - cRect.top + r.height / 2 };
    };

    const pEmit = centerOf(emitterEl);
    const pClamp = centerOf(clampEl);
    const pRecv = centerOf(receiverEl);

    if (mode === "both" || mode === "seg1") {
      const sag1Y = Math.max(pEmit.y, pClamp.y) + 46;
      const d1 = `M ${pEmit.x.toFixed(1)} ${pEmit.y.toFixed(1)} C ${pEmit.x.toFixed(1)} ${sag1Y.toFixed(1)}, ${pClamp.x.toFixed(1)} ${sag1Y.toFixed(1)}, ${pClamp.x.toFixed(1)} ${pClamp.y.toFixed(1)}`;
      ["of-seg1-shadow", "of-seg1-glow", "of-seg1-core"].forEach((id) => {
        document.getElementById(id)?.setAttribute("d", d1);
      });
      const tip = document.getElementById("of-seg1-tip");
      if (tip) {
        tip.setAttribute("cx", pClamp.x.toFixed(1));
        tip.setAttribute("cy", pClamp.y.toFixed(1));
      }
      const lbl = document.getElementById("of-cable-text-label");
      if (lbl) {
        lbl.style.left = `${((pEmit.x + pClamp.x) / 2).toFixed(0)}px`;
        lbl.style.top = `${(cRect.height - 26).toFixed(0)}px`;
      }
    }

    if (mode === "both" || mode === "seg2") {
      const sag2Y = Math.max(pClamp.y, pRecv.y) + 42;
      const d2 = `M ${pClamp.x.toFixed(1)} ${pClamp.y.toFixed(1)} C ${pClamp.x.toFixed(1)} ${sag2Y.toFixed(1)}, ${pRecv.x.toFixed(1)} ${sag2Y.toFixed(1)}, ${pRecv.x.toFixed(1)} ${pRecv.y.toFixed(1)}`;
      ["of-seg2-shadow", "of-seg2-glow", "of-seg2-core"].forEach((id) => {
        document.getElementById(id)?.setAttribute("d", d2);
      });
    }
  }

  function updateHardwareSwitchesDom() {
    const pwrBtn = document.getElementById("of-btn-power-switch");
    const pwrState = document.getElementById("of-state-power");
    const pwrLed = document.getElementById("of-led-power");
    const lsrBtn = document.getElementById("of-btn-laser-switch");
    const lsrState = document.getElementById("of-state-laser");
    const lsrLed = document.getElementById("of-led-laser");
    const hazardSign = document.getElementById("of-hazard-sign");
    const cableBtn = document.getElementById("of-btn-cable-toggle");
    const cableState = document.getElementById("of-state-cable");
    const jigBtn = document.getElementById("of-btn-jig-toggle");
    const jigState = document.getElementById("of-state-jig");

    pwrBtn?.classList.toggle("active", state.powerSupplyOn);
    if (pwrState) pwrState.textContent = state.powerSupplyOn ? "ON" : "OFF";
    pwrLed?.classList.toggle("active", state.powerSupplyOn);

    const isLaserActive = state.lightSourceActive && state.powerSupplyOn;
    lsrBtn?.classList.toggle("active", isLaserActive);
    lsrBtn?.classList.toggle("active-laser-glow", isLaserActive);
    if (lsrState) lsrState.textContent = state.lightSourceActive ? "ON" : "OFF";
    lsrLed?.classList.toggle("active", isLaserActive);
    hazardSign?.classList.toggle("active-hazard", isLaserActive);

    const kitChassis = document.querySelector(".kit-chassis");
    if (kitChassis) {
      kitChassis.classList.toggle("cable-emitter-connected", Boolean(state.fibreInputConnected));
      kitChassis.classList.toggle("cable-receiver-connected", Boolean(state.fibreOutputMounted));
      kitChassis.classList.toggle("laser-on", Boolean(isLaserActive && state.fibreInputConnected));
      kitChassis.classList.toggle("laser-active-chassis", Boolean(isLaserActive));
      kitChassis.classList.toggle("cable-unplugged", !state.fibreInputConnected);
    }
    document.querySelector(".jig-clamp-assembly")?.classList.toggle("clamped", Boolean(state.fibreOutputMounted));

    if (cableBtn) {
      cableBtn.classList.toggle("laser-glowing", Boolean(isLaserActive && state.fibreInputConnected));
      cableBtn.classList.toggle("wl-blue", isLaserActive && state.wavelengthNm < 490);
      cableBtn.classList.toggle("wl-green", isLaserActive && state.wavelengthNm >= 490 && state.wavelengthNm < 580);
    }
    if (cableState) cableState.textContent = state.fibreInputConnected ? "Coupled" : "Unplugged";
    jigBtn?.classList.toggle("active", state.fibreOutputMounted);
    if (jigState) jigState.textContent = state.fibreOutputMounted ? "Locked" : "Unlocked";

    document.querySelectorAll(".of-wl-chip").forEach((chip) => {
      chip.classList.toggle("active", Number(chip.getAttribute("data-wl")) === state.wavelengthNm);
    });

    updateFiberCableGeometry();
  }

  function updateProcedureRibbonDom() {
    const step1 = document.getElementById("of-step-indicator-1");
    const step2 = document.getElementById("of-step-indicator-2");
    const step3 = document.getElementById("of-step-indicator-3");
    const step4 = document.getElementById("of-step-indicator-4");

    if (step1) step1.className = state.powerSupplyOn ? "of-proc-step step-done" : "of-proc-step step-current";
    if (step2) step2.className = state.lightSourceActive ? "of-proc-step step-done" : (state.powerSupplyOn ? "of-proc-step step-current" : "of-proc-step");
    if (step3) step3.className = state.fibreInputConnected ? "of-proc-step step-done" : (state.lightSourceActive ? "of-proc-step step-current" : "of-proc-step");
    if (step4) step4.className = state.fibreOutputMounted ? "of-proc-step step-done" : (state.fibreInputConnected ? "of-proc-step step-current" : "of-proc-step");
  }

  // ==========================================
  // LIVE OBSERVATION LOGBOOK & EXPORTS (PHASE 6)
  // ==========================================
  function recordObservation() {
    const phys = state.physics || calculateOpticalFibrePhysics(state);
    if (!phys.valid) {
      showToast?.("Cannot record invalid refractive index configuration (n₁ must exceed n₂).");
      return;
    }
    if (!isSetupComplete()) {
      showToast?.("Please power ON the Optical Trainer apparatus before adding observations.");
      return;
    }

    const now = new Date();
    const obsEntry = {
      id: Date.now(),
      reading: state.observations.length + 1,
      n1: Number(state.coreIndex.toFixed(3)),
      n2: Number(state.claddingIndex.toFixed(3)),
      n0: Number(state.externalIndex.toFixed(3)),
      thetaI: Number(state.incidentAngleDeg.toFixed(1)),
      na: Number(phys.na.toFixed(4)),
      theta: phys.acceptanceAngleValid ? Number(phys.acceptanceAngleDeg.toFixed(2)) : null,
      thetaC: Number(phys.criticalAngleDeg.toFixed(2)),
      L: Number(state.distanceL.toFixed(1)),
      W: Number((phys.spotDiameterCm || 0).toFixed(2)),
      accepted: phys.accepted,
      wavelength: state.wavelengthNm,
      time: now.toTimeString().split(" ")[0]
    };

    state.observations.push(obsEntry);
    saveObservationsToStorage();
    renderObservationsDom();
    checkMultiSweepChallenge();

    showToast?.(`Trial #${obsEntry.reading} Recorded: NA = ${obsEntry.na.toFixed(4)}, D = ${obsEntry.W.toFixed(2)} cm`);

    api.addObservation(getActiveUserId(), {
      experiment: "Optical Fibre NA",
      ...obsEntry
    }).catch(() => { });

    if (onExperimentRecorded) {
      onExperimentRecorded("optical", {
        experimentName: "Determination of Numerical Aperture of an Optical Fibre",
        completed: true,
        score: Number((obsEntry.na * 100).toFixed(1)),
        xpEarned: 20
      });
    }
  }

  function clearObservations() {
    if (
      document.body.classList.contains("sim-mode-active") &&
      !window.confirm("Clear all recorded Optical Fibre observations? This cannot be undone.")
    ) return;

    state.observations = [];
    saveObservationsToStorage();
    renderObservationsDom();
    checkMultiSweepChallenge();
    showToast?.("Optical fibre observation table cleared.");
  }

  function saveObservationsToStorage() {
    try {
      localStorage.setItem("physix_of_observations", JSON.stringify(state.observations));
    } catch { }
  }

  function loadObservationsFromStorage() {
    try {
      const saved = localStorage.getItem("physix_of_observations");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) state.observations = parsed;
        checkMultiSweepChallenge();
      }
    } catch { }
  }

  function renderObservationsDom() {
    const tbody = document.getElementById("of-obs-tbody");
    const emptyState = document.getElementById("of-obs-empty");
    const table = document.getElementById("of-obs-table");
    const countBadge = document.getElementById("of-obs-count-badge");
    const meanNaDisplay = document.getElementById("of-mean-na");
    const meanThetaDisplay = document.getElementById("of-mean-theta");
    const accuracyDisplay = document.getElementById("of-accuracy-pct");

    if (countBadge) {
      countBadge.textContent = `${state.observations.length} Reading${state.observations.length === 1 ? "" : "s"}`;
    }

    if (state.observations.length === 0) {
      emptyState?.classList.remove("hidden");
      table?.classList.add("hidden");
      if (tbody) tbody.innerHTML = "";
      if (meanNaDisplay) meanNaDisplay.textContent = "--";
      if (meanThetaDisplay) meanThetaDisplay.textContent = "--";
      if (accuracyDisplay) accuracyDisplay.textContent = "--";
      return;
    }

    emptyState?.classList.add("hidden");
    table?.classList.remove("hidden");

    let sumNA = 0;
    let sumTheta = 0;
    let thetaCount = 0;

    if (tbody) {
      tbody.innerHTML = state.observations.map((obs, idx) => {
        const n1 = obs.n1 ?? 1.50;
        const n2 = obs.n2 ?? 1.45;
        const n0 = obs.n0 ?? 1.00;
        const thI = obs.thetaI ?? 15.0;
        sumNA += Number(obs.na || 0);
        if (obs.theta !== null && obs.theta !== undefined && Number.isFinite(Number(obs.theta))) {
          sumTheta += Number(obs.theta);
          thetaCount++;
        }
        const isLatest = idx === state.observations.length - 1;
        return `
          <tr class="${isLatest ? "obs-row-highlight" : ""}">
            <td class="obs-run-num">#${obs.reading ?? idx + 1}</td>
            <td>${Number(n1).toFixed(2)}</td>
            <td>${Number(n2).toFixed(2)}</td>
            <td>${Number(n0).toFixed(2)}</td>
            <td>${Number(thI).toFixed(1)}°</td>
            <td><strong>${Number(obs.na).toFixed(4)}</strong></td>
            <td>${obs.theta !== null && obs.theta !== undefined ? `${Number(obs.theta).toFixed(2)}°` : "N/A"}</td>
            <td>${Number(obs.L).toFixed(1)} cm</td>
            <td><strong>${Number(obs.W).toFixed(2)} cm</strong></td>
            <td style="text-align:center;">
              <button type="button" class="btn-delete-obs of-btn-delete-obs" data-del-of-obs="${idx}" title="Delete Trial #${obs.reading ?? idx + 1}">
                <svg class="svg-icon svg-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  <line x1="10" y1="11" x2="10" y2="17"></line>
                  <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
              </button>
            </td>
          </tr>
        `;
      }).join("");

      if (!tbody._deleteListenerAttached) {
        tbody._deleteListenerAttached = true;
        tbody.addEventListener("click", (e) => {
          const delBtn = e.target.closest("[data-del-of-obs]");
          if (delBtn) {
            const idx = parseInt(delBtn.getAttribute("data-del-of-obs"), 10);
            if (!isNaN(idx) && idx >= 0 && idx < state.observations.length) {
              const deleted = state.observations.splice(idx, 1)[0];
              state.observations.forEach((o, i) => { o.reading = i + 1; });
              saveObservationsToStorage();
              renderObservationsDom();
              checkMultiSweepChallenge();
              showToast?.(`Trial #${deleted.reading ?? idx + 1} deleted.`);
            }
          }
        });
      }
    }

    const meanNA = sumNA / state.observations.length;
    const meanTheta = thetaCount > 0 ? sumTheta / thetaCount : 0;
    const theoreticalNA = getEffectiveNA();
    const errorPct = theoreticalNA > 0 ? Math.abs((meanNA - theoreticalNA) / theoreticalNA) * 100 : 0;
    const accuracyPct = Math.max(0, 100 - errorPct);

    if (meanNaDisplay) meanNaDisplay.textContent = meanNA.toFixed(4);
    if (meanThetaDisplay) meanThetaDisplay.textContent = thetaCount > 0 ? `${meanTheta.toFixed(2)}°` : "N/A";
    if (accuracyDisplay) accuracyDisplay.textContent = `${accuracyPct.toFixed(1)}%`;
  }

  function exportObservationsCsv() {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      if (openLoginModal) {
        openLoginModal("Exporting Optical Fibre observations to CSV requires account sign-in. Sign in to download your dataset!");
      } else {
        showToast?.("Please sign in to export observations to CSV.");
      }
      return;
    }

    if (state.observations.length === 0) {
      showToast?.("No optical fibre readings recorded yet. Add observations first!");
      return;
    }

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Trial,Core_Index_n1,Cladding_Index_n2,External_Index_n0,Incident_Angle_deg,Numerical_Aperture_NA,Acceptance_Angle_deg,Critical_Angle_deg,Screen_Distance_L_cm,Spot_Diameter_D_cm,Timestamp\n";

    state.observations.forEach((obs, idx) => {
      const thA = obs.theta !== null && obs.theta !== undefined ? Number(obs.theta).toFixed(2) : "N/A";
      const thC = obs.thetaC !== undefined ? Number(obs.thetaC).toFixed(2) : "--";
      csvContent += `${obs.reading ?? idx + 1},${Number(obs.n1 ?? 1.50).toFixed(3)},${Number(obs.n2 ?? 1.45).toFixed(3)},${Number(obs.n0 ?? 1.00).toFixed(3)},${Number(obs.thetaI ?? 15).toFixed(1)},${Number(obs.na).toFixed(4)},${thA},${thC},${Number(obs.L).toFixed(1)},${Number(obs.W).toFixed(2)},"${obs.time || ""}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `PhysiX_Optical_Fibre_NA_Observations_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast?.("Exported Optical Fibre observations to CSV.");
  }

  function exportObservationsPdf() {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      if (openLoginModal) {
        openLoginModal("Generating official Optical Fibre PDF lab reports requires account sign-in. Sign in to download your certified report!");
      } else {
        showToast?.("Please sign in to download PDF reports.");
      }
      return;
    }

    if (state.observations.length === 0) {
      showToast?.("No optical fibre readings recorded yet. Add observations first!");
      return;
    }

    const profile = getStoredUserProfile ? getStoredUserProfile() : {};
    const studentName = (profile?.name || "").trim() || "Guest Student";
    const collegeName = (profile?.college || profile?.occ || "").trim() || "---";
    const studentEmail = profile?.email || (getActiveUserId && getActiveUserId() !== "guest" && String(getActiveUserId()).includes("@") ? `${getActiveUserId()}` : "guest@physix.lab");
    const studentRole = profile?.edu || "Student Researcher";

    let sumNA = 0;
    let sumTheta = 0;
    let thetaCount = 0;
    state.observations.forEach((o) => {
      sumNA += Number(o.na || 0);
      if (o.theta !== null && o.theta !== undefined) {
        sumTheta += Number(o.theta);
        thetaCount++;
      }
    });
    const meanNA = sumNA / state.observations.length;
    const meanTheta = thetaCount > 0 ? sumTheta / thetaCount : 0;
    const theoreticalNA = getEffectiveNA();
    const errorPct = theoreticalNA > 0 ? Math.abs((meanNA - theoreticalNA) / theoreticalNA) * 100 : 0;
    const accuracyPct = Math.max(0, 100 - errorPct);

    const columns = ["Trial", "Core n1", "Clad n2", "Ext n0", "Theta_i", "NA", "Theta_a", "Distance L", "Spot D"];
    const rows = state.observations.map((obs, idx) => [
      `#${obs.reading ?? idx + 1}`,
      Number(obs.n1 ?? 1.50).toFixed(3),
      Number(obs.n2 ?? 1.45).toFixed(3),
      Number(obs.n0 ?? 1.00).toFixed(3),
      `${Number(obs.thetaI ?? 15).toFixed(1)} deg`,
      Number(obs.na).toFixed(4),
      obs.theta !== null && obs.theta !== undefined ? `${Number(obs.theta).toFixed(2)} deg` : "N/A",
      `${Number(obs.L).toFixed(1)} cm`,
      `${Number(obs.W).toFixed(2)} cm`
    ]);

    const btn = document.getElementById("of-btn-export-pdf");
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      btn.setAttribute("data-orig-html", btn.innerHTML);
      btn.innerHTML = `<span>Generating Report...</span>`;
    }

    try {
      generateLabReportPdf({
        labTitle: "Optical Fibre Numerical Aperture (NA) Lab Logbook",
        labSubtitle: "Waveguide Refractive Indices, Total Internal Reflection, Acceptance Angle & Divergence",
        experimentCode: "EXP-02",
        studentName,
        collegeName,
        studentEmail,
        studentRole,
        summaryMetrics: [
          { label: "Total Trials", value: `${state.observations.length} Entries`, color: [139, 112, 214] },
          { label: "Mean NA", value: `${meanNA.toFixed(4)}`, color: [94, 67, 170] },
          { label: "Mean Acceptance", value: `${meanTheta.toFixed(2)} deg`, color: [14, 165, 233] },
          { label: "Theory Consistency", value: `${accuracyPct.toFixed(1)}%`, color: [16, 185, 129] }
        ],
        columns,
        rows,
        filename: `PhysiX_Optical_Fibre_NA_Report_${Date.now()}.pdf`,
        orientation: "landscape"
      });
      showToast?.("Generated and downloaded official PhysiX PDF report.");
      if (btn) btn.innerHTML = `<span>Report Exported!</span>`;
    } catch (err) {
      console.error("Optical Fibre PDF export failed:", err);
      showToast?.("Failed to generate PDF report. Please try again.");
    } finally {
      if (btn) {
        setTimeout(() => {
          btn.disabled = false;
          btn.innerHTML = btn.getAttribute("data-orig-html") || `<span>Export PDF</span>`;
        }, 1500);
      }
    }
  }

  // ==========================================
  // GAMIFIED CHALLENGES (PRESERVING ALL IDS & BADGES)
  // ==========================================
  function checkSpotMatchChallenge() {
    if (isUserAuthenticated && !isUserAuthenticated()) return;
    const ch = state.challenges.spotMatch;
    if (ch.completed || !isSetupComplete()) return;

    if (state.isPerfectMatch && state.matchedRing === ch.targetDiameter) {
      ch.completed = true;
      saveChallengesToStorage();
      renderChallengesDom();
      if (onChallengeCompleted) {
        onChallengeCompleted({
          challengeId: "optical.spotMatch",
          xp: ch.xp,
          badgeId: "badge-of-spot-match",
          badgeTitle: "Spot Match Master (Concentric Laser Alignment)",
          title: `Spot Match Master (${ch.targetDiameter} cm)`
        });
      } else {
        onXpAwarded?.(ch.xp, `Spot Match Master (${ch.targetDiameter} cm)`);
        unlockBadge?.("badge-of-spot-match", "Spot Match Master (Concentric Laser Alignment)");
        showToast?.(`Challenge Accomplished: Spot Match (${ch.targetDiameter} cm) +${ch.xp} XP!`);
      }
    }
  }

  function startRapidCalibration() {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      openLoginModal?.("Please sign in to start the 40s Rapid Calibration challenge and earn XP!");
      return;
    }
    const ch = state.challenges.rapidCalib;
    if (ch.isRunning || ch.completed) return;

    ch.isRunning = true;
    ch.currentStep = 0;
    ch.timerSeconds = 40;
    if (ch.timerInterval) clearInterval(ch.timerInterval);
    ch.timerInterval = setInterval(() => {
      ch.timerSeconds--;
      const elTimer = document.getElementById("of-rapid-timer");
      if (elTimer) elTimer.textContent = `${ch.timerSeconds}s`;
      if (ch.timerSeconds <= 0) {
        clearInterval(ch.timerInterval);
        ch.isRunning = false;
        showToast?.("Rapid Calibration time expired! Try again.");
        renderChallengesDom();
      }
    }, 1000);
    showToast?.("Rapid 3-Point Calibration Started! Align 10cm, 20cm, and 30cm spots!");
    renderChallengesDom();
  }

  function checkRapidCalibrationChallenge() {
    if (isUserAuthenticated && !isUserAuthenticated()) return;
    const ch = state.challenges.rapidCalib;
    if (!ch.isRunning || ch.completed || !isSetupComplete()) return;

    const targetRing = ch.targetSteps[ch.currentStep];
    if (state.isPerfectMatch && state.matchedRing === targetRing) {
      ch.currentStep++;
      if (ch.currentStep >= ch.targetSteps.length) {
        clearInterval(ch.timerInterval);
        ch.isRunning = false;
        ch.completed = true;
        saveChallengesToStorage();
        renderChallengesDom();
        if (onChallengeCompleted) {
          onChallengeCompleted({
            challengeId: "optical.rapidCalib",
            xp: ch.xp,
            badgeId: "badge-of-rapid-calib",
            badgeTitle: "Laser Calibration Virtuoso (40s Speedrun)",
            title: "Rapid 3-Point Laser Calibration"
          });
        } else {
          onXpAwarded?.(ch.xp, "Rapid 3-Point Laser Calibration");
          unlockBadge?.("badge-of-rapid-calib", "Laser Calibration Virtuoso (40s Speedrun)");
          showToast?.(`Challenge Accomplished: Rapid Calibration Run +${ch.xp} XP!`);
        }
      } else {
        showToast?.(`Step ${ch.currentStep}/3 Aligned! Next target: ${ch.targetSteps[ch.currentStep]} cm!`);
        renderChallengesDom();
      }
    }
  }

  function checkMultiSweepChallenge() {
    if (isUserAuthenticated && !isUserAuthenticated()) return;
    const ch = state.challenges.multiSweep;
    if (!ch) return;

    let hasZ1 = false;
    let hasZ2 = false;
    let hasZ3 = false;
    state.observations.forEach((obs) => {
      if (obs.L <= 20) hasZ1 = true;
      else if (obs.L >= 25 && obs.L <= 50) hasZ2 = true;
      else if (obs.L >= 60) hasZ3 = true;
    });
    ch.zones = { zone1: hasZ1, zone2: hasZ2, zone3: hasZ3 };

    if (!ch.completed && hasZ1 && hasZ2 && hasZ3) {
      ch.completed = true;
      saveChallengesToStorage();
      renderChallengesDom();
      if (onChallengeCompleted) {
        onChallengeCompleted({
          challengeId: "optical.multiSweep",
          xp: ch.xp,
          badgeId: "badge-of-multi-sweep",
          badgeTitle: "NA Invariance Champion (3-Zone Distance Sweep)",
          title: "Multi-Distance NA Invariance Sweep"
        });
      } else {
        onXpAwarded?.(ch.xp, "Multi-Distance NA Invariance Sweep");
        unlockBadge?.("badge-of-multi-sweep", "NA Invariance Champion (3-Zone Distance Sweep)");
        showToast?.(`Challenge Accomplished: Multi-Distance Data Sweep +${ch.xp} XP!`);
      }
    } else {
      renderChallengesDom();
    }
  }

  function hydrateChallenges(completedIds) {
    if (!Array.isArray(completedIds)) return;
    const set = new Set(completedIds);
    let changed = false;
    if (set.has("optical.spotMatch") && !state.challenges.spotMatch.completed) {
      state.challenges.spotMatch.completed = true;
      changed = true;
    }
    if (set.has("optical.rapidCalib") && !state.challenges.rapidCalib.completed) {
      state.challenges.rapidCalib.completed = true;
      changed = true;
    }
    if (set.has("optical.multiSweep") && !state.challenges.multiSweep.completed) {
      state.challenges.multiSweep.completed = true;
      changed = true;
    }
    if (changed) {
      saveChallengesToStorage();
      renderChallengesDom();
    }
  }

  function saveChallengesToStorage() {
    try {
      localStorage.setItem("physix_of_challenges", JSON.stringify(state.challenges));
    } catch { }
  }

  function loadChallengesFromStorage() {
    try {
      const saved = localStorage.getItem("physix_of_challenges");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.spotMatch) state.challenges.spotMatch.completed = Boolean(parsed.spotMatch.completed);
        if (parsed.rapidCalib) state.challenges.rapidCalib.completed = Boolean(parsed.rapidCalib.completed);
        if (parsed.multiSweep) {
          state.challenges.multiSweep.completed = Boolean(parsed.multiSweep.completed);
          if (parsed.multiSweep.zones) state.challenges.multiSweep.zones = parsed.multiSweep.zones;
        }
      }
    } catch { }
  }

  function renderChallengesDom() {
    const isAuth = isUserAuthenticated ? isUserAuthenticated() : true;
    const challengesCard = document.querySelector("#exp-optical-section .challenges-card");
    if (challengesCard) challengesCard.classList.toggle("challenges-locked", !isAuth);

    const c1 = document.getElementById("of-ch-card-1");
    const tag1 = document.getElementById("of-ch-tag-1");
    if (c1 && tag1) {
      if (state.challenges.spotMatch.completed) {
        c1.classList.add("completed");
        tag1.textContent = "Completed (+100 XP)";
        tag1.className = "challenge-status-tag completed";
      } else {
        c1.classList.remove("completed");
        tag1.textContent = "Target: 10.0 cm";
        tag1.className = "challenge-status-tag pending";
      }
    }

    const c2 = document.getElementById("of-ch-card-2");
    const tag2 = document.getElementById("of-ch-tag-2");
    const btnRapid = document.getElementById("of-btn-start-rapid");
    if (c2 && tag2) {
      if (state.challenges.rapidCalib.completed) {
        c2.classList.add("completed");
        tag2.textContent = "Completed (+125 XP)";
        tag2.className = "challenge-status-tag completed";
        if (btnRapid) btnRapid.style.display = "none";
      } else if (state.challenges.rapidCalib.isRunning) {
        tag2.textContent = `Align ${state.challenges.rapidCalib.targetSteps[state.challenges.rapidCalib.currentStep]} cm (${state.challenges.rapidCalib.currentStep + 1}/3)`;
        tag2.className = "challenge-status-tag pending";
        if (btnRapid) btnRapid.style.display = "none";
      } else {
        c2.classList.remove("completed");
        tag2.textContent = "Ready to start";
        tag2.className = "challenge-status-tag pending";
        if (btnRapid) btnRapid.style.display = "inline-flex";
      }
    }

    const c3 = document.getElementById("of-ch-card-3");
    const tag3 = document.getElementById("of-ch-tag-3");
    const ch3 = state.challenges.multiSweep;
    if (c3 && tag3 && ch3) {
      document.getElementById("of-zone-1")?.classList.toggle("done", Boolean(ch3.zones.zone1));
      document.getElementById("of-zone-2")?.classList.toggle("done", Boolean(ch3.zones.zone2));
      document.getElementById("of-zone-3")?.classList.toggle("done", Boolean(ch3.zones.zone3));
      const zonesDone = (ch3.zones.zone1 ? 1 : 0) + (ch3.zones.zone2 ? 1 : 0) + (ch3.zones.zone3 ? 1 : 0);
      if (ch3.completed) {
        c3.classList.add("completed");
        tag3.textContent = "Completed (+150 XP)";
        tag3.className = "challenge-status-tag completed";
      } else {
        c3.classList.remove("completed");
        tag3.textContent = `${zonesDone} / 3 Zones Recorded`;
        tag3.className = "challenge-status-tag pending";
      }
    }

    let totalXp = 0;
    let doneCount = 0;
    if (state.challenges.spotMatch.completed) { totalXp += 100; doneCount++; }
    if (state.challenges.rapidCalib.completed) { totalXp += 125; doneCount++; }
    if (state.challenges.multiSweep?.completed) { totalXp += 150; doneCount++; }
    const xpPill = document.getElementById("of-user-total-challenge-xp");
    const donePill = document.getElementById("of-challenges-completed-count");
    if (xpPill) xpPill.textContent = `+${totalXp} XP`;
    if (donePill) donePill.textContent = `${doneCount} / 3 Complete`;
  }

  function showResultsModal() {
    const modal = document.getElementById("of-results-modal");
    if (!modal) return;
    if (state.observations.length === 0) {
      showToast?.("Add at least 1 observation before generating the lab report!");
      return;
    }

    const resTbody = document.getElementById("of-res-tbody");
    const resMeanNa = document.getElementById("of-res-mean-na");
    const resMeanTheta = document.getElementById("of-res-mean-theta");
    const resAccuracy = document.getElementById("of-res-accuracy");
    const resGrade = document.getElementById("of-res-grade");
    const resXp = document.getElementById("of-res-xp");

    let sumNA = 0;
    let sumTheta = 0;
    let tCount = 0;
    if (resTbody) {
      resTbody.innerHTML = state.observations.map((obs, idx) => {
        sumNA += Number(obs.na || 0);
        if (obs.theta !== null && obs.theta !== undefined) {
          sumTheta += Number(obs.theta);
          tCount++;
        }
        return `
          <tr>
            <td>#${obs.reading ?? idx + 1}</td>
            <td>${Number(obs.L).toFixed(1)} cm</td>
            <td>${Number(obs.W).toFixed(2)} cm</td>
            <td><strong>${Number(obs.na).toFixed(4)}</strong></td>
            <td>${obs.theta !== null && obs.theta !== undefined ? `${Number(obs.theta).toFixed(2)}°` : "N/A"}</td>
          </tr>
        `;
      }).join("");
    }

    const meanNA = sumNA / state.observations.length;
    const meanTheta = tCount > 0 ? sumTheta / tCount : 0;
    const theoreticalNA = getEffectiveNA();
    const errorPct = theoreticalNA > 0 ? Math.abs((meanNA - theoreticalNA) / theoreticalNA) * 100 : 0;
    const accuracyPct = Math.max(0, 100 - errorPct);

    if (resMeanNa) resMeanNa.textContent = meanNA.toFixed(4);
    if (resMeanTheta) resMeanTheta.textContent = tCount > 0 ? `${meanTheta.toFixed(2)}°` : "N/A";
    if (resAccuracy) resAccuracy.textContent = `${accuracyPct.toFixed(1)}%`;
    if (resGrade) {
      resGrade.textContent = accuracyPct >= 95
        ? "Virtuoso Optician (Grade A+)"
        : (accuracyPct >= 90 ? "Optical Specialist (Grade A)" : "Satisfactory (Grade B)");
    }

    let totalXp = 50 + state.observations.length * 10;
    if (state.challenges.spotMatch.completed) totalXp += 100;
    if (state.challenges.rapidCalib.completed) totalXp += 125;
    if (state.challenges.multiSweep?.completed) totalXp += 150;
    if (resXp) resXp.textContent = `+${totalXp} XP`;

    modal.classList.remove("hidden");
  }

  // ==========================================
  // HARDWARE & PLAYBACK ACTIONS
  // ==========================================
  function togglePower() {
    playClickAudio(state.powerSupplyOn ? "power-off" : "power-on");
    state.powerSupplyOn = !state.powerSupplyOn;
    if (!state.powerSupplyOn) {
      state.lightSourceActive = false;
      state.simRunning = false;
    }
    showToast?.(state.powerSupplyOn ? "Main Trainer Power ON" : "Trainer Power Switched OFF");
    renderAll();
  }

  function toggleLaser() {
    if (!state.powerSupplyOn) {
      playClickAudio("warning");
      showToast?.("Switch on Power Supply first!");
      return;
    }
    playClickAudio(state.lightSourceActive ? "click" : "laser-hum");
    state.lightSourceActive = !state.lightSourceActive;
    showToast?.(state.lightSourceActive ? `Laser Active (${state.wavelengthNm} nm)` : "Laser Light Deactivated");
    renderAll();
  }

  function toggleCable() {
    playClickAudio("click");
    state.fibreInputConnected = !state.fibreInputConnected;
    if (!state.fibreInputConnected) {
      state.fibreOutputMounted = false;
      showToast?.("Fibre Cable Disconnected from Emitter Port");
    } else {
      showToast?.("Fibre Cable Connected to Emitter Port");
    }
    renderAll();
  }

  function toggleJig() {
    playClickAudio("click");
    if (!state.fibreInputConnected) {
      state.fibreInputConnected = true;
      state.fibreOutputMounted = true;
      showToast?.("Fibre Cable Attached & Mounted in NA Jig!");
    } else {
      state.fibreOutputMounted = !state.fibreOutputMounted;
      showToast?.(state.fibreOutputMounted ? "Fibre Clamped in NA Measurement Jig!" : "Fibre Unclamped from Jig");
    }
    renderAll();
  }

  function setWavelength(wl) {
    state.wavelengthNm = Math.max(400, Math.min(950, Number(wl)));
    renderAll();
  }

  function startSimulation() {
    state.powerSupplyOn = true;
    state.lightSourceActive = true;
    state.fibreInputConnected = true;
    state.fibreOutputMounted = true;
    state.simRunning = true;
    if (state.animProgress >= 1) state.animProgress = 1;
    renderAll();
  }

  function pauseSimulation() {
    state.simRunning = false;
    renderAll();
  }

  function replaySimulation() {
    state.powerSupplyOn = true;
    state.lightSourceActive = true;
    state.fibreInputConnected = true;
    state.fibreOutputMounted = true;
    state.simRunning = true;
    state.animProgress = 0.02;
    renderAll();
  }

  function resetSimulation() {
    state.coreIndex = OPTICAL_BOUNDS.coreIndex.default;
    state.claddingIndex = OPTICAL_BOUNDS.claddingIndex.default;
    state.externalIndex = OPTICAL_BOUNDS.externalIndex.default;
    state.incidentAngleDeg = OPTICAL_BOUNDS.incidentAngleDeg.default;
    state.distanceL = OPTICAL_BOUNDS.distanceL.default;
    state.wavelengthNm = 650;
    state.powerSupplyOn = true;
    state.lightSourceActive = true;
    state.fibreInputConnected = true;
    state.fibreOutputMounted = true;
    state.simRunning = true;
    state.animProgress = 1.0;
    renderAll();
    showToast?.("Optical Fibre NA simulator reset to Standard Fibre defaults (n₁=1.50, n₂=1.45, n₀=1.00).");
  }

  // ==========================================
  // INITIALIZATION & EVENT BINDINGS
  // ==========================================
  function bindSyncedControl(sliderId, inputId, getter, setter, clampFn) {
    const sl = document.getElementById(sliderId);
    const ni = document.getElementById(inputId);

    sl?.addEventListener("input", (e) => {
      const v = clampFn ? clampFn(Number(e.target.value)) : Number(e.target.value);
      if (Number.isFinite(v)) {
        setter(v);
        if (ni) ni.value = String(v);
        renderAll();
      }
    });

    const handleNumeric = (e) => {
      const raw = e.target.value;
      if (raw === "" || raw === "-") return;
      const v = Number(raw);
      if (Number.isFinite(v)) {
        setter(v);
        if (sl) sl.value = String(Math.max(Number(sl.min), Math.min(Number(sl.max), v)));
        renderAll();
      }
    };

    ni?.addEventListener("input", handleNumeric);
    ni?.addEventListener("change", () => {
      if (ni.value === "" || !Number.isFinite(Number(ni.value))) {
        ni.value = String(getter());
        renderAll();
      }
    });
  }

  function init() {
    benchCanvas = document.getElementById("of-bench-canvas");
    screenCanvas = document.getElementById("of-screen-canvas");
    if (benchCanvas) benchCtx = benchCanvas.getContext("2d");
    if (screenCanvas) screenCtx = screenCanvas.getContext("2d");

    loadObservationsFromStorage();
    loadChallengesFromStorage();

    // Synchronized Slider + Numeric Input Bindings (Phase 2)
    bindSyncedControl(
      "of-slider-n1", "of-input-n1",
      () => state.coreIndex,
      (v) => { state.coreIndex = v; },
      (v) => Math.max(OPTICAL_BOUNDS.coreIndex.min, Math.min(OPTICAL_BOUNDS.coreIndex.max, v))
    );
    bindSyncedControl(
      "of-slider-n2", "of-input-n2",
      () => state.claddingIndex,
      (v) => { state.claddingIndex = v; },
      (v) => Math.max(OPTICAL_BOUNDS.claddingIndex.min, Math.min(OPTICAL_BOUNDS.claddingIndex.max, v))
    );
    bindSyncedControl(
      "of-slider-n0", "of-input-n0",
      () => state.externalIndex,
      (v) => { state.externalIndex = v; },
      (v) => Math.max(OPTICAL_BOUNDS.externalIndex.min, Math.min(OPTICAL_BOUNDS.externalIndex.max, v))
    );
    bindSyncedControl(
      "of-slider-theta-i", "of-input-theta-i",
      () => state.incidentAngleDeg,
      (v) => { state.incidentAngleDeg = v; },
      (v) => Math.max(OPTICAL_BOUNDS.incidentAngleDeg.min, Math.min(OPTICAL_BOUNDS.incidentAngleDeg.max, v))
    );
    bindSyncedControl(
      "of-slider-distance", "of-input-distance",
      () => state.distanceL,
      (v) => { state.distanceL = v; },
      (v) => Math.max(OPTICAL_BOUNDS.distanceL.min, Math.min(OPTICAL_BOUNDS.distanceL.max, v))
    );

    // Screen Distance Steppers (-1 / +1 cm)
    document.getElementById("of-btn-dec-dist")?.addEventListener("click", () => {
      state.distanceL = Math.max(OPTICAL_BOUNDS.distanceL.min, Number((state.distanceL - 1).toFixed(1)));
      renderAll();
    });
    document.getElementById("of-btn-inc-dist")?.addEventListener("click", () => {
      state.distanceL = Math.min(OPTICAL_BOUNDS.distanceL.max, Number((state.distanceL + 1).toFixed(1)));
      renderAll();
    });

    // External Medium Preset Chips
    document.querySelectorAll(".of-medium-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.getAttribute("data-n0"));
        if (Number.isFinite(val)) {
          state.externalIndex = val;
          renderAll();
        }
      });
    });

    // Screen Distance Presets
    document.querySelectorAll(".of-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.getAttribute("data-dist"));
        if (Number.isFinite(val)) {
          state.distanceL = val;
          renderAll();
        }
      });
    });

    // Playback Controls (Start / Pause / Replay / Reset)
    document.getElementById("of-btn-sim-start")?.addEventListener("click", startSimulation);
    document.getElementById("of-btn-sim-pause")?.addEventListener("click", pauseSimulation);
    document.getElementById("of-btn-sim-replay")?.addEventListener("click", replaySimulation);
    document.getElementById("of-btn-sim-reset")?.addEventListener("click", resetSimulation);

    // Wavelength Chips & Slider
    document.querySelectorAll(".of-wl-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const wl = Number(chip.getAttribute("data-wl"));
        if (wl) setWavelength(wl);
      });
    });
    document.getElementById("of-slider-wavelength")?.addEventListener("input", (e) => {
      setWavelength(Number(e.target.value));
    });

    // Hardware Switches on Realistic Trainer Kit
    document.getElementById("of-btn-power-switch")?.addEventListener("click", togglePower);
    document.getElementById("of-btn-laser-switch")?.addEventListener("click", toggleLaser);
    document.getElementById("of-btn-cable-toggle")?.addEventListener("click", toggleCable);
    document.getElementById("of-btn-jig-toggle")?.addEventListener("click", toggleJig);
    document.getElementById("of-btn-sensor-toggle")?.addEventListener("click", toggleJig);

    // Cable resize sync
    window.addEventListener("resize", () => updateFiberCableGeometry());
    const kitChassisEl = document.querySelector(".kit-chassis");
    if (kitChassisEl && window.ResizeObserver) {
      new ResizeObserver(() => updateFiberCableGeometry()).observe(kitChassisEl);
    }
    setTimeout(() => updateFiberCableGeometry(), 120);

    // Auto Setup
    document.getElementById("of-btn-auto-setup")?.addEventListener("click", () => {
      startSimulation();
      showToast?.("Optical Fibre Apparatus Powered & Aligned!");
    });

    // Observation Table Actions
    document.getElementById("of-btn-record")?.addEventListener("click", recordObservation);
    document.getElementById("of-btn-clear-obs")?.addEventListener("click", clearObservations);
    document.getElementById("of-btn-export-csv")?.addEventListener("click", exportObservationsCsv);
    document.getElementById("of-btn-export-pdf")?.addEventListener("click", exportObservationsPdf);

    // Results Modal
    document.getElementById("of-btn-view-results")?.addEventListener("click", showResultsModal);
    document.getElementById("of-btn-close-results")?.addEventListener("click", () => {
      document.getElementById("of-results-modal")?.classList.add("hidden");
    });

    // Rapid Challenge Button
    document.getElementById("of-btn-start-rapid")?.addEventListener("click", startRapidCalibration);

    // Interactive Rail Screen Drag along Bench Canvas (L = 5..100 cm)
    let isDraggingScreen = false;
    benchCanvas?.addEventListener("mousedown", (e) => {
      const rect = benchCanvas.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const minL = OPTICAL_BOUNDS.distanceL.min;
      const maxL = OPTICAL_BOUNDS.distanceL.max;
      const railStartX = 482;
      const railEndX = 768;
      const usableW = railEndX - (railStartX + 18);
      const curScreenX = railStartX + 18 + ((state.distanceL - minL) / (maxL - minL)) * usableW;
      if (Math.abs(mouseX - curScreenX) < 28) isDraggingScreen = true;
    });
    window.addEventListener("mouseup", () => { isDraggingScreen = false; });
    benchCanvas?.addEventListener("mousemove", (e) => {
      if (!isDraggingScreen || !benchCanvas) return;
      const rect = benchCanvas.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const minL = OPTICAL_BOUNDS.distanceL.min;
      const maxL = OPTICAL_BOUNDS.distanceL.max;
      const railStartX = 482;
      const railEndX = 768;
      const usableW = railEndX - (railStartX + 18);
      const newL = minL + ((mouseX - (railStartX + 18)) / usableW) * (maxL - minL);
      state.distanceL = Number(Math.max(minL, Math.min(maxL, newL)).toFixed(1));
      renderAll();
    });

    renderAll();
    renderObservationsDom();
    renderChallengesDom();
  }

  return {
    init,
    renderAll,
    renderChallengesDom,
    hydrateChallenges,
    getState: () => state,
    setDistance: (d) => { state.distanceL = d; renderAll(); },
    setWavelength,
    togglePower,
    toggleLaser,
    recordObservation,
    clearObservations
  };
}
