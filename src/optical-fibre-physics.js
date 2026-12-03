/**
 * PhysiX • Optical Fibre Numerical Aperture (NA) Physics Engine
 * Pure, framework-free optical geometry & dielectric waveguide calculations.
 *
 * Assumptions of the meridional ray waveguide model:
 * - Step-index cylindrical dielectric waveguide with uniform core index n1 and cladding index n2.
 * - Planar cleaved input and output end-faces immersed in homogeneous external medium n0.
 * - Meridional rays lie in a plane containing the optical axis; skewness and chromatic dispersion are neglected.
 * - Calculations retain full IEEE-754 floating-point precision internally; round only when formatting for display.
 */

export const OPTICAL_BOUNDS = {
  coreIndex: { min: 1.4, max: 1.6, default: 1.5, step: 0.01 },
  claddingIndex: { min: 1.3, max: 1.59, default: 1.45, step: 0.01 },
  externalIndex: { min: 1.0, max: 1.5, default: 1.0, step: 0.01 },
  incidentAngleDeg: { min: 0, max: 90, default: 15, step: 0.5 },
  distanceL: { min: 5, max: 100, default: 20, step: 0.5 }
};

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;
const EPS = 1e-9;

function toNum(v) {
  return typeof v === "number" ? v : Number(v);
}

/**
 * Validate physical and slider constraints for Optical Fibre NA inputs.
 * @param {object} rawInputs
 * @returns {{ valid: boolean, errors: string[], warnings: string[], inputs: object }}
 */
export function validateOpticalInputs(rawInputs = {}) {
  const n1 = toNum(rawInputs.coreIndex ?? OPTICAL_BOUNDS.coreIndex.default);
  const n2 = toNum(rawInputs.claddingIndex ?? OPTICAL_BOUNDS.claddingIndex.default);
  const n0 = toNum(rawInputs.externalIndex ?? OPTICAL_BOUNDS.externalIndex.default);
  const thetaI = toNum(rawInputs.incidentAngleDeg ?? OPTICAL_BOUNDS.incidentAngleDeg.default);
  const L = toNum(rawInputs.distanceL ?? OPTICAL_BOUNDS.distanceL.default);

  const errors = [];
  const warnings = [];

  if (!Number.isFinite(n1) || n1 <= 0) errors.push("Core refractive index (n₁) must be a positive number.");
  if (!Number.isFinite(n2) || n2 <= 0) errors.push("Cladding refractive index (n₂) must be greater than 0.");
  if (!Number.isFinite(n0) || n0 <= 0) errors.push("External medium refractive index (n₀) must be greater than 0.");
  if (!Number.isFinite(L) || L <= 0) errors.push("Screen distance (L) must be positive.");
  if (!Number.isFinite(thetaI) || thetaI < 0 || thetaI > 90) {
    errors.push("Incident angle (θᵢ) must remain between 0° and 90°.");
  }

  if (Number.isFinite(n1) && Number.isFinite(n2) && n1 > 0 && n2 > 0 && n1 <= n2) {
    errors.push(
      `Invalid refractive indices: core index n₁ (${n1.toFixed(3)}) must be strictly greater than cladding index n₂ (${n2.toFixed(3)}) to support Total Internal Reflection.`
    );
  }

  if (Number.isFinite(n1) && (n1 < OPTICAL_BOUNDS.coreIndex.min || n1 > OPTICAL_BOUNDS.coreIndex.max)) {
    warnings.push(`n₁ = ${n1.toFixed(3)} is outside the standard lab range (${OPTICAL_BOUNDS.coreIndex.min.toFixed(2)}–${OPTICAL_BOUNDS.coreIndex.max.toFixed(2)}).`);
  }
  if (Number.isFinite(n2) && (n2 < OPTICAL_BOUNDS.claddingIndex.min || n2 > OPTICAL_BOUNDS.claddingIndex.max)) {
    warnings.push(`n₂ = ${n2.toFixed(3)} is outside the standard lab range (${OPTICAL_BOUNDS.claddingIndex.min.toFixed(2)}–${OPTICAL_BOUNDS.claddingIndex.max.toFixed(2)}).`);
  }
  if (Number.isFinite(n0) && (n0 < OPTICAL_BOUNDS.externalIndex.min || n0 > OPTICAL_BOUNDS.externalIndex.max)) {
    warnings.push(`n₀ = ${n0.toFixed(3)} is outside the standard lab range (${OPTICAL_BOUNDS.externalIndex.min.toFixed(2)}–${OPTICAL_BOUNDS.externalIndex.max.toFixed(2)}).`);
  }
  if (Number.isFinite(L) && (L < OPTICAL_BOUNDS.distanceL.min || L > OPTICAL_BOUNDS.distanceL.max)) {
    warnings.push(`Screen distance L = ${L.toFixed(1)} cm is outside the bench scale (${OPTICAL_BOUNDS.distanceL.min}–${OPTICAL_BOUNDS.distanceL.max} cm).`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    inputs: {
      coreIndex: n1,
      claddingIndex: n2,
      externalIndex: n0,
      incidentAngleDeg: thetaI,
      distanceL: L
    }
  };
}

/**
 * Compute all Optical Fibre NA waveguide & ray divergence observables.
 * Maintains full IEEE-754 precision internally.
 * @param {object} rawInputs
 * @returns {object}
 */
export function calculateOpticalFibrePhysics(rawInputs = {}) {
  const check = validateOpticalInputs(rawInputs);
  const { coreIndex: n1, claddingIndex: n2, externalIndex: n0, incidentAngleDeg: thetaI, distanceL: L } = check.inputs;

  if (!check.valid) {
    return {
      valid: false,
      errors: check.errors,
      warnings: check.warnings,
      inputs: check.inputs,
      na: null,
      acceptanceAngleValid: false,
      acceptanceAngleDeg: null,
      acceptanceConeDeg: null,
      criticalAngleDeg: null,
      thetaCoreDeg: null,
      wallIncidenceDeg: null,
      outputAngleDeg: null,
      claddingLeakAngleDeg: null,
      spotRadiusCm: null,
      spotDiameterCm: null,
      coneSpotRadiusCm: null,
      coneSpotDiameterCm: null,
      accepted: false,
      tirOccurs: false,
      externalReflectionOnly: false,
      acceptanceStatus: "Invalid Parameters",
      tirStatus: "Cannot Propagate (n₁ ≤ n₂)"
    };
  }

  // A. Numerical Aperture: NA = sqrt(n1^2 - n2^2) (independent of n0 and L)
  const na = Math.sqrt(n1 * n1 - n2 * n2);

  // D. Critical Angle at core-cladding boundary (from interface normal): theta_c = arcsin(n2 / n1)
  const criticalAngleRad = Math.asin(Math.min(1, n2 / n1));
  const criticalAngleDeg = criticalAngleRad * RAD_TO_DEG;

  // B & C. Acceptance Angle & Cone Angle: theta_a = arcsin(NA / n0)
  const naOverN0 = na / n0;
  let acceptanceAngleValid = false;
  let acceptanceAngleRad = null;
  let acceptanceAngleDeg = null;
  let acceptanceConeDeg = null;

  const warnings = [...check.warnings];
  if (naOverN0 <= 1 + EPS) {
    acceptanceAngleValid = true;
    acceptanceAngleRad = Math.asin(Math.min(1, naOverN0));
    acceptanceAngleDeg = acceptanceAngleRad * RAD_TO_DEG;
    acceptanceConeDeg = 2 * acceptanceAngleDeg;
  } else {
    warnings.push(
      `Physical boundary condition: NA / n₀ = ${naOverN0.toFixed(4)} > 1. sin⁻¹(NA / n₀) is undefined above 1, so no finite acceptance cutoff angle applies for this external index.`
    );
  }

  // E. Incident Ray Entry & Waveguide Propagation via Snell's Law: n0 * sin(theta_i) = n1 * sin(theta_core)
  const thetaIRad = thetaI * DEG_TO_RAD;
  const sinThetaCore = (n0 / n1) * Math.sin(thetaIRad);

  let thetaCoreRad = null;
  let thetaCoreDeg = null;
  let wallIncidenceDeg = null;
  let tirOccurs = false;
  let accepted = false;
  let externalReflectionOnly = false;
  let outputAngleDeg = null;
  let outputAngleRad = null;
  let claddingLeakAngleDeg = null;
  let spotRadiusCm = 0;
  let spotDiameterCm = 0;

  if (sinThetaCore >= 1 - EPS) {
    // External index exceeds core index strongly enough that ray undergoes external TIR at input face
    externalReflectionOnly = true;
    accepted = false;
    tirOccurs = false;
  } else {
    thetaCoreRad = Math.asin(Math.max(0, sinThetaCore));
    thetaCoreDeg = thetaCoreRad * RAD_TO_DEG;
    wallIncidenceDeg = 90 - thetaCoreDeg;

    // Total internal reflection occurs iff core-cladding wall incidence angle >= critical angle
    tirOccurs = wallIncidenceDeg >= criticalAngleDeg - EPS;
    accepted = tirOccurs;

    if (tirOccurs) {
      // Emerging ray angle into external medium: n1 * sin(theta_core) = n0 * sin(theta_out)
      const sinThetaOut = (n1 / n0) * Math.sin(thetaCoreRad);
      outputAngleRad = Math.asin(Math.min(1, Math.max(0, sinThetaOut)));
      outputAngleDeg = outputAngleRad * RAD_TO_DEG;

      // Screen projection geometry: r = L * tan(theta_out), D = 2r
      spotRadiusCm = L * Math.tan(outputAngleRad);
      spotDiameterCm = 2 * spotRadiusCm;
    } else {
      // Leaky ray refracts from core into cladding: n1 * sin(phi_wall) = n2 * sin(phi_clad)
      const sinLeak = Math.min(1, Math.max(0, (n1 / n2) * Math.sin(wallIncidenceDeg * DEG_TO_RAD)));
      claddingLeakAngleDeg = Math.asin(sinLeak) * RAD_TO_DEG;
      outputAngleDeg = null;
      spotRadiusCm = 0;
      spotDiameterCm = 0;
    }
  }

  // Theoretical acceptance cone envelope spot diameter at distance L (when acceptanceAngleValid)
  let coneSpotRadiusCm = null;
  let coneSpotDiameterCm = null;
  if (acceptanceAngleValid && acceptanceAngleRad !== null) {
    if (acceptanceAngleDeg >= 89.999) {
      coneSpotRadiusCm = null;
      coneSpotDiameterCm = null;
    } else {
      coneSpotRadiusCm = L * Math.tan(acceptanceAngleRad);
      coneSpotDiameterCm = 2 * coneSpotRadiusCm;
    }
  }

  let acceptanceStatus = "Accepted";
  let tirStatus = "Active (Total Internal Reflection)";

  if (externalReflectionOnly) {
    acceptanceStatus = "Rejected (External Surface Reflection)";
    tirStatus = "Not Entered Core (n₀ sin θᵢ ≥ n₁)";
  } else if (!accepted) {
    acceptanceStatus = acceptanceAngleValid
      ? `Rejected (θᵢ = ${thetaI.toFixed(1)}° > θₐ = ${acceptanceAngleDeg.toFixed(2)}°)`
      : "Rejected (TIR Condition Not Met)";
    tirStatus = `Lost to Cladding (φ = ${wallIncidenceDeg.toFixed(2)}° < θc = ${criticalAngleDeg.toFixed(2)}°)`;
  } else {
    acceptanceStatus = acceptanceAngleValid
      ? `Accepted (θᵢ = ${thetaI.toFixed(1)}° ≤ θₐ = ${acceptanceAngleDeg.toFixed(2)}°)`
      : "Accepted (All Angles Guided: NA/n₀ > 1)";
    tirStatus = `Active TIR (φ = ${wallIncidenceDeg.toFixed(2)}° ≥ θc = ${criticalAngleDeg.toFixed(2)}°)`;
  }

  return {
    valid: true,
    errors: [],
    warnings,
    inputs: check.inputs,
    na,
    naOverN0,
    acceptanceAngleValid,
    acceptanceAngleDeg,
    acceptanceConeDeg,
    criticalAngleDeg,
    thetaCoreDeg,
    wallIncidenceDeg,
    outputAngleDeg,
    claddingLeakAngleDeg,
    spotRadiusCm,
    spotDiameterCm,
    coneSpotRadiusCm,
    coneSpotDiameterCm,
    accepted,
    tirOccurs,
    externalReflectionOnly,
    acceptanceStatus,
    tirStatus
  };
}
