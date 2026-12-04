/**
 * PhysiX — Experiment 14: Determination of Planck's Constant using LEDs
 * Controller wiring pure SI circuit & quantum physics (plancks-constant-physics.js),
 * realistic laboratory DC supply / series ammeter / resistor / LED socket / parallel voltmeter,
 * manual & automated sweep modes, threshold extraction, 3 graphs, observation logbook, CSV/PDF exports.
 * 100% Zero Emojis compliant.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import { renderMathInDOM } from "./math-renderer.js";
import {
  CONSTANTS,
  LIMITS,
  LED_PRESETS,
  RESISTOR_PRESETS_OHM,
  wavelengthNmToColor,
  computePhotonProperties,
  getLedModelParameters,
  evaluateShockleyCurrentA,
  solveLedSeriesCircuit,
  computeModelThresholdVoltage,
  extractThresholdFromSweep,
  runVoltageSweep,
  computePlanckRegression
} from "./plancks-constant-physics.js";

const EIA_COLOR_HEX = [
  "#111827", // 0 Black
  "#78350f", // 1 Brown
  "#dc2626", // 2 Red
  "#f97316", // 3 Orange
  "#eab308", // 4 Yellow
  "#16a34a", // 5 Green
  "#2563eb", // 6 Blue
  "#9333ea", // 7 Violet
  "#64748b", // 8 Grey
  "#f8fafc"  // 9 White
];

function getResistorColorBands(resistanceOhm) {
  const r = Math.max(10, Math.round(resistanceOhm));
  const digits = String(r);
  const d1 = Number(digits[0]) || 1;
  const d2 = Number(digits[1]) || 0;
  const mult = Math.max(0, Math.min(7, digits.length - 2));
  return [
    EIA_COLOR_HEX[d1] || "#78350f",
    EIA_COLOR_HEX[d2] || "#111827",
    EIA_COLOR_HEX[mult] || "#111827",
    "#d4af37" // Gold +/- 5%
  ];
}

export function createPlancksConstantLedExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast,
    getStoredUserProfile,
    onChallengeCompleted
  } = callbacks;

  const state = {
    powerOn: true,
    fitMobileView: false,

    // Circuit & Optical Parameters
    wavelengthNm: 525,
    supplyVoltageV: 2.60,
    seriesResistanceOhm: 220,
    temperatureK: 300,

    // Threshold Detection Criterion (uniform across all LEDs)
    thresholdMethod: "current_criterion", // "current_criterion" | "tangent_intercept"
    criterionCurrentMa: 1.0,

    // Measurement & Auto Sweep State
    mode: "manual", // "manual" | "sweep"
    sweepStartV: 0.0,
    sweepStopV: 5.0,
    sweepStepV: 0.05,
    sweepDelayMs: 45,
    isSweeping: false,
    sweepPoints: [], // collected during auto-sweep for active LED
    detectedSweepThresholdV: null,
    detectedSweepForWlNm: null,

    // Latest physics evaluation
    circuitSolution: null,
    modelThreshold: null,

    // Recorded Observations & Experimental Regression
    observations: [],
    regression: null,

    // Interactive canvas hit regions
    canvasHitRegions: {
      powerSwitch: null,
      ledTrayItems: []
    },

    challenges: {
      firstLed: { completed: false, xp: 100 },
      multiWavelength: { completed: false, xp: 150 },
      tangentMethod: { completed: false, xp: 125 },
      lowErrorMaster: { completed: false, xp: 225 }
    }
  };

  // Canvases & Animation
  const BENCH_W = 880;
  const BENCH_H = 470;
  const GRAPH_W = 440;
  const GRAPH_H = 290;

  let benchCanvas = null;
  let benchCtx = null;
  let graphIvCanvas = null;
  let graphIvCtx = null;
  let graphRegCanvas = null;
  let graphRegCtx = null;
  let graphEnergyCanvas = null;
  let graphEnergyCtx = null;

  let animFrameId = null;
  let flowPhase = 0;
  let sweepTimerId = null;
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
    benchCanvas = document.getElementById("pc-bench-canvas");
    graphIvCanvas = document.getElementById("pc-graph-iv");
    graphRegCanvas = document.getElementById("pc-graph-regression");
    graphEnergyCanvas = document.getElementById("pc-graph-energy");

    if (benchCanvas) benchCtx = setupHiDPI(benchCanvas, BENCH_W, BENCH_H);
    if (graphIvCanvas) graphIvCtx = setupHiDPI(graphIvCanvas, GRAPH_W, GRAPH_H);
    if (graphRegCanvas) graphRegCtx = setupHiDPI(graphRegCanvas, GRAPH_W, GRAPH_H);
    if (graphEnergyCanvas) graphEnergyCtx = setupHiDPI(graphEnergyCanvas, GRAPH_W, GRAPH_H);
  }

  function getActiveLedShortName() {
    const preset = LED_PRESETS.find((p) => Math.abs(p.wavelengthNm - state.wavelengthNm) < 1);
    return preset ? preset.label : `Custom ${state.wavelengthNm}nm`;
  }

  // =========================================================================
  // PHYSICS EVALUATION
  // =========================================================================
  function evaluatePhysics() {
    const sol = solveLedSeriesCircuit({
      wavelengthNm: state.wavelengthNm,
      supplyVoltageV: state.supplyVoltageV,
      seriesResistanceOhm: state.seriesResistanceOhm,
      temperatureK: state.temperatureK,
      powerOn: state.powerOn
    });

    const th = computeModelThresholdVoltage({
      wavelengthNm: state.wavelengthNm,
      temperatureK: state.temperatureK,
      method: state.thresholdMethod,
      criterionCurrentMa: state.criterionCurrentMa
    });

    state.circuitSolution = sol;
    state.modelThreshold = th;
    state.regression = computePlanckRegression(state.observations);
    return sol;
  }

  // =========================================================================
  // REALISTIC BENCH APPARATUS RENDERING (880 x 470)
  // =========================================================================
  function drawAnimatedSeriesWire(ctx, points, color, currentMa, powerOn, width = 3.2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    });
    ctx.stroke();

    // Subtle charge-flow indicator dots along real wire path (never replacing wire)
    if (powerOn && currentMa > 0.015) {
      let totalLen = 0;
      const segs = [];
      for (let i = 0; i < points.length - 1; i++) {
        const dx = points[i + 1][0] - points[i][0];
        const dy = points[i + 1][1] - points[i][1];
        const len = Math.hypot(dx, dy);
        segs.push({ x1: points[i][0], y1: points[i][1], dx, dy, len });
        totalLen += len;
      }
      const spacing = 36;
      const offset = (flowPhase * 28) % spacing;
      ctx.fillStyle = "#fef08a";
      for (let dist = offset; dist < totalLen; dist += spacing) {
        let acc = 0;
        for (const s of segs) {
          if (dist <= acc + s.len) {
            const frac = (dist - acc) / Math.max(1e-6, s.len);
            const px = s.x1 + frac * s.dx;
            const py = s.y1 + frac * s.dy;
            ctx.beginPath();
            ctx.arc(px, py, 2.3, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          acc += s.len;
        }
      }
    }
    ctx.restore();
  }

  function drawTerminalPost(ctx, x, y, fill, label, labelPos = "below") {
    ctx.save();
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      ctx.fillStyle = "#0f172a";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      const ly = labelPos === "above" ? y - 11 : y + 17;
      ctx.fillText(label, x, ly);
    }
    ctx.restore();
  }

  function renderBench() {
    if (!benchCtx) return;
    const ctx = benchCtx;
    const sol = state.circuitSolution || evaluatePhysics();
    const ledColor = wavelengthNmToColor(state.wavelengthNm);
    const currentMa = sol?.valid ? sol.ledCurrentMa : 0;
    const vLed = sol?.valid ? sol.ledVoltageV : 0;
    const vRes = sol?.valid ? sol.resistorVoltageV : 0;
    const brightness = sol?.valid ? sol.relativeBrightness : 0;
    const isOver = Boolean(sol?.valid && sol.overCurrentWarning);

    ctx.clearRect(0, 0, BENCH_W, BENCH_H);

    // Laboratory Bench Top Backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, BENCH_H);
    bg.addColorStop(0, "#f8fafc");
    bg.addColorStop(1, "#e2e8f0");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BENCH_W, BENCH_H);

    // Subtle bench grid texture
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 16; x < BENCH_W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, BENCH_H - 8);
      ctx.stroke();
    }
    for (let y = 16; y < BENCH_H; y += 24) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(BENCH_W - 8, y);
      ctx.stroke();
    }

    // =====================================================================
    // 1. VARIABLE REGULATED DC POWER SUPPLY (x: 20..256, y: 24..326)
    // =====================================================================
    const psu = { x: 20, y: 24, w: 236, h: 302 };
    const psuGrad = ctx.createLinearGradient(psu.x, psu.y, psu.x, psu.y + psu.h);
    psuGrad.addColorStop(0, "#e2e8f0");
    psuGrad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = psuGrad;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(psu.x, psu.y, psu.w, psu.h, 12);
    ctx.fill();
    ctx.stroke();

    // Inner front faceplate
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(psu.x + 12, psu.y + 12, psu.w - 24, psu.h - 24, 8);
    ctx.fill();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "800 11px 'Inter', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("DC POWER SUPPLY", psu.x + 24, psu.y + 34);

    // Status LED
    ctx.fillStyle = state.powerOn ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.arc(psu.x + psu.w - 30, psu.y + 30, 5, 0, Math.PI * 2);
    ctx.fill();

    // Digital Voltage OLED Screen
    ctx.fillStyle = "#090d16";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(psu.x + 24, psu.y + 46, psu.w - 48, 72, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = state.powerOn ? "#38bdf8" : "#64748b";
    ctx.font = "800 24px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    const psuDisplayV = state.powerOn ? state.supplyVoltageV : 0;
    ctx.fillText(`${psuDisplayV.toFixed(3)} V`, psu.x + psu.w - 34, psu.y + 84);

    ctx.fillStyle = state.powerOn ? "#4ade80" : "#f59e0b";
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(state.powerOn ? "OUTPUT: ON (0-5V)" : "OUTPUT: OFF", psu.x + 34, psu.y + 106);

    // Rotary Voltage Adjustment Knob (cx: 96, cy: 186)
    const knobCx = psu.x + 76;
    const knobCy = psu.y + 172;
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(knobCy ? knobCx : 0, knobCy, 33, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(knobCx, knobCy, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const knobAngle = (-135 + (state.supplyVoltageV / 5.0) * 270) * (Math.PI / 180) - Math.PI / 2;
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(knobCx + Math.cos(knobAngle) * 7, knobCy + Math.sin(knobAngle) * 7);
    ctx.lineTo(knobCx + Math.cos(knobAngle) * 21, knobCy + Math.sin(knobAngle) * 21);
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VOLTAGE KNOB", knobCx, knobCy + 45);

    // Interactive Power Rocker Switch (clickable on canvas)
    const swRect = { x: psu.x + 144, y: psu.y + 148, w: 66, h: 42 };
    state.canvasHitRegions.powerSwitch = swRect;
    ctx.fillStyle = state.powerOn ? "#15803d" : "#b91c1c";
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(swRect.x, swRect.y, swRect.w, swRect.h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("POWER", swRect.x + swRect.w / 2, swRect.y + 17);
    ctx.fillText(state.powerOn ? "ON" : "OFF", swRect.x + swRect.w / 2, swRect.y + 32);

    // Output Banana Jacks on right lower edge of PSU
    const psuPosJack = [238, 246];
    const psuNegJack = [238, 294];
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("+ DC OUT", 224, psuPosJack[1] + 4);
    ctx.fillText("- GND", 224, psuNegJack[1] + 4);
    drawTerminalPost(ctx, psuPosJack[0], psuPosJack[1], "#dc2626", null);
    drawTerminalPost(ctx, psuNegJack[0], psuNegJack[1], "#0f172a", null);

    // =====================================================================
    // 2. DIGITAL BENCH AMMETER IN SERIES (x: 320..566, y: 24..152)
    // =====================================================================
    const amm = { x: 320, y: 24, w: 246, h: 128 };
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(amm.x, amm.y, amm.w, amm.h, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "800 11px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("AMMETER (SERIES)", amm.x + 14, amm.y + 22);
    ctx.fillStyle = isOver ? "#dc2626" : state.powerOn ? "#16a34a" : "#64748b";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(isOver ? "OVERLOAD >30mA" : state.powerOn ? "DC mA ACTIVE" : "STANDBY", amm.x + amm.w - 14, amm.y + 22);

    // Recessed LCD screen
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(amm.x + 14, amm.y + 32, amm.w - 28, 56, 7);
    ctx.fill();
    ctx.fillStyle = isOver ? "#fca5a5" : "#4ade80";
    ctx.font = "800 22px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${currentMa.toFixed(2)} mA`, amm.x + amm.w - 24, amm.y + 68);

    const ammPosJack = [356, 134];
    const ammComJack = [530, 134];
    ctx.fillStyle = "#475569";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("+ mA IN", ammPosJack[0] + 12, ammPosJack[1] + 3);
    ctx.textAlign = "right";
    ctx.fillText("COM OUT", ammComJack[0] - 12, ammComJack[1] + 3);
    drawTerminalPost(ctx, ammPosJack[0], ammPosJack[1], "#dc2626", null);
    drawTerminalPost(ctx, ammComJack[0], ammComJack[1], "#1e293b", null);

    // =====================================================================
    // 3. RESISTOR & LED TEST ASSEMBLY BOARD (x: 312..858, y: 186..332)
    // =====================================================================
    const brd = { x: 312, y: 186, w: 546, h: 146 };
    ctx.fillStyle = "#f1f5f9";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(brd.x, brd.y, brd.w, brd.h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("SERIES RESISTOR", brd.x + 16, brd.y + 20);

    // 3A. Current-limiting Axial Resistor (x: 344..490, y: 248)
    const rIn = [346, 258];
    const rOut = [490, 258];
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rIn[0], rIn[1]);
    ctx.lineTo(rOut[0], rOut[1]);
    ctx.stroke();

    // Ceramic Resistor Peanut Body
    const rBodyX = 374;
    const rBodyW = 88;
    const rGrad = ctx.createLinearGradient(0, rIn[1] - 14, 0, rIn[1] + 14);
    rGrad.addColorStop(0, "#fde68a");
    rGrad.addColorStop(0.5, "#f5d08a");
    rGrad.addColorStop(1, "#d9a95b");
    ctx.fillStyle = rGrad;
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rBodyX, rIn[1] - 13, rBodyW, 26, 8);
    ctx.fill();
    ctx.stroke();

    // 4 Real EIA Color Bands
    const bands = getResistorColorBands(state.seriesResistanceOhm);
    const bandXs = [rBodyX + 14, rBodyX + 30, rBodyX + 46, rBodyX + 70];
    bands.forEach((bHex, idx) => {
      ctx.fillStyle = bHex;
      ctx.fillRect(bandXs[idx], rIn[1] - 12.5, idx === 3 ? 6 : 8, 25);
    });

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`R = ${state.seriesResistanceOhm} Ohm`, (rIn[0] + rOut[0]) / 2, rIn[1] - 21);
    ctx.fillStyle = "#475569";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(`Drop: ${vRes.toFixed(3)} V`, (rIn[0] + rOut[0]) / 2, rIn[1] + 31);

    drawTerminalPost(ctx, rIn[0], rIn[1], "#d97706", null);
    drawTerminalPost(ctx, rOut[0], rOut[1], "#d97706", null);

    // 3B. LED Test Socket & Active Encapsulated LED (cx: 650, baseY: 258)
    const ledAnode = [566, 266];
    const ledCathode = [734, 266];
    const ledCx = 650;
    const ledBaseY = 258;

    // Socket block
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(546, 280, 208, 26, 6);
    ctx.fill();

    // Anode (+) Longer bent lead and Cathode (-) shorter lead
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ledAnode[0], ledAnode[1]);
    ctx.lineTo(ledAnode[0] + 46, ledAnode[1]);
    ctx.lineTo(ledCx - 12, ledBaseY);
    ctx.moveTo(ledCathode[0], ledCathode[1]);
    ctx.lineTo(ledCathode[0] - 46, ledCathode[1]);
    ctx.lineTo(ledCx + 12, ledBaseY);
    ctx.stroke();

    // Optical emission glow proportional smoothly to simulated current
    if (state.powerOn && brightness > 0.005) {
      const haloR = 32 + 54 * brightness;
      const halo = ctx.createRadialGradient(ledCx, ledBaseY - 24, 3, ledCx, ledBaseY - 24, haloR);
      halo.addColorStop(0, `rgba(255,255,255,${0.95 * brightness})`);
      halo.addColorStop(0.28, ledColor.rgba(0.85 * brightness));
      halo.addColorStop(0.7, ledColor.rgba(0.28 * brightness));
      halo.addColorStop(1, ledColor.rgba(0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ledCx, ledBaseY - 24, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5mm T1-3/4 Semiconductor LED Epoxy Dome Package with Flat Cathode Rim on Right
    ctx.save();
    ctx.fillStyle = ledColor.rgba(state.powerOn && brightness > 0.02 ? 0.45 + 0.52 * brightness : 0.28);
    ctx.strokeStyle = ledColor.hex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ledCx, ledBaseY - 26, 17, Math.PI, 0, false);
    ctx.lineTo(ledCx + 17, ledBaseY - 4);
    ctx.lineTo(ledCx - 17, ledBaseY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bottom flange lip (shorter chamfer on cathode right side)
    ctx.fillStyle = ledColor.rgba(0.78);
    ctx.fillRect(ledCx - 20, ledBaseY - 5, 37, 6);

    // Internal semiconductor cup & die
    ctx.fillStyle = state.powerOn && brightness > 0.05 ? "#ffffff" : "#475569";
    ctx.beginPath();
    ctx.arc(ledCx, ledBaseY - 20, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Active LED: ${getActiveLedShortName()} (${state.wavelengthNm} nm)`, 676, brd.y + 20);

    // Explicit Anode / Cathode markings
    ctx.fillStyle = "#b91c1c";
    ctx.font = "800 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("A (+)", ledAnode[0], ledAnode[1] - 12);
    ctx.fillStyle = "#0f172a";
    ctx.fillText("K (-)", ledCathode[0], ledCathode[1] - 12);

    drawTerminalPost(ctx, ledAnode[0], ledAnode[1], "#dc2626", null);
    drawTerminalPost(ctx, ledCathode[0], ledCathode[1], "#0f172a", null);

    if (isOver) {
      ctx.fillStyle = "#fef2f2";
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(752, 200, 96, 36, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#991b1b";
      ctx.font = "800 9.5px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HIGH CURRENT", 800, 215);
      ctx.fillText("> 30 mA LIMIT", 800, 228);
    }

    // =====================================================================
    // 4. DIGITAL BENCH VOLTMETER IN PARALLEL ACROSS LED (x: 522..846, y: 364..460)
    // =====================================================================
    const vm = { x: 522, y: 362, w: 324, h: 98 };
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(vm.x, vm.y, vm.w, vm.h, 11);
    ctx.fill();
    ctx.stroke();

    // Parallel probe jacks cleanly spaced at top rim of Voltmeter below A(+) and K(-)
    const vmPosJack = [566, 376];
    const vmComJack = [734, 376];

    ctx.fillStyle = "#334155";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VOLTMETER (PARALLEL)", (vmPosJack[0] + vmComJack[0]) / 2, vm.y + 20);
    ctx.fillStyle = "#475569";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("+V", vmPosJack[0] - 11, vmPosJack[1] + 3);
    ctx.textAlign = "left";
    ctx.fillText("COM", vmComJack[0] + 11, vmComJack[1] + 3);

    // LCD display centered cleanly below probe jacks
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(vm.x + 14, vm.y + 38, vm.w - 28, 48, 7);
    ctx.fill();

    ctx.fillStyle = state.powerOn ? "#c4b5fd" : "#64748b";
    ctx.font = "800 22px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${vLed.toFixed(3)} V`, vm.x + vm.w - 24, vm.y + 70);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("V_LED (A - K)", vm.x + 24, vm.y + 67);

    drawTerminalPost(ctx, vmPosJack[0], vmPosJack[1], "#7c3aed", null);
    drawTerminalPost(ctx, vmComJack[0], vmComJack[1], "#1d4ed8", null);

    // =====================================================================
    // 5. CLICKABLE LED CARTRIDGE RACK (BOTTOM LEFT x: 20..492, y: 362..460)
    // =====================================================================
    const tray = { x: 20, y: 362, w: 482, h: 98 };
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(tray.x, tray.y, tray.w, tray.h, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("INTERCHANGEABLE LED SET (Click any LED to mount in test socket)", tray.x + 12, tray.y + 18);

    state.canvasHitRegions.ledTrayItems = [];
    const slotW = 73;
    LED_PRESETS.forEach((p, idx) => {
      const sx = tray.x + 12 + idx * (slotW + 4);
      const sy = tray.y + 26;
      const sh = 62;
      const isSelected = Math.abs(state.wavelengthNm - p.wavelengthNm) < 1;
      const col = wavelengthNmToColor(p.wavelengthNm);

      state.canvasHitRegions.ledTrayItems.push({ x: sx, y: sy, w: slotW, h: sh, wavelengthNm: p.wavelengthNm });

      ctx.fillStyle = isSelected ? "#ede9fe" : "#f8fafc";
      ctx.strokeStyle = isSelected ? "#6d28d9" : "#cbd5e1";
      ctx.lineWidth = isSelected ? 1.8 : 1;
      ctx.beginPath();
      ctx.roundRect(sx, sy, slotW, sh, 7);
      ctx.fill();
      ctx.stroke();

      // Miniature LED icon
      ctx.fillStyle = col.rgba(isSelected ? 0.3 : 0.85);
      ctx.strokeStyle = col.hex;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx + slotW / 2, sy + 20, 8, Math.PI, 0);
      ctx.lineTo(sx + slotW / 2 + 8, sy + 26);
      ctx.lineTo(sx + slotW / 2 - 8, sy + 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 10px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.label, sx + slotW / 2, sy + 41);
      ctx.fillStyle = isSelected ? "#6d28d9" : "#475569";
      ctx.font = "600 9.5px 'JetBrains Mono', monospace";
      ctx.fillText(isSelected ? "MOUNTED" : `${p.wavelengthNm}nm`, sx + slotW / 2, sy + 54);
    });

    // =====================================================================
    // 6. REALISTIC CIRCUIT WIRING (NON-CROSSING SERIES + PARALLEL LOOPS)
    // =====================================================================
    // Wire 1 (Series Red): PSU (+) -> Ammeter (+ mA)
    drawAnimatedSeriesWire(
      ctx,
      [psuPosJack, [282, 246], [282, 134], ammPosJack],
      "#dc2626",
      currentMa,
      state.powerOn
    );

    // Wire 2 (Series Orange-Red): Ammeter (COM) -> Resistor In
    drawAnimatedSeriesWire(
      ctx,
      [ammComJack, [530, 170], [346, 170], rIn],
      "#ea580c",
      currentMa,
      state.powerOn
    );

    // Wire 3 (Series Amber): Resistor Out -> LED Anode A(+)
    drawAnimatedSeriesWire(
      ctx,
      [rOut, [528, 258], [528, 266], ledAnode],
      "#d97706",
      currentMa,
      state.powerOn
    );

    // Wire 4 (Series Black Return): LED Cathode K(-) -> PSU (-) GND cleanly around right & bottom bus
    drawAnimatedSeriesWire(
      ctx,
      [ledCathode, [814, 266], [814, 344], [282, 344], [282, 294], psuNegJack],
      "#0f172a",
      currentMa,
      state.powerOn
    );

    // Wire 5A & 5B (Parallel Voltmeter Sensing Probes directly across LED terminals A(+) and K(-))
    ctx.save();
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 3]);
    ctx.beginPath();
    ctx.moveTo(ledAnode[0], ledAnode[1]);
    ctx.lineTo(vmPosJack[0], vmPosJack[1]);
    ctx.stroke();

    ctx.strokeStyle = "#1d4ed8";
    ctx.beginPath();
    ctx.moveTo(ledCathode[0], ledCathode[1]);
    ctx.lineTo(vmComJack[0], vmComJack[1]);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // THREE QUANTITATIVE GRAPHS (440 x 290)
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

  function renderGraphIV() {
    if (!graphIvCtx) return;
    const ctx = graphIvCtx;
    const sol = state.circuitSolution || evaluatePhysics();
    const ledColor = wavelengthNmToColor(state.wavelengthNm);
    const plot = drawGraphShell(
      ctx,
      `A. LED I-V Curve (${getActiveLedShortName()}, T=${state.temperatureK}K)`,
      "LED Forward Voltage V_LED (V)",
      "LED Current I (mA)"
    );

    const vMax = 4.0;
    // Scale Y cleanly to accommodate either full sweep or 25 mA max
    const sweepMaxI = state.sweepPoints.length > 0
      ? Math.max(...state.sweepPoints.map((p) => p.ledCurrentMa))
      : 0;
    const curI = sol?.valid ? sol.ledCurrentMa : 0;
    const iMax = Math.max(15, Math.min(50, Math.ceil(Math.max(sweepMaxI, curI, 12) / 5) * 5));

    // Grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#64748b";
    for (let i = 0; i <= iMax; i += Math.max(5, Math.round(iMax / 4))) {
      const py = plot.b - (i / iMax) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.l, py);
      ctx.lineTo(plot.r, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(`${i}`, plot.l - 5, py + 3);
    }
    for (let v = 0; v <= vMax; v += 1.0) {
      const px = plot.l + (v / vMax) * plot.w;
      ctx.beginPath();
      ctx.moveTo(px, plot.t);
      ctx.lineTo(px, plot.b);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(v.toFixed(1), px, plot.b + 13);
    }

    // Shockley theoretical I-V curve evaluated through circuit sweep of Vs -> (V_LED, I)
    const model = getLedModelParameters(state.wavelengthNm, state.temperatureK);
    if (model.valid) {
      ctx.strokeStyle = ledColor.hex;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let started = false;
      for (let vs = 0; vs <= 5.0; vs += 0.04) {
        const p = solveLedSeriesCircuit({
          wavelengthNm: state.wavelengthNm,
          supplyVoltageV: vs,
          seriesResistanceOhm: state.seriesResistanceOhm,
          temperatureK: state.temperatureK,
          powerOn: true
        });
        if (!p.valid || p.ledVoltageV > vMax) continue;
        const px = plot.l + (p.ledVoltageV / vMax) * plot.w;
        const py = plot.b - Math.min(1, p.ledCurrentMa / iMax) * plot.h;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }

    // Threshold detection visual aid
    const th = state.modelThreshold;
    if (th && th.valid) {
      if (state.thresholdMethod === "current_criterion" && state.criterionCurrentMa <= iMax) {
        const pyCrit = plot.b - (state.criterionCurrentMa / iMax) * plot.h;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#7c3aed";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(plot.l, pyCrit);
        ctx.lineTo(plot.r, pyCrit);
        ctx.stroke();
        ctx.fillStyle = "#6d28d9";
        ctx.font = "700 9.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`I_th = ${state.criterionCurrentMa.toFixed(1)} mA (V_th=${th.thresholdVoltageV.toFixed(2)}V)`, plot.l + 6, pyCrit - 5);
        ctx.restore();
      } else if (state.thresholdMethod === "tangent_intercept" && th.referenceVoltageV <= vMax) {
        const pxZero = plot.l + (th.thresholdVoltageV / vMax) * plot.w;
        const pxRef = plot.l + (th.referenceVoltageV / vMax) * plot.w;
        const pyRef = plot.b - Math.min(1, th.criterionCurrentMa / iMax) * plot.h;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#7c3aed";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pxZero, plot.b);
        ctx.lineTo(pxRef, pyRef);
        ctx.stroke();
        ctx.fillStyle = "#6d28d9";
        ctx.beginPath();
        ctx.arc(pxZero, plot.b, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Recorded auto-sweep points if collected
    if (state.sweepPoints.length > 0) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.5)";
      state.sweepPoints.forEach((pt) => {
        if (pt.ledVoltageV > vMax || pt.ledCurrentMa > iMax) return;
        const px = plot.l + (pt.ledVoltageV / vMax) * plot.w;
        const py = plot.b - (pt.ledCurrentMa / iMax) * plot.h;
        ctx.beginPath();
        ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Active operating point
    if (sol?.valid && state.powerOn && sol.ledVoltageV <= vMax) {
      const px = plot.l + (sol.ledVoltageV / vMax) * plot.w;
      const py = plot.b - Math.min(1, sol.ledCurrentMa / iMax) * plot.h;
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function renderGraphRegression() {
    if (!graphRegCtx) return;
    const ctx = graphRegCtx;
    const plot = drawGraphShell(
      ctx,
      "B. Threshold Voltage V_th vs Frequency f",
      "Optical Frequency f (THz)",
      "Threshold Voltage V_th (V)"
    );

    const fMin = 400;
    const fMax = 780;
    const vMax = 3.8;

    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#64748b";
    for (let v = 0; v <= 3.5; v += 0.5) {
      const py = plot.b - (v / vMax) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.l, py);
      ctx.lineTo(plot.r, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(v.toFixed(1), plot.l - 5, py + 3);
    }
    for (let f = 450; f <= 750; f += 75) {
      const px = plot.l + ((f - fMin) / (fMax - fMin)) * plot.w;
      ctx.beginPath();
      ctx.moveTo(px, plot.t);
      ctx.lineTo(px, plot.b);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(`${f}`, px, plot.b + 13);
    }

    if (state.observations.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = "600 11px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Record threshold observations across LEDs", plot.l + plot.w / 2, plot.t + plot.h / 2 - 6);
      ctx.fillText("to generate V_th vs f regression line", plot.l + plot.w / 2, plot.t + plot.h / 2 + 12);
      return;
    }

    // OLS Regression line (only when >= 2 distinct frequencies recorded)
    const reg = state.regression;
    if (reg && reg.valid) {
      ctx.strokeStyle = "#6d28d9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const fStart = 420;
      const fEnd = 760;
      const vStart = reg.slopeVPerTHz * fStart + reg.interceptV;
      const vEnd = reg.slopeVPerTHz * fEnd + reg.interceptV;
      ctx.moveTo(
        plot.l + ((fStart - fMin) / (fMax - fMin)) * plot.w,
        plot.b - Math.max(0, Math.min(1, vStart / vMax)) * plot.h
      );
      ctx.lineTo(
        plot.l + ((fEnd - fMin) / (fMax - fMin)) * plot.w,
        plot.b - Math.max(0, Math.min(1, vEnd / vMax)) * plot.h
      );
      ctx.stroke();

      ctx.fillStyle = "#4c1d95";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`h = ${reg.planckConstantJs.toExponential(3)} J*s (R^2=${reg.rSquared.toFixed(4)})`, plot.l + 8, plot.t + 15);
    }

    // Plot recorded observations in true LED emission color
    state.observations.forEach((o) => {
      const px = plot.l + ((o.frequencyTHz - fMin) / (fMax - fMin)) * plot.w;
      const py = plot.b - Math.max(0, Math.min(1, o.thresholdVoltageV / vMax)) * plot.h;
      const col = wavelengthNmToColor(o.wavelengthNm);
      ctx.fillStyle = col.hex;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  function renderGraphEnergy() {
    if (!graphEnergyCtx) return;
    const ctx = graphEnergyCtx;
    const plot = drawGraphShell(
      ctx,
      "C. Theoretical Photon Energy E = hf vs Measured e*V_th",
      "Optical Frequency f (THz)",
      "Energy (eV)"
    );

    const fMin = 400;
    const fMax = 780;
    const eMax = 3.8;

    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.font = "500 9.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#64748b";
    for (let e = 0; e <= 3.5; e += 0.5) {
      const py = plot.b - (e / eMax) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.l, py);
      ctx.lineTo(plot.r, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(e.toFixed(1), plot.l - 5, py + 3);
    }
    for (let f = 450; f <= 750; f += 75) {
      const px = plot.l + ((f - fMin) / (fMax - fMin)) * plot.w;
      ctx.beginPath();
      ctx.moveTo(px, plot.t);
      ctx.lineTo(px, plot.b);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(`${f}`, px, plot.b + 13);
    }

    // Theoretical line E = h*f / e
    ctx.save();
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    const e1 = (CONSTANTS.H * (420e12)) / CONSTANTS.E;
    const e2 = (CONSTANTS.H * (760e12)) / CONSTANTS.E;
    ctx.moveTo(plot.l + ((420 - fMin) / (fMax - fMin)) * plot.w, plot.b - (e1 / eMax) * plot.h);
    ctx.lineTo(plot.l + ((760 - fMin) / (fMax - fMin)) * plot.w, plot.b - (e2 / eMax) * plot.h);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#0369a1";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("--- Theoretical E = hf", plot.l + 8, plot.t + 15);

    // Overlay recorded experimental data points (f, e*V_th in eV) distinctly
    if (state.observations.length > 0) {
      ctx.fillStyle = "#0f172a";
      ctx.fillText("● Measured e*V_th", plot.l + 8, plot.t + 29);
      state.observations.forEach((o) => {
        const px = plot.l + ((o.frequencyTHz - fMin) / (fMax - fMin)) * plot.w;
        const py = plot.b - Math.max(0, Math.min(1, o.thresholdVoltageV / eMax)) * plot.h;
        ctx.fillStyle = wavelengthNmToColor(o.wavelengthNm).hex;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }
  }

  function renderGraphs() {
    renderGraphIV();
    renderGraphRegression();
    renderGraphEnergy();
  }

  // =========================================================================
  // DOM TELEMETRY & CONTROLS SYNC
  // =========================================================================
  function setText(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function updateDomTelemetry() {
    const sol = state.circuitSolution || evaluatePhysics();
    const th = state.modelThreshold;
    const ledColor = wavelengthNmToColor(state.wavelengthNm);
    const photon = sol?.photon || computePhotonProperties(state.wavelengthNm);

    // Header pill & toggles
    const pill = document.getElementById("pc-status-pill");
    if (pill) {
      if (!state.powerOn) {
        pill.textContent = "DC Supply OFF";
        pill.className = "pc-pill status-off";
      } else if (sol?.overCurrentWarning) {
        pill.textContent = `HIGH CURRENT (${sol.ledCurrentMa.toFixed(1)} mA)`;
        pill.className = "pc-pill status-warn";
      } else {
        pill.textContent = `Power ON • ${getActiveLedShortName()} (${state.wavelengthNm} nm)`;
        pill.className = "pc-pill status-on";
      }
    }

    const powerBtn = document.getElementById("pc-btn-power");
    if (powerBtn) {
      powerBtn.classList.toggle("active", state.powerOn);
      powerBtn.textContent = state.powerOn ? "Power Supply ON" : "Power Supply OFF";
    }

    // Control inputs sync
    const chip = document.getElementById("pc-led-chip");
    if (chip) chip.style.background = ledColor.hex;
    setText("pc-wl-val", `${state.wavelengthNm} nm (${getActiveLedShortName()})`);
    const wlSlider = document.getElementById("pc-wl-slider");
    const wlInput = document.getElementById("pc-wl-input");
    if (wlSlider) wlSlider.value = state.wavelengthNm;
    if (wlInput && document.activeElement !== wlInput) wlInput.value = state.wavelengthNm;

    document.querySelectorAll(".pc-led-preset-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.getAttribute("data-wl")) === state.wavelengthNm);
    });

    setText("pc-vs-val", `${state.supplyVoltageV.toFixed(2)} V`);
    const vsSlider = document.getElementById("pc-vs-slider");
    const vsInput = document.getElementById("pc-vs-input");
    if (vsSlider) vsSlider.value = state.supplyVoltageV.toFixed(2);
    if (vsInput && document.activeElement !== vsInput) vsInput.value = state.supplyVoltageV.toFixed(2);

    setText("pc-res-val", `${state.seriesResistanceOhm} Ohm`);
    document.querySelectorAll(".pc-res-preset-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.getAttribute("data-res")) === state.seriesResistanceOhm);
    });

    setText("pc-temp-val", `${state.temperatureK} K`);
    const tSlider = document.getElementById("pc-temp-slider");
    const tInput = document.getElementById("pc-temp-input");
    if (tSlider) tSlider.value = state.temperatureK;
    if (tInput && document.activeElement !== tInput) tInput.value = state.temperatureK;

    // Threshold criterion controls
    const methodSel = document.getElementById("pc-threshold-method");
    if (methodSel) methodSel.value = state.thresholdMethod;
    const critWrap = document.getElementById("pc-criterion-wrap");
    if (critWrap) critWrap.classList.toggle("hidden", state.thresholdMethod !== "current_criterion");
    const critInput = document.getElementById("pc-criterion-ma");
    if (critInput && document.activeElement !== critInput) critInput.value = state.criterionCurrentMa.toFixed(1);

    // Warning Box
    const warnBox = document.getElementById("pc-warning-box");
    if (warnBox) {
      if (!sol || !sol.valid) {
        warnBox.textContent = sol?.error || "Input exceeds validated laboratory bounds.";
        warnBox.classList.remove("hidden");
      } else if (sol.overCurrentWarning) {
        warnBox.textContent = `Safety Notice: LED current (${sol.ledCurrentMa.toFixed(2)} mA) exceeds 30 mA continuous rating. Increase series resistance R or lower DC supply Vs.`;
        warnBox.classList.remove("hidden");
      } else {
        warnBox.classList.add("hidden");
      }
    }

    // Inline bench readout strip + 11-Card Dashboard
    setText("pc-strip-vs", state.powerOn ? `${state.supplyVoltageV.toFixed(3)} V` : "0.000 V (OFF)");
    setText("pc-strip-vled", sol?.valid ? `${sol.ledVoltageV.toFixed(3)} V` : "--");
    setText("pc-strip-iled", sol?.valid ? `${sol.ledCurrentMa.toFixed(2)} mA` : "--");
    setText("pc-strip-vr", sol?.valid ? `${sol.resistorVoltageV.toFixed(3)} V` : "--");

    setText("pc-kpi-led", getActiveLedShortName());
    setText("pc-kpi-wl", `${state.wavelengthNm} nm`);
    setText("pc-kpi-freq", photon?.valid ? `${photon.frequencyTHz.toFixed(2)} THz` : "--");
    setText("pc-kpi-videal", photon?.valid ? `${photon.idealThresholdV.toFixed(3)} V` : "--");
    setText("pc-kpi-vs", state.powerOn ? `${state.supplyVoltageV.toFixed(3)} V` : "0.000 V (OFF)");
    setText("pc-kpi-vled", sol?.valid ? `${sol.ledVoltageV.toFixed(3)} V` : "--");
    setText("pc-kpi-current", sol?.valid ? `${sol.ledCurrentMa.toFixed(2)} mA` : "--");
    setText("pc-kpi-vdrop", sol?.valid ? `${sol.resistorVoltageV.toFixed(3)} V` : "--");
    setText("pc-kpi-power", sol?.valid ? `${sol.ledPowerMw.toFixed(2)} mW` : "--");
    setText("pc-kpi-energy", photon?.valid ? `${photon.photonEnergyEv.toFixed(3)} eV` : "--");
    setText("pc-kpi-energy-j", photon?.valid ? `${photon.photonEnergyJ.toExponential(3)} J` : "--");

    const activeThreshV =
      state.detectedSweepForWlNm === state.wavelengthNm && state.detectedSweepThresholdV !== null
        ? state.detectedSweepThresholdV
        : th?.valid
          ? th.thresholdVoltageV
          : null;
    setText("pc-kpi-vth", activeThreshV !== null ? `${activeThreshV.toFixed(3)} V` : "--");
    setText(
      "pc-kpi-vth-sub",
      state.detectedSweepForWlNm === state.wavelengthNm && state.detectedSweepThresholdV !== null
        ? `Sweep extracted (${state.thresholdMethod === "tangent_intercept" ? "Tangent" : `${state.criterionCurrentMa} mA`})`
        : state.thresholdMethod === "tangent_intercept"
          ? "Linear tangent intercept model"
          : `At I_th = ${state.criterionCurrentMa.toFixed(1)} mA`
    );

    // Experimental Planck Regression Summary Bar
    const reg = state.regression;
    if (reg && reg.valid) {
      setText("pc-reg-slope", `${reg.slopeVPerHz.toExponential(3)} V/Hz`);
      setText("pc-reg-intercept", `${reg.interceptV.toFixed(3)} V`);
      setText("pc-reg-r2", `${reg.rSquared.toFixed(5)}`);
      setText("pc-reg-hexp", `${reg.planckConstantJs.toExponential(4)} J*s`);
      setText("pc-reg-err", `${reg.percentageError.toFixed(2)}%`);
    } else {
      setText("pc-reg-slope", "Need >= 2 LEDs");
      setText("pc-reg-intercept", "--");
      setText("pc-reg-r2", "--");
      setText("pc-reg-hexp", "--");
      setText("pc-reg-err", "--");
    }
    setText("pc-reg-hacc", `${CONSTANTS.H.toExponential(4)} J*s`);

    // Sweep button state
    const btnSweep = document.getElementById("pc-btn-sweep");
    if (btnSweep) {
      btnSweep.textContent = state.isSweeping ? "Stop Auto Sweep" : "Run Automatic Sweep";
      btnSweep.classList.toggle("btn-danger", state.isSweeping);
    }
  }

  function renderAll() {
    evaluatePhysics();
    renderBench();
    renderGraphs();
    updateDomTelemetry();
    checkChallenges();
  }

  // =========================================================================
  // AUTOMATIC VOLTAGE SWEEP
  // =========================================================================
  function stopSweep() {
    if (sweepTimerId) {
      clearTimeout(sweepTimerId);
      sweepTimerId = null;
    }
    state.isSweeping = false;
    updateDomTelemetry();
  }

  function startSweep() {
    if (state.isSweeping) {
      stopSweep();
      return;
    }
    state.powerOn = true;
    const startV = Math.max(0, Math.min(5, Number(document.getElementById("pc-sweep-start")?.value ?? 0)));
    const stopV = Math.max(startV + 0.1, Math.min(5, Number(document.getElementById("pc-sweep-stop")?.value ?? 5)));
    const stepV = Math.max(0.02, Math.min(0.5, Number(document.getElementById("pc-sweep-step")?.value ?? 0.05)));
    const delayMs = Math.max(10, Math.min(300, Number(document.getElementById("pc-sweep-delay")?.value ?? 40)));

    state.sweepStartV = startV;
    state.sweepStopV = stopV;
    state.sweepStepV = stepV;
    state.sweepDelayMs = delayMs;

    const fullSweep = runVoltageSweep({
      wavelengthNm: state.wavelengthNm,
      seriesResistanceOhm: state.seriesResistanceOhm,
      temperatureK: state.temperatureK,
      startVoltageV: startV,
      stopVoltageV: stopV,
      stepVoltageV: stepV
    });
    if (!fullSweep.valid || fullSweep.points.length === 0) {
      if (typeof showToast === "function") showToast(fullSweep.error || "Invalid sweep configuration.");
      return;
    }

    state.isSweeping = true;
    state.sweepPoints = [];
    state.detectedSweepThresholdV = null;
    state.detectedSweepForWlNm = null;

    let idx = 0;
    const stepTick = () => {
      if (!state.isSweeping) return;
      if (idx >= fullSweep.points.length) {
        state.isSweeping = false;
        const extr = extractThresholdFromSweep(state.sweepPoints, {
          method: state.thresholdMethod,
          criterionCurrentMa: state.criterionCurrentMa
        });
        if (extr.valid) {
          state.detectedSweepThresholdV = extr.thresholdVoltageV;
          state.detectedSweepForWlNm = state.wavelengthNm;
          if (typeof showToast === "function") {
            showToast(`Sweep complete for ${state.wavelengthNm} nm: detected V_th = ${extr.thresholdVoltageV.toFixed(3)} V`);
          }
        } else if (typeof showToast === "function") {
          showToast(`Sweep complete, threshold detection note: ${extr.error}`);
        }
        renderAll();
        return;
      }

      const pt = fullSweep.points[idx++];
      state.supplyVoltageV = pt.supplyVoltageV;
      state.sweepPoints.push(pt);
      renderAll();
      sweepTimerId = setTimeout(stepTick, delayMs);
    };

    stepTick();
  }

  // =========================================================================
  // OBSERVATIONS LOGBOOK, REGRESSION & EXPORTS
  // =========================================================================
  function recordObservation() {
    if (!state.powerOn) {
      if (typeof showToast === "function") showToast("Switch on DC Power Supply before recording a reading.");
      return;
    }
    const sol = state.circuitSolution || evaluatePhysics();
    if (!sol || !sol.valid) {
      if (typeof showToast === "function") showToast("Circuit reading is invalid.");
      return;
    }

    const photon = sol.photon;
    // Use swept experimental threshold if matching LED was swept, otherwise use active threshold criterion
    const thV =
      state.detectedSweepForWlNm === state.wavelengthNm && state.detectedSweepThresholdV !== null
        ? state.detectedSweepThresholdV
        : state.modelThreshold?.valid
          ? state.modelThreshold.thresholdVoltageV
          : sol.ledVoltageV;

    const entry = {
      id: Date.now(),
      ledColour: getActiveLedShortName(),
      wavelengthNm: state.wavelengthNm,
      frequencyHz: photon.frequencyHz,
      frequencyTHz: Number(photon.frequencyTHz.toFixed(3)),
      appliedVoltageV: Number(state.supplyVoltageV.toFixed(3)),
      ledVoltageV: Number(sol.ledVoltageV.toFixed(3)),
      currentMa: Number(sol.ledCurrentMa.toFixed(2)),
      thresholdVoltageV: Number(thV.toFixed(3)),
      photonEnergyEv: Number(photon.photonEnergyEv.toFixed(4)),
      idealVoltageV: Number(photon.idealThresholdV.toFixed(3)),
      method: state.thresholdMethod,
      time: new Date().toTimeString().split(" ")[0]
    };

    // Replace existing reading for same wavelength if student re-measures same LED, or append new LED
    const existingIdx = state.observations.findIndex((o) => Math.abs(o.wavelengthNm - entry.wavelengthNm) < 1);
    if (existingIdx >= 0) {
      state.observations[existingIdx] = entry;
    } else {
      state.observations.push(entry);
      state.observations.sort((a, b) => a.wavelengthNm - b.wavelengthNm);
    }

    saveObservationsToStorage();
    renderObservationsTable();
    renderAll();

    if (typeof showToast === "function") {
      showToast(`Recorded ${entry.ledColour} (${entry.wavelengthNm} nm): V_th = ${entry.thresholdVoltageV} V`);
    }

    if (typeof onExperimentRecorded === "function") {
      onExperimentRecorded("plancks-constant-led", {
        type: "observation",
        wavelengthNm: entry.wavelengthNm,
        thresholdVoltageV: entry.thresholdVoltageV,
        planckConstantJs: state.regression?.valid ? state.regression.planckConstantJs : null
      });
    }
  }

  function renderObservationsTable() {
    const tbody = document.getElementById("pc-obs-tbody");
    const emptyEl = document.getElementById("pc-obs-empty");
    const tableEl = document.getElementById("pc-obs-table");
    const badge = document.getElementById("pc-obs-count-badge");

    if (badge) {
      badge.textContent = `${state.observations.length} LED Reading${state.observations.length === 1 ? "" : "s"}`;
    }
    if (!tbody || !emptyEl || !tableEl) return;

    if (state.observations.length === 0) {
      emptyEl.classList.remove("hidden");
      tableEl.classList.add("hidden");
      tbody.innerHTML = "";
      return;
    }

    emptyEl.classList.add("hidden");
    tableEl.classList.remove("hidden");

    tbody.innerHTML = state.observations
      .map(
        (o, idx) => `
      <tr>
        <td>${o.ledColour}</td>
        <td>${o.wavelengthNm} nm</td>
        <td>${o.frequencyTHz.toFixed(2)} THz</td>
        <td>${o.appliedVoltageV.toFixed(3)} V</td>
        <td>${o.ledVoltageV.toFixed(3)} V</td>
        <td>${o.currentMa.toFixed(2)} mA</td>
        <td><strong>${o.thresholdVoltageV.toFixed(3)} V</strong></td>
        <td>${o.photonEnergyEv.toFixed(3)} eV</td>
        <td>${o.idealVoltageV.toFixed(3)} V</td>
        <td>${o.time}</td>
        <td><button type="button" class="pc-control-btn" data-del-pc-obs="${idx}">Delete</button></td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-del-pc-obs]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-del-pc-obs"));
        if (!Number.isNaN(idx) && idx >= 0 && idx < state.observations.length) {
          state.observations.splice(idx, 1);
          saveObservationsToStorage();
          renderObservationsTable();
          renderAll();
        }
      });
    });
  }

  function clearObservations() {
    state.observations = [];
    saveObservationsToStorage();
    renderObservationsTable();
    renderAll();
  }

  function exportCsv() {
    if (state.observations.length === 0) {
      if (typeof showToast === "function") showToast("Record at least one LED reading before exporting CSV.");
      return;
    }
    const headers = [
      "LED Colour",
      "Wavelength (nm)",
      "Frequency (THz)",
      "Applied Voltage (V)",
      "LED Voltage (V)",
      "Current (mA)",
      "Threshold Voltage (V)",
      "Photon Energy (eV)",
      "Ideal Theoretical Voltage (V)",
      "Timestamp"
    ];
    const rows = state.observations.map((o) => [
      o.ledColour,
      o.wavelengthNm,
      o.frequencyTHz,
      o.appliedVoltageV,
      o.ledVoltageV,
      o.currentMa,
      o.thresholdVoltageV,
      o.photonEnergyEv,
      o.idealVoltageV,
      o.time
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csv));
    link.setAttribute("download", `PhysiX_Plancks_Constant_LEDs_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    if (typeof showToast === "function") showToast("Exported LED Planck observations to CSV.");
  }

  function exportPdf() {
    if (state.observations.length === 0) {
      if (typeof showToast === "function") showToast("Record LED readings before generating a PDF report.");
      return;
    }

    const columns = [
      { header: "LED", dataKey: "led" },
      { header: "lambda (nm)", dataKey: "wl" },
      { header: "f (THz)", dataKey: "freq" },
      { header: "V_s (V)", dataKey: "vs" },
      { header: "V_LED (V)", dataKey: "vled" },
      { header: "I (mA)", dataKey: "curr" },
      { header: "V_th (V)", dataKey: "vth" },
      { header: "E (eV)", dataKey: "energy" },
      { header: "V_ideal (V)", dataKey: "vid" }
    ];

    const rows = state.observations.map((o) => ({
      led: o.ledColour,
      wl: `${o.wavelengthNm}`,
      freq: `${o.frequencyTHz.toFixed(2)}`,
      vs: `${o.appliedVoltageV.toFixed(3)}`,
      vled: `${o.ledVoltageV.toFixed(3)}`,
      curr: `${o.currentMa.toFixed(2)}`,
      vth: `${o.thresholdVoltageV.toFixed(3)}`,
      energy: `${o.photonEnergyEv.toFixed(3)}`,
      vid: `${o.idealVoltageV.toFixed(3)}`
    }));

    const reg = state.regression;
    const hVal = reg?.valid ? `${reg.planckConstantJs.toExponential(4)} J*s` : "Pending >= 2 LEDs";
    const errVal = reg?.valid ? `${reg.percentageError.toFixed(2)}%` : "--";
    const profile = typeof getStoredUserProfile === "function" ? getStoredUserProfile() : {};

    try {
      generateLabReportPdf({
        labTitle: "Determination of Planck's Constant Using LEDs",
        labSubtitle: "Electroluminescence Threshold Voltage & Frequency Linear Regression Report",
        experimentCode: "EXP-14-PLANCK-LED",
        experimentId: "plancks-constant-led",
        studentName: (profile?.name || "").trim() || "Guest Student",
        collegeName: (profile?.college || profile?.occ || "").trim() || "---",
        studentEmail: profile?.email || "guest@physix.lab",
        studentRole: profile?.edu || "Student Researcher",
        aimText:
          "To determine Planck's constant (h) experimentally by measuring forward turn-on threshold voltages across LEDs of distinct emission wavelengths and fitting V_th = (h/e) f + intercept.",
        apparatusList:
          "Regulated Variable DC Power Supply (0-5 V), Series Current-Limiting Resistors (100-1000 Ohm), Digital Bench Ammeter & Voltmeter, Interchangeable LED Set (405-650 nm).",
        kpis: [
          { label: "Experimental Planck h", value: hVal },
          { label: "Accepted Planck h", value: `${CONSTANTS.H.toExponential(4)} J*s` },
          { label: "Percentage Error", value: errVal },
          { label: "R^2 Goodness of Fit", value: reg?.valid ? reg.rSquared.toFixed(5) : "--" }
        ],
        columns,
        rows,
        conclusionText:
          "Measured LED threshold voltages scale linearly with emitted optical frequency f = c/lambda. Deviations from V_ideal = hf/e reflect semiconductor bandgap offsets, recombination mechanisms, and temperature."
      });
      if (typeof showToast === "function") showToast("Exported Planck's Constant LED PDF Report.");
    } catch (err) {
      console.error("[Plancks Constant LED] PDF export error:", err);
      if (typeof showToast === "function") showToast("Error generating PDF report.");
    }
  }

  function saveObservationsToStorage() {
    try {
      localStorage.setItem("physix_pc_led_observations", JSON.stringify(state.observations));
    } catch (e) {}
  }

  function loadObservationsFromStorage() {
    try {
      const saved = localStorage.getItem("physix_pc_led_observations");
      if (saved) state.observations = JSON.parse(saved);
    } catch (e) {}
  }

  // =========================================================================
  // CHALLENGES ENGINE
  // =========================================================================
  function completeChallenge(key, data) {
    if (state.challenges[key]?.completed) return;
    state.challenges[key].completed = true;
    saveChallengesToStorage();
    renderChallengesDom();
    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted(data);
    } else if (typeof onXpAwarded === "function") {
      onXpAwarded(data.xp, data.title, undefined, data.challengeId);
      if (typeof showToast === "function") showToast(`Challenge Completed: ${data.title} (+${data.xp} XP)`);
    }
  }

  function checkChallenges() {
    if (!state.challenges.firstLed.completed && state.observations.length >= 1) {
      completeChallenge("firstLed", {
        challengeId: "plancks-constant-led.firstLed",
        title: "First LED Threshold Logged",
        xp: state.challenges.firstLed.xp,
        badgeId: "badge-pc-led-first",
        badgeTitle: "Quantum Diode Starter"
      });
    }
    if (!state.challenges.multiWavelength.completed && state.observations.length >= 4) {
      completeChallenge("multiWavelength", {
        challengeId: "plancks-constant-led.multiWavelength",
        title: "Multi-Wavelength LED Spectrum Recorded",
        xp: state.challenges.multiWavelength.xp,
        badgeId: "badge-pc-led-spectrum",
        badgeTitle: "Electroluminescence Analyst"
      });
    }
    if (!state.challenges.tangentMethod.completed && state.thresholdMethod === "tangent_intercept" && state.observations.length >= 2) {
      completeChallenge("tangentMethod", {
        challengeId: "plancks-constant-led.tangentMethod",
        title: "Tangent Intercept Method Applied",
        xp: state.challenges.tangentMethod.xp,
        badgeId: "badge-pc-led-tangent",
        badgeTitle: "Tangent Extractor"
      });
    }
    if (!state.challenges.lowErrorMaster.completed && state.regression?.valid && state.observations.length >= 5 && state.regression.percentageError <= 10) {
      completeChallenge("lowErrorMaster", {
        challengeId: "plancks-constant-led.lowErrorMaster",
        title: "Planck's Constant Determined Across 5+ LEDs",
        xp: state.challenges.lowErrorMaster.xp,
        badgeId: "badge-pc-led-master",
        badgeTitle: "Quantum Constant Experimentalist"
      });
    }
  }

  function renderChallengesDom() {
    const el = document.getElementById("pc-challenges-list");
    if (!el) return;
    const cards = [
      { key: "firstLed", title: "1. First LED Threshold", desc: "Mount any LED, determine its threshold voltage, and record your first reading.", xp: 100 },
      { key: "multiWavelength", title: "2. Multi-Wavelength Sweep", desc: "Record threshold voltages for at least 4 distinct LED wavelengths.", xp: 150 },
      { key: "tangentMethod", title: "3. Tangent Intercept Check", desc: "Compare the linear tangent extrapolation criterion across recorded LEDs.", xp: 125 },
      { key: "lowErrorMaster", title: "4. Planck Constant Regression", desc: "Fit OLS regression across 5+ LEDs to extract Planck's constant h.", xp: 225 }
    ];
    el.innerHTML = cards
      .map((c) => {
        const done = state.challenges[c.key]?.completed;
        return `
        <div class="pc-challenge-card ${done ? "completed" : ""}">
          <div>
            <strong>${c.title}</strong> (+${c.xp} XP) ${done ? "[Completed]" : ""}
            <p class="pc-helper-note">${c.desc}</p>
          </div>
        </div>`;
      })
      .join("");
  }

  function hydrateChallenges(ids) {
    if (!Array.isArray(ids)) return;
    const set = new Set(ids);
    let changed = false;
    Object.keys(state.challenges).forEach((k) => {
      if (set.has(`plancks-constant-led.${k}`) && !state.challenges[k].completed) {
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
      localStorage.setItem("physix_pc_led_challenges", JSON.stringify(state.challenges));
    } catch (e) {}
  }

  function loadChallengesFromStorage() {
    try {
      const saved = localStorage.getItem("physix_pc_led_challenges");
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
  // PARAMETER HELPERS & DOM EVENTS
  // =========================================================================
  function clamp(v, lo, hi, fb) {
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb;
  }

  function applyWavelength(wl) {
    stopSweep();
    state.wavelengthNm = Math.round(clamp(Number(wl), LIMITS.MIN_WAVELENGTH_NM, LIMITS.MAX_WAVELENGTH_NM, state.wavelengthNm));
    state.sweepPoints = [];
    state.detectedSweepThresholdV = null;
    state.detectedSweepForWlNm = null;
    renderAll();
  }

  function applySupplyVoltage(v) {
    state.supplyVoltageV = Number(clamp(Number(v), LIMITS.MIN_VOLTAGE_V, LIMITS.MAX_VOLTAGE_V, state.supplyVoltageV).toFixed(2));
    renderAll();
  }

  function applyResistance(r) {
    state.seriesResistanceOhm = Math.round(clamp(Number(r), LIMITS.MIN_RESISTANCE_OHM, LIMITS.MAX_RESISTANCE_OHM, state.seriesResistanceOhm));
    renderAll();
  }

  function applyTemperature(tK) {
    state.temperatureK = Math.round(clamp(Number(tK), LIMITS.MIN_TEMP_K, LIMITS.MAX_TEMP_K, state.temperatureK));
    renderAll();
  }

  function bindDomEvents() {
    acquireCanvases();
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("pc-btn-power")?.addEventListener("click", () => {
      state.powerOn = !state.powerOn;
      if (!state.powerOn) stopSweep();
      renderAll();
    });

    document.getElementById("pc-btn-reset")?.addEventListener("click", () => {
      stopSweep();
      state.powerOn = true;
      state.wavelengthNm = 525;
      state.supplyVoltageV = 2.60;
      state.seriesResistanceOhm = 220;
      state.temperatureK = 300;
      state.thresholdMethod = "current_criterion";
      state.criterionCurrentMa = 1.0;
      state.sweepPoints = [];
      state.detectedSweepThresholdV = null;
      state.detectedSweepForWlNm = null;
      renderAll();
      if (typeof showToast === "function") showToast("Apparatus reset to calibrated baseline (Green 525 nm, 220 Ohm, 300 K).");
    });

    document.getElementById("pc-btn-fit-view")?.addEventListener("click", (e) => {
      state.fitMobileView = !state.fitMobileView;
      document.getElementById("pc-bench-wrap")?.classList.toggle("is-fit-view", state.fitMobileView);
      e.currentTarget.textContent = state.fitMobileView ? "Pan Apparatus View" : "Fit Apparatus";
    });

    // Wavelength controls
    document.getElementById("pc-wl-slider")?.addEventListener("input", (e) => applyWavelength(e.target.value));
    document.getElementById("pc-wl-input")?.addEventListener("change", (e) => applyWavelength(e.target.value));
    document.querySelectorAll(".pc-led-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyWavelength(btn.getAttribute("data-wl")));
    });

    // Supply Voltage controls + step buttons
    document.getElementById("pc-vs-slider")?.addEventListener("input", (e) => applySupplyVoltage(e.target.value));
    document.getElementById("pc-vs-input")?.addEventListener("change", (e) => applySupplyVoltage(e.target.value));
    document.querySelectorAll("[data-vs-step]").forEach((btn) => {
      btn.addEventListener("click", () => applySupplyVoltage(state.supplyVoltageV + Number(btn.getAttribute("data-vs-step"))));
    });

    // Resistance presets
    document.querySelectorAll(".pc-res-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyResistance(btn.getAttribute("data-res")));
    });

    // Temperature
    document.getElementById("pc-temp-slider")?.addEventListener("input", (e) => applyTemperature(e.target.value));
    document.getElementById("pc-temp-input")?.addEventListener("change", (e) => applyTemperature(e.target.value));

    // Threshold Method & Criterion
    document.getElementById("pc-threshold-method")?.addEventListener("change", (e) => {
      state.thresholdMethod = e.target.value;
      if (state.sweepPoints.length >= 3) {
        const extr = extractThresholdFromSweep(state.sweepPoints, {
          method: state.thresholdMethod,
          criterionCurrentMa: state.criterionCurrentMa
        });
        state.detectedSweepThresholdV = extr.valid ? extr.thresholdVoltageV : null;
      }
      renderAll();
    });

    document.getElementById("pc-criterion-ma")?.addEventListener("change", (e) => {
      state.criterionCurrentMa = clamp(Number(e.target.value), 0.1, 10, state.criterionCurrentMa);
      renderAll();
    });

    // Auto-sweep button
    document.getElementById("pc-btn-sweep")?.addEventListener("click", startSweep);

    // Observations & exports
    document.getElementById("pc-btn-record")?.addEventListener("click", recordObservation);
    document.getElementById("pc-btn-recalc")?.addEventListener("click", () => {
      renderAll();
      if (typeof showToast === "function") showToast("Recalculated OLS linear regression from recorded readings.");
    });
    document.getElementById("pc-btn-clear-obs")?.addEventListener("click", clearObservations);
    document.getElementById("pc-btn-export-csv")?.addEventListener("click", exportCsv);
    document.getElementById("pc-btn-export-pdf")?.addEventListener("click", exportPdf);

    // Direct canvas interaction (Power Switch + Clickable LED Rack)
    benchCanvas?.addEventListener("click", (e) => {
      const rect = benchCanvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * BENCH_W;
      const y = ((e.clientY - rect.top) / rect.height) * BENCH_H;

      const sw = state.canvasHitRegions.powerSwitch;
      if (sw && x >= sw.x && x <= sw.x + sw.w && y >= sw.y && y <= sw.y + sw.h) {
        state.powerOn = !state.powerOn;
        if (!state.powerOn) stopSweep();
        renderAll();
        return;
      }

      for (const item of state.canvasHitRegions.ledTrayItems) {
        if (x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h) {
          applyWavelength(item.wavelengthNm);
          if (typeof showToast === "function") showToast(`Inserted ${item.wavelengthNm} nm LED into test holder.`);
          return;
        }
      }
    });
  }

  // =========================================================================
  // LIFECYCLE
  // =========================================================================
  function startAnimationLoop() {
    if (animFrameId) return;
    let lastTs = 0;
    function tick(ts) {
      const sec = document.getElementById("exp-plancks-constant-section");
      const visible = !document.hidden && sec && !sec.classList.contains("hidden");
      if (visible && ts - lastTs > 55) {
        const dt = lastTs ? Math.min(0.12, (ts - lastTs) / 1000) : 0.055;
        const ma = state.circuitSolution?.valid ? state.circuitSolution.ledCurrentMa : 0;
        if (state.powerOn && ma > 0.015) {
          flowPhase += dt * (0.45 + 1.4 * Math.min(1, Math.log10(1 + ma) / 1.5));
          renderBench();
        }
        lastTs = ts;
      } else if (!visible) {
        lastTs = ts;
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
    stopSweep();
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

    const section = document.getElementById("exp-plancks-constant-section");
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
    setWavelength: applyWavelength,
    setSupplyVoltage: applySupplyVoltage,
    setSeriesResistance: applyResistance,
    setTemperature: applyTemperature,
    recordObservation,
    clearObservations
  };
}
