/**
 * PhysiX — Experiment 13: Resistance Temperature Detector (RTD) Laboratory
 * Powered by pure IEC 60751 Callendar-Van Dusen engine (rtd-sensor-physics.js).
 * Realistic Thermal Bath + Immersion Probe + 2/3/4-Wire Lead Harness + DMM Apparatus,
 * Mode A (T->R) & Mode B (R->T Inversion), 3 Live Graphs, Observation Log, CSV/PDF Export.
 */

import { generateLabReportPdf } from "./pdf-export.js";
import { ensureDprCanvas, simulationModeManager } from "./simulation-mode.js";
import {
  IEC60751_COEFFICIENTS,
  RTD_TYPES,
  computeRtdResistance,
  stepFirstOrderThermal,
  calculateRtdMeasurement
} from "./rtd-sensor-physics.js";

export function createRtdSensorExperiment(callbacks = {}) {
  const {
    onXpAwarded,
    onExperimentRecorded,
    onChallengeCompleted,
    showToast = () => {},
    unlockBadge
  } = callbacks;

  const state = {
    // Default initial state preserved for scripts/test-rtd-sensor.js contract
    sensorId: "pt100",
    customR0: 500,
    temperatureC: 25,
    probeTempC: 25,
    mode: "temp_to_res", // "temp_to_res" | "res_to_temp"
    inputResistanceOhm: 109.735,
    excitationMa: 1,
    wiring: "4-wire",
    powerOn: true,
    leadResistancePerWireOhm: 0.35,
    threeWireMismatchOhm: 0.015,
    calibrationOffsetOhm: 0.0,
    noiseStdOhm: 0.0,
    enableSelfHeating: false,
    adcBits: 0,
    thermalMode: "immediate", // "immediate" | "first_order"
    tauSec: 1.5,
    voltageUnit: "mV",

    // Latest physics snapshot
    measurement: null,

    // Observations & Challenges
    observations: [],
    challenges: {
      calibrationSweep: false,
      determineTcr: false,
      leadCompensation: false
    },
    calculatedTcr: 0,
    calculatedErrorPct: 0,
    noiseStepIdx: 0
  };

  let apparatusCanvas = null;
  let apparatusCtx = null;
  let graphCanvas = null;
  let graphCtx = null;
  let graphInvCanvas = null;
  let graphInvCtx = null;
  let graphErrCanvas = null;
  let graphErrCtx = null;
  let eventsBound = false;
  let animFrameId = null;
  let lastFrameMs = 0;

  function getActiveModel() {
    const base = RTD_TYPES[state.sensorId] || RTD_TYPES.pt100;
    const r0 = state.sensorId === "custom" ? Math.max(1, Number(state.customR0) || 500) : base.r0;
    return { ...base, r0 };
  }

  function isSectionVisible() {
    const sec = document.getElementById("exp-rtd-sensor-section");
    return Boolean(sec && !sec.classList.contains("hidden"));
  }

  function evaluatePhysics(withNoiseSample = false) {
    let nUnit = 0;
    if (withNoiseSample && state.noiseStdOhm > 0) {
      state.noiseStepIdx = (state.noiseStepIdx + 1) % 360;
      nUnit = Math.sin(state.noiseStepIdx * 0.93);
    }
    const activeTemp = state.thermalMode === "first_order" ? state.probeTempC : state.temperatureC;
    const res = calculateRtdMeasurement({
      sensorId: state.sensorId,
      customR0: state.customR0,
      powerOn: state.powerOn,
      mode: state.mode,
      temperatureC: activeTemp,
      inputResistanceOhm: state.inputResistanceOhm,
      wiring: state.wiring,
      excitationMa: state.excitationMa,
      leadResistancePerWireOhm: state.leadResistancePerWireOhm,
      threeWireMismatchOhm: state.threeWireMismatchOhm,
      calibrationOffsetOhm: state.calibrationOffsetOhm,
      noiseStdOhm: state.noiseStdOhm,
      noiseSampleUnit: nUnit,
      enableSelfHeating: state.enableSelfHeating,
      adcBits: state.adcBits
    });
    state.measurement = res;
    if (state.mode === "res_to_temp" && res.valid) {
      state.temperatureC = res.trueTempC;
      state.probeTempC = res.trueTempC;
    }
    return res;
  }

  function renderChallenges() {
    const list = document.getElementById("rtd-missions-list");
    if (!list) return;
    const missions = [
      ["calibrationSweep", "Calibration sweep", "Record five distinct bath temperatures.", "+100 XP"],
      ["determineTcr", "Determine platinum TCR", "Fit four or more points from 0 to 100 C within 2% of nominal alpha.", "+200 XP"],
      ["leadCompensation", "Lead-wire compensation", "Compare two-wire and four-wire readings at the same temperature.", "+150 XP"]
    ];
    list.innerHTML = missions
      .map(
        ([key, title, description, reward]) => `
      <div class="rtd-mission ${state.challenges[key] ? "completed" : ""}">
        <div><strong>${state.challenges[key] ? "[Done] " : ""}${title}</strong><p>${description}</p></div>
        <span>${reward}</span>
      </div>`
      )
      .join("");
  }

  function completeChallenge(key, challengeId, xp, name, badgeId, badgeTitle) {
    if (state.challenges[key]) return;
    state.challenges[key] = true;
    renderChallenges();
    if (typeof onChallengeCompleted === "function") {
      onChallengeCompleted({ challengeId, xp, name, title: name, badgeId, badgeTitle });
    } else {
      onXpAwarded?.(xp, name);
      if (badgeId) unlockBadge?.(badgeId, badgeTitle);
    }
    showToast(`Challenge complete: ${name} (+${xp} XP)`);
  }

  function getCurrentSensorObservations() {
    return state.observations
      .filter((o) => o.sensorId === state.sensorId)
      .sort((a, b) => a.temperatureC - b.temperatureC);
  }

  function fitLine(points) {
    if (points.length < 2) return null;
    const n = points.length;
    const sx = points.reduce((s, p) => s + p.temperatureC, 0);
    const sy = points.reduce((s, p) => s + p.correctedOhm, 0);
    const sxy = points.reduce((s, p) => s + p.temperatureC * p.correctedOhm, 0);
    const sxx = points.reduce((s, p) => s + p.temperatureC * p.temperatureC, 0);
    const den = n * sxx - sx * sx;
    if (den === 0) return null;
    const slope = (n * sxy - sx * sy) / den;
    const intercept = (sy - slope * sx) / n;
    return Number.isFinite(slope) && Number.isFinite(intercept) ? { slope, intercept } : null;
  }

  function renderApparatus() {
    if (!apparatusCanvas || !apparatusCtx) return;
    const w = 860;
    const h = 300;
    ensureDprCanvas(apparatusCanvas, apparatusCtx, w, h);
    const ctx = apparatusCtx;
    const m = state.measurement || evaluatePhysics(false);
    const model = getActiveModel();
    const activeTemp = state.thermalMode === "first_order" ? state.probeTempC : state.temperatureC;

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, w, h);

    // -----------------------------------------------------------------
    // 1. TEMPERATURE-CONTROLLED BATH / HEATING CHAMBER (LEFT: x 22..294)
    // -----------------------------------------------------------------
    const bath = { x: 24, y: 54, w: 268, h: 204 };
    ctx.fillStyle = "#e2e8f0";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bath.x, bath.y, bath.w, bath.h, 12);
    ctx.fill();
    ctx.stroke();

    // Fluid / Chamber cavity color shifts smoothly with temperature
    const heatT = Math.max(0, Math.min(1, (activeTemp + 50) / 300));
    const fluidColor =
      activeTemp < 0
        ? "rgba(56, 189, 248, 0.25)"
        : activeTemp < 60
        ? "rgba(20, 184, 166, 0.22)"
        : "rgba(249, 115, 22, 0.26)";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bath.x + 14, bath.y + 34, bath.w - 28, bath.h - 52);
    ctx.fillStyle = fluidColor;
    ctx.fillRect(bath.x + 14, bath.y + 72, bath.w - 28, bath.h - 90);
    ctx.strokeStyle = "#94a3b8";
    ctx.strokeRect(bath.x + 14, bath.y + 34, bath.w - 28, bath.h - 52);

    // Immersion Heater Coil at bottom of bath
    ctx.strokeStyle = activeTemp > 35 ? "#ea580c" : "#64748b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let cx = bath.x + 36; cx <= bath.x + 124; cx += 16) {
      ctx.arc(cx, bath.y + bath.h - 32, 7, 0, Math.PI, false);
    }
    ctx.stroke();

    // Chamber Title & Reference Thermometer Display
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("THERMAL BATH / CHAMBER", bath.x + 14, bath.y + 20);

    // Reference Temperature Readout Pill inside chamber header
    ctx.fillStyle = "#090d16";
    ctx.beginPath();
    ctx.roundRect(bath.x + 24, bath.y + 42, 128, 34, 6);
    ctx.fill();
    ctx.fillStyle = activeTemp < 0 ? "#38bdf8" : heatT > 0.45 ? "#fb923c" : "#4ade80";
    ctx.font = "800 13px 'JetBrains Mono', monospace";
    ctx.fillText(`REF: ${activeTemp.toFixed(1)} C`, bath.x + 32, bath.y + 63);

    // Stainless-steel RTD Immersion Probe + Wound Platinum Coil Element
    const probeX = bath.x + 176;
    ctx.fillStyle = "#64748b";
    ctx.fillRect(probeX - 7, 26, 14, 176);
    ctx.strokeStyle = "#334155";
    ctx.strokeRect(probeX - 7, 26, 14, 176);

    // Sensing tip housing + platinum filament spiral
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(probeX - 10, 174, 20, 46, 8);
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let wy = 182; wy <= 212; wy += 5) {
      ctx.moveTo(probeX - 5, wy);
      ctx.lineTo(probeX + 5, wy + 2.5);
    }
    ctx.stroke();

    ctx.fillStyle = "#4c1d95";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${model.name} Probe`, probeX - 38, 166);

    // -----------------------------------------------------------------
    // 2. TERMINAL BLOCK & 2 / 3 / 4 WIRE LEAD HARNESS (x: 292..542)
    // -----------------------------------------------------------------
    const term = { x: 356, y: 74, w: 120, h: 168 };
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(term.x, term.y, term.w, term.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${state.wiring.toUpperCase()} BRIDGE`, term.x + term.w / 2, term.y + 20);
    ctx.fillStyle = "#6d28d9";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(`R_lead = ${(m.leadAddedOhm ?? 0).toFixed(3)} Ohm`, term.x + term.w / 2, term.y + 36);

    const wireSpecs =
      state.wiring === "2-wire"
        ? [
            { label: "I+ / V+ (Lead 1)", y: term.y + 72, col: "#dc2626" },
            { label: "I- / V- (Lead 2)", y: term.y + 132, col: "#0f172a" }
          ]
        : state.wiring === "3-wire"
        ? [
            { label: "L1 (+I Drive)", y: term.y + 62, col: "#dc2626" },
            { label: "L2 (Sense Ref)", y: term.y + 102, col: "#d97706" },
            { label: "L3 (-Return)", y: term.y + 142, col: "#0f172a" }
          ]
        : [
            { label: "I+ (Force)", y: term.y + 56, col: "#dc2626" },
            { label: "V+ (Sense)", y: term.y + 84, col: "#6d28d9" },
            { label: "V- (Sense)", y: term.y + 114, col: "#0284c7" },
            { label: "I- (Return)", y: term.y + 142, col: "#0f172a" }
          ];

    wireSpecs.forEach((ws) => {
      ctx.strokeStyle = ws.col;
      ctx.lineWidth = 2.6;
      // Lead from Probe head (probeX, 26) -> Terminal block
      ctx.beginPath();
      ctx.moveTo(probeX, 26);
      ctx.lineTo(318, 26);
      ctx.lineTo(318, ws.y);
      ctx.lineTo(term.x, ws.y);
      ctx.stroke();

      // Lead from Terminal block -> Instrument Deck
      ctx.beginPath();
      ctx.moveTo(term.x + term.w, ws.y);
      ctx.lineTo(548, ws.y);
      ctx.stroke();

      ctx.fillStyle = "#1e293b";
      ctx.font = "700 9px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(ws.label, term.x + term.w / 2, ws.y + 3);
    });

    // -----------------------------------------------------------------
    // 3. CONSTANT-CURRENT EXCITATION + DIGITAL MULTIMETER (RIGHT x: 548..838)
    // -----------------------------------------------------------------
    const dmm = { x: 548, y: 46, w: 288, h: 214 };
    const dGrad = ctx.createLinearGradient(dmm.x, dmm.y, dmm.x, dmm.y + dmm.h);
    dGrad.addColorStop(0, "#ffffff");
    dGrad.addColorStop(1, "#e2e8f0");
    ctx.fillStyle = dGrad;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(dmm.x, dmm.y, dmm.w, dmm.h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10.5px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("CONSTANT-CURRENT DMM UNIT", dmm.x + 14, dmm.y + 22);

    ctx.fillStyle = state.powerOn ? "#16a34a" : "#dc2626";
    ctx.beginPath();
    ctx.arc(dmm.x + dmm.w - 18, dmm.y + 18, 5, 0, Math.PI * 2);
    ctx.fill();

    // High-Contrast Digital LCD Readout
    ctx.fillStyle = "#090d16";
    ctx.strokeStyle = "#334155";
    ctx.beginPath();
    ctx.roundRect(dmm.x + 14, dmm.y + 34, dmm.w - 28, 122, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = state.powerOn ? "#4ade80" : "#f87171";
    ctx.font = "700 9.5px 'JetBrains Mono', monospace";
    ctx.fillText(state.powerOn ? `I_ex: ${state.excitationMa.toFixed(2)} mA | ${state.wiring}` : "SUPPLY OFF", dmm.x + 24, dmm.y + 52);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 22px 'JetBrains Mono', monospace";
    const rTxt = m.valid && m.measuredResistanceOhm !== null ? `${m.measuredResistanceOhm.toFixed(3)} Ohm` : "--- Ohm";
    ctx.fillText(rTxt, dmm.x + 24, dmm.y + 88);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 12.5px 'JetBrains Mono', monospace";
    const vTxt =
      m.valid && m.voltageMv !== null
        ? state.voltageUnit === "V"
          ? `V_sense: ${m.voltageV.toFixed(4)} V`
          : `V_sense: ${m.voltageMv.toFixed(3)} mV`
        : "V_sense: ---";
    ctx.fillText(vTxt, dmm.x + 24, dmm.y + 114);

    ctx.fillStyle = "#c4b5fd";
    ctx.font = "700 11.5px 'JetBrains Mono', monospace";
    const tEstTxt = m.valid && m.estimatedTempC !== null ? `T_calc: ${m.estimatedTempC.toFixed(2)} C` : "T_calc: ---";
    ctx.fillText(tEstTxt, dmm.x + 24, dmm.y + 138);

    // Bottom info banner inside DMM chassis
    ctx.fillStyle = "#334155";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.fillText(`R0 = ${model.r0.toFixed(1)} Ohm | Model: IEC 60751`, dmm.x + 16, dmm.y + 182);
    ctx.fillStyle = "#6d28d9";
    ctx.fillText(`Mode: ${state.mode === "res_to_temp" ? "R -> T Inversion" : "T -> R Calibration"}`, dmm.x + 16, dmm.y + 198);
  }

  function drawAllGraphs() {
    const model = getActiveModel();
    const obs = getCurrentSensorObservations();
    const fit = fitLine(obs);
    const m = state.measurement || evaluatePhysics(false);
    const activeTemp = state.thermalMode === "first_order" ? state.probeTempC : state.temperatureC;

    // 1. GRAPH 1: RTD Resistance vs Temperature (#rtd-graph-canvas)
    if (graphCanvas && graphCtx) {
      const w = 460, h = 275;
      ensureDprCanvas(graphCanvas, graphCtx, w, h);
      const ctx = graphCtx;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      const p = { l: 56, r: 16, t: 28, b: 38 };
      const pw = w - p.l - p.r, ph = h - p.t - p.b;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(p.l, p.t, pw, ph);
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(p.l, p.t, pw, ph);

      const minT = -100, maxT = 300;
      const minR = model.r0 * 0.55, maxR = model.r0 * 2.2;
      const xOf = (t) => p.l + ((t - minT) / (maxT - minT)) * pw;
      const yOf = (r) => p.t + ph - ((r - minR) / (maxR - minR)) * ph;

      ctx.strokeStyle = "rgba(148,163,184,0.22)";
      ctx.fillStyle = "#64748b";
      ctx.font = "500 9px 'JetBrains Mono', monospace";
      for (let i = 0; i <= 4; i++) {
        const tv = minT + (i / 4) * (maxT - minT);
        const rv = minR + (i / 4) * (maxR - minR);
        ctx.beginPath();
        ctx.moveTo(xOf(tv), p.t);
        ctx.lineTo(xOf(tv), p.t + ph);
        ctx.moveTo(p.l, yOf(rv));
        ctx.lineTo(w - p.r, yOf(rv));
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.fillText(`${Math.round(tv)}`, xOf(tv), p.t + ph + 13);
        ctx.textAlign = "right";
        ctx.fillText(`${Math.round(rv)}`, p.l - 5, yOf(rv) + 3);
      }

      ctx.strokeStyle = "#6d28d9";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let t = minT; t <= maxT; t += 4) {
        const r = computeRtdResistance(t, model.r0);
        if (t === minT) ctx.moveTo(xOf(t), yOf(r));
        else ctx.lineTo(xOf(t), yOf(r));
      }
      ctx.stroke();

      if (fit && obs.length >= 2) {
        ctx.strokeStyle = "#d97706";
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(xOf(minT), yOf(fit.slope * minT + fit.intercept));
        ctx.lineTo(xOf(maxT), yOf(fit.slope * maxT + fit.intercept));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      obs.forEach((o) => {
        ctx.fillStyle = "#0284c7";
        ctx.beginPath();
        ctx.arc(xOf(o.temperatureC), yOf(o.correctedOhm), 4, 0, Math.PI * 2);
        ctx.fill();
      });

      if (m.valid && m.measuredResistanceOhm !== null) {
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(xOf(activeTemp), yOf(m.measuredResistanceOhm), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 11px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`1. Resistance vs Temperature (${model.name})`, p.l, 18);
    }

    // 2. GRAPH 2: Temperature vs Measured Resistance (#rtd-graph-inv-canvas)
    if (graphInvCanvas && graphInvCtx) {
      const w = 460, h = 275;
      ensureDprCanvas(graphInvCanvas, graphInvCtx, w, h);
      const ctx = graphInvCtx;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      const p = { l: 56, r: 16, t: 28, b: 38 };
      const pw = w - p.l - p.r, ph = h - p.t - p.b;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(p.l, p.t, pw, ph);
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(p.l, p.t, pw, ph);

      const minT = -100, maxT = 300;
      const minR = model.r0 * 0.55, maxR = model.r0 * 2.2;
      const xOf = (r) => p.l + ((r - minR) / (maxR - minR)) * pw;
      const yOf = (t) => p.t + ph - ((t - minT) / (maxT - minT)) * ph;

      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let t = minT; t <= maxT; t += 4) {
        const r = computeRtdResistance(t, model.r0);
        if (t === minT) ctx.moveTo(xOf(r), yOf(t));
        else ctx.lineTo(xOf(r), yOf(t));
      }
      ctx.stroke();

      if (m.valid && m.measuredResistanceOhm !== null && m.estimatedTempC !== null) {
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(xOf(m.measuredResistanceOhm), yOf(m.estimatedTempC), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 11px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("2. Estimated Temperature T(R) vs Resistance (Ohm)", p.l, 18);
    }

    // 3. GRAPH 3: Measurement Error vs Temperature (#rtd-graph-err-canvas)
    if (graphErrCanvas && graphErrCtx) {
      const w = 460, h = 275;
      ensureDprCanvas(graphErrCanvas, graphErrCtx, w, h);
      const ctx = graphErrCtx;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      const p = { l: 56, r: 16, t: 28, b: 38 };
      const pw = w - p.l - p.r, ph = h - p.t - p.b;
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(p.l, p.t, pw, ph);
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(p.l, p.t, pw, ph);

      const minT = -100, maxT = 300;
      const errPts = [];
      let maxAbsErr = 2.0;
      for (let t = minT; t <= maxT; t += 10) {
        const sim = calculateRtdMeasurement({
          sensorId: state.sensorId,
          customR0: state.customR0,
          temperatureC: t,
          wiring: state.wiring,
          excitationMa: state.excitationMa,
          leadResistancePerWireOhm: state.leadResistancePerWireOhm,
          threeWireMismatchOhm: state.threeWireMismatchOhm,
          calibrationOffsetOhm: state.calibrationOffsetOhm,
          enableSelfHeating: state.enableSelfHeating,
          adcBits: state.adcBits
        });
        const e = sim.valid ? sim.tempErrorC : 0;
        errPts.push({ t, e });
        maxAbsErr = Math.max(maxAbsErr, Math.abs(e) * 1.2);
      }

      const xOf = (t) => p.l + ((t - minT) / (maxT - minT)) * pw;
      const yOf = (e) => p.t + ph / 2 - (e / maxAbsErr) * (ph * 0.45);

      ctx.strokeStyle = "#94a3b8";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p.l, yOf(0));
      ctx.lineTo(w - p.r, yOf(0));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2;
      ctx.beginPath();
      errPts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(xOf(pt.t), yOf(pt.e));
        else ctx.lineTo(xOf(pt.t), yOf(pt.e));
      });
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font = "700 11px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`3. Temperature Error Delta-T (C) [${state.wiring}] (Max +- ${maxAbsErr.toFixed(1)} C)`, p.l, 18);
    }
  }

  function updateTelemetry() {
    const model = getActiveModel();
    const m = state.measurement || evaluatePhysics(false);
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    const activeTemp = state.thermalMode === "first_order" ? state.probeTempC : state.temperatureC;

    set("rtd-current-temp", `${activeTemp.toFixed(1)} °C`);
    set("rtd-current-rtd-ohm", m.valid && m.rtdResistanceOhm !== null ? `${m.rtdResistanceOhm.toFixed(3)} Ω` : "--");
    set("rtd-current-resistance", m.valid && m.measuredResistanceOhm !== null ? `${m.measuredResistanceOhm.toFixed(model.r0 === 100 ? 2 : 1)} Ω` : "--");
    set("rtd-current-lead", `${(m.leadAddedOhm ?? 0).toFixed(3)} Ω`);
    set("rtd-self-heating", `${(m.selfHeatingDeltaC ?? 0).toFixed(3)} °C`);

    // Full 10 outputs
    set("rtd-kpi-sensor", model.name);
    set("rtd-kpi-temp", `${activeTemp.toFixed(1)} °C`);
    set("rtd-kpi-resistance", m.valid && m.measuredResistanceOhm !== null ? `${m.measuredResistanceOhm.toFixed(3)} Ω` : "--");
    set("rtd-kpi-rtd-ohm", m.valid && m.rtdResistanceOhm !== null ? `${m.rtdResistanceOhm.toFixed(3)} Ω` : "--");
    set("rtd-kpi-r0", `${model.r0.toFixed(1)} Ω`);
    set("rtd-kpi-delta-r", m.valid && m.deltaROhm !== null ? `${m.deltaROhm >= 0 ? "+" : ""}${m.deltaROhm.toFixed(3)} Ω` : "--");
    set("rtd-kpi-current", `${state.powerOn ? state.excitationMa.toFixed(2) : "0.00"} mA`);
    set(
      "rtd-kpi-voltage",
      m.valid && m.voltageMv !== null
        ? state.voltageUnit === "V"
          ? `${m.voltageV.toFixed(4)} V`
          : `${m.voltageMv.toFixed(3)} mV`
        : "--"
    );
    set("rtd-kpi-wiring", state.wiring);
    set("rtd-kpi-status", m.statusLabel || "Ready");
    set("rtd-kpi-tcr", state.calculatedTcr > 0 ? `${state.calculatedTcr.toFixed(6)} °C⁻¹` : "—");
    set(
      "rtd-kpi-error",
      m.valid && m.tempErrorC !== null
        ? `${m.tempErrorC >= 0 ? "+" : ""}${m.tempErrorC.toFixed(3)} °C`
        : state.calculatedTcr > 0
        ? `${state.calculatedErrorPct.toFixed(2)}%`
        : "—"
    );
    set("rtd-kpi-count", `${state.observations.length} readings`);

    set("rtd-temp-slider-val", `${state.temperatureC.toFixed(1)} °C`);
    set("rtd-current-slider-val", `${state.excitationMa.toFixed(1)} mA`);

    const syncVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = String(v);
    };
    syncVal("rtd-temp-slider", state.temperatureC);
    syncVal("rtd-input-temp", state.temperatureC.toFixed(1));
    syncVal("rtd-current-slider", state.excitationMa);
    syncVal("rtd-sensor-select", state.sensorId);
    syncVal("rtd-wiring-select", state.wiring);
    syncVal("rtd-mode-select", state.mode);

    document.getElementById("rtd-custom-r0-wrap")?.classList.toggle("hidden", state.sensorId !== "custom");
    document.getElementById("rtd-mode-b-wrap")?.classList.toggle("hidden", state.mode !== "res_to_temp");

    const pwrBtn = document.getElementById("rtd-btn-power");
    if (pwrBtn) {
      pwrBtn.textContent = state.powerOn ? "Supply ON" : "Supply OFF";
      pwrBtn.classList.toggle("active", state.powerOn);
    }
    document.getElementById("rtd-power-led")?.classList.toggle("active", state.powerOn);
  }

  function renderTable() {
    const body = document.getElementById("rtd-obs-table-body");
    const empty = document.getElementById("rtd-obs-empty");
    const badge = document.getElementById("rtd-obs-count-badge");
    if (!body) return;
    empty?.classList.toggle("hidden", state.observations.length > 0);
    if (badge) badge.textContent = `${state.observations.length} readings`;
    body.innerHTML = state.observations
      .map(
        (o, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${o.sensorName}</td>
        <td>${o.temperatureC.toFixed(1)} °C</td>
        <td>${o.rawOhm.toFixed(3)} Ω</td>
        <td>${o.correctedOhm.toFixed(3)} Ω</td>
        <td>${o.estimatedTempC !== null ? o.estimatedTempC.toFixed(2) : "--"} °C</td>
        <td>${o.wiring}</td>
      </tr>`
      )
      .join("");
  }

  function updateAnalysisAndChallenges() {
    const obs = getCurrentSensorObservations();
    const tcrPoints = obs.filter((o) => o.temperatureC >= 0 && o.temperatureC <= 100);
    const fit = fitLine(tcrPoints);
    state.calculatedTcr = fit && fit.intercept > 0 ? fit.slope / fit.intercept : 0;
    state.calculatedErrorPct =
      state.calculatedTcr > 0
        ? Math.abs((state.calculatedTcr - IEC60751_COEFFICIENTS.nominalTcr) / IEC60751_COEFFICIENTS.nominalTcr) * 100
        : 0;

    drawAllGraphs();
    updateTelemetry();

    const distinctTemps = new Set(state.observations.map((o) => o.temperatureC.toFixed(1)));
    if (distinctTemps.size >= 5) {
      completeChallenge("calibrationSweep", "rtd.calibrationSweep", 100, "RTD Calibration Sweep");
    }
    const distinctTcr = new Set(tcrPoints.map((o) => o.temperatureC.toFixed(1)));
    if (distinctTcr.size >= 4 && state.calculatedErrorPct <= 2) {
      completeChallenge("determineTcr", "rtd.determineTcr", 200, "Platinum TCR Determination", "badge-rtd-calibration", "Precision Calibrator");
    }
    const twoW = state.observations.find((o) => Math.abs(o.temperatureC - state.temperatureC) < 0.2 && o.wiring === "2-wire");
    const fourW = state.observations.find((o) => Math.abs(o.temperatureC - state.temperatureC) < 0.2 && o.wiring === "4-wire");
    if (twoW && fourW && twoW.rawOhm - fourW.rawOhm >= 0.4) {
      completeChallenge("leadCompensation", "rtd.leadCompensation", 150, "Lead-Wire Compensation", null, null);
    }
    renderChallenges();
  }

  function renderAll() {
    evaluatePhysics(false);
    renderApparatus();
    renderTable();
    updateAnalysisAndChallenges();
  }

  function recordMeasurement() {
    if (!state.powerOn) {
      showToast("Turn on the excitation supply before recording.");
      return;
    }
    const m = evaluatePhysics(true);
    if (!m.valid) {
      showToast(m.statusLabel || "Invalid RTD state.");
      return;
    }
    const obs = {
      sensorId: state.sensorId,
      sensorName: getActiveModel().name,
      temperatureC: m.trueTempC,
      rawOhm: m.measuredResistanceOhm,
      correctedOhm: m.rtdResistanceOhm,
      estimatedTempC: m.estimatedTempC,
      wiring: state.wiring,
      excitationMa: state.excitationMa,
      timestamp: new Date().toISOString()
    };
    state.observations.push(obs);
    onExperimentRecorded?.("rtd-sensor", {
      experimentName: "Resistance Temperature Detector (RTD)",
      completed: true,
      trial: state.observations.length,
      sensor: obs.sensorName,
      temperatureC: obs.temperatureC,
      resistanceOhm: obs.rawOhm,
      correctedResistanceOhm: obs.correctedOhm,
      estimatedTemperatureC: obs.estimatedTempC,
      wiring: obs.wiring
    });
    showToast(`Recorded ${obs.sensorName}: ${obs.rawOhm.toFixed(3)} Ohm at ${obs.temperatureC.toFixed(1)} C`);
    renderAll();
  }

  function exportCsv() {
    if (!state.observations.length) {
      showToast("No RTD readings available to export.");
      return;
    }
    const rows = [
      ["Trial", "Sensor", "Bath Temp (C)", "Measured R (ohm)", "Corrected R (ohm)", "Estimated T (C)", "Wiring", "Excitation (mA)", "Timestamp"],
      ...state.observations.map((o, i) => [
        i + 1,
        o.sensorName,
        o.temperatureC.toFixed(2),
        o.rawOhm.toFixed(3),
        o.correctedOhm.toFixed(3),
        o.estimatedTempC !== null ? o.estimatedTempC.toFixed(3) : "--",
        o.wiring,
        o.excitationMa.toFixed(1),
        o.timestamp
      ])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
    link.download = `RTD_Calibration_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.dispatchEvent(new CustomEvent("physix:csv-exported"));
  }

  function exportPdf() {
    if (!state.observations.length) {
      showToast("Record at least one RTD reading before exporting a report.");
      return;
    }
    generateLabReportPdf({
      labTitle: "Resistance Temperature Detector Calibration",
      labSubtitle: "IEC 60751 Callendar-Van Dusen Calibration & Lead Compensation",
      experimentCode: "EXP-13-RTD-SENSOR",
      experimentId: "rtd-sensor",
      stats: [
        { label: "Active sensor", value: getActiveModel().name },
        { label: "Recorded readings", value: String(state.observations.length) },
        { label: "Measured TCR", value: state.calculatedTcr > 0 ? `${state.calculatedTcr.toFixed(6)} C^-1` : "Pending" },
        { label: "TCR relative error", value: state.calculatedTcr > 0 ? `${state.calculatedErrorPct.toFixed(2)}%` : "Pending" }
      ],
      tableHeaders: ["Trial", "Sensor", "Bath T (C)", "Measured R (Ohm)", "Corrected R (Ohm)", "Estimated T (C)", "Wiring"],
      tableRows: state.observations.map((o, i) => [
        String(i + 1),
        o.sensorName,
        o.temperatureC.toFixed(1),
        o.rawOhm.toFixed(3),
        o.correctedOhm.toFixed(3),
        o.estimatedTempC !== null ? o.estimatedTempC.toFixed(2) : "--",
        o.wiring
      ]),
      conclusions: [
        "Platinum resistance thermometer behavior followed IEC 60751 Callendar-Van Dusen over -200 to +850 C.",
        "2-wire series lead resistance, 3-wire symmetry compensation, and 4-wire Kelvin sensing were compared."
      ]
    });
  }

  function stepThermal(ts) {
    if (!isSectionVisible() || state.thermalMode !== "first_order" || document.hidden) {
      animFrameId = null;
      lastFrameMs = 0;
      return;
    }
    if (!lastFrameMs) lastFrameMs = ts;
    const dtSec = Math.min(0.1, Math.max(0.001, (ts - lastFrameMs) / 1000));
    lastFrameMs = ts;
    const prev = state.probeTempC;
    state.probeTempC = stepFirstOrderThermal(prev, state.temperatureC, dtSec, state.tauSec);
    renderAll();

    if (Math.abs(state.probeTempC - state.temperatureC) > 0.03) {
      animFrameId = requestAnimationFrame(stepThermal);
    } else {
      state.probeTempC = state.temperatureC;
      renderAll();
      animFrameId = null;
      lastFrameMs = 0;
    }
  }

  function kickThermal() {
    if (state.thermalMode === "first_order" && !animFrameId && isSectionVisible()) {
      lastFrameMs = 0;
      animFrameId = requestAnimationFrame(stepThermal);
    }
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.getElementById("rtd-sensor-select")?.addEventListener("change", (e) => {
      state.sensorId = RTD_TYPES[e.target.value] ? e.target.value : "pt100";
      renderAll();
    });
    document.getElementById("rtd-input-r0")?.addEventListener("change", (e) => {
      state.customR0 = Math.max(1, Math.min(10000, Number(e.target.value) || 500));
      renderAll();
    });
    document.getElementById("rtd-temp-slider")?.addEventListener("input", (e) => {
      state.mode = "temp_to_res";
      state.temperatureC = Number(e.target.value);
      if (state.thermalMode === "immediate") state.probeTempC = state.temperatureC;
      else kickThermal();
      renderAll();
    });
    document.getElementById("rtd-input-temp")?.addEventListener("change", (e) => {
      state.mode = "temp_to_res";
      state.temperatureC = Math.max(-200, Math.min(850, Number(e.target.value) || 0));
      if (state.thermalMode === "immediate") state.probeTempC = state.temperatureC;
      else kickThermal();
      renderAll();
    });
    document.getElementById("rtd-current-slider")?.addEventListener("input", (e) => {
      state.excitationMa = Number(e.target.value);
      renderAll();
    });
    document.getElementById("rtd-wiring-select")?.addEventListener("change", (e) => {
      state.wiring = e.target.value;
      renderAll();
    });
    document.getElementById("rtd-mode-select")?.addEventListener("change", (e) => {
      state.mode = e.target.value === "res_to_temp" ? "res_to_temp" : "temp_to_res";
      if (state.mode === "res_to_temp" && state.measurement?.measuredResistanceOhm) {
        state.inputResistanceOhm = Number(state.measurement.measuredResistanceOhm.toFixed(3));
        const rIn = document.getElementById("rtd-input-res-ohm");
        if (rIn) rIn.value = String(state.inputResistanceOhm);
      }
      renderAll();
    });
    document.getElementById("rtd-input-res-ohm")?.addEventListener("change", (e) => {
      state.mode = "res_to_temp";
      state.inputResistanceOhm = Math.max(1, Number(e.target.value) || 100);
      renderAll();
    });
    document.getElementById("rtd-input-lead-ohm")?.addEventListener("change", (e) => {
      state.leadResistancePerWireOhm = Math.max(0, Math.min(10, Number(e.target.value) || 0));
      renderAll();
    });
    document.getElementById("rtd-input-cal-offset")?.addEventListener("change", (e) => {
      state.calibrationOffsetOhm = Math.max(-10, Math.min(10, Number(e.target.value) || 0));
      renderAll();
    });
    document.getElementById("rtd-slider-noise")?.addEventListener("input", (e) => {
      state.noiseStdOhm = Number(e.target.value) || 0;
      evaluatePhysics(true);
      renderApparatus();
      updateAnalysisAndChallenges();
    });
    document.getElementById("rtd-chk-selfheat")?.addEventListener("change", (e) => {
      state.enableSelfHeating = Boolean(e.target.checked);
      renderAll();
    });
    document.getElementById("rtd-select-adc")?.addEventListener("change", (e) => {
      state.adcBits = Number(e.target.value) || 0;
      renderAll();
    });
    document.getElementById("rtd-select-thermal-mode")?.addEventListener("change", (e) => {
      state.thermalMode = e.target.value === "first_order" ? "first_order" : "immediate";
      if (state.thermalMode === "immediate") state.probeTempC = state.temperatureC;
      renderAll();
    });
    document.getElementById("rtd-unit-select")?.addEventListener("change", (e) => {
      state.voltageUnit = e.target.value === "V" ? "V" : "mV";
      renderAll();
    });

    document.getElementById("rtd-btn-power")?.addEventListener("click", () => {
      state.powerOn = !state.powerOn;
      renderAll();
    });
    document.getElementById("rtd-btn-record")?.addEventListener("click", recordMeasurement);
    document.getElementById("rtd-btn-export-csv")?.addEventListener("click", exportCsv);
    document.getElementById("rtd-btn-export-pdf")?.addEventListener("click", exportPdf);
    document.getElementById("rtd-btn-clear")?.addEventListener("click", () => {
      if (!state.observations.length || !window.confirm("Clear all recorded RTD calibration readings?")) return;
      state.observations = [];
      state.calculatedTcr = 0;
      state.calculatedErrorPct = 0;
      renderAll();
      showToast("RTD calibration logbook cleared.");
    });
  }

  function hydrateChallenges(completedIds = []) {
    state.challenges.calibrationSweep ||= completedIds.includes("rtd.calibrationSweep");
    state.challenges.determineTcr ||= completedIds.includes("rtd.determineTcr");
    state.challenges.leadCompensation ||= completedIds.includes("rtd.leadCompensation");
    renderChallenges();
  }

  return {
    init() {
      apparatusCanvas = document.getElementById("rtd-apparatus-canvas");
      apparatusCtx = apparatusCanvas?.getContext("2d") || null;
      graphCanvas = document.getElementById("rtd-graph-canvas");
      graphCtx = graphCanvas?.getContext("2d") || null;
      graphInvCanvas = document.getElementById("rtd-graph-inv-canvas");
      graphInvCtx = graphInvCanvas?.getContext("2d") || null;
      graphErrCanvas = document.getElementById("rtd-graph-err-canvas");
      graphErrCtx = graphErrCanvas?.getContext("2d") || null;

      bindEvents();
      renderChallenges();
      renderAll();
      simulationModeManager.registerLifecycle("rtd-sensor", {
        pause: () => {
          if (animFrameId) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
          }
          lastFrameMs = 0;
        },
        resume: () => {
          if (state.thermalMode === "first_order" && Math.abs(state.probeTempC - state.temperatureC) > 0.03) {
            kickThermal();
          }
        }
      });
    },
    renderAll,
    hydrateChallenges,
    getState: () => ({
      ...state,
      observations: [...state.observations],
      challenges: { ...state.challenges }
    })
  };
}
