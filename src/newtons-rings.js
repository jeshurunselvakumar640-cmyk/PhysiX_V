/**
 * PhysiX • Newton's Rings Wave Optics Virtual Laboratory
 *
 * Interactive controller driving:
 *  - Pure thin-film interference engine (src/newtons-rings-physics.js)
 *  - Pixel-accurate mathematical interference canvas I(r) with Reflected/Transmitted phase inversion
 *  - 2D optical cross-sectional bench diagram
 *  - Live Intensity vs Radial Distance graph & Dn² vs m Linear Regression plot
 *  - Interactive ring selector, 2-point diameter caliper, and ring comparison tool
 *  - Experimental radius-of-curvature calculator R = μ(Dm² − Dn²) / [4λ(m − n)]
 *  - Observation table, CSV/PDF export, and XP missions
 */

import { generateLabReportPdf } from "./pdf-export.js";
import {
  SPECTRAL_SOURCES,
  MEDIUM_PRESETS,
  LIMITS,
  wavelengthToHex,
  wavelengthToRgbTuple,
  validateInputs,
  computeRingMetrics,
  computeRelativeIntensity,
  calculateRadiusOfCurvatureFromRings
} from "./newtons-rings-physics.js";

export function createNewtonsRingsExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    unlockBadge,
    onChallengeCompleted
  } = callbacks;

  const state = {
    simStatus: "running",      // "ready" | "running" | "paused"
    lampOn: true,
    sourceKey: "sodium-yellow",
    wavelengthNm: 589.0,
    radiusCurvatureM: 1.0,     // 0.50 m to 5.00 m
    ringOrder: 5,              // 1 to 20
    ringType: "dark",          // "dark" | "bright"
    mediumKey: "air",
    mediumIndex: 1.0,
    observationMode: "reflected", // "reflected" | "transmitted"
    measurementMode: "diameter",  // "diameter" | "radius"
    microscopePosMm: 0.0,
    zoomPreset: "1x",
    fovRadiusMm: 4.5,

    // Interactive measurement tools
    caliperActive: false,
    caliperPoints: [],         // [{ px, py, xMm, yMm }]
    compareOrderA: 5,
    compareOrderB: 10,

    // Validation & calculation outputs
    validationError: null,
    currentMetrics: null,
    calculatedLambdaNm: 0,
    calculatedErrorPct: 0,
    calculatedMediumIndex: 0,

    observations: [],
    challenges: {
      alignRing: false,
      extractLambda: false,
      mysteryMedium: false
    }
  };

  let ringsCanvas = null;
  let ringsCtx = null;
  let benchCanvas = null;
  let benchCtx = null;
  let intensityCanvas = null;
  let intensityCtx = null;
  let graphCanvas = null;
  let graphCtx = null;
  let graphResizeObserver = null;

  let isInitialized = false;
  let eventsBound = false;

  const RINGS_SIZE = 420;
  const BENCH_W = 540;
  const BENCH_H = 240;
  const PLOT_W = 560;
  const PLOT_H = 270;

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
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function recomputePhysics() {
    const metrics = computeRingMetrics({
      wavelengthNm: state.wavelengthNm,
      radiusCurvatureM: state.radiusCurvatureM,
      mediumIndex: state.mediumIndex,
      ringOrder: state.ringOrder,
      ringType: state.ringType,
      observationMode: state.observationMode
    });

    if (!metrics.valid) {
      state.validationError = metrics.error;
      state.currentMetrics = null;
    } else {
      state.validationError = null;
      state.currentMetrics = metrics;
    }
  }

  // =========================================================
  // 1. TOP-VIEW CONCENTRIC INTERFERENCE PATTERN (PIXEL-EXACT)
  // =========================================================
  function renderRingsCanvas() {
    if (!ringsCanvas || !ringsCtx) return;
    prepareDpi(ringsCanvas, ringsCtx, RINGS_SIZE, RINGS_SIZE);

    const ctx = ringsCtx;
    const w = RINGS_SIZE;
    const h = RINGS_SIZE;
    const cx = w / 2;
    const cy = h / 2;
    const maxPxR = w / 2 - 10;
    const pxPerMm = maxPxR / state.fovRadiusMm;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    if (!state.lampOn || state.validationError || !state.currentMetrics) {
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 13px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        state.validationError ? "INVALID PARAMETER INPUT" : "ILLUMINATION SOURCE OFF",
        cx,
        cy
      );
      return;
    }

    // Build single-center radial LUT directly from physics I(r) with Nyquist band-limiting
    // so outer rings smoothly taper below pixel aliasing rather than forming Moire ghost centers.
    const [rgbR, rgbG, rgbB] = wavelengthToRgbTuple(state.wavelengthNm);
    const renderScale = Math.min(2, window.devicePixelRatio || 1);
    const bufW = Math.round(w * renderScale);
    const bufH = Math.round(h * renderScale);
    const bufCx = bufW / 2;
    const bufCy = bufH / 2;
    const bufMaxPxR = maxPxR * renderScale;
    const bufPxPerMm = pxPerMm * renderScale;

    const rect = ringsCanvas.getBoundingClientRect?.();
    const cssW = rect && rect.width > 40 ? rect.width : w;
    const displayScale = Math.min(1, cssW / w);
    const displayPxSizeM = ((1 / pxPerMm) / displayScale) * 1e-3;
    const wlM = state.wavelengthNm * 1e-9;
    const R = state.radiusCurvatureM;
    const mu = state.mediumIndex;

    const lutStep = 8; // 0.125 buffer-px resolution with linear interpolation
    const lutLen = Math.ceil((bufMaxPxR + 3) * lutStep) + 1;
    const lutR = new Float32Array(lutLen);
    const lutG = new Float32Array(lutLen);
    const lutB = new Float32Array(lutLen);

    for (let i = 0; i < lutLen; i++) {
      const rPx = i / lutStep;
      const rMm = rPx / bufPxPerMm;
      const rM = rMm * 1e-3;
      const intensity = computeRelativeIntensity({
        radiusMm: rMm,
        wavelengthNm: state.wavelengthNm,
        radiusCurvatureM: R,
        mediumIndex: mu,
        observationMode: state.observationMode
      });
      // Instantaneous fringe spatial frequency across one rendered display pixel [cycles/px]
      const cyclesPerDisplayPx = (2 * mu * rM * displayPxSizeM) / (wlM * R);
      let mod = 1;
      if (cyclesPerDisplayPx > 0.22) {
        const u = Math.min(1, (cyclesPerDisplayPx - 0.22) / (0.46 - 0.22));
        mod = 0.5 * (1 + Math.cos(Math.PI * u));
      }
      const bandLimited = 0.5 + (intensity - 0.5) * mod;
      // Preserve dark minima = 0 and bright maxima = 1 while lifting mid-tones for visibility
      const vis = Math.pow(bandLimited, 0.85);
      lutR[i] = rgbR * vis;
      lutG[i] = rgbG * vis;
      lutB[i] = rgbB * vis;
    }

    const imgData = new ImageData(bufW, bufH);
    const data = imgData.data;
    const outerLimit = bufMaxPxR + 1;
    const outerLimitSq = outerLimit * outerLimit;

    for (let y = 0; y < bufH; y++) {
      const dy = y - bufCy;
      const dySq = dy * dy;
      for (let x = 0; x < bufW; x++) {
        const dx = x - bufCx;
        const dSq = dx * dx + dySq;
        const pIdx = (y * bufW + x) * 4;
        if (dSq <= outerLimitSq) {
          const rPx = Math.sqrt(dSq);
          const f = Math.min(lutLen - 1.001, rPx * lutStep);
          const i0 = f | 0;
          const frac = f - i0;
          let rCol = lutR[i0] + (lutR[i0 + 1] - lutR[i0]) * frac;
          let gCol = lutG[i0] + (lutG[i0 + 1] - lutG[i0]) * frac;
          let bCol = lutB[i0] + (lutB[i0 + 1] - lutB[i0]) * frac;
          if (rPx > bufMaxPxR - 1) {
            const edgeBlend = Math.max(0, Math.min(1, (bufMaxPxR + 0.5 - rPx) / 1.5));
            rCol = 15 + (rCol - 15) * edgeBlend;
            gCol = 23 + (gCol - 23) * edgeBlend;
            bCol = 42 + (bCol - 42) * edgeBlend;
          }
          data[pIdx] = Math.round(rCol);
          data[pIdx + 1] = Math.round(gCol);
          data[pIdx + 2] = Math.round(bCol);
          data[pIdx + 3] = 255;
        } else {
          // Outer field aperture
          data[pIdx] = 15;
          data[pIdx + 1] = 23;
          data[pIdx + 2] = 42;
          data[pIdx + 3] = 255;
        }
      }
    }

    // Paint physical ImageData onto canvas using an offscreen canvas so DPR transform applies cleanly
    const tmpCanvas = renderRingsCanvas._tmp || (renderRingsCanvas._tmp = document.createElement("canvas"));
    tmpCanvas.width = bufW;
    tmpCanvas.height = bufH;
    tmpCanvas.getContext("2d").putImageData(imgData, 0, 0);
    ctx.drawImage(tmpCanvas, 0, 0, w, h);

    // Selected Ring Order Highlight
    const selRadiusPx = state.currentMetrics.radiusMm * pxPerMm;
    if (selRadiusPx <= maxPxR) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "rgba(9, 13, 22, 0.72)";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, selRadiusPx, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, selRadiusPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(cx + 8, Math.max(18, cy - selRadiusPx - 18), 118, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `m=${state.ringOrder} (${state.ringType.toUpperCase()})`,
        cx + 12,
        Math.max(30, cy - selRadiusPx - 6)
      );
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(cx - 128, h - 30, 256, 20, 5);
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        `m=${state.ringOrder} (r=${state.currentMetrics.radiusMm.toFixed(2)} mm > FOV) — use 0.5×`,
        cx,
        h - 16
      );
      ctx.restore();
    }

    // Horizontal Reticle & mm Scale Ticks
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - maxPxR, cy);
    ctx.lineTo(cx + maxPxR, cy);
    ctx.moveTo(cx, cy - maxPxR);
    ctx.lineTo(cx, cy + maxPxR);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "700 8.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    const tickStepMm = state.fovRadiusMm <= 3 ? 0.5 : 1;
    const maxTickMm = Math.floor(state.fovRadiusMm / tickStepMm) * tickStepMm;
    for (let mm = -maxTickMm; mm <= maxTickMm + 1e-9; mm += tickStepMm) {
      if (Math.abs(mm) < 1e-6) continue;
      const tx = cx + mm * pxPerMm;
      const isMajor = state.fovRadiusMm <= 3 ? Math.abs(mm % 1) < 1e-6 : Math.abs(mm % 2) < 1e-6;
      const tickH = isMajor ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(tx, cy - tickH);
      ctx.lineTo(tx, cy + tickH);
      ctx.stroke();
      if (isMajor && Math.abs(mm) <= Math.floor(state.fovRadiusMm)) {
        ctx.fillText(`${Number(mm.toFixed(1))}`, tx, cy + 16);
      }
    }

    // Traveling Microscope Vertical Crosshair
    const microX = cx + state.microscopePosMm * pxPerMm;
    if (microX >= cx - maxPxR && microX <= cx + maxPxR) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(microX, cy - maxPxR);
      ctx.lineTo(microX, cy + maxPxR);
      ctx.stroke();
    }

    // Interactive 2-Point Diameter Caliper Overlay (mapped cleanly via mm coords across zoom levels)
    if (state.caliperPoints.length > 0) {
      ctx.save();
      const mappedPts = state.caliperPoints.map((pt) => ({
        px: cx + pt.xMm * pxPerMm,
        py: cy + pt.yMm * pxPerMm
      }));
      mappedPts.forEach((pt, idx) => {
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.fillText(idx === 0 ? "P1" : "P2", pt.px + 10, pt.py - 8);
      });
      if (mappedPts.length === 2) {
        const [p1, p2] = mappedPts;
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Eyepiece border
    ctx.strokeStyle = "#c9bdf2";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, maxPxR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // =========================================================
  // 2. 2D CROSS-SECTIONAL OPTICAL ARRANGEMENT DIAGRAM
  // =========================================================
  function renderBenchCanvas() {
    if (!benchCanvas || !benchCtx) return;
    prepareDpi(benchCanvas, benchCtx, BENCH_W, BENCH_H);

    const ctx = benchCtx;
    const w = BENCH_W;
    const h = BENCH_H;
    const beamHex = wavelengthToHex(state.wavelengthNm);
    const isTransmitted = state.observationMode === "transmitted";

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#faf8ff";
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.56;
    const splitterY = h * 0.44;
    const plateTopY = h - 48;

    // 1. Monochromatic Light Source (left)
    const lampX = 54;
    const lampY = splitterY;
    ctx.fillStyle = state.lampOn ? beamHex : "#cbd5e1";
    ctx.beginPath();
    ctx.arc(lampX, lampY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 10px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Light Source", lampX, lampY + 28);
    ctx.fillText(`${state.wavelengthNm.toFixed(0)} nm`, lampX, lampY + 40);

    // Collimating Lens
    const collX = 128;
    ctx.fillStyle = "rgba(109, 40, 217, 0.14)";
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(collX, lampY, 6, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#475569";
    ctx.font = "600 9.5px 'Inter', sans-serif";
    ctx.fillText("Collimator", collX, lampY + 36);

    // 2. 45-deg Beam Splitter (for Reflected Mode) or Mirror
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 26, splitterY - 26);
    ctx.lineTo(cx + 26, splitterY + 26);
    ctx.stroke();
    ctx.fillStyle = "#0369a1";
    ctx.font = "700 9.5px 'Inter', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("45° Beam Splitter", cx + 32, splitterY - 8);

    // 3. Plano-Convex Lens + Flat Glass Plate + Thin Air/Liquid Film
    // Visual sagitta exaggerates gently with 1/R so curvature change is visible
    const lensHalfW = 74;
    const curveDrop = Math.max(8, Math.min(24, 20 / Math.sqrt(Math.max(0.5, state.radiusCurvatureM))));

    // Thin film shading
    ctx.fillStyle = state.mediumKey === "air" ? "rgba(237, 233, 254, 0.7)" : "rgba(56, 189, 248, 0.25)";
    ctx.beginPath();
    ctx.moveTo(cx - lensHalfW, plateTopY - curveDrop);
    ctx.quadraticCurveTo(cx, plateTopY + 1, cx + lensHalfW, plateTopY - curveDrop);
    ctx.lineTo(cx + lensHalfW, plateTopY);
    ctx.lineTo(cx - lensHalfW, plateTopY);
    ctx.closePath();
    ctx.fill();

    // Plano-Convex Lens
    ctx.fillStyle = "rgba(196, 181, 253, 0.35)";
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - lensHalfW, plateTopY - curveDrop - 10);
    ctx.lineTo(cx + lensHalfW, plateTopY - curveDrop - 10);
    ctx.lineTo(cx + lensHalfW, plateTopY - curveDrop);
    ctx.quadraticCurveTo(cx, plateTopY + 2, cx - lensHalfW, plateTopY - curveDrop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Flat Glass Plate
    ctx.fillStyle = "rgba(148, 163, 184, 0.32)";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - 86, plateTopY, 172, 16);
    ctx.strokeRect(cx - 86, plateTopY, 172, 16);

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 9.5px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Plano-Convex Lens (R=${state.radiusCurvatureM.toFixed(2)}m)`, cx - 125, plateTopY - 12);
    ctx.fillText(`Thin Film (${state.mediumIndex.toFixed(2)})`, cx + 128, plateTopY - 6);
    ctx.fillText("Flat Glass Plate", cx, plateTopY + 30);

    // 4. Microscope Objective / Observation Detector
    const microX = cx + (state.microscopePosMm / 15) * 28;
    if (!isTransmitted) {
      ctx.fillStyle = "#ede9fe";
      ctx.strokeStyle = "#6d28d9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(microX - 16, 16, 32, 42, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5b21b6";
      ctx.font = "700 9.5px 'Inter', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Microscope (Reflected)", microX + 22, 34);
    } else {
      ctx.fillStyle = "#dcfce7";
      ctx.strokeStyle = "#15803d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(microX - 18, plateTopY + 22, 36, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#166534";
      ctx.font = "700 9.5px 'Inter', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Detector (Transmitted)", cx + 92, plateTopY + 34);
    }

    // 5. Light Rays (Incident + Reflected / Transmitted)
    if (state.lampOn) {
      ctx.save();
      ctx.strokeStyle = beamHex;
      ctx.lineWidth = 2;
      // Incident horizontal rays from source
      [-6, 6].forEach((offset) => {
        ctx.beginPath();
        ctx.moveTo(lampX + 15, lampY + offset);
        ctx.lineTo(cx + offset, splitterY + offset);
        ctx.lineTo(cx + offset, plateTopY - 2);
        ctx.stroke();
      });

      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = isTransmitted ? "#16a34a" : "#6d28d9";
      if (!isTransmitted) {
        // Reflected rays upwards into microscope
        [-6, 6].forEach((offset) => {
          ctx.beginPath();
          ctx.moveTo(cx + offset, plateTopY - 2);
          ctx.lineTo(microX + offset * 0.6, 58);
          ctx.stroke();
        });
      } else {
        // Transmitted rays downwards through flat plate
        [-6, 6].forEach((offset) => {
          ctx.beginPath();
          ctx.moveTo(cx + offset, plateTopY);
          ctx.lineTo(microX + offset * 0.6, plateTopY + 22);
          ctx.stroke();
        });
      }
      ctx.restore();
    }
  }

  // =========================================================
  // 3. INTENSITY DISTRIBUTION VS RADIAL DISTANCE GRAPH
  // =========================================================
  function renderIntensityCanvas() {
    if (!intensityCanvas || !intensityCtx) return;
    const { width: w, height: h } = getPlotSize(intensityCanvas);
    prepareDpi(intensityCanvas, intensityCtx, w, h);

    const ctx = intensityCtx;
    const padL = 56;
    const padR = 20;
    const padT = 26;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const maxRMm = state.fovRadiusMm || 4.5;
    const tickStepMm = maxRMm <= 3 ? 0.5 : 1;

    // Grid
    ctx.strokeStyle = "#ede9fe";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let mm = 0; mm <= maxRMm + 1e-9; mm += tickStepMm) {
      const x = padL + (mm / maxRMm) * plotW;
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
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let mm = 0; mm <= maxRMm + 1e-9; mm += tickStepMm) {
      const x = padL + (mm / maxRMm) * plotW;
      ctx.fillText(`${Number(mm.toFixed(1))}`, x, padT + plotH + 15);
    }
    ctx.fillText("Radial Distance r (mm)", padL + plotW / 2, h - 6);

    ctx.textAlign = "right";
    ctx.fillText("1.0", padL - 6, padT + 4);
    ctx.fillText("0.5", padL - 6, padT + plotH / 2 + 4);
    ctx.fillText("0.0", padL - 6, padT + plotH + 4);

    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText("Relative Intensity (I/I₀)", 0, 0);
    ctx.restore();

    if (!state.lampOn || state.validationError) {
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.fillText("Illumination inactive or invalid input", padL + plotW / 2, padT + plotH / 2);
      return;
    }

    // Plot I(r)
    const steps = 600;
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const rMm = (i / steps) * maxRMm;
      const intensity = computeRelativeIntensity({
        radiusMm: rMm,
        wavelengthNm: state.wavelengthNm,
        radiusCurvatureM: state.radiusCurvatureM,
        mediumIndex: state.mediumIndex,
        observationMode: state.observationMode
      });
      const x = padL + (rMm / maxRMm) * plotW;
      const y = padT + plotH - intensity * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Mark selected ring r_m
    if (state.currentMetrics && state.currentMetrics.radiusMm <= maxRMm) {
      const selX = padL + (state.currentMetrics.radiusMm / maxRMm) * plotW;
      const selY = padT + plotH - state.currentMetrics.relativeIntensity * plotH;
      ctx.save();
      ctx.strokeStyle = "#dc2626";
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(selX, padT);
      ctx.lineTo(selX, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.arc(selX, selY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText(`r_${state.ringOrder}=${state.currentMetrics.radiusMm.toFixed(2)}mm`, Math.min(padL + plotW - 95, selX + 6), padT + 14);
      ctx.restore();
    }
  }

  // =========================================================
  // 4. LINEAR REGRESSION GRAPH D_m² VS RING ORDER m
  // =========================================================
  function renderGraphCanvas() {
    if (!graphCanvas || !graphCtx) return;
    const { width: w, height: h } = getPlotSize(graphCanvas);
    prepareDpi(graphCanvas, graphCtx, w, h);

    const ctx = graphCtx;
    const padL = 58;
    const padR = 20;
    const padT = 26;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#ede9fe";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      const x = padL + (plotW * i) / 5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("Ring Order m", padL + plotW / 2, h - 8);
    ctx.save();
    ctx.translate(15, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Diameter² Dm² (mm²)", 0, 0);
    ctx.restore();

    state.calculatedLambdaNm = 0;
    state.calculatedErrorPct = 0;
    state.calculatedMediumIndex = 0;

    // Fit same-setup dark observations
    const matching = state.observations.filter(
      (o) =>
        o.ringType === "dark" &&
        Math.abs(o.wavelengthNm - state.wavelengthNm) < 0.5 &&
        Math.abs(o.mediumIndex - state.mediumIndex) < 0.002 &&
        Math.abs(o.radiusCurvatureM - state.radiusCurvatureM) < 0.02
    );

    const grouped = new Map();
    matching.forEach((o) => {
      const arr = grouped.get(o.ringOrder) || [];
      arr.push(o.dSquaredMm2);
      grouped.set(o.ringOrder, arr);
    });
    const pts = Array.from(grouped, ([order, vals]) => ({
      order,
      dSquaredMm2: vals.reduce((a, b) => a + b, 0) / vals.length
    })).sort((a, b) => a.order - b.order);

    if (pts.length < 2) {
      ctx.fillStyle = "#64748b";
      ctx.font = "600 11.5px 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Record 2+ distinct Dark Ring orders to fit Dm² vs m", padL + plotW / 2, padT + plotH / 2);
      return;
    }

    const nPts = pts.length;
    const sumX = pts.reduce((s, p) => s + p.order, 0);
    const sumY = pts.reduce((s, p) => s + p.dSquaredMm2, 0);
    const sumXY = pts.reduce((s, p) => s + p.order * p.dSquaredMm2, 0);
    const sumXX = pts.reduce((s, p) => s + p.order * p.order, 0);
    const denom = nPts * sumXX - sumX * sumX;
    if (denom === 0) return;

    const slope = (nPts * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / nPts;

    const maxM = Math.max(12, Math.max(...pts.map((p) => p.order)) + 2);
    const maxY = Math.max(20, Math.max(...pts.map((p) => p.dSquaredMm2)) * 1.2);

    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH - (intercept / maxY) * plotH);
    ctx.lineTo(padL + plotW, padT + plotH - ((slope * maxM + intercept) / maxY) * plotH);
    ctx.stroke();

    pts.forEach((p) => {
      const px = padL + (p.order / maxM) * plotW;
      const py = padT + plotH - (p.dSquaredMm2 / maxY) * plotH;
      ctx.fillStyle = "#eab308";
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    const slopeM2 = slope * 1e-6;
    const extWlNm = ((slopeM2 * state.mediumIndex) / (4 * state.radiusCurvatureM)) * 1e9;
    const extMu = slopeM2 > 0 ? (4 * state.wavelengthNm * 1e-9 * state.radiusCurvatureM) / slopeM2 : 0;
    const errPct = Math.abs((extWlNm - state.wavelengthNm) / state.wavelengthNm) * 100;

    if (state.mediumKey === "mystery") {
      state.calculatedMediumIndex = extMu;
      if (pts.length >= 3 && Math.abs(extMu - MEDIUM_PRESETS.mystery.mu) <= 0.05 && !state.challenges.mysteryMedium) {
        completeChallenge("mysteryMedium", "nr.mysteryMedium", 250, "Mystery Film Refractometry");
      }
    } else {
      state.calculatedLambdaNm = extWlNm;
      state.calculatedErrorPct = errPct;
      if (pts.length >= 4 && errPct < 2.0 && !state.challenges.extractLambda) {
        completeChallenge("extractLambda", "nr.extractLambda", 200, "Wavelength Extraction Precisionist", "badge-wave-optics", "Wave Optics Master");
      }
    }
  }

  // =========================================================
  // 5. DOM SYNCHRONIZATION
  // =========================================================
  function updateTelemetryUI() {
    const m = state.currentMetrics;
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    // Validation Banner
    const valBox = document.getElementById("nr-validation-error");
    if (valBox) {
      if (state.validationError) {
        valBox.textContent = state.validationError;
        valBox.classList.remove("hidden");
      } else {
        valBox.classList.add("hidden");
      }
    }

    // Header Status & Counts
    const statusPill = document.getElementById("nr-status-pill");
    if (statusPill) {
      statusPill.className = "nr-pill";
      if (state.simStatus === "running") {
        statusPill.classList.add("status-running");
        statusPill.textContent = "Running";
      } else if (state.simStatus === "paused") {
        statusPill.classList.add("status-paused");
        statusPill.textContent = "Paused";
      } else {
        statusPill.classList.add("status-ready");
        statusPill.textContent = "Ready";
      }
    }

    setText("nr-power-pill", `Illumination: ${state.lampOn ? "ON" : "OFF"}`);
    setText("nr-header-obs-count", `${state.observations.length} Observation${state.observations.length === 1 ? "" : "s"}`);

    // Micrometer HUD
    const posAbs = Math.abs(state.microscopePosMm);
    const mainMm = Math.floor(posAbs / 0.5) * 0.5;
    const vernierDiv = Math.round((posAbs - mainMm) / 0.01) % 50;
    setText("nr-hud-pos", `${state.microscopePosMm >= 0 ? "+" : ""}${state.microscopePosMm.toFixed(2)} mm`);
    setText("nr-pos-slider-val", `${state.microscopePosMm >= 0 ? "+" : ""}${state.microscopePosMm.toFixed(2)} mm`);
    setText("nr-hud-main", `${mainMm.toFixed(1)} mm`);
    setText("nr-hud-vernier", `${vernierDiv} div (0.${vernierDiv < 10 ? "0" : ""}${vernierDiv} mm)`);

    // Control Readouts & Active Badges
    setText("nr-wl-slider-val", `${Number(state.wavelengthNm).toFixed(1)} nm`);
    setText("nr-radius-slider-val", `${Number(state.radiusCurvatureM).toFixed(2)} m`);
    setText("nr-mu-display", state.mediumKey === "mystery" ? "μ = Unknown" : `μ = ${Number(state.mediumIndex).toFixed(3)}`);
    setText("nr-hud-ring", `Order ${state.ringOrder} • ${state.ringType === "dark" ? "Dark" : "Bright"} Ring`);
    setText("nr-mode-diagram-badge", state.observationMode === "reflected" ? "Reflected Mode" : "Transmitted Mode");

    const usesHalf =
      (state.observationMode === "reflected" && state.ringType === "bright") ||
      (state.observationMode === "transmitted" && state.ringType === "dark");
    setText("nr-ring-eq-badge", usesHalf ? "Dm² = 4(m - 1/2)λR/μ" : "Dm² = 4mλR/μ");
    setText(
      "nr-order-convention-note",
      state.observationMode === "reflected"
        ? usesHalf
          ? "Reflected Bright Rings (m=1,2,...): Dm² = 4(m − 1/2)λR/μ. Central spot (m=0) is dark."
          : "Reflected Dark Rings (m=1,2,...): Dm² = 4mλR/μ. Central spot (m=0) is dark."
        : usesHalf
          ? "Transmitted Dark Rings (m=1,2,...): Dm² = 4(m − 1/2)λR/μ. Bright/dark fringes invert."
          : "Transmitted Bright Rings (m=1,2,...): Dm² = 4mλR/μ. Central spot (m=0) is bright."
    );

    setText(
      "nr-int-formula-badge",
      state.observationMode === "reflected" ? "I(r) = sin²(πμr² / λR)" : "I(r) = cos²(πμr² / λR)"
    );

    // Toggle Active Classes
    document.getElementById("nr-btn-type-dark")?.classList.toggle("active", state.ringType === "dark");
    document.getElementById("nr-btn-type-bright")?.classList.toggle("active", state.ringType === "bright");
    document.getElementById("nr-btn-mode-reflected")?.classList.toggle("active", state.observationMode === "reflected");
    document.getElementById("nr-btn-mode-transmitted")?.classList.toggle("active", state.observationMode === "transmitted");
    document.getElementById("nr-btn-meas-diameter")?.classList.toggle("active", state.measurementMode === "diameter");
    document.getElementById("nr-btn-meas-radius")?.classList.toggle("active", state.measurementMode === "radius");

    const btnLamp = document.getElementById("nr-btn-power-lamp");
    if (btnLamp) {
      btnLamp.textContent = state.lampOn ? "Light ON" : "Light OFF";
      btnLamp.classList.toggle("active", state.lampOn);
    }

    // 9 Results Dashboard Cards
    if (!m || state.validationError) {
      ["nr-res-radius", "nr-res-diameter", "nr-res-thickness", "nr-res-intensity"].forEach((id) => setText(id, "Invalid Input"));
      setText("nr-res-spacing", "Check input bounds");
    } else if (!state.lampOn) {
      setText("nr-res-order", String(state.ringOrder));
      setText("nr-res-type", state.ringType === "dark" ? "Dark Ring" : "Bright Ring");
      setText("nr-res-radius", `${m.radiusMm.toFixed(3)} mm`);
      setText("nr-res-diameter", `${m.diameterMm.toFixed(3)} mm`);
      setText("nr-res-thickness", `${m.thicknessUm.toFixed(3)} µm`);
      setText("nr-res-wl", `${m.wavelengthNm.toFixed(1)} nm`);
      setText("nr-res-R", `${m.radiusCurvatureM.toFixed(2)} m`);
      setText("nr-res-mu", state.mediumKey === "mystery" ? "Unknown" : m.mediumIndex.toFixed(3));
      setText("nr-res-intensity", "0.000 (Lamp OFF)");
    } else {
      setText("nr-res-order", String(m.ringOrder));
      setText("nr-res-type", m.ringType === "dark" ? "Dark Ring" : "Bright Ring");
      setText("nr-res-mode-sub", m.observationMode === "reflected" ? "Reflected Light" : "Transmitted Light");
      setText("nr-res-radius", `${m.radiusMm.toFixed(3)} mm`);
      setText("nr-res-diameter", `${m.diameterMm.toFixed(3)} mm`);
      setText("nr-res-meas-focus", state.measurementMode === "radius" ? `Active Focus: Radius r = ${m.radiusMm.toFixed(3)} mm` : `Active Focus: Diameter D = ${m.diameterMm.toFixed(3)} mm`);
      setText("nr-res-spacing", `ΔD_${m.ringOrder} = D_${m.ringOrder + 1} - D_${m.ringOrder} = ${m.spacingDiameterMm.toFixed(3)} mm`);
      setText("nr-res-thickness", `${m.thicknessUm.toFixed(3)} µm`);
      setText("nr-res-wl", `${m.wavelengthNm.toFixed(1)} nm`);
      setText("nr-res-R", `${m.radiusCurvatureM.toFixed(2)} m`);
      setText("nr-res-mu", state.mediumKey === "mystery" ? "Unknown" : m.mediumIndex.toFixed(3));
      setText("nr-res-intensity", `${m.relativeIntensity.toFixed(3)}`);
    }

    setText("nr-kpi-calc-wl", state.calculatedLambdaNm > 0 ? `Extracted λ: ${state.calculatedLambdaNm.toFixed(1)} nm` : "Extracted λ: —");
    setText("nr-kpi-calc-mu", state.calculatedMediumIndex > 0 ? `Est. μ: ${state.calculatedMediumIndex.toFixed(3)}` : "Optical Medium");
    setText("nr-kpi-error", state.calculatedLambdaNm > 0 ? `Rel. Error: ${state.calculatedErrorPct.toFixed(2)}%` : "Slope = 4λR / μ");

    const readout = document.getElementById("nr-caliper-readout");
    if (readout && state.caliperActive && state.caliperPoints.length === 2 && m) {
      const [p1, p2] = state.caliperPoints;
      const distMm = Math.hypot(p2.xMm - p1.xMm, p2.yMm - p1.yMm);
      readout.innerHTML = `<strong>Measured Caliper Span:</strong> <strong>${distMm.toFixed(3)} mm</strong> (Radius ≈ ${(distMm / 2).toFixed(3)} mm) &bull; Selected Theoretical Ring D_${state.ringOrder} = ${m.diameterMm.toFixed(3)} mm`;
    }

    updateComparisonToolUI();
  }

  function updateComparisonToolUI() {
    const out = document.getElementById("nr-compare-output");
    if (!out) return;
    if (state.validationError) {
      out.innerHTML = `<span style="color:#b91c1c;">Fix validation errors above to compare rings.</span>`;
      return;
    }

    const rA = computeRingMetrics({
      wavelengthNm: state.wavelengthNm,
      radiusCurvatureM: state.radiusCurvatureM,
      mediumIndex: state.mediumIndex,
      ringOrder: state.compareOrderA,
      ringType: state.ringType,
      observationMode: state.observationMode
    });
    const rB = computeRingMetrics({
      wavelengthNm: state.wavelengthNm,
      radiusCurvatureM: state.radiusCurvatureM,
      mediumIndex: state.mediumIndex,
      ringOrder: state.compareOrderB,
      ringType: state.ringType,
      observationMode: state.observationMode
    });

    if (!rA.valid || !rB.valid) return;
    const diffD = Math.abs(rB.diameterMm - rA.diameterMm);
    const diffR = Math.abs(rB.radiusMm - rA.radiusMm);

    out.innerHTML = `
      <div><strong>Ring ${rA.ringOrder} (${rA.ringType}):</strong> r = ${rA.radiusMm.toFixed(3)} mm, D = ${rA.diameterMm.toFixed(3)} mm, t = ${rA.thicknessUm.toFixed(3)} µm</div>
      <div><strong>Ring ${rB.ringOrder} (${rB.ringType}):</strong> r = ${rB.radiusMm.toFixed(3)} mm, D = ${rB.diameterMm.toFixed(3)} mm, t = ${rB.thicknessUm.toFixed(3)} µm</div>
      <div style="margin-top:4px; color:#5b21b6;"><strong>Difference:</strong> |Δr| = ${diffR.toFixed(3)} mm, |ΔD| = ${diffD.toFixed(3)} mm (ΔD_${rA.ringOrder}→${rA.ringOrder + 1} = ${rA.spacingDiameterMm.toFixed(3)} mm)</div>
    `;
  }

  // =========================================================
  // 6. OBSERVATION TABLE & EXPORTS
  // =========================================================
  function renderObservationsTable() {
    const tbody = document.getElementById("nr-obs-table-body");
    const emptyState = document.getElementById("nr-obs-empty-state");
    const badge = document.getElementById("nr-obs-count-badge");
    if (!tbody) return;

    if (badge) badge.textContent = `${state.observations.length} Trial${state.observations.length === 1 ? "" : "s"}`;
    const hdrObs = document.getElementById("nr-header-obs-count");
    if (hdrObs) hdrObs.textContent = `${state.observations.length} Observation${state.observations.length === 1 ? "" : "s"}`;

    if (state.observations.length === 0) {
      tbody.innerHTML = "";
      emptyState?.classList.remove("hidden");
      return;
    }

    emptyState?.classList.add("hidden");
    tbody.innerHTML = state.observations
      .map(
        (o, idx) => `
      <tr>
        <td><strong>#${idx + 1}</strong></td>
        <td>${o.wavelengthNm.toFixed(1)}</td>
        <td>${o.mediumIndex.toFixed(3)}</td>
        <td>${o.ringType === "dark" ? "Dark" : "Bright"} (${o.observationMode === "reflected" ? "Refl" : "Trans"})</td>
        <td><strong>${o.ringOrder}</strong></td>
        <td>${o.radiusMm.toFixed(3)}</td>
        <td><strong>${o.diameterMm.toFixed(3)}</strong></td>
        <td>${o.dSquaredMm2.toFixed(3)}</td>
        <td><button type="button" class="nr-control-btn nr-del-obs-btn" data-del-nr-obs="${idx}">Delete</button></td>
      </tr>
    `
      )
      .join("");
  }

  function recordCurrentObservation() {
    if (!state.lampOn) {
      showToast?.("Turn ON monochromatic illumination before recording an observation.");
      return;
    }
    if (state.validationError || !state.currentMetrics) {
      showToast?.("Resolve invalid parameter inputs before recording.");
      return;
    }

    const m = state.currentMetrics;
    state.observations.push({
      wavelengthNm: m.wavelengthNm,
      radiusCurvatureM: m.radiusCurvatureM,
      mediumKey: state.mediumKey,
      mediumName: MEDIUM_PRESETS[state.mediumKey]?.name || `Custom (${m.mediumIndex.toFixed(3)})`,
      mediumIndex: m.mediumIndex,
      ringType: m.ringType,
      observationMode: m.observationMode,
      ringOrder: m.ringOrder,
      radiusMm: m.radiusMm,
      diameterMm: m.diameterMm,
      dSquaredMm2: m.diameterSqMm2,
      thicknessUm: m.thicknessUm,
      timestamp: new Date().toLocaleTimeString()
    });

    onExperimentRecorded?.("newtons-rings", {
      trial: state.observations.length,
      ringOrder: m.ringOrder,
      diameterMm: m.diameterMm,
      dSquaredMm2: m.diameterSqMm2,
      wavelengthNm: m.wavelengthNm,
      radiusCurvatureM: m.radiusCurvatureM,
      medium: state.mediumKey
    });

    const distinctDarkOrders = new Set(state.observations.filter((o) => o.ringType === "dark").map((o) => o.ringOrder));
    if (distinctDarkOrders.size >= 5 && !state.challenges.alignRing) {
      completeChallenge("alignRing", "nr.alignRing", 150, "Vernier Alignment Master");
    }

    showToast?.(`Recorded Order ${m.ringOrder} (${m.ringType}): r = ${m.radiusMm.toFixed(3)} mm, D = ${m.diameterMm.toFixed(3)} mm`);
    renderAll();
  }

  function exportLogbookCsv() {
    if (state.observations.length === 0) {
      showToast?.("No observations available to export.");
      return;
    }
    const headers = ["Trial", "Wavelength_nm", "Medium_Index", "Ring_Type", "Observation_Mode", "Ring_Order", "Radius_mm", "Diameter_mm", "Diameter_Squared_mm2", "Timestamp"];
    const rows = state.observations.map((o, idx) => [
      idx + 1,
      o.wavelengthNm.toFixed(1),
      o.mediumIndex.toFixed(3),
      o.ringType,
      o.observationMode,
      o.ringOrder,
      o.radiusMm.toFixed(4),
      o.diameterMm.toFixed(4),
      o.dSquaredMm2.toFixed(4),
      `"${o.timestamp}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `Newtons_Rings_Observations_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast?.("Exported Newton's Rings observations to CSV.");
  }

  function exportLabReportPdf() {
    if (state.observations.length === 0) {
      showToast?.("Record at least one observation before exporting PDF.");
      return;
    }

    const columns = ["Trial", "λ (nm)", "μ", "Ring Type", "Order", "Radius (mm)", "Diameter (mm)", "D² (mm²)"];
    const rows = state.observations.map((o, idx) => [
      `#${idx + 1}`,
      o.wavelengthNm.toFixed(1),
      o.mediumIndex.toFixed(3),
      o.ringType,
      String(o.ringOrder),
      o.radiusMm.toFixed(3),
      o.diameterMm.toFixed(3),
      o.dSquaredMm2.toFixed(3)
    ]);

    generateLabReportPdf({
      labTitle: "Newton's Rings Thin-Film Interference Report",
      labSubtitle: "Wave Optics, Ring Diameter Law & Lens Curvature Determination",
      experimentCode: "EXP-12",
      summaryMetrics: [
        { label: "Wavelength (λ)", value: `${state.wavelengthNm.toFixed(1)} nm`, color: [109, 40, 217] },
        { label: "Radius of Curvature (R)", value: `${state.radiusCurvatureM.toFixed(2)} m`, color: [2, 132, 199] },
        { label: "Medium Index (μ)", value: state.mediumIndex.toFixed(3), color: [16, 185, 129] },
        { label: "Observations", value: `${state.observations.length}`, color: [217, 119, 6] }
      ],
      columns,
      rows,
      filename: `Newtons_Rings_Report_${Date.now()}.pdf`,
      orientation: "landscape"
    });
  }

  // =========================================================
  // 7. EXPERIMENTAL RADIUS CALCULATOR
  // =========================================================
  function runRadiusCalculator() {
    const out = document.getElementById("nr-calc-output");
    if (!out) return;

    const wl = parseFloat(document.getElementById("nr-calc-wl")?.value);
    const mu = parseFloat(document.getElementById("nr-calc-mu")?.value);
    const m = parseInt(document.getElementById("nr-calc-m")?.value, 10);
    const dm = parseFloat(document.getElementById("nr-calc-dm")?.value);
    const n = parseInt(document.getElementById("nr-calc-n")?.value, 10);
    const dn = parseFloat(document.getElementById("nr-calc-dn")?.value);

    const res = calculateRadiusOfCurvatureFromRings({
      wavelengthNm: wl,
      mediumIndex: mu,
      orderM: m,
      diameterMmM: dm,
      orderN: n,
      diameterMmN: dn
    });

    if (!res.valid) {
      out.innerHTML = `<span style="color:#b91c1c; font-weight:700;">Validation Error:</span> ${res.error}`;
      return;
    }

    out.innerHTML = `
      <div><strong>Formula:</strong> R = μ(D<sub>m</sub>² − D<sub>n</sub>²) / [4λ(m − n)]</div>
      <div><strong>Step 1 (Numerator):</strong> μ(D<sub>${m}</sub>² − D<sub>${n}</sub>²) = ${mu.toFixed(3)} × (${dm.toFixed(3)}² − ${dn.toFixed(3)}²) × 10⁻⁶ = ${res.steps.numeratorM2.toExponential(4)} m²</div>
      <div><strong>Step 2 (Denominator):</strong> 4λ(m − n) = 4 × ${wl.toFixed(1)} × 10⁻⁹ × (${m} − ${n}) = ${res.steps.denominatorM.toExponential(4)} m</div>
      <div style="margin-top:4px; color:#5b21b6; font-size:13.5px;"><strong>Result:</strong> <strong>R = ${res.radiusM.toFixed(4)} m</strong> (${res.radiusCm.toFixed(2)} cm)</div>
    `;
  }

  function fillCalculatorFromDarkObservations() {
    const darkObs = state.observations.filter((o) => o.ringType === "dark");
    let first, second;
    if (darkObs.length >= 2) {
      const sorted = [...darkObs].sort((a, b) => a.ringOrder - b.ringOrder);
      first = sorted[0];
      second = sorted[sorted.length - 1];
      if (first.ringOrder === second.ringOrder) {
        showToast?.("Need two different dark-ring orders to compute R.");
        return;
      }
    } else {
      // Fallback: fill using two distinct theoretical dark-ring orders at current setup
      const r5 = computeRingMetrics({ wavelengthNm: state.wavelengthNm, radiusCurvatureM: state.radiusCurvatureM, mediumIndex: state.mediumIndex, ringOrder: 5, ringType: "dark", observationMode: state.observationMode });
      const r10 = computeRingMetrics({ wavelengthNm: state.wavelengthNm, radiusCurvatureM: state.radiusCurvatureM, mediumIndex: state.mediumIndex, ringOrder: 10, ringType: "dark", observationMode: state.observationMode });
      first = { ringOrder: 5, diameterMm: r5.diameterMm, wavelengthNm: state.wavelengthNm, mediumIndex: state.mediumIndex };
      second = { ringOrder: 10, diameterMm: r10.diameterMm, wavelengthNm: state.wavelengthNm, mediumIndex: state.mediumIndex };
    }

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("nr-calc-wl", second.wavelengthNm.toFixed(1));
    setVal("nr-calc-mu", second.mediumIndex.toFixed(3));
    setVal("nr-calc-m", second.ringOrder);
    setVal("nr-calc-dm", second.diameterMm.toFixed(3));
    setVal("nr-calc-n", first.ringOrder);
    setVal("nr-calc-dn", first.diameterMm.toFixed(3));
    runRadiusCalculator();
  }

  // =========================================================
  // 8. CHALLENGES & RESET
  // =========================================================
  function renderChallenges() {
    const list = document.getElementById("nr-missions-list");
    if (!list) return;
    const missions = [
      { id: "alignRing", title: "Dark Ring Measurement Sweep", desc: "Record 5 distinct dark-ring orders into the logbook.", completed: state.challenges.alignRing, reward: "+150 XP" },
      { id: "extractLambda", title: "Wavelength Regression", desc: "Log 4+ dark ring orders to verify linear regression within 2% error.", completed: state.challenges.extractLambda, reward: "+200 XP" },
      { id: "mysteryMedium", title: "Mystery Film Refractometry", desc: "Measure 3+ dark rings under Mystery Liquid to extract refractive index μ.", completed: state.challenges.mysteryMedium, reward: "+250 XP" }
    ];
    list.innerHTML = missions
      .map(
        (m) => `
      <div class="nr-mission-item ${m.completed ? "completed" : ""}">
        <div class="nr-mission-body">
          <strong>${m.completed ? "✓ " : ""}${m.title}</strong>
          <p>${m.desc}</p>
        </div>
        <span class="nr-mission-reward">${m.reward}</span>
      </div>
    `
      )
      .join("");
  }

  function completeChallenge(key, challengeId, xp, name, badgeId, badgeTitle) {
    if (state.challenges[key]) return;
    state.challenges[key] = true;
    renderChallenges();
    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted({ challengeId, xp, name, badgeId, badgeTitle, title: name });
    } else {
      onXpAwarded?.(xp, name);
      if (badgeId) unlockBadge?.(badgeId, badgeTitle || name);
    }
    showToast?.(`Challenge complete: ${name} (+${xp} XP)`);
  }

  function populateComparisonDropdowns() {
    const selA = document.getElementById("nr-compare-a");
    const selB = document.getElementById("nr-compare-b");
    if (!selA || !selB) return;
    const opts = Array.from({ length: LIMITS.maxOrder }, (_, i) => `<option value="${i + 1}">Order ${i + 1}</option>`).join("");
    selA.innerHTML = opts;
    selB.innerHTML = opts;
    selA.value = String(state.compareOrderA);
    selB.value = String(state.compareOrderB);
  }

  function resetExperiment() {
    state.simStatus = "running";
    state.lampOn = true;
    state.sourceKey = "sodium-yellow";
    state.wavelengthNm = 589.0;
    state.radiusCurvatureM = 1.0;
    state.ringOrder = 5;
    state.ringType = "dark";
    state.mediumKey = "air";
    state.mediumIndex = 1.0;
    state.observationMode = "reflected";
    state.measurementMode = "diameter";
    state.microscopePosMm = 0.0;
    state.zoomPreset = "1x";
    state.fovRadiusMm = 4.5;
    state.caliperActive = false;
    state.caliperPoints = [];
    state.compareOrderA = 5;
    state.compareOrderB = 10;

    // Sync inputs
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("nr-wl-slider", "589");
    setVal("nr-wl-input", "589");
    setVal("nr-radius-slider", "1.0");
    setVal("nr-radius-input", "1.00");
    setVal("nr-order-select", "5");
    setVal("nr-medium-select", "air");
    setVal("nr-mu-input", "1.000");
    setVal("nr-pos-slider", "0");

    document.querySelectorAll(".nr-spectral-chip").forEach((c) => {
      c.classList.toggle("active", c.getAttribute("data-source") === "sodium-yellow");
    });
    document.querySelectorAll(".nr-zoom-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-zoom") === "1x");
    });

    const calBtn = document.getElementById("nr-btn-caliper-toggle");
    if (calBtn) {
      calBtn.textContent = "2-Pt Caliper: OFF";
      calBtn.classList.remove("active");
    }
    const calReadout = document.getElementById("nr-caliper-readout");
    if (calReadout) {
      calReadout.innerHTML = "<strong>Ring Selector / Caliper:</strong> Click any ring on the interference pattern to inspect or enable <strong>2-Pt Caliper</strong> to measure directly across a ring.";
    }

    recomputePhysics();
    renderAll();
    showToast?.("Newton's Rings reset to default Sodium Lamp (589 nm), R = 1.00 m, Air.");
  }

  // =========================================================
  // 9. EVENT BINDINGS
  // =========================================================
  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    // Header Actions
    document.getElementById("nr-btn-start")?.addEventListener("click", () => {
      state.simStatus = "running";
      state.lampOn = true;
      renderAll();
    });

    document.getElementById("nr-btn-pause")?.addEventListener("click", () => {
      state.simStatus = state.simStatus === "paused" ? "running" : "paused";
      renderAll();
    });

    document.getElementById("nr-btn-reset")?.addEventListener("click", resetExperiment);
    document.getElementById("nr-btn-help")?.addEventListener("click", () => {
      document.getElementById("btn-open-help")?.click();
    });

    document.getElementById("nr-btn-power-lamp")?.addEventListener("click", () => {
      state.lampOn = !state.lampOn;
      renderAll();
    });

    // Spectral Chips & Custom Wavelength Slider + Input
    const wlSlider = document.getElementById("nr-wl-slider");
    const wlInput = document.getElementById("nr-wl-input");

    document.querySelectorAll(".nr-spectral-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const srcId = chip.getAttribute("data-source");
        document.querySelectorAll(".nr-spectral-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        if (srcId && SPECTRAL_SOURCES[srcId]) {
          state.sourceKey = srcId;
          state.wavelengthNm = SPECTRAL_SOURCES[srcId].wavelengthNm;
          if (wlSlider) wlSlider.value = String(state.wavelengthNm);
          if (wlInput) wlInput.value = String(state.wavelengthNm);
        } else {
          state.sourceKey = "custom";
        }
        renderAll();
      });
    });

    const handleWavelengthChange = (raw) => {
      state.wavelengthNm = raw;
      state.sourceKey = "custom";
      document.querySelectorAll(".nr-spectral-chip").forEach((c) => {
        c.classList.toggle("active", c.getAttribute("data-source") === "custom");
      });
      if (wlSlider && Number(raw) >= 400 && Number(raw) <= 700) wlSlider.value = String(raw);
      if (wlInput && wlInput.value !== String(raw)) wlInput.value = String(raw);
      renderAll();
    };
    wlSlider?.addEventListener("input", (e) => handleWavelengthChange(parseFloat(e.target.value)));
    wlInput?.addEventListener("input", (e) => handleWavelengthChange(parseFloat(e.target.value)));

    // Radius of Curvature (m) Slider + Numeric Input
    const radSlider = document.getElementById("nr-radius-slider");
    const radInput = document.getElementById("nr-radius-input");
    const handleRadiusChange = (raw) => {
      state.radiusCurvatureM = raw;
      if (radSlider && Number(raw) >= 0.5 && Number(raw) <= 5.0) radSlider.value = String(raw);
      if (radInput && radInput.value !== String(raw)) radInput.value = String(raw);
      renderAll();
    };
    radSlider?.addEventListener("input", (e) => handleRadiusChange(parseFloat(e.target.value)));
    radInput?.addEventListener("input", (e) => handleRadiusChange(parseFloat(e.target.value)));

    // Ring Order & Ring Type
    document.getElementById("nr-order-select")?.addEventListener("change", (e) => {
      state.ringOrder = parseInt(e.target.value, 10) || 5;
      renderAll();
    });
    document.getElementById("nr-btn-type-dark")?.addEventListener("click", () => {
      state.ringType = "dark";
      renderAll();
    });
    document.getElementById("nr-btn-type-bright")?.addEventListener("click", () => {
      state.ringType = "bright";
      renderAll();
    });

    // Film Medium & Refractive Index
    const medSel = document.getElementById("nr-medium-select");
    const muInput = document.getElementById("nr-mu-input");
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

    // Observation Mode & Measurement Mode
    document.getElementById("nr-btn-mode-reflected")?.addEventListener("click", () => {
      state.observationMode = "reflected";
      renderAll();
    });
    document.getElementById("nr-btn-mode-transmitted")?.addEventListener("click", () => {
      state.observationMode = "transmitted";
      renderAll();
    });
    document.getElementById("nr-btn-meas-diameter")?.addEventListener("click", () => {
      state.measurementMode = "diameter";
      renderAll();
    });
    document.getElementById("nr-btn-meas-radius")?.addEventListener("click", () => {
      state.measurementMode = "radius";
      renderAll();
    });

    // Microscope Stepper Controls & Quick Snap
    const posSlider = document.getElementById("nr-pos-slider");
    posSlider?.addEventListener("input", (e) => {
      state.microscopePosMm = parseFloat(e.target.value) || 0;
      renderAll();
    });
    const moveMicro = (delta) => {
      state.microscopePosMm = Math.max(-15, Math.min(15, Number((state.microscopePosMm + delta).toFixed(3))));
      if (posSlider) posSlider.value = String(state.microscopePosMm);
      renderAll();
    };
    document.getElementById("nr-btn-step-dec-big")?.addEventListener("click", () => moveMicro(-1.0));
    document.getElementById("nr-btn-step-dec-med")?.addEventListener("click", () => moveMicro(-0.1));
    document.getElementById("nr-btn-step-dec-fine")?.addEventListener("click", () => moveMicro(-0.01));
    document.getElementById("nr-btn-step-inc-fine")?.addEventListener("click", () => moveMicro(0.01));
    document.getElementById("nr-btn-step-inc-med")?.addEventListener("click", () => moveMicro(0.1));
    document.getElementById("nr-btn-step-inc-big")?.addEventListener("click", () => moveMicro(1.0));
    document.getElementById("nr-btn-zero")?.addEventListener("click", () => {
      state.microscopePosMm = 0;
      if (posSlider) posSlider.value = "0";
      renderAll();
    });

    const setZoomPreset = (preset) => {
      const map = { "2x": 2.25, "1x": 4.5, "0.5x": 9.0 };
      state.zoomPreset = map[preset] ? preset : "1x";
      state.fovRadiusMm = map[state.zoomPreset];
      document.querySelectorAll(".nr-zoom-btn").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-zoom") === state.zoomPreset);
      });
    };

    document.querySelectorAll(".nr-zoom-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setZoomPreset(btn.getAttribute("data-zoom"));
        renderRingsCanvas();
        renderIntensityCanvas();
      });
    });

    const snapOrder = (order, side = "right") => {
      const met = computeRingMetrics({
        wavelengthNm: state.wavelengthNm,
        radiusCurvatureM: state.radiusCurvatureM,
        mediumIndex: state.mediumIndex,
        ringOrder: order,
        ringType: state.ringType,
        observationMode: state.observationMode
      });
      if (!met.valid) return;
      state.ringOrder = order;
      const ordSel = document.getElementById("nr-order-select");
      if (ordSel) ordSel.value = String(order);
      if (met.radiusMm > state.fovRadiusMm * 0.96) {
        setZoomPreset(met.radiusMm <= 4.5 ? "1x" : "0.5x");
      }
      state.microscopePosMm = side === "left" ? -met.radiusMm : met.radiusMm;
      if (posSlider) posSlider.value = String(state.microscopePosMm);
      renderAll();
    };
    document.getElementById("nr-btn-snap-selected")?.addEventListener("click", () => snapOrder(state.ringOrder, "right"));
    document.getElementById("nr-btn-snap-l5")?.addEventListener("click", () => snapOrder(5, "left"));
    document.getElementById("nr-btn-snap-r5")?.addEventListener("click", () => snapOrder(5, "right"));
    document.getElementById("nr-btn-snap-l10")?.addEventListener("click", () => snapOrder(10, "left"));
    document.getElementById("nr-btn-snap-r10")?.addEventListener("click", () => snapOrder(10, "right"));

    // Interactive Rings Canvas Click (Ring Selection OR 2-Point Caliper)
    document.getElementById("nr-btn-caliper-toggle")?.addEventListener("click", (e) => {
      state.caliperActive = !state.caliperActive;
      state.caliperPoints = [];
      e.currentTarget.textContent = state.caliperActive ? "2-Pt Caliper: ON" : "2-Pt Caliper: OFF";
      e.currentTarget.classList.toggle("active", state.caliperActive);
      const readout = document.getElementById("nr-caliper-readout");
      if (readout) {
        readout.innerHTML = state.caliperActive
          ? "<strong>2-Pt Caliper Active:</strong> Click Point 1 on one side of a ring, then Point 2 across the ring."
          : "<strong>Ring Selector Active:</strong> Click any fringe to select its nearest order.";
      }
      renderRingsCanvas();
    });

    ringsCanvas?.addEventListener("click", (e) => {
      if (!state.lampOn || state.validationError) return;
      const rect = ringsCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = ((e.clientX - rect.left) * RINGS_SIZE) / rect.width;
      const py = ((e.clientY - rect.top) * RINGS_SIZE) / rect.height;
      const cx = RINGS_SIZE / 2;
      const cy = RINGS_SIZE / 2;
      const maxPxR = RINGS_SIZE / 2 - 10;
      const pxPerMm = maxPxR / state.fovRadiusMm;
      const xMm = (px - cx) / pxPerMm;
      const yMm = (py - cy) / pxPerMm;

      if (state.caliperActive) {
        if (state.caliperPoints.length >= 2) state.caliperPoints = [];
        state.caliperPoints.push({ px, py, xMm, yMm });
        const readout = document.getElementById("nr-caliper-readout");
        if (state.caliperPoints.length === 1 && readout) {
          readout.innerHTML = `<strong>P1 Set:</strong> (${xMm.toFixed(2)} mm, ${yMm.toFixed(2)} mm) — Click Point 2 across the ring.`;
        } else if (state.caliperPoints.length === 2 && readout) {
          const [p1, p2] = state.caliperPoints;
          const distMm = Math.hypot(p2.xMm - p1.xMm, p2.yMm - p1.yMm);
          readout.innerHTML = `<strong>Measured Caliper Span:</strong> <strong>${distMm.toFixed(3)} mm</strong> (Radius ≈ ${(distMm / 2).toFixed(3)} mm) &bull; Selected Theoretical Ring D_${state.ringOrder} = ${state.currentMetrics?.diameterMm.toFixed(3)} mm`;
        }
        renderRingsCanvas();
        return;
      }

      // Snap to nearest ring order 1..20 matching clicked radial distance
      const clickRMm = Math.hypot(xMm, yMm);
      let bestOrder = state.ringOrder;
      let bestDiff = Infinity;
      for (let m = 1; m <= LIMITS.maxOrder; m++) {
        const met = computeRingMetrics({
          wavelengthNm: state.wavelengthNm,
          radiusCurvatureM: state.radiusCurvatureM,
          mediumIndex: state.mediumIndex,
          ringOrder: m,
          ringType: state.ringType,
          observationMode: state.observationMode
        });
        if (met.valid) {
          const d = Math.abs(met.radiusMm - clickRMm);
          if (d < bestDiff) {
            bestDiff = d;
            bestOrder = m;
          }
        }
      }
      snapOrder(bestOrder, xMm < 0 ? "left" : "right");
      const readout = document.getElementById("nr-caliper-readout");
      if (readout && state.currentMetrics) {
        readout.innerHTML = `<strong>Selected Order ${bestOrder} (${state.ringType}):</strong> r = ${state.currentMetrics.radiusMm.toFixed(3)} mm, D = ${state.currentMetrics.diameterMm.toFixed(3)} mm, Film t = ${state.currentMetrics.thicknessUm.toFixed(3)} µm`;
      }
    });

    // Comparison Selectors
    document.getElementById("nr-compare-a")?.addEventListener("change", (e) => {
      state.compareOrderA = parseInt(e.target.value, 10) || 5;
      updateComparisonToolUI();
    });
    document.getElementById("nr-compare-b")?.addEventListener("change", (e) => {
      state.compareOrderB = parseInt(e.target.value, 10) || 10;
      updateComparisonToolUI();
    });

    // Radius Calculator
    document.getElementById("nr-btn-calc-run")?.addEventListener("click", runRadiusCalculator);
    document.getElementById("nr-btn-calc-fill")?.addEventListener("click", fillCalculatorFromDarkObservations);

    // Observations Logbook Buttons + Delete Delegation
    document.getElementById("nr-btn-record")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("nr-btn-record-table")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("nr-btn-export-csv")?.addEventListener("click", exportLogbookCsv);
    document.getElementById("nr-btn-export-pdf")?.addEventListener("click", exportLabReportPdf);
    document.getElementById("nr-btn-clear-obs")?.addEventListener("click", () => {
      if (state.observations.length === 0) {
        showToast?.("No observations to clear.");
        return;
      }
      if (window.confirm("Clear all recorded Newton's Rings observations?")) {
        state.observations = [];
        renderAll();
        showToast?.("Observation logbook cleared.");
      }
    });

    document.getElementById("nr-obs-table-body")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del-nr-obs]");
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-del-nr-obs"), 10);
      if (!isNaN(idx) && idx >= 0 && idx < state.observations.length) {
        state.observations.splice(idx, 1);
        renderAll();
      }
    });
  }

  function renderAll() {
    recomputePhysics();
    renderRingsCanvas();
    renderBenchCanvas();
    renderIntensityCanvas();
    renderGraphCanvas();
    renderObservationsTable();
    updateTelemetryUI();
  }

  function init() {
    if (isInitialized) {
      renderAll();
      return;
    }
    isInitialized = true;

    ringsCanvas = document.getElementById("nr-rings-canvas");
    if (ringsCanvas) ringsCtx = ringsCanvas.getContext("2d");
    benchCanvas = document.getElementById("nr-bench-canvas");
    if (benchCanvas) benchCtx = benchCanvas.getContext("2d");
    intensityCanvas = document.getElementById("nr-intensity-canvas");
    if (intensityCanvas) intensityCtx = intensityCanvas.getContext("2d");
    graphCanvas = document.getElementById("nr-graph-canvas");
    if (graphCanvas) graphCtx = graphCanvas.getContext("2d");

    populateComparisonDropdowns();
    bindEvents();
    renderChallenges();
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

  function hydrateChallenges(completedIds = []) {
    if (completedIds.includes("nr.alignRing")) state.challenges.alignRing = true;
    if (completedIds.includes("nr.extractLambda")) state.challenges.extractLambda = true;
    if (completedIds.includes("nr.mysteryMedium")) state.challenges.mysteryMedium = true;
    renderChallenges();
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
