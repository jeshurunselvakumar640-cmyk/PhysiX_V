/**
 * PhysiX — Hall Effect Semiconductor Physics Engine
 *
 * Pure, DOM-independent SI magnetotransport engine (single-dominant-carrier model).
 *
 * Documented Right-Handed Coordinate & Sign Convention:
 *  - +x : Rightward along sample length L (positive current direction I > 0)
 *  - +y : Transverse top edge relative to bottom edge (-y), width w
 *  - +z : Out of sample plane toward viewer; positive magnetic field B > 0
 *         points INTO the sample (-z) between N (front) and S (rear) poles
 *  - Voltmeter polarity : V_H = V(+y edge) - V(-y edge)
 *
 * Lorentz Force Derivation: F_B = q * (v_d x B)
 *  - N-type (q = -e, I > 0 -> v_d along -x, B > 0 along -z):
 *      F_B = (-e)(-v_d x_hat) x (-B z_hat) = -e*v_d*B*(x_hat x z_hat) = +e*v_d*B y_hat (toward +y edge)
 *      Electrons (-) accumulate on +y edge -> V(+y) < V(-y) -> V_H < 0, R_H = -1/(n*e) < 0.
 *  - P-type (q = +e, I > 0 -> v_d along +x, B > 0 along -z):
 *      F_B = (+e)(+v_d x_hat) x (-B z_hat) = -e*v_d*B*(x_hat x z_hat) = +e*v_d*B y_hat (toward +y edge)
 *      Holes (+) accumulate on +y edge -> V(+y) > V(-y) -> V_H > 0, R_H = +1/(p*e) > 0.
 *  - Reversing I or B alone reverses F_B and V_H polarity; reversing both restores polarity.
 */

export const ELEMENTARY_CHARGE = 1.602176634e-19; // C (exact 2019 SI definition)

export const MATERIAL_PRESETS = {
  "custom-n": {
    id: "custom-n",
    name: "Standard n-Type Semiconductor (Baseline)",
    shortName: "n-Semi",
    carrierType: "n-type",
    carrierConcentrationM3: 1e22,
    resistivityOhmM: 0.015,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    colorHex: "#0284c7"
  },
  "n-ge": {
    id: "n-ge",
    name: "n-type Germanium (Ge)",
    shortName: "n-Ge",
    carrierType: "n-type",
    carrierConcentrationM3: 1.64e20,
    resistivityOhmM: 0.098,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    colorHex: "#2563eb"
  },
  "p-ge": {
    id: "p-ge",
    name: "p-type Germanium (Ge)",
    shortName: "p-Ge",
    carrierType: "p-type",
    carrierConcentrationM3: 1.92e20,
    resistivityOhmM: 0.171,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    colorHex: "#d97706"
  },
  "n-si": {
    id: "n-si",
    name: "n-type Silicon (Si)",
    shortName: "n-Si",
    carrierType: "n-type",
    carrierConcentrationM3: 5.0e21,
    resistivityOhmM: 0.009,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    colorHex: "#6d28d9"
  },
  "p-si": {
    id: "p-si",
    name: "p-type Silicon (Si)",
    shortName: "p-Si",
    carrierType: "p-type",
    carrierConcentrationM3: 5.0e21,
    resistivityOhmM: 0.026,
    thicknessMm: 0.5,
    widthMm: 5.0,
    lengthMm: 20.0,
    colorHex: "#059669"
  }
};

export const LIMITS = {
  minCurrentMa: 1,
  maxCurrentMa: 50,
  minFieldT: 0,
  maxFieldT: 1.0,
  minThicknessMm: 0.1,
  maxThicknessMm: 2.0,
  minWidthMm: 2.0,
  maxWidthMm: 10.0,
  minLengthMm: 5.0,
  maxLengthMm: 30.0,
  minCarrierConcM3: 1e20,
  maxCarrierConcM3: 1e25,
  minTempK: 200,
  maxTempK: 400
};

/**
 * Validate physical inputs in SI / laboratory units. Rejects invalid inputs cleanly.
 */
export function validateInputs({
  currentA,
  magneticFieldT,
  thicknessM,
  widthM,
  lengthM,
  carrierConcentrationM3,
  carrierType = "n-type",
  temperatureK = 300,
  resistivityOhmM = null
}) {
  const I = Number(currentA);
  if (!Number.isFinite(I) || I === 0 || Math.abs(I) < 1e-6 || Math.abs(I) > 1.0) {
    return { valid: false, error: "Sample current magnitude must be a finite non-zero value (1–50 mA typical)." };
  }

  const B = Number(magneticFieldT);
  if (!Number.isFinite(B) || Math.abs(B) > 5.0) {
    return { valid: false, error: "Magnetic field B must be a finite number (0–1 T typical)." };
  }

  const t = Number(thicknessM);
  if (!Number.isFinite(t) || t <= 0 || t > 0.05) {
    return { valid: false, error: "Sample thickness t must be strictly positive (0.1–2.0 mm typical)." };
  }

  const w = Number(widthM);
  if (!Number.isFinite(w) || w <= 0 || w > 0.1) {
    return { valid: false, error: "Sample width w must be strictly positive (2–10 mm typical)." };
  }

  const L = Number(lengthM);
  if (!Number.isFinite(L) || L <= 0 || L > 0.5) {
    return { valid: false, error: "Sample length L must be strictly positive (5–30 mm typical)." };
  }

  const n = Number(carrierConcentrationM3);
  if (!Number.isFinite(n) || n <= 0) {
    return { valid: false, error: "Carrier concentration must be strictly positive (10²⁰–10²⁵ m⁻³)." };
  }

  if (carrierType !== "n-type" && carrierType !== "p-type") {
    return { valid: false, error: "Carrier type must be 'n-type' or 'p-type'." };
  }

  const T = Number(temperatureK);
  if (!Number.isFinite(T) || T <= 0) {
    return { valid: false, error: "Temperature must be a positive value in Kelvin (200–400 K typical)." };
  }

  let rho = null;
  if (resistivityOhmM !== null && resistivityOhmM !== undefined && resistivityOhmM !== "") {
    const rVal = Number(resistivityOhmM);
    if (!Number.isFinite(rVal) || rVal <= 0) {
      return { valid: false, error: "Resistivity ρ must be strictly positive when specified." };
    }
    rho = rVal;
  }

  return {
    valid: true,
    currentA: I,
    magneticFieldT: B,
    thicknessM: t,
    widthM: w,
    lengthM: L,
    carrierConcentrationM3: n,
    carrierType,
    temperatureK: T,
    resistivityOhmM: rho
  };
}

/**
 * Single-carrier Hall Coefficient RH (m³/C):
 *   N-type: RH = -1 / (n * e)
 *   P-type: RH = +1 / (p * e)
 */
export function computeHallCoefficient(carrierConcentrationM3, carrierType = "n-type") {
  const n = Number(carrierConcentrationM3);
  if (!Number.isFinite(n) || n <= 0) {
    return { valid: false, error: "Carrier concentration must be strictly positive." };
  }
  if (carrierType !== "n-type" && carrierType !== "p-type") {
    return { valid: false, error: "Carrier type must be 'n-type' or 'p-type'." };
  }
  const sign = carrierType === "n-type" ? -1 : 1;
  const hallCoeffM3C = sign / (n * ELEMENTARY_CHARGE);
  return { valid: true, hallCoeffM3C, carrierSign: sign };
}

/**
 * Derive vector Lorentz deflection direction & velocity signs for animation & UI.
 * +x = right (I > 0), +y = top edge, B > 0 = into plane (-z).
 */
export function computeCarrierKinematicsDirections({ currentA, magneticFieldT, carrierType = "n-type" }) {
  const iSign = currentA >= 0 ? 1 : -1;
  const bSign = magneticFieldT >= 0 ? 1 : -1;
  const qSign = carrierType === "n-type" ? -1 : 1;

  // Drift velocity direction along x: v_d is aligned with I for +q (holes), opposite I for -q (electrons)
  const driftDirectionX = qSign * iSign;
  // Lorentz force direction along y: F_B = q (v_d x B) -> (qSign)(qSign * iSign)(bSign) * (x_hat x -z_hat) = iSign * bSign * (+y_hat)
  const lorentzForceDirectionY = iSign * bSign; // +1 = top (+y edge), -1 = bottom (-y edge), 0 only if B === 0
  const effectiveDeflectionY = magneticFieldT === 0 ? 0 : lorentzForceDirectionY;

  return {
    currentDirectionX: iSign,
    fieldDirectionSign: bSign,
    carrierChargeSign: qSign,
    driftDirectionX,
    lorentzForceDirectionY: effectiveDeflectionY,
    accumulatedEdgeTopSign: effectiveDeflectionY === 0 ? 0 : qSign * effectiveDeflectionY
  };
}

/**
 * Run complete Mode A (Known Carrier Concentration) Hall Effect calculation in strict SI.
 */
export function computeHallEffectMetrics({
  currentA = 0.01,
  magneticFieldT = 0.5,
  thicknessM = 0.0005,
  widthM = 0.005,
  lengthM = 0.02,
  carrierConcentrationM3 = 1e22,
  carrierType = "n-type",
  temperatureK = 300,
  resistivityOhmM = null,
  fieldAngleDeg = 90
}) {
  const check = validateInputs({
    currentA,
    magneticFieldT,
    thicknessM,
    widthM,
    lengthM,
    carrierConcentrationM3,
    carrierType,
    temperatureK,
    resistivityOhmM
  });
  if (!check.valid) return { valid: false, error: check.error };

  const rhRes = computeHallCoefficient(check.carrierConcentrationM3, check.carrierType);
  if (!rhRes.valid) return rhRes;

  const I = check.currentA;
  const B = check.magneticFieldT;
  const t = check.thicknessM;
  const w = check.widthM;
  const L = check.lengthM;
  const n = check.carrierConcentrationM3;
  const RH = rhRes.hallCoeffM3C;

  // Zero-field exact handling: avoids any -0 or spurious floating rounding
  const isZeroField = B === 0;
  const hallVoltageV = isZeroField ? 0 : (RH * I * B) / t;
  const hallElectricFieldVm = isZeroField ? 0 : hallVoltageV / w;

  const crossAreaM2 = w * t;
  const currentDensityAm2 = I / crossAreaM2; // signed along x
  const driftSpeedMs = Math.abs(I) / (n * ELEMENTARY_CHARGE * crossAreaM2);

  // Magnetic Lorentz force magnitude FB = |e * vd * B * sin(angle)|
  const sinAngle = Math.sin((Number(fieldAngleDeg) * Math.PI) / 180);
  const magneticForceN = isZeroField ? 0 : Math.abs(ELEMENTARY_CHARGE * driftSpeedMs * B * sinAngle);

  // Mobility requires independent electrical resistivity / conductivity input
  const mobilityM2Vs = check.resistivityOhmM ? Math.abs(RH) / check.resistivityOhmM : null;
  const longitudinalVoltageV = check.resistivityOhmM ? (Math.abs(I) * check.resistivityOhmM * L) / crossAreaM2 : null;

  const kinematics = computeCarrierKinematicsDirections({
    currentA: I,
    magneticFieldT: B,
    carrierType: check.carrierType
  });

  const polarityLabel =
    hallVoltageV > 0
      ? "Positive (+y top edge > −y bottom edge)"
      : hallVoltageV < 0
      ? "Negative (+y top edge < −y bottom edge)"
      : "Zero (B = 0 T)";

  return {
    valid: true,
    ...check,
    hallCoeffM3C: RH,
    hallVoltageV,
    hallVoltageMv: hallVoltageV * 1e3,
    hallElectricFieldVm,
    currentDensityAm2,
    currentDensityMagnitudeAm2: Math.abs(currentDensityAm2),
    driftSpeedMs,
    magneticForceN,
    mobilityM2Vs,
    longitudinalVoltageV,
    polarityLabel,
    ...kinematics
  };
}

/**
 * Mode B (Unknown Carrier Concentration): Determine RH, n, and carrier type
 * from measured Hall Voltage VH, Current I, Magnetic Field B, and Thickness t:
 *   RH = VH * t / (I * B)
 *   n  = 1 / (e * |RH|)
 */
export function calculateCarrierFromHallMeasurement({
  hallVoltageV,
  currentA,
  magneticFieldT,
  thicknessM,
  resistivityOhmM = null
}) {
  const vh = Number(hallVoltageV);
  const I = Number(currentA);
  const B = Number(magneticFieldT);
  const t = Number(thicknessM);

  if (!Number.isFinite(vh)) {
    return { valid: false, error: "Measured Hall voltage must be a finite number (in V)." };
  }
  if (!Number.isFinite(I) || I === 0) {
    return { valid: false, error: "Current I cannot be zero when determining Hall coefficient." };
  }
  if (!Number.isFinite(B) || B === 0) {
    return { valid: false, error: "Magnetic field B cannot be zero (division by zero in RH = VH·t / I·B)." };
  }
  if (!Number.isFinite(t) || t <= 0) {
    return { valid: false, error: "Sample thickness t must be strictly positive (in m)." };
  }
  if (vh === 0) {
    return { valid: false, error: "Measured Hall voltage V_H is zero; carrier concentration cannot be finite." };
  }

  const hallCoeffM3C = (vh * t) / (I * B);
  const carrierConcentrationM3 = 1 / (ELEMENTARY_CHARGE * Math.abs(hallCoeffM3C));
  const carrierType = hallCoeffM3C < 0 ? "n-type" : "p-type";

  let mobilityM2Vs = null;
  if (resistivityOhmM !== null && resistivityOhmM !== undefined && resistivityOhmM !== "") {
    const rho = Number(resistivityOhmM);
    if (!Number.isFinite(rho) || rho <= 0) {
      return { valid: false, error: "Resistivity ρ must be positive when computing Hall mobility." };
    }
    mobilityM2Vs = Math.abs(hallCoeffM3C) / rho;
  }

  return {
    valid: true,
    hallCoeffM3C,
    carrierConcentrationM3,
    carrierType,
    mobilityM2Vs,
    steps: {
      numeratorVm: vh * t,
      denominatorAT: I * B
    }
  };
}
