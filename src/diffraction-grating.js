/**
 * PhysiX • Experiment 5: Diffraction Grating Virtual Laboratory
 * Clean controller wiring pure SI physics engine (diffraction-grating-physics.js),
 * redesigned light-mode optical bench & frontal diffraction screen, 3 scientific graphs,
 * interactive screen caliper, wavelength/grating calculators, observation logbook,
 * CSV/PDF export, mystery gas tube challenge, and gamified XP system.
 * 100% Zero Emojis compliant.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import { renderMathInDOM } from "./math-renderer.js";
import {
  LIMITS,
  nmToM,
  mToNm,
  degToRad,
  radToDeg,
  wavelengthNmToColor,
  computeDiffractionAngle,
  computeScreenPosition,
  computeIntensityAtAngle,
  calculateWavelengthFromMeasurement,
  calculateGratingDensityFromMeasurement,
  evaluateDiffractionState
} from "./diffraction-grating-physics.js";

export function createDiffractionGratingExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    getStoredUserProfile,
    onChallengeCompleted
  } = callbacks;

  // =========================================================================
  // SCIENTIFIC & UI STATE
  // =========================================================================
  const state = {
    powerOn: true,
    laserActive: true,
    measureMode: true,
    fitMobileView: false,

    // Core Optical Parameters (all within validated laboratory limits)
    wavelengthNm: 532,
    gratingDensityLpMm: 600,
    screenDistanceM: 1.0,
    incidentAngleDeg: 0,
    numLinesN: 1000,
    useFiniteSlitEnvelope: false,
    slitRatio: 0.25, // a / d
    selectedOrder: 1, // integer or "all"

    // Legacy compatibility mirrors updated from physics engine
    gratingSpacingD: 1 / (600 * 1000),
    maxObservableOrder: 3,
    currentAngleDeg: 18.61,
    currentAngleRad: 0.3248,
    currentFringePositionCm: 33.68,
    currentDispersion: 0.633, // mrad/nm

    // Latest full physics evaluation snapshot
    evalSnapshot: null,

    // Interactive screen caliper measurement
    measuredY_M: null,
    measuredThetaRad: null,
    measuredThetaDeg: null,
    measuredOrderUsed: null,
    measuredWlNm: null,
    screenHalfSpanM: 1.15,

    // Calculator mode
    calcMode: "wavelength", // "wavelength" | "density"

    // Mystery Gas Discharge Tube Mode
    isMysteryMode: false,
    mysterySpecimenId: "neon",
    mysterySpecimens: {
      neon: { name: "Specimen He-Ne Gas Tube", trueWavelengthNm: 633 },
      argon: { name: "Specimen Argon Ion Tube", trueWavelengthNm: 488 },
      krypton: { name: "Specimen Krypton Line", trueWavelengthNm: 568 }
    },

    // Observations Logbook
    observations: [],

    // Mastery Challenges (preserving exact legacy IDs & XP values)
    challenges: {
      firstOrder: { completed: false, xp: 100 },
      highDensity: { completed: false, xp: 125 },
      secondOrder: { completed: false, xp: 150 },
      wavelengthShift: { completed: false, xp: 175 },
      spectroscopyMaster: { completed: false, xp: 200, requiredLogs: 4 }
    }
  };

  // =========================================================================
  // CANVAS REFERENCES & LIFECYCLE GUARDS
  // =========================================================================
  let benchCanvas = null;
  let benchCtx = null;
  let screenCanvas = null;
  let screenCtx = null;
  let graphIntCanvas = null;
  let graphIntCtx = null;
  let graphAngleWlCanvas = null;
  let graphAngleWlCtx = null;
  let graphPosOrderCanvas = null;
  let graphPosOrderCtx = null;

  const BENCH_W = 840;
  const BENCH_H = 380;
  const SCREEN_W = 840;
  const SCREEN_H = 210;
  const GRAPH_W = 440;
  const GRAPH_H = 275;

  let animFrameId = null;
  let pulsePhase = 0;
  let eventsBound = false;
  let resizeHandler = null;

  function setupHiDPI(canvas, logicalW, logicalH) {
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
      canvas.width = logicalW * dpr;
      canvas.height = logicalH * dpr;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function acquireCanvases() {
    benchCanvas = document.getElementById("dg-bench-canvas");
    screenCanvas = document.getElementById("dg-screen-canvas");
    graphIntCanvas = document.getElementById("dg-graph-intensity");
    graphAngleWlCanvas = document.getElementById("dg-graph-angle-wl");
    graphPosOrderCanvas = document.getElementById("dg-graph-pos-order");

    if (benchCanvas) benchCtx = setupHiDPI(benchCanvas, BENCH_W, BENCH_H);
    if (screenCanvas) screenCtx = setupHiDPI(screenCanvas, SCREEN_W, SCREEN_H);
    if (graphIntCanvas) graphIntCtx = setupHiDPI(graphIntCanvas, GRAPH_W, GRAPH_H);
    if (graphAngleWlCanvas) graphAngleWlCtx = setupHiDPI(graphAngleWlCanvas, GRAPH_W, GRAPH_H);
    if (graphPosOrderCanvas) graphPosOrderCtx = setupHiDPI(graphPosOrderCanvas, GRAPH_W, GRAPH_H);
  }

  function getEffectiveWavelengthNm() {
    if (state.isMysteryMode && state.mysterySpecimens[state.mysterySpecimenId]) {
      return state.mysterySpecimens[state.mysterySpecimenId].trueWavelengthNm;
    }
    return state.wavelengthNm;
  }

  function getActiveOrderInt() {
    if (state.selectedOrder === "all") return 1;
    const parsed = Number(state.selectedOrder);
    return Number.isInteger(parsed) ? parsed : 1;
  }

  // =========================================================================
  // PHYSICS EVALUATION & STATE SYNCHRONIZATION
  // =========================================================================
  function evaluatePhysics() {
    const wlNm = getEffectiveWavelengthNm();
    const wlM = nmToM(wlNm);
    const incidentRad = degToRad(state.incidentAngleDeg);
    const spacingRes = 1 / (state.gratingDensityLpMm * 1000);
    const slitWidthM = state.useFiniteSlitEnvelope ? state.slitRatio * spacingRes : null;
    const activeOrder = getActiveOrderInt();

    const snap = evaluateDiffractionState({
      wavelengthM: wlM,
      gratingDensityLpMm: state.gratingDensityLpMm,
      screenDistanceM: state.screenDistanceM,
      selectedOrder: activeOrder,
      incidentAngleRad: incidentRad,
      numLinesN: state.numLinesN,
      slitWidthM,
      useFiniteSlitEnvelope: state.useFiniteSlitEnvelope
    });

    state.evalSnapshot = snap;
    state.screenHalfSpanM = Math.min(2.4, Math.max(0.75, state.screenDistanceM * 1.15));

    if (snap.valid) {
      state.gratingSpacingD = snap.gratingSpacingM;
      state.maxObservableOrder = snap.maxAbsOrder;
      const sel = snap.selectedOrderResult;
      if (sel && sel.valid) {
        state.currentAngleDeg = sel.angleDeg;
        state.currentAngleRad = sel.angleRad;
        state.currentFringePositionCm = sel.screenPosCm;
        state.currentDispersion = sel.dispersionMradPerNm;
      } else {
        state.currentAngleDeg = NaN;
        state.currentAngleRad = NaN;
        state.currentFringePositionCm = NaN;
        state.currentDispersion = NaN;
      }
    }

    // Recompute caliper readout if user placed measurement line and changed L/density/alpha
    if (state.measuredY_M !== null && snap.valid) {
      updateCaliperFromY(state.measuredY_M, state.measuredOrderUsed);
    }

    return snap;
  }

  function updateCaliperFromY(yMeters, preferredOrder = null) {
    const L = state.screenDistanceM;
    const snap = state.evalSnapshot;
    const alphaRad = degToRad(state.incidentAngleDeg);

    state.measuredY_M = yMeters;
    state.measuredThetaRad = Math.atan2(yMeters, L);
    state.measuredThetaDeg = radToDeg(state.measuredThetaRad);

    // Choose non-zero order closest to this y if not locked
    let orderToUse = preferredOrder;
    if (!orderToUse && snap && snap.valid) {
      const nonZero = snap.ordersTable.filter((o) => o.order !== 0);
      let bestDist = Infinity;
      for (const item of nonZero) {
        if (item.screenPosM === null) continue;
        const d = Math.abs(item.screenPosM - yMeters);
        if (d < bestDist) {
          bestDist = d;
          orderToUse = item.order;
        }
      }
    }
    if (!orderToUse || orderToUse === 0) {
      orderToUse = yMeters >= 0 ? 1 : -1;
    }

    state.measuredOrderUsed = orderToUse;
    const calcRes = calculateWavelengthFromMeasurement({
      gratingDensityLpMm: state.gratingDensityLpMm,
      order: orderToUse,
      screenDistanceM: L,
      measuredDisplacementM: yMeters,
      incidentAngleRad: alphaRad
    });

    state.measuredWlNm = calcRes.valid ? calcRes.wavelengthNm : null;
  }

  // =========================================================================
  // CANVAS 1: OPTICAL BENCH APPARATUS (840 x 380, CLEAN SCIENTIFIC THEME)
  // =========================================================================
  function renderBench() {
    if (!benchCtx) return;
    const ctx = benchCtx;
    const snap = state.evalSnapshot || evaluatePhysics();
    const wlNm = getEffectiveWavelengthNm();
    const beamColor = wavelengthNmToColor(wlNm);

    ctx.clearRect(0, 0, BENCH_W, BENCH_H);

    // Subtle crisp lab backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, BENCH_H);
    bgGrad.addColorStop(0, "#f8fafc");
    bgGrad.addColorStop(1, "#eef2ff");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BENCH_W, BENCH_H);

    // Subtle millimetric lab background grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    for (let x = 20; x < BENCH_W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, BENCH_H - 42);
      ctx.stroke();
    }
    for (let y = 20; y < BENCH_H - 42; y += 28) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(BENCH_W - 12, y);
      ctx.stroke();
    }

    // Optical Geometry Layout
    const axisY = 186;
    const laserFrontX = 166;
    const gratingX = 335;
    const distToRailX = (mVal) => gratingX + (mVal / 2.0) * (770 - gratingX);
    const screenX = distToRailX(state.screenDistanceM);
    const railY = 332;

    // 1. Machined Optical Bench Rail & Linear Meter Scale
    const railGrad = ctx.createLinearGradient(0, railY - 8, 0, railY + 26);
    railGrad.addColorStop(0, "#475569");
    railGrad.addColorStop(0.45, "#1e293b");
    railGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = railGrad;
    ctx.beginPath();
    ctx.roundRect(24, railY - 6, BENCH_W - 48, 28, 6);
    ctx.fill();

    // Scale ruler from gratingX (0.0 m) to L=2.0 m (screen max 770)
    ctx.strokeStyle = "#cbd5e1";
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let cm = 0; cm <= 200; cm += 10) {
      const mVal = cm / 100;
      const tickX = distToRailX(mVal);
      const major = cm % 50 === 0;
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(tickX, railY - 6);
      ctx.lineTo(tickX, railY + (major ? 4 : -1));
      ctx.stroke();
      if (major) {
        ctx.fillText(`${mVal.toFixed(1)}m`, tickX, railY + 16);
      }
    }

    // Distance bracket between grating and screen
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gratingX, railY - 22);
    ctx.lineTo(screenX, railY - 22);
    ctx.moveTo(gratingX, railY - 27);
    ctx.lineTo(gratingX, railY - 17);
    ctx.moveTo(screenX, railY - 27);
    ctx.lineTo(screenX, railY - 17);
    ctx.stroke();

    ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
    const distTxt = `L = ${state.screenDistanceM.toFixed(2)} m`;
    const distTw = ctx.measureText(distTxt).width + 10;
    ctx.fillRect((gratingX + screenX) / 2 - distTw / 2, railY - 38, distTw, 14);
    ctx.fillStyle = "#4c1d95";
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.fillText(distTxt, (gratingX + screenX) / 2, railY - 28);

    // 2. Grating Optical Normal Datum (horizontal dashed reference perpendicular to grating face)
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(15, 23, 42, 0.32)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(laserFrontX - 10, axisY);
    ctx.lineTo(screenX + 12, axisY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#64748b";
    ctx.font = "600 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Grating Normal (theta = 0 deg)", gratingX + 12, axisY + 13);

    // 3. Laser Source Assembly (tilted if incident angle alpha != 0)
    // Convention: signed incident angle alpha enters grating at (gratingX, axisY) with slope -tan(alpha) in screen coords
    // so positive alpha goes upward (+y) after the grating!
    const alphaRad = degToRad(state.incidentAngleDeg);
    const beamLen = gratingX - laserFrontX;
    // Incident ray comes from lower-left when alpha > 0 so outgoing undeflected m=0 beam points upward (+alpha above normal)
    const laserExitY = axisY + beamLen * Math.tan(alphaRad);

    // Pedestal mount from rail to laser height
    ctx.fillStyle = "#475569";
    ctx.fillRect(86, axisY + 24, 24, railY - (axisY + 24) - 6);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(70, railY - 14, 56, 10);

    // Laser housing rotated around laserFront
    ctx.save();
    ctx.translate(laserFrontX, laserExitY);
    ctx.rotate(-alphaRad);
    const housingGrad = ctx.createLinearGradient(0, -24, 0, 24);
    housingGrad.addColorStop(0, "#334155");
    housingGrad.addColorStop(0.5, "#1e293b");
    housingGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = housingGrad;
    ctx.beginPath();
    ctx.roundRect(-124, -22, 114, 44, 7);
    ctx.fill();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Collimator barrel
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-10, -10, 12, 20);
    // Emitter lens glow
    ctx.fillStyle = state.laserActive ? beamColor.hex : "#475569";
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Laser status LED & label inside housing
    ctx.fillStyle = state.laserActive ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.arc(-106, -9, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(state.isMysteryMode ? "MYSTERY GAS" : `${wlNm} nm LASER`, -62, 4);
    ctx.restore();

    // 4. Incident Beam & Alpha Angle Protractor
    if (state.laserActive) {
      ctx.save();
      ctx.strokeStyle = beamColor.rgba(0.26);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(laserFrontX, laserExitY);
      ctx.lineTo(gratingX, axisY);
      ctx.stroke();

      ctx.strokeStyle = beamColor.hex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(laserFrontX, laserExitY);
      ctx.lineTo(gratingX, axisY);
      ctx.stroke();
      ctx.restore();

      if (Math.abs(state.incidentAngleDeg) > 0.1) {
        const arcR = 54;
        ctx.save();
        ctx.strokeStyle = "#7c3aed";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        // Incident angle shown on entry side of normal
        ctx.arc(
          gratingX,
          axisY,
          arcR,
          Math.PI - Math.max(0, alphaRad),
          Math.PI - Math.min(0, alphaRad)
        );
        ctx.stroke();
        ctx.fillStyle = "#5b21b6";
        ctx.font = "700 10.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText(`alpha = ${state.incidentAngleDeg.toFixed(1)} deg`, gratingX - 60, axisY + (alphaRad > 0 ? 18 : -10));
        ctx.restore();
      }
    }

    // 5. Diffraction Grating Holder & Microscopic Slits
    // Holder base & vertical post
    ctx.fillStyle = "#334155";
    ctx.fillRect(gratingX - 18, railY - 14, 36, 10);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(gratingX - 5, axisY + 90, 10, railY - (axisY + 90) - 10);

    // Outer frame
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(gratingX - 9, axisY - 90, 18, 180, 5);
    ctx.fill();

    // Glass ruling element with visible slit rulings proportional to grating density
    const slitGrad = ctx.createLinearGradient(gratingX - 5, 0, gratingX + 5, 0);
    slitGrad.addColorStop(0, "#e0e7ff");
    slitGrad.addColorStop(0.5, "#c7d2fe");
    slitGrad.addColorStop(1, "#a5b4fc");
    ctx.fillStyle = slitGrad;
    ctx.fillRect(gratingX - 4, axisY - 76, 8, 152);

    const stepPx = Math.max(2.5, Math.min(10, 4200 / state.gratingDensityLpMm));
    ctx.strokeStyle = "rgba(30, 41, 59, 0.65)";
    ctx.lineWidth = 1;
    for (let sy = axisY - 74; sy <= axisY + 74; sy += stepPx) {
      ctx.beginPath();
      ctx.moveTo(gratingX - 4, sy);
      ctx.lineTo(gratingX + 4, sy);
      ctx.stroke();
    }

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Grating (${state.gratingDensityLpMm}/mm)`, gratingX, axisY - 110);
    ctx.fillStyle = "#6d28d9";
    ctx.font = "600 10.5px 'JetBrains Mono', monospace";
    ctx.fillText(`d = ${(state.gratingSpacingD * 1e6).toFixed(3)} um`, gratingX, axisY - 96);

    // 6. Detector Screen Carriage on Bench
    const screenTop = 36;
    const screenBottom = railY - 14;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(screenX - 18, railY - 14, 36, 10);
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(screenX - 6, screenTop, 14, screenBottom - screenTop, 4);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Detector Screen", screenX, 24);

    // 7. Diffracted Beams (Exact Physics Angles, Clipped to Bench Screen Envelope)
    if (state.laserActive && snap && snap.valid) {
      const selectedInt = state.selectedOrder === "all" ? null : Number(state.selectedOrder);
      const maxSpanY = 140; // visual semi-height of screen on bench

      snap.ordersTable.forEach((ord) => {
        const isSelected = selectedInt === null || ord.order === selectedInt;
        const thRad = ord.angleRad;
        // Positive theta points upward (-y on canvas)
        const dirX = Math.cos(thRad);
        const dirY = -Math.sin(thRad);

        // Intersect ray with vertical screen plane x = screenX (or top/bottom bounds if steep)
        const dxScreen = screenX - gratingX;
        let hitX = screenX;
        let hitY = axisY + dirY * (dxScreen / Math.max(0.05, dirX));

        const topLimit = screenTop + 6;
        const botLimit = screenBottom - 8;
        let onScreenSurface = true;
        if (hitY < topLimit || hitY > botLimit) {
          onScreenSurface = false;
          const tBound = hitY < topLimit
            ? (topLimit - axisY) / dirY
            : (botLimit - axisY) / dirY;
          hitX = Math.min(screenX, gratingX + dirX * Math.max(20, tBound));
          hitY = hitY < topLimit ? topLimit : botLimit;
        }

        const alpha = isSelected ? (ord.order === 0 ? 0.92 : 0.88) : 0.25;
        ctx.save();
        if (isSelected) {
          ctx.strokeStyle = beamColor.rgba(0.22);
          ctx.lineWidth = ord.order === 0 ? 8 : 6;
          ctx.beginPath();
          ctx.moveTo(gratingX, axisY);
          ctx.lineTo(hitX, hitY);
          ctx.stroke();
        } else {
          ctx.setLineDash([4, 4]);
        }

        ctx.strokeStyle = beamColor.rgba(alpha);
        ctx.lineWidth = isSelected ? 2.4 : 1.3;
        ctx.beginPath();
        ctx.moveTo(gratingX, axisY);
        ctx.lineTo(hitX, hitY);
        ctx.stroke();
        ctx.restore();

        // Impact spot on screen + clean order badge
        if (onScreenSurface) {
          ctx.fillStyle = beamColor.hex;
          ctx.beginPath();
          ctx.arc(screenX - 4, hitY, isSelected ? 4.5 : 3, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isSelected || Math.abs(ord.order) <= 2) {
          const signTxt = ord.order > 0 ? `+${ord.order}` : `${ord.order}`;
          const labelTxt = `m=${signTxt} (${ord.angleDeg.toFixed(1)} deg)`;
          ctx.fillStyle = isSelected ? "#3b0764" : "#64748b";
          ctx.font = isSelected ? "700 10.5px 'JetBrains Mono', monospace" : "600 9.5px 'JetBrains Mono', monospace";
          if (onScreenSurface) {
            ctx.textAlign = "left";
            ctx.fillText(labelTxt, screenX + 12, Math.max(44, Math.min(railY - 40, hitY + 3)));
          } else {
            ctx.textAlign = "right";
            ctx.fillText(labelTxt, hitX - 8, hitY < axisY ? hitY + 14 : hitY - 16);
          }
        }
      });

      // Highlight diffraction angle arc for active non-zero order
      if (selectedInt !== null) {
        const selEntry = snap.ordersTable.find((o) => o.order === selectedInt);
        if (selEntry && Math.abs(selEntry.angleRad) > 0.01) {
          const arcR = 72;
          ctx.save();
          ctx.strokeStyle = "#6d28d9";
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (selEntry.angleRad >= 0) {
            ctx.arc(gratingX, axisY, arcR, -selEntry.angleRad, 0);
          } else {
            ctx.arc(gratingX, axisY, arcR, 0, -selEntry.angleRad);
          }
          ctx.stroke();

          const midAng = -selEntry.angleRad * 0.5;
          ctx.fillStyle = "#4c1d95";
          ctx.font = "700 11px 'JetBrains Mono', monospace";
          ctx.textAlign = "left";
          ctx.fillText(
            `theta = ${selEntry.angleDeg.toFixed(2)} deg`,
            gratingX + (arcR + 8) * Math.cos(midAng),
            axisY + (arcR + 8) * Math.sin(midAng)
          );
          ctx.restore();
        } else if (!selEntry) {
          // Physical cutoff banner cleanly rendered inside bench
          ctx.fillStyle = "rgba(254, 242, 242, 0.94)";
          ctx.strokeStyle = "#dc2626";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(gratingX + 24, 44, 300, 34, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#991b1b";
          ctx.font = "700 11.5px Inter, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(`Order m=${selectedInt} is NOT physically allowed (|sin theta| > 1)`, gratingX + 36, 65);
        }
      }
    } else if (!state.laserActive) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
      ctx.fillRect(gratingX + 30, axisY - 18, 250, 36);
      ctx.fillStyle = "#475569";
      ctx.font = "700 12px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Laser Source OFF — Click 'Laser ON' to energize", gratingX + 42, axisY + 5);
    }

    // end of renderBench
  }

  // =========================================================================
  // CANVAS 2: FRONTAL DETECTOR SCREEN + MILLIMETER SCALE + INTERACTIVE CALIPER
  // =========================================================================
  function screenYToPixelX(yMeters) {
    const padX = 44;
    const usableW = SCREEN_W - padX * 2;
    const halfSpan = state.screenHalfSpanM;
    return padX + ((yMeters + halfSpan) / (2 * halfSpan)) * usableW;
  }

  function pixelXToScreenY(px) {
    const padX = 44;
    const usableW = SCREEN_W - padX * 2;
    const halfSpan = state.screenHalfSpanM;
    const norm = (px - padX) / usableW;
    return (norm * 2 - 1) * halfSpan;
  }

  function renderScreenFrontal() {
    if (!screenCtx) return;
    const ctx = screenCtx;
    const snap = state.evalSnapshot || evaluatePhysics();
    const wlNm = getEffectiveWavelengthNm();
    const wlM = nmToM(wlNm);
    const beamColor = wavelengthNmToColor(wlNm);
    const padX = 44;
    const usableW = SCREEN_W - padX * 2;
    const halfSpan = state.screenHalfSpanM;

    ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);

    // Dark high-contrast optical detector housing
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Header label inside detector bar
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(
      `Detector Screen Pattern (Span: -${(halfSpan * 100).toFixed(0)} cm to +${(halfSpan * 100).toFixed(0)} cm) — Click any bright fringe to measure y`,
      14,
      19
    );

    const bandTop = 32;
    const bandH = 92;
    const rulerY = 148;

    // Subtle viewing track background
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(padX, bandTop, usableW, bandH);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, bandTop, usableW, bandH);

    if (state.laserActive && snap && snap.valid) {
      const incidentRad = degToRad(state.incidentAngleDeg);
      const slitWidthM = state.useFiniteSlitEnvelope ? state.slitRatio * snap.gratingSpacingM : null;

      // Render optical interference spots & subtle finite-N linewidth
      // Base continuous intensity slice plus crisp finite-N core glow for each principal order
      const nScaleSigmaPx = Math.max(1.6, Math.min(6.5, 48 / Math.sqrt(state.numLinesN)));

      for (let px = padX; px <= padX + usableW; px += 2) {
        const yM = pixelXToScreenY(px);
        const thetaRad = Math.atan2(yM, state.screenDistanceM);
        const res = computeIntensityAtAngle({
          angleRad: thetaRad,
          wavelengthM: wlM,
          gratingSpacingM: snap.gratingSpacingM,
          numLinesN: Math.min(state.numLinesN, 400), // visible secondary ripple hint at low N
          incidentAngleRad: incidentRad,
          slitWidthM,
          useFiniteSlitEnvelope: state.useFiniteSlitEnvelope
        });
        const I = res.valid ? res.value : 0;
        if (I > 0.005) {
          const bandGrad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
          bandGrad.addColorStop(0, beamColor.rgba(0.05 * I));
          bandGrad.addColorStop(0.5, beamColor.rgba(0.95 * Math.pow(I, 0.55)));
          bandGrad.addColorStop(1, beamColor.rgba(0.05 * I));
          ctx.fillStyle = bandGrad;
          ctx.fillRect(px - 1, bandTop, 2, bandH);
        }
      }

      // Overlay sharp high-luminance maxima at exact propagating orders within visible window
      const pulse = 0.92 + 0.08 * Math.sin(pulsePhase * 2.5);
      let offLeft = 0;
      let offRight = 0;

      snap.ordersTable.forEach((ord) => {
        if (ord.screenPosM === null || Math.abs(ord.screenPosM) > halfSpan) {
          if ((ord.screenPosM !== null && ord.screenPosM < 0) || ord.angleRad < 0) offLeft += 1;
          else offRight += 1;
          return;
        }

        const fx = screenYToPixelX(ord.screenPosM);
        // Check single-slit envelope weighting if active
        let envelopeFactor = 1.0;
        if (state.useFiniteSlitEnvelope && slitWidthM) {
          const envRes = computeIntensityAtAngle({
            angleRad: ord.angleRad,
            wavelengthM: wlM,
            gratingSpacingM: snap.gratingSpacingM,
            numLinesN: state.numLinesN,
            incidentAngleRad: incidentRad,
            slitWidthM,
            useFiniteSlitEnvelope: true
          });
          envelopeFactor = envRes.valid ? envRes.value : 1.0;
        }

        const spotAlpha = Math.max(0.08, envelopeFactor) * pulse;
        const glowW = nScaleSigmaPx * 4.5;
        const glow = ctx.createRadialGradient(fx, bandTop + bandH / 2, 1, fx, bandTop + bandH / 2, glowW);
        glow.addColorStop(0, `rgba(255,255,255,${0.95 * spotAlpha})`);
        glow.addColorStop(0.32, beamColor.rgba(0.88 * spotAlpha));
        glow.addColorStop(1, beamColor.rgba(0));

        ctx.fillStyle = glow;
        ctx.fillRect(fx - glowW, bandTop + 4, glowW * 2, bandH - 8);

        // Crisp vertical slit core
        ctx.strokeStyle = beamColor.rgba(spotAlpha);
        ctx.lineWidth = Math.max(1.5, nScaleSigmaPx * 0.7);
        ctx.beginPath();
        ctx.moveTo(fx, bandTop + 8);
        ctx.lineTo(fx, bandTop + bandH - 8);
        ctx.stroke();

        // Order label pill above/below core
        const isSel = String(state.selectedOrder) === String(ord.order);
        ctx.fillStyle = isSel ? "#facc15" : "#e2e8f0";
        ctx.font = isSel ? "800 10.5px 'JetBrains Mono', monospace" : "600 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        const signTxt = ord.order > 0 ? `+${ord.order}` : `${ord.order}`;
        ctx.fillText(`m=${signTxt}`, fx, bandTop + 14);
      });

      if (offLeft > 0) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`<< ${offLeft} order(s) < -${(halfSpan * 100).toFixed(0)}cm`, padX + 6, bandTop + bandH - 8);
      }
      if (offRight > 0) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText(`${offRight} order(s) > +${(halfSpan * 100).toFixed(0)}cm >>`, padX + usableW - 6, bandTop + bandH - 8);
      }
    }

    // Calibrated linear ruler below detector track
    ctx.strokeStyle = "#94a3b8";
    ctx.fillStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, rulerY);
    ctx.lineTo(padX + usableW, rulerY);
    ctx.stroke();

    const maxCm = Math.floor(halfSpan * 100);
    const labelStepCm = maxCm > 140 ? 40 : 20;
    const tickStepCm = 10;

    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let cm = -Math.floor(maxCm / tickStepCm) * tickStepCm; cm <= maxCm; cm += tickStepCm) {
      const rx = screenYToPixelX(cm / 100);
      if (rx < padX || rx > padX + usableW) continue;
      const isZero = cm === 0;
      const isMajor = cm % labelStepCm === 0;
      ctx.strokeStyle = isZero ? "#facc15" : "#64748b";
      ctx.lineWidth = isZero ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(rx, rulerY - (isMajor ? 8 : 4));
      ctx.lineTo(rx, rulerY + (isMajor ? 8 : 4));
      ctx.stroke();
      if (isMajor || isZero) {
        ctx.fillStyle = isZero ? "#facc15" : "#cbd5e1";
        ctx.fillText(`${cm > 0 ? "+" : ""}${cm} cm`, rx, rulerY + 24);
      }
    }

    // Interactive Crosshair Caliper Line if measuredY_M is active
    if (state.measuredY_M !== null && Math.abs(state.measuredY_M) <= halfSpan) {
      const cx = screenYToPixelX(state.measuredY_M);
      ctx.save();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, bandTop - 4);
      ctx.lineTo(cx, rulerY + 10);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.arc(cx, bandTop + bandH / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = "#bae6fd";
      ctx.font = "700 10.5px 'JetBrains Mono', monospace";
      ctx.textAlign = cx > SCREEN_W - 140 ? "right" : "left";
      ctx.fillText(
        `y = ${(state.measuredY_M * 100).toFixed(2)} cm (m=${state.measuredOrderUsed})`,
        cx + (cx > SCREEN_W - 140 ? -8 : 8),
        rulerY - 12
      );
      ctx.restore();
    }
  }

  // =========================================================================
  // CANVAS 3-5: THREE QUANTITATIVE WAVE OPTICS GRAPHS
  // =========================================================================
  function drawGraphShell(ctx, title, xLabel, yLabel) {
    ctx.clearRect(0, 0, GRAPH_W, GRAPH_H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, GRAPH_W, GRAPH_H);

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 12.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, 14, 21);

    const plot = { l: 54, r: GRAPH_W - 18, t: 36, b: GRAPH_H - 40 };
    plot.w = plot.r - plot.l;
    plot.h = plot.b - plot.t;

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(plot.l, plot.t, plot.w, plot.h);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(plot.l, plot.t, plot.w, plot.h);

    ctx.fillStyle = "#475569";
    ctx.font = "600 10.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(xLabel, plot.l + plot.w / 2, GRAPH_H - 10);

    ctx.save();
    ctx.translate(15, plot.t + plot.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();

    return plot;
  }

  function renderGraphIntensity() {
    if (!graphIntCtx) return;
    const ctx = graphIntCtx;
    const snap = state.evalSnapshot || evaluatePhysics();
    const wlNm = getEffectiveWavelengthNm();
    const wlM = nmToM(wlNm);
    const beamColor = wavelengthNmToColor(wlNm);
    const halfSpanM = state.screenHalfSpanM;
    const halfCm = halfSpanM * 100;

    const plot = drawGraphShell(
      ctx,
      "1. Intensity Profile I(y) vs Screen Position",
      "Screen Position y (cm)",
      "Relative Intensity I / I0"
    );

    if (!snap || !snap.valid) return;

    // Gridlines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#64748b";

    for (let v = 0; v <= 1.0; v += 0.25) {
      const py = plot.b - v * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.l, py);
      ctx.lineTo(plot.r, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(v.toFixed(2), plot.l - 5, py + 3);
    }

    const xTicks = [-1, -0.5, 0, 0.5, 1];
    xTicks.forEach((frac) => {
      const px = plot.l + ((frac + 1) / 2) * plot.w;
      ctx.beginPath();
      ctx.moveTo(px, plot.t);
      ctx.lineTo(px, plot.b);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(`${(frac * halfCm).toFixed(0)}`, px, plot.b + 13);
    });

    // Dense adaptive sampling: uniform points + exact Rayleigh lobe stencil around every propagating maximum
    const samplesY = [];
    for (let i = 0; i <= 260; i++) {
      samplesY.push(-halfSpanM + (i / 260) * (2 * halfSpanM));
    }
    const incidentRad = degToRad(state.incidentAngleDeg);
    const slitWidthM = state.useFiniteSlitEnvelope ? state.slitRatio * snap.gratingSpacingM : null;

    snap.ordersTable.forEach((ord) => {
      if (ord.screenPosM !== null && Math.abs(ord.screenPosM) <= halfSpanM) {
        const cosTh = Math.max(0.15, Math.cos(ord.angleRad));
        const lobeHalfW = Math.max(0.0002, (state.screenDistanceM * wlM) / (state.numLinesN * snap.gratingSpacingM * cosTh * cosTh * cosTh));
        const relSteps = [-3, -2.5, -2, -1.5, -1.2, -1, -0.75, -0.5, -0.3, -0.15, 0, 0.15, 0.3, 0.5, 0.75, 1, 1.2, 1.5, 2, 2.5, 3];
        relSteps.forEach((f) => {
          const yVal = ord.screenPosM + f * lobeHalfW;
          if (Math.abs(yVal) <= halfSpanM) samplesY.push(yVal);
        });
        samplesY.push(ord.screenPosM);
      }
    });
    samplesY.sort((a, b) => a - b);

    ctx.strokeStyle = beamColor.hex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    samplesY.forEach((yM, idx) => {
      const thetaRad = Math.atan2(yM, state.screenDistanceM);
      const iRes = computeIntensityAtAngle({
        angleRad: thetaRad,
        wavelengthM: wlM,
        gratingSpacingM: snap.gratingSpacingM,
        numLinesN: state.numLinesN,
        incidentAngleRad: incidentRad,
        slitWidthM,
        useFiniteSlitEnvelope: state.useFiniteSlitEnvelope
      });
      const I = iRes.valid ? iRes.value : 0;
      const px = plot.l + ((yM + halfSpanM) / (2 * halfSpanM)) * plot.w;
      const py = plot.b - I * (plot.h - 8);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  function renderGraphAngleVsWavelength() {
    if (!graphAngleWlCtx) return;
    const ctx = graphAngleWlCtx;
    const snap = state.evalSnapshot || evaluatePhysics();
    const plot = drawGraphShell(
      ctx,
      "2. Diffraction Angle |theta| vs Wavelength",
      "Wavelength lambda (nm)",
      "|theta_m| (degrees)"
    );

    if (!snap || !snap.valid) return;

    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#64748b";

    for (let deg = 0; deg <= 90; deg += 15) {
      const py = plot.b - (deg / 90) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.l, py);
      ctx.lineTo(plot.r, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(`${deg}`, plot.l - 5, py + 3);
    }

    for (let wl = 400; wl <= 700; wl += 50) {
      const px = plot.l + ((wl - 400) / 300) * plot.w;
      ctx.beginPath();
      ctx.moveTo(px, plot.t);
      ctx.lineTo(px, plot.b);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(`${wl}`, px, plot.b + 13);
    }

    const orderColors = ["#6d28d9", "#0ea5e9", "#10b981"];
    const incidentRad = degToRad(state.incidentAngleDeg);
    [1, 2, 3].forEach((m, idx) => {
      ctx.strokeStyle = orderColors[idx];
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let wl = 400; wl <= 700; wl += 5) {
        const res = computeDiffractionAngle({
          wavelengthM: nmToM(wl),
          gratingSpacingM: snap.gratingSpacingM,
          order: m,
          incidentAngleRad: incidentRad
        });
        if (res.valid) {
          const px = plot.l + ((wl - 400) / 300) * plot.w;
          const py = plot.b - (Math.min(90, Math.abs(res.angleDeg)) / 90) * plot.h;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();

      ctx.fillStyle = orderColors[idx];
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`m=${m}`, plot.l + 8 + idx * 46, plot.t + 14);
    });

    // Vertical marker for current wavelength
    const activeWl = getEffectiveWavelengthNm();
    const curX = plot.l + ((activeWl - 400) / 300) * plot.w;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(curX, plot.t);
    ctx.lineTo(curX, plot.b);
    ctx.stroke();
    ctx.restore();
  }

  function renderGraphPositionVsOrder() {
    if (!graphPosOrderCtx) return;
    const ctx = graphPosOrderCtx;
    const snap = state.evalSnapshot || evaluatePhysics();
    const wlNm = getEffectiveWavelengthNm();
    const beamColor = wavelengthNmToColor(wlNm);

    const plot = drawGraphShell(
      ctx,
      "3. Screen Position y_m vs Diffraction Order m",
      "Allowed Diffraction Order m",
      "Screen Position y_m (cm)"
    );

    if (!snap || !snap.valid || snap.ordersTable.length === 0) return;

    const orders = snap.ordersTable;
    const minM = Math.min(-1, orders[0].order);
    const maxM = Math.max(1, orders[orders.length - 1].order);
    const maxAbsYCm = Math.max(
      25,
      ...orders.map((o) => (o.screenPosCm !== null ? Math.min(250, Math.abs(o.screenPosCm)) : 0))
    );

    // Zero baseline
    const zeroY = plot.t + plot.h / 2;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plot.l, zeroY);
    ctx.lineTo(plot.r, zeroY);
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`+${maxAbsYCm.toFixed(0)}`, plot.l - 5, plot.t + 10);
    ctx.fillText("0", plot.l - 5, zeroY + 3);
    ctx.fillText(`-${maxAbsYCm.toFixed(0)}`, plot.l - 5, plot.b - 2);

    // Connect discrete allowed orders + highlight active
    ctx.strokeStyle = "rgba(109, 40, 217, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    orders.forEach((ord, idx) => {
      const mNorm = maxM === minM ? 0.5 : (ord.order - minM) / (maxM - minM);
      const px = plot.l + 18 + mNorm * (plot.w - 36);
      const rawCm = ord.screenPosCm ?? (ord.angleRad >= 0 ? maxAbsYCm : -maxAbsYCm);
      const clampedY = Math.max(-maxAbsYCm, Math.min(maxAbsYCm, rawCm));
      const py = zeroY - (clampedY / maxAbsYCm) * (plot.h * 0.44);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    orders.forEach((ord) => {
      const mNorm = maxM === minM ? 0.5 : (ord.order - minM) / (maxM - minM);
      const px = plot.l + 18 + mNorm * (plot.w - 36);
      const rawCm = ord.screenPosCm ?? (ord.angleRad >= 0 ? maxAbsYCm : -maxAbsYCm);
      const clampedY = Math.max(-maxAbsYCm, Math.min(maxAbsYCm, rawCm));
      const py = zeroY - (clampedY / maxAbsYCm) * (plot.h * 0.44);

      const isActive = String(state.selectedOrder) === String(ord.order);
      ctx.fillStyle = isActive ? "#f59e0b" : beamColor.hex;
      ctx.beginPath();
      ctx.arc(px, py, isActive ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#334155";
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${ord.order > 0 ? "+" : ""}${ord.order}`, px, plot.b + 13);
    });
  }

  function renderGraphs() {
    renderGraphIntensity();
    renderGraphAngleVsWavelength();
    renderGraphPositionVsOrder();
  }

  // =========================================================================
  // DOM TELEMETRY, TABLES, MODAL & VALIDATION UPDATES
  // =========================================================================
  function setText(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function updateDomTelemetry() {
    const snap = state.evalSnapshot || evaluatePhysics();
    const wlNm = getEffectiveWavelengthNm();
    const beamColor = wavelengthNmToColor(wlNm);

    // Status pill & header toggle
    const statusPill = document.getElementById("dg-status-pill");
    const mStr = state.selectedOrder === "all" ? "All" : `${Number(state.selectedOrder) > 0 ? "+" : ""}${state.selectedOrder}`;
    if (statusPill) {
      statusPill.textContent = state.laserActive
        ? `Laser ON • m = ${mStr}`
        : "Laser OFF • Standby";
      statusPill.className = `dg-pill ${state.laserActive ? "status-on" : "status-off"}`;
    }

    const chip = document.getElementById("dg-color-chip");
    if (chip) {
      chip.style.background = state.isMysteryMode ? "#64748b" : beamColor.hex;
    }

    setText("dg-wl-val", state.isMysteryMode ? "??? nm (Unknown Tube)" : `${state.wavelengthNm} nm`);
    const wlSlider = document.getElementById("dg-wl-slider");
    const wlInput = document.getElementById("dg-wl-input");
    if (wlSlider) wlSlider.value = state.wavelengthNm;
    if (wlInput && document.activeElement !== wlInput) wlInput.value = state.wavelengthNm;

    document.querySelectorAll(".dg-wl-preset-btn").forEach((btn) => {
      btn.classList.toggle("active", !state.isMysteryMode && Number(btn.getAttribute("data-wl")) === state.wavelengthNm);
    });

    setText("dg-density-val", `${state.gratingDensityLpMm} lines/mm`);
    setText("dg-spacing-val", `d = ${(state.gratingSpacingD * 1e6).toFixed(3)} µm`);
    const dSlider = document.getElementById("dg-density-slider");
    const dInput = document.getElementById("dg-density-input");
    if (dSlider) dSlider.value = state.gratingDensityLpMm;
    if (dInput && document.activeElement !== dInput) dInput.value = state.gratingDensityLpMm;

    document.querySelectorAll(".dg-density-preset-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.getAttribute("data-density")) === state.gratingDensityLpMm);
    });

    const distCm = Math.round(state.screenDistanceM * 100);
    setText("dg-dist-val", `${state.screenDistanceM.toFixed(2)} m (${distCm} cm)`);
    const distSlider = document.getElementById("dg-dist-slider");
    const distInput = document.getElementById("dg-dist-input");
    if (distSlider) distSlider.value = state.screenDistanceM.toFixed(2);
    if (distInput && document.activeElement !== distInput) distInput.value = distCm;

    setText(
      "dg-alpha-val",
      Math.abs(state.incidentAngleDeg) < 0.05
        ? "0.0° (Normal)"
        : `${state.incidentAngleDeg > 0 ? "+" : ""}${state.incidentAngleDeg.toFixed(1)}°`
    );
    const alphaSlider = document.getElementById("dg-alpha-slider");
    const alphaInput = document.getElementById("dg-alpha-input");
    if (alphaSlider) alphaSlider.value = state.incidentAngleDeg;
    if (alphaInput && document.activeElement !== alphaInput) alphaInput.value = state.incidentAngleDeg;

    setText("dg-lines-val", `${state.numLinesN} lines`);
    const linesSlider = document.getElementById("dg-lines-slider");
    const linesInput = document.getElementById("dg-lines-input");
    if (linesSlider) linesSlider.value = state.numLinesN;
    if (linesInput && document.activeElement !== linesInput) linesInput.value = state.numLinesN;

    setText("dg-slit-val", `a = ${state.slitRatio.toFixed(2)} d`);
    const chkEnv = document.getElementById("dg-chk-slit-envelope");
    if (chkEnv) chkEnv.checked = state.useFiniteSlitEnvelope;

    setText("dg-order-val", state.selectedOrder === "all" ? "All Allowed" : `m = ${mStr}`);

    // Allowed Order Buttons: disable unphysical orders honestly
    const allowedSet = new Set(snap && snap.valid && Array.isArray(snap.allowedOrders) ? snap.allowedOrders : []);
    document.querySelectorAll(".dg-order-select-btn").forEach((btn) => {
      const val = btn.getAttribute("data-order");
      btn.classList.toggle("active", val === String(state.selectedOrder));
      if (val === "all") {
        btn.disabled = !snap || !snap.valid || allowedSet.size === 0;
      } else {
        btn.disabled = !allowedSet.has(Number(val));
      }
    });

    // Laser toggle button
    const btnLaser = document.getElementById("dg-btn-toggle-laser");
    if (btnLaser) {
      btnLaser.classList.toggle("active", state.laserActive);
      btnLaser.textContent = state.laserActive ? "Laser ON" : "Laser OFF";
    }

    // Measure mode button
    const btnMeasure = document.getElementById("dg-btn-measure-mode");
    if (btnMeasure) {
      btnMeasure.textContent = state.measureMode ? "Measure Mode: ON" : "Measure Mode: OFF";
      btnMeasure.classList.toggle("btn-primary", state.measureMode);
    }

    // Caliper Readout Bar
    if (state.measuredY_M !== null) {
      setText("dg-meas-y", `${(state.measuredY_M * 100).toFixed(2)} cm (${(state.measuredY_M * 1000).toFixed(1)} mm)`);
      setText("dg-meas-theta", `${state.measuredThetaDeg.toFixed(2)}°`);
      setText(
        "dg-meas-wl",
        state.measuredWlNm !== null
          ? `${state.measuredWlNm.toFixed(1)} nm (m=${state.measuredOrderUsed})`
          : `N/A (m=${state.measuredOrderUsed})`
      );
    } else {
      setText("dg-meas-y", "Click any fringe on screen");
      setText("dg-meas-theta", "--");
      setText("dg-meas-wl", "--");
    }

    // Validation banner
    const valBox = document.getElementById("dg-validation-box");
    const selRes = snap?.selectedOrderResult;
    if (valBox) {
      if (!snap || !snap.valid) {
        valBox.textContent = snap?.error || "Input parameters exceed validated laboratory range.";
        valBox.classList.remove("hidden");
      } else if (state.selectedOrder !== "all" && (!selRes || !selRes.valid)) {
        valBox.textContent = `Order m = ${mStr} is not physically allowed: ${selRes?.error || "|sin(theta)| > 1"}`;
        valBox.classList.remove("hidden");
      } else {
        valBox.classList.add("hidden");
      }
    }

    // 10-Card Dashboard
    if (snap && snap.valid) {
      setText("dg-hud-spacing", `${snap.gratingSpacingUm.toFixed(3)} µm`);
      setText("dg-kpi-order", state.selectedOrder === "all" ? "All" : mStr);
      const ordRange = `${snap.minOrder} to ${snap.maxPosOrder >= 0 ? "+" : ""}${snap.maxPosOrder}`;
      setText("dg-max-order-val", ordRange);
      setText("dg-hud-limits", `${snap.allowedOrders.length} principal maxima`);
      setText("dg-kpi-incident", `${state.incidentAngleDeg.toFixed(2)}°`);

      if (selRes && selRes.valid) {
        setText("dg-angle-val", `${selRes.angleDeg.toFixed(2)}°`);
        setText("dg-kpi-sin", Math.sin(selRes.angleRad).toFixed(4));
        setText("dg-fringe-val", selRes.screenPosCm !== null ? `${selRes.screenPosCm >= 0 ? "+" : ""}${selRes.screenPosCm.toFixed(2)} cm` : "Beyond Edge");
        setText("dg-dispersion-val", selRes.dispersionMradPerNm !== null ? `${selRes.dispersionMradPerNm.toFixed(3)} mrad/nm` : "N/A");
        setText("dg-kpi-resolving", `${selRes.resolvingPower.toLocaleString()}`);
        setText("dg-kpi-status", state.laserActive ? "Order Valid" : "Laser Standby");
      } else {
        setText("dg-angle-val", "Not Allowed");
        setText("dg-kpi-sin", "> 1.000");
        setText("dg-fringe-val", "No Propagating Spot");
        setText("dg-dispersion-val", "N/A");
        setText("dg-kpi-resolving", "N/A");
        setText("dg-kpi-status", "Order Not Allowed");
      }

      // Allowed Orders Table
      const tbody = document.getElementById("dg-orders-tbody");
      if (tbody) {
        tbody.innerHTML = snap.ordersTable
          .map((o) => {
            const isActive = String(state.selectedOrder) === String(o.order);
            const sign = o.order > 0 ? "+" : "";
            const posText = o.screenPosCm !== null ? `${o.screenPosCm >= 0 ? "+" : ""}${o.screenPosCm.toFixed(2)} cm` : "At 90 deg";
            const dispText = o.order === 0 || o.dispersionMradPerNm === null ? "0.000" : o.dispersionMradPerNm.toFixed(3);
            return `
              <tr class="${isActive ? "is-active-order" : ""}">
                <td>${sign}${o.order}</td>
                <td>${o.sinTheta.toFixed(4)}</td>
                <td>${o.angleDeg.toFixed(2)}&deg;</td>
                <td>${posText}</td>
                <td>${dispText}</td>
                <td>${o.resolvingPower.toLocaleString()}</td>
                <td>Allowed</td>
              </tr>
            `;
          })
          .join("");
      }

      setText(
        "dg-orders-summary-pill",
        Math.abs(state.incidentAngleDeg) < 0.05
          ? `Symmetric: ${snap.allowedOrders.length} orders`
          : `Oblique alpha = ${state.incidentAngleDeg.toFixed(1)} deg: ${snap.allowedOrders.length} orders`
      );
    }

    // Lab Report Modal fields (#dg-results-modal)
    setText("dg-res-grade", state.challenges.spectroscopyMaster.completed ? "A+" : state.observations.length > 0 ? "A" : "Calibration");
    setText("dg-res-density", `${state.gratingDensityLpMm} lines/mm`);
    setText("dg-res-spacing", `${(state.gratingSpacingD * 1e6).toFixed(3)} um`);
    const validObs = state.observations.filter((o) => o.order !== 0 && Number.isFinite(o.errorPct));
    const avgErr = validObs.length > 0
      ? validObs.reduce((s, o) => s + o.errorPct, 0) / validObs.length
      : 0;
    setText("dg-res-accuracy", `${(100 - avgErr).toFixed(2)}%`);
    setText("dg-res-max-order", `+/- ${state.maxObservableOrder}`);

    checkChallenges();
  }

  function renderAll() {
    evaluatePhysics();
    renderBench();
    renderScreenFrontal();
    renderGraphs();
    updateDomTelemetry();
  }

  // =========================================================================
  // EXPERIMENTAL CALCULATOR (SOLVE WAVELENGTH OR GRATING LINES/MM)
  // =========================================================================
  function runCalculator() {
    const out = document.getElementById("dg-calc-output");
    if (!out) return;

    const m = Number(document.getElementById("dg-calc-order")?.value);
    const L_cm = Number(document.getElementById("dg-calc-dist")?.value);
    const y_cm = Number(document.getElementById("dg-calc-y")?.value);
    const alphaDeg = Number(document.getElementById("dg-calc-alpha")?.value) || 0;

    if (state.calcMode === "wavelength") {
      const density = Number(document.getElementById("dg-calc-density")?.value);
      const res = calculateWavelengthFromMeasurement({
        gratingDensityLpMm: density,
        order: m,
        screenDistanceM: L_cm / 100,
        measuredDisplacementM: y_cm / 100,
        incidentAngleRad: degToRad(alphaDeg)
      });

      if (!res.valid) {
        out.innerHTML = `<strong style="color:#b91c1c;">Validation Error:</strong> ${res.error}`;
        return;
      }
      out.innerHTML = `
        <strong>Computed Wavelength: ${res.wavelengthNm.toFixed(2)} nm</strong> (${res.wavelengthM.toExponential(4)} m)<br>
        Step 1: $d = 10^{-3} / ${density} = ${(res.gratingSpacingM * 1e6).toFixed(4)}\\ \\mu\\text{m}$<br>
        Step 2: $\\theta_m = \\arctan(${y_cm.toFixed(2)} / ${L_cm.toFixed(2)}) = ${res.thetaDeg.toFixed(3)}^\\circ$, $\\sin\\theta_m = ${res.sinTheta.toFixed(5)}$<br>
        Step 3: $\\lambda = d(\\sin\\theta_m - \\sin\\alpha)/m = ${res.wavelengthNm.toFixed(2)}\\ \\text{nm}$
      `;
    } else {
      const wlNm = Number(document.getElementById("dg-calc-wl")?.value);
      const res = calculateGratingDensityFromMeasurement({
        wavelengthM: nmToM(wlNm),
        order: m,
        screenDistanceM: L_cm / 100,
        measuredDisplacementM: y_cm / 100,
        incidentAngleRad: degToRad(alphaDeg)
      });

      if (!res.valid) {
        out.innerHTML = `<strong style="color:#b91c1c;">Validation Error:</strong> ${res.error}`;
        return;
      }
      out.innerHTML = `
        <strong>Computed Grating Density: ${res.densityLpMm.toFixed(2)} lines/mm</strong> (Spacing d = ${res.gratingSpacingUm.toFixed(4)} &mu;m)<br>
        Step 1: $\\theta_m = \\arctan(${y_cm.toFixed(2)} / ${L_cm.toFixed(2)}) = ${res.thetaDeg.toFixed(3)}^\\circ$<br>
        Step 2: $d = m\\lambda / (\\sin\\theta_m - \\sin\\alpha) = ${res.gratingSpacingUm.toFixed(4)}\\ \\mu\\text{m}$
      `;
    }

    try {
      renderMathInDOM(out);
    } catch (e) {}
  }

  function fillCalculatorFromSim() {
    const snap = state.evalSnapshot || evaluatePhysics();
    const orderUse = state.measuredY_M !== null && state.measuredOrderUsed
      ? state.measuredOrderUsed
      : getActiveOrderInt();
    const yCm = state.measuredY_M !== null
      ? state.measuredY_M * 100
      : (snap?.selectedOrderResult?.valid && snap.selectedOrderResult.screenPosCm !== null ? snap.selectedOrderResult.screenPosCm : 33.68);

    const elDensity = document.getElementById("dg-calc-density");
    const elWl = document.getElementById("dg-calc-wl");
    const elOrder = document.getElementById("dg-calc-order");
    const elDist = document.getElementById("dg-calc-dist");
    const elY = document.getElementById("dg-calc-y");
    const elAlpha = document.getElementById("dg-calc-alpha");

    if (elDensity) elDensity.value = state.gratingDensityLpMm;
    if (elWl) elWl.value = state.wavelengthNm;
    if (elOrder) elOrder.value = orderUse === 0 ? 1 : orderUse;
    if (elDist) elDist.value = Math.round(state.screenDistanceM * 100);
    if (elY) elY.value = Number(yCm).toFixed(2);
    if (elAlpha) elAlpha.value = state.incidentAngleDeg;
    runCalculator();
  }

  // =========================================================================
  // CHALLENGES SYSTEM (PRESERVING ALL PERSISTED IDS)
  // =========================================================================
  function checkChallenges() {
    const wl = getEffectiveWavelengthNm();
    const N = state.gratingDensityLpMm;
    const m = getActiveOrderInt();
    const angle = Number.isFinite(state.currentAngleDeg) ? Math.abs(state.currentAngleDeg) : 0;

    if (
      !state.challenges.firstOrder.completed &&
      Math.abs(wl - 633) <= 5 &&
      N === 600 &&
      Math.abs(m) === 1 &&
      Math.abs(angle - 22.3) <= 0.8
    ) {
      completeChallenge("firstOrder", {
        challengeId: "diffraction.firstOrder",
        title: "First-Order Diffraction Calibrated",
        xp: state.challenges.firstOrder.xp,
        badgeId: "badge-diffraction-calibrator",
        badgeTitle: "First-Order Spectroscopist"
      });
    }

    if (
      !state.challenges.highDensity.completed &&
      Math.abs(wl - 532) <= 5 &&
      N === 1000 &&
      Math.abs(m) === 1 &&
      Math.abs(angle - 32.1) <= 1.0
    ) {
      completeChallenge("highDensity", {
        challengeId: "diffraction.highDensity",
        title: "High-Density Grating Dispersion Verified",
        xp: state.challenges.highDensity.xp,
        badgeId: "badge-high-dispersion",
        badgeTitle: "Dispersion Explorer"
      });
    }

    if (
      !state.challenges.secondOrder.completed &&
      Math.abs(wl - 450) <= 5 &&
      N === 600 &&
      Math.abs(m) === 2
    ) {
      completeChallenge("secondOrder", {
        challengeId: "diffraction.secondOrder",
        title: "Second-Order Principal Maximum Resolved",
        xp: state.challenges.secondOrder.xp,
        badgeId: "badge-second-order",
        badgeTitle: "Second-Order Master"
      });
    }
  }

  function completeChallenge(key, challengeData) {
    if (state.challenges[key]?.completed) return;
    state.challenges[key].completed = true;
    saveChallengesToStorage();
    renderChallengesDom();

    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted(challengeData);
    } else if (typeof onXpAwarded === "function") {
      onXpAwarded(challengeData.xp, challengeData.title, undefined, challengeData.challengeId);
      if (typeof showToast === "function") {
        showToast(`Challenge Completed: ${challengeData.title} (+${challengeData.xp} XP)`);
      }
    }
  }

  function renderChallengesDom() {
    const listEl = document.getElementById("dg-challenges-list");
    if (!listEl) return;

    const cards = [
      {
        key: "firstOrder",
        title: "Challenge 1 - First-Order Maxima Calibration",
        desc: "Set He-Ne laser (633 nm) and grating to 600 lines/mm. Obtain the first-order angle (~22.3 deg).",
        xp: state.challenges.firstOrder.xp,
        completed: state.challenges.firstOrder.completed
      },
      {
        key: "highDensity",
        title: "Challenge 2 - High-Density Grating Dispersion",
        desc: "Set Green laser (532 nm) and grating density to 1000 lines/mm at m = +/-1 (~32.1 deg).",
        xp: state.challenges.highDensity.xp,
        completed: state.challenges.highDensity.completed
      },
      {
        key: "secondOrder",
        title: "Challenge 3 - Second-Order Spectral Analysis",
        desc: "Set Blue laser (450 nm) with 600 lines/mm grating and resolve the second-order maximum (m = +/-2).",
        xp: state.challenges.secondOrder.xp,
        completed: state.challenges.secondOrder.completed
      },
      {
        key: "wavelengthShift",
        title: "Challenge 4 - Mystery Tube Identification",
        desc: "Install an unknown gas discharge tube, measure diffraction displacement, and identify its wavelength within +/-5 nm.",
        xp: state.challenges.wavelengthShift.xp,
        completed: state.challenges.wavelengthShift.completed
      },
      {
        key: "spectroscopyMaster",
        title: "Challenge 5 - Precision Spectroscopy Virtuoso",
        desc: "Record at least 4 valid non-zero order observation trials with < 1% wavelength deviation.",
        xp: state.challenges.spectroscopyMaster.xp,
        completed: state.challenges.spectroscopyMaster.completed
      }
    ];

    listEl.innerHTML = cards
      .map(
        (c) => `
      <div class="dg-challenge-card ${c.completed ? "completed" : ""}" data-key="${c.key}">
        <div class="challenge-status-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${
              c.completed
                ? '<polyline points="20 6 9 17 4 12"></polyline>'
                : '<circle cx="12" cy="12" r="9"></circle><polyline points="12 6 12 12 14 14"></polyline>'
            }
          </svg>
        </div>
        <div class="challenge-info">
          <div class="challenge-title-bar">
            <h4>${c.title}</h4>
            <span class="challenge-xp-badge">+${c.xp} XP</span>
          </div>
          <p>${c.desc}</p>
        </div>
      </div>`
      )
      .join("");
  }

  function hydrateChallenges(completedIds) {
    if (!Array.isArray(completedIds)) return;
    const set = new Set(completedIds);
    let changed = false;
    ["firstOrder", "highDensity", "secondOrder", "wavelengthShift", "spectroscopyMaster"].forEach((k) => {
      if (set.has(`diffraction.${k}`) && !state.challenges[k].completed) {
        state.challenges[k].completed = true;
        changed = true;
      }
    });
    if (changed) {
      saveChallengesToStorage();
      renderChallengesDom();
    }
  }

  function saveChallengesToStorage() {
    try {
      localStorage.setItem("physix_dg_challenges", JSON.stringify(state.challenges));
    } catch (e) {}
  }

  function loadChallengesFromStorage() {
    try {
      const saved = localStorage.getItem("physix_dg_challenges");
      if (saved) {
        const parsed = JSON.parse(saved);
        Object.keys(parsed).forEach((k) => {
          if (state.challenges[k] && typeof parsed[k]?.completed === "boolean") {
            state.challenges[k].completed = parsed[k].completed;
          }
        });
      }
    } catch (e) {}
  }

  // =========================================================================
  // OBSERVATION LOGBOOK & CSV / PDF EXPORTS
  // =========================================================================
  function recordObservation() {
    if (!state.powerOn || !state.laserActive) {
      if (typeof showToast === "function") {
        showToast("Turn Laser ON before recording an observation.");
      }
      return;
    }

    const snap = state.evalSnapshot || evaluatePhysics();
    if (!snap || !snap.valid) {
      if (typeof showToast === "function") {
        showToast("Current parameters are invalid.");
      }
      return;
    }

    const useCaliper = state.measuredY_M !== null && state.measuredOrderUsed !== null;
    const m = useCaliper ? state.measuredOrderUsed : getActiveOrderInt();
    const wlTrue = getEffectiveWavelengthNm();
    const d = snap.gratingSpacingM;
    const L = state.screenDistanceM;
    const alphaRad = degToRad(state.incidentAngleDeg);

    // Check order physical validity
    const theoRes = computeDiffractionAngle({
      wavelengthM: nmToM(wlTrue),
      gratingSpacingM: d,
      order: m,
      incidentAngleRad: alphaRad
    });

    if (!theoRes.valid) {
      if (typeof showToast === "function") {
        showToast(`Order m = ${m} is not physically allowed under current grating/wavelength!`);
      }
      return;
    }

    const posRes = computeScreenPosition({ screenDistanceM: L, angleRad: theoRes.angleRad });
    const yMeasM = useCaliper ? state.measuredY_M : posRes.value;
    const thetaMeasDeg = useCaliper ? state.measuredThetaDeg : theoRes.angleDeg;

    let calcWlNm = wlTrue;
    let errorPct = 0;
    if (m !== 0) {
      const calcRes = calculateWavelengthFromMeasurement({
        gratingSpacingM: d,
        order: m,
        screenDistanceM: L,
        measuredDisplacementM: yMeasM,
        incidentAngleRad: alphaRad
      });
      if (calcRes.valid) {
        calcWlNm = calcRes.wavelengthNm;
        errorPct = Math.abs((calcWlNm - wlTrue) / wlTrue) * 100;
      }
    }

    const obsEntry = {
      id: Date.now(),
      run: state.observations.length + 1,
      wavelengthNominal: wlTrue,
      densityLpMm: state.gratingDensityLpMm,
      spacingMicrons: Number((d * 1e6).toFixed(3)),
      order: m,
      angleDeg: Number(thetaMeasDeg.toFixed(2)),
      theoAngleDeg: Number(theoRes.angleDeg.toFixed(2)),
      distanceL: Number(L.toFixed(2)),
      fringePositionCm: Number((yMeasM * 100).toFixed(2)),
      wavelengthCalculated: m === 0 ? wlTrue : Number(calcWlNm.toFixed(1)),
      errorPct: Number(errorPct.toFixed(2)),
      time: new Date().toTimeString().split(" ")[0]
    };

    state.observations.unshift(obsEntry);
    saveObservationsToStorage();
    renderObservationsTable();

    if (typeof showToast === "function") {
      showToast(`Trial #${obsEntry.run} logged: calc lambda = ${obsEntry.wavelengthCalculated} nm (err ${obsEntry.errorPct}%)`);
    }

    if (!state.challenges.spectroscopyMaster.completed) {
      const accurateTrials = state.observations.filter((o) => o.errorPct <= 1.0 && o.order !== 0);
      if (accurateTrials.length >= state.challenges.spectroscopyMaster.requiredLogs) {
        completeChallenge("spectroscopyMaster", {
          challengeId: "diffraction.spectroscopyMaster",
          title: "Precision Spectroscopy Virtuoso",
          xp: state.challenges.spectroscopyMaster.xp,
          badgeId: "badge-diffraction-master",
          badgeTitle: "Diffraction Spectroscopist"
        });
      }
    }

    if (typeof onExperimentRecorded === "function") {
      onExperimentRecorded("diffraction-grating", {
        type: "observation",
        wavelength: wlTrue,
        density: state.gratingDensityLpMm,
        trials: state.observations.length
      });
    }
  }

  function renderObservationsTable() {
    const tbody = document.getElementById("dg-obs-tbody");
    const emptyState = document.getElementById("dg-obs-empty");
    const tableEl = document.getElementById("dg-obs-table");
    const countBadge = document.getElementById("dg-obs-count-badge");

    if (countBadge) {
      countBadge.textContent = `${state.observations.length} Trial${state.observations.length === 1 ? "" : "s"}`;
    }
    if (!tbody || !emptyState || !tableEl) return;

    if (state.observations.length === 0) {
      emptyState.classList.remove("hidden");
      tableEl.classList.add("hidden");
      tbody.innerHTML = "";
      return;
    }

    emptyState.classList.add("hidden");
    tableEl.classList.remove("hidden");

    tbody.innerHTML = state.observations
      .map(
        (o, idx) => `
      <tr>
        <td>#${o.run}</td>
        <td>${o.wavelengthNominal} nm</td>
        <td>${o.densityLpMm} /mm</td>
        <td>${o.spacingMicrons} &mu;m</td>
        <td>${o.order >= 0 ? "+" : ""}${o.order}</td>
        <td>${o.angleDeg.toFixed(2)}&deg;</td>
        <td>${(o.theoAngleDeg ?? o.angleDeg).toFixed(2)}&deg;</td>
        <td>${o.distanceL.toFixed(2)} m</td>
        <td>${o.fringePositionCm >= 0 ? "+" : ""}${o.fringePositionCm.toFixed(2)} cm</td>
        <td>${o.order === 0 ? "N/A (m=0)" : `${o.wavelengthCalculated} nm`}</td>
        <td>${o.errorPct.toFixed(2)}%</td>
        <td>${o.time}</td>
        <td><button type="button" class="dg-control-btn" data-del-dg-obs="${idx}">Delete</button></td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-del-dg-obs]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-del-dg-obs"));
        if (!Number.isNaN(idx) && idx >= 0 && idx < state.observations.length) {
          state.observations.splice(idx, 1);
          saveObservationsToStorage();
          renderObservationsTable();
        }
      });
    });
  }

  function clearObservations() {
    if (state.observations.length === 0) return;
    state.observations = [];
    saveObservationsToStorage();
    renderObservationsTable();
    if (typeof showToast === "function") {
      showToast("Cleared Diffraction Grating observation logbook.");
    }
  }

  function saveObservationsToStorage() {
    try {
      localStorage.setItem("physix_dg_observations", JSON.stringify(state.observations));
    } catch (e) {}
  }

  function loadObservationsFromStorage() {
    try {
      const saved = localStorage.getItem("physix_dg_observations");
      if (saved) state.observations = JSON.parse(saved);
    } catch (e) {}
  }

  function exportObservationsCsv() {
    if (state.observations.length === 0) {
      if (typeof showToast === "function") showToast("No observation records to export.");
      return;
    }
    const headers = [
      "Trial",
      "Nominal Wavelength (nm)",
      "Grating Density (lines/mm)",
      "Spacing d (um)",
      "Order m",
      "Measured Angle theta (deg)",
      "Theoretical Angle theta (deg)",
      "Screen Distance L (m)",
      "Screen Position y (cm)",
      "Calculated Wavelength (nm)",
      "Error (%)",
      "Timestamp"
    ];
    const rows = state.observations.map((o) => [
      o.run,
      o.wavelengthNominal,
      o.densityLpMm,
      o.spacingMicrons,
      o.order,
      o.angleDeg,
      o.theoAngleDeg ?? o.angleDeg,
      o.distanceL,
      o.fringePositionCm,
      o.wavelengthCalculated,
      o.errorPct,
      o.time
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `PhysiX_Diffraction_Grating_Observations_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    if (typeof showToast === "function") showToast("Exported observation records to CSV.");
  }

  function exportObservationsPdf() {
    if (state.observations.length === 0) {
      if (typeof showToast === "function") showToast("No observation records available for PDF report.");
      return;
    }

    const columns = [
      { header: "Trial", dataKey: "run" },
      { header: "Nominal", dataKey: "nominal" },
      { header: "Lines/mm", dataKey: "density" },
      { header: "d (um)", dataKey: "spacing" },
      { header: "Order m", dataKey: "order" },
      { header: "theta (deg)", dataKey: "angle" },
      { header: "L (m)", dataKey: "dist" },
      { header: "y (cm)", dataKey: "fringe" },
      { header: "Calc nm", dataKey: "calc" },
      { header: "Error %", dataKey: "error" }
    ];

    const rows = state.observations.map((o) => ({
      run: `#${o.run}`,
      nominal: `${o.wavelengthNominal} nm`,
      density: `${o.densityLpMm}`,
      spacing: `${o.spacingMicrons}`,
      order: `${o.order >= 0 ? "+" : ""}${o.order}`,
      angle: `${o.angleDeg} deg`,
      dist: `${o.distanceL}`,
      fringe: `${o.fringePositionCm}`,
      calc: o.order === 0 ? "N/A" : `${o.wavelengthCalculated} nm`,
      error: `${o.errorPct}%`
    }));

    const validTrials = state.observations.filter((o) => o.order !== 0);
    const avgWl = validTrials.length > 0
      ? validTrials.reduce((sum, o) => sum + o.wavelengthCalculated, 0) / validTrials.length
      : state.wavelengthNm;

    const btn = document.getElementById("dg-btn-export-pdf");
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      btn.setAttribute("data-orig-html", btn.innerHTML);
      btn.textContent = "Generating Report...";
    }

    const profile = typeof getStoredUserProfile === "function" ? getStoredUserProfile() : {};
    try {
      generateLabReportPdf({
        labTitle: "Diffraction Grating Wave Optics Telemetry Logbook",
        labSubtitle: "Determination of Wavelength, Angular Dispersion & Resolving Power",
        experimentCode: "EXP-05-DIFFRACTION",
        studentName: (profile?.name || "").trim() || "Guest Student",
        collegeName: (profile?.college || profile?.occ || "").trim() || "---",
        studentEmail: profile?.email || "guest@physix.lab",
        studentRole: profile?.edu || "Student Researcher",
        aimText:
          "To study the diffraction of monochromatic light through a plane transmission grating, measure principal maxima angles, and determine the wavelength using d(sin theta_m - sin alpha) = m lambda.",
        apparatusList:
          "Tunable Monochromatic Laser Source (400-700 nm), Transmission Diffraction Grating (100-1200 lines/mm), Precision Optical Bench (0.20-2.00 m), Millimeter Scale Detector Screen.",
        kpis: [
          { label: "Mean Computed Wavelength", value: `${avgWl.toFixed(1)} nm` },
          { label: "Active Grating Spacing (d)", value: `${(state.gratingSpacingD * 1e6).toFixed(3)} um` },
          { label: "Max Observable Order", value: `m = +/- ${state.maxObservableOrder}` },
          { label: "Total Recorded Trials", value: `${state.observations.length}` }
        ],
        columns,
        rows,
        conclusionText:
          "Experimental screen displacements and angles satisfy the diffraction grating equation within experimental tolerance while demonstrating higher dispersion at steeper orders and finer line densities."
      });
      if (typeof showToast === "function") showToast("Diffraction Grating PDF Report exported.");
    } catch (err) {
      console.error("[Diffraction Grating] PDF export failed:", err);
      if (typeof showToast === "function") showToast("Error generating PDF report.");
    } finally {
      if (btn) {
        setTimeout(() => {
          btn.disabled = false;
          btn.innerHTML = btn.getAttribute("data-orig-html") || "Export PDF Report";
        }, 1200);
      }
    }
  }

  // =========================================================================
  // PARAMETER SETTERS & DOM EVENT BINDING
  // =========================================================================
  function clampParam(v, min, max, fallback) {
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  }

  function applyWavelength(wlNm) {
    state.isMysteryMode = false;
    state.wavelengthNm = Math.round(clampParam(Number(wlNm), 400, 700, state.wavelengthNm));
    renderAll();
  }

  function applyDensity(lpMm) {
    state.gratingDensityLpMm = Math.round(clampParam(Number(lpMm), 100, 1200, state.gratingDensityLpMm));
    renderAll();
  }

  function applyDistance(distM) {
    state.screenDistanceM = Number(clampParam(Number(distM), 0.2, 2.0, state.screenDistanceM).toFixed(2));
    renderAll();
  }

  function applyIncidentAngle(alphaDeg) {
    state.incidentAngleDeg = Number(clampParam(Number(alphaDeg), -15, 15, state.incidentAngleDeg).toFixed(1));
    renderAll();
  }

  function applyLinesN(n) {
    state.numLinesN = Math.round(clampParam(Number(n), LIMITS.MIN_LINES_N, LIMITS.MAX_LINES_N, state.numLinesN));
    renderAll();
  }

  function bindDomEvents() {
    acquireCanvases();
    if (eventsBound) return;
    eventsBound = true;

    // Wavelength controls
    document.getElementById("dg-wl-slider")?.addEventListener("input", (e) => applyWavelength(e.target.value));
    document.getElementById("dg-wl-input")?.addEventListener("change", (e) => applyWavelength(e.target.value));
    document.querySelectorAll(".dg-wl-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyWavelength(btn.getAttribute("data-wl")));
    });

    // Density controls
    document.getElementById("dg-density-slider")?.addEventListener("input", (e) => applyDensity(e.target.value));
    document.getElementById("dg-density-input")?.addEventListener("change", (e) => applyDensity(e.target.value));
    document.querySelectorAll(".dg-density-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyDensity(btn.getAttribute("data-density")));
    });

    // Distance controls (m slider + cm input)
    document.getElementById("dg-dist-slider")?.addEventListener("input", (e) => applyDistance(e.target.value));
    document.getElementById("dg-dist-input")?.addEventListener("change", (e) => applyDistance(Number(e.target.value) / 100));

    // Incident angle controls
    document.getElementById("dg-alpha-slider")?.addEventListener("input", (e) => applyIncidentAngle(e.target.value));
    document.getElementById("dg-alpha-input")?.addEventListener("change", (e) => applyIncidentAngle(e.target.value));
    document.getElementById("dg-btn-reset-alpha")?.addEventListener("click", () => applyIncidentAngle(0));

    // Lines N & single-slit envelope
    document.getElementById("dg-lines-slider")?.addEventListener("input", (e) => applyLinesN(e.target.value));
    document.getElementById("dg-lines-input")?.addEventListener("change", (e) => applyLinesN(e.target.value));
    document.getElementById("dg-chk-slit-envelope")?.addEventListener("change", (e) => {
      state.useFiniteSlitEnvelope = Boolean(e.target.checked);
      renderAll();
    });
    document.getElementById("dg-slit-ratio-slider")?.addEventListener("input", (e) => {
      state.slitRatio = clampParam(Number(e.target.value), 0.1, 0.8, 0.25);
      renderAll();
    });

    // Order selection pills
    document.querySelectorAll(".dg-order-select-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const val = btn.getAttribute("data-order");
        state.selectedOrder = val === "all" ? "all" : Number(val);
        renderAll();
      });
    });

    // Header actions & mobile Fit view
    document.getElementById("dg-btn-toggle-laser")?.addEventListener("click", () => {
      state.laserActive = !state.laserActive;
      renderAll();
    });

    document.getElementById("dg-btn-measure-mode")?.addEventListener("click", () => {
      state.measureMode = !state.measureMode;
      renderAll();
    });

    document.getElementById("dg-btn-fit-view")?.addEventListener("click", (e) => {
      state.fitMobileView = !state.fitMobileView;
      document.getElementById("dg-bench-wrap")?.classList.toggle("is-fit-view", state.fitMobileView);
      document.getElementById("dg-screen-wrap")?.classList.toggle("is-fit-view", state.fitMobileView);
      e.currentTarget.textContent = state.fitMobileView ? "Pan Scroll View" : "Fit Apparatus";
    });

    document.getElementById("dg-btn-reset")?.addEventListener("click", () => {
      state.laserActive = true;
      state.isMysteryMode = false;
      state.wavelengthNm = 532;
      state.gratingDensityLpMm = 600;
      state.screenDistanceM = 1.0;
      state.incidentAngleDeg = 0;
      state.numLinesN = 1000;
      state.useFiniteSlitEnvelope = false;
      state.slitRatio = 0.25;
      state.selectedOrder = 1;
      state.measuredY_M = null;
      state.measuredOrderUsed = null;
      state.measuredWlNm = null;
      const mystFeedback = document.getElementById("dg-mystery-feedback");
      if (mystFeedback) mystFeedback.textContent = "Apparatus reset to calibrated 532 nm green baseline.";
      setText("dg-mystery-status-pill", "Calibration Mode");
      renderAll();
      if (typeof showToast === "function") showToast("Diffraction grating apparatus calibrated to default 532 nm green laser.");
    });

    // Interactive screen click caliper
    screenCanvas?.addEventListener("click", (e) => {
      if (!state.laserActive) return;
      const rect = screenCanvas.getBoundingClientRect();
      const clickPxX = ((e.clientX - rect.left) / rect.width) * SCREEN_W;
      const snap = state.evalSnapshot;
      if (!snap || !snap.valid) return;

      // Snap to fringe center if clicked within 12 px of any visible propagating order
      let matchedOrd = null;
      let bestPxDist = 12;
      snap.ordersTable.forEach((ord) => {
        if (ord.screenPosM !== null && Math.abs(ord.screenPosM) <= state.screenHalfSpanM) {
          const fx = screenYToPixelX(ord.screenPosM);
          const dist = Math.abs(clickPxX - fx);
          if (dist < bestPxDist) {
            bestPxDist = dist;
            matchedOrd = ord;
          }
        }
      });

      const clickedY = matchedOrd ? matchedOrd.screenPosM : pixelXToScreenY(clickPxX);
      const clampedY = clampParam(clickedY, -state.screenHalfSpanM, state.screenHalfSpanM, 0);

      if (matchedOrd) {
        state.selectedOrder = matchedOrd.order;
      }

      if (state.measureMode) {
        updateCaliperFromY(clampedY, matchedOrd ? matchedOrd.order : null);
      }
      renderAll();
    });

    document.getElementById("dg-btn-clear-meas")?.addEventListener("click", () => {
      state.measuredY_M = null;
      state.measuredOrderUsed = null;
      state.measuredWlNm = null;
      renderAll();
    });

    document.getElementById("dg-btn-fill-calc")?.addEventListener("click", fillCalculatorFromSim);

    // Calculator bindings
    document.getElementById("dg-calc-mode-wl")?.addEventListener("click", (e) => {
      state.calcMode = "wavelength";
      e.currentTarget.classList.add("active");
      document.getElementById("dg-calc-mode-density")?.classList.remove("active");
      document.getElementById("dg-calc-density-wrap")?.classList.remove("hidden");
      document.getElementById("dg-calc-wl-wrap")?.classList.add("hidden");
      runCalculator();
    });

    document.getElementById("dg-calc-mode-density")?.addEventListener("click", (e) => {
      state.calcMode = "density";
      e.currentTarget.classList.add("active");
      document.getElementById("dg-calc-mode-wl")?.classList.remove("active");
      document.getElementById("dg-calc-density-wrap")?.classList.add("hidden");
      document.getElementById("dg-calc-wl-wrap")?.classList.remove("hidden");
      runCalculator();
    });

    document.getElementById("dg-btn-calc-run")?.addEventListener("click", runCalculator);
    document.getElementById("dg-btn-calc-from-sim")?.addEventListener("click", fillCalculatorFromSim);

    // Mystery Gas Discharge Tube Mode
    document.getElementById("dg-btn-start-mystery")?.addEventListener("click", () => {
      const keys = Object.keys(state.mysterySpecimens);
      const picked = keys[Math.floor(Math.random() * keys.length)];
      state.isMysteryMode = true;
      state.laserActive = true;
      state.mysterySpecimenId = picked;
      state.measuredY_M = null;
      state.measuredWlNm = null;
      setText("dg-mystery-status-pill", "Unknown Gas Active");
      const fb = document.getElementById("dg-mystery-feedback");
      if (fb) fb.innerHTML = `Installed <strong>${state.mysterySpecimens[picked].name}</strong>. Measure fringe offset $y_m$ on the screen and compute $\\lambda$.`;
      if (fb) try { renderMathInDOM(fb); } catch (e) {}
      renderAll();
      if (typeof showToast === "function") showToast(`Mystery tube installed! Measure screen fringes to find unknown wavelength.`);
    });

    document.getElementById("dg-btn-submit-guess")?.addEventListener("click", () => {
      const input = document.getElementById("dg-mystery-guess-input");
      const fb = document.getElementById("dg-mystery-feedback");
      if (!state.isMysteryMode) {
        if (typeof showToast === "function") showToast("Install a Mystery Tube first.");
        return;
      }
      const guess = Number(input?.value);
      if (!Number.isFinite(guess) || guess < 300 || guess > 800) {
        if (typeof showToast === "function") showToast("Enter a wavelength guess in nm (e.g. 633).");
        return;
      }
      const truth = state.mysterySpecimens[state.mysterySpecimenId].trueWavelengthNm;
      const err = Math.abs(guess - truth);
      if (err <= 5) {
        state.isMysteryMode = false;
        state.wavelengthNm = truth;
        setText("dg-mystery-status-pill", `Solved (${truth} nm)`);
        if (fb) fb.innerHTML = `<strong style="color:#15803d;">Verified!</strong> True emission wavelength is <strong>${truth} nm</strong> (your calculation: ${guess} nm).`;
        completeChallenge("wavelengthShift", {
          challengeId: "diffraction.wavelengthShift",
          title: "Mystery Tube Wavelength Identified",
          xp: state.challenges.wavelengthShift.xp,
          badgeId: "badge-spectral-detective",
          badgeTitle: "Spectral Sleuth"
        });
        renderAll();
      } else {
        if (fb) fb.innerHTML = `<strong style="color:#b91c1c;">Off target by ${err.toFixed(1)} nm.</strong> Re-measure $y_m$, verify $m$, and check $d(\\sin\\theta_m - \\sin\\alpha) = m\\lambda$.`;
        if (fb) try { renderMathInDOM(fb); } catch (e) {}
      }
    });

    // Observation logbook & Exports
    document.getElementById("dg-btn-record")?.addEventListener("click", recordObservation);
    document.getElementById("dg-btn-clear-obs")?.addEventListener("click", clearObservations);
    document.getElementById("dg-btn-export-csv")?.addEventListener("click", exportObservationsCsv);
    document.getElementById("dg-btn-export-pdf")?.addEventListener("click", exportObservationsPdf);

    // Results Modal
    document.getElementById("dg-btn-view-results")?.addEventListener("click", () => {
      document.getElementById("dg-results-modal")?.classList.remove("hidden");
    });
    document.getElementById("dg-btn-close-results")?.addEventListener("click", () => {
      document.getElementById("dg-results-modal")?.classList.add("hidden");
    });

    // Graphs / Resize handled cleanly in init() so repeated init/destroy cycles keep working
  }

  // =========================================================================
  // LIFECYCLE INTERFACE
  // =========================================================================
  function startAnimationLoop() {
    if (animFrameId) return;
    let lastRender = 0;
    function tick(ts) {
      const sec = document.getElementById("exp-diffraction-section");
      const visible = !document.hidden && sec && !sec.classList.contains("hidden");
      if (visible && ts - lastRender > 80) {
        const dt = lastRender ? Math.min(0.15, (ts - lastRender) / 1000) : 0.08;
        pulsePhase += dt * 1.75;
        if (state.laserActive && screenCtx) renderScreenFrontal();
        lastRender = ts;
      } else if (!visible) {
        lastRender = ts;
      }
      animFrameId = requestAnimationFrame(tick);
    }
    animFrameId = requestAnimationFrame(tick);
  }

  function stopAnimationLoop() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (resizeHandler) {
      window.removeEventListener("resize", resizeHandler);
      resizeHandler = null;
    }
  }

  function init() {
    loadChallengesFromStorage();
    loadObservationsFromStorage();
    bindDomEvents();
    if (!resizeHandler) {
      resizeHandler = () => {
        acquireCanvases();
        renderAll();
      };
      window.addEventListener("resize", resizeHandler);
    }
    renderAll();
    renderChallengesDom();
    renderObservationsTable();

    const section = document.getElementById("exp-diffraction-section");
    if (section) {
      try {
        renderMathInDOM(section);
      } catch (e) {}
    }

    startAnimationLoop();
  }

  function destroy() {
    stopAnimationLoop();
  }

  return {
    init,
    destroy,
    renderAll,
    renderChallengesDom,
    hydrateChallenges,
    getState: () => state,
    setWavelength: (wl) => applyWavelength(wl),
    setGratingDensity: (n) => applyDensity(n),
    setScreenDistance: (L) => applyDistance(L),
    setIncidentAngle: (a) => applyIncidentAngle(a),
    setNumLines: (n) => applyLinesN(n),
    setOrder: (m) => {
      state.selectedOrder = m;
      renderAll();
    },
    recordObservation,
    clearObservations
  };
}
