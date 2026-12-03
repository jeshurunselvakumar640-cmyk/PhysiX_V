/**
 * PhysiX — Newton's Rings Wave Optics & Thin-Film Interference Physics Engine
 *
 * Pure, DOM-independent SI calculations for Newton's Rings:
 *  - Parabolic air-film thickness: t(r) ≈ r² / (2R)
 *  - Reflected light phase inversion (central dark spot):
 *      Dark ring (order m):   D_m = 2 * sqrt(m * lambda * R / mu)
 *      Bright ring (order m): D_m = 2 * sqrt((m - 0.5) * lambda * R / mu)
 *  - Transmitted light complementary interference (central bright spot):
 *      Bright ring (order m): D_m = 2 * sqrt(m * lambda * R / mu)
 *      Dark ring (order m):   D_m = 2 * sqrt((m - 0.5) * lambda * R / mu)
 *  - Relative thin-film optical intensity I(r)
 *  - Successive ring spacing ΔD_m = D_{m+1} - D_m
 *  - Experimental radius of curvature R = mu * (D_m² - D_n²) / [4 * lambda * (m - n)]
 */

export const SPECTRAL_SOURCES = {
  "sodium-yellow": {
    id: "sodium-yellow",
    name: "Sodium Lamp (Na D-line)",
    wavelengthNm: 589.0,
    colorHex: "#eab308",
    description: "Standard Sodium vapour monochromatic source (589 nm)."
  },
  "green-laser": {
    id: "green-laser",
    name: "Green Mercury / DPSS",
    wavelengthNm: 532.0,
    colorHex: "#16a34a",
    description: "Green monochromatic emission line (532 nm)."
  },
  "red-he-ne": {
    id: "red-he-ne",
    name: "He-Ne Red",
    wavelengthNm: 632.8,
    colorHex: "#dc2626",
    description: "Helium-Neon red monochromatic line (632.8 nm)."
  },
  "blue-argon": {
    id: "blue-argon",
    name: "Blue Line",
    wavelengthNm: 488.0,
    colorHex: "#0284c7",
    description: "Blue monochromatic spectral line (488 nm)."
  }
};

export const MEDIUM_PRESETS = {
  air: { id: "air", name: "Air Film", mu: 1.0 },
  water: { id: "water", name: "Water Film", mu: 1.333 },
  glycerin: { id: "glycerin", name: "Glycerin Film", mu: 1.473 },
  mystery: { id: "mystery", name: "Mystery Liquid Specimen", mu: 1.385 }
};

export const LIMITS = {
  minWavelengthNm: 400,
  maxWavelengthNm: 700,
  minRadiusM: 0.5,
  maxRadiusM: 5.0,
  minOrder: 1,
  maxOrder: 20,
  minMu: 1.0,
  maxMu: 2.5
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
 * Validate Newton's Rings simulation inputs before running calculations.
 */
export function validateInputs({
  wavelengthNm,
  radiusCurvatureM,
  mediumIndex,
  ringOrder,
  ringType = "dark",
  observationMode = "reflected"
}) {
  const wl = Number(wavelengthNm);
  if (!Number.isFinite(wl) || wl < LIMITS.minWavelengthNm || wl > LIMITS.maxWavelengthNm) {
    return {
      valid: false,
      error: `Wavelength must be between ${LIMITS.minWavelengthNm} nm and ${LIMITS.maxWavelengthNm} nm.`
    };
  }

  const R = Number(radiusCurvatureM);
  if (!Number.isFinite(R) || R < LIMITS.minRadiusM || R > LIMITS.maxRadiusM) {
    return {
      valid: false,
      error: `Radius of curvature R must be between ${LIMITS.minRadiusM} m and ${LIMITS.maxRadiusM} m.`
    };
  }

  const mu = Number(mediumIndex);
  if (!Number.isFinite(mu) || mu < LIMITS.minMu || mu > LIMITS.maxMu) {
    return {
      valid: false,
      error: `Refractive index μ must be between ${LIMITS.minMu.toFixed(2)} and ${LIMITS.maxMu.toFixed(2)}.`
    };
  }

  const m = Number(ringOrder);
  if (!Number.isInteger(m) || m < LIMITS.minOrder || m > LIMITS.maxOrder) {
    return {
      valid: false,
      error: `Ring order m must be an integer between ${LIMITS.minOrder} and ${LIMITS.maxOrder}.`
    };
  }

  if (ringType !== "dark" && ringType !== "bright") {
    return { valid: false, error: "Ring type must be either 'dark' or 'bright'." };
  }

  if (observationMode !== "reflected" && observationMode !== "transmitted") {
    return { valid: false, error: "Observation mode must be 'reflected' or 'transmitted'." };
  }

  return {
    valid: true,
    wavelengthNm: wl,
    radiusCurvatureM: R,
    mediumIndex: mu,
    ringOrder: m,
    ringType,
    observationMode
  };
}

/**
 * Effective interference order factor k in D_m = 2 * sqrt(k * lambda * R / mu).
 *
 * Reflected light (pi phase shift on air->plate reflection):
 *   Dark ring m (m=1,2,...):   k = m
 *   Bright ring m (m=1,2,...): k = m - 0.5
 *
 * Transmitted light (complementary phase relationship):
 *   Bright ring m (m=1,2,...): k = m
 *   Dark ring m (m=1,2,...):   k = m - 0.5
 */
export function getEffectiveOrderFactor(ringOrder, ringType = "dark", observationMode = "reflected") {
  const m = Math.max(1, Math.floor(Number(ringOrder) || 1));
  if (observationMode === "transmitted") {
    return ringType === "bright" ? m : m - 0.5;
  }
  return ringType === "dark" ? m : m - 0.5;
}

/**
 * Air / thin-film thickness t ≈ r² / (2R) in metres and micrometres.
 */
export function computeFilmThicknessFromRadiusM(radiusM, radiusCurvatureM) {
  if (!Number.isFinite(radiusM) || radiusM < 0 || !Number.isFinite(radiusCurvatureM) || radiusCurvatureM <= 0) {
    return { thicknessM: 0, thicknessUm: 0 };
  }
  const thicknessM = (radiusM * radiusM) / (2 * radiusCurvatureM);
  return {
    thicknessM,
    thicknessUm: thicknessM * 1e6
  };
}

/**
 * Relative thin-film optical intensity I(r) / I_0 in [0, 1] under idealized equal-reflectivity
 * two-beam interference at normal incidence.
 *
 * Reflected:   I(r) = sin²( pi * mu * r² / (lambda * R) )  -> I(0) = 0 (dark center)
 * Transmitted: I(r) = cos²( pi * mu * r² / (lambda * R) )  -> I(0) = 1 (bright center)
 */
export function computeRelativeIntensity({
  radiusMm,
  wavelengthNm,
  radiusCurvatureM,
  mediumIndex,
  observationMode = "reflected"
}) {
  const rM = Math.max(0, Number(radiusMm) || 0) * 1e-3;
  const wlM = Number(wavelengthNm) * 1e-9;
  const R = Number(radiusCurvatureM);
  const mu = Number(mediumIndex);
  if (!(wlM > 0 && R > 0 && mu > 0)) return 0;

  const phaseHalf = (Math.PI * mu * rM * rM) / (wlM * R);
  const s = Math.sin(phaseHalf);
  const iReflected = s * s;
  return observationMode === "transmitted" ? 1 - iReflected : iReflected;
}

/**
 * Compute full geometric and optical quantities for a given Newton's Ring order.
 */
export function computeRingMetrics({
  wavelengthNm = 589.0,
  radiusCurvatureM = 1.0,
  mediumIndex = 1.0,
  ringOrder = 5,
  ringType = "dark",
  observationMode = "reflected"
}) {
  const check = validateInputs({
    wavelengthNm,
    radiusCurvatureM,
    mediumIndex,
    ringOrder,
    ringType,
    observationMode
  });
  if (!check.valid) {
    return { valid: false, error: check.error };
  }

  const wlM = check.wavelengthNm * 1e-9;
  const R = check.radiusCurvatureM;
  const mu = check.mediumIndex;
  const m = check.ringOrder;

  const k = getEffectiveOrderFactor(m, check.ringType, check.observationMode);
  const diameterSqM2 = (4 * k * wlM * R) / mu;
  const diameterM = Math.sqrt(diameterSqM2);
  const radiusM = diameterM / 2;

  const diameterMm = diameterM * 1000;
  const radiusMm = radiusM * 1000;
  const diameterSqMm2 = diameterMm * diameterMm;

  const { thicknessM, thicknessUm } = computeFilmThicknessFromRadiusM(radiusM, R);

  // Successive ring m+1 spacing ΔD_m = D_{m+1} - D_m
  const kNext = getEffectiveOrderFactor(m + 1, check.ringType, check.observationMode);
  const nextDiameterMm = Math.sqrt((4 * kNext * wlM * R) / mu) * 1000;
  const nextRadiusMm = nextDiameterMm / 2;
  const spacingDiameterMm = nextDiameterMm - diameterMm;
  const spacingRadiusMm = nextRadiusMm - radiusMm;

  const relativeIntensity = computeRelativeIntensity({
    radiusMm,
    wavelengthNm: check.wavelengthNm,
    radiusCurvatureM: R,
    mediumIndex: mu,
    observationMode: check.observationMode
  });

  return {
    valid: true,
    wavelengthNm: check.wavelengthNm,
    radiusCurvatureM: R,
    mediumIndex: mu,
    ringOrder: m,
    ringType: check.ringType,
    observationMode: check.observationMode,
    effectiveOrderFactor: k,
    radiusM,
    diameterM,
    radiusMm,
    diameterMm,
    diameterSqMm2,
    thicknessM,
    thicknessUm,
    nextDiameterMm,
    nextRadiusMm,
    spacingDiameterMm,
    spacingRadiusMm,
    relativeIntensity
  };
}

/**
 * Determine lens radius of curvature R (in metres) from two dark-ring measurements:
 * R = mu * (D_m² - D_n²) / [4 * lambda * (m - n)]
 */
export function calculateRadiusOfCurvatureFromRings({
  wavelengthNm,
  mediumIndex = 1.0,
  orderM,
  diameterMmM,
  orderN,
  diameterMmN
}) {
  const wl = Number(wavelengthNm);
  const mu = Number(mediumIndex);
  const m = Number(orderM);
  const n = Number(orderN);
  const dmMm = Number(diameterMmM);
  const dnMm = Number(diameterMmN);

  if (!Number.isFinite(wl) || wl <= 0) {
    return { valid: false, error: "Wavelength λ must be a positive number (in nm)." };
  }
  if (!Number.isFinite(mu) || mu <= 0) {
    return { valid: false, error: "Refractive index μ must be a positive number." };
  }
  if (!Number.isInteger(m) || !Number.isInteger(n) || m < 1 || n < 1) {
    return { valid: false, error: "Ring orders m and n must be positive integers (>= 1)." };
  }
  if (m === n) {
    return { valid: false, error: "Ring orders m and n must be different (m ≠ n)." };
  }
  if (!Number.isFinite(dmMm) || dmMm <= 0 || !Number.isFinite(dnMm) || dnMm <= 0) {
    return { valid: false, error: "Both measured ring diameters D_m and D_n must be positive (in mm)." };
  }

  // Convert mm -> m and nm -> m strictly in SI
  const dmM = dmMm * 1e-3;
  const dnM = dnMm * 1e-3;
  const wlM = wl * 1e-9;

  const deltaDSqM2 = dmM * dmM - dnM * dnM;
  const deltaOrder = m - n;
  if ((deltaOrder > 0 && deltaDSqM2 <= 0) || (deltaOrder < 0 && deltaDSqM2 >= 0)) {
    return {
      valid: false,
      error: "Higher-order dark ring must have a strictly larger diameter than the lower-order ring."
    };
  }

  const radiusM = (mu * deltaDSqM2) / (4 * wlM * deltaOrder);
  if (!Number.isFinite(radiusM) || radiusM <= 0) {
    return { valid: false, error: "Calculated radius of curvature is invalid." };
  }

  return {
    valid: true,
    radiusM,
    radiusCm: radiusM * 100,
    deltaDSqMm2: dmMm * dmMm - dnMm * dnMm,
    deltaOrder,
    wavelengthM: wlM,
    steps: {
      numeratorM2: mu * deltaDSqM2,
      denominatorM: 4 * wlM * deltaOrder
    }
  };
}
