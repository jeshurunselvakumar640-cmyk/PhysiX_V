/**
 * PhysiX — Experiment 14: Determination of Planck's Constant using LEDs
 * Pure SI physics, optical photon energy, Shockley LED + series resistor solver,
 * threshold extraction criteria, and OLS linear regression engine.
 *
 * All calculations use SI units internally (m, Hz, J, V, A, Ohm, K).
 * Zero DOM dependencies.
 */

export const CONSTANTS = Object.freeze({
  H: 6.62607015e-34, // J*s (exact SI definition)
  E: 1.602176634e-19, // C (exact elementary charge)
  C: 299792458, // m/s (exact speed of light in vacuum)
  KB: 1.380649e-23 // J/K (exact Boltzmann constant)
});

export const LIMITS = Object.freeze({
  MIN_WAVELENGTH_NM: 400,
  MAX_WAVELENGTH_NM: 700,
  MIN_VOLTAGE_V: 0,
  MAX_VOLTAGE_V: 5,
  MIN_RESISTANCE_OHM: 10,
  MAX_RESISTANCE_OHM: 10000,
  MIN_TEMP_K: 200,
  MAX_TEMP_K: 350,
  SAFE_LED_CURRENT_MA: 30,
  T_REF_K: 300,
  I_KNEE_REF_A: 1e-3 // 1.0 mA reference point anchoring representative Shockley parameters
});

export const RESISTOR_PRESETS_OHM = Object.freeze([100, 220, 330, 470, 680, 1000]);

/**
 * Representative semiconductor LED model profiles (illustrative parameters for virtual lab
 * simulation, not commercial datasheet specifications).
 * Anchored with material/recombination knee offset and ideality factor n so threshold voltage
 * increases naturally with photon energy without forcing V_th === h*f/e identically.
 */
export const LED_PRESETS = Object.freeze([
  {
    id: "violet-405",
    label: "Violet",
    material: "InGaN / GaN",
    wavelengthNm: 405,
    idealityFactorN: 2.30,
    kneeOffsetV: -0.021, // ~3.040 V at 1 mA, 300 K (vs V_ideal = 3.061 V)
    thermalCoeffVPerK: -1.8e-3,
    bandColor: "#8b5cf6"
  },
  {
    id: "blue-450",
    label: "Blue",
    material: "InGaN",
    wavelengthNm: 450,
    idealityFactorN: 2.20,
    kneeOffsetV: -0.035, // ~2.720 V at 1 mA, 300 K (vs V_ideal = 2.755 V)
    thermalCoeffVPerK: -1.8e-3,
    bandColor: "#2563eb"
  },
  {
    id: "green-525",
    label: "Green",
    material: "InGaN",
    wavelengthNm: 525,
    idealityFactorN: 2.10,
    kneeOffsetV: -0.032, // ~2.330 V at 1 mA, 300 K (vs V_ideal = 2.362 V)
    thermalCoeffVPerK: -1.7e-3,
    bandColor: "#16a34a"
  },
  {
    id: "yellow-590",
    label: "Yellow",
    material: "AlGaInP",
    wavelengthNm: 590,
    idealityFactorN: 1.95,
    kneeOffsetV: -0.061, // ~2.040 V at 1 mA, 300 K (vs V_ideal = 2.101 V)
    thermalCoeffVPerK: -1.6e-3,
    bandColor: "#eab308"
  },
  {
    id: "orange-610",
    label: "Orange",
    material: "AlGaInP",
    wavelengthNm: 610,
    idealityFactorN: 1.90,
    kneeOffsetV: -0.062, // ~1.970 V at 1 mA, 300 K (vs V_ideal = 2.033 V)
    thermalCoeffVPerK: -1.6e-3,
    bandColor: "#f97316"
  },
  {
    id: "red-650",
    label: "Red",
    material: "AlGaAs",
    wavelengthNm: 650,
    idealityFactorN: 1.85,
    kneeOffsetV: -0.077, // ~1.830 V at 1 mA, 300 K (vs V_ideal = 1.908 V)
    thermalCoeffVPerK: -1.5e-3,
    bandColor: "#dc2626"
  }
]);

function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

export function nmToM(nm) {
  return nm * 1e-9;
}

export function mToNm(m) {
  return m * 1e9;
}

export function hzToThz(hz) {
  return hz * 1e-12;
}

export function joulesToEv(joules) {
  return joules / CONSTANTS.E;
}

export function evToJoules(ev) {
  return ev * CONSTANTS.E;
}

/**
 * Convert wavelength in nm (400-700) to visible RGB/Hex rendering color.
 */
export function wavelengthNmToColor(wlNm) {
  const wl = Math.max(380, Math.min(720, Number(wlNm) || 525));
  let r = 0;
  let g = 0;
  let b = 0;
  if (wl >= 380 && wl < 440) {
    r = -(wl - 440) / 60;
    b = 1;
  } else if (wl >= 440 && wl < 490) {
    g = (wl - 440) / 50;
    b = 1;
  } else if (wl >= 490 && wl < 510) {
    g = 1;
    b = -(wl - 510) / 20;
  } else if (wl >= 510 && wl < 580) {
    r = (wl - 510) / 70;
    g = 1;
  } else if (wl >= 580 && wl < 645) {
    r = 1;
    g = -(wl - 645) / 65;
  } else {
    r = 1;
  }

  let factor = 1.0;
  if (wl < 420) factor = 0.45 + 0.55 * ((wl - 380) / 40);
  else if (wl > 670) factor = 0.55 + 0.45 * ((720 - wl) / 50);

  const gamma = 0.85;
  const to255 = (c) => (c <= 0 ? 0 : Math.min(255, Math.round(255 * Math.pow(c * factor, gamma))));
  const R = to255(r);
  const G = to255(g);
  const B = to255(b);
  const hex = `#${R.toString(16).padStart(2, "0")}${G.toString(16).padStart(2, "0")}${B.toString(16).padStart(2, "0")}`;
  return {
    r: R,
    g: G,
    b: B,
    hex,
    rgba: (alpha = 1) => `rgba(${R}, ${G}, ${B}, ${alpha})`
  };
}

/**
 * Validate physical inputs. Rejects NaN, Infinity, zero/negative resistance or temperature,
 * negative voltage, out-of-range wavelengths, and malformed LED parameters.
 */
export function validateInputs({
  wavelengthNm,
  supplyVoltageV,
  seriesResistanceOhm,
  temperatureK = 300,
  customModelParams = null
}) {
  if (!isFiniteNumber(wavelengthNm) || wavelengthNm < LIMITS.MIN_WAVELENGTH_NM || wavelengthNm > LIMITS.MAX_WAVELENGTH_NM) {
    return {
      valid: false,
      error: `Wavelength must be a finite value between ${LIMITS.MIN_WAVELENGTH_NM} nm and ${LIMITS.MAX_WAVELENGTH_NM} nm.`
    };
  }
  if (!isFiniteNumber(supplyVoltageV) || supplyVoltageV < LIMITS.MIN_VOLTAGE_V || supplyVoltageV > LIMITS.MAX_VOLTAGE_V) {
    return {
      valid: false,
      error: `Supply voltage Vs must lie between ${LIMITS.MIN_VOLTAGE_V} V and ${LIMITS.MAX_VOLTAGE_V} V.`
    };
  }
  if (!isFiniteNumber(seriesResistanceOhm) || seriesResistanceOhm < LIMITS.MIN_RESISTANCE_OHM || seriesResistanceOhm > LIMITS.MAX_RESISTANCE_OHM) {
    return {
      valid: false,
      error: `Series resistance R must lie between ${LIMITS.MIN_RESISTANCE_OHM} Ohm and ${LIMITS.MAX_RESISTANCE_OHM} Ohm.`
    };
  }
  if (!isFiniteNumber(temperatureK) || temperatureK < LIMITS.MIN_TEMP_K || temperatureK > LIMITS.MAX_TEMP_K) {
    return {
      valid: false,
      error: `Absolute temperature T must lie between ${LIMITS.MIN_TEMP_K} K and ${LIMITS.MAX_TEMP_K} K.`
    };
  }
  if (customModelParams !== null && customModelParams !== undefined) {
    if (
      typeof customModelParams !== "object" ||
      (customModelParams.idealityFactorN !== undefined &&
        (!isFiniteNumber(customModelParams.idealityFactorN) || customModelParams.idealityFactorN <= 0 || customModelParams.idealityFactorN > 6)) ||
      (customModelParams.kneeOffsetV !== undefined && !isFiniteNumber(customModelParams.kneeOffsetV))
    ) {
      return { valid: false, error: "Invalid custom LED model parameters." };
    }
  }
  return { valid: true, error: null };
}

/**
 * Optical photon quantities from wavelength in nm:
 * f = c / lambda, E = h * f, V_ideal = h * f / e
 */
export function computePhotonProperties(wavelengthNm) {
  if (!isFiniteNumber(wavelengthNm) || wavelengthNm <= 0 || wavelengthNm < LIMITS.MIN_WAVELENGTH_NM || wavelengthNm > LIMITS.MAX_WAVELENGTH_NM) {
    return {
      valid: false,
      error: `Wavelength must be within ${LIMITS.MIN_WAVELENGTH_NM}-${LIMITS.MAX_WAVELENGTH_NM} nm.`
    };
  }
  const wavelengthM = nmToM(wavelengthNm);
  const frequencyHz = CONSTANTS.C / wavelengthM;
  const frequencyTHz = hzToThz(frequencyHz);
  const photonEnergyJ = CONSTANTS.H * frequencyHz;
  const photonEnergyEv = joulesToEv(photonEnergyJ);
  const idealThresholdV = photonEnergyJ / CONSTANTS.E;

  return {
    valid: true,
    wavelengthNm,
    wavelengthM,
    frequencyHz,
    frequencyTHz,
    photonEnergyJ,
    photonEnergyEv,
    idealThresholdV,
    error: null
  };
}

/**
 * Resolve representative Shockley LED model parameters (illustrative semiconductor
 * characteristics, smoothly interpolated for custom wavelengths in [400, 700] nm).
 */
export function getLedModelParameters(wavelengthNm, temperatureK = LIMITS.T_REF_K, customModelParams = null) {
  const photon = computePhotonProperties(wavelengthNm);
  if (!photon.valid) return { valid: false, error: photon.error };
  if (!isFiniteNumber(temperatureK) || temperatureK <= 0) {
    return { valid: false, error: "Temperature must be positive in Kelvin." };
  }

  const exactPreset = LED_PRESETS.find((p) => Math.abs(p.wavelengthNm - wavelengthNm) < 1e-6);

  let label = "Custom LED";
  let material = "III-V / InGaN Model";
  let idealityFactorN;
  let kneeOffsetV;
  let thermalCoeffVPerK;

  if (exactPreset) {
    label = `${exactPreset.label} (${exactPreset.wavelengthNm} nm)`;
    material = exactPreset.material;
    idealityFactorN = exactPreset.idealityFactorN;
    kneeOffsetV = exactPreset.kneeOffsetV;
    thermalCoeffVPerK = exactPreset.thermalCoeffVPerK;
  } else {
    // Interpolate smoothly across presets (sorted ascending by wavelengthNm)
    const sorted = [...LED_PRESETS].sort((a, b) => a.wavelengthNm - b.wavelengthNm);
    if (wavelengthNm <= sorted[0].wavelengthNm) {
      idealityFactorN = sorted[0].idealityFactorN;
      kneeOffsetV = sorted[0].kneeOffsetV;
      thermalCoeffVPerK = sorted[0].thermalCoeffVPerK;
    } else if (wavelengthNm >= sorted[sorted.length - 1].wavelengthNm) {
      const last = sorted[sorted.length - 1];
      idealityFactorN = last.idealityFactorN;
      kneeOffsetV = last.kneeOffsetV;
      thermalCoeffVPerK = last.thermalCoeffVPerK;
    } else {
      let lo = sorted[0];
      let hi = sorted[1];
      for (let i = 0; i < sorted.length - 1; i++) {
        if (wavelengthNm >= sorted[i].wavelengthNm && wavelengthNm <= sorted[i + 1].wavelengthNm) {
          lo = sorted[i];
          hi = sorted[i + 1];
          break;
        }
      }
      const t = (wavelengthNm - lo.wavelengthNm) / (hi.wavelengthNm - lo.wavelengthNm);
      idealityFactorN = lo.idealityFactorN + t * (hi.idealityFactorN - lo.idealityFactorN);
      kneeOffsetV = lo.kneeOffsetV + t * (hi.kneeOffsetV - lo.kneeOffsetV);
      thermalCoeffVPerK = lo.thermalCoeffVPerK + t * (hi.thermalCoeffVPerK - lo.thermalCoeffVPerK);
    }
    label = `Custom (${Math.round(wavelengthNm)} nm)`;
  }

  if (customModelParams && typeof customModelParams === "object") {
    if (isFiniteNumber(customModelParams.idealityFactorN)) idealityFactorN = customModelParams.idealityFactorN;
    if (isFiniteNumber(customModelParams.kneeOffsetV)) kneeOffsetV = customModelParams.kneeOffsetV;
    if (isFiniteNumber(customModelParams.thermalCoeffVPerK)) thermalCoeffVPerK = customModelParams.thermalCoeffVPerK;
  }

  // Reference 1 mA forward voltage at 300 K (distinct from ideal V = hf/e)
  const kneeRef300V = Math.max(0.4, photon.idealThresholdV + kneeOffsetV);
  const VtRef = (CONSTANTS.KB * LIMITS.T_REF_K) / CONSTANTS.E;
  const lnIsRef = Math.log(LIMITS.I_KNEE_REF_A) - kneeRef300V / (idealityFactorN * VtRef);

  // Temperature-dependent thermal voltage Vt = kB * T / e and thermally scaled saturation current Is(T)
  // Using Varshni-like forward drop temperature shift anchored at T_ref = 300 K
  const Vt = (CONSTANTS.KB * temperatureK) / CONSTANTS.E;
  const kneeAtTV = Math.max(0.3, kneeRef300V + thermalCoeffVPerK * (temperatureK - LIMITS.T_REF_K));
  const lnIsT = Math.log(LIMITS.I_KNEE_REF_A) - kneeAtTV / (idealityFactorN * Vt);

  // Guard extreme exponents only for reporting Is; solver primarily works in log-space lnIsT
  const saturationCurrentA = lnIsT > -700 ? Math.exp(lnIsT) : Math.exp(-700);

  return {
    valid: true,
    id: exactPreset ? exactPreset.id : `custom-${Math.round(wavelengthNm)}`,
    label,
    material,
    wavelengthNm,
    idealThresholdV: photon.idealThresholdV,
    idealityFactorN,
    kneeOffsetV,
    kneeRef300V,
    kneeAtTV,
    thermalCoeffVPerK,
    thermalVoltageV: Vt,
    nVtV: idealityFactorN * Vt,
    lnSaturationCurrentA: lnIsT,
    lnSaturationCurrentRef300A: lnIsRef,
    saturationCurrentA,
    color: wavelengthNmToColor(wavelengthNm),
    error: null
  };
}

/**
 * Evaluate Shockley LED current I = Is * (exp(V_LED / (n * Vt)) - 1) safely in log space.
 */
export function evaluateShockleyCurrentA(vLedV, model) {
  if (!isFiniteNumber(vLedV) || !model || !model.valid) return NaN;
  if (vLedV <= 0) {
    const arg = vLedV / model.nVtV;
    const isVal = Math.exp(Math.max(-700, model.lnSaturationCurrentA));
    return isVal * (Math.exp(Math.max(-700, arg)) - 1);
  }
  const arg = vLedV / model.nVtV;
  const totalLn = model.lnSaturationCurrentA + arg;
  if (totalLn > 50) return Math.exp(50); // Safe cap above any bench current (5.18e21 A)
  const expPos = Math.exp(totalLn);
  const isVal = model.lnSaturationCurrentA > -700 ? Math.exp(model.lnSaturationCurrentA) : 0;
  return Math.max(0, expPos - isVal);
}

/**
 * Solve series circuit Vs = I * R + V_LED coupled with Shockley LED model I(V_LED, T).
 * Uses a guaranteed bracket [0, V_hi] derived from I <= Vs/R + safeguarded Newton-Raphson/bisection.
 */
export function solveLedSeriesCircuit({
  wavelengthNm,
  supplyVoltageV,
  seriesResistanceOhm,
  temperatureK = 300,
  powerOn = true,
  customModelParams = null
}) {
  const check = validateInputs({
    wavelengthNm,
    supplyVoltageV,
    seriesResistanceOhm,
    temperatureK,
    customModelParams
  });
  if (!check.valid) {
    return { valid: false, error: check.error };
  }

  const photon = computePhotonProperties(wavelengthNm);
  const model = getLedModelParameters(wavelengthNm, temperatureK, customModelParams);
  if (!photon.valid || !model.valid) {
    return { valid: false, error: photon.error || model.error };
  }

  if (!powerOn || supplyVoltageV === 0) {
    return {
      valid: true,
      powerOn: Boolean(powerOn),
      wavelengthNm,
      photon,
      model,
      supplyVoltageV,
      seriesResistanceOhm,
      temperatureK,
      ledVoltageV: 0,
      ledCurrentA: 0,
      ledCurrentMa: 0,
      resistorVoltageV: 0,
      resistorPowerW: 0,
      resistorPowerMw: 0,
      ledPowerW: 0,
      ledPowerMw: 0,
      supplyPowerW: 0,
      supplyPowerMw: 0,
      kvlResidualV: 0,
      relativeBrightness: 0,
      overCurrentWarning: false,
      error: null
    };
  }

  // Exact upper bracket: since I = (Vs - V)/R <= Vs/R,
  // ln(Is) + V / nVt <= ln(Vs/R + Is) => V <= nVt * (ln(Vs/R) - lnIs)
  const lnIMax = Math.log(supplyVoltageV / seriesResistanceOhm + 1e-18);
  const vBoundFromCurrent = model.nVtV * (lnIMax - model.lnSaturationCurrentA) + 0.05;

  let lo = 0;
  let hi = Math.max(0, Math.min(supplyVoltageV, vBoundFromCurrent));

  // Residual g(V) = V + I(V)*R - Vs; strictly increasing with g(0) = -Vs < 0
  const residual = (v) => v + evaluateShockleyCurrentA(v, model) * seriesResistanceOhm - supplyVoltageV;

  // Ensure hi brackets positive side if needed
  let fHi = residual(hi);
  if (fHi < 0 && hi < supplyVoltageV) {
    hi = supplyVoltageV;
    fHi = residual(hi);
  }

  let vLed = 0.5 * (lo + hi);
  for (let iter = 0; iter < 90; iter++) {
    const iVal = evaluateShockleyCurrentA(vLed, model);
    const f = vLed + iVal * seriesResistanceOhm - supplyVoltageV;
    if (Math.abs(f) < 1e-12 || (hi - lo) < 1e-12) break;

    if (f < 0) lo = vLed;
    else hi = vLed;

    // Derivative dg/dV = 1 + (R / nVt) * (I + Is)
    const df = 1 + (seriesResistanceOhm / model.nVtV) * (iVal + model.saturationCurrentA);
    const candidate = vLed - f / df;

    if (Number.isFinite(candidate) && candidate > lo && candidate < hi) {
      vLed = candidate;
    } else {
      vLed = 0.5 * (lo + hi);
    }
  }

  const ledVoltageV = Math.max(0, Math.min(supplyVoltageV, vLed));
  // Compute current consistently so KVL holds cleanly across tiny/large currents
  const ledCurrentA = Math.max(0, (supplyVoltageV - ledVoltageV) / seriesResistanceOhm);
  const ledCurrentMa = ledCurrentA * 1e3;
  const resistorVoltageV = ledCurrentA * seriesResistanceOhm;

  const resistorPowerW = resistorVoltageV * ledCurrentA;
  const ledPowerW = ledVoltageV * ledCurrentA;
  const supplyPowerW = supplyVoltageV * ledCurrentA;
  const kvlResidualV = Math.abs(supplyVoltageV - (ledVoltageV + resistorVoltageV));

  // Smooth perceptually compressed optical brightness (0 to 1, off below ~5 uA, nominal near 20 mA)
  let relativeBrightness = 0;
  if (ledCurrentMa > 0.005) {
    relativeBrightness = Math.min(1, Math.log10(1 + ledCurrentMa * 4.5) / Math.log10(1 + 20 * 4.5));
  }

  return {
    valid: true,
    powerOn: true,
    wavelengthNm,
    photon,
    model,
    supplyVoltageV,
    seriesResistanceOhm,
    temperatureK,
    ledVoltageV,
    ledCurrentA,
    ledCurrentMa,
    resistorVoltageV,
    resistorPowerW,
    resistorPowerMw: resistorPowerW * 1e3,
    ledPowerW,
    ledPowerMw: ledPowerW * 1e3,
    supplyPowerW,
    supplyPowerMw: supplyPowerW * 1e3,
    kvlResidualV,
    relativeBrightness,
    overCurrentWarning: ledCurrentMa > LIMITS.SAFE_LED_CURRENT_MA,
    error: null
  };
}

/**
 * Compute threshold voltage under a consistent documented detection method:
 * 1) "current_criterion": voltage where forward current equals thresholdCurrentMa (default 1.0 mA).
 * 2) "tangent_intercept": linear tangent fit at referenceCurrentMa (default 5.0 mA) extrapolated to I = 0:
 *    V_th = V(I_ref) - n * Vt
 */
export function computeModelThresholdVoltage({
  wavelengthNm,
  temperatureK = 300,
  method = "current_criterion",
  criterionCurrentMa = 1.0,
  tangentRefCurrentMa = 5.0,
  customModelParams = null
}) {
  const model = getLedModelParameters(wavelengthNm, temperatureK, customModelParams);
  if (!model.valid) return { valid: false, value: null, error: model.error };

  if (method === "tangent_intercept") {
    if (!isFiniteNumber(tangentRefCurrentMa) || tangentRefCurrentMa <= 0) {
      return { valid: false, value: null, error: "Tangent reference current must be > 0 mA." };
    }
    const iA = tangentRefCurrentMa * 1e-3;
    const vAtRef = model.nVtV * (Math.log(iA) - model.lnSaturationCurrentA);
    const vIntercept = Math.max(0, vAtRef - model.nVtV);
    return {
      valid: true,
      method,
      thresholdVoltageV: vIntercept,
      referenceVoltageV: vAtRef,
      criterionCurrentMa: tangentRefCurrentMa,
      error: null
    };
  }

  // Default: current_criterion
  if (!isFiniteNumber(criterionCurrentMa) || criterionCurrentMa <= 0) {
    return { valid: false, value: null, error: "Criterion threshold current must be > 0 mA." };
  }
  const iCritA = criterionCurrentMa * 1e-3;
  const vCrit = Math.max(0, model.nVtV * (Math.log(iCritA) - model.lnSaturationCurrentA));
  return {
    valid: true,
    method: "current_criterion",
    thresholdVoltageV: vCrit,
    referenceVoltageV: vCrit,
    criterionCurrentMa,
    error: null
  };
}

/**
 * Extract experimental threshold voltage empirically from swept (V_LED, I_mA) data points
 * using the exact same selected criterion ("current_criterion" or "tangent_intercept").
 */
export function extractThresholdFromSweep(sweepPoints, {
  method = "current_criterion",
  criterionCurrentMa = 1.0,
  tangentMinCurrentMa = 2.5
} = {}) {
  if (!Array.isArray(sweepPoints) || sweepPoints.length < 3) {
    return { valid: false, value: null, error: "Insufficient sweep points to determine threshold voltage." };
  }

  const pts = sweepPoints
    .filter((p) => isFiniteNumber(p.ledVoltageV) && isFiniteNumber(p.ledCurrentMa))
    .sort((a, b) => a.ledVoltageV - b.ledVoltageV);

  if (pts.length < 3) {
    return { valid: false, value: null, error: "Valid sweep points unavailable." };
  }

  if (method === "tangent_intercept") {
    const highPts = pts.filter((p) => p.ledCurrentMa >= tangentMinCurrentMa);
    const fitPts = highPts.length >= 2 ? highPts : pts.slice(-3);
    if (fitPts.length < 2 || fitPts[fitPts.length - 1].ledCurrentMa < 0.2) {
      return { valid: false, value: null, error: "Current did not rise sufficiently above turn-on for tangent extraction." };
    }
    const n = fitPts.length;
    const meanV = fitPts.reduce((s, p) => s + p.ledVoltageV, 0) / n;
    const meanI = fitPts.reduce((s, p) => s + p.ledCurrentMa, 0) / n;
    let num = 0;
    let den = 0;
    for (const p of fitPts) {
      num += (p.ledVoltageV - meanV) * (p.ledCurrentMa - meanI);
      den += (p.ledVoltageV - meanV) * (p.ledVoltageV - meanV);
    }
    if (den <= 1e-12 || num <= 1e-9) {
      return { valid: false, value: null, error: "Slope of I-V linear region is too small." };
    }
    const slopeMaPerV = num / den;
    const vIntercept = meanV - meanI / slopeMaPerV;
    return {
      valid: true,
      method,
      thresholdVoltageV: Math.max(0, vIntercept),
      slopeMaPerV,
      error: null
    };
  }

  // Current criterion linear interpolation
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (p1.ledCurrentMa <= criterionCurrentMa && p2.ledCurrentMa >= criterionCurrentMa) {
      const span = p2.ledCurrentMa - p1.ledCurrentMa;
      const frac = span > 1e-12 ? (criterionCurrentMa - p1.ledCurrentMa) / span : 0;
      const vTh = p1.ledVoltageV + frac * (p2.ledVoltageV - p1.ledVoltageV);
      return {
        valid: true,
        method: "current_criterion",
        thresholdVoltageV: vTh,
        error: null
      };
    }
  }

  return {
    valid: false,
    value: null,
    error: `Sweep maximum current (${pts[pts.length - 1].ledCurrentMa.toFixed(2)} mA) did not reach ${criterionCurrentMa} mA criterion.`
  };
}

/**
 * Generate an array of forward I-V curve samples by sweeping Vs from startV to stopV.
 */
export function runVoltageSweep({
  wavelengthNm,
  seriesResistanceOhm,
  temperatureK = 300,
  startVoltageV = 0,
  stopVoltageV = 5,
  stepVoltageV = 0.05,
  customModelParams = null
}) {
  if (!isFiniteNumber(startVoltageV) || !isFiniteNumber(stopVoltageV) || !isFiniteNumber(stepVoltageV) || stepVoltageV <= 0) {
    return { valid: false, points: [], error: "Sweep bounds and positive voltage step are required." };
  }
  if (startVoltageV < 0 || stopVoltageV > LIMITS.MAX_VOLTAGE_V || stopVoltageV <= startVoltageV) {
    return { valid: false, points: [], error: "Sweep range must satisfy 0 <= start < stop <= 5 V." };
  }

  const points = [];
  const count = Math.min(1000, Math.floor((stopVoltageV - startVoltageV) / stepVoltageV + 1e-9) + 1);
  for (let k = 0; k < count; k++) {
    const vs = Math.min(stopVoltageV, Number((startVoltageV + k * stepVoltageV).toFixed(6)));
    const sol = solveLedSeriesCircuit({
      wavelengthNm,
      supplyVoltageV: vs,
      seriesResistanceOhm,
      temperatureK,
      powerOn: true,
      customModelParams
    });
    if (!sol.valid) return { valid: false, points: [], error: sol.error };
    points.push({
      supplyVoltageV: vs,
      ledVoltageV: sol.ledVoltageV,
      ledCurrentMa: sol.ledCurrentMa,
      resistorVoltageV: sol.resistorVoltageV,
      ledPowerMw: sol.ledPowerMw
    });
  }

  return { valid: true, points, error: null };
}

/**
 * Ordinary Least Squares linear regression of V0 (V) versus frequency f (Hz):
 * V0 = slope * f + intercept
 * h_exp = e * slope
 * Requires >= 2 distinct frequencies.
 */
export function computePlanckRegression(measurements) {
  if (!Array.isArray(measurements) || measurements.length < 2) {
    return {
      valid: false,
      count: Array.isArray(measurements) ? measurements.length : 0,
      error: "Record at least 2 distinct LED frequencies to determine Planck's constant via regression."
    };
  }

  const pts = measurements
    .map((m) => ({
      fHz: isFiniteNumber(m.frequencyHz) ? m.frequencyHz : isFiniteNumber(m.frequencyTHz) ? m.frequencyTHz * 1e12 : NaN,
      vTh: isFiniteNumber(m.thresholdVoltageV) ? m.thresholdVoltageV : NaN
    }))
    .filter((p) => isFiniteNumber(p.fHz) && p.fHz > 0 && isFiniteNumber(p.vTh) && p.vTh >= 0);

  if (pts.length < 2) {
    return { valid: false, count: pts.length, error: "At least 2 valid (frequency, threshold voltage) observations are required." };
  }

  const n = pts.length;
  const meanF = pts.reduce((s, p) => s + p.fHz, 0) / n;
  const meanV = pts.reduce((s, p) => s + p.vTh, 0) / n;

  let sff = 0;
  let sfv = 0;
  let svv = 0;
  for (const p of pts) {
    const df = p.fHz - meanF;
    const dv = p.vTh - meanV;
    sff += df * df;
    sfv += df * dv;
    svv += dv * dv;
  }

  if (sff <= 0) {
    return {
      valid: false,
      count: n,
      error: "Observations must span at least two distinct LED wavelengths/frequencies."
    };
  }

  const slopeVPerHz = sfv / sff;
  const interceptV = meanV - slopeVPerHz * meanF;
  const hMeasuredJs = CONSTANTS.E * slopeVPerHz;
  const percentageError = (Math.abs(hMeasuredJs - CONSTANTS.H) / CONSTANTS.H) * 100;

  let ssRes = 0;
  for (const p of pts) {
    const pred = slopeVPerHz * p.fHz + interceptV;
    const res = p.vTh - pred;
    ssRes += res * res;
  }
  const rSquared = svv > 0 ? Math.max(0, Math.min(1, 1 - ssRes / svv)) : 1;

  return {
    valid: true,
    count: n,
    slopeVPerHz,
    slopeVPerTHz: slopeVPerHz * 1e12,
    interceptV,
    rSquared,
    planckConstantJs: hMeasuredJs,
    acceptedPlanckJs: CONSTANTS.H,
    percentageError,
    error: null
  };
}
