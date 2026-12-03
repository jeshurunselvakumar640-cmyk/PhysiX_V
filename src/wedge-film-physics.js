/**
 * PhysiX — Wedge-Shaped Film Interference Physics Engine
 *
 * Pure, DOM-independent SI thin-film interference calculations:
 *  - Wedge geometry coupling: θ = d / L (small-angle approximation)
 *  - Local film thickness:    t(x) = x · θ
 *  - Refraction correction:   cos(r) = sqrt(1 - (sin(i) / μ)²)
 *  - Fringe width:            β = λ / (2 · μ · θ · cos(r))
 *  - Reflected dark fringe:   x_dark(m)   = m · λ / (2 · μ · θ · cos(r))       [m = 0, 1, 2, ...]
 *  - Reflected bright fringe: x_bright(m) = (m + 0.5) · λ / (2 · μ · θ · cos(r)) [m = 0, 1, 2, ...]
 *  - Transmitted mode:        complementary (bright at m = 0, dark at m + 0.5)
 *  - Idealized equal-reflectivity intensity:
 *      I_ref(x)/I0   = sin²(2π · μ · x · θ · cos(r) / λ)
 *      I_trans(x)/I0 = cos²(2π · μ · x · θ · cos(r) / λ)
 *  - Spacer determination from measured fringe width: d = λ · L / (2 · μ · β · cos(r))
 */

export const WAVELENGTH_PRESETS = {
  violet: { id: "violet", name: "Violet (405 nm)", wavelengthNm: 405, colorHex: "#8b5cf6" },
  blue: { id: "blue", name: "Blue (450 nm)", wavelengthNm: 450, colorHex: "#0284c7" },
  green: { id: "green", name: "Green (532 nm)", wavelengthNm: 532, colorHex: "#16a34a" },
  sodium: { id: "sodium", name: "Sodium (589 nm)", wavelengthNm: 589, colorHex: "#eab308" },
  red: { id: "red", name: "Red (650 nm)", wavelengthNm: 650, colorHex: "#dc2626" },
  "deep-red": { id: "deep-red", name: "Deep Red (700 nm)", wavelengthNm: 700, colorHex: "#991b1b" }
};

export const MEDIUM_PRESETS = {
  air: { id: "air", name: "Air Film", mu: 1.0 },
  water: { id: "water", name: "Water Film", mu: 1.333 },
  glycerin: { id: "glycerin", name: "Glycerin Film", mu: 1.473 }
};

export const LIMITS = {
  minWavelengthNm: 400,
  maxWavelengthNm: 700,
  minAngleRad: 0.0001,
  maxAngleRad: 0.01,
  minMu: 1.0,
  maxMu: 2.5,
  minPlateLengthMm: 10,
  maxPlateLengthMm: 100,
  minSpacerThicknessMm: 0.001,
  maxSpacerThicknessMm: 0.5,
  minIncidentAngleDeg: 0,
  maxIncidentAngleDeg: 30,
  minOrder: 0,
  maxOrder: 30
};

/**
 * Convert monochromatic wavelength [400..700 nm] to sRGB hex string.
 */
export function wavelengthToHex(wavelengthNm) {
  const wl = Math.max(400, Math.min(700, Number(wavelengthNm) || 589));
  let r = 0;
  let g = 0;
  let b = 0;

  if (wl < 440) {
    r = (440 - wl) / 40;
    b = 1;
  } else if (wl < 490) {
    g = (wl - 440) / 50;
    b = 1;
  } else if (wl < 510) {
    g = 1;
    b = (510 - wl) / 20;
  } else if (wl < 580) {
    r = (wl - 510) / 70;
    g = 1;
  } else if (wl < 645) {
    r = 1;
    g = (645 - wl) / 65;
  } else {
    r = 1;
  }

  const ch = (v) => Math.round(Math.pow(Math.max(0, v), 0.8) * 255);
  const toHex = (v) => ch(v).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function wavelengthToRgbTuple(wavelengthNm) {
  const hex = wavelengthToHex(wavelengthNm);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Validate physical input parameters strictly without silent fallbacks.
 */
export function validateInputs({
  wavelengthNm,
  wedgeAngleRad,
  mediumIndex,
  plateLengthMm,
  spacerThicknessMm,
  incidentAngleDeg = 0,
  fringeOrder = 1,
  fringeType = "dark",
  observationMode = "reflected"
}) {
  const wl = Number(wavelengthNm);
  if (!Number.isFinite(wl) || wl < LIMITS.minWavelengthNm || wl > LIMITS.maxWavelengthNm) {
    return {
      valid: false,
      error: `Wavelength λ must be between ${LIMITS.minWavelengthNm} nm and ${LIMITS.maxWavelengthNm} nm.`
    };
  }

  const mu = Number(mediumIndex);
  if (!Number.isFinite(mu) || mu < LIMITS.minMu || mu > LIMITS.maxMu) {
    return {
      valid: false,
      error: `Film refractive index μ must be between ${LIMITS.minMu.toFixed(3)} and ${LIMITS.maxMu.toFixed(3)}.`
    };
  }

  const L = Number(plateLengthMm);
  if (!Number.isFinite(L) || L < LIMITS.minPlateLengthMm || L > LIMITS.maxPlateLengthMm) {
    return {
      valid: false,
      error: `Plate length L must be between ${LIMITS.minPlateLengthMm} mm and ${LIMITS.maxPlateLengthMm} mm.`
    };
  }

  const d = Number(spacerThicknessMm);
  if (!Number.isFinite(d) || d <= 0 || d < LIMITS.minSpacerThicknessMm || d > LIMITS.maxSpacerThicknessMm) {
    return {
      valid: false,
      error: `Spacer thickness d must be between ${LIMITS.minSpacerThicknessMm.toFixed(3)} mm and ${LIMITS.maxSpacerThicknessMm.toFixed(3)} mm.`
    };
  }

  const theta = Number(wedgeAngleRad);
  if (!Number.isFinite(theta) || theta <= 0 || theta < LIMITS.minAngleRad || theta > LIMITS.maxAngleRad) {
    return {
      valid: false,
      error: `Wedge angle θ = d/L must be between ${LIMITS.minAngleRad} rad and ${LIMITS.maxAngleRad} rad.`
    };
  }

  const incDeg = Number(incidentAngleDeg);
  if (!Number.isFinite(incDeg) || incDeg < LIMITS.minIncidentAngleDeg || incDeg > LIMITS.maxIncidentAngleDeg) {
    return {
      valid: false,
      error: `Incident angle i must be between ${LIMITS.minIncidentAngleDeg}° and ${LIMITS.maxIncidentAngleDeg}°.`
    };
  }

  const m = Number(fringeOrder);
  if (!Number.isInteger(m) || m < LIMITS.minOrder || m > LIMITS.maxOrder) {
    return {
      valid: false,
      error: `Fringe order m must be an integer between ${LIMITS.minOrder} and ${LIMITS.maxOrder}.`
    };
  }

  if (fringeType !== "dark" && fringeType !== "bright") {
    return { valid: false, error: "Fringe type must be 'dark' or 'bright'." };
  }

  if (observationMode !== "reflected" && observationMode !== "transmitted") {
    return { valid: false, error: "Observation mode must be 'reflected' or 'transmitted'." };
  }

  return {
    valid: true,
    wavelengthNm: wl,
    wedgeAngleRad: theta,
    mediumIndex: mu,
    plateLengthMm: L,
    spacerThicknessMm: d,
    incidentAngleDeg: incDeg,
    fringeOrder: m,
    fringeType,
    observationMode
  };
}

/**
 * Calculate small-angle wedge angle θ = d / L from spacer thickness and plate length.
 */
export function computeWedgeAngleFromSpacer(spacerThicknessMm, plateLengthMm) {
  const dMm = Number(spacerThicknessMm);
  const lMm = Number(plateLengthMm);
  if (!Number.isFinite(dMm) || dMm <= 0) {
    return { valid: false, error: "Spacer thickness d must be a positive value (in mm)." };
  }
  if (!Number.isFinite(lMm) || lMm <= 0) {
    return { valid: false, error: "Plate length L must be a positive value (in mm)." };
  }
  const dM = dMm * 1e-3;
  const lM = lMm * 1e-3;
  const wedgeAngleRad = dM / lM;
  const wedgeAngleDeg = wedgeAngleRad * (180 / Math.PI);
  const wedgeAngleArcSec = wedgeAngleDeg * 3600;
  return { valid: true, wedgeAngleRad, wedgeAngleDeg, wedgeAngleArcSec };
}

/**
 * Calculate spacer thickness d = L · θ from wedge angle and plate length.
 */
export function computeSpacerThicknessFromAngle(wedgeAngleRad, plateLengthMm) {
  const theta = Number(wedgeAngleRad);
  const lMm = Number(plateLengthMm);
  if (!Number.isFinite(theta) || theta <= 0) {
    return { valid: false, error: "Wedge angle θ must be positive (in rad)." };
  }
  if (!Number.isFinite(lMm) || lMm <= 0) {
    return { valid: false, error: "Plate length L must be positive (in mm)." };
  }
  const dM = (lMm * 1e-3) * theta;
  return {
    valid: true,
    spacerThicknessM: dM,
    spacerThicknessMm: dM * 1e3,
    spacerThicknessUm: dM * 1e6
  };
}

/**
 * Film thickness t(x) = x · θ in metres, millimetres, and micrometres.
 */
export function computeFilmThicknessAtPosition(positionMm, wedgeAngleRad) {
  const xMm = Number(positionMm);
  const theta = Number(wedgeAngleRad);
  if (!Number.isFinite(xMm) || xMm < 0 || !Number.isFinite(theta) || theta <= 0) {
    return { thicknessM: 0, thicknessMm: 0, thicknessUm: 0 };
  }
  const thicknessM = (xMm * 1e-3) * theta;
  return {
    thicknessM,
    thicknessMm: thicknessM * 1e3,
    thicknessUm: thicknessM * 1e6
  };
}

/**
 * Cosine of refraction angle inside film via Snell's law:
 * sin(r) = sin(i) / μ  =>  cos(r) = sqrt(1 - (sin(i) / μ)²)
 */
export function computeRefractionCosine(incidentAngleDeg = 0, mediumIndex = 1.0) {
  const incDeg = Number(incidentAngleDeg);
  const mu = Number(mediumIndex);
  if (!Number.isFinite(incDeg) || incDeg < 0 || incDeg >= 90 || !Number.isFinite(mu) || mu < 1) {
    return NaN;
  }
  if (incDeg === 0) return 1.0;
  const sinI = Math.sin((incDeg * Math.PI) / 180);
  const sinR = sinI / mu;
  if (sinR >= 1) return NaN;
  return Math.sqrt(1 - sinR * sinR);
}

/**
 * Primary output: Fringe width β = λ / (2 · μ · θ · cos(r))
 */
export function computeFringeWidth({
  wavelengthNm,
  mediumIndex = 1.0,
  wedgeAngleRad,
  incidentAngleDeg = 0
}) {
  const wl = Number(wavelengthNm);
  const mu = Number(mediumIndex);
  const theta = Number(wedgeAngleRad);
  const cosR = computeRefractionCosine(incidentAngleDeg, mu);

  if (!Number.isFinite(wl) || wl <= 0) {
    return { valid: false, error: "Wavelength λ must be positive (in nm)." };
  }
  if (!Number.isFinite(mu) || mu < LIMITS.minMu || mu > LIMITS.maxMu) {
    return { valid: false, error: `Refractive index μ must be between ${LIMITS.minMu} and ${LIMITS.maxMu}.` };
  }
  if (!Number.isFinite(theta) || theta <= 0) {
    return { valid: false, error: "Wedge angle θ must be strictly greater than zero." };
  }
  if (!Number.isFinite(cosR) || cosR <= 0) {
    return { valid: false, error: "Incident angle is invalid for the selected film medium." };
  }

  const wlM = wl * 1e-9;
  const betaM = wlM / (2 * mu * theta * cosR);
  return {
    valid: true,
    cosR,
    fringeWidthM: betaM,
    fringeWidthMm: betaM * 1e3,
    fringeWidthUm: betaM * 1e6
  };
}

/**
 * Effective interference order factor k in x(m) = k · β:
 * - Reflected mode:
 *     Dark fringe (m = 0, 1, 2...):   k = m         (contact edge m = 0 -> x = 0)
 *     Bright fringe (m = 0, 1, 2...): k = m + 0.5   (first bright at 0.5 · β)
 * - Transmitted mode (complementary phase relationship):
 *     Bright fringe (m = 0, 1, 2...): k = m         (contact edge m = 0 -> x = 0)
 *     Dark fringe (m = 0, 1, 2...):   k = m + 0.5   (first dark at 0.5 · β)
 */
export function getEffectiveFringeFactor(fringeOrder, fringeType = "dark", observationMode = "reflected") {
  const m = Math.max(0, Math.floor(Number(fringeOrder) || 0));
  if (observationMode === "transmitted") {
    return fringeType === "bright" ? m : m + 0.5;
  }
  return fringeType === "dark" ? m : m + 0.5;
}

/**
 * Compute fringe position x(m) in mm and local film thickness t(x_m).
 */
export function computeFringePosition({
  wavelengthNm,
  mediumIndex = 1.0,
  wedgeAngleRad,
  fringeOrder = 0,
  fringeType = "dark",
  observationMode = "reflected",
  incidentAngleDeg = 0
}) {
  const m = Number(fringeOrder);
  if (!Number.isInteger(m) || m < 0) {
    return { valid: false, error: "Fringe order m must be a non-negative integer (m >= 0)." };
  }
  if (fringeType !== "dark" && fringeType !== "bright") {
    return { valid: false, error: "Fringe type must be 'dark' or 'bright'." };
  }
  if (observationMode !== "reflected" && observationMode !== "transmitted") {
    return { valid: false, error: "Observation mode must be 'reflected' or 'transmitted'." };
  }

  const fw = computeFringeWidth({ wavelengthNm, mediumIndex, wedgeAngleRad, incidentAngleDeg });
  if (!fw.valid) return fw;

  const k = getEffectiveFringeFactor(m, fringeType, observationMode);
  const positionM = k * fw.fringeWidthM;
  const positionMm = positionM * 1e3;
  const thickness = computeFilmThicknessAtPosition(positionMm, wedgeAngleRad);

  return {
    valid: true,
    fringeOrder: m,
    fringeType,
    observationMode,
    effectiveFactor: k,
    fringeWidthMm: fw.fringeWidthMm,
    positionM,
    positionMm,
    thicknessUm: thickness.thicknessUm
  };
}

/**
 * Relative thin-film optical intensity I(x) / I0 in [0, 1] under the idealized
 * equal-reflectivity two-beam interference model:
 *   Reflected:   I_ref(x) / I0   = sin²(2π · μ · x · θ · cos(r) / λ)
 *   Transmitted: I_trans(x) / I0 = cos²(2π · μ · x · θ · cos(r) / λ)
 */
export function computeRelativeIntensity({
  positionMm,
  wavelengthNm,
  wedgeAngleRad,
  mediumIndex = 1.0,
  observationMode = "reflected",
  incidentAngleDeg = 0
}) {
  const xM = Math.max(0, Number(positionMm) || 0) * 1e-3;
  const wlM = Number(wavelengthNm) * 1e-9;
  const theta = Number(wedgeAngleRad);
  const mu = Number(mediumIndex);
  const cosR = computeRefractionCosine(incidentAngleDeg, mu);
  if (!(wlM > 0 && theta > 0 && mu > 0 && cosR > 0)) return 0;

  const phaseHalf = (2 * Math.PI * mu * xM * theta * cosR) / wlM;
  const s = Math.sin(phaseHalf);
  const iRef = s * s;
  return observationMode === "transmitted" ? 1 - iRef : iRef;
}

/**
 * Number of complete fringes that fit inside a given observation span (in mm).
 */
export function computeVisibleFringeCount(observationSpanMm, fringeWidthMm) {
  const span = Number(observationSpanMm);
  const beta = Number(fringeWidthMm);
  if (!Number.isFinite(span) || span <= 0 || !Number.isFinite(beta) || beta <= 0) {
    return 0;
  }
  return Math.floor(span / beta);
}

/**
 * Calculate fringe width β = (x2 - x1) / (m2 - m1) from two dark-fringe positions.
 */
export function calculateFringeWidthFromPositions({
  positionMm1,
  order1,
  positionMm2,
  order2
}) {
  const x1 = Number(positionMm1);
  const x2 = Number(positionMm2);
  const m1 = Number(order1);
  const m2 = Number(order2);

  if (!Number.isInteger(m1) || !Number.isInteger(m2) || m1 < 0 || m2 < 0) {
    return { valid: false, error: "Fringe orders m₁ and m₂ must be non-negative integers." };
  }
  if (m1 === m2) {
    return { valid: false, error: "Fringe orders m₁ and m₂ must be distinct (m₁ ≠ m₂)." };
  }
  if (!Number.isFinite(x1) || x1 < 0 || !Number.isFinite(x2) || x2 < 0) {
    return { valid: false, error: "Measured fringe positions x₁ and x₂ must be non-negative (in mm)." };
  }

  const deltaOrder = m2 - m1;
  const deltaXMm = x2 - x1;
  if ((deltaOrder > 0 && deltaXMm <= 0) || (deltaOrder < 0 && deltaXMm >= 0)) {
    return {
      valid: false,
      error: "Higher fringe order must correspond to a strictly larger distance from the contact edge."
    };
  }

  const fringeWidthMm = deltaXMm / deltaOrder;
  if (!Number.isFinite(fringeWidthMm) || fringeWidthMm <= 0) {
    return { valid: false, error: "Calculated fringe width is invalid." };
  }

  return {
    valid: true,
    deltaOrder: Math.abs(deltaOrder),
    deltaXMm: Math.abs(deltaXMm),
    fringeWidthMm,
    fringeWidthM: fringeWidthMm * 1e-3
  };
}

/**
 * Determine wedge angle θ and unknown spacer thickness d from measured average fringe width β:
 *   θ = λ / (2 · μ · β · cos(r))
 *   d = L · θ = (λ · L) / (2 · μ · β · cos(r))
 */
export function calculateSpacerThicknessFromFringes({
  wavelengthNm,
  mediumIndex = 1.0,
  plateLengthMm,
  fringeWidthMm,
  incidentAngleDeg = 0
}) {
  const wl = Number(wavelengthNm);
  const mu = Number(mediumIndex);
  const L = Number(plateLengthMm);
  const beta = Number(fringeWidthMm);
  const cosR = computeRefractionCosine(incidentAngleDeg, mu);

  if (!Number.isFinite(wl) || wl <= 0) {
    return { valid: false, error: "Wavelength λ must be positive (in nm)." };
  }
  if (!Number.isFinite(mu) || mu < LIMITS.minMu || mu > LIMITS.maxMu) {
    return { valid: false, error: `Refractive index μ must be between ${LIMITS.minMu} and ${LIMITS.maxMu}.` };
  }
  if (!Number.isFinite(L) || L <= 0) {
    return { valid: false, error: "Plate length L must be positive (in mm)." };
  }
  if (!Number.isFinite(beta) || beta <= 0) {
    return { valid: false, error: "Measured fringe width β must be positive (in mm)." };
  }
  if (!Number.isFinite(cosR) || cosR <= 0) {
    return { valid: false, error: "Incident angle is invalid for the selected medium." };
  }

  // Strictly SI internally
  const wlM = wl * 1e-9;
  const lM = L * 1e-3;
  const betaM = beta * 1e-3;

  const wedgeAngleRad = wlM / (2 * mu * betaM * cosR);
  const spacerThicknessM = (wlM * lM) / (2 * mu * betaM * cosR);

  return {
    valid: true,
    cosR,
    wavelengthM: wlM,
    plateLengthM: lM,
    fringeWidthM: betaM,
    wedgeAngleRad,
    wedgeAngleArcSec: wedgeAngleRad * (180 / Math.PI) * 3600,
    spacerThicknessM,
    spacerThicknessMm: spacerThicknessM * 1e3,
    spacerThicknessUm: spacerThicknessM * 1e6,
    steps: {
      numeratorM2: wlM * lM,
      denominatorM: 2 * mu * betaM * cosR
    }
  };
}

/**
 * Full unified simulation computation for dashboard, reticle, microscope, and graphs.
 */
export function computeAllMetrics({
  wavelengthNm = 589,
  wedgeAngleRad = 0.001,
  mediumIndex = 1.0,
  plateLengthMm = 50,
  spacerThicknessMm = 0.05,
  incidentAngleDeg = 0,
  fringeOrder = 1,
  fringeType = "dark",
  observationMode = "reflected",
  microscopePosMm = 0.2945,
  viewerSpanMm = 4.0
}) {
  const check = validateInputs({
    wavelengthNm,
    wedgeAngleRad,
    mediumIndex,
    plateLengthMm,
    spacerThicknessMm,
    incidentAngleDeg,
    fringeOrder,
    fringeType,
    observationMode
  });
  if (!check.valid) return { valid: false, error: check.error };

  const fw = computeFringeWidth({
    wavelengthNm: check.wavelengthNm,
    mediumIndex: check.mediumIndex,
    wedgeAngleRad: check.wedgeAngleRad,
    incidentAngleDeg: check.incidentAngleDeg
  });
  if (!fw.valid) return fw;

  const selected = computeFringePosition({
    wavelengthNm: check.wavelengthNm,
    mediumIndex: check.mediumIndex,
    wedgeAngleRad: check.wedgeAngleRad,
    fringeOrder: check.fringeOrder,
    fringeType: check.fringeType,
    observationMode: check.observationMode,
    incidentAngleDeg: check.incidentAngleDeg
  });
  if (!selected.valid) return selected;

  const microX = Math.max(0, Math.min(check.plateLengthMm, Number(microscopePosMm) || 0));
  const microThickness = computeFilmThicknessAtPosition(microX, check.wedgeAngleRad);
  const microIntensity = computeRelativeIntensity({
    positionMm: microX,
    wavelengthNm: check.wavelengthNm,
    wedgeAngleRad: check.wedgeAngleRad,
    mediumIndex: check.mediumIndex,
    observationMode: check.observationMode,
    incidentAngleDeg: check.incidentAngleDeg
  });

  const selectedIntensity = computeRelativeIntensity({
    positionMm: selected.positionMm,
    wavelengthNm: check.wavelengthNm,
    wedgeAngleRad: check.wedgeAngleRad,
    mediumIndex: check.mediumIndex,
    observationMode: check.observationMode,
    incidentAngleDeg: check.incidentAngleDeg
  });

  // Nearest fringe order under current microscope crosshair
  const effectiveIdx = microX / fw.fringeWidthMm;
  const nearestDarkOrder = check.observationMode === "reflected"
    ? Math.max(0, Math.round(effectiveIdx))
    : Math.max(0, Math.round(effectiveIdx - 0.5));

  const visibleInViewer = computeVisibleFringeCount(viewerSpanMm, fw.fringeWidthMm);
  const visibleOnPlate = computeVisibleFringeCount(check.plateLengthMm, fw.fringeWidthMm);

  const calcSpacer = calculateSpacerThicknessFromFringes({
    wavelengthNm: check.wavelengthNm,
    mediumIndex: check.mediumIndex,
    plateLengthMm: check.plateLengthMm,
    fringeWidthMm: fw.fringeWidthMm,
    incidentAngleDeg: check.incidentAngleDeg
  });

  return {
    valid: true,
    ...check,
    cosR: fw.cosR,
    wedgeAngleArcSec: check.wedgeAngleRad * (180 / Math.PI) * 3600,
    fringeWidthMm: fw.fringeWidthMm,
    fringeWidthUm: fw.fringeWidthUm,
    selectedPositionMm: selected.positionMm,
    selectedThicknessUm: selected.thicknessUm,
    selectedIntensity,
    microscopePosMm: microX,
    microscopeThicknessUm: microThickness.thicknessUm,
    microscopeIntensity: microIntensity,
    nearestDarkOrder,
    visibleInViewer,
    visibleOnPlate,
    calculatedSpacerMm: calcSpacer.valid ? calcSpacer.spacerThicknessMm : 0,
    calculatedSpacerUm: calcSpacer.valid ? calcSpacer.spacerThicknessUm : 0
  };
}
