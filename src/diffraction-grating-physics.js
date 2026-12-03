/**
 * PhysiX — Transmission Diffraction Grating Physics Engine
 * Pure SI calculations, independent of DOM / UI.
 *
 * Angle & Sign Convention (Documented for Normal & Oblique Incidence):
 * - All angles (incident angle alpha, diffraction angle theta_m) are signed
 *   angles measured in the plane of incidence from the grating normal (+z / optical normal).
 * - Screen lies perpendicular to the grating normal at distance L > 0 from the grating.
 * - Transverse displacement on the screen is y_m = L * tan(theta_m) measured from the
 *   grating normal datum (y = 0 at theta = 0).
 * - Oblique Grating Equation: d * (sin(theta_m) - sin(alpha)) = m * lambda
 *   At normal incidence (alpha = 0), this reduces exactly to d * sin(theta_m) = m * lambda,
 *   where the zeroth-order central maximum is at theta_0 = 0, y_0 = 0.
 *   At oblique incidence (alpha != 0), zeroth order follows theta_0 = alpha, y_0 = L * tan(alpha).
 */

export const LIMITS = Object.freeze({
  MIN_WAVELENGTH_M: 400e-9,
  MAX_WAVELENGTH_M: 700e-9,
  MIN_DENSITY_LPMM: 100,
  MAX_DENSITY_LPMM: 1200,
  MIN_DISTANCE_M: 0.2,
  MAX_DISTANCE_M: 2.0,
  MIN_INCIDENT_DEG: -15,
  MAX_INCIDENT_DEG: 15,
  MIN_LINES_N: 100,
  MAX_LINES_N: 5000
});

export const WAVELENGTH_PRESETS = Object.freeze([
  { id: "violet", label: "405 nm Violet", nm: 405 },
  { id: "blue", label: "450 nm Blue", nm: 450 },
  { id: "green", label: "532 nm Green", nm: 532 },
  { id: "sodium", label: "589 nm Sodium", nm: 589 },
  { id: "red", label: "650 nm Red", nm: 650 }
]);

export function nmToM(nm) { return nm * 1e-9; }
export function mToNm(m) { return m * 1e9; }
export function mToUm(m) { return m * 1e6; }
export function mToMm(m) { return m * 1e3; }
export function mToCm(m) { return m * 100; }
export function cmToM(cm) { return cm / 100; }
export function degToRad(deg) { return (deg * Math.PI) / 180; }
export function radToDeg(rad) { return (rad * 180) / Math.PI; }

/** Convert wavelength in nm to perceptual sRGB color values (display only). */
export function wavelengthNmToColor(wlNm) {
  let r = 0, g = 0, b = 0;
  if (wlNm >= 380 && wlNm < 440) {
    r = -(wlNm - 440) / (440 - 380);
    b = 1.0;
  } else if (wlNm >= 440 && wlNm < 490) {
    g = (wlNm - 440) / (490 - 440);
    b = 1.0;
  } else if (wlNm >= 490 && wlNm < 510) {
    g = 1.0;
    b = -(wlNm - 510) / (510 - 490);
  } else if (wlNm >= 510 && wlNm < 580) {
    r = (wlNm - 510) / (580 - 510);
    g = 1.0;
  } else if (wlNm >= 580 && wlNm < 645) {
    r = 1.0;
    g = -(wlNm - 645) / (645 - 580);
  } else if (wlNm >= 645 && wlNm <= 780) {
    r = 1.0;
  }

  let factor = 1.0;
  if (wlNm >= 380 && wlNm < 420) {
    factor = 0.35 + 0.65 * (wlNm - 380) / (420 - 380);
  } else if (wlNm > 700 && wlNm <= 780) {
    factor = 0.35 + 0.65 * (780 - wlNm) / (780 - 700);
  } else if (wlNm < 380 || wlNm > 780) {
    factor = 0;
  }

  const red = Math.round(r * factor * 255);
  const green = Math.round(g * factor * 255);
  const blue = Math.round(b * factor * 255);
  const hex = "#" + ((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1);
  return {
    r: red,
    g: green,
    b: blue,
    hex,
    rgba: (alpha) => `rgba(${red}, ${green}, ${blue}, ${alpha})`
  };
}

function isPositiveFinite(v) {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** Validate core SI experiment parameters. */
export function validateInputs({
  wavelengthM,
  gratingDensityLpMm,
  screenDistanceM,
  incidentAngleRad = 0,
  numLinesN = 1000,
  slitWidthM = null,
  useFiniteSlitEnvelope = false
}) {
  if (!isPositiveFinite(wavelengthM)) {
    return { valid: false, error: "Wavelength must be finite and greater than zero." };
  }
  if (!isPositiveFinite(gratingDensityLpMm)) {
    return { valid: false, error: "Grating density must be finite and greater than zero." };
  }
  if (!isPositiveFinite(screenDistanceM)) {
    return { valid: false, error: "Screen distance L must be finite and greater than zero." };
  }
  if (typeof incidentAngleRad !== "number" || !Number.isFinite(incidentAngleRad) || Math.abs(incidentAngleRad) >= Math.PI / 2 - 1e-4) {
    return { valid: false, error: "Incident angle must be finite and strictly within (-90°, +90°)." };
  }
  if (!isPositiveFinite(numLinesN) || numLinesN < 1) {
    return { valid: false, error: "Number of illuminated grating lines N must be at least 1." };
  }

  const spacing = 1 / (gratingDensityLpMm * 1000);
  if (useFiniteSlitEnvelope) {
    if (!isPositiveFinite(slitWidthM) || slitWidthM > spacing + 1e-15) {
      return { valid: false, error: "Slit width a must satisfy 0 < a <= grating spacing d." };
    }
  }
  return { valid: true, error: null };
}

/** Grating spacing d = 1 / (G * 1000) in metres. */
export function computeGratingSpacing(gratingDensityLpMm) {
  if (!isPositiveFinite(gratingDensityLpMm)) {
    return { valid: false, value: null, unit: "m", error: "Grating density G must be finite and > 0 lines/mm." };
  }
  const d = 1 / (gratingDensityLpMm * 1000);
  return {
    valid: true,
    value: d,
    valueUm: d * 1e6,
    unit: "m",
    error: null
  };
}

/** Signed grating equation: sin(theta_m) = sin(alpha) + m * lambda / d. Rejects |sin(theta_m)| > 1 cleanly. */
export function computeDiffractionAngle({ wavelengthM, gratingSpacingM, order, incidentAngleRad = 0 }) {
  if (!isPositiveFinite(wavelengthM) || !isPositiveFinite(gratingSpacingM)) {
    return { valid: false, value: null, unit: "rad", error: "Wavelength and grating spacing must be positive and finite." };
  }
  if (typeof order !== "number" || !Number.isInteger(order)) {
    return { valid: false, value: null, unit: "rad", error: "Diffraction order m must be an integer." };
  }
  if (typeof incidentAngleRad !== "number" || !Number.isFinite(incidentAngleRad) || Math.abs(incidentAngleRad) >= Math.PI / 2 - 1e-4) {
    return { valid: false, value: null, unit: "rad", error: "Incident angle must be within (-90°, +90°)." };
  }

  const sinTheta = Math.sin(incidentAngleRad) + (order * wavelengthM) / gratingSpacingM;
  if (!Number.isFinite(sinTheta) || Math.abs(sinTheta) > 1 + 1e-14) {
    return {
      valid: false,
      value: null,
      angleDeg: null,
      sinTheta: null,
      unit: "rad",
      error: `Order m = ${order} is not physically allowed (|sin θ_m| = ${Math.abs(sinTheta).toFixed(4)} > 1).`
    };
  }

  const exactSin = Math.max(-1, Math.min(1, sinTheta));
  const thetaRad = Math.asin(exactSin);
  return {
    valid: true,
    value: thetaRad,
    angleRad: thetaRad,
    angleDeg: radToDeg(thetaRad),
    sinTheta: exactSin,
    unit: "rad",
    error: null
  };
}

/** Compute physically possible integer orders satisfying -1 <= sin(alpha) + m * lambda / d <= 1. */
export function computeAllowedOrdersRange({ wavelengthM, gratingSpacingM, incidentAngleRad = 0 }) {
  if (!isPositiveFinite(wavelengthM) || !isPositiveFinite(gratingSpacingM)) {
    return { valid: false, orders: [], minOrder: null, maxOrder: null, maxAbsOrder: null, error: "Invalid wavelength or spacing." };
  }
  if (typeof incidentAngleRad !== "number" || !Number.isFinite(incidentAngleRad) || Math.abs(incidentAngleRad) >= Math.PI / 2 - 1e-4) {
    return { valid: false, orders: [], minOrder: null, maxOrder: null, maxAbsOrder: null, error: "Invalid incident angle." };
  }

  const sinA = Math.sin(incidentAngleRad);
  const lowBound = Math.floor((-1 - sinA) * gratingSpacingM / wavelengthM) - 1;
  const highBound = Math.ceil((1 - sinA) * gratingSpacingM / wavelengthM) + 1;

  const orders = [];
  for (let m = lowBound; m <= highBound; m++) {
    const sinTheta = sinA + (m * wavelengthM) / gratingSpacingM;
    if (Math.abs(sinTheta) <= 1 + 1e-14) {
      orders.push(m);
    }
  }

  if (orders.length === 0) {
    return { valid: false, orders: [], minOrder: null, maxOrder: null, maxAbsOrder: 0, error: "No allowed orders exist." };
  }

  const minOrder = orders[0];
  const maxOrder = orders[orders.length - 1];
  const maxAbsOrder = Math.max(Math.abs(minOrder), Math.abs(maxOrder));
  return {
    valid: true,
    orders,
    minOrder,
    maxOrder,
    maxAbsOrder,
    error: null
  };
}

/** Maximum order for a given configuration (equal to max(|m|) overall; symmetric at normal incidence). */
export function computeMaxPossibleOrder({ wavelengthM, gratingSpacingM, incidentAngleRad = 0 }) {
  const res = computeAllowedOrdersRange({ wavelengthM, gratingSpacingM, incidentAngleRad });
  if (!res.valid) return { valid: false, value: null, unit: "order", error: res.error };
  return {
    valid: true,
    value: res.maxAbsOrder,
    minOrder: res.minOrder,
    maxOrder: res.maxOrder,
    unit: "order",
    error: null
  };
}

/** Screen position y_m = L * tan(theta_m) on a screen perpendicular to grating normal at distance L. */
export function computeScreenPosition({ screenDistanceM, angleRad }) {
  if (!isPositiveFinite(screenDistanceM)) {
    return { valid: false, value: null, unit: "m", error: "Screen distance must be > 0 m." };
  }
  if (typeof angleRad !== "number" || !Number.isFinite(angleRad) || Math.abs(angleRad) >= Math.PI / 2 - 1e-6) {
    return { valid: false, value: null, unit: "m", error: "Diffraction angle hits ±90° grazing limit (cannot strike parallel flat screen)." };
  }
  const yM = screenDistanceM * Math.tan(angleRad);
  return {
    valid: true,
    value: yM,
    valueMm: yM * 1e3,
    valueCm: yM * 100,
    unit: "m",
    error: null
  };
}

/** Angular dispersion d(theta)/d(lambda) = m / (d * cos(theta)), reported in rad/m and mrad/nm. */
export function computeAngularDispersion({ order, gratingSpacingM, angleRad }) {
  if (typeof order !== "number" || !Number.isInteger(order) || !isPositiveFinite(gratingSpacingM)) {
    return { valid: false, value: null, unit: "mrad/nm", error: "Invalid order or grating spacing." };
  }
  if (typeof angleRad !== "number" || !Number.isFinite(angleRad)) {
    return { valid: false, value: null, unit: "mrad/nm", error: "Invalid diffraction angle." };
  }
  const cosTheta = Math.cos(angleRad);
  if (Math.abs(cosTheta) < 1e-4) {
    return { valid: false, value: null, unit: "mrad/nm", error: "Dispersion diverges near ±90° grazing diffraction." };
  }
  // 1 rad/m = 1e-6 mrad/nm
  const radPerM = order / (gratingSpacingM * cosTheta);
  const mradPerNm = radPerM * 1e-6;
  return {
    valid: true,
    value: mradPerNm,
    absValue: Math.abs(mradPerNm),
    valueRadPerM: radPerM,
    unit: "mrad/nm",
    error: null
  };
}

/** Ideal theoretical chromatic resolving power R = |m| * N. */
export function computeResolvingPower({ order, numLinesN }) {
  if (typeof order !== "number" || !Number.isInteger(order) || !isPositiveFinite(numLinesN)) {
    return { valid: false, value: null, unit: "dimensionless", error: "Invalid order or number of lines N." };
  }
  return {
    valid: true,
    value: Math.abs(order) * numLinesN,
    unit: "dimensionless",
    error: null
  };
}

/**
 * Finite N-slit intensity distribution I(theta) / I0.
 * Handles removable singularities at principal maxima cleanly without division by zero.
 * Supports optional single-slit diffraction envelope sinc^2(beta).
 */
export function computeIntensityAtAngle({
  angleRad,
  wavelengthM,
  gratingSpacingM,
  numLinesN,
  incidentAngleRad = 0,
  slitWidthM = null,
  useFiniteSlitEnvelope = false
}) {
  if (
    typeof angleRad !== "number" || !Number.isFinite(angleRad) ||
    !isPositiveFinite(wavelengthM) || !isPositiveFinite(gratingSpacingM) || !isPositiveFinite(numLinesN)
  ) {
    return { valid: false, value: null, unit: "relative", error: "Invalid inputs for intensity computation." };
  }

  const deltaSin = Math.sin(angleRad) - Math.sin(incidentAngleRad);
  const phiHalf = (Math.PI * gratingSpacingM * deltaSin) / wavelengthM;
  const sinHalf = Math.sin(phiHalf);

  let multiSlitFactor;
  if (Math.abs(sinHalf) < 1e-9) {
    // Exact L'Hopital limit at principal maxima: [sin(N*k*pi)/sin(k*pi)]^2 / N^2 = 1
    multiSlitFactor = 1.0;
  } else {
    const ratio = Math.sin(numLinesN * phiHalf) / sinHalf;
    multiSlitFactor = (ratio * ratio) / (numLinesN * numLinesN);
  }

  let envelope = 1.0;
  if (useFiniteSlitEnvelope && isPositiveFinite(slitWidthM)) {
    const beta = (Math.PI * slitWidthM * deltaSin) / wavelengthM;
    const sinc = Math.abs(beta) < 1e-9 ? 1.0 : Math.sin(beta) / beta;
    envelope = sinc * sinc;
  }

  const intensity = Math.max(0, Math.min(1, envelope * multiSlitFactor));
  return {
    valid: true,
    value: intensity,
    multiSlitFactor,
    envelope,
    unit: "relative",
    error: null
  };
}

/** Evaluate intensity at flat screen coordinate yM (where tan(theta) = y / L, sin(theta) = y / sqrt(L^2 + y^2)). */
export function computeIntensityAtScreenY(params) {
  const { screenPositionM, screenDistanceM } = params;
  if (typeof screenPositionM !== "number" || !Number.isFinite(screenPositionM) || !isPositiveFinite(screenDistanceM)) {
    return { valid: false, value: null, unit: "relative", error: "Invalid screen position or distance." };
  }
  const angleRad = Math.atan2(screenPositionM, screenDistanceM);
  return computeIntensityAtAngle({ ...params, angleRad });
}

/** Calculator 1: Unknown Wavelength from measured angle (or screen displacement) and grating density. */
export function calculateWavelengthFromMeasurement({
  gratingDensityLpMm,
  gratingSpacingM = null,
  order,
  diffractionAngleRad = null,
  screenDistanceM = null,
  measuredDisplacementM = null,
  incidentAngleRad = 0
}) {
  const dRes = isPositiveFinite(gratingSpacingM)
    ? { valid: true, value: gratingSpacingM }
    : computeGratingSpacing(gratingDensityLpMm);
  if (!dRes.valid) return { valid: false, value: null, wavelengthNm: null, unit: "m", error: dRes.error };

  if (typeof order !== "number" || !Number.isInteger(order) || order === 0) {
    return {
      valid: false,
      value: null,
      wavelengthNm: null,
      unit: "m",
      error: "Non-zero integer diffraction order m is required (central maximum m = 0 cannot determine λ)."
    };
  }
  if (typeof incidentAngleRad !== "number" || !Number.isFinite(incidentAngleRad) || Math.abs(incidentAngleRad) >= Math.PI / 2 - 1e-4) {
    return { valid: false, value: null, wavelengthNm: null, unit: "m", error: "Invalid incident angle." };
  }

  let thetaRad = diffractionAngleRad;
  if (thetaRad === null || thetaRad === undefined) {
    if (!isPositiveFinite(screenDistanceM) || typeof measuredDisplacementM !== "number" || !Number.isFinite(measuredDisplacementM)) {
      return { valid: false, value: null, wavelengthNm: null, unit: "m", error: "Provide measured diffraction angle or valid (L, y_m)." };
    }
    thetaRad = Math.atan2(measuredDisplacementM, screenDistanceM);
  }
  if (typeof thetaRad !== "number" || !Number.isFinite(thetaRad) || Math.abs(thetaRad) >= Math.PI / 2 - 1e-6) {
    return { valid: false, value: null, wavelengthNm: null, unit: "m", error: "Measured diffraction angle must lie within (-90°, +90°)." };
  }

  const sinTheta = Math.sin(thetaRad);
  const sinAlpha = Math.sin(incidentAngleRad);
  const wavelengthM = (dRes.value * (sinTheta - sinAlpha)) / order;

  if (!Number.isFinite(wavelengthM) || wavelengthM <= 0) {
    return {
      valid: false,
      value: null,
      wavelengthNm: null,
      unit: "m",
      error: "Inconsistent angle sign and order sign yielded non-positive wavelength. Ensure sign of (sin θ − sin α) matches sign of m."
    };
  }

  return {
    valid: true,
    value: wavelengthM,
    wavelengthM,
    wavelengthNm: wavelengthM * 1e9,
    gratingSpacingM: dRes.value,
    thetaRad,
    thetaDeg: radToDeg(thetaRad),
    sinTheta,
    sinAlpha,
    unit: "m",
    error: null
  };
}

/** Optional Calculator 2: Unknown Grating Density G (lines/mm) from known wavelength and measured angle/displacement. */
export function calculateGratingDensityFromMeasurement({
  wavelengthM,
  order,
  diffractionAngleRad = null,
  screenDistanceM = null,
  measuredDisplacementM = null,
  incidentAngleRad = 0
}) {
  if (!isPositiveFinite(wavelengthM)) {
    return { valid: false, value: null, gratingSpacingM: null, unit: "lines/mm", error: "Known wavelength must be > 0." };
  }
  if (typeof order !== "number" || !Number.isInteger(order) || order === 0) {
    return { valid: false, value: null, gratingSpacingM: null, unit: "lines/mm", error: "Non-zero integer diffraction order m is required." };
  }

  let thetaRad = diffractionAngleRad;
  if (thetaRad === null || thetaRad === undefined) {
    if (!isPositiveFinite(screenDistanceM) || typeof measuredDisplacementM !== "number" || !Number.isFinite(measuredDisplacementM)) {
      return { valid: false, value: null, gratingSpacingM: null, unit: "lines/mm", error: "Provide measured angle or (L, y_m)." };
    }
    thetaRad = Math.atan2(measuredDisplacementM, screenDistanceM);
  }
  if (typeof thetaRad !== "number" || !Number.isFinite(thetaRad) || Math.abs(thetaRad) >= Math.PI / 2 - 1e-6) {
    return { valid: false, value: null, gratingSpacingM: null, unit: "lines/mm", error: "Invalid diffraction angle." };
  }

  const denom = Math.sin(thetaRad) - Math.sin(incidentAngleRad);
  if (Math.abs(denom) < 1e-12 || (order * wavelengthM) / denom <= 0) {
    return { valid: false, value: null, gratingSpacingM: null, unit: "lines/mm", error: "Invalid geometry: non-positive grating spacing." };
  }

  const d = (order * wavelengthM) / denom;
  const densityLpMm = 1 / (d * 1000);
  return {
    valid: true,
    value: densityLpMm,
    densityLpMm,
    gratingSpacingM: d,
    gratingSpacingUm: d * 1e6,
    thetaDeg: radToDeg(thetaRad),
    unit: "lines/mm",
    error: null
  };
}

/** Master state evaluator generating allowed orders table and selected order metrics. */
export function evaluateDiffractionState({
  wavelengthM,
  gratingDensityLpMm,
  screenDistanceM,
  selectedOrder = 1,
  incidentAngleRad = 0,
  numLinesN = 1000,
  slitWidthM = null,
  useFiniteSlitEnvelope = false
}) {
  const val = validateInputs({
    wavelengthM,
    gratingDensityLpMm,
    screenDistanceM,
    incidentAngleRad,
    numLinesN,
    slitWidthM,
    useFiniteSlitEnvelope
  });
  if (!val.valid) {
    return { valid: false, error: val.error, allowedOrders: [], ordersTable: [], selectedOrderResult: null };
  }

  const spacingRes = computeGratingSpacing(gratingDensityLpMm);
  const d = spacingRes.value;
  const rangeRes = computeAllowedOrdersRange({ wavelengthM, gratingSpacingM: d, incidentAngleRad });
  if (!rangeRes.valid) {
    return { valid: false, error: rangeRes.error, allowedOrders: [], ordersTable: [], selectedOrderResult: null };
  }

  const ordersTable = [];
  for (const m of rangeRes.orders) {
    const angRes = computeDiffractionAngle({ wavelengthM, gratingSpacingM: d, order: m, incidentAngleRad });
    if (!angRes.valid) continue;
    const posRes = computeScreenPosition({ screenDistanceM, angleRad: angRes.angleRad });
    const dispRes = computeAngularDispersion({ order: m, gratingSpacingM: d, angleRad: angRes.angleRad });
    const rpRes = computeResolvingPower({ order: m, numLinesN });
    const intRes = computeIntensityAtAngle({
      angleRad: angRes.angleRad,
      wavelengthM,
      gratingSpacingM: d,
      numLinesN,
      incidentAngleRad,
      slitWidthM,
      useFiniteSlitEnvelope
    });

    ordersTable.push({
      order: m,
      angleRad: angRes.angleRad,
      angleDeg: angRes.angleDeg,
      sinTheta: angRes.sinTheta,
      screenPosM: posRes.valid ? posRes.value : null,
      screenPosMm: posRes.valid ? posRes.valueMm : null,
      screenPosCm: posRes.valid ? posRes.valueCm : null,
      screenStrikeValid: posRes.valid,
      dispersionMradPerNm: dispRes.valid ? dispRes.value : null,
      resolvingPower: rpRes.value,
      relativeIntensity: intRes.valid ? intRes.value : 0
    });
  }

  let selectedOrderResult = null;
  if (selectedOrder !== "all") {
    const mInt = Number(selectedOrder);
    const angSel = computeDiffractionAngle({ wavelengthM, gratingSpacingM: d, order: mInt, incidentAngleRad });
    if (!angSel.valid) {
      selectedOrderResult = { valid: false, order: mInt, error: "Order not physically allowed" };
    } else {
      const posSel = computeScreenPosition({ screenDistanceM, angleRad: angSel.angleRad });
      const dispSel = computeAngularDispersion({ order: mInt, gratingSpacingM: d, angleRad: angSel.angleRad });
      const rpSel = computeResolvingPower({ order: mInt, numLinesN });
      const intSel = computeIntensityAtAngle({
        angleRad: angSel.angleRad,
        wavelengthM,
        gratingSpacingM: d,
        numLinesN,
        incidentAngleRad,
        slitWidthM,
        useFiniteSlitEnvelope
      });
      selectedOrderResult = {
        valid: true,
        order: mInt,
        angleRad: angSel.angleRad,
        angleDeg: angSel.angleDeg,
        screenPosM: posSel.valid ? posSel.value : null,
        screenPosMm: posSel.valid ? posSel.valueMm : null,
        screenPosCm: posSel.valid ? posSel.valueCm : null,
        dispersionMradPerNm: dispSel.valid ? dispSel.value : null,
        resolvingPower: rpSel.value,
        relativeIntensity: intSel.valid ? intSel.value : 0,
        error: null
      };
    }
  }

  return {
    valid: true,
    error: null,
    wavelengthM,
    wavelengthNm: wavelengthM * 1e9,
    gratingDensityLpMm,
    gratingSpacingM: d,
    gratingSpacingUm: d * 1e6,
    screenDistanceM,
    incidentAngleRad,
    incidentAngleDeg: radToDeg(incidentAngleRad),
    numLinesN,
    slitWidthM,
    useFiniteSlitEnvelope,
    allowedOrders: rangeRes.orders,
    minOrder: rangeRes.minOrder,
    maxPosOrder: rangeRes.maxOrder,
    maxAbsOrder: rangeRes.maxAbsOrder,
    ordersTable,
    selectedOrderResult
  };
}
