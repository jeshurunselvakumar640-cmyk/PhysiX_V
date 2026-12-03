/**
 * PhysiX — Experiment 10: Ultrasonic Sensor (UDM) Virtual Laboratory
 * Uses pure physics engine (ultrasonic-sensor-physics.js), realistic HC-SR04 & MCU test bench,
 * deterministic elapsed-time acoustic pulse/echo animation, CH1/CH2 digital timing scope,
 * linear calibration curve, observation logbook, CSV/PDF export, and Simulation Mode integration.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import { ensureDprCanvas, simulationModeManager } from "./simulation-mode.js";
import {
  UDM_SENSOR_MODELS,
  TARGET_SURFACES,
  calculateUdmMeasurement
} from "./ultrasonic-sensor-physics.js";

export function createUltrasonicSensorExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    showToast = () => {},
    getStoredUserProfile = () => null,
    onChallengeCompleted
  } = callbacks;

  const state = {
    sensorPowerOn: true,
    sensorModel: "hcsr04",
    targetPresent: true,
    surfaceType: "metal",
    reflectivity: 1.0,
    targetDistanceCm: 50.0,
    temperatureC: 20.0,
    targetAngleDeg: 0,
    frequencyKhz: 40,
    triggerDurationUs: 10,
    timeoutUs: 30000,
    minRangeCm: 2,
    maxRangeCm: 400,
    noiseAmplitudeCm: 0.0,
    averagingCount: 1,
    pingIntervalMs: 1100,

    // Playback & animation (deterministic delta-time)
    continuousPing: true,
    animationPaused: false,
    isSinglePinging: false,
    pingProgress: 0, // 0 -> 1 over active cycle (0..0.5 TX, 0.5..1 RX echo)
    lastFrameMs: 0,
    elapsedCycleMs: 0,
    noisePhaseIndex: 0,

    // Latest physics snapshot
    measurement: null,

    // Logbook & challenges (preserved challenge IDs)
    observations: [],
    challengesCompleted: new Set()
  };

  let benchCanvas = null;
  let benchCtx = null;
  let oscCanvas = null;
  let oscCtx = null;
  let graphCanvas = null;
  let graphCtx = null;
  let animFrameId = null;
  let eventsBound = false;
  let draggingTarget = false;

  const PRESETS_CM = [10, 20, 50, 100, 150, 200, 250];

  function isSectionVisible() {
    const sec = document.getElementById("exp-ultrasonic-sensor-section");
    return Boolean(sec && !sec.classList.contains("hidden"));
  }

  function nextNoiseSample() {
    if (state.noiseAmplitudeCm <= 0) return 0;
    state.noisePhaseIndex = (state.noisePhaseIndex + 1) % 360;
    return Math.sin(state.noisePhaseIndex * 0.71) * 0.85;
  }

  function evaluatePhysics(resampleNoise = false) {
    const sample = resampleNoise ? nextNoiseSample() : (state.measurement?._sample ?? 0);
    const res = calculateUdmMeasurement({
      sensorPowerOn: state.sensorPowerOn,
      sensorModel: state.sensorModel,
      targetPresent: state.targetPresent,
      surfaceType: state.surfaceType,
      reflectivity: state.reflectivity,
      targetDistanceCm: state.targetDistanceCm,
      temperatureC: state.temperatureC,
      targetAngleDeg: state.targetAngleDeg,
      frequencyKhz: state.frequencyKhz,
      triggerDurationUs: state.triggerDurationUs,
      timeoutUs: state.timeoutUs,
      minRangeCm: state.minRangeCm,
      maxRangeCm: state.maxRangeCm,
      noiseAmplitudeCm: state.noiseAmplitudeCm,
      averagingCount: state.averagingCount,
      noiseSampleUnit: sample
    });
    res._sample = sample;
    state.measurement = res;
    return res;
  }

  function syncControlsAndHud() {
    const m = state.measurement || evaluatePhysics(false);
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const distStr = `${state.targetDistanceCm.toFixed(1)} cm`;
    const tempStr = `${state.temperatureC.toFixed(1)} °C`;
    setText("udm-val-dist", distStr);
    setText("udm-val-temp", tempStr);
    setText("udm-val-angle", `${state.targetAngleDeg >= 0 ? "+" : ""}${state.targetAngleDeg}°`);
    setText("udm-val-noise", `${state.noiseAmplitudeCm.toFixed(2)} cm`);

    const syncVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = String(v);
    };
    syncVal("udm-slider-dist", state.targetDistanceCm);
    syncVal("udm-input-dist", state.targetDistanceCm);
    syncVal("udm-slider-temp", state.temperatureC);
    syncVal("udm-input-temp", state.temperatureC);
    syncVal("udm-select-model", state.sensorModel);
    syncVal("udm-select-surface", state.targetPresent ? state.surfaceType : "none");
    syncVal("udm-slider-angle", state.targetAngleDeg);
    syncVal("udm-input-trig-us", state.triggerDurationUs);
    syncVal("udm-input-timeout-ms", (state.timeoutUs / 1000).toFixed(1));
    syncVal("udm-input-freq", state.frequencyKhz);
    syncVal("udm-input-min-range", state.minRangeCm);
    syncVal("udm-input-max-range", state.maxRangeCm);
    syncVal("udm-slider-noise", state.noiseAmplitudeCm);
    syncVal("udm-input-avg", state.averagingCount);
    syncVal("udm-input-interval-ms", state.pingIntervalMs);

    // Preset chips
    PRESETS_CM.forEach((p) => {
      const btn = document.getElementById(`udm-preset-${p}`);
      if (btn) btn.classList.toggle("active-pill", Math.abs(state.targetDistanceCm - p) < 0.6);
    });

    // Buttons
    const pwrBtn = document.getElementById("udm-btn-power");
    if (pwrBtn) {
      pwrBtn.textContent = state.sensorPowerOn ? "Sensor Power: ON" : "Sensor Power: OFF";
      pwrBtn.classList.toggle("active", state.sensorPowerOn);
    }
    const contBtn = document.getElementById("udm-btn-continuous-ping");
    if (contBtn) {
      contBtn.textContent = state.continuousPing ? "Continuous: ON" : "Continuous: OFF";
      contBtn.classList.toggle("active", state.continuousPing);
    }
    const pauseBtn = document.getElementById("udm-btn-pause-anim");
    if (pauseBtn) {
      pauseBtn.textContent = state.animationPaused ? "Resume Wave" : "Pause Wave";
      pauseBtn.classList.toggle("active", state.animationPaused);
    }

    // 9 Required Outputs
    setText("udm-hud-ref-dist", state.targetPresent ? `${state.targetDistanceCm.toFixed(1)} cm` : "No Target");
    setText("udm-hud-tof", m.echoDetected && m.measuredTimeUs !== null ? `${m.measuredTimeUs.toFixed(2)} us` : m.statusCode === "SENSOR_OFF" ? "OFF" : "Timeout / --");
    setText("udm-hud-speed", m.speedMs !== null ? `${m.speedMs.toFixed(2)} m/s` : "--");
    setText("udm-hud-freq", `${state.frequencyKhz.toFixed(1)} kHz`);
    setText("udm-hud-trig", `${state.triggerDurationUs.toFixed(0)} us`);
    setText("udm-hud-status", m.statusLabel);
    setText("udm-hud-meas-dist", m.echoDetected && m.measuredDistanceCm !== null ? `${m.measuredDistanceCm.toFixed(2)} cm` : "No Echo");
    setText("udm-hud-error", m.echoDetected && m.errorPct !== null ? `${m.errorPct.toFixed(2)}%` : "--");
    setText(
      "udm-hud-echo",
      m.echoDetected ? `Detected (${Math.round(m.echoStrength * 100)}%)` : m.statusCode === "SENSOR_OFF" ? "Powered OFF" : "Not Detected"
    );

    const pill = document.getElementById("udm-top-status-pill");
    if (pill) {
      pill.textContent = m.echoDetected
        ? `${state.frequencyKhz} kHz • ${m.measuredDistanceCm.toFixed(1)} cm`
        : m.statusLabel;
      pill.classList.toggle("is-error", !m.echoDetected);
    }
  }

  function drawBenchCanvas() {
    if (!benchCanvas || !benchCtx) return;
    const w = 920;
    const h = 300;
    ensureDprCanvas(benchCanvas, benchCtx, w, h);
    const ctx = benchCtx;
    const m = state.measurement || evaluatePhysics(false);

    // Light engineering background
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, w, h);

    // Subtle metric background grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // -----------------------------------------------------------------
    // 1. MICROCONTROLLER & TIMING MODULE (LEFT: x 18..146, y 36..242)
    // -----------------------------------------------------------------
    const mcu = { x: 18, y: 42, w: 126, h: 198 };
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(mcu.x, mcu.y, mcu.w, mcu.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("MCU TIMER BOARD", mcu.x + 11, mcu.y + 20);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 9px 'JetBrains Mono', monospace";
    ctx.fillText("5V TTL • Capture", mcu.x + 11, mcu.y + 34);

    // Digital readout window on MCU
    ctx.fillStyle = "#090d16";
    ctx.strokeStyle = "#475569";
    ctx.beginPath();
    ctx.roundRect(mcu.x + 10, mcu.y + 44, mcu.w - 20, 74, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = m.echoDetected ? "#4ade80" : state.sensorPowerOn ? "#f59e0b" : "#ef4444";
    ctx.font = "700 9px 'JetBrains Mono', monospace";
    ctx.fillText(state.sensorPowerOn ? (m.echoDetected ? "ECHO LOCKED" : m.statusCode) : "POWER OFF", mcu.x + 16, mcu.y + 60);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 17px 'JetBrains Mono', monospace";
    const mcuDistTxt = m.echoDetected && m.measuredDistanceCm !== null ? `${m.measuredDistanceCm.toFixed(1)} cm` : "--- cm";
    ctx.fillText(mcuDistTxt, mcu.x + 16, mcu.y + 84);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.fillText(m.echoDetected && m.measuredTimeUs !== null ? `t=${m.measuredTimeUs.toFixed(1)}us` : "t=--- us", mcu.x + 16, mcu.y + 104);

    // 4-Pin Wiring Harness (VCC, TRIG, ECHO, GND) cleanly routed to HC-SR04
    const pins = [
      { label: "VCC 5V", y: mcu.y + 134, color: "#ef4444" },
      { label: "TRIG", y: mcu.y + 150, color: "#f59e0b" },
      { label: "ECHO", y: mcu.y + 166, color: "#06b6d4" },
      { label: "GND", y: mcu.y + 182, color: "#64748b" }
    ];
    pins.forEach((p) => {
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 8.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(p.label, mcu.x + mcu.w - 8, p.y + 3);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mcu.x + mcu.w, p.y);
      ctx.lineTo(180, p.y);
      ctx.stroke();
    });

    // -----------------------------------------------------------------
    // 2. BENCH RAIL (x: 248..896, y: 246)
    // -----------------------------------------------------------------
    const railLeft = 248;
    const railRight = 894;
    const railY = 246;
    const railSpan = railRight - railLeft;
    const maxRailCm = Math.max(400, state.maxRangeCm);

    const cmToX = (cm) => railLeft + Math.max(0, Math.min(1, cm / maxRailCm)) * railSpan;

    // Graduated rail bar
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.3;
    ctx.fillRect(166, railY, railRight - 166, 14);
    ctx.strokeRect(166, railY, railRight - 166, 14);

    ctx.fillStyle = "#334155";
    ctx.font = "700 9px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    const tickStep = maxRailCm <= 400 ? 50 : 100;
    for (let cm = 0; cm <= maxRailCm; cm += tickStep) {
      const tx = cmToX(cm);
      ctx.strokeStyle = "#334155";
      ctx.beginPath();
      ctx.moveTo(tx, railY);
      ctx.lineTo(tx, railY + 7);
      ctx.stroke();
      ctx.fillText(`${cm}cm`, tx, railY + 26);
    }

    // -----------------------------------------------------------------
    // 3. HC-SR04 STYLE ULTRASONIC SENSOR MODULE (x: 180..248)
    // -----------------------------------------------------------------
    const sen = { x: 180, y: 74, w: 68, h: 146 };
    // Sensor mount post on rail
    ctx.fillStyle = "#334155";
    ctx.fillRect(204, sen.y + sen.h, 20, railY - (sen.y + sen.h));

    // Blue PCB body
    ctx.fillStyle = "#1d4ed8";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(sen.x, sen.y, sen.w, sen.h, 7);
    ctx.fill();
    ctx.stroke();

    // Two Metallic Cylindrical Transducers (T top, R bottom)
    const txCenter = { x: sen.x + 34, y: sen.y + 42 };
    const rxCenter = { x: sen.x + 34, y: sen.y + 104 };
    [
      { c: txCenter, label: "T" },
      { c: rxCenter, label: "R" }
    ].forEach(({ c, label }) => {
      const g = ctx.createRadialGradient(c.x - 4, c.y - 4, 3, c.x, c.y, 24);
      g.addColorStop(0, "#f8fafc");
      g.addColorStop(0.7, "#94a3b8");
      g.addColorStop(1, "#475569");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(c.x, c.y, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = label === "T" ? "#38bdf8" : "#34d399";
      ctx.font = "800 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(label, c.x, c.y + 4);
    });

    // 40 kHz crystal + hardware assumption header cleanly clear of target carriage
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${UDM_SENSOR_MODELS[state.sensorModel]?.name || "HC-SR04"} • ${state.frequencyKhz} kHz`, 18, 22);
    ctx.fillStyle = "#6d28d9";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(`v_sound(T=${state.temperatureC.toFixed(1)}C) = ${m.speedMs ? m.speedMs.toFixed(2) : "--"} m/s`, 18, 35);

    // -----------------------------------------------------------------
    // 4. TARGET REFLECTOR BLOCK & ACOUSTIC BEAM / PULSES
    // -----------------------------------------------------------------
    const targetX = cmToX(state.targetDistanceCm);
    const waveOriginX = sen.x + sen.w + 4;
    const targetFaceX = targetX - 6;

    // Beam cone envelope guide (subtle)
    if (state.sensorPowerOn) {
      ctx.fillStyle = "rgba(2, 132, 199, 0.05)";
      ctx.beginPath();
      ctx.moveTo(waveOriginX, txCenter.y - 12);
      ctx.lineTo(targetFaceX, 72);
      ctx.lineTo(targetFaceX, 222);
      ctx.lineTo(waveOriginX, rxCenter.y + 12);
      ctx.closePath();
      ctx.fill();
    }

    // Target carriage & surface
    if (state.targetPresent) {
      ctx.fillStyle = "#334155";
      ctx.fillRect(targetX - 10, 220, 20, railY - 220);

      ctx.save();
      ctx.translate(targetX, 146);
      ctx.rotate((state.targetAngleDeg * Math.PI) / 180);
      ctx.fillStyle = state.surfaceType === "foam" ? "#64748b" : state.surfaceType === "cardboard" ? "#d97706" : state.surfaceType === "wood" ? "#b45309" : "#475569";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-8, -68, 16, 136, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#c4b5fd";
      ctx.lineWidth = 1.2;
      const pillX = Math.max(railLeft + 30, Math.min(railRight - 84, targetX - 60));
      ctx.beginPath();
      ctx.roundRect(pillX, 34, 120, 34, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`TARGET: ${state.targetDistanceCm.toFixed(1)} cm`, pillX + 60, 48);
      ctx.fillStyle = "#6d28d9";
      ctx.font = "700 9px Inter, sans-serif";
      ctx.fillText(`Angle ${state.targetAngleDeg >= 0 ? "+" : ""}${state.targetAngleDeg}° (Drag)`, pillX + 60, 61);
    } else {
      ctx.fillStyle = "#b91c1c";
      ctx.font = "800 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("NO TARGET PRESENT (ECHO TIMEOUT)", 570, 52);
    }

    // Propagating Ultrasonic Burst & Returning Echo Wavefront
    const activeAnim = state.sensorPowerOn && m.statusCode !== "INVALID_TRIGGER" && (state.continuousPing || state.isSinglePinging);
    if (activeAnim && state.pingProgress > 0) {
      const p = state.pingProgress;
      const stopX = state.targetPresent ? targetFaceX : railRight;
      if (p < 0.5) {
        // Outward TX 8-cycle pulse wavefront moving RIGHT
        const u = p / 0.5;
        const px = waveOriginX + u * Math.max(20, stopX - waveOriginX);
        ctx.strokeStyle = "#0284c7";
        for (let k = 0; k < 3; k++) {
          const offset = k * 9;
          ctx.lineWidth = 3 - k * 0.6;
          ctx.globalAlpha = 0.9 - k * 0.25;
          ctx.beginPath();
          ctx.arc(px - offset, txCenter.y + 20, 26 + k * 4, -0.58, 0.58);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#0284c7";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("TX BURST (40 kHz) ->", Math.min(railRight - 65, Math.max(waveOriginX + 55, px)), 96);
      } else if (m.echoDetected) {
        // Returning Echo wavefront moving LEFT toward RX
        const u = (p - 0.5) / 0.5;
        const px = stopX - u * Math.max(20, stopX - waveOriginX);
        ctx.strokeStyle = "#16a34a";
        for (let k = 0; k < 3; k++) {
          const offset = k * 9;
          ctx.lineWidth = 3 - k * 0.6;
          ctx.globalAlpha = 0.9 - k * 0.25;
          ctx.beginPath();
          ctx.arc(px + offset, rxCenter.y - 10, 26 + k * 4, Math.PI - 0.58, Math.PI + 0.58);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#15803d";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("<- ECHO RETURN", Math.min(railRight - 65, Math.max(waveOriginX + 55, px)), 208);
      } else if (state.targetPresent) {
        ctx.fillStyle = "#b91c1c";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("ECHO LOST / DEFLECTED", Math.min(railRight - 80, targetFaceX - 40), 198);
      }
    }
  }

  function drawOscCanvas() {
    if (!oscCanvas || !oscCtx) return;
    const w = 440;
    const h = 270;
    ensureDprCanvas(oscCanvas, oscCtx, w, h);
    const ctx = oscCtx;
    const m = state.measurement || evaluatePhysics(false);

    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    // Graticule
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 38);
      ctx.stroke();
    }
    for (let y = 24; y < h - 38; y += 36) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(w - 12, y);
      ctx.stroke();
    }

    // CH1: TRIG pulse
    const ch1Y = 76;
    const trigW = Math.max(10, Math.min(48, state.triggerDurationUs * 0.6));
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(20, ch1Y);
    ctx.lineTo(44, ch1Y);
    if (state.sensorPowerOn) {
      ctx.lineTo(44, ch1Y - 30);
      ctx.lineTo(44 + trigW, ch1Y - 30);
      ctx.lineTo(44 + trigW, ch1Y);
    }
    ctx.lineTo(w - 20, ch1Y);
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`CH1 TRIG (${state.triggerDurationUs.toFixed(0)} us TTL)`, 20, ch1Y - 38);

    // CH2: ECHO pulse width
    const ch2Y = 170;
    const maxScaleUs = Math.max(18000, state.timeoutUs);
    if (m.echoDetected && m.measuredTimeUs !== null) {
      const pulsePx = Math.max(18, Math.min(w - 92, (m.measuredTimeUs / maxScaleUs) * (w - 92)));
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(20, ch2Y);
      ctx.lineTo(44, ch2Y);
      ctx.lineTo(44, ch2Y - 42);
      ctx.lineTo(44 + pulsePx, ch2Y - 42);
      ctx.lineTo(44 + pulsePx, ch2Y);
      ctx.lineTo(w - 20, ch2Y);
      ctx.stroke();

      ctx.strokeStyle = "#a78bfa";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(44 + pulsePx, 36);
      ctx.lineTo(44 + pulsePx, ch2Y + 14);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#38bdf8";
      ctx.fillText(`CH2 ECHO HIGH: t = ${m.measuredTimeUs.toFixed(2)} us`, 20, ch2Y - 50);
    } else {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(20, ch2Y);
      ctx.lineTo(w - 20, ch2Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f87171";
      ctx.fillText(`CH2 ECHO: ${m.statusCode} (NO RETURN PULSE)`, 20, ch2Y - 14);
    }

    // Bottom readout strip
    ctx.fillStyle = "rgba(15, 23, 42, 0.96)";
    ctx.fillRect(14, h - 32, w - 28, 22);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    const footText = m.echoDetected
      ? `d = (v * t)/2 = (${m.speedMs.toFixed(2)} * ${(m.measuredTimeUs / 1e6).toFixed(6)})/2 = ${m.measuredDistanceCm.toFixed(2)} cm`
      : m.statusLabel;
    ctx.fillText(footText, 22, h - 17);
  }

  function renderGraphCanvas() {
    if (!graphCanvas || !graphCtx) return;
    const w = 480;
    const h = 260;
    ensureDprCanvas(graphCanvas, graphCtx, w, h);
    const ctx = graphCtx;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const pad = { l: 56, r: 20, t: 28, b: 40 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad.l, pad.t, pw, ph);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, pw, ph);

    ctx.fillStyle = "#475569";
    ctx.font = "600 10.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Reference Target Distance d_ref (cm)", pad.l + pw / 2, h - 10);

    ctx.save();
    ctx.translate(16, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Measured Distance d_meas (cm)", 0, 0);
    ctx.restore();

    const maxD = Math.max(300, state.maxRangeCm, ...state.observations.map((o) => Math.max(o.refDistCm, o.measDistCm || 0)));
    const xOf = (d) => pad.l + (d / maxD) * pw;
    const yOf = (d) => pad.t + ph - (d / maxD) * ph;

    // Grid + ticks
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.fillStyle = "#64748b";
    ctx.font = "500 9px 'JetBrains Mono', monospace";
    for (let i = 0; i <= 4; i++) {
      const val = (i / 4) * maxD;
      const py = yOf(val);
      const px = xOf(val);
      ctx.beginPath();
      ctx.moveTo(pad.l, py);
      ctx.lineTo(w - pad.r, py);
      ctx.moveTo(px, pad.t);
      ctx.lineTo(px, pad.t + ph);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(val)}`, pad.l - 6, py + 3);
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(val)}`, px, pad.t + ph + 13);
    }

    // Ideal y=x reference dashed line
    ctx.strokeStyle = "#94a3b8";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(maxD), yOf(maxD));
    ctx.stroke();
    ctx.setLineDash([]);

    const validObs = state.observations.filter((o) => Number.isFinite(o.measDistCm));
    if (validObs.length >= 2) {
      let sx = 0, sy = 0, sxy = 0, sxx = 0;
      validObs.forEach((p) => {
        sx += p.refDistCm;
        sy += p.measDistCm;
        sxy += p.refDistCm * p.measDistCm;
        sxx += p.refDistCm * p.refDistCm;
      });
      const n = validObs.length;
      const den = n * sxx - sx * sx;
      const a = den !== 0 ? (n * sxy - sx * sy) / den : 1;
      const b = (sy - a * sx) / n;

      ctx.strokeStyle = "#6d28d9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xOf(0), yOf(Math.max(0, b)));
      ctx.lineTo(xOf(maxD), yOf(Math.min(maxD, a * maxD + b)));
      ctx.stroke();
    }

    validObs.forEach((p) => {
      ctx.fillStyle = "#0284c7";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(xOf(p.refDistCm), yOf(p.measDistCm), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  function updateCalibrationStats() {
    const validObs = state.observations.filter((o) => Number.isFinite(o.measDistCm));
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    set("udm-total-obs", String(state.observations.length));
    set("udm-obs-count-badge", `${state.observations.length} Readings`);

    if (validObs.length === 0) {
      set("udm-stat-v", "--");
      set("udm-stat-slope", "--");
      set("udm-stat-offset", "--");
      set("udm-hud-calib-slope", "--");
      set("udm-hud-calib-offset", "--");
      return;
    }

    const meanV = validObs.reduce((acc, o) => acc + o.speedMs, 0) / validObs.length;
    set("udm-stat-v", `${meanV.toFixed(1)} m/s`);

    if (validObs.length >= 2) {
      let sx = 0, sy = 0, sxy = 0, sxx = 0;
      validObs.forEach((p) => {
        sx += p.refDistCm;
        sy += p.measDistCm;
        sxy += p.refDistCm * p.measDistCm;
        sxx += p.refDistCm * p.refDistCm;
      });
      const n = validObs.length;
      const den = n * sxx - sx * sx;
      const a = den !== 0 ? (n * sxy - sx * sy) / den : 1;
      const b = (sy - a * sx) / n;
      set("udm-stat-slope", a.toFixed(4));
      set("udm-stat-offset", `${b >= 0 ? "+" : ""}${b.toFixed(2)} cm`);
      set("udm-hud-calib-slope", a.toFixed(4));
      set("udm-hud-calib-offset", `${b >= 0 ? "+" : ""}${b.toFixed(2)} cm`);
    } else {
      set("udm-stat-slope", "Need 2+ pts");
      set("udm-stat-offset", "Need 2+ pts");
      set("udm-hud-calib-slope", "Need 2+ pts");
      set("udm-hud-calib-offset", "Need 2+ pts");
    }
  }

  function renderObservations() {
    const tbody = document.getElementById("udm-obs-table-body");
    const table = document.getElementById("udm-obs-table");
    const empty = document.getElementById("udm-obs-empty");
    if (!tbody || !table || !empty) return;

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
        (o) => `
      <tr>
        <td>#${o.id}</td>
        <td>${o.refDistCm.toFixed(1)}</td>
        <td>${o.tofUs !== null ? o.tofUs.toFixed(2) : "Timeout"}</td>
        <td>${o.speedMs.toFixed(2)}</td>
        <td>${o.measDistCm !== null ? o.measDistCm.toFixed(2) : "No Echo"}</td>
        <td>${o.errorCm !== null ? (o.errorCm >= 0 ? `+${o.errorCm.toFixed(2)}` : o.errorCm.toFixed(2)) : "--"}</td>
        <td>${o.errorPct !== null ? `${o.errorPct.toFixed(2)}%` : "--"}</td>
      </tr>`
      )
      .join("");
  }

  function completeChallenge(id, title, xp, tagId) {
    if (state.challengesCompleted.has(id)) return;
    state.challengesCompleted.add(id);
    const el = document.getElementById(id === "echoLocator" ? "udm-ch-1" : id === "calibrationMaster" ? "udm-ch-2" : "udm-ch-3");
    el?.classList.add("completed");
    const tag = document.getElementById(tagId);
    if (tag) {
      tag.className = "challenge-status-tag completed";
      tag.textContent = `Completed (+${xp} XP)`;
    }
    const cnt = state.challengesCompleted.size;
    const totalXp = (state.challengesCompleted.has("echoLocator") ? 50 : 0) + (state.challengesCompleted.has("calibrationMaster") ? 100 : 0) + (state.challengesCompleted.has("thermalVelocity") ? 75 : 0);
    const countEl = document.getElementById("udm-challenges-completed-count");
    const xpEl = document.getElementById("udm-user-total-challenge-xp");
    if (countEl) countEl.textContent = `${cnt} / 3 Complete`;
    if (xpEl) xpEl.textContent = `+${totalXp} XP`;

    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted({ challengeId: `ultrasonic-sensor.${id}`, title, xp });
    } else {
      onXpAwarded?.(xp, title);
    }
    showToast(`Challenge Unlocked: ${title} (+${xp} XP)`);
  }

  function checkChallenges() {
    const distinctDist = new Set(state.observations.filter((o) => o.measDistCm !== null).map((o) => o.refDistCm.toFixed(1)));
    const tag1 = document.getElementById("udm-ch-tag-1");
    if (tag1 && !state.challengesCompleted.has("echoLocator")) tag1.textContent = `${distinctDist.size} / 3 Readings`;
    if (distinctDist.size >= 3) completeChallenge("echoLocator", "Acoustic Echo Locator", 50, "udm-ch-tag-1");

    const tag2 = document.getElementById("udm-ch-tag-2");
    if (tag2 && !state.challengesCompleted.has("calibrationMaster")) tag2.textContent = `${distinctDist.size} / 6 Readings`;
    if (distinctDist.size >= 6) completeChallenge("calibrationMaster", "Calibration Master", 100, "udm-ch-tag-2");

    if (state.observations.some((o) => Math.abs(o.temperatureC - 20) >= 3)) {
      completeChallenge("thermalVelocity", "Thermal Velocity Study", 75, "udm-ch-tag-3");
    }
  }

  function recordObservation() {
    const m = evaluatePhysics(true);
    syncControlsAndHud();
    if (!state.sensorPowerOn) {
      showToast("Power ON the ultrasonic sensor before recording.");
      return;
    }
    const obs = {
      id: state.observations.length + 1,
      refDistCm: state.targetDistanceCm,
      temperatureC: state.temperatureC,
      tofUs: m.echoDetected ? m.measuredTimeUs : null,
      speedMs: m.speedMs ?? 343.42,
      measDistCm: m.echoDetected ? m.measuredDistanceCm : null,
      errorCm: m.echoDetected ? m.errorCm : null,
      errorPct: m.echoDetected ? m.errorPct : null
    };
    state.observations.push(obs);
    state.observations.sort((a, b) => a.refDistCm - b.refDistCm);
    state.observations.forEach((o, i) => { o.id = i + 1; });

    renderObservations();
    renderGraphCanvas();
    updateCalibrationStats();
    checkChallenges();
    onExperimentRecorded?.("ultrasonic-sensor", {
      experimentName: "Ultrasonic Distance Sensor (UDM)",
      completed: true,
      trial: state.observations.length,
      refDistCm: obs.refDistCm,
      measDistCm: obs.measDistCm
    });
    showToast(
      m.echoDetected
        ? `Recorded Reading: t = ${obs.tofUs.toFixed(1)} us, d = ${obs.measDistCm.toFixed(2)} cm`
        : `Logged Timeout / No Echo Event at ${obs.refDistCm.toFixed(1)} cm`
    );
  }

  function exportCsv() {
    if (state.observations.length === 0) {
      showToast("Record at least one observation before exporting CSV.");
      return;
    }
    const header = ["Reading #", "Target Dist (cm)", "Temp (C)", "Echo Time (us)", "Speed (m/s)", "Measured Dist (cm)", "Error (cm)", "Error (%)"];
    const rows = state.observations.map((o) => [
      o.id,
      o.refDistCm.toFixed(2),
      o.temperatureC.toFixed(1),
      o.tofUs !== null ? o.tofUs.toFixed(2) : "TIMEOUT",
      o.speedMs.toFixed(2),
      o.measDistCm !== null ? o.measDistCm.toFixed(2) : "NO_ECHO",
      o.errorCm !== null ? o.errorCm.toFixed(2) : "--",
      o.errorPct !== null ? o.errorPct.toFixed(2) : "--"
    ]);
    const csv = "data:text/csv;charset=utf-8," + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `PhysiX_Ultrasonic_UDM_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.dispatchEvent(new CustomEvent("physix:csv-exported"));
    showToast("Ultrasonic calibration observations exported to CSV.");
  }

  function exportPdf() {
    if (state.observations.length === 0) {
      showToast("Record observations before generating PDF report.");
      return;
    }
    const prof = getStoredUserProfile?.() || {};
    generateLabReportPdf({
      labTitle: "Ultrasonic Sensor (UDM) Time-of-Flight Laboratory",
      labSubtitle: "HC-SR04 Acoustic Pulse-Echo Distance & Speed-of-Sound Calibration",
      experimentCode: "EXP-10-UDM",
      experimentId: "ultrasonic-sensor",
      studentName: (prof.name || "").trim() || "Guest Student",
      collegeName: (prof.college || prof.occ || "").trim() || "---",
      studentEmail: prof.email || "guest@physix.lab",
      studentRole: prof.edu || "Student Researcher",
      aimText: "To determine the distance of a target object using 40 kHz ultrasonic pulse-echo time-of-flight (d = v*t/2) and temperature-dependent speed of sound in air.",
      apparatusList: "HC-SR04 Ultrasonic Transceiver Module (TRIG, ECHO, VCC, GND), Microcontroller Timing Unit, Graduated Acoustic Bench Rail, Movable Reflector Target.",
      kpis: [
        { label: "Target Distance", value: `${state.targetDistanceCm.toFixed(1)} cm` },
        { label: "Air Temperature", value: `${state.temperatureC.toFixed(1)} C` },
        { label: "Sound Speed", value: `${(state.measurement?.speedMs || 343.42).toFixed(2)} m/s` },
        { label: "Observations", value: String(state.observations.length) }
      ],
      columns: [
        { header: "#", dataKey: "id" },
        { header: "Ref (cm)", dataKey: "ref" },
        { header: "Time (us)", dataKey: "tof" },
        { header: "v (m/s)", dataKey: "spd" },
        { header: "Meas (cm)", dataKey: "meas" },
        { header: "Err (%)", dataKey: "err" }
      ],
      rows: state.observations.map((o) => ({
        id: `#${o.id}`,
        ref: o.refDistCm.toFixed(1),
        tof: o.tofUs !== null ? o.tofUs.toFixed(1) : "TIMEOUT",
        spd: o.speedMs.toFixed(1),
        meas: o.measDistCm !== null ? o.measDistCm.toFixed(2) : "NO ECHO",
        err: o.errorPct !== null ? `${o.errorPct.toFixed(2)}%` : "--"
      })),
      chartDataUrl: graphCanvas?.toDataURL("image/png") || null,
      conclusionText: `Ultrasonic distance measurements follow d = v*t/2 with v(T) = 331.3 + 0.606*T across ${state.observations.length} recorded trials.`
    });
  }

  function triggerSingleMeasurement() {
    evaluatePhysics(true);
    state.isSinglePinging = true;
    state.elapsedCycleMs = 1;
    state.pingProgress = 0.01;
    syncControlsAndHud();
    drawBenchCanvas();
    drawOscCanvas();
    resumeLoop();
  }

  function updateAll() {
    evaluatePhysics(false);
    syncControlsAndHud();
    drawBenchCanvas();
    drawOscCanvas();
    renderGraphCanvas();
  }

  function resetToDefaults() {
    const model = UDM_SENSOR_MODELS.hcsr04;
    state.sensorPowerOn = true;
    state.sensorModel = "hcsr04";
    state.targetPresent = true;
    state.surfaceType = "metal";
    state.reflectivity = 1.0;
    state.targetDistanceCm = 50.0;
    state.temperatureC = 20.0;
    state.targetAngleDeg = 0;
    state.frequencyKhz = model.frequencyKhz;
    state.triggerDurationUs = 10;
    state.timeoutUs = model.defaultTimeoutUs;
    state.minRangeCm = model.minRangeCm;
    state.maxRangeCm = model.maxRangeCm;
    state.noiseAmplitudeCm = 0.0;
    state.averagingCount = 1;
    state.pingIntervalMs = 1100;
    state.continuousPing = true;
    state.animationPaused = false;
    updateAll();
    resumeLoop();
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    const bindNumPair = (sliderId, inputId, getter, setter) => {
      const s = document.getElementById(sliderId);
      const n = document.getElementById(inputId);
      const handler = (raw) => {
        const val = Number(raw);
        if (!Number.isFinite(val)) return;
        setter(val);
        updateAll();
      };
      s?.addEventListener("input", (e) => handler(e.target.value));
      s?.addEventListener("change", (e) => handler(e.target.value));
      n?.addEventListener("change", (e) => handler(e.target.value));
    };

    bindNumPair("udm-slider-dist", "udm-input-dist", () => state.targetDistanceCm, (v) => {
      state.targetDistanceCm = Math.max(0.5, Math.min(550, v));
    });
    bindNumPair("udm-slider-temp", "udm-input-temp", () => state.temperatureC, (v) => {
      state.temperatureC = Math.max(-40, Math.min(85, v));
    });

    PRESETS_CM.forEach((p) => {
      document.getElementById(`udm-preset-${p}`)?.addEventListener("click", () => {
        state.targetDistanceCm = p;
        updateAll();
      });
    });

    document.getElementById("udm-btn-power")?.addEventListener("click", () => {
      state.sensorPowerOn = !state.sensorPowerOn;
      updateAll();
    });
    document.getElementById("udm-btn-trigger-ping")?.addEventListener("click", triggerSingleMeasurement);
    document.getElementById("udm-btn-continuous-ping")?.addEventListener("click", () => {
      state.continuousPing = !state.continuousPing;
      updateAll();
      if (state.continuousPing && !state.animationPaused) resumeLoop();
    });
    document.getElementById("udm-btn-pause-anim")?.addEventListener("click", () => {
      state.animationPaused = !state.animationPaused;
      updateAll();
      if (!state.animationPaused) resumeLoop();
    });
    document.getElementById("udm-btn-calibrate-reset")?.addEventListener("click", resetToDefaults);

    // Advanced Controls
    document.getElementById("udm-select-model")?.addEventListener("change", (e) => {
      const mKey = UDM_SENSOR_MODELS[e.target.value] ? e.target.value : "hcsr04";
      state.sensorModel = mKey;
      const mdl = UDM_SENSOR_MODELS[mKey];
      state.minRangeCm = mdl.minRangeCm;
      state.maxRangeCm = mdl.maxRangeCm;
      state.frequencyKhz = mdl.frequencyKhz;
      state.timeoutUs = mdl.defaultTimeoutUs;
      updateAll();
    });

    document.getElementById("udm-select-surface")?.addEventListener("change", (e) => {
      const val = e.target.value;
      if (val === "none") {
        state.targetPresent = false;
        state.surfaceType = "none";
        state.reflectivity = 0;
      } else {
        state.targetPresent = true;
        state.surfaceType = TARGET_SURFACES[val] ? val : "metal";
        state.reflectivity = TARGET_SURFACES[state.surfaceType].reflectivity;
      }
      updateAll();
    });

    document.getElementById("udm-slider-angle")?.addEventListener("input", (e) => {
      state.targetAngleDeg = Number(e.target.value) || 0;
      updateAll();
    });
    document.getElementById("udm-input-trig-us")?.addEventListener("change", (e) => {
      state.triggerDurationUs = Math.max(1, Math.min(200, Number(e.target.value) || 10));
      updateAll();
    });
    document.getElementById("udm-input-timeout-ms")?.addEventListener("change", (e) => {
      const ms = Math.max(2, Math.min(60, Number(e.target.value) || 30));
      state.timeoutUs = ms * 1000;
      updateAll();
    });
    document.getElementById("udm-input-freq")?.addEventListener("change", (e) => {
      state.frequencyKhz = Math.max(20, Math.min(100, Number(e.target.value) || 40));
      updateAll();
    });
    document.getElementById("udm-input-min-range")?.addEventListener("change", (e) => {
      state.minRangeCm = Math.max(1, Math.min(100, Number(e.target.value) || 2));
      updateAll();
    });
    document.getElementById("udm-input-max-range")?.addEventListener("change", (e) => {
      state.maxRangeCm = Math.max(50, Math.min(600, Number(e.target.value) || 400));
      updateAll();
    });
    document.getElementById("udm-slider-noise")?.addEventListener("input", (e) => {
      state.noiseAmplitudeCm = Number(e.target.value) || 0;
      evaluatePhysics(true);
      syncControlsAndHud();
      drawBenchCanvas();
      drawOscCanvas();
    });
    document.getElementById("udm-input-avg")?.addEventListener("change", (e) => {
      state.averagingCount = Math.max(1, Math.min(32, Math.round(Number(e.target.value) || 1)));
      updateAll();
    });
    document.getElementById("udm-input-interval-ms")?.addEventListener("change", (e) => {
      state.pingIntervalMs = Math.max(300, Math.min(3000, Number(e.target.value) || 1100));
      updateAll();
    });

    // Observations & Exports
    document.getElementById("udm-btn-record")?.addEventListener("click", recordObservation);
    document.getElementById("udm-btn-record-deck")?.addEventListener("click", recordObservation);
    document.getElementById("udm-btn-export-csv")?.addEventListener("click", exportCsv);
    document.getElementById("udm-btn-export-pdf")?.addEventListener("click", exportPdf);
    document.getElementById("udm-btn-clear")?.addEventListener("click", () => {
      if (!state.observations.length) {
        showToast("Observation logbook is already empty.");
        return;
      }
      if (!window.confirm("Clear all recorded Ultrasonic Sensor observations?")) return;
      state.observations = [];
      renderObservations();
      renderGraphCanvas();
      updateCalibrationStats();
      checkChallenges();
    });

    // Interactive pointer drag on target rail
    const updateDistFromPointer = (ev) => {
      if (!benchCanvas) return;
      const rect = benchCanvas.getBoundingClientRect();
      const xLogical = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 920;
      const railLeft = 248;
      const railRight = 894;
      const maxRailCm = Math.max(400, state.maxRangeCm);
      const frac = Math.max(0.01, Math.min(1, (xLogical - railLeft) / (railRight - railLeft)));
      state.targetDistanceCm = Math.round(frac * maxRailCm * 2) / 2;
      updateAll();
    };

    benchCanvas?.addEventListener("pointerdown", (e) => {
      draggingTarget = true;
      updateDistFromPointer(e);
    });
    window.addEventListener("pointermove", (e) => {
      if (draggingTarget && isSectionVisible()) updateDistFromPointer(e);
    });
    window.addEventListener("pointerup", () => {
      draggingTarget = false;
    });
  }

  function stepAnimation(ts) {
    if (!isSectionVisible() || state.animationPaused || document.hidden) {
      animFrameId = null;
      state.lastFrameMs = 0;
      return;
    }

    if (!state.lastFrameMs) state.lastFrameMs = ts;
    const dt = Math.min(80, Math.max(0, ts - state.lastFrameMs));
    state.lastFrameMs = ts;

    if (state.sensorPowerOn && (state.continuousPing || state.isSinglePinging)) {
      state.elapsedCycleMs += dt;
      if (state.continuousPing) {
        if (state.elapsedCycleMs >= state.pingIntervalMs) {
          state.elapsedCycleMs %= state.pingIntervalMs;
          evaluatePhysics(true);
          syncControlsAndHud();
          drawOscCanvas();
        }
        state.pingProgress = state.elapsedCycleMs / state.pingIntervalMs;
      } else if (state.isSinglePinging) {
        const singleDur = Math.max(450, Math.min(1100, state.pingIntervalMs));
        state.pingProgress = Math.min(1, state.elapsedCycleMs / singleDur);
        if (state.pingProgress >= 1) {
          state.isSinglePinging = false;
          state.pingProgress = 0;
        }
      }
    } else {
      state.pingProgress = 0;
    }

    drawBenchCanvas();

    if (state.sensorPowerOn && (state.continuousPing || state.isSinglePinging) && !state.animationPaused) {
      animFrameId = requestAnimationFrame(stepAnimation);
    } else {
      animFrameId = null;
      state.lastFrameMs = 0;
    }
  }

  function pauseLoop() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    state.lastFrameMs = 0;
  }

  function resumeLoop() {
    if (animFrameId || state.animationPaused || !isSectionVisible()) return;
    if (state.sensorPowerOn && (state.continuousPing || state.isSinglePinging)) {
      state.lastFrameMs = 0;
      animFrameId = requestAnimationFrame(stepAnimation);
    }
  }

  function hydrateChallenges(completedIds = []) {
    const s = new Set(completedIds);
    if (s.has("ultrasonic-sensor.echoLocator") || s.has("udm-ch-1")) {
      state.challengesCompleted.add("echoLocator");
      document.getElementById("udm-ch-1")?.classList.add("completed");
      const t = document.getElementById("udm-ch-tag-1");
      if (t) { t.className = "challenge-status-tag completed"; t.textContent = "Completed (+50 XP)"; }
    }
    if (s.has("ultrasonic-sensor.calibrationMaster") || s.has("udm-ch-2")) {
      state.challengesCompleted.add("calibrationMaster");
      document.getElementById("udm-ch-2")?.classList.add("completed");
      const t = document.getElementById("udm-ch-tag-2");
      if (t) { t.className = "challenge-status-tag completed"; t.textContent = "Completed (+100 XP)"; }
    }
    if (s.has("ultrasonic-sensor.thermalVelocity") || s.has("udm-ch-3")) {
      state.challengesCompleted.add("thermalVelocity");
      document.getElementById("udm-ch-3")?.classList.add("completed");
      const t = document.getElementById("udm-ch-tag-3");
      if (t) { t.className = "challenge-status-tag completed"; t.textContent = "Completed (+75 XP)"; }
    }
  }

  return {
    init() {
      benchCanvas = document.getElementById("udm-bench-canvas");
      benchCtx = benchCanvas?.getContext("2d") || null;
      oscCanvas = document.getElementById("udm-osc-canvas");
      oscCtx = oscCanvas?.getContext("2d") || null;
      graphCanvas = document.getElementById("udm-graph-canvas");
      graphCtx = graphCanvas?.getContext("2d") || null;

      bindEvents();
      updateAll();
      renderObservations();
      updateCalibrationStats();

      simulationModeManager.registerLifecycle("ultrasonic-sensor", {
        pause: pauseLoop,
        resume: resumeLoop
      });
      resumeLoop();
    },
    renderAll() {
      updateAll();
      renderObservations();
      updateCalibrationStats();
      resumeLoop();
    },
    hydrateChallenges,
    getState: () => ({
      ...state,
      speedOfSoundMs: state.measurement?.speedMs ?? null,
      timeOfFlightUs: state.measurement?.measuredTimeUs ?? null,
      measuredDistanceCm: state.measurement?.measuredDistanceCm ?? null,
      echoDetected: state.measurement?.echoDetected ?? false,
      observationsCount: state.observations.length
    }),
    pause: pauseLoop,
    resume: resumeLoop,
    destroy: pauseLoop
  };
}
