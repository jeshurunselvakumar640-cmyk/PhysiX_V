import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  computeRingMetrics,
  computeRelativeIntensity,
  calculateRadiusOfCurvatureFromRings,
  validateInputs
} from "../src/newtons-rings-physics.js";

describe("Newton's Rings Physics Engine Validation (Section 13)", () => {
  test("Baseline: λ=589 nm, R=1 m, μ=1.00, Reflected, Dark, m=5 -> D5 ≈ 3.432 mm, r5 ≈ 1.716 mm", () => {
    const res = computeRingMetrics({
      wavelengthNm: 589,
      radiusCurvatureM: 1.0,
      mediumIndex: 1.0,
      ringOrder: 5,
      ringType: "dark",
      observationMode: "reflected"
    });
    assert.equal(res.valid, true);
    const expectedDmMm = 2 * Math.sqrt(5 * 589e-9 * 1.0) * 1000;
    assert.ok(Math.abs(res.diameterMm - expectedDmMm) < 1e-9);
    assert.ok(Math.abs(res.diameterMm - 3.4322) < 0.005);
    assert.ok(Math.abs(res.radiusMm - res.diameterMm / 2) < 1e-9);
    assert.ok(res.relativeIntensity < 1e-9); // Dark minimum -> I ≈ 0
    // Thickness check: t = r² / (2R)
    const expectedThicknessUm = ((res.radiusM * res.radiusM) / (2 * 1.0)) * 1e6;
    assert.ok(Math.abs(res.thicknessUm - expectedThicknessUm) < 1e-9);
  });

  test("Test 1: Wavelength increase increases ring diameter", () => {
    const blue = computeRingMetrics({ wavelengthNm: 450, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "dark" });
    const red = computeRingMetrics({ wavelengthNm: 650, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "dark" });
    assert.ok(red.diameterMm > blue.diameterMm);
  });

  test("Test 2: Radius of curvature increase increases ring diameter", () => {
    const r1 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.0, mediumIndex: 1, ringOrder: 5, ringType: "dark" });
    const r3 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 3.0, mediumIndex: 1, ringOrder: 5, ringType: "dark" });
    assert.ok(r3.diameterMm > r1.diameterMm);
    assert.ok(Math.abs(r3.diameterMm / r1.diameterMm - Math.sqrt(3)) < 1e-9);
  });

  test("Test 3: Ring order increase widens diameter but decreases successive spacing ΔDm", () => {
    const m2 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 2, ringType: "dark" });
    const m8 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 8, ringType: "dark" });
    assert.ok(m8.diameterMm > m2.diameterMm);
    assert.ok(m8.spacingDiameterMm < m2.spacingDiameterMm);
  });

  test("Test 4: Film refractive index μ increase shrinks reflected rings by 1/sqrt(μ)", () => {
    const air = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1.0, ringOrder: 5, ringType: "dark" });
    const water = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1.333, ringOrder: 5, ringType: "dark" });
    assert.ok(water.diameterMm < air.diameterMm);
    assert.ok(Math.abs(air.diameterMm / water.diameterMm - Math.sqrt(1.333)) < 1e-9);
  });

  test("Test 5: Observation mode interchange — Reflected vs Transmitted swaps dark and bright patterns", () => {
    const refDark = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "dark", observationMode: "reflected" });
    const transBright = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "bright", observationMode: "transmitted" });
    const refBright = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "bright", observationMode: "reflected" });
    const transDark = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5, ringType: "dark", observationMode: "transmitted" });

    assert.ok(Math.abs(refDark.diameterMm - transBright.diameterMm) < 1e-9);
    assert.ok(Math.abs(refBright.diameterMm - transDark.diameterMm) < 1e-9);

    const iRefCenter = computeRelativeIntensity({ radiusMm: 0, wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, observationMode: "reflected" });
    const iTransCenter = computeRelativeIntensity({ radiusMm: 0, wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, observationMode: "transmitted" });
    assert.equal(iRefCenter, 0);
    assert.equal(iTransCenter, 1);
  });

  test("Test 6: Diameter always equals twice the radius", () => {
    for (const type of ["dark", "bright"]) {
      for (const order of [1, 4, 12, 20]) {
        const res = computeRingMetrics({ wavelengthNm: 532, radiusCurvatureM: 2.2, mediumIndex: 1.4, ringOrder: order, ringType: type });
        assert.ok(Math.abs(res.diameterMm - 2 * res.radiusMm) < 1e-12);
      }
    }
  });

  test("Test 9: Invalid inputs and experimental radius calculator validation", () => {
    assert.equal(validateInputs({ wavelengthNm: 0, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 5 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, radiusCurvatureM: -1, mediumIndex: 1, ringOrder: 5 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 0, ringOrder: 5 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, radiusCurvatureM: 1, mediumIndex: 1, ringOrder: 25 }).valid, false);

    // Experimental radius calculator round-trip with dark rings m=10 and n=2 at R = 1.75 m
    const d10 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.75, mediumIndex: 1.0, ringOrder: 10, ringType: "dark" }).diameterMm;
    const d2 = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.75, mediumIndex: 1.0, ringOrder: 2, ringType: "dark" }).diameterMm;
    const calc = calculateRadiusOfCurvatureFromRings({
      wavelengthNm: 589,
      mediumIndex: 1.0,
      orderM: 10,
      diameterMmM: d10,
      orderN: 2,
      diameterMmN: d2
    });
    assert.equal(calc.valid, true);
    assert.ok(Math.abs(calc.radiusM - 1.75) < 1e-6);

    // Identical ring orders rejected
    const sameOrder = calculateRadiusOfCurvatureFromRings({
      wavelengthNm: 589, mediumIndex: 1.0, orderM: 5, diameterMmM: d10, orderN: 5, diameterMmN: d10
    });
    assert.equal(sameOrder.valid, false);

    // Non-air medium (water μ=1.333), He-Ne 632.8 nm, orders (15, 3), R=2.40 m
    const d15w = 2 * Math.sqrt(15 * 632.8e-9 * 2.4 / 1.333) * 1000;
    const d3w = 2 * Math.sqrt(3 * 632.8e-9 * 2.4 / 1.333) * 1000;
    const calcWater = calculateRadiusOfCurvatureFromRings({
      wavelengthNm: 632.8, mediumIndex: 1.333, orderM: 15, diameterMmM: d15w, orderN: 3, diameterMmN: d3w
    });
    assert.equal(calcWater.valid, true);
    assert.ok(Math.abs(calcWater.radiusM - 2.4) < 1e-9);

    // Zero / negative calculator inputs rejected
    assert.equal(calculateRadiusOfCurvatureFromRings({ wavelengthNm: 0, mediumIndex: 1.0, orderM: 10, diameterMmM: 4.8, orderN: 5, diameterMmN: 3.4 }).valid, false);
    assert.equal(calculateRadiusOfCurvatureFromRings({ wavelengthNm: 589, mediumIndex: -1.0, orderM: 10, diameterMmM: 4.8, orderN: 5, diameterMmN: 3.4 }).valid, false);
    assert.equal(calculateRadiusOfCurvatureFromRings({ wavelengthNm: 589, mediumIndex: 1.0, orderM: 10, diameterMmM: -4.8, orderN: 5, diameterMmN: 3.4 }).valid, false);
  });

  test("Intensity extrema align with ring radii and successive ΔDm strictly decreases for m=1..19", () => {
    let prevSpacing = Infinity;
    for (let m = 1; m <= 19; m++) {
      for (const mode of ["reflected", "transmitted"]) {
        const dark = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.0, mediumIndex: 1.0, ringOrder: m, ringType: "dark", observationMode: mode });
        const bright = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.0, mediumIndex: 1.0, ringOrder: m, ringType: "bright", observationMode: mode });
        assert.ok(dark.relativeIntensity < 1e-12);
        assert.ok(bright.relativeIntensity > 1 - 1e-12);
      }
      const d = computeRingMetrics({ wavelengthNm: 589, radiusCurvatureM: 1.0, mediumIndex: 1.0, ringOrder: m, ringType: "dark", observationMode: "reflected" });
      assert.ok(d.spacingDiameterMm < prevSpacing);
      prevSpacing = d.spacingDiameterMm;
    }
  });
});
