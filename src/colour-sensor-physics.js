/**
 * PhysiX — TCS3200 Programmable Colour Light-to-Frequency Physics & Colorimetry Engine
 *
 * Pure, DOM-independent optoelectronics model implementing:
 *  - TCS3200 S0/S1 frequency scaling truth table (Power Down, 2%, 20%, 100%)
 *  - TCS3200 S2/S3 photodiode group multiplexing (Red, Blue, Clear, Green)
 *  - Inverse-square / finite-aperture distance irradiance model (1.0–10.0 cm)
 *  - Combined onboard LED + ambient illumination radiometric model
 *  - Silicon photodiode spectral cross-responsivity matrix + dark/zero-light behavior
 *  - Two-channel/white-balance RGB reconstruction derived strictly from measured frequencies
 *  - Square-wave period T = 1/f and duty cycle calculations
 */

export const PRESET_SWATCHES = {
  red: { id: "red", name: "Red", label: "Crimson Red", hex: "#ef4444", rRef: 0.94, gRef: 0.08, bRef: 0.08, domWl: 650 },
  green: { id: "green", name: "Green", label: "Emerald Green", hex: "#10b981", rRef: 0.07, gRef: 0.90, bRef: 0.24, domWl: 532 },
  blue: { id: "blue", name: "Blue", label: "Cobalt Blue", hex: "#3b82f6", rRef: 0.08, gRef: 0.24, bRef: 0.95, domWl: 470 },
  white: { id: "white", name: "White", label: "White Reference", hex: "#f8fafc", rRef: 0.98, gRef: 0.98, bRef: 0.98, domWl: 550 },
  black: { id: "black", name: "Black", label: "Matte Black", hex: "#1e293b", rRef: 0.05, gRef: 0.05, bRef: 0.06, domWl: 0 },
  yellow: { id: "yellow", name: "Yellow", label: "Cadmium Yellow", hex: "#eab308", rRef: 0.92, gRef: 0.86, bRef: 0.08, domWl: 580 },
  cyan: { id: "cyan", name: "Cyan", label: "Cyan Aqua", hex: "#06b6d4", rRef: 0.08, gRef: 0.82, bRef: 0.92, domWl: 495 },
  magenta: { id: "magenta", name: "Magenta", label: "Magenta Violet", hex: "#d946ef", rRef: 0.88, gRef: 0.10, bRef: 0.90, domWl: 420 },
  orange: { id: "orange", name: "Orange", label: "Amber Orange", hex: "#f97316", rRef: 0.95, gRef: 0.48, bRef: 0.08, domWl: 605 },
  violet: { id: "violet", name: "Violet", label: "Deep Violet", hex: "#8b5cf6", rRef: 0.48, gRef: 0.16, bRef: 0.92, domWl: 430 }
};

export const MYSTERY_SPECIMENS = {
  m1: { id: "m1", name: "Specimen A", chemicalName: "Chlorophyll-A Extract", hex: "#15803d", rRef: 0.09, gRef: 0.78, bRef: 0.18, domWl: 545, clue: "Photosynthetic organic pigment with strong green reflection." },
  m2: { id: "m2", name: "Specimen B", chemicalName: "Copper(II) Sulfate Hydrate", hex: "#0284c7", rRef: 0.06, gRef: 0.44, bRef: 0.92, domWl: 480, clue: "Inorganic transition metal salt with intense cyan-blue absorption spectrum." },
  m3: { id: "m3", name: "Specimen C", chemicalName: "Potassium Permanganate", hex: "#7e22ce", rRef: 0.65, gRef: 0.10, bRef: 0.88, domWl: 415, clue: "Potent crystalline oxidizer exhibiting deep royal magenta-purple hue." },
  m4: { id: "m4", name: "Specimen D", chemicalName: "Curcumin Bio-Extract", hex: "#f59e0b", rRef: 0.95, gRef: 0.72, bRef: 0.06, domWl: 585, clue: "Natural polyphenol dye exhibiting vivid golden-amber spectral peaks." }
};

// S0 / S1 Truth Table
export const SCALING_TABLE = {
  "0%": { S0: "LOW", S1: "LOW", factor: 0, label: "Power Down (0%)" },
  "2%": { S0: "LOW", S1: "HIGH", factor: 0.02, label: "2%" },
  "20%": { S0: "HIGH", S1: "LOW", factor: 0.2, label: "20%" },
  "100%": { S0: "HIGH", S1: "HIGH", factor: 1.0, label: "100%" }
};

// S2 / S3 Truth Table
export const FILTER_PIN_TABLE = {
  red: { S2: "LOW", S3: "LOW", label: "Red", shortLabel: "RED" },
  blue: { S2: "LOW", S3: "HIGH", label: "Blue", shortLabel: "BLUE" },
  clear: { S2: "HIGH", S3: "LOW", label: "Clear", shortLabel: "CLEAR" },
  green: { S2: "HIGH", S3: "HIGH", label: "Green", shortLabel: "GREEN" }
};

// Optical & Photodiode Model Constants (explicitly documented assumptions)
export const MODEL_PARAMS = {
  refDistanceCm: 2.0,          // Nominal calibration standoff distance (2.0 cm)
  apertureRadiusCm: 1.2,       // Effective LED-to-photodiode aperture constant (prevents singularity near d=0)
  fullScaleBaseHz: 50000,      // Nominal 100%-scale white-reference frequency at 2.0 cm, 5V, LED ON, 0% ambient (50 kHz)
  maxSaturation100Hz: 500000,  // TCS3200 datasheet upper linear frequency limit (~500 kHz at 100% scale)
  ambientScaleWeight: 0.35,    // Relative irradiance of 100% room ambient light vs onboard LED spotlight at 2.0 cm
  minReliableClear100Hz: 4500, // Minimum 100%-equivalent Clear channel frequency for reliable color ID
  dutyCyclePct: 50.0,          // TCS3200 output frequency divider produces 50% duty cycle square wave
  // Silicon photodiode spectral responsivity matrix (row-normalized, models realistic filter spectral overlap)
  crosstalkMatrix: [
    [0.88, 0.07, 0.05], // Red filter response to (R, G, B)
    [0.08, 0.84, 0.08], // Green filter response to (R, G, B)
    [0.05, 0.12, 0.83]  // Blue filter response to (R, G, B)
  ],
  // Per-channel silicon quantum efficiency multipliers (relative to Red = 1.0)
  quantumEfficiency: {
    red: 1.0,
    green: 0.94,
    blue: 0.86
  },
  // Clear photodiode broadband factor relative to narrowband RGB filters
  clearBroadbandGain: 1.35
};

/**
 * Invert 3x3 crosstalk matrix analytically so RGB reconstruction uses only measured channel ratios.
 */
function invert3x3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const D = -(b * i - c * h);
  const E = a * i - c * g;
  const F = -(a * h - b * g);
  const G = b * f - c * e;
  const H = -(a * f - c * d);
  const I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
  }
  const invDet = 1 / det;
  return [
    [A * invDet, D * invDet, G * invDet],
    [B * invDet, E * invDet, H * invDet],
    [C * invDet, F * invDet, I * invDet]
  ];
}

const INV_CROSSTALK_MATRIX = invert3x3(MODEL_PARAMS.crosstalkMatrix);

export function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function hexToRgb(hex) {
  if (typeof hex !== "string") return { r: 0, g: 0, b: 0 };
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 0, g: 0, b: 0 };
  const bigint = parseInt(clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

export function rgbToHex(r, g, b) {
  const toHex = (c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Compute default 100%-scale factory white calibration reference (white card at d=2.0 cm, 5V, LED ON, 0% ambient).
 */
export function getFactoryWhiteReference100Hz() {
  const white = PRESET_SWATCHES.white;
  const m = MODEL_PARAMS.crosstalkMatrix;
  const qe = MODEL_PARAMS.quantumEfficiency;
  const F0 = MODEL_PARAMS.fullScaleBaseHz;
  const rResp = m[0][0] * white.rRef + m[0][1] * white.gRef + m[0][2] * white.bRef;
  const gResp = m[1][0] * white.rRef + m[1][1] * white.gRef + m[1][2] * white.bRef;
  const bResp = m[2][0] * white.rRef + m[2][1] * white.gRef + m[2][2] * white.bRef;
  const cResp = 0.34 * white.rRef + 0.36 * white.gRef + 0.30 * white.bRef;

  return {
    red: F0 * qe.red * rResp,
    green: F0 * qe.green * gResp,
    blue: F0 * qe.blue * bResp,
    clear: F0 * MODEL_PARAMS.clearBroadbandGain * cResp
  };
}

/**
 * Optical geometric attenuation factor E(d) for object distance d in cm [1.0, 10.0].
 *
 * SIMPLIFIED OPTICAL APPROXIMATION (not a TCS3200 IC datasheet curve):
 * The TAOS TCS3200 datasheet characterizes responsivity vs irradiance E_e (µW/cm²),
 * not standoff distance d. Real distance response depends on breakout LED beam angle,
 * mechanical housing shading, and target surface BRDF. Here we use a smooth,
 * monotonically decreasing finite-aperture inverse-square proxy normalized to d0 = 2.0 cm.
 */
export function computeDistanceAttenuation(distanceCm) {
  const d = clamp(distanceCm, 1.0, 10.0);
  const d0 = MODEL_PARAMS.refDistanceCm;
  const r = MODEL_PARAMS.apertureRadiusCm;
  return (d0 * d0 + r * r) / (d * d + r * r);
}

/**
 * Electrical & external LED illumination effects for 3.3V vs 5.0V supply.
 *
 * DATASHEET VS MODULE-SPECIFIC SEPARATION:
 * - TCS3200 IC specification: Supply voltage range V_DD = 2.7V to 5.5V; CMOS output
 *   logic-high scales with V_DD (3.3V or 5.0V) while internal light-to-frequency
 *   scaling remains regulated across V_DD.
 * - Breakout-module assumption (NOT a TCS3200 chip property): On common passive-resistor
 *   TCS3200 breakout boards where onboard white LEDs (V_f ~ 2.9V) are wired to V_CC,
 *   LED current and emitted flux are lower at 3.3V than at 5.0V (approximated as 0.72x).
 */
export function computeSupplyVoltageEffects(supplyVoltageV = 5) {
  const vcc = Number(supplyVoltageV) === 3.3 ? 3.3 : 5.0;
  return {
    vcc,
    outputHighV: vcc,
    ledDriveFactor: vcc === 3.3 ? 0.72 : 1.0
  };
}

/**
 * Compute full optoelectronic sensor frequencies (in Hz) and signal timing metrics.
 */
export function simulateSensorChannelFrequencies({
  powerOn = false,
  supplyVoltageV = 5.0,
  ledOn = false,
  scaling = "20%",
  filterChannel = "clear",
  distanceCm = 2.0,
  ambientPct = 0,
  sample = PRESET_SWATCHES.red,
  irradianceOverride = null
}) {
  const scaleInfo = SCALING_TABLE[scaling] || SCALING_TABLE["20%"];
  const activeFilter = FILTER_PIN_TABLE[filterChannel] ? filterChannel : "clear";
  const pinInfo = FILTER_PIN_TABLE[activeFilter];
  const vccEffects = computeSupplyVoltageEffects(supplyVoltageV);
  const dCm = clamp(distanceCm, 1.0, 10.0);
  const ambPct = clamp(ambientPct, 0, 100);

  if (!powerOn || scaleInfo.factor === 0) {
    return {
      operable: false,
      powerOn: Boolean(powerOn),
      supplyVoltageV: vccEffects.vcc,
      outputHighV: 0,
      ledActive: false,
      scaling,
      scaleFactor: scaleInfo.factor,
      s0Pin: powerOn ? scaleInfo.S0 : "LOW",
      s1Pin: powerOn ? scaleInfo.S1 : "LOW",
      filterChannel: activeFilter,
      s2Pin: pinInfo.S2,
      s3Pin: pinInfo.S3,
      distanceCm: dCm,
      ambientPct: ambPct,
      distanceEfficiency: computeDistanceAttenuation(dCm),
      irradianceFactor: 0,
      freq100: { red: 0, green: 0, blue: 0, clear: 0 },
      frequenciesHz: { red: 0, green: 0, blue: 0, clear: 0 },
      activeFrequencyHz: 0,
      periodUs: null,
      dutyCyclePct: 0,
      saturated: false
    };
  }

  const distEff = computeDistanceAttenuation(dCm);
  const ledIrradiance = ledOn ? distEff * vccEffects.ledDriveFactor : 0;
  const ambientIrradiance = MODEL_PARAMS.ambientScaleWeight * (ambPct / 100);
  const computedIrradiance = Math.max(0, ledIrradiance + ambientIrradiance);
  const totalIrradiance =
    irradianceOverride !== null && Number.isFinite(Number(irradianceOverride))
      ? Math.max(0, Number(irradianceOverride))
      : computedIrradiance;

  const rRef = clamp(sample?.rRef ?? 0, 0, 1);
  const gRef = clamp(sample?.gRef ?? 0, 0, 1);
  const bRef = clamp(sample?.bRef ?? 0, 0, 1);

  const m = MODEL_PARAMS.crosstalkMatrix;
  const qe = MODEL_PARAMS.quantumEfficiency;
  const F0 = MODEL_PARAMS.fullScaleBaseHz;

  const raw100Red = F0 * totalIrradiance * qe.red * (m[0][0] * rRef + m[0][1] * gRef + m[0][2] * bRef);
  const raw100Green = F0 * totalIrradiance * qe.green * (m[1][0] * rRef + m[1][1] * gRef + m[1][2] * bRef);
  const raw100Blue = F0 * totalIrradiance * qe.blue * (m[2][0] * rRef + m[2][1] * gRef + m[2][2] * bRef);
  const raw100Clear = F0 * totalIrradiance * MODEL_PARAMS.clearBroadbandGain * (0.34 * rRef + 0.36 * gRef + 0.30 * bRef);

  const sat100 = MODEL_PARAMS.maxSaturation100Hz;
  const saturated =
    raw100Red > sat100 || raw100Green > sat100 || raw100Blue > sat100 || raw100Clear > sat100;

  const freq100 = {
    red: clamp(raw100Red, 0, sat100),
    green: clamp(raw100Green, 0, sat100),
    blue: clamp(raw100Blue, 0, sat100),
    clear: clamp(raw100Clear, 0, sat100)
  };

  // Exact proportional scaling by S0/S1 factor (0.02, 0.2, 1.0)
  const frequenciesHz = {
    red: freq100.red * scaleInfo.factor,
    green: freq100.green * scaleInfo.factor,
    blue: freq100.blue * scaleInfo.factor,
    clear: freq100.clear * scaleInfo.factor
  };

  const activeFrequencyHz = frequenciesHz[activeFilter] ?? 0;
  const periodUs = activeFrequencyHz > 0 ? 1e6 / activeFrequencyHz : null;
  const dutyCyclePct = activeFrequencyHz > 0 ? MODEL_PARAMS.dutyCyclePct : 0;

  return {
    operable: true,
    powerOn: true,
    supplyVoltageV: vccEffects.vcc,
    outputHighV: vccEffects.outputHighV,
    ledActive: Boolean(ledOn),
    scaling,
    scaleFactor: scaleInfo.factor,
    s0Pin: scaleInfo.S0,
    s1Pin: scaleInfo.S1,
    filterChannel: activeFilter,
    s2Pin: pinInfo.S2,
    s3Pin: pinInfo.S3,
    distanceCm: dCm,
    ambientPct: ambPct,
    distanceEfficiency: distEff,
    irradianceFactor: totalIrradiance,
    freq100,
    frequenciesHz,
    activeFrequencyHz,
    periodUs,
    dutyCyclePct,
    saturated
  };
}

/**
 * Classify a human-readable colour name purely from measured RGB (0–255).
 */
export function classifyDetectedColorFromRgb(r, g, b, { hasSignal = true, isLowLight = false } = {}) {
  if (!hasSignal) return "NO SIGNAL";
  const rn = clamp(r, 0, 255);
  const gn = clamp(g, 0, 255);
  const bn = clamp(b, 0, 255);
  const maxC = Math.max(rn, gn, bn);
  const minC = Math.min(rn, gn, bn);
  const delta = maxC - minC;

  if (maxC === 0 && isLowLight) return "DARK (NO LIGHT)";
  if (maxC < 18) return "BLACK";

  const chromaRatio = (maxC - minC) / Math.max(1, maxC);
  // True dark / matte neutral cards have low max intensity AND low chromatic contrast
  if (maxC < 40 && chromaRatio < 0.35) return "BLACK";
  if (minC >= 185 && delta <= 42) return "WHITE";
  if (delta <= 22 && chromaRatio < 0.18) {
    return maxC > 130 ? "LIGHT GREY" : "DARK GREY";
  }

  // Compute HSV Hue angle in degrees [0, 360)
  let hue = 0;
  if (delta > 0) {
    if (maxC === rn) {
      hue = 60 * (((gn - bn) / delta) % 6);
    } else if (maxC === gn) {
      hue = 60 * ((bn - rn) / delta + 2);
    } else {
      hue = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (hue < 0) hue += 360;

  if (hue >= 340 || hue < 16) return "RED";
  if (hue >= 16 && hue < 42) return "ORANGE";
  if (hue >= 42 && hue < 72) return "YELLOW";
  if (hue >= 72 && hue < 162) return "GREEN";
  if (hue >= 162 && hue < 200) return "CYAN";
  if (hue >= 200 && hue < 252) return "BLUE";
  if (hue >= 252 && hue < 285) return "VIOLET";
  return "MAGENTA";
}

/**
 * Convert measured R, G, B, Clear frequencies into RGB (0–255) & colour classification.
 * Derived strictly from measured sensor frequencies + calibration white reference.
 */
export function reconstructRgbFromMeasuredFrequencies({
  frequenciesHz,
  scaleFactor,
  whiteRef100Hz = getFactoryWhiteReference100Hz(),
  powerOn = false,
  saturated = false
}) {
  if (!powerOn || !scaleFactor || scaleFactor <= 0) {
    return {
      r: 0,
      g: 0,
      b: 0,
      hex: "#000000",
      detectedColor: "OFFLINE",
      status: "OFFLINE",
      warning: "Main power supply or frequency output is OFF.",
      signalQualityPct: 0,
      chromaticity: { r: 0, g: 0, b: 0 }
    };
  }

  const fR = Math.max(0, Number(frequenciesHz?.red || 0));
  const fG = Math.max(0, Number(frequenciesHz?.green || 0));
  const fB = Math.max(0, Number(frequenciesHz?.blue || 0));
  const fC = Math.max(0, Number(frequenciesHz?.clear || 0));

  // Scale measured frequencies back to 100%-equivalent baseline for scale-invariant colorimetry
  const f100R = fR / scaleFactor;
  const f100G = fG / scaleFactor;
  const f100B = fB / scaleFactor;
  const f100C = fC / scaleFactor;

  if (f100R <= 0 && f100G <= 0 && f100B <= 0 && f100C <= 0) {
    return {
      r: 0,
      g: 0,
      b: 0,
      hex: "#000000",
      detectedColor: "DARK (NO LIGHT)",
      status: "INSUFFICIENT LIGHT",
      warning: "Zero incident light detected. Enable illumination LEDs or raise ambient illumination.",
      signalQualityPct: 0,
      chromaticity: { r: 0, g: 0, b: 0 }
    };
  }

  const wR = Number(whiteRef100Hz?.red);
  const wG = Number(whiteRef100Hz?.green);
  const wB = Number(whiteRef100Hz?.blue);
  const wC = Number(whiteRef100Hz?.clear);
  if (!Number.isFinite(wR) || !Number.isFinite(wG) || !Number.isFinite(wB) || wR < 500 || wG < 500 || wB < 500) {
    return {
      r: 0,
      g: 0,
      b: 0,
      hex: "#000000",
      detectedColor: "INVALID CALIBRATION",
      status: "INVALID CALIBRATION",
      warning: "Calibration reference is invalid or too low (< 500 Hz full-scale). Reset calibration or recalibrate on a White Reference card.",
      signalQualityPct: 0,
      chromaticity: { r: 0, g: 0, b: 0 }
    };
  }

  // Normalize by white calibration reference + quantum efficiency compensation
  const qe = MODEL_PARAMS.quantumEfficiency;
  const uR = f100R / wR;
  const uG = (f100G / wG);
  const uB = (f100B / wB);

  // White ref already includes QE factors, so [uR, uG, uB] directly estimates M * s
  const inv = INV_CROSSTALK_MATRIX;
  const estR = inv[0][0] * uR + inv[0][1] * uG + inv[0][2] * uB;
  const estG = inv[1][0] * uR + inv[1][1] * uG + inv[1][2] * uB;
  const estB = inv[2][0] * uR + inv[2][1] * uG + inv[2][2] * uB;

  const r = Math.round(clamp(estR, 0, 1) * 255);
  const g = Math.round(clamp(estG, 0, 1) * 255);
  const b = Math.round(clamp(estB, 0, 1) * 255);
  const hex = rgbToHex(r, g, b);

  // Normalized chromaticity ratios from measured frequencies
  const sumF = fR + fG + fB;
  const chromaticity = sumF > 0
    ? { r: fR / sumF, g: fG / sumF, b: fB / sumF }
    : { r: 0, g: 0, b: 0 };

  const isLowLight = f100C < MODEL_PARAMS.minReliableClear100Hz && (uR < 0.12 && uG < 0.12 && uB < 0.12);
  const detectedColor = classifyDetectedColorFromRgb(r, g, b, {
    hasSignal: true,
    isLowLight
  });

  // Explicit signal-to-threshold quality metric (0–100%, defined purely from measured f_clear vs reference)
  const wClear = Number.isFinite(wC) && wC >= 500 ? wC : (wR + wG + wB) / 2.2;
  const signalQualityPct = clamp(Math.round((f100C / (wClear * 0.5)) * 100), 0, 100);

  let status = "ACTIVE";
  let warning = null;
  if (saturated) {
    status = "SATURATED";
    warning = "Sensor output reached upper saturation limit (500 kHz full-scale). Increase distance or lower light.";
  } else if (isLowLight) {
    status = "LOW ILLUMINATION";
    warning = "Very low reflected light (< 10% nominal irradiance). Enable LEDs or move object closer (1.5–4.0 cm) / recalibrate.";
  } else if (estR > 1.15 || estG > 1.15 || estB > 1.15) {
    status = "OVER-EXPOSED";
    warning = "Measured intensity exceeds current white calibration reference. Re-calibrate white balance at this distance.";
  }

  return {
    r,
    g,
    b,
    hex,
    detectedColor,
    status,
    warning,
    signalQualityPct,
    chromaticity,
    _qeUsed: qe
  };
}

/**
 * Format frequency neatly in Hz (matching engineering instrument readouts).
 */
export function formatFrequencyHz(freqHz) {
  const f = Math.max(0, Number(freqHz) || 0);
  if (f === 0) return "0 Hz";
  if (f < 10) return `${f.toFixed(2)} Hz`;
  if (f < 100) return `${f.toFixed(1)} Hz`;
  return `${Math.round(f).toLocaleString("en-US")} Hz`;
}

/**
 * Format period neatly in microseconds (us) or milliseconds (ms).
 */
export function formatPeriodUs(periodUs) {
  if (periodUs === null || periodUs === undefined || !Number.isFinite(periodUs) || periodUs <= 0) {
    return "— µs";
  }
  if (periodUs >= 10000) {
    return `${Math.round(periodUs).toLocaleString("en-US")} µs`;
  }
  if (periodUs >= 100) {
    return `${periodUs.toFixed(1)} µs`;
  }
  return `${periodUs.toFixed(2)} µs`;
}
