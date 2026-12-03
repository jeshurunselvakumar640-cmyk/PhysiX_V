import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  ELEMENTARY_CHARGE,
  computeHallCoefficient,
  computeCarrierKinematicsDirections,
  computeHallEffectMetrics,
  calculateCarrierFromHallMeasurement,
  validateInputs
} from "../src/hall-effect-physics.js";

describe("Hall Effect Physics Engine Validation (Phase 12 Reference Suite)", () => {
  const baseline = {
    currentA: 0.01,
    magneticFieldT: 0.5,
    thicknessM: 0.0005,
    widthM: 0.005,
    lengthM: 0.02,
    carrierConcentrationM3: 1e22,
    carrierType: "n-type",
    temperatureK: 300
  };

  test("Reference Test 1: N-type baseline matches exact theoretical SI outputs", () => {
    assert.equal(ELEMENTARY_CHARGE, 1.602176634e-19);
    const res = computeHallEffectMetrics(baseline);
    assert.equal(res.valid, true);

    assert.ok(Math.abs(res.hallCoeffM3C - -6.241509074e-4) < 1e-12);
    assert.ok(Math.abs(res.hallVoltageV - -0.006241509074) < 1e-12);
    assert.ok(Math.abs(res.hallElectricFieldVm - -1.248301815) < 1e-9);
    assert.ok(Math.abs(res.currentDensityAm2 - 4000) < 1e-12);
    // Independent calculation: vd = I / (n * e * w * t) = 4000 / 1602.176634 = 2.4966036299 m/s (= |EH| / B)
    const expVd = 0.01 / (1e22 * 1.602176634e-19 * 0.005 * 0.0005);
    assert.ok(Math.abs(res.driftSpeedMs - expVd) < 1e-12);
    assert.ok(Math.abs(res.driftSpeedMs - 2.49660363) < 1e-8);
    assert.ok(Math.abs(res.driftSpeedMs - Math.abs(res.hallElectricFieldVm) / 0.5) < 1e-12);

    // Without resistivity input, mobility must remain null (not invented from n)
    assert.equal(res.mobilityM2Vs, null);

    // With resistivity ρ = 0.01 Ω·m, μ = |RH| / ρ
    const withRho = computeHallEffectMetrics({ ...baseline, resistivityOhmM: 0.01 });
    assert.ok(Math.abs(withRho.mobilityM2Vs - Math.abs(res.hallCoeffM3C) / 0.01) < 1e-12);

    // Lorentz magnetic force FB = |e * vd * B| = |e * EH|
    const expFb = Math.abs(ELEMENTARY_CHARGE * expVd * 0.5);
    assert.ok(Math.abs(res.magneticForceN - expFb) < 1e-26);
  });

  test("Reference Test 2: Switching to P-type flips RH, VH, and EH sign while preserving magnitude", () => {
    const nRes = computeHallEffectMetrics(baseline);
    const pRes = computeHallEffectMetrics({ ...baseline, carrierType: "p-type" });
    assert.equal(pRes.valid, true);
    assert.ok(Math.abs(pRes.hallCoeffM3C + nRes.hallCoeffM3C) < 1e-15);
    assert.ok(Math.abs(pRes.hallVoltageV + nRes.hallVoltageV) < 1e-15);
    assert.ok(Math.abs(pRes.hallElectricFieldVm + nRes.hallElectricFieldVm) < 1e-12);
    assert.ok(pRes.hallCoeffM3C > 0 && pRes.hallVoltageV > 0);
    // For I>0 (+x) and B>0 (-z), both carriers deflect toward +y top edge
    assert.equal(pRes.lorentzForceDirectionY, 1);
    assert.equal(nRes.lorentzForceDirectionY, 1);
    assert.equal(nRes.accumulatedEdgeTopSign, -1); // electrons (-) accumulate top
    assert.equal(pRes.accumulatedEdgeTopSign, 1);  // holes (+) accumulate top
  });

  test("Reference Test 3: Doubling magnetic field doubles |VH| and keeps RH constant", () => {
    const r1 = computeHallEffectMetrics(baseline);
    const r2 = computeHallEffectMetrics({ ...baseline, magneticFieldT: 1.0 });
    assert.ok(Math.abs(r2.hallVoltageV - 2 * r1.hallVoltageV) < 1e-15);
    assert.equal(r2.hallCoeffM3C, r1.hallCoeffM3C);
  });

  test("Reference Test 4: Doubling current doubles |VH| and keeps RH constant", () => {
    const r1 = computeHallEffectMetrics(baseline);
    const r2 = computeHallEffectMetrics({ ...baseline, currentA: 0.02 });
    assert.ok(Math.abs(r2.hallVoltageV - 2 * r1.hallVoltageV) < 1e-15);
    assert.equal(r2.hallCoeffM3C, r1.hallCoeffM3C);
  });

  test("Reference Test 5: Doubling thickness halves |VH| and keeps RH constant", () => {
    const r1 = computeHallEffectMetrics(baseline);
    const r2 = computeHallEffectMetrics({ ...baseline, thicknessM: 0.001 });
    assert.ok(Math.abs(r2.hallVoltageV - r1.hallVoltageV / 2) < 1e-15);
    assert.equal(r2.hallCoeffM3C, r1.hallCoeffM3C);
  });

  test("Reference Test 6: Doubling carrier concentration halves |RH| and |VH|", () => {
    const r1 = computeHallEffectMetrics(baseline);
    const r2 = computeHallEffectMetrics({ ...baseline, carrierConcentrationM3: 2e22 });
    assert.ok(Math.abs(r2.hallCoeffM3C - r1.hallCoeffM3C / 2) < 1e-15);
    assert.ok(Math.abs(r2.hallVoltageV - r1.hallVoltageV / 2) < 1e-15);
  });

  test("Reference Tests 7, 8 & 9: Polarity reversal (reverse B, reverse I, reverse both)", () => {
    const orig = computeHallEffectMetrics(baseline);
    const revB = computeHallEffectMetrics({ ...baseline, magneticFieldT: -0.5 });
    const revI = computeHallEffectMetrics({ ...baseline, currentA: -0.01 });
    const revBoth = computeHallEffectMetrics({ ...baseline, currentA: -0.01, magneticFieldT: -0.5 });

    assert.equal(revB.hallVoltageV, -orig.hallVoltageV);
    assert.equal(revI.hallVoltageV, -orig.hallVoltageV);
    assert.equal(revBoth.hallVoltageV, orig.hallVoltageV);

    // Direction checks for kinematics
    const kinRev = computeCarrierKinematicsDirections({ currentA: -0.01, magneticFieldT: 0.5, carrierType: "n-type" });
    assert.equal(kinRev.lorentzForceDirectionY, -1); // deflected to bottom (-y) edge
  });

  test("Reference Test 10: Zero magnetic field yields zero VH, EH, FB with no NaN/Infinity", () => {
    const zeroB = computeHallEffectMetrics({ ...baseline, magneticFieldT: 0 });
    assert.equal(zeroB.valid, true);
    assert.equal(zeroB.hallVoltageV, 0);
    assert.equal(zeroB.hallElectricFieldVm, 0);
    assert.equal(zeroB.magneticForceN, 0);
    assert.equal(zeroB.lorentzForceDirectionY, 0);
    assert.ok(Number.isFinite(zeroB.hallCoeffM3C));
    assert.ok(Number.isFinite(zeroB.driftSpeedMs));
  });

  test("Reference Test 11: Unknown carrier concentration Mode B recovery", () => {
    const calcN = calculateCarrierFromHallMeasurement({
      hallVoltageV: -0.006241509074,
      currentA: 0.01,
      magneticFieldT: 0.5,
      thicknessM: 0.0005,
      resistivityOhmM: 0.02
    });
    assert.equal(calcN.valid, true);
    assert.equal(calcN.carrierType, "n-type");
    assert.ok(Math.abs(calcN.hallCoeffM3C - -6.241509074e-4) < 1e-12);
    assert.ok(Math.abs(calcN.carrierConcentrationM3 - 1e22) < 1e14);
    assert.ok(Math.abs(calcN.mobilityM2Vs - Math.abs(calcN.hallCoeffM3C) / 0.02) < 1e-12);

    // Reverse B & V_H still correctly recovers P-type when signs match P-type RH > 0
    const calcP = calculateCarrierFromHallMeasurement({
      hallVoltageV: 0.006241509074,
      currentA: 0.01,
      magneticFieldT: 0.5,
      thicknessM: 0.0005
    });
    assert.equal(calcP.carrierType, "p-type");
    assert.equal(calcP.mobilityM2Vs, null);
  });

  test("Reference Test 12: Reject invalid inputs, zero/negative geometry, NaN, Infinity, zero field in Mode B", () => {
    assert.equal(validateInputs({ ...baseline, carrierConcentrationM3: -1e22 }).valid, false);
    assert.equal(validateInputs({ ...baseline, thicknessM: 0 }).valid, false);
    assert.equal(validateInputs({ ...baseline, thicknessM: -0.0005 }).valid, false);
    assert.equal(validateInputs({ ...baseline, widthM: 0 }).valid, false);
    assert.equal(validateInputs({ ...baseline, lengthM: -0.01 }).valid, false);
    assert.equal(validateInputs({ ...baseline, currentA: NaN }).valid, false);
    assert.equal(validateInputs({ ...baseline, magneticFieldT: Infinity }).valid, false);
    assert.equal(validateInputs({ ...baseline, carrierType: "invalid-type" }).valid, false);
    assert.equal(validateInputs({ ...baseline, resistivityOhmM: -0.1 }).valid, false);
    assert.equal(computeHallCoefficient(0, "n-type").valid, false);

    // Mode B division-by-zero rejection
    assert.equal(calculateCarrierFromHallMeasurement({ hallVoltageV: -0.006, currentA: 0.01, magneticFieldT: 0, thicknessM: 0.0005 }).valid, false);
    assert.equal(calculateCarrierFromHallMeasurement({ hallVoltageV: -0.006, currentA: 0, magneticFieldT: 0.5, thicknessM: 0.0005 }).valid, false);
    assert.equal(calculateCarrierFromHallMeasurement({ hallVoltageV: -0.006, currentA: 0.01, magneticFieldT: 0.5, thicknessM: 0 }).valid, false);
    assert.equal(calculateCarrierFromHallMeasurement({ hallVoltageV: 0, currentA: 0.01, magneticFieldT: 0.5, thicknessM: 0.0005 }).valid, false);
  });
});
