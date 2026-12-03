/**
 * PhysiX — Experiment 7: Optical Fibre Attenuation Physics Engine
 * Pure JavaScript SI optical propagation, decibel attenuation, dBm conversion,
 * separated intrinsic/connector/coupling/bending loss model, Direct method, and Cutback method.
 *
 * Zero DOM or UI dependencies.
 */

export const LIMITS = Object.freeze({
  MIN_WAVELENGTH_NM: 400,
  MAX_WAVELENGTH_NM: 700,
  MIN_POWER_MW: 0.05,
  MAX_POWER_MW: 20,
  MIN_LENGTH_KM: 0.05,
  MAX_LENGTH_KM: 20,
  MIN_ALPHA_DB_PER_KM: 0.05,
  MAX_ALPHA_DB_PER_KM: 250,
  MIN_EXTRA_LOSS_DB: 0,
  MAX_EXTRA_LOSS_DB: 30,
  MIN_BEND_RADIUS_MM: 5,
  MAX_BEND_RADIUS_MM: 100
});

export const WAVELENGTH_PRESETS_NM = Object.freeze([450, 532, 589, 650, 660]);

function isFiniteNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Convert mW to Watts (SI base power unit).
 */
export function mwToW(powerMw) {
  return powerMw * 1e-3;
}

/**
 * Convert Watts to mW.
 */
export function wToMw(powerW) {
  return powerW * 1e3;
}

/**
 * Convert optical power in mW to dBm: P(dBm) = 10 log10(P(mW)).
 */
export function mwToDbm(powerMw) {
  if (!isFiniteNum(powerMw) || powerMw <= 0) {
    return { valid: false, value: null, unit: "dBm", error: "Optical power in mW must be strictly positive (> 0) for dBm conversion." };
  }
  const dbm = 10 * Math.log10(powerMw);
  return { valid: true, value: dbm, unit: "dBm", error: null };
}

/**
 * Convert dBm to optical power in mW: P(mW) = 10^(P(dBm)/10).
 */
export function dbmToMw(powerDbm) {
  if (!isFiniteNum(powerDbm) || powerDbm < -120 || powerDbm > 80) {
    return { valid: false, value: null, unit: "mW", error: "Power in dBm must be finite within [-120, +80] dBm." };
  }
  const mw = Math.pow(10, powerDbm / 10);
  return { valid: true, value: mw, valueW: mwToW(mw), unit: "mW", error: null };
}

/**
 * Wavelength (400-700 nm) to visible RGB/Hex rendering color.
 */
export function wavelengthNmToColor(wlNm) {
  const wl = Math.max(400, Math.min(700, Number(wlNm) || 650));
  let r = 0;
  let g = 0;
  let b = 0;
  if (wl >= 400 && wl < 440) {
    r = -(wl - 440) / 40;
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
  const to255 = (c) => (c <= 0 ? 0 : Math.min(255, Math.round(255 * Math.pow(c, 0.85))));
  const R = to255(r);
  const G = to255(g);
  const B = to255(b);
  const hex = `#${R.toString(16).padStart(2, "0")}${G.toString(16).padStart(2, "0")}${B.toString(16).padStart(2, "0")}`;
  return { r: R, g: G, b: B, hex, rgba: (a = 1) => `rgba(${R}, ${G}, ${B}, ${a})` };
}

/**
 * Format optical power nicely across mW, uW, or nW ranges.
 */
export function formatOpticalPower(powerMw, preferredUnit = "auto") {
  if (!isFiniteNum(powerMw) || powerMw < 0) return { text: "0.000", unit: "mW" };
  if (powerMw === 0) return { text: "0.000", unit: preferredUnit === "auto" ? "mW" : preferredUnit };

  if (preferredUnit === "nW") {
    return { text: (powerMw * 1e6).toFixed(2), unit: "nW" };
  }
  if (preferredUnit === "uW") {
    return { text: (powerMw * 1e3).toFixed(3), unit: "uW" };
  }
  if (preferredUnit === "mW") {
    return { text: powerMw >= 1 ? powerMw.toFixed(4) : powerMw.toFixed(6), unit: "mW" };
  }

  // Auto range
  if (powerMw >= 0.1) return { text: powerMw.toFixed(4), unit: "mW" };
  if (powerMw >= 1e-4) return { text: (powerMw * 1e3).toFixed(3), unit: "uW" };
  return { text: (powerMw * 1e6).toFixed(2), unit: "nW" };
}

/**
 * Validate forward fibre link simulation parameters.
 */
export function validateLinkInputs({
  wavelengthNm = 650,
  sourcePowerMw,
  lengthKm,
  alphaDbPerKm,
  connectorLossDb = 0,
  couplingLossDb = 0,
  bendLossDb = 0
}) {
  if (!isFiniteNum(wavelengthNm) || wavelengthNm < LIMITS.MIN_WAVELENGTH_NM || wavelengthNm > LIMITS.MAX_WAVELENGTH_NM) {
    return { valid: false, error: `Wavelength must be between ${LIMITS.MIN_WAVELENGTH_NM} nm and ${LIMITS.MAX_WAVELENGTH_NM} nm.` };
  }
  if (!isFiniteNum(sourcePowerMw) || sourcePowerMw <= 0) {
    return { valid: false, error: "Input optical power must be positive (> 0 mW)." };
  }
  if (!isFiniteNum(lengthKm) || lengthKm <= 0) {
    return { valid: false, error: "Fibre length must be positive (> 0 km)." };
  }
  if (!isFiniteNum(alphaDbPerKm) || alphaDbPerKm < 0) {
    return { valid: false, error: "Attenuation coefficient alpha must be non-negative (>= 0 dB/km)." };
  }
  if (
    !isFiniteNum(connectorLossDb) || connectorLossDb < 0 ||
    !isFiniteNum(couplingLossDb) || couplingLossDb < 0 ||
    !isFiniteNum(bendLossDb) || bendLossDb < 0
  ) {
    return { valid: false, error: "Additional connector, coupling, and bend losses must be non-negative (>= 0 dB)." };
  }
  return { valid: true, error: null };
}

/**
 * Forward optical link model separating:
 * - Intrinsic fibre attenuation: A_fibre = alpha * L_km
 * - Additional losses: A_extra = A_connector + A_coupling + A_bending
 * - Launched fibre power after input coupling: P_launched = P_source * 10^(-A_coupling/10)
 * - Output optical power: P_out = P_source * 10^(-A_total/10)
 */
export function computeLinkForward({
  wavelengthNm = 650,
  sourcePowerMw = 1.0,
  lengthKm = 1.0,
  alphaDbPerKm = 3.0,
  connectorLossDb = 0,
  couplingLossDb = 0,
  bendLossDb = 0,
  laserOn = true,
  fiberConnected = true,
  detectorZeroOffsetMw = 0
}) {
  const check = validateLinkInputs({
    wavelengthNm,
    sourcePowerMw,
    lengthKm,
    alphaDbPerKm,
    connectorLossDb,
    couplingLossDb,
    bendLossDb
  });
  if (!check.valid) return { valid: false, error: check.error };

  if (!laserOn || !fiberConnected) {
    return {
      valid: true,
      laserOn: Boolean(laserOn),
      fiberConnected: Boolean(fiberConnected),
      wavelengthNm,
      sourcePowerMw: laserOn ? sourcePowerMw : 0,
      sourcePowerW: laserOn ? mwToW(sourcePowerMw) : 0,
      launchedPowerMw: 0,
      outputPowerMw: 0,
      outputPowerW: 0,
      inputDbm: laserOn ? mwToDbm(sourcePowerMw).value : null,
      outputDbm: null,
      couplingEfficiencyPct: Math.pow(10, -couplingLossDb / 10) * 100,
      fibreLossDb: alphaDbPerKm * lengthKm,
      connectorLossDb,
      couplingLossDb,
      bendLossDb,
      additionalLossDb: connectorLossDb + couplingLossDb + bendLossDb,
      totalLossDb: alphaDbPerKm * lengthKm + connectorLossDb + couplingLossDb + bendLossDb,
      alphaDbPerKm,
      lengthKm,
      transmissionPct: 0,
      powerLossPct: 100,
      zeroOffsetMw: detectorZeroOffsetMw,
      error: null
    };
  }

  const fibreLossDb = alphaDbPerKm * lengthKm;
  const additionalLossDb = connectorLossDb + couplingLossDb + bendLossDb;
  const totalLossDb = fibreLossDb + additionalLossDb;

  const couplingFactor = Math.pow(10, -couplingLossDb / 10);
  const launchedPowerMw = sourcePowerMw * couplingFactor;
  const totalTransmissionFactor = Math.pow(10, -totalLossDb / 10);
  const rawOutputPowerMw = sourcePowerMw * totalTransmissionFactor;
  const outputPowerMw = Math.max(0, rawOutputPowerMw - (isFiniteNum(detectorZeroOffsetMw) ? detectorZeroOffsetMw : 0));

  const transmissionPct = (rawOutputPowerMw / sourcePowerMw) * 100;
  const powerLossPct = 100 - transmissionPct;

  const inDbmRes = mwToDbm(sourcePowerMw);
  const outDbmRes = rawOutputPowerMw > 0 ? mwToDbm(rawOutputPowerMw) : { valid: false, value: null };

  return {
    valid: true,
    laserOn: true,
    fiberConnected: true,
    wavelengthNm,
    sourcePowerMw,
    sourcePowerW: mwToW(sourcePowerMw),
    launchedPowerMw,
    launchedPowerW: mwToW(launchedPowerMw),
    outputPowerMw,
    rawOutputPowerMw,
    outputPowerW: mwToW(outputPowerMw),
    inputDbm: inDbmRes.value,
    outputDbm: outDbmRes.value,
    couplingEfficiencyPct: couplingFactor * 100,
    fibreLossDb,
    connectorLossDb,
    couplingLossDb,
    bendLossDb,
    additionalLossDb,
    totalLossDb,
    alphaDbPerKm,
    lengthKm,
    transmissionPct,
    powerLossPct,
    zeroOffsetMw: detectorZeroOffsetMw,
    error: null
  };
}

/**
 * METHOD A: Direct Power Measurement from measured (Pin, Pout, Lkm).
 * A(dB) = 10 log10(Pin / Pout)
 * alpha(dB/km) = A / Lkm
 */
export function computeDirectMethod({
  pinMw,
  poutMw,
  lengthKm,
  includesConnectorOrCoupling = false
}) {
  if (!isFiniteNum(pinMw) || pinMw <= 0) {
    return { valid: false, error: "Reference input power Pin must be positive (> 0 mW)." };
  }
  if (!isFiniteNum(poutMw) || poutMw <= 0) {
    return { valid: false, error: "Measured output power Pout must be positive (> 0 mW)." };
  }
  if (!isFiniteNum(lengthKm) || lengthKm <= 0) {
    return { valid: false, error: "Fibre length must be positive (> 0 km)." };
  }
  if (poutMw > pinMw) {
    return { valid: false, error: "Passive attenuation violation: measured output power cannot exceed input reference power." };
  }

  const totalLossDb = 10 * Math.log10(pinMw / poutMw);
  const attenuationCoeffDbPerKm = totalLossDb / lengthKm;
  const transmissionPct = (poutMw / pinMw) * 100;
  const powerLossPct = 100 - transmissionPct;

  return {
    valid: true,
    method: "direct",
    pinMw,
    poutMw,
    pinDbm: mwToDbm(pinMw).value,
    poutDbm: mwToDbm(poutMw).value,
    lengthKm,
    totalLossDb,
    attenuationCoeffDbPerKm,
    transmissionPct,
    powerLossPct,
    classification: includesConnectorOrCoupling
      ? "Link Insertion Loss (Includes Connector/Coupling/Bend Losses)"
      : "Fibre Attenuation (Reference Plane at Fibre Input/Output)",
    error: null
  };
}

/**
 * METHOD B: Cutback Method eliminating fixed input/output coupling losses.
 * alpha = [10 / (Llong - Lshort)] * log10(Pshort / Plong)
 */
export function computeCutbackMethod({
  lengthLongKm,
  lengthShortKm,
  powerLongMw,
  powerShortMw
}) {
  if (!isFiniteNum(lengthLongKm) || lengthLongKm <= 0 || !isFiniteNum(lengthShortKm) || lengthShortKm <= 0) {
    return { valid: false, error: "Both long and short fibre lengths must be positive (> 0 km)." };
  }
  if (lengthShortKm >= lengthLongKm) {
    return { valid: false, error: "Cutback requirement violated: short fibre length L_short must be strictly less than L_long." };
  }
  if (!isFiniteNum(powerLongMw) || powerLongMw <= 0 || !isFiniteNum(powerShortMw) || powerShortMw <= 0) {
    return { valid: false, error: "Measured long and short fibre output powers must both be positive (> 0 mW)." };
  }
  if (powerLongMw > powerShortMw) {
    return { valid: false, error: "Physical consistency error: P_long cannot exceed P_short across identical coupling conditions." };
  }

  const lengthDiffKm = lengthLongKm - lengthShortKm;
  const lossDiffDb = 10 * Math.log10(powerShortMw / powerLongMw);
  const alphaDbPerKm = lossDiffDb / lengthDiffKm;

  return {
    valid: true,
    method: "cutback",
    lengthLongKm,
    lengthShortKm,
    lengthDiffKm,
    powerLongMw,
    powerShortMw,
    powerLongDbm: mwToDbm(powerLongMw).value,
    powerShortDbm: mwToDbm(powerShortMw).value,
    lossDiffDb,
    alphaDbPerKm,
    error: null
  };
}
