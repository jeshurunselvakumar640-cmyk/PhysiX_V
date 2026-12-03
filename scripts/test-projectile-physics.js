import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  PLANETARY_GRAVITY,
  computeProjectileKinematics,
  computeTrajectoryPointAt,
  resolvePlanetLabel
} from "../src/projectile-physics.js";

function assertClose(actual, expected, tol = 1e-3, label = "value") {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} (±${tol}), got ${actual}`
  );
}

describe("2D Projectile Motion Kinematics Engine", () => {
  test("TEST A — Earth (u=20, theta=45°, g=9.81, h0=0, hf=0)", () => {
    const res = computeProjectileKinematics({ u: 20, thetaDeg: 45, g: PLANETARY_GRAVITY.Earth, h0: 0, hf: 0 });
    assert.strictEqual(res.valid, true);
    assertClose(res.timeOfFlight, 2.884, 0.001, "Time");
    assertClose(res.peakHeightAboveLaunch, 10.194, 0.001, "Peak above launch");
    assertClose(res.peakHeightAboveGround, 10.194, 0.001, "Peak above ground");
    assertClose(res.range, 40.775, 0.001, "Range");
    assertClose(res.impactSpeed, 20.0, 1e-9, "Impact speed");
    assertClose(res.impactAngleDeg, 45.0, 1e-9, "Impact angle");
    assert.strictEqual(res.impactDirection, "downward");
  });

  test("TEST B — Moon (u=20, theta=45°, g=1.62, h0=0, hf=0)", () => {
    const res = computeProjectileKinematics({ u: 20, thetaDeg: 45, g: PLANETARY_GRAVITY.Moon, h0: 0, hf: 0 });
    assert.strictEqual(res.valid, true);
    assertClose(res.timeOfFlight, 17.460, 0.001, "Time");
    assertClose(res.peakHeightAboveLaunch, 61.728, 0.001, "Peak above launch");
    assertClose(res.peakHeightAboveGround, 61.728, 0.001, "Peak above ground");
    assertClose(res.range, 246.914, 0.001, "Range");
    assertClose(res.impactSpeed, 20.0, 1e-9, "Impact speed");
    assertClose(res.impactAngleDeg, 45.0, 1e-9, "Impact angle");
    assert.strictEqual(res.impactDirection, "downward");
  });

  test("TEST C — Horizontal launch (u=20, theta=0°, g=9.81, h0=10, hf=0)", () => {
    const res = computeProjectileKinematics({ u: 20, thetaDeg: 0, g: 9.81, h0: 10, hf: 0 });
    assert.strictEqual(res.valid, true);
    assertClose(res.timeOfFlight, 1.428, 0.001, "Time");
    assertClose(res.peakHeightAboveLaunch, 0, 1e-9, "Peak above launch");
    assertClose(res.peakHeightAboveGround, 10, 1e-9, "Peak above ground");
    assertClose(res.range, 28.55, 0.01, "Range");
    assertClose(res.impactSpeed, 24.417, 0.005, "Actual physics sqrt(20^2 + 2*9.81*10) = 24.417 m/s");
    // Compare impactSpeed against horizontal component sqrt(Vx^2 + Vy^2)
    assertClose(res.impactSpeed, Math.hypot(res.vx, res.vy), 1e-12, "Speed consistency");
    assert.strictEqual(res.impactDirection, "downward");
  });

  test("TEST D — Vertical launch (u=20, theta=90°, g=9.81, h0=0, hf=0)", () => {
    const res = computeProjectileKinematics({ u: 20, thetaDeg: 90, g: 9.81, h0: 0, hf: 0 });
    assert.strictEqual(res.valid, true);
    assertClose(res.ux, 0, 1e-12, "ux");
    assertClose(res.timeOfFlight, 4.077, 0.001, "Time");
    assertClose(res.peakHeightAboveLaunch, 20.387, 0.001, "Peak height");
    assertClose(res.peakHeightAboveGround, 20.387, 0.001, "Peak above ground");
    assertClose(res.range, 0, 1e-12, "Range");
    assertClose(res.impactSpeed, 20.0, 1e-9, "Impact speed");
    assertClose(res.impactAngleDeg, 90.0, 1e-9, "Impact angle");
    assert.strictEqual(res.impactDirection, "downward");
  });

  test("Dynamic planetary gravities (Mars 3.71, Jupiter 24.79) & very low gravity (0.01)", () => {
    const mars = computeProjectileKinematics({ u: 20, thetaDeg: 45, g: PLANETARY_GRAVITY.Mars, h0: 0, hf: 0 });
    const jup = computeProjectileKinematics({ u: 20, thetaDeg: 45, g: PLANETARY_GRAVITY.Jupiter, h0: 0, hf: 0 });
    const lowG = computeProjectileKinematics({ u: 20, thetaDeg: 45, g: 0.01, h0: 0, hf: 0 });

    assert.strictEqual(resolvePlanetLabel(PLANETARY_GRAVITY.Earth), "Earth");
    assert.strictEqual(resolvePlanetLabel(PLANETARY_GRAVITY.Moon), "Moon");
    assert.strictEqual(resolvePlanetLabel(PLANETARY_GRAVITY.Mars), "Mars");
    assert.strictEqual(resolvePlanetLabel(PLANETARY_GRAVITY.Jupiter), "Jupiter");
    assert.strictEqual(resolvePlanetLabel(5.0), "Custom");

    assertClose(mars.range, 400 * Math.sin(Math.PI / 2) / 3.71, 1e-6, "Mars range");
    assertClose(jup.range, 400 / 24.79, 1e-6, "Jupiter range");
    assertClose(lowG.peakHeightAboveGround, (20 * Math.SQRT1_2) ** 2 / (2 * 0.01), 1e-6, "Very low g apex without clamping");
  });

  test("Edge cases: complementary angles, zero velocity, raised landing hf, invalid/NaN/below-target guards", () => {
    // 30° vs 60° equal range on level ground
    const k30 = computeProjectileKinematics({ u: 25, thetaDeg: 30, g: 9.81, h0: 0, hf: 0 });
    const k60 = computeProjectileKinematics({ u: 25, thetaDeg: 60, g: 9.81, h0: 0, hf: 0 });
    assertClose(k30.range, k60.range, 1e-9, "Complementary angle equal range");

    // Non-zero initial height & different landing height hf (uses general equation, not equal-height shortcut)
    const elevated = computeProjectileKinematics({ u: 18, thetaDeg: 35, g: 9.81, h0: 15, hf: 5 });
    assert.strictEqual(elevated.valid, true);
    const endPt = computeTrajectoryPointAt(elevated, elevated.timeOfFlight);
    assertClose(endPt.x, elevated.range, 1e-9, "Trajectory ends at exact range");
    assertClose(endPt.y, 5, 1e-9, "Trajectory ends at hf=5");

    // Zero initial velocity from h0 = 20m -> falls straight down
    const drop = computeProjectileKinematics({ u: 0, thetaDeg: 45, g: 9.81, h0: 20, hf: 0 });
    assert.strictEqual(drop.valid, true);
    assertClose(drop.timeOfFlight, Math.sqrt(40 / 9.81), 1e-9, "Free-fall time");
    assertClose(drop.range, 0, 1e-12, "Zero velocity horizontal range");

    // Projectile below landing height (h0=2, hf=10) with insufficient upward velocity -> negative discriminant
    const belowNeg = computeProjectileKinematics({ u: 5, thetaDeg: 30, g: 9.81, h0: 2, hf: 10 });
    assert.strictEqual(belowNeg.valid, false);
    assert.ok(belowNeg.discriminant < 0);

    // Projectile below landing height moving downward -> rejected cleanly without NaN/Infinity
    const belowMovingAway = computeProjectileKinematics({ u: 10, thetaDeg: -30, g: 9.81, h0: 2, hf: 5 });
    assert.strictEqual(belowMovingAway.valid, false);

    // Zero / negative gravity & invalid NaN inputs -> finite safe numbers (never NaN or Infinity)
    for (const bad of [
      computeProjectileKinematics({ u: 20, thetaDeg: 45, g: 0, h0: 0, hf: 0 }),
      computeProjectileKinematics({ u: 20, thetaDeg: 45, g: -9.81, h0: 0, hf: 0 }),
      computeProjectileKinematics({ u: NaN, thetaDeg: undefined, g: "abc", h0: -Infinity })
    ]) {
      assert.strictEqual(bad.valid, false);
      assert.ok(Number.isFinite(bad.timeOfFlight));
      assert.ok(Number.isFinite(bad.range));
      assert.ok(Number.isFinite(bad.peakHeightAboveGround));
      assert.ok(Number.isFinite(bad.impactSpeed));
    }
  });
});
