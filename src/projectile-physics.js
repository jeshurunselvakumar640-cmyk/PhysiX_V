/**
 * PhysiX — Centralized 2D Projectile Kinematics Engine
 *
 * Pure floating-point calculations with zero premature rounding and zero hardcoded gravity.
 * Supports arbitrary launch height (h0), landing height (hf), dynamic gravity (g),
 * angle conversion (degrees -> radians), and complete edge-case safety.
 */

export const PLANETARY_GRAVITY = Object.freeze({
  Earth: 9.81,
  Moon: 1.62,
  Mars: 3.71,
  Jupiter: 24.79
});

/**
 * Resolves a human-readable planet label when gravity matches a preset (or "Custom").
 */
export function resolvePlanetLabel(g) {
  const numG = Number(g);
  if (!Number.isFinite(numG)) return "Custom";
  for (const [name, presetG] of Object.entries(PLANETARY_GRAVITY)) {
    if (Math.abs(numG - presetG) < 0.05) return name;
  }
  return "Custom";
}

/**
 * Exact trigonometric components avoiding IEEE-754 ~6.12e-17 drift only on exact
 * right/straight angles while retaining full float64 precision elsewhere.
 */
function computeTrigFromDegrees(thetaDeg) {
  const rad = (thetaDeg * Math.PI) / 180;
  const mod360 = ((thetaDeg % 360) + 360) % 360;
  const sinTheta = mod360 === 0 || mod360 === 180 ? 0 : Math.sin(rad);
  const cosTheta = mod360 === 90 || mod360 === 270 ? 0 : Math.cos(rad);
  return { thetaRad: rad, sinTheta, cosTheta };
}

/**
 * Validates and computes all core 2D projectile kinematics quantities.
 *
 * @param {Object} params
 * @param {number} [params.u] - Initial speed (m/s)
 * @param {number} [params.v0] - Alias for initial speed (m/s)
 * @param {number} [params.thetaDeg=0] - Launch angle in degrees
 * @param {number} [params.angleDeg] - Alias for launch angle in degrees
 * @param {number} params.g - Gravitational acceleration (m/s^2, dynamic, must be > 0)
 * @param {number} [params.h0=0] - Initial launch height (m)
 * @param {number} [params.hf=0] - Target landing height (m), defaults to 0
 * @returns {Object} Full-precision kinematics state and validation status
 */
export function computeProjectileKinematics({
  u,
  v0,
  thetaDeg,
  angleDeg,
  g,
  h0 = 0,
  hf = 0
} = {}) {
  const rawU = u !== undefined ? Number(u) : Number(v0);
  const rawTheta = thetaDeg !== undefined ? Number(thetaDeg) : Number(angleDeg);
  const rawG = Number(g);
  const rawH0 = Number(h0);
  const rawHf = Number(hf);

  const safeU = Number.isFinite(rawU) && rawU >= 0 ? rawU : 0;
  const safeThetaDeg = Number.isFinite(rawTheta) ? rawTheta : 0;
  const safeG = Number.isFinite(rawG) ? rawG : 0;
  const safeH0 = Number.isFinite(rawH0) ? rawH0 : 0;
  const safeHf = Number.isFinite(rawHf) ? rawHf : 0;

  const { thetaRad, sinTheta, cosTheta } = computeTrigFromDegrees(safeThetaDeg);
  const ux = safeU * cosTheta;
  const uy = safeU * sinTheta;

  const hasInvalidInputs =
    !Number.isFinite(rawU) ||
    rawU < 0 ||
    !Number.isFinite(rawTheta) ||
    !Number.isFinite(rawG) ||
    !Number.isFinite(rawH0) ||
    !Number.isFinite(rawHf);

  // Invalid or non-positive gravity cannot sustain a finite parabolic landing
  if (hasInvalidInputs || safeG <= 0) {
    const dir = uy < -1e-12 ? "downward" : uy > 1e-12 ? "upward" : "horizontal";
    return {
      valid: false,
      reason: hasInvalidInputs
        ? "Invalid numeric input detected."
        : "Gravitational acceleration must be positive (> 0 m/s²).",
      u: safeU,
      v0: safeU,
      thetaDeg: safeThetaDeg,
      thetaRad,
      g: safeG,
      h0: safeH0,
      hf: safeHf,
      ux,
      uy,
      v0x: ux,
      v0y: uy,
      timeOfFlight: 0,
      peakHeightAboveLaunch: 0,
      peakHeightAboveGround: safeH0,
      maxHeight: safeH0,
      range: 0,
      totalRange: 0,
      vx: ux,
      vy: uy,
      impactSpeed: Math.hypot(ux, uy),
      impactAngleDeg: (Math.atan2(Math.abs(uy), Math.abs(ux)) * 180) / Math.PI,
      impactDirection: dir,
      discriminant: 0
    };
  }

  // Discriminant for: 0.5*g*t^2 - uy*t - (h0 - hf) = 0
  const deltaH = safeH0 - safeHf;
  const discriminant = uy * uy + 2 * safeG * deltaH;

  // Negative discriminant: projectile cannot reach target landing level hf
  if (discriminant < 0) {
    return {
      valid: false,
      reason: "Negative discriminant: projectile never reaches the target landing height.",
      u: safeU,
      v0: safeU,
      thetaDeg: safeThetaDeg,
      thetaRad,
      g: safeG,
      h0: safeH0,
      hf: safeHf,
      ux,
      uy,
      v0x: ux,
      v0y: uy,
      timeOfFlight: 0,
      peakHeightAboveLaunch: uy > 0 ? (uy * uy) / (2 * safeG) : 0,
      peakHeightAboveGround: safeH0 + (uy > 0 ? (uy * uy) / (2 * safeG) : 0),
      maxHeight: safeH0 + (uy > 0 ? (uy * uy) / (2 * safeG) : 0),
      range: 0,
      totalRange: 0,
      vx: ux,
      vy: uy,
      impactSpeed: Math.hypot(ux, uy),
      impactAngleDeg: (Math.atan2(Math.abs(uy), ux) * 180) / Math.PI,
      impactDirection: uy < -1e-12 ? "downward" : "horizontal",
      discriminant
    };
  }

  const sqrtDisc = Math.sqrt(discriminant);
  const timeOfFlightRaw = (uy + sqrtDisc) / safeG;

  // Launched strictly below target landing level and moving away (or zero future intersection)
  if (safeH0 < safeHf && (uy <= 0 || timeOfFlightRaw <= 0)) {
    return {
      valid: false,
      reason: "Projectile starts below the landing height and moves away from it.",
      u: safeU,
      v0: safeU,
      thetaDeg: safeThetaDeg,
      thetaRad,
      g: safeG,
      h0: safeH0,
      hf: safeHf,
      ux,
      uy,
      v0x: ux,
      v0y: uy,
      timeOfFlight: 0,
      peakHeightAboveLaunch: 0,
      peakHeightAboveGround: safeH0,
      maxHeight: safeH0,
      range: 0,
      totalRange: 0,
      vx: ux,
      vy: uy,
      impactSpeed: Math.hypot(ux, uy),
      impactAngleDeg: (Math.atan2(Math.abs(uy), ux) * 180) / Math.PI,
      impactDirection: uy < -1e-12 ? "downward" : "horizontal",
      discriminant
    };
  }

  const timeOfFlight = Math.max(0, timeOfFlightRaw);
  const peakHeightAboveLaunch = uy > 0 ? (uy * uy) / (2 * safeG) : 0;
  const peakHeightAboveGround = safeH0 + peakHeightAboveLaunch;
  const range = ux * timeOfFlight;

  const vx = ux;
  const vy = uy - safeG * timeOfFlight;
  const impactSpeed = Math.hypot(vx, vy);
  const impactAngleRad = Math.atan2(Math.abs(vy), vx);
  const impactAngleDeg = (impactAngleRad * 180) / Math.PI;
  const impactDirection = vy < -1e-12 ? "downward" : vy > 1e-12 ? "upward" : "horizontal";

  return {
    valid: true,
    reason: null,
    u: safeU,
    v0: safeU,
    thetaDeg: safeThetaDeg,
    thetaRad,
    g: safeG,
    h0: safeH0,
    hf: safeHf,
    ux,
    uy,
    v0x: ux,
    v0y: uy,
    timeOfFlight,
    peakHeightAboveLaunch,
    peakHeightAboveGround,
    maxHeight: peakHeightAboveGround,
    range,
    totalRange: range,
    vx,
    vy,
    impactSpeed,
    impactAngleDeg,
    impactDirection,
    discriminant
  };
}

/**
 * Evaluates full-precision trajectory state at time t (clamped to [0, T]).
 */
export function computeTrajectoryPointAt(paramsOrKinematics, t) {
  const k =
    paramsOrKinematics && typeof paramsOrKinematics.ux === "number" && typeof paramsOrKinematics.timeOfFlight === "number"
      ? paramsOrKinematics
      : computeProjectileKinematics(paramsOrKinematics);

  const safeT = Number.isFinite(Number(t)) ? Number(t) : 0;
  if (!k.valid || k.g <= 0) {
    return {
      t: 0,
      x: 0,
      y: k.h0,
      vx: k.ux,
      vy: k.uy,
      speed: Math.hypot(k.ux, k.uy),
      landed: true
    };
  }

  const clampedT = Math.max(0, Math.min(safeT, k.timeOfFlight));
  const landed = clampedT >= k.timeOfFlight;
  const x = k.ux * clampedT;
  const rawY = k.h0 + k.uy * clampedT - 0.5 * k.g * clampedT * clampedT;
  const y = landed ? k.hf : rawY;
  const vx = k.ux;
  const vy = k.uy - k.g * clampedT;
  const speed = Math.hypot(vx, vy);

  return {
    t: clampedT,
    x,
    y,
    vx,
    vy,
    speed,
    landed
  };
}
