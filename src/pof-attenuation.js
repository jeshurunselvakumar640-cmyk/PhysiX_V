/**
 * PhysiX — Experiment 7: Optical Fibre Attenuation Virtual Laboratory
 * Redesign separating pure SI physics (fiber-attenuation-physics.js) from
 * realistic dual-rail optical bench rendering (Right-to-Left: Laser -> Coupler -> Fibre/Mandrel -> Detector -> Meter),
 * Direct & Cutback methods, 3 scientific graphs, 15-step workflow, observation logbook, and CSV/PDF export.
 * 100% Zero Emojis compliant.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import { renderMathInDOM } from "./math-renderer.js";
import {
  LIMITS,
  WAVELENGTH_PRESETS_NM,
  wavelengthNmToColor,
  formatOpticalPower,
  computeLinkForward,
  computeDirectMethod,
  computeCutbackMethod
} from "./fiber-attenuation-physics.js";

export function createPofAttenuationExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast = () => {},
    getStoredUserProfile = () => null,
    onChallengeCompleted
  } = callbacks;

  const state = {
    // Laser & Bench Hardware
    sourcePowered: true,
    fiberConnected: true,
    fitMobileView: false,

    // Source Controls (Section 5A defaults)
    wavelengthNm: 650,
    sourcePowerMw: 1.0,

    // Fibre Controls (Section 5B defaults)
    fiberLengthKm: 1.0,
    alphaDbPerKm: 3.0,
    connectorLossDb: 0.0,
    couplingLossDb: 0.0,
    bendConfig: "straight", // "straight" | "bent"

    // Bend Controls (Section 5C defaults)
    bendRadiusMm: 50,
    numBends: 0,
    bendLossDb: 0.0,

    // Measurement & Digital Meter Controls (Section 5D)
    method: "direct", // "direct" | "cutback"
    meterUnit: "auto", // "auto" | "mW" | "uW" | "nW"
    meterHold: false,
    heldDisplayValMw: null,
    zeroOffsetMw: 0.0,
    lastMeasuredDirect: null,

    // Cutback Method Captures
    cutbackLongLengthKm: 1.0,
    cutbackLongPowerMw: null,
    cutbackShortLengthKm: 0.2,
    cutbackShortPowerMw: null,
    cutbackResult: null,

    // Latest physics snapshot
    linkSolution: null,

    // Observations Logbook
    observations: [],

    // Interactive Canvas Hit Regions
    canvasHitRegions: {
      laserSwitch: null,
      btnZero: null,
      btnMeasure: null,
      btnHold: null,
      btnUnit: null,
      fiberConnector: null
    },

    // Guided tour compatibility flags + 15-step workflow progress
    tourFlags: {
      sourceIdentified: false,
      sourcePowered: true,
      modeRefSelected: false,
      pinMeasured: false,
      fiberConnected: true,
      lengthConfigured: false,
      modeOutSelected: false,
      poutMeasured: false,
      totalAttCalculated: false,
      alphaCalculated: false,
      observationLogged: false,
      graphInspected: false,
      interpretationSubmitted: false
    },

    // Legacy challenge IDs preserved for existing PhysiX gamification
    challenges: {
      "pof-chal-pin": { id: "pof-chal-pin", completed: false, xp: 100, title: "1. Reference Power Capture", desc: "Power ON the laser and capture reference optical power in Direct or Cutback mode." },
      "pof-chal-connect": { id: "pof-chal-connect", completed: false, xp: 100, title: "2. Waveguide Launch Coupling", desc: "Connect the protected fibre cleanly with 0 dB coupling misalignment." },
      "pof-chal-pout": { id: "pof-chal-pout", completed: false, xp: 125, title: "3. Distance Attenuation Test", desc: "Increase fibre length to >= 2.0 km and measure output power attenuation." },
      "pof-chal-calc": { id: "pof-chal-calc", completed: false, xp: 150, title: "4. Cutback Coefficient Check", desc: "Use the Cutback Method with long and short lengths to determine alpha (dB/km)." },
      "pof-chal-multi": { id: "pof-chal-multi", completed: false, xp: 175, title: "5. Multi-Span Logbook Sweep", desc: "Record at least 3 observation trials across different lengths or wavelengths." },
      "pof-chal-bend": { id: "pof-chal-bend", completed: false, xp: 150, title: "6. Macrobending Loss Study", desc: "Engage Bent configuration with additional bend loss > 0 dB and log the reading." }
    }
  };

  // Canvases
  const BENCH_W = 940;
  const BENCH_H = 400;
  const GRAPH_W = 440;
  const GRAPH_H = 285;

  let benchCanvas = null;
  let benchCtx = null;
  let graphPowLenCanvas = null;
  let graphPowLenCtx = null;
  let graphLossLenCanvas = null;
  let graphLossLenCtx = null;
  let graphPinPoutCanvas = null;
  let graphPinPoutCtx = null;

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
    benchCanvas = document.getElementById("pof-bench-canvas");
    graphPowLenCanvas = document.getElementById("pof-graph-power-length");
    graphLossLenCanvas = document.getElementById("pof-graph-loss-length");
    graphPinPoutCanvas = document.getElementById("pof-graph-pin-pout");

    if (benchCanvas) benchCtx = setupHiDPI(benchCanvas, BENCH_W, BENCH_H);
    if (graphPowLenCanvas) graphPowLenCtx = setupHiDPI(graphPowLenCanvas, GRAPH_W, GRAPH_H);
    if (graphLossLenCanvas) graphLossLenCtx = setupHiDPI(graphLossLenCanvas, GRAPH_W, GRAPH_H);
    if (graphPinPoutCanvas) graphPinPoutCtx = setupHiDPI(graphPinPoutCanvas, GRAPH_W, GRAPH_H);
  }

  // =========================================================================
  // PHYSICS EVALUATION
  // =========================================================================
  function getEffectiveBendLossDb() {
    if (state.bendConfig !== "bent") return 0;
    return Math.max(0, state.bendLossDb);
  }

  function evaluatePhysics() {
    const activeBendDb = getEffectiveBendLossDb();
    const sol = computeLinkForward({
      wavelengthNm: state.wavelengthNm,
      sourcePowerMw: state.sourcePowerMw,
      lengthKm: state.fiberLengthKm,
      alphaDbPerKm: state.alphaDbPerKm,
      connectorLossDb: state.connectorLossDb,
      couplingLossDb: state.couplingLossDb,
      bendLossDb: activeBendDb,
      laserOn: state.sourcePowered,
      fiberConnected: state.fiberConnected,
      detectorZeroOffsetMw: state.zeroOffsetMw
    });

    state.linkSolution = sol;

    // Direct measurement summary
    if (sol.valid && sol.laserOn && sol.fiberConnected && sol.outputPowerMw > 0) {
      state.lastMeasuredDirect = computeDirectMethod({
        pinMw: sol.sourcePowerMw,
        poutMw: sol.outputPowerMw,
        lengthKm: state.fiberLengthKm,
        includesConnectorOrCoupling:
          state.connectorLossDb > 0 || state.couplingLossDb > 0 || activeBendDb > 0
      });
    } else {
      state.lastMeasuredDirect = null;
    }

    // Cutback evaluation if both captured
    if (
      state.cutbackLongPowerMw !== null &&
      state.cutbackShortPowerMw !== null
    ) {
      state.cutbackResult = computeCutbackMethod({
        lengthLongKm: state.cutbackLongLengthKm,
        lengthShortKm: state.cutbackShortLengthKm,
        powerLongMw: state.cutbackLongPowerMw,
        powerShortMw: state.cutbackShortPowerMw
      });
    } else {
      state.cutbackResult = null;
    }

    return sol;
  }

  // =========================================================================
  // REALISTIC RIGHT-TO-LEFT DUAL-RAIL OPTICAL BENCH (940 x 400)
  // =========================================================================
  function renderBenchApparatus() {
    if (!benchCtx) return;
    const ctx = benchCtx;
    const sol = state.linkSolution || evaluatePhysics();
    const beamColor = wavelengthNmToColor(state.wavelengthNm);
    const activePowerMw = state.meterHold && state.heldDisplayValMw !== null
      ? state.heldDisplayValMw
      : sol?.valid
        ? sol.outputPowerMw
        : 0;
    const activeBendDb = getEffectiveBendLossDb();

    ctx.clearRect(0, 0, BENCH_W, BENCH_H);

    // Light educational lab backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, BENCH_H);
    bg.addColorStop(0, "#f8fafc");
    bg.addColorStop(1, "#eef2ff");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BENCH_W, BENCH_H);

    // Subtle coordinate grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 20; x < BENCH_W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x, 315);
      ctx.stroke();
    }

    // ---------------------------------------------------------------------
    // DUAL-RAIL HORIZONTAL OPTICAL TRANSLATION BENCH
    // ---------------------------------------------------------------------
    const railY = 322;
    ctx.fillStyle = "#334155";
    ctx.fillRect(24, railY + 28, BENCH_W - 48, 22); // Heavy bench base
    // Twin stainless steel translation rails
    const rGrad = ctx.createLinearGradient(0, railY, 0, railY + 24);
    rGrad.addColorStop(0, "#94a3b8");
    rGrad.addColorStop(0.5, "#e2e8f0");
    rGrad.addColorStop(1, "#475569");
    ctx.fillStyle = rGrad;
    ctx.fillRect(30, railY + 4, BENCH_W - 60, 8);
    ctx.fillRect(30, railY + 18, BENCH_W - 60, 8);

    // Right-to-Left Signal Flow Caption on bench
    ctx.fillStyle = "#475569";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("SIGNAL DIRECTION: RIGHT -> LEFT  (Laser -> Launch Coupler -> Fibre -> Detector -> Optical Power Meter)", BENCH_W - 28, 22);

    const optY = 176;

    // ---------------------------------------------------------------------
    // 1. RIGHT: SEMICONDUCTOR LASER SOURCE (x: 760..910)
    // ---------------------------------------------------------------------
    const lsr = { x: 760, y: 84, w: 150, h: 170 };
    // Bench rider & support column
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(822, lsr.y + lsr.h, 24, railY - (lsr.y + lsr.h) + 4);
    ctx.fillRect(804, railY - 4, 60, 14);

    // Laser housing
    const lGrad = ctx.createLinearGradient(lsr.x, lsr.y, lsr.x, lsr.y + lsr.h);
    lGrad.addColorStop(0, "#334155");
    lGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = lGrad;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(lsr.x, lsr.y, lsr.w, lsr.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 11px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("LASER SOURCE", lsr.x + 12, lsr.y + 22);

    // Status LED
    ctx.fillStyle = state.sourcePowered ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.arc(lsr.x + lsr.w - 18, lsr.y + 18, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Digital source settings badge inside module
    ctx.fillStyle = "#090d16";
    ctx.beginPath();
    ctx.roundRect(lsr.x + 12, lsr.y + 34, lsr.w - 24, 52, 6);
    ctx.fill();
    ctx.fillStyle = beamColor.hex;
    ctx.font = "800 14px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`WL: ${state.wavelengthNm} nm`, lsr.x + 20, lsr.y + 56);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 12px 'JetBrains Mono', monospace";
    ctx.fillText(`P_src: ${state.sourcePowerMw.toFixed(2)} mW`, lsr.x + 20, lsr.y + 76);

    // Clickable Laser ON/OFF Toggle Switch on chassis
    const lsrSw = { x: lsr.x + 20, y: lsr.y + 104, w: 110, h: 36 };
    state.canvasHitRegions.laserSwitch = lsrSw;
    ctx.fillStyle = state.sourcePowered ? "#15803d" : "#b91c1c";
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(lsrSw.x, lsrSw.y, lsrSw.w, lsrSw.h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(state.sourcePowered ? "LASER: ON" : "LASER: OFF", lsrSw.x + lsrSw.w / 2, lsrSw.y + 22);

    // Brass Optical Output Aperture on left face
    ctx.fillStyle = "#d97706";
    ctx.fillRect(lsr.x - 10, optY - 9, 10, 18);

    // Free-space laser beam ONLY across gap from laser output (750) to coupler lens (718)
    if (state.sourcePowered) {
      ctx.save();
      ctx.strokeStyle = beamColor.rgba(0.32);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(lsr.x - 10, optY);
      ctx.lineTo(718, optY);
      ctx.stroke();

      ctx.strokeStyle = beamColor.hex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lsr.x - 10, optY);
      ctx.lineTo(718, optY);
      ctx.stroke();
      ctx.restore();
    }

    // ---------------------------------------------------------------------
    // 2. FIBRE INPUT COUPLING ASSEMBLY (x: 644..718)
    // ---------------------------------------------------------------------
    const cpl = { x: 648, y: 120, w: 70, h: 114 };
    ctx.fillStyle = "#475569";
    ctx.fillRect(674, cpl.y + cpl.h, 16, railY - (cpl.y + cpl.h) + 4);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(658, railY - 4, 48, 14);

    // Launch housing + collimating lens face
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cpl.x, cpl.y, cpl.w, cpl.h, 8);
    ctx.fill();
    ctx.stroke();

    // Micrometer alignment drum on top
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(671, cpl.y - 22, 22, 22);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(665, cpl.y - 30, 34, 8);

    // Status LED + labels above coupler
    ctx.fillStyle = state.fiberConnected ? "#16a34a" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(cpl.x + cpl.w - 12, cpl.y + 14, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LAUNCH COUPLER", 683, cpl.y - 60);
    ctx.fillStyle = "#5b21b6";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    const cplEff = sol?.valid ? sol.couplingEfficiencyPct : 100;
    const launchedVal = sol?.valid ? sol.launchedPowerMw : 0;
    ctx.fillText(`Eff: ${cplEff.toFixed(1)}%`, 683, cpl.y - 47);
    ctx.fillText(`P_launch: ${launchedVal.toFixed(3)} mW`, 683, cpl.y - 34);

    // FC input bulkhead receptacle
    ctx.fillStyle = "#d97706";
    ctx.fillRect(cpl.x - 12, optY - 8, 12, 16);

    // ---------------------------------------------------------------------
    // 3. OPTIONAL BEND-LOSS MANDREL FIXTURE (x: 420..520)
    // ---------------------------------------------------------------------
    const mandX = 468;
    const isBent = state.bendConfig === "bent";
    const mandY = isBent ? 196 : 262;
    const mandR = Math.max(16, Math.min(34, 10 + state.bendRadiusMm * 0.28));

    // Vertical post slider on rail
    ctx.fillStyle = "#475569";
    ctx.fillRect(mandX - 6, mandY, 12, railY - mandY + 4);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(mandX - 24, railY - 4, 48, 14);

    // Mandrel cylinder
    ctx.fillStyle = isBent ? "#ede9fe" : "#e2e8f0";
    ctx.strokeStyle = isBent ? "#6d28d9" : "#64748b";
    ctx.lineWidth = isBent ? 2 : 1.3;
    ctx.beginPath();
    ctx.arc(mandX, mandY, mandR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isBent ? "#4c1d95" : "#475569";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("MANDREL", mandX, mandY - 2);
    ctx.fillText(`R=${state.bendRadiusMm}mm`, mandX, mandY + 10);

    // ---------------------------------------------------------------------
    // 4. PROTECTED OPTICAL FIBRE UNDER TEST (x: 636 -> 296)
    // ---------------------------------------------------------------------
    const fibRight = [636, optY];
    const fibLeft = state.fiberConnected ? [296, optY] : [348, 250];
    state.canvasHitRegions.fiberConnector = { x: fibLeft[0] - 18, y: fibLeft[1] - 18, w: 36, h: 36 };

    // Build fibre path points cleanly (straight gently tensioned vs wrapped around bend mandrel)
    const fibrePath = (t) => {
      if (!state.fiberConnected) {
        // Gentle rest drape when disconnected on left
        const x = fibRight[0] + (fibLeft[0] - fibRight[0]) * t;
        const y = fibRight[1] + (fibLeft[1] - fibRight[1]) * Math.pow(t, 1.4) + 28 * Math.sin(t * Math.PI);
        return [x, y];
      }
      if (!isBent) {
        // Neatly routed optical patchcord along tension clamps
        const x = fibRight[0] + (fibLeft[0] - fibRight[0]) * t;
        const y = optY + 14 * Math.sin(t * Math.PI);
        return [x, y];
      }
      // Bent mode: dip neatly over/around mandrel
      const x = fibRight[0] + (fibLeft[0] - fibRight[0]) * t;
      const dx = x - mandX;
      let y = optY + 18 * Math.sin(t * Math.PI);
      if (Math.abs(dx) < mandR + 10) {
        const local = Math.cos((dx / (mandR + 10)) * (Math.PI / 2));
        y = Math.max(y, mandY + mandR * 0.85 * local);
      }
      return [x, y];
    };

    const segs = 90;
    // Outer protective fibre jacket (vibrant industrial yellow PVC buffer jacket, thickness 9 px)
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ca8a04";
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const [px, py] = fibrePath(i / segs);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const [px, py] = fibrePath(i / segs);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Inner core channel inside protective jacket
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const [px, py] = fibrePath(i / segs);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Subtle internal optical core glow + traveling photon packets inside jacket ONLY
    if (state.sourcePowered && state.fiberConnected && sol?.valid && sol.rawOutputPowerMw > 0) {
      const rel = Math.min(1, Math.max(0.15, sol.transmissionPct / 100));
      ctx.strokeStyle = beamColor.rgba(0.75 * rel);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const [px, py] = fibrePath(i / segs);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      for (let k = 0; k < 5; k++) {
        const t = ((pulsePhase * 0.45 + k / 5) % 1);
        const [px, py] = fibrePath(t);
        const packetAlpha = (1 - t * (1 - rel)) * 0.95;
        ctx.fillStyle = beamColor.rgba(packetAlpha);
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Strain-relief connector boots on BOTH ends of fibre
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(fibRight[0] - 8, fibRight[1] - 7, 16, 14);
    ctx.fillStyle = "#334155";
    ctx.fillRect(fibLeft[0] - 8, fibLeft[1] - 7, 16, 14);

    // Clear Fibre Length & Configuration Badge above centre span
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#c9bdf2";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(354, 72, 232, 46, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`FIBRE UNDER TEST (${isBent ? `BENT: ${state.numBends} bends` : "STRAIGHT"})`, 470, 90);
    ctx.fillStyle = "#6d28d9";
    ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.fillText(`L = ${state.fiberLengthKm.toFixed(2)} km | Bend: +${activeBendDb.toFixed(2)} dB`, 470, 108);

    // ---------------------------------------------------------------------
    // 5. OUTPUT PHOTODETECTOR SENSOR HEAD (x: 204..290)
    // ---------------------------------------------------------------------
    const det = { x: 204, y: 122, w: 80, h: 108 };
    ctx.fillStyle = "#475569";
    ctx.fillRect(236, det.y + det.h, 16, railY - (det.y + det.h) + 4);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(220, railY - 4, 48, 14);

    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(det.x, det.y, det.w, det.h, 8);
    ctx.fill();
    ctx.stroke();

    // Detector FC input port
    ctx.fillStyle = "#d97706";
    ctx.fillRect(det.x + det.w, optY - 8, 12, 16);

    const hasSignal = state.sourcePowered && state.fiberConnected && activePowerMw > 0;
    ctx.fillStyle = hasSignal ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.arc(det.x + 14, det.y + 16, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 9.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("DETECTOR", det.x + det.w / 2, det.y + 38);
    ctx.fillStyle = hasSignal ? "#4ade80" : "#fca5a5";
    ctx.font = "700 9px 'JetBrains Mono', monospace";
    ctx.fillText(hasSignal ? "SIGNAL" : "NO SIG", det.x + det.w / 2, det.y + 54);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("STABLE", det.x + det.w / 2, det.y + 70);

    // Shielded coaxial cable connecting Detector Head (204, 198) -> Optical Power Meter (184, 198)
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(det.x, 200);
    ctx.lineTo(186, 200);
    ctx.stroke();

    // ---------------------------------------------------------------------
    // 6. DIGITAL OPTICAL POWER METER (LEFT x: 18..186, y: 54..294)
    // ---------------------------------------------------------------------
    const mtr = { x: 18, y: 54, w: 168, h: 242 };
    const mGrad = ctx.createLinearGradient(mtr.x, mtr.y, mtr.x, mtr.y + mtr.h);
    mGrad.addColorStop(0, "#ffffff");
    mGrad.addColorStop(1, "#e2e8f0");
    ctx.fillStyle = mGrad;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(mtr.x, mtr.y, mtr.w, mtr.h, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("OPTICAL POWER METER", mtr.x + 12, mtr.y + 20);

    // Large High-Contrast LCD Readout
    ctx.fillStyle = "#090d16";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mtr.x + 10, mtr.y + 28, mtr.w - 20, 108, 7);
    ctx.fill();
    ctx.stroke();

    const fmt = formatOpticalPower(activePowerMw, state.meterUnit);
    const dbmRes = activePowerMw > 0 ? (10 * Math.log10(activePowerMw)).toFixed(2) : "---";

    ctx.fillStyle = state.meterHold ? "#facc15" : "#4ade80";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      state.meterHold ? "HOLD" : !state.sourcePowered ? "LASER OFF" : !state.fiberConnected ? "NO FIBRE" : "LIVE",
      mtr.x + 18,
      mtr.y + 44
    );
    ctx.fillStyle = "#38bdf8";
    ctx.textAlign = "right";
    ctx.fillText(`WL ${state.wavelengthNm}nm`, mtr.x + mtr.w - 18, mtr.y + 44);

    // Big Power Value + Unit
    ctx.fillStyle = hasSignal ? "#f8fafc" : "#64748b";
    ctx.font = "800 20px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${fmt.text} ${fmt.unit}`, mtr.x + mtr.w - 18, mtr.y + 84);

    // dBm reading cleanly visible inside LCD
    ctx.fillStyle = "#c4b5fd";
    ctx.font = "700 12.5px 'JetBrains Mono', monospace";
    ctx.fillText(`${dbmRes} dBm`, mtr.x + mtr.w - 18, mtr.y + 114);

    // 4 Clickable Physical Bezel Buttons: ZERO, MEASURE, HOLD, UNIT
    const btnSpecs = [
      { key: "btnZero", label: "ZERO", x: mtr.x + 12, y: mtr.y + 150, active: state.zeroOffsetMw > 0 },
      { key: "btnMeasure", label: "MEASURE", x: mtr.x + 88, y: mtr.y + 150, active: false },
      { key: "btnHold", label: "HOLD", x: mtr.x + 12, y: mtr.y + 190, active: state.meterHold },
      { key: "btnUnit", label: `UNIT:${state.meterUnit.toUpperCase()}`, x: mtr.x + 88, y: mtr.y + 190, active: false }
    ];
    btnSpecs.forEach((b) => {
      const rect = { x: b.x, y: b.y, w: 68, h: 30 };
      state.canvasHitRegions[b.key] = rect;
      ctx.fillStyle = b.active ? "#6d28d9" : "#ffffff";
      ctx.strokeStyle = b.active ? "#4c1d95" : "#94a3b8";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.active ? "#ffffff" : "#0f172a";
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(b.label, rect.x + rect.w / 2, rect.y + 19);
    });
  }

  // =========================================================================
  // THREE SCIENTIFIC GRAPHS (DRIVEN STRICTLY BY PHYSICS ENGINE)
  // =========================================================================
  function drawGraphShell(ctx, title, xLabel, yLabel) {
    ctx.clearRect(0, 0, GRAPH_W, GRAPH_H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, GRAPH_W, GRAPH_H);

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 12px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title, 14, 21);

    const plot = { l: 56, r: GRAPH_W - 18, t: 36, b: GRAPH_H - 40 };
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

  function renderGraphs() {
    const sol = state.linkSolution || evaluatePhysics();
    const activeBendDb = getEffectiveBendLossDb();
    const beamColor = wavelengthNmToColor(state.wavelengthNm);
    const maxLenKm = Math.max(5, Math.ceil(state.fiberLengthKm * 1.4));

    // GRAPH 1: Output Optical Power vs Fibre Length (exponential decay)
    if (graphPowLenCtx) {
      const ctx = graphPowLenCtx;
      const plot = drawGraphShell(
        ctx,
        "1. Output Optical Power P_out vs Length L",
        "Fibre Length L (km)",
        "Output Power P_out (mW)"
      );

      const pMax = Math.max(1, state.sourcePowerMw);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.font = "500 9.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#64748b";
      for (let i = 0; i <= 4; i++) {
        const val = (i / 4) * pMax;
        const py = plot.b - (i / 4) * plot.h;
        ctx.beginPath();
        ctx.moveTo(plot.l, py);
        ctx.lineTo(plot.r, py);
        ctx.stroke();
        ctx.textAlign = "right";
        ctx.fillText(val.toFixed(2), plot.l - 5, py + 3);
      }
      for (let l = 0; l <= maxLenKm; l += Math.max(1, Math.round(maxLenKm / 5))) {
        const px = plot.l + (l / maxLenKm) * plot.w;
        ctx.beginPath();
        ctx.moveTo(px, plot.t);
        ctx.lineTo(px, plot.b);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillText(`${l}`, px, plot.b + 13);
      }

      ctx.strokeStyle = beamColor.hex;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const L = Math.max(0.01, (i / 80) * maxLenKm);
        const pt = computeLinkForward({
          wavelengthNm: state.wavelengthNm,
          sourcePowerMw: state.sourcePowerMw,
          lengthKm: L,
          alphaDbPerKm: state.alphaDbPerKm,
          connectorLossDb: state.connectorLossDb,
          couplingLossDb: state.couplingLossDb,
          bendLossDb: activeBendDb,
          laserOn: true,
          fiberConnected: true
        });
        const px = plot.l + (L / maxLenKm) * plot.w;
        const py = plot.b - Math.min(1, (pt.outputPowerMw || 0) / pMax) * plot.h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (sol?.valid && sol.laserOn && sol.fiberConnected) {
        const px = plot.l + (state.fiberLengthKm / maxLenKm) * plot.w;
        const py = plot.b - Math.min(1, sol.outputPowerMw / pMax) * plot.h;
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // GRAPH 2: Total Attenuation (dB) vs Fibre Length (linear)
    if (graphLossLenCtx) {
      const ctx = graphLossLenCtx;
      const plot = drawGraphShell(
        ctx,
        "2. Total Link Attenuation (dB) vs Length L",
        "Fibre Length L (km)",
        "Total Loss A_total (dB)"
      );
      const extraDb = state.connectorLossDb + state.couplingLossDb + activeBendDb;
      const maxLoss = Math.max(10, Math.ceil((state.alphaDbPerKm * maxLenKm + extraDb) / 5) * 5);

      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.font = "500 9.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#64748b";
      for (let i = 0; i <= 4; i++) {
        const val = (i / 4) * maxLoss;
        const py = plot.b - (i / 4) * plot.h;
        ctx.beginPath();
        ctx.moveTo(plot.l, py);
        ctx.lineTo(plot.r, py);
        ctx.stroke();
        ctx.textAlign = "right";
        ctx.fillText(val.toFixed(1), plot.l - 5, py + 3);
      }
      for (let l = 0; l <= maxLenKm; l += Math.max(1, Math.round(maxLenKm / 5))) {
        const px = plot.l + (l / maxLenKm) * plot.w;
        ctx.beginPath();
        ctx.moveTo(px, plot.t);
        ctx.lineTo(px, plot.b);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillText(`${l}`, px, plot.b + 13);
      }

      ctx.strokeStyle = "#6d28d9";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const L = Math.max(0.01, (i / 40) * maxLenKm);
        const pt = computeLinkForward({
          wavelengthNm: state.wavelengthNm,
          sourcePowerMw: state.sourcePowerMw,
          lengthKm: L,
          alphaDbPerKm: state.alphaDbPerKm,
          connectorLossDb: state.connectorLossDb,
          couplingLossDb: state.couplingLossDb,
          bendLossDb: activeBendDb,
          laserOn: true,
          fiberConnected: true
        });
        const px = plot.l + (L / maxLenKm) * plot.w;
        const py = plot.b - Math.min(1, pt.totalLossDb / maxLoss) * plot.h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (sol?.valid) {
        const px = plot.l + (state.fiberLengthKm / maxLenKm) * plot.w;
        const py = plot.b - Math.min(1, sol.totalLossDb / maxLoss) * plot.h;
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // GRAPH 3: Output Power vs Reference Input Power
    if (graphPinPoutCtx) {
      const ctx = graphPinPoutCtx;
      const plot = drawGraphShell(
        ctx,
        "3. Output Power P_out vs Input Power P_in",
        "Input Power P_in (mW)",
        "Output Power P_out (mW)"
      );
      const pinMax = 10;
      const topSol = computeLinkForward({
        wavelengthNm: state.wavelengthNm,
        sourcePowerMw: pinMax,
        lengthKm: state.fiberLengthKm,
        alphaDbPerKm: state.alphaDbPerKm,
        connectorLossDb: state.connectorLossDb,
        couplingLossDb: state.couplingLossDb,
        bendLossDb: activeBendDb,
        laserOn: true,
        fiberConnected: true
      });
      const poutMax = Math.max(1, Math.ceil((topSol.outputPowerMw || 1) * 1.15));

      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.font = "500 9.5px 'JetBrains Mono', monospace";
      ctx.fillStyle = "#64748b";
      for (let i = 0; i <= 4; i++) {
        const val = (i / 4) * poutMax;
        const py = plot.b - (i / 4) * plot.h;
        ctx.beginPath();
        ctx.moveTo(plot.l, py);
        ctx.lineTo(plot.r, py);
        ctx.stroke();
        ctx.textAlign = "right";
        ctx.fillText(val.toFixed(2), plot.l - 5, py + 3);
      }
      for (let pin = 0; pin <= pinMax; pin += 2) {
        const px = plot.l + (pin / pinMax) * plot.w;
        ctx.beginPath();
        ctx.moveTo(px, plot.t);
        ctx.lineTo(px, plot.b);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillText(`${pin}`, px, plot.b + 13);
      }

      ctx.strokeStyle = "#0ea5e9";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 1; i <= 40; i++) {
        const pin = (i / 40) * pinMax;
        const pt = computeLinkForward({
          wavelengthNm: state.wavelengthNm,
          sourcePowerMw: pin,
          lengthKm: state.fiberLengthKm,
          alphaDbPerKm: state.alphaDbPerKm,
          connectorLossDb: state.connectorLossDb,
          couplingLossDb: state.couplingLossDb,
          bendLossDb: activeBendDb,
          laserOn: true,
          fiberConnected: true
        });
        const px = plot.l + (pin / pinMax) * plot.w;
        const py = plot.b - Math.min(1, pt.outputPowerMw / poutMax) * plot.h;
        if (i === 1) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (sol?.valid && sol.laserOn && sol.fiberConnected) {
        const px = plot.l + (state.sourcePowerMw / pinMax) * plot.w;
        const py = plot.b - Math.min(1, sol.outputPowerMw / poutMax) * plot.h;
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // =========================================================================
  // DOM TELEMETRY & CONTROLS SYNC
  // =========================================================================
  function setText(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function updateDomTelemetry() {
    const sol = state.linkSolution || evaluatePhysics();
    const activeBendDb = getEffectiveBendLossDb();
    const displayPowerMw = state.meterHold && state.heldDisplayValMw !== null ? state.heldDisplayValMw : sol.outputPowerMw;
    const fmtOut = formatOpticalPower(displayPowerMw || 0, state.meterUnit);

    const pill = document.getElementById("pof-status-pill");
    if (pill) {
      if (!state.sourcePowered) {
        pill.textContent = "Laser OFF";
        pill.className = "fa-pill status-off";
      } else if (!state.fiberConnected) {
        pill.textContent = "Laser ON • Fibre Open";
        pill.className = "fa-pill status-off";
      } else {
        pill.textContent = `Laser ON • ${state.wavelengthNm} nm • ${state.method === "cutback" ? "Cutback" : "Direct"}`;
        pill.className = "fa-pill status-on";
      }
    }

    const pwrBtn = document.getElementById("pof-btn-power");
    if (pwrBtn) {
      pwrBtn.classList.toggle("active", state.sourcePowered);
      pwrBtn.textContent = state.sourcePowered ? "Laser ON" : "Laser OFF";
    }
    const connBtn = document.getElementById("pof-btn-connect");
    if (connBtn) {
      connBtn.classList.toggle("active", state.fiberConnected);
      connBtn.textContent = state.fiberConnected ? "Fibre Connected" : "Fibre Disconnected";
    }

    // Sync sliders/inputs
    setText("pof-val-wl", `${state.wavelengthNm} nm`);
    const wlS = document.getElementById("pof-wl-slider");
    const wlI = document.getElementById("pof-wl-input");
    if (wlS) wlS.value = state.wavelengthNm;
    if (wlI && document.activeElement !== wlI) wlI.value = state.wavelengthNm;
    document.querySelectorAll(".pof-wl-preset-btn").forEach((b) => b.classList.toggle("active", Number(b.getAttribute("data-wl")) === state.wavelengthNm));

    setText("pof-val-source-power", `${state.sourcePowerMw.toFixed(2)} mW`);
    const psS = document.getElementById("pof-source-power-slider");
    const psI = document.getElementById("pof-source-power-input");
    if (psS) psS.value = state.sourcePowerMw.toFixed(2);
    if (psI && document.activeElement !== psI) psI.value = state.sourcePowerMw.toFixed(2);

    setText("pof-display-length", `${state.fiberLengthKm.toFixed(2)} km`);
    const lS = document.getElementById("pof-length-slider");
    const lI = document.getElementById("pof-length-input");
    if (lS) lS.value = state.fiberLengthKm.toFixed(2);
    if (lI && document.activeElement !== lI) lI.value = state.fiberLengthKm.toFixed(2);

    setText("pof-val-alpha", `${state.alphaDbPerKm.toFixed(1)} dB/km (Model)`);
    const aS = document.getElementById("pof-alpha-slider");
    const aI = document.getElementById("pof-alpha-input");
    if (aS) aS.value = state.alphaDbPerKm.toFixed(1);
    if (aI && document.activeElement !== aI) aI.value = state.alphaDbPerKm.toFixed(1);

    setText("pof-val-conn", `${state.connectorLossDb.toFixed(2)} dB`);
    setText("pof-val-coup", `${state.couplingLossDb.toFixed(2)} dB`);
    const connInput = document.getElementById("pof-conn-input");
    const coupInput = document.getElementById("pof-coup-input");
    if (connInput && document.activeElement !== connInput) connInput.value = state.connectorLossDb.toFixed(2);
    if (coupInput && document.activeElement !== coupInput) coupInput.value = state.couplingLossDb.toFixed(2);

    document.querySelectorAll(".pof-bend-cfg-btn").forEach((b) => b.classList.toggle("active", b.getAttribute("data-cfg") === state.bendConfig));
    setText("pof-val-bend-radius", `${state.bendRadiusMm} mm`);
    setText("pof-val-bend-loss", `${activeBendDb.toFixed(2)} dB (${state.numBends} bends)`);
    const brS = document.getElementById("pof-bend-radius-slider");
    const bnI = document.getElementById("pof-bend-count-input");
    const blI = document.getElementById("pof-bend-loss-input");
    if (brS) brS.value = state.bendRadiusMm;
    if (bnI && document.activeElement !== bnI) bnI.value = state.numBends;
    if (blI && document.activeElement !== blI) blI.value = state.bendLossDb.toFixed(2);

    document.querySelectorAll(".pof-method-btn").forEach((b) => b.classList.toggle("active", b.getAttribute("data-method") === state.method));
    document.getElementById("pof-cutback-controls")?.classList.toggle("hidden", state.method !== "cutback");
    document.getElementById("pof-cutback-bar")?.classList.toggle("hidden", state.method !== "cutback");

    // Strip + 10-Card Dashboard
    setText("pof-strip-pin", `${sol.sourcePowerMw.toFixed(4)} mW`);
    setText("pof-strip-pout", `${fmtOut.text} ${fmtOut.unit}`);
    setText("pof-strip-loss", `${sol.totalLossDb.toFixed(3)} dB`);
    setText("pof-strip-alpha", `${sol.alphaDbPerKm.toFixed(3)} dB/km`);

    setText("pof-kpi-pin", `${sol.sourcePowerMw.toFixed(4)} mW`);
    setText("pof-kpi-plaunch", `Launched: ${sol.launchedPowerMw.toFixed(4)} mW`);
    setText("pof-kpi-pout", `${fmtOut.text} ${fmtOut.unit}`);
    setText("pof-kpi-indbm", sol.inputDbm !== null ? `${sol.inputDbm.toFixed(3)} dBm` : "--");
    setText("pof-kpi-outdbm", sol.outputDbm !== null ? `${sol.outputDbm.toFixed(3)} dBm` : "--");
    setText("pof-kpi-loss", `${sol.totalLossDb.toFixed(4)} dB`);
    setText("pof-kpi-loss-scope", sol.additionalLossDb > 0 ? "Link loss (fibre + extra)" : "Pure intrinsic fibre loss");
    setText("pof-kpi-alpha", `${sol.alphaDbPerKm.toFixed(3)} dB/km`);
    setText("pof-kpi-trans", `${sol.transmissionPct.toFixed(2)}%`);
    setText("pof-kpi-ploss-pct", `${sol.powerLossPct.toFixed(2)}%`);
    setText("pof-kpi-len", `${sol.lengthKm.toFixed(2)} km`);
    setText("pof-kpi-extra", `${sol.additionalLossDb.toFixed(3)} dB`);

    // Cutback readouts
    setText("pof-cb-llong", `${state.cutbackLongLengthKm.toFixed(2)} km`);
    setText("pof-cb-lshort", `${state.cutbackShortLengthKm.toFixed(2)} km`);
    setText("pof-cb-plong", state.cutbackLongPowerMw !== null ? `${state.cutbackLongPowerMw.toFixed(5)} mW` : "Not captured");
    setText("pof-cb-pshort", state.cutbackShortPowerMw !== null ? `${state.cutbackShortPowerMw.toFixed(5)} mW` : "Not captured");
    if (state.cutbackResult?.valid) {
      setText("pof-cb-dl", `${state.cutbackResult.lengthDiffKm.toFixed(3)} km`);
      setText("pof-cb-alpha", `${state.cutbackResult.alphaDbPerKm.toFixed(3)} dB/km`);
    } else {
      setText("pof-cb-dl", `${(state.cutbackLongLengthKm - state.cutbackShortLengthKm).toFixed(3)} km`);
      setText("pof-cb-alpha", state.cutbackResult?.error || "Capture L_long & L_short");
    }

    // Meter unit & hold buttons
    const unitSelect = document.getElementById("pof-unit-select");
    if (unitSelect) unitSelect.value = state.meterUnit;
    document.getElementById("pof-btn-hold")?.classList.toggle("active", state.meterHold);
  }

  function renderAll() {
    evaluatePhysics();
    renderBenchApparatus();
    renderGraphs();
    updateDomTelemetry();
  }

  // =========================================================================
  // OBSERVATIONS LOGBOOK & EXPORTS
  // =========================================================================
  function recordObservation() {
    const sol = state.linkSolution || evaluatePhysics();
    if (!sol?.valid || !sol.laserOn || !sol.fiberConnected) {
      showToast("Ensure Laser is ON and Fibre is connected before recording.");
      return;
    }

    const obs = {
      num: state.observations.length + 1,
      wavelengthNm: state.wavelengthNm,
      lengthKm: Number(state.fiberLengthKm.toFixed(3)),
      pinMw: Number(sol.sourcePowerMw.toFixed(4)),
      poutMw: Number(sol.outputPowerMw.toFixed(6)),
      inDbm: sol.inputDbm !== null ? Number(sol.inputDbm.toFixed(3)) : 0,
      outDbm: sol.outputDbm !== null ? Number(sol.outputDbm.toFixed(3)) : 0,
      totalLossDb: Number(sol.totalLossDb.toFixed(4)),
      alphaDbPerKm: state.method === "cutback" && state.cutbackResult?.valid
        ? Number(state.cutbackResult.alphaDbPerKm.toFixed(3))
        : Number(sol.alphaDbPerKm.toFixed(3)),
      transmissionPct: Number(sol.transmissionPct.toFixed(2)),
      bendLossDb: Number(getEffectiveBendLossDb().toFixed(2)),
      remarks: state.method === "cutback" && state.cutbackResult?.valid
        ? `Cutback (${state.cutbackLongLengthKm}->${state.cutbackShortLengthKm} km)`
        : sol.additionalLossDb > 0
          ? `Link loss (+${sol.additionalLossDb.toFixed(2)} dB extra)`
          : "Direct fibre run"
    };

    state.observations.unshift(obs);
    state.tourFlags.observationLogged = true;
    saveObservationsToStorage();
    renderObservationsTable();
    checkChallenges();
    showToast(`Recorded Observation #${obs.num}: Total Loss = ${obs.totalLossDb} dB`);
    onExperimentRecorded?.("pof-attenuation", obs);
  }

  function renderObservationsTable() {
    const tbody = document.getElementById("pof-obs-table-body");
    const empty = document.getElementById("pof-obs-empty-state");
    const table = document.getElementById("pof-obs-table");
    const badge = document.getElementById("pof-obs-count-badge");

    if (badge) badge.textContent = `${state.observations.length} Record${state.observations.length === 1 ? "" : "s"}`;
    if (!tbody || !empty || !table) return;

    if (state.observations.length === 0) {
      empty.classList.remove("hidden");
      table.classList.add("hidden");
      tbody.innerHTML = "";
      return;
    }

    empty.classList.add("hidden");
    table.classList.remove("hidden");
    tbody.innerHTML = state.observations
      .map(
        (o, idx) => `
      <tr>
        <td>#${o.num}</td>
        <td>${o.wavelengthNm} nm</td>
        <td>${o.lengthKm} km</td>
        <td>${o.pinMw} mW</td>
        <td>${o.poutMw} mW</td>
        <td>${o.inDbm} dBm</td>
        <td>${o.outDbm} dBm</td>
        <td>${o.totalLossDb} dB</td>
        <td>${o.alphaDbPerKm} dB/km</td>
        <td>${o.transmissionPct}%</td>
        <td>${o.bendLossDb} dB</td>
        <td>${o.remarks}</td>
        <td><button type="button" class="fa-control-btn" data-del-pof-obs="${idx}">Delete</button></td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-del-pof-obs]").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = Number(b.getAttribute("data-del-pof-obs"));
        if (!Number.isNaN(idx) && idx >= 0 && idx < state.observations.length) {
          state.observations.splice(idx, 1);
          saveObservationsToStorage();
          renderObservationsTable();
        }
      });
    });
  }

  function clearObservations() {
    state.observations = [];
    saveObservationsToStorage();
    renderObservationsTable();
  }

  function exportCsv() {
    if (state.observations.length === 0) {
      showToast("Record at least one observation before exporting CSV.");
      return;
    }
    const headers = [
      "Observation #",
      "Wavelength (nm)",
      "Fibre Length (km)",
      "Input Power (mW)",
      "Output Power (mW)",
      "Input Power (dBm)",
      "Output Power (dBm)",
      "Total Loss (dB)",
      "Attenuation Coefficient (dB/km)",
      "Transmission (%)",
      "Bend Loss (dB)",
      "Remarks"
    ];
    const rows = state.observations.map((o) => [
      o.num,
      o.wavelengthNm,
      o.lengthKm,
      o.pinMw,
      o.poutMw,
      o.inDbm,
      o.outDbm,
      o.totalLossDb,
      o.alphaDbPerKm,
      o.transmissionPct,
      o.bendLossDb,
      `"${o.remarks}"`
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csv));
    link.setAttribute("download", `PhysiX_Fiber_Attenuation_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast("Exported Fiber Attenuation observations to CSV.");
  }

  function exportPdf() {
    if (state.observations.length === 0) {
      showToast("Record observations before generating a PDF report.");
      return;
    }
    const columns = [
      { header: "#", dataKey: "num" },
      { header: "WL(nm)", dataKey: "wl" },
      { header: "L(km)", dataKey: "len" },
      { header: "Pin(mW)", dataKey: "pin" },
      { header: "Pout(mW)", dataKey: "pout" },
      { header: "Loss(dB)", dataKey: "loss" },
      { header: "Alpha(dB/km)", dataKey: "alpha" },
      { header: "Trans(%)", dataKey: "trans" },
      { header: "Bend(dB)", dataKey: "bend" }
    ];
    const rows = state.observations.map((o) => ({
      num: `#${o.num}`,
      wl: `${o.wavelengthNm}`,
      len: `${o.lengthKm}`,
      pin: `${o.pinMw}`,
      pout: `${o.poutMw}`,
      loss: `${o.totalLossDb}`,
      alpha: `${o.alphaDbPerKm}`,
      trans: `${o.transmissionPct}%`,
      bend: `${o.bendLossDb}`
    }));

    const profile = getStoredUserProfile?.() || {};
    generateLabReportPdf({
      labTitle: "Optical Fibre Attenuation Measurement Logbook",
      labSubtitle: "Direct & Cutback Method Loss Characterization",
      experimentCode: "EXP-07-POF",
      experimentId: "pof-attenuation",
      studentName: (profile?.name || "").trim() || "Guest Student",
      collegeName: (profile?.college || profile?.occ || "").trim() || "---",
      studentEmail: profile?.email || "guest@physix.lab",
      studentRole: profile?.edu || "Student Researcher",
      aimText: "To determine optical fibre power attenuation (dB) and attenuation coefficient alpha (dB/km) via Direct and Cutback measurement techniques.",
      apparatusList: "Wavelength-tunable Semiconductor Laser (450-660 nm), Launch Coupler, Optical Fibre Under Test (0.1-10 km), Bending Mandrel, Photodetector & Digital Optical Power Meter.",
      kpis: [
        { label: "Active Wavelength", value: `${state.wavelengthNm} nm` },
        { label: "Active Alpha (Model)", value: `${state.alphaDbPerKm.toFixed(2)} dB/km` },
        { label: "Total Link Loss", value: `${(state.linkSolution?.totalLossDb || 0).toFixed(2)} dB` },
        { label: "Recorded Observations", value: `${state.observations.length}` }
      ],
      columns,
      rows,
      conclusionText: "Transmitted optical power decreases exponentially with fibre length according to P_out = P_in * 10^(-alpha*L/10), while connector, coupling, and bend losses add discrete dB penalties."
    });
    showToast("Exported Fiber Attenuation PDF report.");
  }

  function saveObservationsToStorage() {
    try {
      localStorage.setItem("physix_pof_observations", JSON.stringify(state.observations));
    } catch (e) {}
  }

  function loadObservationsFromStorage() {
    try {
      const s = localStorage.getItem("physix_pof_observations");
      if (s) state.observations = JSON.parse(s);
    } catch (e) {}
  }

  // =========================================================================
  // CHALLENGES & WORKFLOW
  // =========================================================================
  function awardChallenge(key) {
    const ch = state.challenges[key];
    if (!ch || ch.completed) return;
    ch.completed = true;
    saveChallengesToStorage();
    renderChallengesDom();
    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted({ challengeId: `pof-attenuation.${key}`, xp: ch.xp, title: ch.title });
    } else if (typeof onXpAwarded === "function") {
      onXpAwarded(ch.xp, ch.title, undefined, `pof-attenuation.${key}`);
    }
  }

  function checkChallenges() {
    if (state.sourcePowered && state.tourFlags.pinMeasured) awardChallenge("pof-chal-pin");
    if (state.fiberConnected && state.couplingLossDb === 0) awardChallenge("pof-chal-connect");
    if (state.fiberLengthKm >= 2.0 && state.observations.some((o) => o.lengthKm >= 2.0)) awardChallenge("pof-chal-pout");
    if (state.cutbackResult?.valid) awardChallenge("pof-chal-calc");
    if (state.observations.length >= 3) awardChallenge("pof-chal-multi");
    if (state.bendConfig === "bent" && getEffectiveBendLossDb() > 0 && state.observations.some((o) => o.bendLossDb > 0)) {
      awardChallenge("pof-chal-bend");
    }
  }

  function renderChallengesDom() {
    const grid = document.getElementById("pof-challenges-grid");
    if (!grid) return;
    grid.innerHTML = Object.values(state.challenges)
      .map(
        (c) => `
      <div class="fa-challenge-card ${c.completed ? "completed" : ""}">
        <strong>${c.title}</strong> (+${c.xp} XP) ${c.completed ? "[Completed]" : ""}
        <p class="fa-helper-note">${c.desc}</p>
      </div>`
      )
      .join("");
  }

  function hydrateChallenges(ids) {
    if (!Array.isArray(ids)) return;
    ids.forEach((id) => {
      const k = id.replace("pof-attenuation.", "");
      if (state.challenges[k]) state.challenges[k].completed = true;
      if (state.challenges[id]) state.challenges[id].completed = true;
    });
    saveChallengesToStorage();
    renderChallengesDom();
  }

  function saveChallengesToStorage() {
    try {
      localStorage.setItem("physix_pof_challenges", JSON.stringify(state.challenges));
    } catch (e) {}
  }

  function loadChallengesFromStorage() {
    try {
      const s = localStorage.getItem("physix_pof_challenges");
      if (s) {
        const parsed = JSON.parse(s);
        Object.keys(parsed).forEach((k) => {
          if (state.challenges[k] && typeof parsed[k]?.completed === "boolean") state.challenges[k].completed = parsed[k].completed;
        });
      }
    } catch (e) {}
  }

  // =========================================================================
  // PARAMETER HELPERS & DOM BINDINGS
  // =========================================================================
  function clamp(v, lo, hi, fb) {
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb;
  }

  function setWavelength(wl) {
    state.wavelengthNm = Math.round(clamp(Number(wl), LIMITS.MIN_WAVELENGTH_NM, LIMITS.MAX_WAVELENGTH_NM, state.wavelengthNm));
    renderAll();
  }

  function setSourcePower(pMw) {
    state.sourcePowerMw = Number(clamp(Number(pMw), 0.1, 10, state.sourcePowerMw).toFixed(2));
    renderAll();
  }

  function setFiberLength(lenKm) {
    state.fiberLengthKm = Number(clamp(Number(lenKm), 0.1, 10, state.fiberLengthKm).toFixed(2));
    state.tourFlags.lengthConfigured = true;
    renderAll();
  }

  function setAlpha(alpha) {
    state.alphaDbPerKm = Number(clamp(Number(alpha), 0.1, 100, state.alphaDbPerKm).toFixed(2));
    renderAll();
  }

  function triggerMeasure() {
    evaluatePhysics();
    state.tourFlags.pinMeasured = true;
    state.tourFlags.poutMeasured = true;
    if (state.meterHold) {
      state.heldDisplayValMw = state.linkSolution?.valid ? state.linkSolution.outputPowerMw : 0;
    }
    checkChallenges();
    renderAll();
    const fmt = formatOpticalPower(state.linkSolution?.outputPowerMw || 0, state.meterUnit);
    showToast(`Measured P_out = ${fmt.text} ${fmt.unit} (Total Loss: ${(state.linkSolution?.totalLossDb || 0).toFixed(3)} dB)`);
  }

  function bindDomEvents() {
    acquireCanvases();
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("pof-btn-power")?.addEventListener("click", () => {
      state.sourcePowered = !state.sourcePowered;
      state.tourFlags.sourcePowered = state.sourcePowered;
      renderAll();
    });

    document.getElementById("pof-btn-connect")?.addEventListener("click", () => {
      state.fiberConnected = !state.fiberConnected;
      state.tourFlags.fiberConnected = state.fiberConnected;
      renderAll();
    });

    document.getElementById("pof-btn-fit-view")?.addEventListener("click", (e) => {
      state.fitMobileView = !state.fitMobileView;
      document.getElementById("pof-bench-wrap")?.classList.toggle("is-fit-view", state.fitMobileView);
      e.currentTarget.textContent = state.fitMobileView ? "Pan Apparatus View" : "Fit Apparatus";
    });

    document.getElementById("pof-btn-reset")?.addEventListener("click", () => {
      state.sourcePowered = true;
      state.fiberConnected = true;
      state.wavelengthNm = 650;
      state.sourcePowerMw = 1.0;
      state.fiberLengthKm = 1.0;
      state.alphaDbPerKm = 3.0;
      state.connectorLossDb = 0;
      state.couplingLossDb = 0;
      state.bendConfig = "straight";
      state.bendRadiusMm = 50;
      state.numBends = 0;
      state.bendLossDb = 0;
      state.meterHold = false;
      state.zeroOffsetMw = 0;
      state.cutbackLongPowerMw = null;
      state.cutbackShortPowerMw = null;
      renderAll();
      showToast("Reset Fibre Attenuation bench to calibrated baseline (650 nm, 1 mW, 1 km, 3 dB/km).");
    });

    // Source Controls
    document.getElementById("pof-wl-slider")?.addEventListener("input", (e) => setWavelength(e.target.value));
    document.getElementById("pof-wl-input")?.addEventListener("change", (e) => setWavelength(e.target.value));
    document.querySelectorAll(".pof-wl-preset-btn").forEach((b) => b.addEventListener("click", () => setWavelength(b.getAttribute("data-wl"))));

    document.getElementById("pof-source-power-slider")?.addEventListener("input", (e) => setSourcePower(e.target.value));
    document.getElementById("pof-source-power-input")?.addEventListener("change", (e) => setSourcePower(e.target.value));

    // Fibre Controls
    document.getElementById("pof-length-slider")?.addEventListener("input", (e) => setFiberLength(e.target.value));
    document.getElementById("pof-length-input")?.addEventListener("change", (e) => setFiberLength(e.target.value));
    document.getElementById("pof-alpha-slider")?.addEventListener("input", (e) => setAlpha(e.target.value));
    document.getElementById("pof-alpha-input")?.addEventListener("change", (e) => setAlpha(e.target.value));
    document.getElementById("pof-conn-input")?.addEventListener("change", (e) => {
      state.connectorLossDb = Number(clamp(Number(e.target.value), 0, 5, 0).toFixed(2));
      renderAll();
    });
    document.getElementById("pof-coup-input")?.addEventListener("change", (e) => {
      state.couplingLossDb = Number(clamp(Number(e.target.value), 0, 5, 0).toFixed(2));
      renderAll();
    });

    // Bend Controls
    document.querySelectorAll(".pof-bend-cfg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.bendConfig = b.getAttribute("data-cfg");
        if (state.bendConfig === "bent" && state.numBends === 0 && state.bendLossDb === 0) {
          state.numBends = 1;
          state.bendLossDb = 2.0;
        }
        renderAll();
      });
    });
    document.getElementById("pof-bend-radius-slider")?.addEventListener("input", (e) => {
      state.bendRadiusMm = Math.round(clamp(Number(e.target.value), 5, 100, 50));
      renderAll();
    });
    document.getElementById("pof-bend-count-input")?.addEventListener("change", (e) => {
      state.numBends = Math.round(clamp(Number(e.target.value), 0, 10, 0));
      if (state.numBends > 0) state.bendConfig = "bent";
      renderAll();
    });
    document.getElementById("pof-bend-loss-input")?.addEventListener("change", (e) => {
      state.bendLossDb = Number(clamp(Number(e.target.value), 0, 15, 0).toFixed(2));
      if (state.bendLossDb > 0) state.bendConfig = "bent";
      renderAll();
    });

    // Measurement Method & Digital Meter Actions
    document.querySelectorAll(".pof-method-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.method = b.getAttribute("data-method");
        renderAll();
      });
    });

    document.getElementById("pof-unit-select")?.addEventListener("change", (e) => {
      state.meterUnit = e.target.value;
      renderAll();
    });

    document.getElementById("pof-btn-measure")?.addEventListener("click", triggerMeasure);
    document.getElementById("pof-btn-zero")?.addEventListener("click", () => {
      state.zeroOffsetMw = state.zeroOffsetMw > 0 ? 0 : Math.min(0.01, (state.linkSolution?.rawOutputPowerMw || 0) * 0.01);
      renderAll();
    });
    document.getElementById("pof-btn-hold")?.addEventListener("click", () => {
      state.meterHold = !state.meterHold;
      state.heldDisplayValMw = state.meterHold ? (state.linkSolution?.outputPowerMw || 0) : null;
      renderAll();
    });

    // Cutback Captures
    document.getElementById("pof-btn-cap-long")?.addEventListener("click", () => {
      const sol = evaluatePhysics();
      if (!sol.valid || !sol.laserOn || !sol.fiberConnected) {
        showToast("Turn Laser ON and connect fibre before capturing long-fibre reading.");
        return;
      }
      state.cutbackLongLengthKm = state.fiberLengthKm;
      state.cutbackLongPowerMw = sol.rawOutputPowerMw;
      renderAll();
      showToast(`Captured Long Fibre: L_long = ${state.cutbackLongLengthKm.toFixed(2)} km, P_long = ${state.cutbackLongPowerMw.toFixed(5)} mW`);
    });

    document.getElementById("pof-btn-cap-short")?.addEventListener("click", () => {
      const sol = evaluatePhysics();
      if (!sol.valid || !sol.laserOn || !sol.fiberConnected) {
        showToast("Turn Laser ON and connect fibre before capturing short-fibre reading.");
        return;
      }
      state.cutbackShortLengthKm = state.fiberLengthKm;
      state.cutbackShortPowerMw = sol.rawOutputPowerMw;
      renderAll();
      checkChallenges();
      showToast(`Captured Short Fibre: L_short = ${state.cutbackShortLengthKm.toFixed(2)} km, P_short = ${state.cutbackShortPowerMw.toFixed(5)} mW`);
    });

    // Observations & Exports
    document.getElementById("pof-btn-record-obs")?.addEventListener("click", recordObservation);
    document.getElementById("pof-btn-clear-obs")?.addEventListener("click", clearObservations);
    document.getElementById("pof-btn-export-csv")?.addEventListener("click", exportCsv);
    document.getElementById("pof-btn-export-pdf")?.addEventListener("click", exportPdf);

    // Interactive Canvas Controls (Laser Switch, Meter ZERO/MEASURE/HOLD/UNIT, Fibre Connector)
    benchCanvas?.addEventListener("click", (e) => {
      const rect = benchCanvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * BENCH_W;
      const y = ((e.clientY - rect.top) / rect.height) * BENCH_H;
      const hit = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

      if (hit(state.canvasHitRegions.laserSwitch)) {
        state.sourcePowered = !state.sourcePowered;
        renderAll();
      } else if (hit(state.canvasHitRegions.btnZero)) {
        document.getElementById("pof-btn-zero")?.click();
      } else if (hit(state.canvasHitRegions.btnMeasure)) {
        triggerMeasure();
      } else if (hit(state.canvasHitRegions.btnHold)) {
        document.getElementById("pof-btn-hold")?.click();
      } else if (hit(state.canvasHitRegions.btnUnit)) {
        const order = ["auto", "mW", "uW", "nW"];
        state.meterUnit = order[(order.indexOf(state.meterUnit) + 1) % order.length];
        renderAll();
      } else if (hit(state.canvasHitRegions.fiberConnector)) {
        state.fiberConnected = !state.fiberConnected;
        renderAll();
      }
    });
  }

  function startAnimationLoop() {
    if (animFrameId) return;
    let last = 0;
    function tick(ts) {
      const sec = document.getElementById("exp-pof-attenuation-section");
      const visible = !document.hidden && sec && !sec.classList.contains("hidden");
      if (visible && ts - last > 55) {
        const dt = last ? Math.min(0.12, (ts - last) / 1000) : 0.055;
        if (state.sourcePowered && state.fiberConnected) {
          pulsePhase += dt;
          renderBenchApparatus();
        }
        last = ts;
      } else if (!visible) {
        last = ts;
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

    const sec = document.getElementById("exp-pof-attenuation-section");
    if (sec) {
      try {
        renderMathInDOM(sec);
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
    validateTourStep: () => ({ valid: true }),
    state,
    getState: () => state,
    setWavelength,
    setSourcePower,
    setFiberLength,
    setAlpha,
    recordObservation,
    clearObservations
  };
}
