/**
 * PhysiX — Hall Effect Semiconductor Virtual Laboratory Controller
 *
 * Pure UI / Canvas2D / Logbook controller powered by src/hall-effect-physics.js.
 * Preserves PhysiX integration API: init, renderAll, hydrateChallenges, getState, destroy.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import {
  MATERIAL_PRESETS,
  computeHallEffectMetrics,
  calculateCarrierFromHallMeasurement
} from "./hall-effect-physics.js";

export function createHallEffectExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    unlockBadge,
    onChallengeCompleted
  } = callbacks;

  const state = {
    animRunning: true,
    magnetPowerOn: true,
    specimenPowerOn: true,
    iPolarityForward: true, // true = +x right, false = -x left
    bPolarityNormal: true,  // true = -z into plane (+B), false = +z out of plane (-B)

    // Adjustable Physical Inputs
    currentMa: 10.0,
    magneticFieldT: 0.5,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    carrierConcentrationM3: 1e22,
    carrierType: "n-type",
    materialKey: "custom-n",
    temperatureK: 300,
    resistivityOhmM: 0.015,
    omitResistivity: false,

    validationError: null,
    metrics: null,
    observations: [],

    challenges: {
      carrierType: { completed: false, xp: 100, testedN: false, testedP: false, reversedPol: false },
      linearSweep: { completed: false, xp: 125, fields: [] },
      carrierDensity: { completed: false, xp: 150, solved: false }
    }
  };

  let benchCanvas = null;
  let benchCtx = null;
  let graphBCanvas = null;
  let graphBCtx = null;
  let graphICanvas = null;
  let graphICtx = null;
  let graphInvNCanvas = null;
  let graphInvNCtx = null;

  let isInitialized = false;
  let eventsBound = false;
  let animationFrameId = null;
  let carrierPhase = 0;
  let benchHotspots = [];
  let hoverHotspotId = null;

  // Deterministic seed lattice (small number of clearly spaced charge carriers)
  const CARRIER_COUNT = 16;
  const carriers = Array.from({ length: CARRIER_COUNT }, (_, idx) => ({
    u: ((idx * 0.6180339887) % 1),       // horizontal normalized position [0..1]
    vBase: (((idx * 5) % CARRIER_COUNT) + 0.5) / CARRIER_COUNT // vertical slot [0..1]
  }));

  const BENCH_W = 840;
  const BENCH_H = 460;
  const GRAPH_W = 420;
  const GRAPH_H = 260;

  function prepareDpi(canvas, ctx, w, h) {
    const dpr = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function recomputePhysics() {
    const effCurrentA = state.specimenPowerOn ? (state.iPolarityForward ? 1 : -1) * (state.currentMa * 1e-3) : 0;
    const effFieldT = state.magnetPowerOn ? (state.bPolarityNormal ? 1 : -1) * state.magneticFieldT : 0;

    if (!state.specimenPowerOn) {
      state.validationError = null;
      state.metrics = {
        valid: true,
        powerOffCurrent: true,
        currentA: 0,
        magneticFieldT: effFieldT,
        thicknessM: state.thicknessMm * 1e-3,
        widthM: state.widthMm * 1e-3,
        lengthM: state.lengthMm * 1e-3,
        carrierConcentrationM3: state.carrierConcentrationM3,
        carrierType: state.carrierType,
        temperatureK: state.temperatureK,
        hallCoeffM3C: (state.carrierType === "n-type" ? -1 : 1) / (state.carrierConcentrationM3 * 1.602176634e-19),
        hallVoltageV: 0,
        hallVoltageMv: 0,
        hallElectricFieldVm: 0,
        currentDensityAm2: 0,
        driftSpeedMs: 0,
        magneticForceN: 0,
        mobilityM2Vs: null,
        polarityLabel: "Zero (Current OFF)",
        driftDirectionX: 0,
        lorentzForceDirectionY: 0,
        accumulatedEdgeTopSign: 0
      };
      return;
    }

    const res = computeHallEffectMetrics({
      currentA: effCurrentA,
      magneticFieldT: effFieldT,
      thicknessM: state.thicknessMm * 1e-3,
      widthM: state.widthMm * 1e-3,
      lengthM: state.lengthMm * 1e-3,
      carrierConcentrationM3: state.carrierConcentrationM3,
      carrierType: state.carrierType,
      temperatureK: state.temperatureK,
      resistivityOhmM: state.omitResistivity ? null : state.resistivityOhmM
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
  // 1. 3D-PERSPECTIVE LABORATORY APPARATUS & CARRIER DYNAMICS
  // =========================================================
  function registerHotspot(id, x, y, w, h, onClick) {
    benchHotspots.push({ id, x, y, w, h, onClick });
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, lw = 2.2) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 8 * Math.cos(ang - 0.45), y2 - 8 * Math.sin(ang - 0.45));
    ctx.lineTo(x2 - 8 * Math.cos(ang + 0.45), y2 - 8 * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Extruded oblique 3D prism with shaded top/side facets for steel yokes, holders & wafer. */
  function drawIsoPrism(ctx, x, y, w, h, dx, dy, { front, top, side, stroke = "#334155" }, lw = 1.4) {
    ctx.save();
    // Side facet (left if dx < 0, right if dx >= 0)
    ctx.fillStyle = side;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    if (dx >= 0) {
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w + dx, y + h + dy);
      ctx.lineTo(x + w, y + h);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx, y + h + dy);
      ctx.lineTo(x, y + h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top or Bottom facet
    ctx.fillStyle = top;
    ctx.beginPath();
    if (dy <= 0) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w, y);
    } else {
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + dx, y + h + dy);
      ctx.lineTo(x + w + dx, y + h + dy);
      ctx.lineTo(x + w, y + h);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front face
    ctx.fillStyle = front;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  /** High-contrast annotation pill so labels never fade into coils, wires, or gradient fills. */
  function drawLabelPill(ctx, cx, cy, text, opts = {}) {
    const {
      bg = "rgba(255, 255, 255, 0.96)",
      border = "#94a3b8",
      color = "#0f172a",
      font = "700 13px 'JetBrains Mono', monospace",
      padX = 8,
      h = 22,
      align = "center"
    } = opts;
    ctx.save();
    ctx.font = font;
    const estW = Math.max(28, text.length * (font.includes("14") ? 8.4 : font.includes("13") ? 7.8 : 7.2) + padX * 2);
    const rx = align === "center" ? cx - estW / 2 : align === "right" ? cx - estW : cx;
    const ry = cy - h / 2;

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(rx, ry, estW, h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(text, rx + estW / 2, cy + 4.5);
    ctx.restore();
  }

  /** Metallic cylindrical electromagnet solenoid coil with machined copper turns and brass flanges. */
  function drawCopperCoil(ctx, cx, cy, rx, ry, depthOffset, isActive, label = "") {
    ctx.save();
    const x0 = cx - rx;
    const x1 = cx + rx;
    const w = rx * 2;
    const h = ry * 2;
    const dz = depthOffset;

    // Rear brass flange
    ctx.fillStyle = "#78532a";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx + dz * 0.45, cy - Math.abs(dz) * 0.25, rx + 7, ry + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cylindrical enameled copper winding body
    const copperGrad = ctx.createLinearGradient(x0, cy - ry, x0, cy + ry);
    copperGrad.addColorStop(0, isActive ? "#f59e0b" : "#b45309");
    copperGrad.addColorStop(0.28, isActive ? "#fed7aa" : "#d97706");
    copperGrad.addColorStop(0.62, isActive ? "#b45309" : "#78350f");
    copperGrad.addColorStop(1, "#451a03");

    ctx.fillStyle = copperGrad;
    ctx.strokeStyle = "#5c2d0c";
    ctx.beginPath();
    ctx.roundRect(x0, cy - ry, w, h, 8);
    ctx.fill();
    ctx.stroke();

    // Fine helical copper wire ribs
    ctx.strokeStyle = isActive ? "rgba(255, 247, 237, 0.36)" : "rgba(255, 237, 213, 0.2)";
    ctx.lineWidth = 1;
    const ribCount = 13;
    for (let i = 1; i < ribCount; i++) {
      const gx = x0 + (w * i) / ribCount;
      ctx.beginPath();
      ctx.moveTo(gx, cy - ry + 2);
      ctx.lineTo(gx + 3, cy + ry - 2);
      ctx.stroke();
    }

    // Front brass retaining ring + iron pole collar
    ctx.fillStyle = "#b45309";
    ctx.strokeStyle = "#451a03";
    ctx.beginPath();
    ctx.roundRect(x0 - 5, cy - ry - 4, 8, h + 8, 3);
    ctx.roundRect(x1 - 3, cy - ry - 4, 8, h + 8, 3);
    ctx.fill();
    ctx.stroke();

    if (label) {
      drawLabelPill(ctx, cx, cy, label, {
        bg: "rgba(15, 23, 42, 0.94)",
        border: "#fbbf24",
        color: "#fef3c7",
        font: "800 12px 'JetBrains Mono', monospace",
        h: 22
      });
    }
    ctx.restore();
  }

  /** 4 mm insulated laboratory banana binding post with high-contrast terminal tag. */
  function drawTerminalPost(ctx, x, y, color, ringLabel = "", labelDx = 0, labelDy = -16) {
    ctx.save();
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x, y, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();

    if (ringLabel) {
      drawLabelPill(ctx, x + labelDx, y + labelDy, ringLabel, {
        bg: "#ffffff",
        border: color,
        color: "#0f172a",
        font: "800 11.5px 'JetBrains Mono', monospace",
        padX: 5,
        h: 18
      });
    }
    ctx.restore();
  }

  /** Routed insulated bench lead with drop shadow and strain-relief ferrules. */
  function drawInsulatedWire(ctx, p0, c1, c2, p1, color, width = 3) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Soft table shadow under cable
    ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    ctx.moveTo(p0[0] + 1, p0[1] + 4);
    ctx.bezierCurveTo(c1[0] + 1, c1[1] + 4, c2[0] + 1, c2[1] + 4, p1[0] + 1, p1[1] + 4);
    ctx.stroke();

    // Colored PVC jacket
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]);
    ctx.stroke();

    // Subtle glossy cable highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = Math.max(0.8, width * 0.28);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1] - 0.6);
    ctx.bezierCurveTo(c1[0], c1[1] - 0.6, c2[0], c2[1] - 0.6, p1[0], p1[1] - 0.6);
    ctx.stroke();
    ctx.restore();
  }

  /** Clean external bench cable junction block linking Region A wires to Region B instruments. */
  function drawWirePortBlock(ctx, opts) {
    const { id, x, y, w, h, title, reading, unitOrSub, accent, postX, postY, onClick } = opts;
    ctx.save();
    const hovered = id && hoverHotspotId === id;

    ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 3, w, h, 8);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = hovered ? "#4f46e5" : accent;
    ctx.lineWidth = hovered ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillRect(x, y + 4, 4, h - 8);

    ctx.fillStyle = "#475569";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, x + 10, y + 17);

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 14.5px 'JetBrains Mono', monospace";
    ctx.fillText(reading, x + 10, y + 36);

    ctx.fillStyle = "#475569";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText(unitOrSub, x + 10, y + 52);

    if (postX !== undefined && postY !== undefined) {
      drawTerminalPost(ctx, postX, postY, accent);
    }

    if (id && typeof onClick === "function") {
      registerHotspot(id, x, y, w, h, onClick);
    }
    ctx.restore();
  }

  function renderBenchCanvas() {
    if (!benchCanvas || !benchCtx) return;
    prepareDpi(benchCanvas, benchCtx, BENCH_W, BENCH_H);
    benchHotspots = [];

    const ctx = benchCtx;
    const w = BENCH_W;
    const h = BENCH_H;
    const m = state.metrics;
    const bSign = state.bPolarityNormal ? 1 : -1;
    const bActive = state.magnetPowerOn && state.magneticFieldT > 0;
    const isN = state.carrierType === "n-type";
    const iDir = state.iPolarityForward ? 1 : -1;

    ctx.clearRect(0, 0, w, h);

    // 1. Clean PhysiX Light Studio Benchtop Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, "#f8fafc");
    bgGrad.addColorStop(1, "#eceff6");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle bench alignment frame around Region A apparatus center
    ctx.save();
    ctx.fillStyle = "#f1f4fa";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(178, 48, 476, 398, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const cx = 420;
    const cy = 242;

    // 2. Top Field & Convention Indicator Banner (completely clear above U-magnet)
    drawLabelPill(
      ctx,
      cx,
      24,
      bActive
        ? (bSign > 0
          ? `Applied Magnetic Field B = +${state.magneticFieldT.toFixed(3)} T  (−z Into Sample: Front N → Rear S)`
          : `Applied Magnetic Field B = −${state.magneticFieldT.toFixed(3)} T  (+z Out of Sample: Front S ← Rear N)`)
        : "Electromagnet OFF: Applied Magnetic Field B = 0.000 T",
      {
        bg: "#ffffff",
        border: bActive ? "#6366f1" : "#94a3b8",
        color: "#0f172a",
        font: "800 13.5px Inter, sans-serif",
        padX: 16,
        h: 28
      }
    );

    // 3. Physically Accurate U-Shaped Electromagnet Surrounding Air Gap
    ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
    ctx.beginPath();
    ctx.ellipse(cx - 12, 418, 184, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    drawIsoPrism(ctx, 186, 392, 376, 18, -10, -7, {
      front: "#475569",
      top: "#94a3b8",
      side: "#334155",
      stroke: "#1e293b"
    });

    // U-Yoke Left Spine, Upper Bridge Arm, & Lower Bridge Arm
    drawIsoPrism(ctx, 192, 82, 42, 310, -11, -8, {
      front: "#64748b",
      top: "#cbd5e1",
      side: "#475569",
      stroke: "#1e293b"
    });
    drawIsoPrism(ctx, 192, 70, 278, 30, -11, -8, {
      front: "#64748b",
      top: "#e2e8f0",
      side: "#475569",
      stroke: "#1e293b"
    });
    drawIsoPrism(ctx, 192, 360, 278, 30, -11, -8, {
      front: "#475569",
      top: "#94a3b8",
      side: "#334155",
      stroke: "#1e293b"
    });
    drawIsoPrism(ctx, 404, 92, 46, 86, -11, -8, {
      front: "#475569",
      top: "#94a3b8",
      side: "#334155",
      stroke: "#1e293b"
    });

    // Copper Solenoid Windings on Upper/Rear Core & Lower/Front Core
    drawCopperCoil(ctx, 326, 85, 56, 19, -14, bActive, "COIL 1");
    drawCopperCoil(ctx, 326, 374, 56, 19, 14, bActive, "COIL 2");

    // Rear Cylindrical Pole Shoe behind air gap (-z)
    ctx.save();
    const rearCx = cx + 6;
    const rearCy = cy - 4;
    const rearPoleGrad = ctx.createRadialGradient(rearCx - 10, rearCy - 8, 8, rearCx, rearCy, 66);
    rearPoleGrad.addColorStop(0, "#cbd5e1");
    rearPoleGrad.addColorStop(0.76, "#64748b");
    rearPoleGrad.addColorStop(1, "#334155");
    ctx.fillStyle = rearPoleGrad;
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(rearCx, rearCy, 66, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const rearPoleChar = bActive ? (bSign > 0 ? "S" : "N") : "OFF";
    const frontPoleChar = bActive ? (bSign > 0 ? "N" : "S") : "OFF";

    // High-contrast Engraved Pole Badges (clear vertical separation above Current label)
    drawLabelPill(ctx, cx, 128, `REAR POLE: ${rearPoleChar}`, {
      bg: bActive ? (rearPoleChar === "N" ? "#b91c1c" : "#1d4ed8") : "#475569",
      border: "#ffffff",
      color: "#ffffff",
      font: "800 13.5px 'JetBrains Mono', monospace",
      padX: 10,
      h: 24
    });

    // Lower Front Pole Collar & Badge (+z side)
    drawIsoPrism(ctx, cx - 44, 336, 88, 28, -8, -6, {
      front: "#64748b",
      top: "#cbd5e1",
      side: "#334155",
      stroke: "#1e293b"
    });
    drawLabelPill(ctx, cx, 418, `FRONT POLE: ${frontPoleChar}`, {
      bg: bActive ? (frontPoleChar === "N" ? "#b91c1c" : "#1d4ed8") : "#475569",
      border: "#ffffff",
      color: "#ffffff",
      font: "800 13.5px 'JetBrains Mono', monospace",
      padX: 10,
      h: 24
    });

    // Perpendicular Magnetic Field Indicators (⊗ into sample vs ⊙ out of sample) surrounding slab
    if (bActive) {
      ctx.save();
      const bCol = bSign > 0 ? "#4338ca" : "#0369a1";
      ctx.strokeStyle = bCol;
      ctx.fillStyle = bCol;
      ctx.lineWidth = 1.8;
      const gapMarkers = [
        [272, 186], [568, 186],
        [272, 294], [568, 294]
      ];
      for (const [gx, gy] of gapMarkers) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(gx, gy, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bCol;
        if (bSign > 0) {
          ctx.beginPath();
          ctx.moveTo(gx - 5.2, gy - 5.2);
          ctx.lineTo(gx + 5.2, gy + 5.2);
          ctx.moveTo(gx + 5.2, gy - 5.2);
          ctx.lineTo(gx - 5.2, gy + 5.2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(gx, gy, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 4. Rectangular Semiconductor Sample Slab & Distinct Terminals
    const barW = 224;
    const barH = 84;
    const barX = cx - barW / 2;
    const barY = cy - barH / 2;

    // Non-magnetic ceramic sample carrier base & brass mounting post
    ctx.save();
    ctx.fillStyle = "#b45309";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.2;
    ctx.fillRect(cx - 5, barY + barH + 10, 10, 42);
    ctx.strokeRect(cx - 5, barY + barH + 10, 10, 42);
    ctx.restore();

    drawIsoPrism(ctx, barX - 12, barY - 10, barW + 24, barH + 20, 5, 4, {
      front: "#f1f5f9",
      top: "#e2e8f0",
      side: "#cbd5e1",
      stroke: "#64748b"
    }, 1.2);

    // 3D Semiconductor Wafer (depth reflects thicknessMm)
    const thickDepth = Math.max(5, Math.min(13, 4 + state.thicknessMm * 4));
    drawIsoPrism(ctx, barX, barY, barW, barH, thickDepth, -thickDepth * 0.65, {
      front: isN ? "#e0f2fe" : "#fef3c7",
      top: isN ? "#bae6fd" : "#fde68a",
      side: isN ? "#7dd3fc" : "#fcd34d",
      stroke: isN ? "#0369a1" : "#b45309"
    }, 2.4);

    // Longitudinal Current Contacts (Wide rectangular metallic end-caps at Left I+ and Right I-)
    ctx.save();
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 1.5;
    ctx.fillRect(barX - 7, cy - 16, 11, 32);
    ctx.strokeRect(barX - 7, cy - 16, 11, 32);

    ctx.fillStyle = "#059669";
    ctx.strokeStyle = "#064e3b";
    ctx.fillRect(barX + barW - 4, cy - 16, 11, 32);
    ctx.strokeRect(barX + barW - 4, cy - 16, 11, 32);

    // Transverse Hall Voltage Contacts (Distinct circular silver/violet studs at Top +y and Bottom -y)
    for (const [hx, hy, fillC] of [[cx, barY, "#6d28d9"], [cx, barY + barH, "#0f172a"]]) {
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = fillC;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fillC;
      ctx.beginPath();
      ctx.arc(hx, hy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Sample Labels & Dimensions (completely clear of U-yoke spine and wires)
    drawLabelPill(ctx, cx, barY + barH + 34, `Length L = ${state.lengthMm.toFixed(1)} mm`, {
      bg: "#ffffff", border: "#64748b", color: "#0f172a", font: "700 13px 'JetBrains Mono', monospace", h: 22
    });
    drawLabelPill(ctx, barX + 10, cy - 58, `w = ${state.widthMm.toFixed(1)} mm`, {
      bg: "#ffffff", border: "#64748b", color: "#0f172a", font: "700 13px 'JetBrains Mono', monospace", h: 22, align: "center"
    });

    ctx.save();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(barX + barW + thickDepth * 0.6, barY - thickDepth * 0.4);
    ctx.lineTo(barX + barW + 14, barY - 26);
    ctx.stroke();
    ctx.restore();
    drawLabelPill(ctx, barX + barW + 14, barY - 30, `t = ${state.thicknessMm.toFixed(2)} mm`, {
      bg: "#ffffff", border: "#64748b", color: "#0f172a", font: "700 13px 'JetBrains Mono', monospace", h: 22, align: "left"
    });

    drawLabelPill(ctx, cx + 44, barY - 12, "+y Hall", {
      bg: "#f5f3ff", border: "#7c3aed", color: "#4c1d95", font: "800 12px 'JetBrains Mono', monospace", h: 20
    });
    drawLabelPill(ctx, cx - 46, barY + barH + 12, "−y Hall", {
      bg: "#f8fafc", border: "#334155", color: "#0f172a", font: "800 12px 'JetBrains Mono', monospace", h: 20
    });

    if (state.specimenPowerOn) {
      drawArrow(ctx, cx - 44 * iDir, barY - 24, cx + 44 * iDir, barY - 24, "#059669", 2.8);
      drawLabelPill(
        ctx,
        cx,
        158,
        iDir > 0 ? `Current I = +${state.currentMa.toFixed(2)} mA (+x)` : `Current I = −${state.currentMa.toFixed(2)} mA (−x)`,
        { bg: "#ecfdf5", border: "#059669", color: "#065f46", font: "800 13px 'JetBrains Mono', monospace", h: 22 }
      );
    } else {
      drawLabelPill(ctx, cx, 158, "Sample Current I = 0.00 mA (OFF)", {
        bg: "#f8fafc", border: "#94a3b8", color: "#475569", font: "700 13px 'JetBrains Mono', monospace", h: 22
      });
    }

    // 5. Charge Carriers, Surface Edge Polarization & E_H / F_B Vectors Inside Slab
    if (m) {
      const deflY = m.lorentzForceDirectionY;
      const topSign = m.accumulatedEdgeTopSign;
      const strength = m.hallVoltageMv !== 0 ? Math.min(1, Math.max(0.45, Math.abs(m.hallVoltageMv) / 15)) : 0;

      if (topSign !== 0) {
        const topSym = topSign > 0 ? "+" : "−";
        const botSym = topSign > 0 ? "−" : "+";
        const topCol = topSign > 0 ? "#b45309" : "#0369a1";
        const botCol = topSign > 0 ? "#0369a1" : "#b45309";
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.5 * strength;
        ctx.font = "800 15px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        for (let k = 0; k < 6; k++) {
          const ex = barX + 30 + (k * (barW - 60)) / 5;
          ctx.fillStyle = topCol;
          ctx.fillText(topSym, ex, barY + 15);
          ctx.fillStyle = botCol;
          ctx.fillText(botSym, ex, barY + barH - 5);
        }
        ctx.restore();
      }

      // Moving charge carriers kept in central span so E_H and F_B arrows remain 100% clear
      const driftPxPerFrame = m.driftDirectionX * Math.min(2.2, 0.55 + Math.sqrt(Math.max(0, state.currentMa)) * 0.2);
      const biasFrac = deflY * (bActive && state.specimenPowerOn ? 0.25 : 0);

      for (let idx = 0; idx < carriers.length; idx++) {
        const c = carriers[idx];
        const uWrapped = (((c.u + carrierPhase * driftPxPerFrame) % 1) + 1) % 1;
        const px = barX + 64 + uWrapped * (barW - 128);

        const targetScreenV = Math.max(0.24, Math.min(0.76, c.vBase - biasFrac));
        const py = barY + 18 + targetScreenV * (barH - 36);

        ctx.fillStyle = isN ? "#0284c7" : "#d97706";
        ctx.beginPath();
        ctx.arc(px, py, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 12px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(isN ? "−" : "+", px, py + 4);
      }

      if (topSign !== 0) {
        const ehDirScreen = topSign > 0 ? 1 : -1;
        drawArrow(ctx, barX + 18, cy - 16 * ehDirScreen, barX + 18, cy + 16 * ehDirScreen, "#dc2626", 2.6);
        drawLabelPill(ctx, barX + 42, cy, "E_H", {
          bg: "#ffffff", border: "#dc2626", color: "#991b1b", font: "800 12.5px 'JetBrains Mono', monospace", padX: 4, h: 20
        });

        const fbScreenDir = -deflY;
        drawArrow(ctx, barX + barW - 18, cy - 16 * fbScreenDir, barX + barW - 18, cy + 16 * fbScreenDir, "#6d28d9", 2.6);
        drawLabelPill(ctx, barX + barW - 42, cy, "F_B", {
          bg: "#ffffff", border: "#6d28d9", color: "#4c1d95", font: "800 12.5px 'JetBrains Mono', monospace", padX: 4, h: 20
        });
      }
    }

    // 6. REGION C: Organized Perimeter Cable Port Blocks & Clean Non-Crossing Leads
    const bStr = bActive ? `${bSign > 0 ? "+" : "-"}${state.magneticFieldT.toFixed(3)} T` : "0.000 T";
    const iStr = state.specimenPowerOn ? `${state.iPolarityForward ? "+" : "-"}${state.currentMa.toFixed(2)} mA` : "0.00 mA";
    const vhVal = m ? m.hallVoltageMv : 0;
    const useUv = Math.abs(vhVal) > 1e-6 && Math.abs(vhVal) < 0.1;
    const vhStr = useUv
      ? `${vhVal >= 0 ? "+" : ""}${(vhVal * 1000).toFixed(1)} µV`
      : `${vhVal >= 0 ? "+" : ""}${vhVal.toFixed(3)} mV`;

    drawWirePortBlock(ctx, {
      id: "port-coils",
      x: 14, y: 66, w: 150, h: 64,
      title: "COIL SUPPLY",
      reading: state.magnetPowerOn ? (bSign > 0 ? "+B (−z)" : "−B (+z)") : "OFF",
      unitOrSub: "Click to Flip Polarity",
      accent: "#d97706",
      postX: 164, postY: 98,
      onClick: () => { state.bPolarityNormal = !state.bPolarityNormal; renderAll(); }
    });
    drawInsulatedWire(ctx, [164, 98], [210, 98], [236, 85], [270, 85], "#d97706", 2.8);

    drawWirePortBlock(ctx, {
      id: "port-dc",
      x: 14, y: 192, w: 150, h: 64,
      title: "DC POWER SUPPLY",
      reading: iStr,
      unitOrSub: state.specimenPowerOn ? "To I+ End Contact" : "Output Disabled",
      accent: "#dc2626",
      postX: 164, postY: 224,
      onClick: () => { state.specimenPowerOn = !state.specimenPowerOn; renderAll(); }
    });
    drawInsulatedWire(ctx, [164, 224], [240, 224], [260, cy], [barX - 7, cy], "#ef4444", 3);

    drawWirePortBlock(ctx, {
      id: "port-gauss",
      x: 14, y: 318, w: 150, h: 64,
      title: "GAUSSMETER",
      reading: bStr,
      unitOrSub: "Air-Gap Hall Probe",
      accent: "#4f46e5",
      postX: 164, postY: 350,
      onClick: () => { state.magnetPowerOn = !state.magnetPowerOn; renderAll(); }
    });
    const wandTipX = barX - 18;
    const wandTipY = cy + 48;
    drawInsulatedWire(ctx, [164, 350], [216, 350], [236, wandTipY + 14], [wandTipX - 32, wandTipY + 10], "#4f46e5", 2.4);
    ctx.save();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(wandTipX - 32, wandTipY + 10);
    ctx.lineTo(wandTipX, wandTipY);
    ctx.stroke();
    ctx.fillStyle = "#4f46e5";
    ctx.beginPath();
    ctx.arc(wandTipX, wandTipY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawWirePortBlock(ctx, {
      x: 672, y: 66, w: 154, h: 64,
      title: "HALL VOLTMETER",
      reading: vhStr,
      unitOrSub: "+y HI / −y LO Probes",
      accent: "#7c3aed",
      postX: 672, postY: 98
    });
    // Route +y wire rightward cleanly above slab & clear of Current/REAR POLE
    drawInsulatedWire(ctx, [cx, barY - 7], [cx + 28, barY - 26], [642, 134], [672, 90], "#7c3aed", 2.8);
    // Route -y wire horizontally rightward first above Length L pill, then up right corridor
    drawInsulatedWire(ctx, [cx, barY + barH + 6], [cx + 120, barY + barH + 10], [646, 300], [672, 108], "#1e293b", 2.6);
    // Re-draw Length L pill cleanly on top layer so brass pedestal stem stays behind pill
    drawLabelPill(ctx, cx, barY + barH + 34, `Length L = ${state.lengthMm.toFixed(1)} mm`, {
      bg: "#ffffff", border: "#64748b", color: "#0f172a", font: "700 13px 'JetBrains Mono', monospace", h: 22
    });

    drawWirePortBlock(ctx, {
      x: 672, y: 192, w: 154, h: 64,
      title: "SERIES AMMETER",
      reading: iStr,
      unitOrSub: "From I− End Contact",
      accent: "#059669",
      postX: 672, postY: 224
    });
    drawInsulatedWire(ctx, [barX + barW + 7, cy], [612, cy], [626, 224], [672, 224], "#10b981", 3);

    // Compact Coordinate Axis & Carrier Color Key (Bottom Right Corner)
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(672, 304, 154, 134, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#312e81";
    ctx.font = "800 11.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("AXES & CARRIERS", 680, 323);

    ctx.fillStyle = "#0f172a";
    ctx.font = "600 12px 'JetBrains Mono', monospace";
    ctx.fillText("+x : Current (I)", 680, 344);
    ctx.fillText("+y : +V_H Probe", 680, 363);
    ctx.fillText("−z : +B Into Plane", 680, 382);

    ctx.fillStyle = "#0284c7";
    ctx.beginPath(); ctx.arc(686, 403, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "600 11.5px Inter, sans-serif";
    ctx.fillText("Electrons (−)", 698, 407);

    ctx.fillStyle = "#d97706";
    ctx.beginPath(); ctx.arc(686, 424, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.fillText("Holes (+)", 698, 428);
    ctx.restore();
  }

  // =========================================================
  // 2. THREE SCIENTIFICALLY VERIFIED GRAPHS
  // =========================================================
  function drawSignedLinearGraph(canvas, ctx, { xLabel, xMax, yMaxMv, pointsFn, activeX, activeYMv, xFormatter }) {
    if (!canvas || !ctx) return;
    prepareDpi(canvas, ctx, GRAPH_W, GRAPH_H);

    const w = GRAPH_W;
    const h = GRAPH_H;
    const padL = 66;
    const padR = 16;
    const padT = 22;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const zeroY = padT + plotH / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "#ede9fe";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      const x = padL + (plotW * i) / 5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }

    // Axes (Zero-centered horizontal axis to distinguish +VH and -VH)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.moveTo(padL, zeroY);
    ctx.lineTo(padL + plotW, zeroY);
    ctx.stroke();

    // Y labels
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`+${yMaxMv.toFixed(1)}`, padL - 7, padT + 6);
    ctx.fillText("0.0", padL - 7, zeroY + 4);
    ctx.fillText(`-${yMaxMv.toFixed(1)}`, padL - 7, padT + plotH + 4);

    // X labels
    ctx.textAlign = "center";
    for (let i = 0; i <= 5; i++) {
      const xv = (i / 5) * xMax;
      ctx.fillText(xFormatter(xv), padL + (plotW * i) / 5, padT + plotH + 17);
    }
    ctx.font = "700 12.5px Inter, sans-serif";
    ctx.fillText(xLabel, padL + plotW / 2, h - 6);

    if (!state.metrics) return;

    // Curve
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const xv = (i / steps) * xMax;
      const yv = pointsFn(xv);
      const px = padL + (xv / xMax) * plotW;
      const py = zeroY - (yv / yMaxMv) * (plotH / 2);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Active Point Marker
    const ax = padL + (Math.min(xMax, Math.max(0, activeX)) / xMax) * plotW;
    const ay = zeroY - (Math.max(-yMaxMv, Math.min(yMaxMv, activeYMv)) / yMaxMv) * (plotH / 2);
    ctx.fillStyle = activeYMv >= 0 ? "#d97706" : "#0284c7";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ax, ay, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function renderGraphs() {
    if (!state.metrics) return;
    const m = state.metrics;
    const effISign = state.specimenPowerOn ? (state.iPolarityForward ? 1 : -1) : 0;
    const effBSign = state.magnetPowerOn ? (state.bPolarityNormal ? 1 : -1) : 0;
    const iValA = effISign * (state.currentMa * 1e-3);
    const bValT = effBSign * state.magneticFieldT;

    // Graph 1: VH vs B (0 .. 1.0 T)
    const maxVH_B = Math.max(1, Math.abs(
      computeHallEffectMetrics({
        currentA: iValA || 0.01,
        magneticFieldT: effBSign * 1.0,
        thicknessM: m.thicknessM,
        widthM: m.widthM,
        lengthM: m.lengthM,
        carrierConcentrationM3: m.carrierConcentrationM3,
        carrierType: m.carrierType
      }).hallVoltageMv || 15
    ) * 1.1);

    drawSignedLinearGraph(graphBCanvas, graphBCtx, {
      xLabel: "Magnetic Flux Density |B| (T)",
      xMax: 1.0,
      yMaxMv: maxVH_B,
      activeX: state.magnetPowerOn ? state.magneticFieldT : 0,
      activeYMv: m.hallVoltageMv,
      xFormatter: (v) => v.toFixed(1),
      pointsFn: (bMag) => {
        if (!state.specimenPowerOn || bMag === 0) return 0;
        return computeHallEffectMetrics({
          currentA: iValA,
          magneticFieldT: effBSign * bMag,
          thicknessM: m.thicknessM,
          widthM: m.widthM,
          lengthM: m.lengthM,
          carrierConcentrationM3: m.carrierConcentrationM3,
          carrierType: m.carrierType
        }).hallVoltageMv;
      }
    });

    // Graph 2: VH vs I (0 .. 50 mA)
    const maxVH_I = Math.max(1, Math.abs(
      computeHallEffectMetrics({
        currentA: (effISign || 1) * 0.05,
        magneticFieldT: bValT,
        thicknessM: m.thicknessM,
        widthM: m.widthM,
        lengthM: m.lengthM,
        carrierConcentrationM3: m.carrierConcentrationM3,
        carrierType: m.carrierType
      }).hallVoltageMv || 15
    ) * 1.1);

    drawSignedLinearGraph(graphICanvas, graphICtx, {
      xLabel: "Sample Current |I| (mA)",
      xMax: 50,
      yMaxMv: maxVH_I,
      activeX: state.specimenPowerOn ? state.currentMa : 0,
      activeYMv: m.hallVoltageMv,
      xFormatter: (v) => v.toFixed(0),
      pointsFn: (iMa) => {
        if (!state.magnetPowerOn || iMa < 0.01) return 0;
        return computeHallEffectMetrics({
          currentA: (effISign || 1) * (iMa * 1e-3),
          magneticFieldT: bValT,
          thicknessM: m.thicknessM,
          widthM: m.widthM,
          lengthM: m.lengthM,
          carrierConcentrationM3: m.carrierConcentrationM3,
          carrierType: m.carrierType
        }).hallVoltageMv;
      }
    });

    // Graph 3: VH vs Inverse Carrier Concentration (1/n) scaled cleanly around active 1/n
    const invNActive = 1 / m.carrierConcentrationM3;
    const invNMax = Math.max(invNActive * 2, 2e-22);
    const maxVH_N = Math.max(1, Math.abs(
      computeHallEffectMetrics({
        currentA: iValA || 0.01,
        magneticFieldT: bValT,
        thicknessM: m.thicknessM,
        widthM: m.widthM,
        lengthM: m.lengthM,
        carrierConcentrationM3: 1 / invNMax,
        carrierType: m.carrierType
      }).hallVoltageMv || 15
    ) * 1.1);

    drawSignedLinearGraph(graphInvNCanvas, graphInvNCtx, {
      xLabel: "Inverse Density 1/n (×10⁻²² m³)",
      xMax: invNMax * 1e22,
      yMaxMv: maxVH_N,
      activeX: invNActive * 1e22,
      activeYMv: m.hallVoltageMv,
      xFormatter: (v) => v.toFixed(1),
      pointsFn: (scaledInvN) => {
        if (!state.specimenPowerOn || !state.magnetPowerOn || scaledInvN <= 0) return 0;
        const nVal = 1 / (scaledInvN * 1e-22);
        return computeHallEffectMetrics({
          currentA: iValA,
          magneticFieldT: bValT,
          thicknessM: m.thicknessM,
          widthM: m.widthM,
          lengthM: m.lengthM,
          carrierConcentrationM3: nVal,
          carrierType: m.carrierType
        }).hallVoltageMv;
      }
    });
  }

  // =========================================================
  // 3. DASHBOARD & MODE B SOLVER
  // =========================================================
  function formatSci(val, unit = "") {
    if (val === 0) return `0${unit ? " " + unit : ""}`;
    return `${val.toExponential(3)}${unit ? " " + unit : ""}`;
  }

  function updateDashboardUI() {
    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    const errEl = document.getElementById("hall-validation-error");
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

    // Header & status pills
    const stPill = document.getElementById("hall-status-pill");
    if (stPill) {
      stPill.textContent = state.animRunning ? "Animation: Running" : "Animation: Paused";
      stPill.className = `hall-pill ${state.animRunning ? "status-running" : "status-paused"}`;
    }
    const animBtn = document.getElementById("hall-btn-anim-toggle");
    if (animBtn) animBtn.textContent = state.animRunning ? "Pause Animation" : "Start Animation";
    setText("hall-supply-pill", `Current: ${state.specimenPowerOn ? "ON" : "OFF"} • B: ${state.magnetPowerOn ? "ON" : "OFF"}`);

    // Power & polarity buttons
    const magBtn = document.getElementById("hall-btn-power-magnet");
    if (magBtn) { magBtn.textContent = `Magnet: ${state.magnetPowerOn ? "ON" : "OFF"}`; magBtn.classList.toggle("active", state.magnetPowerOn); }
    const sampBtn = document.getElementById("hall-btn-power-sample");
    if (sampBtn) { sampBtn.textContent = `Current: ${state.specimenPowerOn ? "ON" : "OFF"}`; sampBtn.classList.toggle("active", state.specimenPowerOn); }
    const polIBtn = document.getElementById("hall-btn-pol-i");
    if (polIBtn) { polIBtn.textContent = state.iPolarityForward ? "Reverse Current (+I → right)" : "Reverse Current (-I ← left)"; }
    const polBBtn = document.getElementById("hall-btn-pol-b");
    if (polBBtn) { polBBtn.textContent = state.bPolarityNormal ? "Reverse B-Field (+B into plane)" : "Reverse B-Field (-B out of plane)"; }

    document.getElementById("hall-btn-type-n")?.classList.toggle("active", state.carrierType === "n-type");
    document.getElementById("hall-btn-type-p")?.classList.toggle("active", state.carrierType === "p-type");

    // Control badges
    const matLabel = MATERIAL_PRESETS[state.materialKey]?.shortName || (state.carrierType === "n-type" ? "Custom n-Type" : "Custom p-Type");
    setText("hall-specimen-hud-badge", `${matLabel} • t = ${state.thicknessMm.toFixed(2)} mm`);
    setText("hall-current-val", state.specimenPowerOn ? `${state.iPolarityForward ? "+" : "-"}${state.currentMa.toFixed(1)} mA` : "0.0 mA (OFF)");
    setText("hall-field-val", state.magnetPowerOn ? `${state.bPolarityNormal ? "+" : "-"}${state.magneticFieldT.toFixed(2)} T` : "0.00 T (OFF)");
    setText("hall-carrier-conc-display", `${state.carrierConcentrationM3.toExponential(2)} m⁻³`);

    // Region B: Dedicated 4-Instrument Console Readouts & Region D Summary Bar (DOM)
    const useUv = Math.abs(m.hallVoltageMv) > 1e-6 && Math.abs(m.hallVoltageMv) < 0.1;
    const dvmEl = document.getElementById("hall-dvm-readout");
    if (dvmEl) {
      const sign = m.hallVoltageMv > 0 ? "+" : "";
      dvmEl.textContent = useUv
        ? `${sign}${(m.hallVoltageMv * 1000).toFixed(1)} µV`
        : `${sign}${m.hallVoltageMv.toFixed(3)} mV`;
      dvmEl.className = `hall-dvm-screen ${m.hallVoltageMv > 1e-6 ? "pos" : m.hallVoltageMv < -1e-6 ? "neg" : "zero"}`;
    }
    setText(
      "hall-dvm-polarity",
      m.hallVoltageMv > 1e-6
        ? "Top (+y) Positive • Bottom (−y) Negative"
        : m.hallVoltageMv < -1e-6
        ? "Top (+y) Negative • Bottom (−y) Positive"
        : "Zero Transverse Potential (Equilibrium)"
    );
    setText("hall-console-vh-unit", useUv ? "RANGE: µV" : "RANGE: mV");

    const signedMaStr = state.specimenPowerOn ? `${state.iPolarityForward ? "+" : "-"}${state.currentMa.toFixed(2)} mA` : "0.00 mA";
    setText("hall-console-ammeter", signedMaStr);
    setText("hall-console-ammeter-sub", state.specimenPowerOn ? `Current Density J = ${formatSci(m.currentDensityAm2, "A/m²")}` : "Loop Open (Zero Drift Current)");

    const bActiveNow = state.magnetPowerOn && state.magneticFieldT > 0;
    const bSignNow = state.bPolarityNormal ? 1 : -1;
    const bStrFull = bActiveNow ? `${bSignNow > 0 ? "+" : "-"}${state.magneticFieldT.toFixed(3)} T` : "0.000 T";
    setText("hall-console-gauss", bStrFull);
    setText("hall-console-gauss-sub", bActiveNow ? `${(bSignNow * state.magneticFieldT * 1000).toFixed(1)} mT • ${bSignNow > 0 ? "N-Front → S-Rear" : "S-Front ← N-Rear"}` : "Electromagnet De-energized (OFF)");
    const gaussLed = document.getElementById("hall-console-gauss-led");
    if (gaussLed) {
      gaussLed.textContent = state.magnetPowerOn ? "PROBE ACTIVE" : "MAGNET OFF";
      gaussLed.className = `hall-meter-badge ${state.magnetPowerOn ? "is-on" : "is-off"}`;
    }

    setText("hall-console-supply", state.specimenPowerOn ? `${state.iPolarityForward ? "+" : "-"}${state.currentMa.toFixed(2)} mA` : "OFF (0.00 mA)");
    setText("hall-console-supply-sub", state.specimenPowerOn ? `Constant Current • Pol: ${state.iPolarityForward ? "+I (+x right)" : "−I (−x left)"}` : "Current Output Disabled");
    const supLed = document.getElementById("hall-console-supply-led");
    if (supLed) {
      supLed.textContent = state.specimenPowerOn ? "OUTPUT ON" : "OUTPUT OFF";
      supLed.className = `hall-meter-badge ${state.specimenPowerOn ? "is-on" : "is-off"}`;
    }

    // Sync Region B Instrument Faceplate Buttons
    document.getElementById("hall-inst-i-pwr")?.classList.toggle("active", state.specimenPowerOn);
    document.getElementById("hall-inst-i-pol")?.classList.toggle("active", !state.iPolarityForward);
    document.getElementById("hall-inst-b-pwr")?.classList.toggle("active", state.magnetPowerOn);
    document.getElementById("hall-inst-b-pol")?.classList.toggle("active", !state.bPolarityNormal);

    // Region D Top Summary Bar
    setText("hall-sum-i", signedMaStr);
    setText("hall-sum-b", bStrFull);
    setText("hall-sum-dims", `Sample: ${m.carrierType === "n-type" ? "N-Type" : "P-Type"} • ${state.lengthMm.toFixed(1)} × ${state.widthMm.toFixed(1)} × ${state.thicknessMm.toFixed(2)} mm`);

    // 10-Card Dashboard
    setText("hall-res-vh", `${m.hallVoltageMv >= 0 ? "+" : ""}${m.hallVoltageMv.toFixed(3)} mV`);
    setText("hall-res-rh", formatSci(m.hallCoeffM3C, "m³/C"));
    setText("hall-res-n", formatSci(m.carrierConcentrationM3, "m⁻³"));
    setText("hall-res-eh", `${m.hallElectricFieldVm >= 0 ? "+" : ""}${m.hallElectricFieldVm.toFixed(3)} V/m`);
    setText("hall-res-j", formatSci(m.currentDensityAm2, "A/m²"));
    setText("hall-res-vd", `${m.driftSpeedMs.toFixed(3)} m/s`);
    setText("hall-res-vd-dir", m.driftDirectionX === 0 ? "Zero drift" : `Along ${m.driftDirectionX > 0 ? "+x" : "−x"} (${m.carrierType === "n-type" ? "Electrons" : "Holes"})`);

    if (m.mobilityM2Vs !== null) {
      setText("hall-res-mu", `${m.mobilityM2Vs.toFixed(4)} m²/(V·s)`);
      setText("hall-res-mu-note", `Derived from |RH| / ρ (ρ=${state.resistivityOhmM} Ω·m)`);
    } else {
      setText("hall-res-mu", "Unavailable");
      setText("hall-res-mu-note", "Provide resistivity ρ or σ to determine μ");
    }

    setText("hall-res-fb", formatSci(m.magneticForceN, "N"));
    setText("hall-res-type", m.carrierType === "n-type" ? "N-type (Electrons)" : "P-type (Holes)");
    setText("hall-res-temp", `Ambient T = ${state.temperatureK} K`);
    setText("hall-res-pol", m.hallVoltageV > 0 ? "Positive (+y > −y)" : m.hallVoltageV < 0 ? "Negative (+y < −y)" : "Zero (No Field/I)");

    // Mode A live box
    const modeABox = document.getElementById("hall-mode-a-summary");
    if (modeABox) {
      modeABox.innerHTML = `<strong>Live Forward State:</strong> R<sub>H</sub> = ${m.hallCoeffM3C.toExponential(3)} m³/C, V<sub>H</sub> = ${m.hallVoltageMv >= 0 ? "+" : ""}${m.hallVoltageMv.toFixed(3)} mV, |v<sub>d</sub>| = ${m.driftSpeedMs.toFixed(3)} m/s.`;
    }
  }

  function runModeBSolver() {
    const out = document.getElementById("hall-modeb-output");
    if (!out) return;

    const vhMv = parseFloat(document.getElementById("hall-b-vh")?.value);
    const iMa = parseFloat(document.getElementById("hall-b-i")?.value);
    const bT = parseFloat(document.getElementById("hall-b-b")?.value);
    const tMm = parseFloat(document.getElementById("hall-b-t")?.value);
    const rho = state.omitResistivity ? null : state.resistivityOhmM;

    const res = calculateCarrierFromHallMeasurement({
      hallVoltageV: vhMv * 1e-3,
      currentA: iMa * 1e-3,
      magneticFieldT: bT,
      thicknessM: tMm * 1e-3,
      resistivityOhmM: rho
    });

    if (!res.valid) {
      out.innerHTML = `<span style="color:#b91c1c; font-weight:700;">Cannot Solve:</span> ${res.error}`;
      return;
    }

    const typeLabel = res.carrierType === "n-type" ? "N-type (Electrons, R_H < 0)" : "P-type (Holes, R_H > 0)";
    const muLine = res.mobilityM2Vs !== null
      ? ` &bull; Hall Mobility μ = <strong>${res.mobilityM2Vs.toFixed(4)} m²/(V·s)</strong>`
      : " &bull; Mobility μ: Unavailable (omit ρ)";
    out.innerHTML = `
      <div><strong>Solved Hall Coefficient:</strong> R<sub>H</sub> = V<sub>H</sub>·t / (I·B) = <strong>${res.hallCoeffM3C.toExponential(4)} m³/C</strong></div>
      <div><strong>Carrier Concentration:</strong> n = 1 / (e·|R<sub>H</sub>|) = <strong>${res.carrierConcentrationM3.toExponential(4)} m⁻³</strong></div>
      <div style="margin-top:4px; color:#5b21b6;"><strong>Inferred Type:</strong> ${typeLabel}${muLine}</div>
      <div style="font-size:11.5px; color:#475569; margin-top:4px;">Note: Single-carrier formula assumes one dominant carrier (n ≫ p or p ≫ n) and Hall factor r<sub>H</sub> = 1.</div>
    `;

    // Challenge 3 check
    if (!state.challenges.carrierDensity.completed) {
      state.challenges.carrierDensity.solved = true;
      evaluateChallenges();
    }
  }

  // =========================================================
  // 4. OBSERVATION LOGBOOK & CSV / PDF EXPORTS
  // =========================================================
  function renderObservationsTable() {
    const tbody = document.getElementById("hall-obs-tbody");
    const table = document.getElementById("hall-obs-table");
    const empty = document.getElementById("hall-obs-empty");
    const badge = document.getElementById("hall-obs-count-badge");

    if (badge) badge.textContent = `${state.observations.length} Reading${state.observations.length === 1 ? "" : "s"}`;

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
              <td>${o.currentA.toFixed(4)}</td>
              <td>${o.fieldT.toFixed(3)}</td>
              <td>${o.thicknessM.toExponential(3)}</td>
              <td>${o.hallVoltageV.toExponential(4)}</td>
              <td>${o.hallCoeffM3C !== null ? o.hallCoeffM3C.toExponential(4) : "— (B=0)"}</td>
              <td>${o.carrierDensityM3 !== null ? o.carrierDensityM3.toExponential(3) : "—"}</td>
              <td>${o.carrierType === "n-type" ? "N-type" : "P-type"}</td>
              <td>${o.timestampLabel}</td>
              <td><button type="button" class="hall-control-btn" data-del-hall-obs="${idx}">Delete</button></td>
            </tr>
          `)
          .join("");
      }
    }
  }

  function recordCurrentObservation() {
    if (state.validationError || !state.metrics || !state.specimenPowerOn) {
      showToast?.("Cannot record invalid or zero-current state. Ensure current ON and valid inputs.");
      return;
    }

    const m = state.metrics;
    // Full precision SI storage matching physics engine
    const canInvertModeB = m.magneticFieldT !== 0 && m.currentA !== 0 && m.hallVoltageV !== 0;
    const rhMeasured = canInvertModeB ? (m.hallVoltageV * m.thicknessM) / (m.currentA * m.magneticFieldT) : m.hallCoeffM3C;
    const nMeasured = canInvertModeB ? 1 / (1.602176634e-19 * Math.abs(rhMeasured)) : m.carrierConcentrationM3;

    const now = new Date();
    state.observations.push({
      currentA: m.currentA,
      fieldT: m.magneticFieldT,
      thicknessM: m.thicknessM,
      hallVoltageV: m.hallVoltageV,
      hallCoeffM3C: rhMeasured,
      carrierDensityM3: nMeasured,
      carrierType: m.carrierType,
      timestampIso: now.toISOString(),
      timestampLabel: now.toLocaleTimeString()
    });

    renderObservationsTable();
    evaluateChallenges(m);

    if (typeof onExperimentRecorded === "function") {
      onExperimentRecorded("hall-effect", {
        currentA: m.currentA,
        magneticFieldT: m.magneticFieldT,
        hallVoltageV: m.hallVoltageV,
        hallCoeffM3C: rhMeasured,
        carrierConcentrationM3: nMeasured,
        observationsCount: state.observations.length
      });
    }
    showToast?.(`Recorded Hall trial: I=${(m.currentA * 1e3).toFixed(1)} mA, B=${m.magneticFieldT.toFixed(2)} T, VH=${m.hallVoltageMv.toFixed(3)} mV.`);
  }

  function exportCsv() {
    if (state.observations.length === 0) {
      showToast?.("No observations recorded to export.");
      return;
    }
    let csv = "Trial,Current (A),Magnetic Field (T),Thickness (m),Hall Voltage (V),Hall Coefficient (m^3/C),Carrier Concentration (m^-3),Carrier Type,Timestamp\n";
    state.observations.forEach((o, idx) => {
      csv += `${idx + 1},${o.currentA},${o.fieldT},${o.thicknessM},${o.hallVoltageV},${o.hallCoeffM3C},${o.carrierDensityM3},${o.carrierType},${o.timestampIso}\n`;
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Hall_Effect_Observations_${state.carrierType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast?.("Exported Hall Effect CSV.");
  }

  function exportPdf() {
    if (state.observations.length === 0) {
      showToast?.("Record at least one observation before exporting PDF.");
      return;
    }
    const rows = state.observations.map((o, idx) => [
      `#${idx + 1}`,
      `${o.currentA.toFixed(4)} A`,
      `${o.fieldT.toFixed(3)} T`,
      `${o.thicknessM.toExponential(3)} m`,
      `${o.hallVoltageV.toExponential(4)} V`,
      `${o.hallCoeffM3C.toExponential(4)}`,
      `${o.carrierDensityM3.toExponential(3)}`
    ]);

    const last = state.observations[state.observations.length - 1];
    generateLabReportPdf({
      labTitle: "Hall Effect Semiconductor Laboratory",
      labSubtitle: "Lorentz Carrier Deflection, Hall Coefficient & Carrier Concentration Analysis",
      experimentCode: "PHYS-HALL",
      summaryCards: [
        { label: "Latest Current I", value: `${last.currentA.toFixed(4)} A` },
        { label: "Latest Field B", value: `${last.fieldT.toFixed(3)} T` },
        { label: "Hall Coeff R_H", value: `${last.hallCoeffM3C.toExponential(3)} m³/C` },
        { label: "Carrier Density n", value: `${last.carrierDensityM3.toExponential(3)} m⁻³` }
      ],
      columns: ["Trial", "Current (A)", "Field (T)", "Thickness (m)", "V_H (V)", "R_H (m³/C)", "n (m⁻³)"],
      rows,
      conclusions: [
        `Equations: R_H = +/-1/(ne), V_H = R_H·I·B/t, E_H = V_H/w, n = 1/(e|R_H|).`,
        `Recorded date: ${new Date().toLocaleDateString()} | Carrier Type: ${last.carrierType}.`,
        `Latest determination yields R_H = ${last.hallCoeffM3C.toExponential(4)} m³/C and n = ${last.carrierDensityM3.toExponential(3)} m⁻³.`
      ]
    });
  }

  // =========================================================
  // 5. CHALLENGES & RESET
  // =========================================================
  function evaluateChallenges(latestMetric = null) {
    if (latestMetric) {
      if (latestMetric.carrierType === "n-type") state.challenges.carrierType.testedN = true;
      if (latestMetric.carrierType === "p-type") state.challenges.carrierType.testedP = true;
      if (latestMetric.magneticFieldT < 0 || latestMetric.currentA < 0) state.challenges.carrierType.reversedPol = true;
      const bAbs = Math.abs(latestMetric.magneticFieldT);
      if (bAbs > 0 && !state.challenges.linearSweep.fields.some((f) => Math.abs(f - bAbs) < 0.04)) {
        state.challenges.linearSweep.fields.push(bAbs);
      }
    }

    const ch1Done = state.challenges.carrierType.completed || (state.challenges.carrierType.testedN && state.challenges.carrierType.testedP && state.challenges.carrierType.reversedPol);
    const ch2Done = state.challenges.linearSweep.completed || state.challenges.linearSweep.fields.length >= 4;
    const ch3Done = state.challenges.carrierDensity.completed || (state.challenges.carrierDensity.solved && state.observations.length >= 1);

    const syncCh = (key, cardId, tagId, chId, xp, name, done, progText) => {
      const card = document.getElementById(cardId);
      const tag = document.getElementById(tagId);
      if (tag) tag.textContent = done ? "Completed ✓" : progText;
      if (done) {
        if (!state.challenges[key].completed) {
          state.challenges[key].completed = true;
          if (typeof onChallengeCompleted === "function") {
            onChallengeCompleted({ challengeId: chId, xp, name });
          } else {
            onXpAwarded?.(xp, name);
            unlockBadge?.(chId, name);
          }
        }
        card?.classList.add("completed");
        if (tag) tag.className = "challenge-status-tag completed";
      } else {
        card?.classList.remove("completed");
        if (tag) tag.className = "challenge-status-tag pending";
      }
    };

    const c1Count = (state.challenges.carrierType.testedN ? 1 : 0) + (state.challenges.carrierType.testedP ? 1 : 0) + (state.challenges.carrierType.reversedPol ? 1 : 0);
    syncCh("carrierType", "hall-ch-card-1", "hall-ch-tag-1", "hall-effect.carrierType", 100, "Carrier Type & Polarity Law", ch1Done, `${c1Count} / 3 Verified`);
    syncCh("linearSweep", "hall-ch-card-2", "hall-ch-tag-2", "hall-effect.linearSweep", 125, "Magnetic Linearity Sweep", ch2Done, `${Math.min(4, state.challenges.linearSweep.fields.length)} / 4 Field Points Logged`);
    syncCh("carrierDensity", "hall-ch-card-3", "hall-ch-tag-3", "hall-effect.carrierDensity", 150, "Carrier Density Extraction", ch3Done, "Pending Analysis");

    updateChallengeCounters();
  }

  function updateChallengeCounters() {
    let count = 0;
    let xp = 0;
    for (const c of Object.values(state.challenges)) {
      if (c.completed) { count += 1; xp += c.xp; }
    }
    const cEl = document.getElementById("hall-challenges-completed-count");
    if (cEl) cEl.textContent = `${count} / 3 Complete`;
    const xEl = document.getElementById("hall-user-total-challenge-xp");
    if (xEl) xEl.textContent = `+${xp} XP`;
  }

  function hydrateChallenges(candidateList = []) {
    const ids = new Set(candidateList.map((c) => (typeof c === "string" ? c : c?.challengeId)).filter(Boolean));
    if (ids.has("hall-effect.carrierType")) state.challenges.carrierType.completed = true;
    if (ids.has("hall-effect.linearSweep")) state.challenges.linearSweep.completed = true;
    if (ids.has("hall-effect.carrierDensity")) state.challenges.carrierDensity.completed = true;
    evaluateChallenges();
  }

  function resetExperiment() {
    state.animRunning = true;
    state.magnetPowerOn = true;
    state.specimenPowerOn = true;
    state.iPolarityForward = true;
    state.bPolarityNormal = true;
    state.currentMa = 10.0;
    state.magneticFieldT = 0.5;
    state.thicknessMm = 0.5;
    state.widthMm = 5.0;
    state.lengthMm = 20.0;
    state.carrierConcentrationM3 = 1e22;
    state.carrierType = "n-type";
    state.materialKey = "custom-n";
    state.temperatureK = 300;
    state.resistivityOhmM = 0.015;
    state.omitResistivity = false;

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("hall-slider-current", "10");
    setVal("hall-input-current", "10");
    setVal("hall-slider-field", "0.50");
    setVal("hall-input-field", "0.50");
    setVal("hall-material-select", "custom-n");
    setVal("hall-slider-conc-exp", "22");
    setVal("hall-input-conc", "1e22");
    setVal("hall-slider-temp", "300");
    setVal("hall-input-temp", "300");
    setVal("hall-input-t", "0.50");
    setVal("hall-input-w", "5.0");
    setVal("hall-input-l", "20.0");
    setVal("hall-slider-rho", "0.015");
    setVal("hall-input-rho", "0.015");
    const chk = document.getElementById("hall-chk-rho-na");
    if (chk) chk.checked = false;

    renderAll();
    showToast?.("Reset Hall Effect experiment to baseline (10 mA, 0.5 T, t=0.5 mm, n=10²² m⁻³, N-type).");
  }

  // =========================================================
  // 6. EVENT BINDINGS & ANIMATION LOOP
  // =========================================================
  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("hall-btn-anim-toggle")?.addEventListener("click", () => {
      state.animRunning = !state.animRunning;
      updateDashboardUI();
    });
    document.getElementById("hall-btn-reset")?.addEventListener("click", resetExperiment);
    document.getElementById("hall-btn-help")?.addEventListener("click", () => {
      document.getElementById("btn-open-help")?.click();
    });

    document.getElementById("hall-btn-power-magnet")?.addEventListener("click", () => { state.magnetPowerOn = !state.magnetPowerOn; renderAll(); });
    document.getElementById("hall-btn-power-sample")?.addEventListener("click", () => { state.specimenPowerOn = !state.specimenPowerOn; renderAll(); });
    document.getElementById("hall-btn-pol-i")?.addEventListener("click", () => { state.iPolarityForward = !state.iPolarityForward; renderAll(); });
    document.getElementById("hall-btn-pol-b")?.addEventListener("click", () => { state.bPolarityNormal = !state.bPolarityNormal; renderAll(); });

    // Current controls
    const curSlider = document.getElementById("hall-slider-current");
    const curInput = document.getElementById("hall-input-current");
    const setCurrent = (val, src = null) => {
      state.currentMa = val;
      if (curSlider && src !== curSlider && val >= 1 && val <= 50) curSlider.value = String(val);
      if (curInput && src !== curInput) curInput.value = String(val);
      renderAll();
    };
    curSlider?.addEventListener("input", (e) => setCurrent(parseFloat(e.target.value), curSlider));
    curInput?.addEventListener("input", (e) => setCurrent(parseFloat(e.target.value), curInput));
    document.getElementById("hall-btn-inc-current")?.addEventListener("click", () => setCurrent(Math.min(50, Number((state.currentMa + 1).toFixed(1)))));
    document.getElementById("hall-btn-dec-current")?.addEventListener("click", () => setCurrent(Math.max(1, Number((state.currentMa - 1).toFixed(1)))));

    // Magnetic field controls
    const bSlider = document.getElementById("hall-slider-field");
    const bInput = document.getElementById("hall-input-field");
    const setField = (val, src = null) => {
      state.magneticFieldT = val;
      if (bSlider && src !== bSlider && val >= 0 && val <= 1) bSlider.value = String(val);
      if (bInput && src !== bInput) bInput.value = String(val);
      renderAll();
    };
    bSlider?.addEventListener("input", (e) => setField(parseFloat(e.target.value), bSlider));
    bInput?.addEventListener("input", (e) => setField(parseFloat(e.target.value), bInput));
    document.getElementById("hall-btn-inc-field")?.addEventListener("click", () => setField(Math.min(1.0, Number((state.magneticFieldT + 0.05).toFixed(2)))));
    document.getElementById("hall-btn-dec-field")?.addEventListener("click", () => setField(Math.max(0.0, Number((state.magneticFieldT - 0.05).toFixed(2)))));

    // Region B Instrument Faceplate Switches (placed after setCurrent & setField declarations)
    document.getElementById("hall-inst-i-pwr")?.addEventListener("click", () => { state.specimenPowerOn = !state.specimenPowerOn; renderAll(); });
    document.getElementById("hall-inst-i-pol")?.addEventListener("click", () => { state.iPolarityForward = !state.iPolarityForward; renderAll(); });
    document.getElementById("hall-inst-i-dec")?.addEventListener("click", () => setCurrent(Math.max(1, Number((state.currentMa - 2).toFixed(1)))));
    document.getElementById("hall-inst-i-inc")?.addEventListener("click", () => setCurrent(Math.min(50, Number((state.currentMa + 2).toFixed(1)))));
    document.getElementById("hall-inst-b-pwr")?.addEventListener("click", () => { state.magnetPowerOn = !state.magnetPowerOn; renderAll(); });
    document.getElementById("hall-inst-b-pol")?.addEventListener("click", () => { state.bPolarityNormal = !state.bPolarityNormal; renderAll(); });
    document.getElementById("hall-inst-b-dec")?.addEventListener("click", () => setField(Math.max(0, Number((state.magneticFieldT - 0.05).toFixed(2)))));
    document.getElementById("hall-inst-b-inc")?.addEventListener("click", () => setField(Math.min(1.0, Number((state.magneticFieldT + 0.05).toFixed(2)))));

    // Resistivity controls (for mobility)
    const rhoSlider = document.getElementById("hall-slider-rho");
    const rhoInput = document.getElementById("hall-input-rho");
    const setRho = (val, src = null) => {
      state.resistivityOhmM = val;
      if (rhoSlider && src !== rhoSlider && val >= 0.001 && val <= 1) rhoSlider.value = String(val);
      if (rhoInput && src !== rhoInput) rhoInput.value = String(val);
      renderAll();
    };
    rhoSlider?.addEventListener("input", (e) => setRho(parseFloat(e.target.value), rhoSlider));
    rhoInput?.addEventListener("input", (e) => setRho(parseFloat(e.target.value), rhoInput));
    document.getElementById("hall-chk-rho-na")?.addEventListener("change", (e) => {
      state.omitResistivity = !!e.target.checked;
      renderAll();
    });

    // Material preset, Carrier Type & Concentration
    const matSel = document.getElementById("hall-material-select");
    const expSlider = document.getElementById("hall-slider-conc-exp");
    const concInput = document.getElementById("hall-input-conc");
    matSel?.addEventListener("change", (e) => {
      const k = e.target.value;
      state.materialKey = k;
      const preset = MATERIAL_PRESETS[k];
      if (preset) {
        state.carrierType = preset.carrierType;
        state.carrierConcentrationM3 = preset.carrierConcentrationM3;
        state.resistivityOhmM = preset.resistivityOhmM;
        state.thicknessMm = preset.thicknessMm;
        state.widthMm = preset.widthMm;
        state.lengthMm = preset.lengthMm;
        if (expSlider) expSlider.value = String(Math.log10(preset.carrierConcentrationM3));
        if (concInput) concInput.value = preset.carrierConcentrationM3.toExponential(2);
        if (rhoInput) rhoInput.value = String(preset.resistivityOhmM);
        document.getElementById("hall-input-t").value = String(preset.thicknessMm);
        document.getElementById("hall-input-w").value = String(preset.widthMm);
        document.getElementById("hall-input-l").value = String(preset.lengthMm);
      }
      renderAll();
    });

    document.getElementById("hall-btn-type-n")?.addEventListener("click", () => {
      state.carrierType = "n-type";
      state.materialKey = "custom";
      if (matSel) matSel.value = "custom";
      renderAll();
    });
    document.getElementById("hall-btn-type-p")?.addEventListener("click", () => {
      state.carrierType = "p-type";
      state.materialKey = "custom";
      if (matSel) matSel.value = "custom";
      renderAll();
    });

    expSlider?.addEventListener("input", (e) => {
      const exp = parseFloat(e.target.value);
      state.carrierConcentrationM3 = Math.pow(10, exp);
      state.materialKey = "custom";
      if (matSel) matSel.value = "custom";
      if (concInput) concInput.value = state.carrierConcentrationM3.toExponential(2);
      renderAll();
    });
    concInput?.addEventListener("input", (e) => {
      const n = parseFloat(e.target.value);
      state.carrierConcentrationM3 = n;
      state.materialKey = "custom";
      if (matSel) matSel.value = "custom";
      if (expSlider && Number.isFinite(n) && n > 0) expSlider.value = String(Math.min(25, Math.max(20, Math.log10(n))));
      renderAll();
    });

    // Temperature
    const tSlider = document.getElementById("hall-slider-temp");
    const tInput = document.getElementById("hall-input-temp");
    tSlider?.addEventListener("input", (e) => {
      state.temperatureK = parseFloat(e.target.value);
      if (tInput) tInput.value = String(state.temperatureK);
      renderAll();
    });
    tInput?.addEventListener("input", (e) => {
      state.temperatureK = parseFloat(e.target.value);
      if (tSlider && state.temperatureK >= 200 && state.temperatureK <= 400) tSlider.value = String(state.temperatureK);
      renderAll();
    });

    // Geometry
    document.getElementById("hall-input-t")?.addEventListener("input", (e) => { state.thicknessMm = parseFloat(e.target.value); renderAll(); });
    document.getElementById("hall-input-w")?.addEventListener("input", (e) => { state.widthMm = parseFloat(e.target.value); renderAll(); });
    document.getElementById("hall-input-l")?.addEventListener("input", (e) => { state.lengthMm = parseFloat(e.target.value); renderAll(); });

    // Mode B Unknown Carrier Solver
    document.getElementById("hall-btn-fill-modeb")?.addEventListener("click", () => {
      if (!state.metrics) return;
      const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setV("hall-b-vh", state.metrics.hallVoltageMv.toFixed(4));
      setV("hall-b-i", ((state.metrics.currentA) * 1e3).toFixed(2));
      setV("hall-b-b", state.metrics.magneticFieldT.toFixed(3));
      setV("hall-b-t", state.thicknessMm.toFixed(3));
      runModeBSolver();
    });
    document.getElementById("hall-btn-solve-modeb")?.addEventListener("click", runModeBSolver);

    // Observations & Exports
    document.getElementById("hall-btn-record")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("hall-btn-record-table")?.addEventListener("click", recordCurrentObservation);
    document.getElementById("hall-btn-export-csv")?.addEventListener("click", exportCsv);
    document.getElementById("hall-btn-export-pdf")?.addEventListener("click", exportPdf);
    document.getElementById("hall-btn-clear-obs")?.addEventListener("click", () => {
      if (state.observations.length === 0) {
        showToast?.("No observations to clear.");
        return;
      }
      if (window.confirm("Clear all recorded Hall Effect observations?")) {
        state.observations = [];
        renderObservationsTable();
        showToast?.("Cleared Hall Effect observation logbook.");
      }
    });
    // Fit-to-View vs Scroll-Pan Toggle on narrow viewports & live HiDPI resize recalculation
    const fitBtn = document.getElementById("hall-btn-fit-view");
    const scrollBox = document.getElementById("hall-canvas-scroll-box");
    fitBtn?.addEventListener("click", () => {
      const fitted = scrollBox?.classList.toggle("is-fit-view");
      fitBtn.textContent = fitted ? "Zoom / Pan View" : "Fit Apparatus";
    });
    window?.addEventListener?.("resize", () => {
      if (isInitialized) renderAll();
    });

    // Interactive Apparatus Canvas Instrument Hotspots
    const toLogicalPt = (e) => {
      if (!benchCanvas || typeof benchCanvas.getBoundingClientRect !== "function") {
        return { x: e.offsetX ?? 0, y: e.offsetY ?? 0 };
      }
      const rect = benchCanvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        return { x: e.offsetX ?? 0, y: e.offsetY ?? 0 };
      }
      return {
        x: ((e.clientX - rect.left) / rect.width) * BENCH_W,
        y: ((e.clientY - rect.top) / rect.height) * BENCH_H
      };
    };

    benchCanvas?.addEventListener("mousemove", (e) => {
      const pt = toLogicalPt(e);
      const hit = benchHotspots.find((h) => pt.x >= h.x && pt.x <= h.x + h.w && pt.y >= h.y && pt.y <= h.y + h.h);
      const nextId = hit ? hit.id : null;
      if (nextId !== hoverHotspotId) {
        hoverHotspotId = nextId;
        benchCanvas.classList?.toggle("is-interactive", !!hit);
        renderBenchCanvas();
      }
    });

    benchCanvas?.addEventListener("mouseleave", () => {
      if (hoverHotspotId !== null) {
        hoverHotspotId = null;
        benchCanvas?.classList?.remove("is-interactive");
        renderBenchCanvas();
      }
    });

    benchCanvas?.addEventListener("click", (e) => {
      const pt = toLogicalPt(e);
      const hit = benchHotspots.find((h) => pt.x >= h.x && pt.x <= h.x + h.w && pt.y >= h.y && pt.y <= h.y + h.h);
      if (hit && typeof hit.onClick === "function") {
        hit.onClick();
      }
    });

    document.getElementById("hall-obs-tbody")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del-hall-obs]");
      if (!btn) return;
      const idx = parseInt(btn.getAttribute("data-del-hall-obs"), 10);
      if (!isNaN(idx) && idx >= 0 && idx < state.observations.length) {
        state.observations.splice(idx, 1);
        renderObservationsTable();
      }
    });
  }

  function renderAll() {
    recomputePhysics();
    updateDashboardUI();
    renderBenchCanvas();
    renderGraphs();
  }

  let lastHallTs = 0;
  function animationLoop(ts = 0) {
    const sec = document.getElementById("exp-hall-effect-section");
    const visible = !document.hidden && sec && !sec.classList.contains("hidden");
    const dt = lastHallTs ? Math.min(0.08, Math.max(0.001, (ts - lastHallTs) / 1000)) : 0.016;
    lastHallTs = ts;
    if (visible && state.animRunning) {
      carrierPhase += dt * 0.48;
      renderBenchCanvas();
    }
    animationFrameId = requestAnimationFrame(animationLoop);
  }

  function init() {
    if (isInitialized) {
      renderAll();
      return;
    }
    isInitialized = true;

    benchCanvas = document.getElementById("hall-bench-canvas");
    if (benchCanvas) benchCtx = benchCanvas.getContext("2d");
    graphBCanvas = document.getElementById("hall-graph-b-canvas");
    if (graphBCanvas) graphBCtx = graphBCanvas.getContext("2d");
    graphICanvas = document.getElementById("hall-graph-canvas");
    if (graphICanvas) graphICtx = graphICanvas.getContext("2d");
    graphInvNCanvas = document.getElementById("hall-graph-invn-canvas");
    if (graphInvNCanvas) graphInvNCtx = graphInvNCanvas.getContext("2d");

    bindEvents();
    renderObservationsTable();
    updateChallengeCounters();
    renderAll();

    if (typeof requestAnimationFrame === "function") {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      animationFrameId = requestAnimationFrame(animationLoop);
    }
  }

  return {
    init,
    renderAll,
    updateChallengeCounters,
    hydrateChallenges,
    getState: () => ({ ...state }),
    destroy() {
      isInitialized = false;
      if (animationFrameId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(animationFrameId);
      }
      animationFrameId = null;
    }
  };
}
