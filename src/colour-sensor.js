/**
 * PhysiX • Experiment 3: TCS3200 Colour Sensor Virtual Laboratory
 *
 * Interactive hardware controller connecting:
 *  - Pure scientific physics & colorimetry model (src/colour-sensor-physics.js)
 *  - High-DPI TCS3200 PCB + 8x8 photodiode array + cm optical bench visualization
 *  - Scientific square-wave oscilloscope canvas (Time vs Voltage, T = 1/f)
 *  - Sequential SCAN RGB multiplexing (R -> G -> B -> Clear)
 *  - Calibration, RGB interpretation, observation table, CSV/PDF export, and mastery missions
 */

import { generateLabReportPdf } from "./pdf-export.js";
import {
  PRESET_SWATCHES,
  MYSTERY_SPECIMENS,
  SCALING_TABLE,
  FILTER_PIN_TABLE,
  MODEL_PARAMS,
  hexToRgb,
  getFactoryWhiteReference100Hz,
  simulateSensorChannelFrequencies,
  reconstructRgbFromMeasuredFrequencies,
  formatFrequencyHz,
  formatPeriodUs
} from "./colour-sensor-physics.js";

export function createColourSensorExperiment(callbacks = {}) {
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

  const state = {
    powerSupplyOn: false,
    measurementActive: false,
    supplyVoltageV: 5.0,
    ledArrayActive: true,
    scaling: "20%",          // "2%", "20%", "100%", "0%"
    filterChannel: "clear",  // "red", "green", "blue", "clear"
    distanceCm: 2.0,         // 1.0 to 10.0 cm
    ambientPct: 10,          // 0 to 100%

    // Object selection
    currentSwatchId: "red",
    isCustomMode: false,
    customColorHex: "#f59e0b",
    isMysteryMode: false,
    mysteryId: "m1",

    // Calibration (normalized to 100% scaling equivalent Hz)
    whiteRef100Hz: getFactoryWhiteReference100Hz(),
    isUserCalibrated: false,
    calibDescription: "Factory (2.0 cm, 5V, LED ON)",

    // Sequential scan & single-channel measured values (in Hz)
    isScanning: false,
    measuredChannels: {
      red: { hz: 0, status: "IDLE" },
      green: { hz: 0, status: "IDLE" },
      blue: { hz: 0, status: "IDLE" },
      clear: { hz: 0, status: "IDLE" }
    },
    lastSim: null,
    lastRecon: {
      r: 0,
      g: 0,
      b: 0,
      hex: "#000000",
      detectedColor: "OFFLINE",
      status: "OFFLINE",
      warning: null,
      signalQualityPct: 0
    },

    observations: [],

    challenges: {
      primaryCalib: {
        completed: false,
        xp: 100,
        calibratedSteps: { white: false, red: false, green: false, blue: false }
      },
      mysteryDetective: {
        completed: false,
        xp: 125,
        solved: false
      },
      distanceSweep: {
        completed: false,
        xp: 150,
        zones: { near: false, optimal: false, far: false }
      }
    }
  };

  let benchCanvas = null;
  let benchCtx = null;
  let oscCanvas = null;
  let oscCtx = null;

  const BENCH_LOGICAL_W = 820;
  const BENCH_LOGICAL_H = 400;
  const OSC_LOGICAL_W = 640;
  const OSC_LOGICAL_H = 280;

  let animationFrameId = null;
  let scanTimerId = null;
  let oscPhase = 0;
  let photonTick = 0;
  let eventsBound = false;

  const clickRegions = {
    powerBtn: { x: 48, y: 274, w: 66, h: 28 },
    ledBtn: { x: 124, y: 274, w: 66, h: 28 },
    specimenStage: { x: 400, y: 80, w: 72, h: 170 }
  };

  // Optional crisp hardware click audio (safe if Web Audio unavailable)
  let audioCtx = null;
  function playUiTone(type = "click") {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtx) audioCtx = new AudioCtor();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = type === "power-on" ? 660 : type === "power-off" ? 320 : 520;
      gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.065);
    } catch (_) {}
  }

  function getActiveSample() {
    if (state.isMysteryMode) {
      const m = MYSTERY_SPECIMENS[state.mysteryId] || MYSTERY_SPECIMENS.m1;
      return {
        id: m.id,
        name: m.name,
        label: m.name,
        hex: m.hex,
        rRef: m.rRef,
        gRef: m.gRef,
        bRef: m.bRef,
        domWl: m.domWl,
        isMystery: true
      };
    }

    if (state.isCustomMode) {
      const rgb = hexToRgb(state.customColorHex);
      return {
        id: "custom",
        name: `Custom (${state.customColorHex.toUpperCase()})`,
        label: `Custom (${state.customColorHex.toUpperCase()})`,
        hex: state.customColorHex,
        rRef: rgb.r / 255,
        gRef: rgb.g / 255,
        bRef: rgb.b / 255,
        domWl: 550,
        isMystery: false
      };
    }

    const p = PRESET_SWATCHES[state.currentSwatchId] || PRESET_SWATCHES.red;
    return { ...p, isMystery: false };
  }

  function cancelScanSequence() {
    if (scanTimerId) {
      clearTimeout(scanTimerId);
      scanTimerId = null;
    }
    state.isScanning = false;
  }

  function markOtherChannelsStale(activeChannel) {
    ["red", "green", "blue", "clear"].forEach((ch) => {
      if (ch === activeChannel) return;
      if (state.measuredChannels[ch].status === "ACTIVE" || state.measuredChannels[ch].status === "MEASURED") {
        state.measuredChannels[ch].status = "STALE";
      }
    });
  }

  function recomputeSensorModel({ parameterChanged = false } = {}) {
    const sample = getActiveSample();
    const sim = simulateSensorChannelFrequencies({
      powerOn: state.powerSupplyOn && state.measurementActive,
      supplyVoltageV: state.supplyVoltageV,
      ledOn: state.ledArrayActive,
      scaling: state.scaling,
      filterChannel: state.filterChannel,
      distanceCm: state.distanceCm,
      ambientPct: state.ambientPct,
      sample
    });
    state.lastSim = sim;

    if (!state.powerSupplyOn || state.scaling === "0%") {
      ["red", "green", "blue", "clear"].forEach((ch) => {
        state.measuredChannels[ch] = { hz: 0, status: "OFF" };
      });
    } else if (!state.measurementActive) {
      ["red", "green", "blue", "clear"].forEach((ch) => {
        if (state.measuredChannels[ch].status === "ACTIVE") {
          state.measuredChannels[ch].status = "PAUSED";
        }
      });
    } else {
      if (parameterChanged) {
        markOtherChannelsStale(state.filterChannel);
      }
      state.measuredChannels[state.filterChannel] = {
        hz: sim.activeFrequencyHz,
        status: "ACTIVE"
      };
    }

    const measuredHzObj = {
      red: state.measuredChannels.red.hz,
      green: state.measuredChannels.green.hz,
      blue: state.measuredChannels.blue.hz,
      clear: state.measuredChannels.clear.hz
    };

    // Derive RGB & colour solely from measured channel frequencies
    const recon = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: measuredHzObj,
      scaleFactor: sim.scaleFactor,
      whiteRef100Hz: state.whiteRef100Hz,
      powerOn: sim.operable,
      saturated: sim.saturated
    });

    // Warn when RGB channels haven't been scanned together yet for current settings
    const needsScan =
      sim.operable &&
      !state.isScanning &&
      ["red", "green", "blue"].some((ch) => state.measuredChannels[ch].status === "IDLE" || state.measuredChannels[ch].status === "STALE");

    if (sim.operable && needsScan && !recon.warning) {
      recon.warning = "One or more RGB channels were not scanned under current settings. Click SCAN RGB to measure R, G, B, and Clear sequentially.";
    }

    state.lastRecon = recon;
    evaluateLiveChallenges();
  }

  function runSequentialRgbScan({ onComplete } = {}) {
    if (!state.powerSupplyOn) {
      if (showToast) showToast("Turn ON Main Power before scanning RGB channels.");
      return;
    }
    if (state.scaling === "0%") {
      if (showToast) showToast("Select 2%, 20%, or 100% frequency scaling before scanning.");
      return;
    }

    cancelScanSequence();
    state.measurementActive = true;
    state.isScanning = true;

    const sequence = ["red", "green", "blue", "clear"];
    let idx = 0;

    function stepNext() {
      if (!state.powerSupplyOn || state.scaling === "0%" || !state.measurementActive) {
        cancelScanSequence();
        updateDomHud();
        return;
      }

      const ch = sequence[idx];
      state.filterChannel = ch;
      recomputeSensorModel({ parameterChanged: false });
      if (idx > 0) {
        const prevCh = sequence[idx - 1];
        state.measuredChannels[prevCh].status = "MEASURED";
      }
      updateDomHud();

      idx += 1;
      if (idx < sequence.length) {
        scanTimerId = setTimeout(stepNext, 220);
      } else {
        scanTimerId = setTimeout(() => {
          state.isScanning = false;
          scanTimerId = null;
          recomputeSensorModel({ parameterChanged: false });
          updateDomHud();
          if (typeof onComplete === "function") onComplete();
        }, 200);
      }
    }

    stepNext();
  }

  // ==========================================
  // HIGH-DPI CANVAS DRAWING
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
  }

  function renderBenchCanvas() {
    if (!benchCtx || !benchCanvas) return;
    prepareCanvasDpi(benchCanvas, benchCtx, BENCH_LOGICAL_W, BENCH_LOGICAL_H);

    const ctx = benchCtx;
    const width = BENCH_LOGICAL_W;
    const height = BENCH_LOGICAL_H;
    const sample = getActiveSample();
    const sim = state.lastSim || {};
    const operable = Boolean(sim.operable);
    const isLedOn = operable && state.ledArrayActive;
    const ambFrac = state.ambientPct / 100;

    ctx.clearRect(0, 0, width, height);

    // Subtle workbench brightness reflects ambient illumination level (0-100%)
    const bgShade = Math.round(234 + ambFrac * 20);
    ctx.fillStyle = `rgb(${bgShade - 4}, ${bgShade - 6}, ${Math.min(255, bgShade + 4)})`;
    ctx.fillRect(0, 0, width, height);

    // Engineering grid
    ctx.strokeStyle = "rgba(109, 40, 217, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    // Lab Bench Surface
    const benchY = 262;
    ctx.fillStyle = "#e7e2f8";
    ctx.fillRect(24, benchY, width - 48, height - benchY - 18);
    ctx.strokeStyle = "#c4b5fd";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, benchY, width - 48, height - benchY - 18);

    // Quick Interactive On-Bench Switches (Power & White LEDs)
    const pBtn = clickRegions.powerBtn;
    ctx.fillStyle = state.powerSupplyOn ? "#10b981" : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(pBtn.x, pBtn.y, pBtn.w, pBtn.h, 6);
    ctx.fill();
    ctx.strokeStyle = state.powerSupplyOn ? "#047857" : "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = state.powerSupplyOn ? "#ffffff" : "#0f172a";
    ctx.font = "700 10px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.powerSupplyOn ? "PWR: ON" : "PWR: OFF", pBtn.x + pBtn.w / 2, pBtn.y + 18);

    const lBtn = clickRegions.ledBtn;
    ctx.fillStyle = isLedOn ? "#f59e0b" : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(lBtn.x, lBtn.y, lBtn.w, lBtn.h, 6);
    ctx.fill();
    ctx.strokeStyle = isLedOn ? "#b45309" : "#94a3b8";
    ctx.stroke();
    ctx.fillStyle = isLedOn ? "#ffffff" : "#0f172a";
    ctx.fillText(state.ledArrayActive ? "LED: ON" : "LED: OFF", lBtn.x + lBtn.w / 2, lBtn.y + 18);

    // Centimeter Optical Rail (1.0 cm to 10.0 cm)
    const railX = 240;
    const railW = 510;
    const railY = benchY + 14;
    const railH = 24;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(railX, railY, railW, railH);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(railX, railY, railW, railH);

    // Cm Tick Marks (1 cm to 10 cm)
    const cmStartX = railX + 46;
    const pxPerCm = 46;
    ctx.font = "700 9px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    for (let cm = 1; cm <= 10; cm++) {
      const tx = cmStartX + (cm - 1) * pxPerCm;
      ctx.beginPath();
      ctx.moveTo(tx, railY + railH);
      ctx.lineTo(tx, railY + railH - 10);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.fillText(`${cm}cm`, tx, railY + railH - 12);

      if (cm < 10) {
        const halfX = tx + pxPerCm / 2;
        ctx.beginPath();
        ctx.moveTo(halfX, railY + railH);
        ctx.lineTo(halfX, railY + railH - 5);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 1. TCS3200 BREAKOUT SENSOR MODULE (LEFT-CENTER)
    const sensX = 110;
    const sensY = 74;
    const sensW = 118;
    const sensH = 152;

    // Mounting Pedestal
    ctx.fillStyle = "#64748b";
    ctx.fillRect(sensX + sensW / 2 - 12, sensY + sensH, 24, benchY - (sensY + sensH) + 14);

    // PCB Board
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(sensX, sensY, sensW, sensH, 8);
    ctx.fill();
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header Pins on left edge (VCC, GND, S0, S1, S2, S3, OUT, OE)
    const pinLabels = [
      { name: "VCC", high: state.powerSupplyOn },
      { name: "GND", high: false },
      { name: "S0", high: sim.s0Pin === "HIGH" },
      { name: "S1", high: sim.s1Pin === "HIGH" },
      { name: "S2", high: sim.s2Pin === "HIGH" },
      { name: "S3", high: sim.s3Pin === "HIGH" },
      { name: "OUT", high: operable && Math.sin(oscPhase) > 0 },
      { name: "OE", high: false }
    ];
    pinLabels.forEach((pin, idx) => {
      const py = sensY + 18 + idx * 16;
      ctx.fillStyle = pin.high ? "#22c55e" : "#cbd5e1";
      ctx.beginPath();
      ctx.arc(sensX + 9, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 8px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(pin.name, sensX + 16, py + 3);
    });

    // Silkscreen title
    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("TCS3200", sensX + sensW * 0.62, sensY + 18);

    // Power LED & Output LED indicators on PCB
    ctx.fillStyle = state.powerSupplyOn ? "#22c55e" : "#475569";
    ctx.beginPath();
    ctx.arc(sensX + sensW - 14, sensY + 15, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 7px 'Inter', sans-serif";
    ctx.fillText("PWR", sensX + sensW - 14, sensY + 26);

    const outPulseOn = operable && sim.activeFrequencyHz > 0 && Math.sin(oscPhase) >= 0;
    ctx.fillStyle = outPulseOn ? "#a855f7" : "#475569";
    ctx.beginPath();
    ctx.arc(sensX + sensW - 14, sensY + sensH - 18, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("OUT", sensX + sensW - 14, sensY + sensH - 7);

    // 4 Corner Illumination White LEDs
    const ledPositions = [
      [sensX + 46, sensY + 34],
      [sensX + sensW - 16, sensY + 34],
      [sensX + 46, sensY + sensH - 34],
      [sensX + sensW - 16, sensY + sensH - 34]
    ];

    ledPositions.forEach(([lx, ly]) => {
      ctx.fillStyle = "#334155";
      ctx.fillRect(lx - 5, ly - 5, 10, 10);
      ctx.beginPath();
      ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = isLedOn ? "#ffffff" : "#94a3b8";
      ctx.fill();
      if (isLedOn) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(lx, ly, 8, 0, Math.PI * 2);
        ctx.fillStyle = state.supplyVoltageV === 3.3 ? "rgba(255, 251, 220, 0.35)" : "rgba(255, 255, 255, 0.65)";
        ctx.fill();
        ctx.restore();
      }
    });

    // Central TCS3200 IC Package & 8x8 Photodiode Array Window
    const icW = 46;
    const icH = 54;
    const icX = sensX + 51;
    const icY = sensY + sensH / 2 - icH / 2;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(icX, icY, icW, icH, 4);
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 8x8 Photodiode Matrix inside lens
    const gridX = icX + 7;
    const gridY = icY + 11;
    const cellSize = 4;
    const cellColors = ["red", "green", "blue", "clear"];
    const colorMap = {
      red: "#ef4444",
      green: "#10b981",
      blue: "#3b82f6",
      clear: "#f8fafc"
    };

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const diodeType = cellColors[(r * 2 + c) % 4];
        const isActiveGroup = operable && diodeType === state.filterChannel;
        ctx.fillStyle = colorMap[diodeType];
        ctx.globalAlpha = !operable ? 0.25 : isActiveGroup ? 1.0 : 0.22;
        ctx.fillRect(gridX + c * cellSize, gridY + r * cellSize, cellSize - 0.8, cellSize - 0.8);
      }
    }
    ctx.globalAlpha = 1;

    // 2. TARGET OBJECT STAGE ON CM RAIL (1.0 to 10.0 cm)
    const stageCenterX = cmStartX + (state.distanceCm - 1.0) * pxPerCm;
    const stageW = 46;
    const stageX = stageCenterX - stageW / 2;
    const stageY = 82;
    const stageH = 166;
    clickRegions.specimenStage = { x: stageX - 10, y: stageY, w: stageW + 20, h: stageH };

    // Carrier block on rail
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.roundRect(stageCenterX - 24, benchY + 4, 48, 20, 4);
    ctx.fill();
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(stageCenterX, benchY + 4);
    ctx.lineTo(stageCenterX, benchY + 24);
    ctx.stroke();

    // Holder upright & Coloured Target Sample Card
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(stageX, stageY, stageW, stageH);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(stageX, stageY, stageW, stageH);

    const objX = stageX + 5;
    const objY = stageY + 18;
    const objW = stageW - 10;
    const objH = 130;
    ctx.fillStyle = sample.hex;
    ctx.beginPath();
    ctx.roundRect(objX, objY, objW, objH, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Target label on specimen
    ctx.save();
    ctx.translate(objX + objW / 2, objY + objH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = sample.id === "white" ? "#0f172a" : "#ffffff";
    ctx.font = "800 10.5px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(sample.isMystery ? "MYSTERY" : sample.name.toUpperCase(), 0, 4);
    ctx.restore();

    // 3. OPTICAL ILLUMINATION & REFLECTED RAYS
    const sensorRightX = sensX + sensW;
    const sensorOpticalCy = sensY + sensH / 2;

    if (operable && (isLedOn || state.ambientPct > 0)) {
      ctx.save();
      if (isLedOn) {
        // Incident white beams from LEDs onto target object
        const ledBeamAlpha = state.supplyVoltageV === 3.3 ? 0.32 : 0.48;
        [sensY + 34, sensY + sensH - 34].forEach((ly) => {
          const grad = ctx.createLinearGradient(sensorRightX, ly, objX, ly);
          grad.addColorStop(0, `rgba(255, 255, 255, ${ledBeamAlpha})`);
          grad.addColorStop(1, "rgba(254, 249, 195, 0.08)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sensorRightX, ly - 3);
          ctx.lineTo(objX, ly - 24);
          ctx.lineTo(objX, ly + 24);
          ctx.lineTo(sensorRightX, ly + 3);
          ctx.closePath();
          ctx.fill();
        });
      }

      // Reflected light cone returning into TCS3200 photodiode window
      const rgb = hexToRgb(sample.hex);
      const irr = Math.min(0.65, Math.max(0.08, (sim.irradianceFactor || 0.2) * 0.38));
      const refGrad = ctx.createLinearGradient(objX, sensorOpticalCy, icX + icW, sensorOpticalCy);
      refGrad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${irr})`);
      refGrad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.05)`);
      ctx.fillStyle = refGrad;
      ctx.beginPath();
      ctx.moveTo(objX, objY + 14);
      ctx.lineTo(icX + icW, sensorOpticalCy - 14);
      ctx.lineTo(icX + icW, sensorOpticalCy + 14);
      ctx.lineTo(objX, objY + objH - 14);
      ctx.closePath();
      ctx.fill();

      // Subtle traveling reflected photon dots proportional to irradiance
      photonTick = (photonTick + 0.015) % 1.0;
      const count = isLedOn ? 5 : 2;
      for (let i = 0; i < count; i++) {
        const frac = (photonTick + i / count) % 1.0;
        const px = objX - frac * (objX - (sensorRightX + 4));
        const spreadY = ((i % 3) - 1) * 14 * (1 - frac * 0.6);
        ctx.beginPath();
        ctx.arc(px, sensorOpticalCy + spreadY, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = sample.id === "black" ? "#64748b" : sample.hex;
        ctx.fill();
      }
      ctx.restore();
    }

    // Distance Dimension Arrow
    const dimY = 48;
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sensorRightX, dimY);
    ctx.lineTo(objX, dimY);
    ctx.stroke();
    ctx.setLineDash([]);
    drawArrowHead(ctx, sensorRightX, dimY, "left", "#6d28d9");
    drawArrowHead(ctx, objX, dimY, "right", "#6d28d9");

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`d = ${state.distanceCm.toFixed(1)} cm`, (sensorRightX + objX) / 2, dimY - 8);

    // Selected Filter Pill on Canvas
    const activePin = FILTER_PIN_TABLE[state.filterChannel];
    ctx.fillStyle = "#ede9fe";
    ctx.beginPath();
    ctx.roundRect(24, 18, 220, 24, 999);
    ctx.fill();
    ctx.strokeStyle = "#c4b5fd";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#5b21b6";
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      `FILTER: ${activePin.shortLabel} (S2=${activePin.S2}, S3=${activePin.S3})`,
      36,
      34
    );
  }

  function drawArrowHead(ctx, x, y, dir, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (dir === "left") {
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6, y - 4);
      ctx.lineTo(x + 6, y + 4);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y - 4);
      ctx.lineTo(x - 6, y + 4);
    }
    ctx.closePath();
    ctx.fill();
  }

  function renderOscilloscopeCanvas() {
    if (!oscCtx || !oscCanvas) return;
    prepareCanvasDpi(oscCanvas, oscCtx, OSC_LOGICAL_W, OSC_LOGICAL_H);

    const ctx = oscCtx;
    const width = OSC_LOGICAL_W;
    const height = OSC_LOGICAL_H;
    const sim = state.lastSim || {};

    ctx.clearRect(0, 0, width, height);

    // Clean Instrument Graph Canvas (light lab styling with dark high-contrast grid lines)
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);

    const padL = 56;
    const padR = 20;
    const padT = 32;
    const padB = 42;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Reticle Grid (10 x 6 divisions)
    ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i <= 10; i++) {
      const gx = padL + (i * plotW) / 10;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }
    for (let j = 0; j <= 6; j++) {
      const gy = padT + (j * plotH) / 6;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }

    const vcc = state.supplyVoltageV;
    const vTopY = padT + 22;
    const vBotY = padT + plotH - 22;

    // Y-axis Voltage Labels
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${vcc.toFixed(1)}V`, padL - 8, vTopY + 3);
    ctx.fillText("0.0V", padL - 8, vBotY + 3);

    const freqHz = sim.operable ? sim.activeFrequencyHz : 0;
    const periodUs = freqHz > 0 ? 1e6 / freqHz : null;

    // Choose readable time span across plotW (approx 3.0 cycles of active signal)
    const targetCycles = 3.0;
    const spanUs = periodUs ? targetCycles * periodUs : 300;

    // X-axis Time Labels
    ctx.textAlign = "center";
    for (let i = 0; i <= 5; i++) {
      const tVal = (spanUs * i) / 5;
      const gx = padL + (i * plotW) / 5;
      const label = tVal >= 10000
        ? `${(tVal / 1000).toFixed(1)}ms`
        : tVal < 100 && tVal > 0
          ? `${tVal.toFixed(1)}µs`
          : `${Math.round(tVal)}µs`;
      ctx.fillText(label, gx, padT + plotH + 18);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`Time (X-Axis) • ${(spanUs / 10) >= 1000 ? ((spanUs / 10) / 1000).toFixed(2) + " ms/div" : (spanUs / 10).toFixed(1) + " µs/div"}`, padL + plotW / 2, height - 6);

    // Axis Title (Y)
    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Output Voltage (V)", 0, 0);
    ctx.restore();

    // Square Wave Rendering (rising-edge triggered 50% duty cycle at measured activeFrequencyHz)
    if (sim.operable && freqHz > 0 && periodUs) {
      const periodPx = plotW / targetCycles;
      // Keep PCB OUT LED toggle phase evolving cleanly while oscilloscope stays rising-edge triggered
      oscPhase = (oscPhase + 0.12) % (Math.PI * 2);

      const channelColors = {
        red: "#f87171",
        green: "#34d399",
        blue: "#60a5fa",
        clear: "#c084fc"
      };
      const waveColor = channelColors[state.filterChannel] || "#c084fc";

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, plotW, plotH);
      ctx.clip();

      ctx.strokeStyle = waveColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();

      let curX = padL;
      let isHigh = true;

      while (curX < padL + plotW + periodPx) {
        const halfPx = periodPx / 2;
        const nextX = curX + halfPx;
        const yCur = isHigh ? vTopY : vBotY;
        const yNext = isHigh ? vBotY : vTopY;

        if (curX === padL) ctx.moveTo(curX, yCur);
        else ctx.lineTo(curX, yCur);

        ctx.lineTo(nextX, yCur);
        ctx.lineTo(nextX, yNext);

        isHigh = !isHigh;
        curX = nextX;
      }
      ctx.stroke();

      // Period T bracket indicator on first full visible cycle
      const cycStartX = padL + 14;
      if (cycStartX + periodPx <= padL + plotW) {
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cycStartX, vTopY - 12);
        ctx.lineTo(cycStartX + periodPx, vTopY - 12);
        ctx.stroke();
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 9.5px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`T = ${formatPeriodUs(periodUs)}`, cycStartX + periodPx / 2, vTopY - 17);
      }

      ctx.restore();
    } else {
      // Zero-volt flat line
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(padL, vBotY);
      ctx.lineTo(padL + plotW, vBotY);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("NO ACTIVE OUTPUT SIGNAL (0 Hz)", padL + plotW / 2, padT + plotH / 2);
    }

    // Header Telemetry inside Scope
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 10.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`CH: ${state.filterChannel.toUpperCase()} | V_OH = ${vcc.toFixed(1)}V`, padL, 18);
    ctx.textAlign = "right";
    ctx.fillText(`f = ${formatFrequencyHz(freqHz)} | Duty = ${sim.operable && freqHz > 0 ? "50.0%" : "0.0%"}`, padL + plotW, 18);
  }

  // ==========================================
  // DOM SYNCHRONIZATION
  // ==========================================
  function updateDomHud() {
    const sim = state.lastSim || {};
    const recon = state.lastRecon || {};
    const sample = getActiveSample();
    const operable = Boolean(sim.operable);

    // Header status & controls
    const expPill = document.getElementById("cs-exp-status-pill");
    if (expPill) {
      if (!state.powerSupplyOn) {
        expPill.className = "cs-pill is-off";
        expPill.innerHTML = `<span class="dot"></span><span>POWER OFF</span>`;
      } else if (state.isScanning) {
        expPill.className = "cs-pill is-scanning";
        expPill.innerHTML = `<span class="dot"></span><span>SCANNING RGB</span>`;
      } else if (state.measurementActive && state.scaling !== "0%") {
        expPill.className = "cs-pill is-active";
        expPill.innerHTML = `<span class="dot"></span><span>MEASURING</span>`;
      } else {
        expPill.className = "cs-pill";
        expPill.innerHTML = `<span class="dot"></span><span>IDLE</span>`;
      }
    }

    const hdrPwr = document.getElementById("cs-header-power-pill");
    if (hdrPwr) {
      hdrPwr.textContent = state.powerSupplyOn ? `Power: ON (${state.supplyVoltageV.toFixed(1)}V)` : "Power: OFF";
    }

    const hdrObs = document.getElementById("cs-header-obs-count");
    if (hdrObs) {
      hdrObs.textContent = `${state.observations.length} Observation${state.observations.length === 1 ? "" : "s"}`;
    }

    const btnStartStop = document.getElementById("cs-btn-start-stop");
    if (btnStartStop) {
      const running = state.powerSupplyOn && state.measurementActive;
      btnStartStop.textContent = running ? "Stop" : "Start";
      btnStartStop.classList.toggle("btn-running", running);
      btnStartStop.classList.toggle("btn-primary", !running);
    }

    // Power & LED toggle states
    const pwrLabel = document.getElementById("cs-power-state-label");
    if (pwrLabel) pwrLabel.textContent = state.powerSupplyOn ? `PWR: ON (${state.supplyVoltageV}V)` : "PWR: OFF";

    const btnPower = document.getElementById("cs-btn-power-switch");
    const statePower = document.getElementById("cs-state-power");
    if (btnPower && statePower) {
      btnPower.classList.toggle("active", state.powerSupplyOn);
      btnPower.classList.toggle("power-on", state.powerSupplyOn);
      statePower.textContent = state.powerSupplyOn ? "ON" : "OFF";
    }

    const btnIllum = document.getElementById("cs-btn-illum-switch");
    const stateIllum = document.getElementById("cs-state-illum");
    if (btnIllum && stateIllum) {
      const activeLed = state.ledArrayActive && state.powerSupplyOn;
      btnIllum.classList.toggle("active", activeLed);
      btnIllum.classList.toggle("illum-on", activeLed);
      stateIllum.textContent = state.ledArrayActive ? (state.powerSupplyOn ? "ON" : "ARMED") : "OFF";
    }

    document.querySelectorAll(".cs-vcc-btn").forEach((btn) => {
      const v = parseFloat(btn.getAttribute("data-vcc"));
      btn.classList.toggle("active", Math.abs(v - state.supplyVoltageV) < 0.1);
    });

    // Bench HUD & Sliders
    const benchReadout = document.getElementById("cs-bench-hud-readout");
    if (benchReadout) {
      benchReadout.textContent = `d = ${state.distanceCm.toFixed(1)} cm • Ambient: ${state.ambientPct}%`;
    }

    const distVal = document.getElementById("cs-distance-val");
    if (distVal) distVal.textContent = `${state.distanceCm.toFixed(1)} cm`;
    const sliderDist = document.getElementById("cs-slider-distance");
    if (sliderDist) sliderDist.value = state.distanceCm;

    const ambVal = document.getElementById("cs-ambient-val");
    if (ambVal) ambVal.textContent = `${state.ambientPct}%`;
    const sliderAmb = document.getElementById("cs-slider-ambient");
    if (sliderAmb) sliderAmb.value = state.ambientPct;

    // Swatches
    document.querySelectorAll(".cs-swatch-chip").forEach((chip) => {
      const sw = chip.getAttribute("data-swatch");
      chip.classList.toggle("active", sw === state.currentSwatchId && !state.isCustomMode && !state.isMysteryMode);
    });

    // Pin States S2/S3 & S0/S1
    const pinInfo = FILTER_PIN_TABLE[state.filterChannel] || FILTER_PIN_TABLE.clear;
    const s23El = document.getElementById("cs-s23-pin-state");
    if (s23El) s23El.textContent = `S2=${pinInfo.S2}, S3=${pinInfo.S3}`;

    const scaleInfo = SCALING_TABLE[state.scaling] || SCALING_TABLE["20%"];
    const s01El = document.getElementById("cs-s01-pin-state");
    if (s01El) {
      s01El.textContent = state.powerSupplyOn
        ? `S0=${scaleInfo.S0}, S1=${scaleInfo.S1}`
        : "S0=LOW, S1=LOW (OFF)";
    }

    document.querySelectorAll(".cs-filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-filter") === state.filterChannel);
    });
    document.querySelectorAll(".cs-scale-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-scale") === state.scaling);
    });

    // Scan status badge
    const scanPill = document.getElementById("cs-scan-status-pill");
    if (scanPill) {
      if (!operable) {
        scanPill.className = "cs-pill is-off";
        scanPill.textContent = "Sensor Offline";
      } else if (state.isScanning) {
        scanPill.className = "cs-pill is-scanning";
        scanPill.textContent = `Scanning ${state.filterChannel.toUpperCase()}...`;
      } else {
        const allFresh = ["red", "green", "blue", "clear"].every(
          (c) => state.measuredChannels[c].status === "ACTIVE" || state.measuredChannels[c].status === "MEASURED"
        );
        scanPill.className = allFresh ? "cs-pill is-active" : "cs-pill";
        scanPill.textContent = allFresh ? "4-Channel Scan Latched" : "Single-Channel Mode";
      }
    }

    // 4 Live Measurement Cards (in Hz)
    const maxCardHz = 100000 * (sim.scaleFactor || 0.2);
    ["red", "green", "blue", "clear"].forEach((ch) => {
      const m = state.measuredChannels[ch];
      const cardEl = document.getElementById(`cs-card-ch-${ch}`);
      const freqEl = document.getElementById(`cs-freq-${ch}-hz`);
      const statusEl = document.getElementById(`cs-status-ch-${ch}`);
      const barEl = document.getElementById(`cs-bar-ch-${ch}`);

      if (cardEl) cardEl.classList.toggle("is-selected", operable && state.filterChannel === ch);
      if (freqEl) freqEl.textContent = operable ? formatFrequencyHz(m.hz) : "0 Hz";
      if (statusEl) {
        statusEl.textContent = m.status;
        statusEl.className = "cs-ch-status";
        if (m.status === "ACTIVE") statusEl.classList.add("state-active");
        else if (m.status === "MEASURED") statusEl.classList.add("state-latched");
        else if (m.status === "STALE") statusEl.classList.add("state-stale");
      }
      if (barEl) {
        const pct = operable && maxCardHz > 0 ? Math.min(100, Math.round((m.hz / maxCardHz) * 100)) : 0;
        barEl.style.width = `${pct}%`;
      }
    });

    // RGB Result Card
    const targetPreview = document.getElementById("cs-preview-target");
    const targetNameEl = document.getElementById("cs-target-name-label");
    if (targetPreview) targetPreview.style.backgroundColor = sample.hex;
    if (targetNameEl) targetNameEl.textContent = sample.isMystery ? "Mystery Specimen (?)" : sample.name;

    const reconPreview = document.getElementById("cs-preview-recon");
    if (reconPreview) reconPreview.style.backgroundColor = operable ? recon.hex : "#000000";

    const detectedNameEl = document.getElementById("cs-detected-color-name");
    if (detectedNameEl) detectedNameEl.textContent = recon.detectedColor || "OFFLINE";

    const rEl = document.getElementById("cs-val-r");
    const gEl = document.getElementById("cs-val-g");
    const bEl = document.getElementById("cs-val-b");
    if (rEl) rEl.textContent = `${recon.r ?? 0}`;
    if (gEl) gEl.textContent = `${recon.g ?? 0}`;
    if (bEl) bEl.textContent = `${recon.b ?? 0}`;
    const cEl = document.getElementById("cs-val-c");
    const clearReference = Number(state.whiteRef100Hz?.clear);
    const clearScaleFactor = Number(sim.scaleFactor);
    const calibratedClear = operable && clearReference > 0 && clearScaleFactor > 0
      ? Math.round(Math.max(0, Math.min(1, (state.measuredChannels.clear.hz / clearScaleFactor) / clearReference)) * 255)
      : 0;
    if (cEl) cEl.textContent = `${calibratedClear}`;

    const hudColor = document.getElementById("cs-hud-color");
    if (hudColor) hudColor.textContent = (recon.hex || "#000000").toUpperCase();

    const calibEl = document.getElementById("cs-calib-status");
    if (calibEl) calibEl.textContent = state.calibDescription;

    const sigQualEl = document.getElementById("cs-hud-fidelity");
    if (sigQualEl) sigQualEl.textContent = operable ? `${recon.signalQualityPct}%` : "0%";

    const hudDist = document.getElementById("cs-hud-dist");
    if (hudDist) hudDist.textContent = `${state.distanceCm.toFixed(1)} cm`;

    const hudFreq = document.getElementById("cs-hud-freq");
    if (hudFreq) hudFreq.textContent = operable ? formatFrequencyHz(sim.activeFrequencyHz) : "0 Hz";

    const matchBadge = document.getElementById("cs-match-badge");
    if (matchBadge) {
      if (!operable) {
        matchBadge.className = "cs-status-pill pill-offline";
        matchBadge.textContent = state.powerSupplyOn ? "Power Down (0%)" : "Power Supply OFF";
      } else if (recon.status === "LOW ILLUMINATION" || recon.status === "INSUFFICIENT LIGHT" || recon.status === "SATURATED") {
        matchBadge.className = "cs-status-pill pill-warning";
        matchBadge.textContent = recon.status;
      } else {
        matchBadge.className = "cs-status-pill pill-success";
        matchBadge.textContent = "Detection Active";
      }
    }

    const warnEl = document.getElementById("cs-detection-warning");
    if (warnEl) {
      if (recon.warning && operable) {
        warnEl.textContent = recon.warning;
        warnEl.classList.remove("hidden");
      } else {
        warnEl.classList.add("hidden");
      }
    }

    // Oscilloscope & Section 9 Telemetry Outputs Table
    const oscBadge = document.getElementById("cs-osc-channel-badge");
    if (oscBadge) oscBadge.textContent = `OUT Pin • ${pinInfo.label} (S2=${pinInfo.S2}, S3=${pinInfo.S3})`;

    const oscFreq = document.getElementById("cs-osc-freq");
    const oscPeriod = document.getElementById("cs-osc-period");
    const oscDuty = document.getElementById("cs-osc-duty");
    const activeHz = operable ? sim.activeFrequencyHz : 0;
    const periodTxt = formatPeriodUs(sim.periodUs);
    const dutyTxt = operable && activeHz > 0 ? `${sim.dutyCyclePct.toFixed(1)}%` : "0.0%";

    if (oscFreq) oscFreq.textContent = formatFrequencyHz(activeHz);
    if (oscPeriod) oscPeriod.textContent = periodTxt;
    if (oscDuty) oscDuty.textContent = dutyTxt;

    const setElText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setElText("cs-out-f-red", operable ? formatFrequencyHz(state.measuredChannels.red.hz) : "0 Hz");
    setElText("cs-out-f-green", operable ? formatFrequencyHz(state.measuredChannels.green.hz) : "0 Hz");
    setElText("cs-out-f-blue", operable ? formatFrequencyHz(state.measuredChannels.blue.hz) : "0 Hz");
    setElText("cs-out-f-clear", operable ? formatFrequencyHz(state.measuredChannels.clear.hz) : "0 Hz");
    setElText("cs-out-period", periodTxt);
    setElText("cs-out-duty", dutyTxt);
    setElText("cs-out-rgb", `${recon.r ?? 0}, ${recon.g ?? 0}, ${recon.b ?? 0}`);
    setElText("cs-out-color", recon.detectedColor || "OFFLINE");
    setElText("cs-out-power", state.powerSupplyOn ? "ON" : "OFF");

    updateProcedureRibbonDom();
    updateObservationStats();
  }

  function updateProcedureRibbonDom() {
    const s1 = document.getElementById("cs-step-indicator-1");
    const s2 = document.getElementById("cs-step-indicator-2");
    const s3 = document.getElementById("cs-step-indicator-3");
    const s4 = document.getElementById("cs-step-indicator-4");
    const s5 = document.getElementById("cs-step-indicator-5");

    if (s1) s1.className = state.powerSupplyOn ? "cs-proc-step step-done" : "cs-proc-step step-current";
    if (s2) s2.className = state.powerSupplyOn && (state.ledArrayActive || state.ambientPct > 0) ? "cs-proc-step step-done" : state.powerSupplyOn ? "cs-proc-step step-current" : "cs-proc-step";
    if (s3) s3.className = state.powerSupplyOn && state.scaling !== "0%" ? "cs-proc-step step-done" : "cs-proc-step";
    if (s4) s4.className = state.powerSupplyOn && ["red", "green", "blue", "clear"].some((c) => state.measuredChannels[c].status === "MEASURED") ? "cs-proc-step step-done" : state.powerSupplyOn ? "cs-proc-step step-current" : "cs-proc-step";
    if (s5) s5.className = state.observations.length > 0 ? "cs-proc-step step-done" : "cs-proc-step";
  }

  // ==========================================
  // CALIBRATION ACTIONS
  // ==========================================
  function calibrateWhiteReference() {
    if (!state.powerSupplyOn || state.scaling === "0%") {
      if (showToast) showToast("Power ON sensor and select scaling before calibrating White balance.");
      return;
    }

    const doCalibrate = () => {
      const sim = state.lastSim;
      if (!sim || !sim.operable || sim.scaleFactor <= 0) return;
      if (sim.saturated) {
        if (showToast) showToast("Cannot calibrate white balance while sensor output is saturated. Increase distance or reduce ambient light.");
        return;
      }
      const r100 = state.measuredChannels.red.hz / sim.scaleFactor;
      const g100 = state.measuredChannels.green.hz / sim.scaleFactor;
      const b100 = state.measuredChannels.blue.hz / sim.scaleFactor;
      const c100 = state.measuredChannels.clear.hz / sim.scaleFactor;

      if (r100 < 500 || g100 < 500 || b100 < 500) {
        if (showToast) showToast("Reflected signal too weak to calibrate white balance. Ensure a White Reference card and illumination are active.");
        return;
      }

      const maxCh = Math.max(r100, g100, b100);
      const minCh = Math.min(r100, g100, b100);
      if (maxCh / minCh > 1.8) {
        if (showToast) showToast("Calibration aborted: measured R/G/B spectrum is strongly chromatic. Mount a neutral White Reference card first.");
        return;
      }

      state.whiteRef100Hz = { red: r100, green: g100, blue: b100, clear: c100 };
      state.isUserCalibrated = true;
      state.calibDescription = `User White-Balanced (${state.distanceCm.toFixed(1)} cm, ${state.ambientPct}% Amb)`;
      recomputeSensorModel({ parameterChanged: false });
      updateDomHud();
      if (showToast) showToast("White balance calibrated from measured R/G/B channel responses.");
    };

    runSequentialRgbScan({ onComplete: doCalibrate });
  }

  function resetCalibration() {
    state.whiteRef100Hz = getFactoryWhiteReference100Hz();
    state.isUserCalibrated = false;
    state.calibDescription = "Factory (2.0 cm, 5V, LED ON)";
    recomputeSensorModel({ parameterChanged: false });
    updateDomHud();
    if (showToast) showToast("Restored factory white calibration reference.");
  }

  // ==========================================
  // OBSERVATIONS LOGBOOK & DATA EXPORT
  // ==========================================
  function recordObservation() {
    if (!state.powerSupplyOn || state.scaling === "0%") {
      if (showToast) showToast("Switch ON Main Power and set scaling (2%, 20%, or 100%) before adding an observation.");
      return;
    }

    const sample = getActiveSample();
    const recon = state.lastRecon;
    const fR = Math.round(state.measuredChannels.red.hz);
    const fG = Math.round(state.measuredChannels.green.hz);
    const fB = Math.round(state.measuredChannels.blue.hz);
    const fC = Math.round(state.measuredChannels.clear.hz);

    const reading = {
      id: state.observations.length + 1,
      swatchName: sample.isMystery ? "Mystery Specimen" : sample.name,
      swatchHex: sample.hex,
      distanceCm: Number(state.distanceCm.toFixed(1)),
      ambientPct: state.ambientPct,
      filterChannel: state.filterChannel.toUpperCase(),
      pinSetting: `${FILTER_PIN_TABLE[state.filterChannel].S2},${FILTER_PIN_TABLE[state.filterChannel].S3}`,
      scaling: state.scaling,
      freqHz: Math.round(state.lastSim?.activeFrequencyHz || 0),
      freqRedHz: fR,
      freqGreenHz: fG,
      freqBlueHz: fB,
      freqClearHz: fC,
      r: recon.r,
      g: recon.g,
      b: recon.b,
      reconHex: recon.hex,
      detectedColor: recon.detectedColor,
      signalQualityPct: recon.signalQualityPct,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    };

    state.observations.push(reading);
    renderObservationsTable();

    // Update Distance Sweep Challenge (1–10 cm zones)
    if (state.distanceCm <= 2.5) state.challenges.distanceSweep.zones.near = true;
    else if (state.distanceCm >= 3.0 && state.distanceCm <= 5.0) state.challenges.distanceSweep.zones.optimal = true;
    else if (state.distanceCm >= 7.0) state.challenges.distanceSweep.zones.far = true;
    evaluateDistanceSweepChallenge();

    if (onExperimentRecorded) {
      onExperimentRecorded("colour-sensor", {
        experimentName: "Study of Colour Sensor (TCS3200)",
        completed: true,
        score: recon.signalQualityPct,
        xpEarned: 20
      });
    }

    if (showToast) showToast(`Added Observation #${reading.id}: ${reading.swatchName} → ${reading.detectedColor}`);
  }

  function renderObservationsTable() {
    const emptyState = document.getElementById("cs-obs-empty");
    const table = document.getElementById("cs-obs-table");
    const tbody = document.getElementById("cs-obs-tbody");
    const countBadge = document.getElementById("cs-obs-count-badge");

    if (countBadge) {
      countBadge.textContent = `${state.observations.length} Reading${state.observations.length === 1 ? "" : "s"}`;
    }
    const hdrObs = document.getElementById("cs-header-obs-count");
    if (hdrObs) {
      hdrObs.textContent = `${state.observations.length} Observation${state.observations.length === 1 ? "" : "s"}`;
    }

    if (!tbody) return;

    if (state.observations.length === 0) {
      emptyState?.classList.remove("hidden");
      table?.classList.add("hidden");
      tbody.innerHTML = "";
      updateObservationStats();
      return;
    }

    emptyState?.classList.add("hidden");
    table?.classList.remove("hidden");

    tbody.innerHTML = state.observations
      .map(
        (obs, idx) => `
        <tr>
          <td><strong>#${obs.id}</strong></td>
          <td>
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span style="display:inline-block; width:12px; height:12px; border-radius:3px; background:${obs.swatchHex}; border:1px solid rgba(15,23,42,0.2);"></span>
              <span>${obs.swatchName}</span>
            </span>
          </td>
          <td>${obs.distanceCm.toFixed(1)} cm</td>
          <td>${obs.ambientPct}%</td>
          <td><span class="cs-badge-filter">${obs.filterChannel}</span></td>
          <td>${obs.scaling}</td>
          <td>${obs.freqRedHz.toLocaleString("en-US")}</td>
          <td>${obs.freqGreenHz.toLocaleString("en-US")}</td>
          <td>${obs.freqBlueHz.toLocaleString("en-US")}</td>
          <td>${obs.freqClearHz.toLocaleString("en-US")}</td>
          <td><code>(${obs.r}, ${obs.g}, ${obs.b})</code></td>
          <td><strong>${obs.detectedColor}</strong></td>
          <td style="text-align:center;">
            <button type="button" class="btn-delete-obs cs-btn-delete-obs" data-del-cs-obs="${idx}" title="Delete Observation #${obs.id}">Delete</button>
          </td>
        </tr>
      `
      )
      .join("");

    if (!tbody._deleteListenerAttached) {
      tbody._deleteListenerAttached = true;
      tbody.addEventListener("click", (e) => {
        const delBtn = e.target.closest("[data-del-cs-obs]");
        if (!delBtn) return;
        const idx = parseInt(delBtn.getAttribute("data-del-cs-obs"), 10);
        if (!isNaN(idx) && idx >= 0 && idx < state.observations.length) {
          const deleted = state.observations.splice(idx, 1)[0];
          state.observations.forEach((o, i) => { o.id = i + 1; });
          renderObservationsTable();
          if (showToast) showToast(`Deleted Observation #${deleted.id}.`);
        }
      });
    }

    updateObservationStats();
  }

  function updateObservationStats() {
    const meanFidEl = document.getElementById("cs-mean-fidelity");
    const meanFreqEl = document.getElementById("cs-mean-freq");
    const totalSwatchesEl = document.getElementById("cs-total-swatches");

    if (state.observations.length === 0) {
      if (meanFidEl) meanFidEl.textContent = "--";
      if (meanFreqEl) meanFreqEl.textContent = "--";
      if (totalSwatchesEl) totalSwatchesEl.textContent = "0";
      return;
    }

    const totalQual = state.observations.reduce((acc, o) => acc + o.signalQualityPct, 0);
    const meanQual = Math.round(totalQual / state.observations.length);
    const totalFreq = state.observations.reduce((acc, o) => acc + o.freqHz, 0);
    const meanFreq = Math.round(totalFreq / state.observations.length);
    const uniqueSwatches = new Set(state.observations.map((o) => o.swatchName)).size;

    if (meanFidEl) meanFidEl.textContent = `${meanQual}%`;
    if (meanFreqEl) meanFreqEl.textContent = formatFrequencyHz(meanFreq);
    if (totalSwatchesEl) totalSwatchesEl.textContent = `${uniqueSwatches}`;
  }

  function clearObservations() {
    if (state.observations.length === 0) {
      if (showToast) showToast("No observations to clear.");
      return;
    }
    const ok = typeof window !== "undefined" && typeof window.confirm === "function"
      ? window.confirm("Clear all recorded TCS3200 experimental observations?")
      : true;
    if (!ok) return;

    state.observations = [];
    renderObservationsTable();
    updateDomHud();
    if (showToast) showToast("All Colour Sensor observations cleared.");
  }

  function exportObservationsCsv() {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      if (openLoginModal) {
        openLoginModal("Exporting Colour Sensor observations to CSV requires account sign-in.");
      } else if (showToast) {
        showToast("Please sign in to export observations to CSV.");
      }
      return;
    }

    if (state.observations.length === 0) {
      if (showToast) showToast("No observations to export.");
      return;
    }

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Obs_No,Object_Colour,Distance_cm,Ambient_Pct,Filter,Scaling,Red_Hz,Green_Hz,Blue_Hz,Clear_Hz,RGB_0_255,Detected_Colour,Timestamp\n";

    state.observations.forEach((o) => {
      csvContent += `${o.id},"${o.swatchName}",${o.distanceCm},${o.ambientPct},${o.filterChannel},${o.scaling},${o.freqRedHz},${o.freqGreenHz},${o.freqBlueHz},${o.freqClearHz},"${o.r}; ${o.g}; ${o.b}","${o.detectedColor}","${o.timestamp}"\n`;
    });

    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `PhysiX_TCS3200_Observations_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    if (showToast) showToast("Exported TCS3200 observation dataset to CSV.");
  }

  function exportObservationsPdf() {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      if (openLoginModal) {
        openLoginModal("Generating official Colour Sensor PDF lab reports requires account sign-in.");
      } else if (showToast) {
        showToast("Please sign in to download PDF reports.");
      }
      return;
    }

    if (state.observations.length === 0) {
      if (showToast) showToast("Record at least one observation before exporting PDF.");
      return;
    }

    const profile = getStoredUserProfile ? getStoredUserProfile() : {};
    const studentName = (profile?.name || "").trim() || "Guest Student";
    const collegeName = (profile?.college || profile?.occ || "").trim() || "---";
    const studentEmail = profile?.email || (getActiveUserId && getActiveUserId() !== "guest" && String(getActiveUserId()).includes("@") ? `${getActiveUserId()}` : "guest@physix.lab");
    const studentRole = profile?.edu || "Engineering Student";

    const totalQual = state.observations.reduce((acc, o) => acc + o.signalQualityPct, 0);
    const meanQual = Math.round(totalQual / state.observations.length);
    const meanFreq = Math.round(state.observations.reduce((acc, o) => acc + o.freqHz, 0) / state.observations.length);
    const uniqueSwatches = new Set(state.observations.map((o) => o.swatchName)).size;

    const columns = ["Obs #", "Object Colour", "Dist (cm)", "Amb (%)", "Filter", "Scale", "R / G / B / Clear (Hz)", "RGB", "Detected"];
    const rows = state.observations.map((o) => [
      `#${o.id}`,
      o.swatchName,
      `${o.distanceCm.toFixed(1)} cm`,
      `${o.ambientPct}%`,
      o.filterChannel,
      o.scaling,
      `${o.freqRedHz} / ${o.freqGreenHz} / ${o.freqBlueHz} / ${o.freqClearHz}`,
      `(${o.r}, ${o.g}, ${o.b})`,
      o.detectedColor
    ]);

    try {
      generateLabReportPdf({
        labTitle: "TCS3200 Colour Sensor Laboratory Logbook",
        labSubtitle: "Programmable Light-to-Frequency Conversion, S0-S3 Multiplexing & RGB Colorimetry",
        experimentCode: "EXP-03",
        studentName,
        collegeName,
        studentEmail,
        studentRole,
        summaryMetrics: [
          { label: "Total Observations", value: `${state.observations.length}`, color: [109, 40, 217] },
          { label: "Mean Signal Quality", value: `${meanQual}%`, color: [16, 185, 129] },
          { label: "Mean Frequency", value: formatFrequencyHz(meanFreq), color: [2, 132, 199] },
          { label: "Unique Objects", value: `${uniqueSwatches}`, color: [124, 58, 237] }
        ],
        columns,
        rows,
        filename: `PhysiX_TCS3200_Report_${Date.now()}.pdf`,
        orientation: "landscape"
      });
      if (showToast) showToast("Exported official TCS3200 PDF report.");
    } catch (err) {
      console.error("TCS3200 PDF export failed:", err);
      if (showToast) showToast("Failed to generate PDF report.");
    }
  }

  // ==========================================
  // MASTERY CHALLENGES (PRESERVED XP & BADGES)
  // ==========================================
  function evaluateLiveChallenges() {
    if (isUserAuthenticated && !isUserAuthenticated()) return;
    if (!state.powerSupplyOn || !state.measurementActive || state.scaling === "0%") return;

    if (!state.challenges.primaryCalib.completed && !state.isCustomMode && !state.isMysteryMode) {
      const recon = state.lastRecon;
      const allRgbFresh = ["red", "green", "blue"].every(
        (c) => state.measuredChannels[c].status === "ACTIVE" || state.measuredChannels[c].status === "MEASURED"
      );
      if (allRgbFresh) {
        if (state.currentSwatchId === "white" && recon.detectedColor === "WHITE") {
          state.challenges.primaryCalib.calibratedSteps.white = true;
        } else if (state.currentSwatchId === "red" && recon.detectedColor === "RED") {
          state.challenges.primaryCalib.calibratedSteps.red = true;
        } else if (state.currentSwatchId === "green" && recon.detectedColor === "GREEN") {
          state.challenges.primaryCalib.calibratedSteps.green = true;
        } else if (state.currentSwatchId === "blue" && recon.detectedColor === "BLUE") {
          state.challenges.primaryCalib.calibratedSteps.blue = true;
        }
      }

      const st = state.challenges.primaryCalib.calibratedSteps;
      const count = (st.white ? 1 : 0) + (st.red ? 1 : 0) + (st.green ? 1 : 0) + (st.blue ? 1 : 0);
      const tag1 = document.getElementById("cs-ch-tag-1");
      if (tag1) tag1.textContent = `${count} / 4 Calibrated`;

      if (count === 4) {
        state.challenges.primaryCalib.completed = true;
        saveChallengesToStorage();
        if (onChallengeCompleted) {
          onChallengeCompleted({
            challengeId: "colour-sensor.primaryCalib",
            xp: 100,
            badgeId: "badge-cs-tristimulus",
            badgeTitle: "Tristimulus Virtuoso (Primary RGB Calibration)",
            title: "Colour Sensor: Primary Triplet Calibration Complete"
          });
        } else {
          if (onXpAwarded) onXpAwarded(100, "Colour Sensor: Primary Triplet Calibration Complete", undefined, "colour-sensor.primaryCalib");
          if (unlockBadge) unlockBadge("badge-cs-tristimulus", "Tristimulus Virtuoso (Primary RGB Calibration)");
        }
        updateChallengeCounters();
      }
    }
  }

  function submitMysteryGuess(selectedGuessId) {
    if (isUserAuthenticated && !isUserAuthenticated()) {
      if (openLoginModal) openLoginModal("Sign in to solve the Mystery Chemical Detective challenge and earn XP!");
      return;
    }
    if (state.challenges.mysteryDetective.completed) {
      if (showToast) showToast("Mystery Detective mission already solved!");
      return;
    }

    if (selectedGuessId === state.mysteryId) {
      state.challenges.mysteryDetective.completed = true;
      state.challenges.mysteryDetective.solved = true;
      saveChallengesToStorage();

      if (onChallengeCompleted) {
        onChallengeCompleted({
          challengeId: "colour-sensor.mysteryDetective",
          xp: 125,
          badgeId: "badge-cs-mystery-detective",
          badgeTitle: "Spectroscopic Detective (Mystery Compound Unmasked)",
          title: "Colour Sensor: Mystery Pigment Identified"
        });
      } else {
        if (onXpAwarded) onXpAwarded(125, "Colour Sensor: Mystery Pigment Identified", undefined, "colour-sensor.mysteryDetective");
        if (unlockBadge) unlockBadge("badge-cs-mystery-detective", "Spectroscopic Detective (Mystery Compound Unmasked)");
      }
      updateChallengeCounters();
    } else if (showToast) {
      showToast("Incorrect compound. Run SCAN RGB with Mystery Sample active and inspect R, G, B frequencies.");
    }
  }

  function evaluateDistanceSweepChallenge() {
    if (isUserAuthenticated && !isUserAuthenticated()) return;
    if (state.challenges.distanceSweep.completed) return;

    const z = state.challenges.distanceSweep.zones;
    document.getElementById("cs-zone-1")?.classList.toggle("completed", z.near);
    document.getElementById("cs-zone-2")?.classList.toggle("completed", z.optimal);
    document.getElementById("cs-zone-3")?.classList.toggle("completed", z.far);

    const completedZones = (z.near ? 1 : 0) + (z.optimal ? 1 : 0) + (z.far ? 1 : 0);
    const tag3 = document.getElementById("cs-ch-tag-3");
    if (tag3) tag3.textContent = `${completedZones} / 3 Zones Logged`;

    if (completedZones === 3) {
      state.challenges.distanceSweep.completed = true;
      saveChallengesToStorage();
      if (onChallengeCompleted) {
        onChallengeCompleted({
          challengeId: "colour-sensor.distanceSweep",
          xp: 150,
          badgeId: "badge-cs-inverse-sweep",
          badgeTitle: "Optoelectronic Photometrist (Distance Attenuation Sweep)",
          title: "Colour Sensor: Inverse-Square Distance Sweep Verified"
        });
      } else {
        if (onXpAwarded) onXpAwarded(150, "Colour Sensor: Inverse-Square Distance Sweep Verified", undefined, "colour-sensor.distanceSweep");
        if (unlockBadge) unlockBadge("badge-cs-inverse-sweep", "Optoelectronic Photometrist (Distance Attenuation Sweep)");
      }
      updateChallengeCounters();
    }
  }

  function saveChallengesToStorage() {
    try {
      localStorage.setItem("physix_cs_challenges", JSON.stringify(state.challenges));
    } catch (_) {}
  }

  function loadChallengesFromStorage() {
    try {
      const saved = localStorage.getItem("physix_cs_challenges");
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed.primaryCalib) {
        state.challenges.primaryCalib.completed = !!parsed.primaryCalib.completed;
        if (parsed.primaryCalib.calibratedSteps) state.challenges.primaryCalib.calibratedSteps = parsed.primaryCalib.calibratedSteps;
      }
      if (parsed.mysteryDetective) {
        state.challenges.mysteryDetective.completed = !!parsed.mysteryDetective.completed;
        state.challenges.mysteryDetective.solved = !!parsed.mysteryDetective.solved;
      }
      if (parsed.distanceSweep) {
        state.challenges.distanceSweep.completed = !!parsed.distanceSweep.completed;
        if (parsed.distanceSweep.zones) state.challenges.distanceSweep.zones = parsed.distanceSweep.zones;
      }
    } catch (_) {}
  }

  function hydrateChallenges(completedIds) {
    if (!Array.isArray(completedIds)) return;
    const set = new Set(completedIds);
    let changed = false;
    if (set.has("colour-sensor.primaryCalib") && !state.challenges.primaryCalib.completed) {
      state.challenges.primaryCalib.completed = true;
      changed = true;
    }
    if (set.has("colour-sensor.mysteryDetective") && !state.challenges.mysteryDetective.completed) {
      state.challenges.mysteryDetective.completed = true;
      state.challenges.mysteryDetective.solved = true;
      changed = true;
    }
    if (set.has("colour-sensor.distanceSweep") && !state.challenges.distanceSweep.completed) {
      state.challenges.distanceSweep.completed = true;
      changed = true;
    }
    if (changed) {
      saveChallengesToStorage();
      updateChallengeCounters();
    }
  }

  function updateChallengeCounters() {
    const isAuth = typeof isUserAuthenticated === "function" ? isUserAuthenticated() : true;
    const challengesCard = document.querySelector("#exp-colour-sensor-section .challenges-card");
    const countEl = document.getElementById("cs-challenges-completed-count");
    const xpEl = document.getElementById("cs-user-total-challenge-xp");

    if (!isAuth) {
      challengesCard?.classList.add("challenges-locked");
      if (countEl) countEl.textContent = "Sign In Required";
      if (xpEl) xpEl.textContent = "+375 XP Available";
      ["cs-ch-tag-1", "cs-ch-tag-2", "cs-ch-tag-3"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          el.className = "challenge-status-tag locked";
          el.textContent = "Locked";
        }
      });
      return;
    }

    challengesCard?.classList.remove("challenges-locked");
    const ch = state.challenges;
    const count = (ch.primaryCalib.completed ? 1 : 0) + (ch.mysteryDetective.completed ? 1 : 0) + (ch.distanceSweep.completed ? 1 : 0);
    const totalXp = (ch.primaryCalib.completed ? 100 : 0) + (ch.mysteryDetective.completed ? 125 : 0) + (ch.distanceSweep.completed ? 150 : 0);

    if (countEl) countEl.textContent = `${count} / 3 Complete`;
    if (xpEl) xpEl.textContent = `+${totalXp} XP`;

    const tag1 = document.getElementById("cs-ch-tag-1");
    if (tag1) {
      if (ch.primaryCalib.completed) {
        tag1.className = "challenge-status-tag completed";
        tag1.textContent = "Complete (+100 XP)";
      } else {
        const s = ch.primaryCalib.calibratedSteps;
        const c = (s.white ? 1 : 0) + (s.red ? 1 : 0) + (s.green ? 1 : 0) + (s.blue ? 1 : 0);
        tag1.className = "challenge-status-tag pending";
        tag1.textContent = `${c} / 4 Calibrated`;
      }
    }

    const tag2 = document.getElementById("cs-ch-tag-2");
    if (tag2) {
      tag2.className = `challenge-status-tag ${ch.mysteryDetective.completed ? "completed" : "pending"}`;
      tag2.textContent = ch.mysteryDetective.completed ? "Solved (+125 XP)" : "Pending Analysis";
    }

    const tag3 = document.getElementById("cs-ch-tag-3");
    if (tag3) {
      if (ch.distanceSweep.completed) {
        tag3.className = "challenge-status-tag completed";
        tag3.textContent = "Complete (+150 XP)";
      } else {
        const z = ch.distanceSweep.zones;
        const zc = (z.near ? 1 : 0) + (z.optimal ? 1 : 0) + (z.far ? 1 : 0);
        tag3.className = "challenge-status-tag pending";
        tag3.textContent = `${zc} / 3 Zones Logged`;
      }
    }
  }

  function openReportModal() {
    const modal = document.getElementById("cs-results-modal");
    if (!modal) return;
    const total = state.observations.length;
    const meanQual = total > 0 ? Math.round(state.observations.reduce((a, o) => a + o.signalQualityPct, 0) / total) : 0;

    const gradeEl = document.getElementById("cs-res-grade");
    const fidEl = document.getElementById("cs-res-fidelity");
    const countEl = document.getElementById("cs-res-count");
    const xpEl = document.getElementById("cs-res-xp");
    const tbody = document.getElementById("cs-res-tbody");

    const ch = state.challenges;
    const totalXp = (ch.primaryCalib.completed ? 100 : 0) + (ch.mysteryDetective.completed ? 125 : 0) + (ch.distanceSweep.completed ? 150 : 0);

    if (gradeEl) gradeEl.textContent = total >= 3 && meanQual >= 70 ? "Proficient Optoelectronics Analyst" : "TCS3200 Laboratory Session";
    if (fidEl) fidEl.textContent = `${meanQual}%`;
    if (countEl) countEl.textContent = `${total}`;
    if (xpEl) xpEl.textContent = `+${totalXp} XP`;

    if (tbody) {
      tbody.innerHTML = total === 0
        ? `<tr><td colspan="5" style="text-align:center; color:#64748b; padding:14px;">No observations logged yet.</td></tr>`
        : state.observations
            .map((o) => `<tr><td>#${o.id}</td><td>${o.swatchName}</td><td>${o.filterChannel} (${o.scaling})</td><td>${formatFrequencyHz(o.freqHz)}</td><td>${o.detectedColor} (${o.r},${o.g},${o.b})</td></tr>`)
            .join("");
    }
    modal.classList.remove("hidden");
  }

  // ==========================================
  // EXPERIMENT RESET & AUTO SETUP
  // ==========================================
  function resetSimulator() {
    cancelScanSequence();
    state.powerSupplyOn = false;
    state.measurementActive = false;
    state.supplyVoltageV = 5.0;
    state.ledArrayActive = true;
    state.scaling = "20%";
    state.filterChannel = "clear";
    state.distanceCm = 2.0;
    state.ambientPct = 10;
    state.currentSwatchId = "red";
    state.isCustomMode = false;
    state.isMysteryMode = false;
    resetCalibration();
    recomputeSensorModel({ parameterChanged: true });
    updateDomHud();
    if (showToast) showToast("TCS3200 Simulator reset to initial state.");
  }

  function autoSetupApparatus() {
    state.powerSupplyOn = true;
    state.measurementActive = true;
    state.ledArrayActive = true;
    state.supplyVoltageV = 5.0;
    state.scaling = "20%";
    state.distanceCm = 2.0;
    state.ambientPct = 10;
    recomputeSensorModel({ parameterChanged: true });
    updateDomHud();
    runSequentialRgbScan();
    if (showToast) showToast("Calibrated apparatus and scanning R → G → B → Clear...");
  }

  // ==========================================
  // EVENT BINDING
  // ==========================================
  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("cs-btn-start-stop")?.addEventListener("click", () => {
      if (state.powerSupplyOn && state.measurementActive) {
        cancelScanSequence();
        state.measurementActive = false;
        playUiTone("power-off");
        recomputeSensorModel({ parameterChanged: false });
        updateDomHud();
      } else {
        state.powerSupplyOn = true;
        state.measurementActive = true;
        if (state.scaling === "0%") state.scaling = "20%";
        playUiTone("power-on");
        recomputeSensorModel({ parameterChanged: false });
        updateDomHud();
        runSequentialRgbScan();
      }
    });

    document.getElementById("cs-btn-reset")?.addEventListener("click", () => {
      playUiTone("click");
      resetSimulator();
    });

    document.getElementById("cs-btn-help")?.addEventListener("click", () => {
      document.getElementById("btn-open-help")?.click();
      document.getElementById("btn-help-tab-exp3")?.click();
    });

    document.getElementById("cs-mobile-ctrl-toggle")?.addEventListener("click", (e) => {
      const panel = document.getElementById("cs-controls-panel");
      if (!panel) return;
      const collapsed = panel.classList.toggle("is-collapsed");
      e.currentTarget.textContent = collapsed ? "Show Controls" : "Hide Controls";
      e.currentTarget.setAttribute("aria-expanded", String(!collapsed));
    });

    document.getElementById("cs-btn-power-switch")?.addEventListener("click", () => {
      state.powerSupplyOn = !state.powerSupplyOn;
      if (state.powerSupplyOn) {
        state.measurementActive = true;
      } else {
        cancelScanSequence();
        state.measurementActive = false;
      }
      playUiTone(state.powerSupplyOn ? "power-on" : "power-off");
      recomputeSensorModel({ parameterChanged: false });
      updateDomHud();
    });

    document.getElementById("cs-btn-illum-switch")?.addEventListener("click", () => {
      state.ledArrayActive = !state.ledArrayActive;
      playUiTone("click");
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.querySelectorAll(".cs-vcc-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const vcc = parseFloat(btn.getAttribute("data-vcc"));
        if (!isNaN(vcc)) {
          playUiTone("click");
          state.supplyVoltageV = vcc;
          recomputeSensorModel({ parameterChanged: true });
          updateDomHud();
        }
      });
    });

    document.querySelectorAll(".cs-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = btn.getAttribute("data-filter");
        if (f && FILTER_PIN_TABLE[f]) {
          cancelScanSequence();
          playUiTone("click");
          state.filterChannel = f;
          recomputeSensorModel({ parameterChanged: false });
          updateDomHud();
        }
      });
    });

    document.querySelectorAll(".cs-scale-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = btn.getAttribute("data-scale");
        if (sc && SCALING_TABLE[sc]) {
          cancelScanSequence();
          playUiTone("click");
          state.scaling = sc;
          recomputeSensorModel({ parameterChanged: true });
          updateDomHud();
        }
      });
    });

    document.getElementById("cs-slider-distance")?.addEventListener("input", (e) => {
      state.distanceCm = Math.max(1.0, Math.min(10.0, parseFloat(e.target.value) || 2.0));
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.getElementById("cs-btn-dec-dist")?.addEventListener("click", () => {
      playUiTone("click");
      state.distanceCm = Math.max(1.0, Number((state.distanceCm - 0.5).toFixed(1)));
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.getElementById("cs-btn-inc-dist")?.addEventListener("click", () => {
      playUiTone("click");
      state.distanceCm = Math.min(10.0, Number((state.distanceCm + 0.5).toFixed(1)));
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.querySelectorAll(".cs-preset-btn[data-dist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const d = parseFloat(btn.getAttribute("data-dist"));
        if (!isNaN(d)) {
          playUiTone("click");
          state.distanceCm = Math.max(1.0, Math.min(10.0, d));
          recomputeSensorModel({ parameterChanged: true });
          updateDomHud();
        }
      });
    });

    document.getElementById("cs-slider-ambient")?.addEventListener("input", (e) => {
      state.ambientPct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.querySelectorAll(".cs-swatch-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const sw = chip.getAttribute("data-swatch");
        if (sw && PRESET_SWATCHES[sw]) {
          playUiTone("click");
          state.currentSwatchId = sw;
          state.isCustomMode = false;
          state.isMysteryMode = false;
          recomputeSensorModel({ parameterChanged: true });
          updateDomHud();
        }
      });
    });

    const customPicker = document.getElementById("cs-custom-color-input");
    customPicker?.addEventListener("input", (e) => {
      state.customColorHex = e.target.value;
      state.isCustomMode = true;
      state.isMysteryMode = false;
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    });

    document.getElementById("cs-btn-custom-color")?.addEventListener("click", () => {
      if (customPicker) {
        state.customColorHex = customPicker.value;
        state.isCustomMode = true;
        state.isMysteryMode = false;
        recomputeSensorModel({ parameterChanged: true });
        updateDomHud();
      }
    });

    document.getElementById("cs-btn-toggle-mystery")?.addEventListener("click", () => {
      state.isMysteryMode = !state.isMysteryMode;
      state.isCustomMode = false;
      if (state.isMysteryMode) {
        const keys = Object.keys(MYSTERY_SPECIMENS);
        state.mysteryId = keys[Math.floor(Math.random() * keys.length)];
      }
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
      if (showToast) showToast(state.isMysteryMode ? "Mystery specimen mounted. Scan RGB channels to identify!" : "Returned to standard colour swatches.");
    });

    document.querySelectorAll(".cs-mystery-guess-btn").forEach((btn) => {
      btn.addEventListener("click", () => submitMysteryGuess(btn.getAttribute("data-guess")));
    });

    document.getElementById("cs-btn-scan-rgb")?.addEventListener("click", () => {
      playUiTone("click");
      runSequentialRgbScan();
    });
    document.getElementById("cs-btn-calibrate-white")?.addEventListener("click", calibrateWhiteReference);
    document.getElementById("cs-btn-reset-calib")?.addEventListener("click", resetCalibration);
    document.getElementById("cs-btn-auto-setup")?.addEventListener("click", autoSetupApparatus);

    document.getElementById("cs-btn-record")?.addEventListener("click", recordObservation);
    document.getElementById("cs-btn-view-results")?.addEventListener("click", openReportModal);
    document.getElementById("cs-btn-close-results")?.addEventListener("click", () => {
      document.getElementById("cs-results-modal")?.classList.add("hidden");
    });
    document.getElementById("cs-results-modal")?.addEventListener("click", (e) => {
      if (e.target?.id === "cs-results-modal") e.target.classList.add("hidden");
    });
    document.getElementById("cs-btn-clear-obs")?.addEventListener("click", clearObservations);
    document.getElementById("cs-btn-export-csv")?.addEventListener("click", exportObservationsCsv);
    document.getElementById("cs-btn-export-pdf")?.addEventListener("click", exportObservationsPdf);

    // Canvas Interactions (click switches & drag distance stage)
    let isDraggingStage = false;
    benchCanvas?.addEventListener("click", (e) => {
      const rect = benchCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const y = (e.clientY - rect.top) * (BENCH_LOGICAL_H / rect.height);

      const p = clickRegions.powerBtn;
      if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
        state.powerSupplyOn = !state.powerSupplyOn;
        if (state.powerSupplyOn) state.measurementActive = true;
        else { cancelScanSequence(); state.measurementActive = false; }
        playUiTone(state.powerSupplyOn ? "power-on" : "power-off");
        recomputeSensorModel({ parameterChanged: false });
        updateDomHud();
        return;
      }

      const l = clickRegions.ledBtn;
      if (x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h) {
        state.ledArrayActive = !state.ledArrayActive;
        playUiTone("click");
        recomputeSensorModel({ parameterChanged: true });
        updateDomHud();
      }
    });

    const updateDragFromClientX = (clientX) => {
      if (!benchCanvas) return;
      const rect = benchCanvas.getBoundingClientRect();
      const x = (clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const cmStartX = 240 + 46;
      const pxPerCm = 46;
      const dist = Math.max(1.0, Math.min(10.0, 1.0 + (x - cmStartX) / pxPerCm));
      state.distanceCm = Math.round(dist * 10) / 10;
      recomputeSensorModel({ parameterChanged: true });
      updateDomHud();
    };

    benchCanvas?.addEventListener("pointerdown", (e) => {
      const rect = benchCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const y = (e.clientY - rect.top) * (BENCH_LOGICAL_H / rect.height);
      const s = clickRegions.specimenStage;
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) {
        isDraggingStage = true;
        benchCanvas.setPointerCapture?.(e.pointerId);
      }
    });

    benchCanvas?.addEventListener("pointermove", (e) => {
      if (isDraggingStage) {
        updateDragFromClientX(e.clientX);
        return;
      }
      const rect = benchCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (BENCH_LOGICAL_W / rect.width);
      const y = (e.clientY - rect.top) * (BENCH_LOGICAL_H / rect.height);
      const p = clickRegions.powerBtn;
      const l = clickRegions.ledBtn;
      const s = clickRegions.specimenStage;
      if ((x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) ||
          (x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h)) {
        benchCanvas.style.cursor = "pointer";
      } else if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) {
        benchCanvas.style.cursor = "grab";
      } else {
        benchCanvas.style.cursor = "default";
      }
    });

    window.addEventListener("pointerup", () => {
      isDraggingStage = false;
    });
  }

  function animationLoop() {
    renderBenchCanvas();
    renderOscilloscopeCanvas();
    animationFrameId = requestAnimationFrame(animationLoop);
  }

  return {
    init() {
      benchCanvas = document.getElementById("cs-bench-canvas");
      if (benchCanvas) benchCtx = benchCanvas.getContext("2d");
      oscCanvas = document.getElementById("cs-osc-canvas");
      if (oscCanvas) oscCtx = oscCanvas.getContext("2d");

      loadChallengesFromStorage();
      bindEvents();
      recomputeSensorModel({ parameterChanged: false });
      updateDomHud();
      renderObservationsTable();
      updateChallengeCounters();

      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      animationFrameId = requestAnimationFrame(animationLoop);
    },

    renderAll() {
      recomputeSensorModel({ parameterChanged: false });
      updateDomHud();
      renderBenchCanvas();
      renderOscilloscopeCanvas();
      updateChallengeCounters();
    },

    updateChallengeCounters,
    hydrateChallenges,

    getState() {
      const sim = state.lastSim || {};
      const recon = state.lastRecon || {};
      return {
        powerSupplyOn: state.powerSupplyOn,
        measurementActive: state.measurementActive,
        supplyVoltageV: state.supplyVoltageV,
        ledArrayActive: state.ledArrayActive,
        scaling: state.scaling,
        filterChannel: state.filterChannel,
        distanceCm: state.distanceCm,
        ambientPct: state.ambientPct,
        activeFrequencyHz: sim.activeFrequencyHz || 0,
        measuredChannels: { ...state.measuredChannels },
        rgb: { r: recon.r, g: recon.g, b: recon.b },
        reconHex: recon.hex,
        detectedColor: recon.detectedColor,
        activeSwatch: getActiveSample().name,
        observationsCount: state.observations.length
      };
    },

    destroy() {
      cancelScanSequence();
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    }
  };
}
