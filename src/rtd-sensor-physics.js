/**
 * PhysiX — Pure Physics Engine for Resistance Temperature Detector (RTD) Laboratory
 * IEC 60751 Standard Platinum Callendar-Van Dusen Model:
 *   T >= 0 C: R(T) = R0 * [1 + A*T + B*T^2]
 *   T <  0 C: R(T) = R0 * [1 + A*T + B*T^2 + C*(T - 100)*T^3]
 * A = 3.9083e-3 /C, B = -5.775e-7 /C^2, C = -4.183e-12 /C^4
 */

export const IEC60751_COEFFICIENTS = {
  A: 3.9083e-3,
  B: -5.775e-7,
  C: -4.183e-12,
  nominalTcr: 0.00385
};

export const RTD_TYPES = {
  pt100: { id: "pt100", name: "Pt100", r0: 100, tcr: 0.00385, color: "#6d28d9" },
  pt1000: { id: "pt1000", name: "Pt1000", r0: 1000, tcr: 0.00385, color: "#0284c7" },
  custom: { id: "custom", name: "Custom Platinum (Custom R0)", r0: 500, tcr: 0.00385, color: "#0d9488" }
};

export const RTD_LIMITS = {
  minTempC: -200,
  maxTempC: 850,
  minR0: 1,
  maxR0: 10000,
  minExcitationMa: 0.05,
  maxExcitationMa: 10
};

/**
 * Computes ideal platinum RTD resistance (Ohm) at temperatureC using IEC 60751 Callendar-Van Dusen.
 */
export function computeRtdResistance(temperatureC, r0 = 100, coeffs = IEC60751_COEFFICIENTS) {
  if (!Number.isFinite(temperatureC) || !Number.isFinite(r0) || r0 <= 0) return null;
  if (temperatureC < RTD_LIMITS.minTempC || temperatureC > RTD_LIMITS.maxTempC) return null;

  const { A, B, C } = coeffs;
  const T = temperatureC;
  const belowZeroTerm = T < 0 ? C * (T - 100) * Math.pow(T, 3) : 0;
  return r0 * (1 + A * T + B * T * T + belowZeroTerm);
}

/**
 * Numerically inverts Callendar-Van Dusen relation R(T) -> T (C) via safeguarded bisection.
 * Works accurately across both T >= 0 and T < 0 ranges without piecewise approximation discontinuities.
 */
export function invertRtdResistanceToTemp(resistanceOhm, r0 = 100, coeffs = IEC60751_COEFFICIENTS) {
  if (!Number.isFinite(resistanceOhm) || resistanceOhm <= 0 || !Number.isFinite(r0) || r0 <= 0) {
    return null;
  }
  const rMin = computeRtdResistance(RTD_LIMITS.minTempC, r0, coeffs);
  const rMax = computeRtdResistance(RTD_LIMITS.maxTempC, r0, coeffs);
  if (rMin === null || rMax === null || resistanceOhm < rMin - 1e-6 || resistanceOhm > rMax + 1e-6) {
    return null;
  }

  let lo = RTD_LIMITS.minTempC;
  let hi = RTD_LIMITS.maxTempC;
  for (let i = 0; i < 64; i++) {
    const mid = 0.5 * (lo + hi);
    const rMid = computeRtdResistance(mid, r0, coeffs);
    if (rMid < resistanceOhm) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * First-order exponential thermal probe response model.
 */
export function stepFirstOrderThermal(currentTempC, targetTempC, dtSec, tauSec = 1.5) {
  if (!Number.isFinite(targetTempC)) return currentTempC;
  if (!Number.isFinite(tauSec) || tauSec <= 0 || !Number.isFinite(dtSec) || dtSec <= 0) {
    return targetTempC;
  }
  const alpha = 1 - Math.exp(-dtSec / tauSec);
  return currentTempC + (targetTempC - currentTempC) * alpha;
}

/**
 * Computes added lead resistance according to 2-wire, 3-wire (compensated mismatch), or 4-wire Kelvin model.
 */
export function computeLeadContributionOhm({
  wiring = "4-wire",
  leadResistancePerWireOhm = 0.35,
  threeWireMismatchOhm = 0.015
}) {
  const perWire = Math.max(0, Number(leadResistancePerWireOhm) || 0);
  if (wiring === "2-wire") {
    return 2 * perWire; // Outgoing + return lead in series
  }
  if (wiring === "3-wire") {
    // Practical 3-wire Wheatstone/bridge compensation cancels equal leads up to small lead-matching asymmetry
    return perWire > 0 ? Math.max(0, Math.min(2 * perWire, Number(threeWireMismatchOhm) || 0)) : 0;
  }
  // 4-wire Kelvin measurement separates current drive & voltage sense -> 0 ideal lead contribution
  return 0;
}

/**
 * Evaluates full RTD electrical + thermometric measurement state.
 * Supports Mode A ('temp_to_res') and Mode B ('res_to_temp').
 */
export function calculateRtdMeasurement(input = {}) {
  const sensorType = RTD_TYPES[input.sensorId] ? input.sensorId : "pt100";
  const baseModel = RTD_TYPES[sensorType];
  const r0 = input.sensorId === "custom" ? Number(input.customR0 ?? 500) : Number(input.r0 ?? baseModel.r0);
  const powerOn = input.powerOn !== false;
  const mode = input.mode === "res_to_temp" ? "res_to_temp" : "temp_to_res";
  const wiring = ["2-wire", "3-wire", "4-wire"].includes(input.wiring) ? input.wiring : "4-wire";
  const excitationMa = Number(input.excitationMa ?? 1.0);
  const minRangeC = Number(input.minRangeC ?? RTD_LIMITS.minTempC);
  const maxRangeC = Number(input.maxRangeC ?? RTD_LIMITS.maxTempC);
  const leadResistancePerWireOhm = Number(input.leadResistancePerWireOhm ?? 0.35);
  const threeWireMismatchOhm = Number(input.threeWireMismatchOhm ?? 0.015);
  const calibrationOffsetOhm = Number(input.calibrationOffsetOhm ?? 0);
  const noiseStdOhm = Math.max(0, Number(input.noiseStdOhm ?? 0));
  const noiseSampleUnit = Number(input.noiseSampleUnit ?? 0);
  const enableSelfHeating = input.enableSelfHeating === true;
  const selfHeatingCoeffCPerMw = Number(input.selfHeatingCoeffCPerMw ?? 0.45);
  const adcBits = Number(input.adcBits ?? 0); // 0 = continuous ideal readout; e.g., 12, 16, 24

  if (!Number.isFinite(r0) || r0 < RTD_LIMITS.minR0 || r0 > RTD_LIMITS.maxR0) {
    return {
      valid: false,
      statusCode: "INVALID_R0",
      statusLabel: `Invalid nominal resistance R0 (${RTD_LIMITS.minR0}-${RTD_LIMITS.maxR0} Ohm)`,
      r0
    };
  }

  if (!powerOn) {
    return {
      valid: false,
      statusCode: "SUPPLY_OFF",
      statusLabel: "Excitation Current Supply OFF",
      r0,
      wiring,
      excitationMa: 0,
      rtdResistanceOhm: null,
      measuredResistanceOhm: null,
      voltageV: null,
      voltageMv: null
    };
  }

  if (!Number.isFinite(excitationMa) || excitationMa <= 0 || excitationMa > RTD_LIMITS.maxExcitationMa) {
    return {
      valid: false,
      statusCode: "INVALID_CURRENT",
      statusLabel: "Invalid excitation current (must be > 0 and <= 10 mA)",
      r0,
      wiring,
      excitationMa
    };
  }

  let trueTempC;
  let rtdResistanceOhm;

  if (mode === "res_to_temp") {
    const targetMeasuredOhm = Number(input.inputResistanceOhm ?? r0);
    if (!Number.isFinite(targetMeasuredOhm) || targetMeasuredOhm <= 0) {
      return {
        valid: false,
        statusCode: "INVALID_RESISTANCE",
        statusLabel: "Input resistance must be positive (Ohm)",
        r0
      };
    }
    const leadAdded = computeLeadContributionOhm({ wiring, leadResistancePerWireOhm, threeWireMismatchOhm });
    const adjustedElementOhm = targetMeasuredOhm - leadAdded - calibrationOffsetOhm;
    const invT = invertRtdResistanceToTemp(adjustedElementOhm, r0);
    if (invT === null || invT < minRangeC || invT > maxRangeC) {
      return {
        valid: false,
        statusCode: "OUT_OF_RANGE",
        statusLabel: `Resistance implies temperature outside range (${minRangeC} to ${maxRangeC} C)`,
        r0
      };
    }
    trueTempC = invT;
    rtdResistanceOhm = adjustedElementOhm;
  } else {
    trueTempC = Number(input.temperatureC ?? 25);
    if (!Number.isFinite(trueTempC) || trueTempC < minRangeC || trueTempC > maxRangeC) {
      return {
        valid: false,
        statusCode: "OUT_OF_RANGE",
        statusLabel: `Temperature out of configured range (${minRangeC} to ${maxRangeC} C)`,
        r0
      };
    }
    rtdResistanceOhm = computeRtdResistance(trueTempC, r0);
    if (rtdResistanceOhm === null) {
      return {
        valid: false,
        statusCode: "INVALID_TEMP",
        statusLabel: "Temperature outside Callendar-Van Dusen bounds",
        r0
      };
    }
  }

  const currentAmps = excitationMa * 1e-3;
  const dissipatedPowerMw = currentAmps * currentAmps * rtdResistanceOhm * 1e3;
  const selfHeatingDeltaC = enableSelfHeating ? dissipatedPowerMw * selfHeatingCoeffCPerMw : 0;
  const effectiveElementTempC = trueTempC + selfHeatingDeltaC;
  const heatedRtdOhm = enableSelfHeating
    ? computeRtdResistance(effectiveElementTempC, r0) ?? rtdResistanceOhm
    : rtdResistanceOhm;

  const leadAddedOhm = computeLeadContributionOhm({
    wiring,
    leadResistancePerWireOhm,
    threeWireMismatchOhm
  });

  const noiseOhm = noiseStdOhm > 0 ? noiseStdOhm * Math.max(-2, Math.min(2, noiseSampleUnit)) : 0;
  let measuredResistanceOhm = heatedRtdOhm + leadAddedOhm + calibrationOffsetOhm + noiseOhm;

  if (adcBits >= 8 && adcBits <= 20) {
    const fullScaleOhm = r0 * 4.0;
    const step = fullScaleOhm / (Math.pow(2, adcBits) - 1);
    measuredResistanceOhm = Math.round(measuredResistanceOhm / step) * step;
  }

  const deltaROhm = heatedRtdOhm - r0;
  const voltageV = currentAmps * measuredResistanceOhm;
  const voltageMv = voltageV * 1000.0;
  const estimatedTempC = invertRtdResistanceToTemp(measuredResistanceOhm, r0);
  const tempErrorC = estimatedTempC !== null ? estimatedTempC - trueTempC : null;

  return {
    valid: true,
    statusCode: "ACTIVE",
    statusLabel: `Measuring (${wiring}, ${baseModel.name})`,
    mode,
    sensorId: sensorType,
    sensorName: baseModel.name,
    r0,
    wiring,
    trueTempC,
    effectiveElementTempC,
    selfHeatingDeltaC,
    rtdResistanceOhm: heatedRtdOhm,
    leadAddedOhm,
    measuredResistanceOhm,
    deltaROhm,
    excitationMa,
    voltageV,
    voltageMv,
    estimatedTempC,
    tempErrorC,
    calibrationOffsetOhm
  };
}
