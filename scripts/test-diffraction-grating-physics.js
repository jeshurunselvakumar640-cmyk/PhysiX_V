import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  nmToM,
  degToRad,
  computeGratingSpacing,
  computeDiffractionAngle,
  computeAllowedOrdersRange,
  computeMaxPossibleOrder,
  computeScreenPosition,
  computeAngularDispersion,
  computeResolvingPower,
  computeIntensityAtAngle,
  calculateWavelengthFromMeasurement,
  calculateGratingDensityFromMeasurement,
  evaluateDiffractionState
} from "../src/diffraction-grating-physics.js";

describe("Diffraction Grating Physics Engine Validation (Phase 14 Suite)", () => {
  test("Test 1: Sodium light (589 nm) with 600 lines/mm at L = 1 m, normal incidence", () => {
    const lambda = 589e-9;
    const G = 600;
    const dExp = 1 / (G * 1000);
    const L = 1.0;

    const dRes = computeGratingSpacing(G);
    assert.equal(dRes.valid, true);
    assert.ok(Math.abs(dRes.value - dExp) < 1e-15);
    assert.ok(Math.abs(dRes.value - 1.6666666667e-6) < 1e-15);

    const ev1 = evaluateDiffractionState({
      wavelengthM: lambda,
      gratingDensityLpMm: G,
      screenDistanceM: L,
      selectedOrder: 1,
      incidentAngleRad: 0,
      numLinesN: 1000
    });
    assert.equal(ev1.valid, true);
    assert.equal(ev1.maxAbsOrder, 2);
    assert.deepEqual(ev1.allowedOrders, [-2, -1, 0, 1, 2]);

    const expTheta1 = Math.asin((1 * lambda) / dExp);
    const expY1 = L * Math.tan(expTheta1);
    assert.ok(Math.abs(ev1.selectedOrderResult.angleRad - expTheta1) < 1e-12);
    assert.ok(Math.abs(ev1.selectedOrderResult.screenPosM - expY1) < 1e-12);
    assert.ok(Math.abs(ev1.selectedOrderResult.angleDeg - 20.695) < 0.05);
    assert.ok(Math.abs(ev1.selectedOrderResult.screenPosM - 0.378) < 0.002);

    // Order m = +2
    const ang2 = computeDiffractionAngle({ wavelengthM: lambda, gratingSpacingM: dExp, order: 2 });
    const pos2 = computeScreenPosition({ screenDistanceM: L, angleRad: ang2.angleRad });
    const expTheta2 = Math.asin((2 * lambda) / dExp);
    assert.ok(Math.abs(ang2.angleRad - expTheta2) < 1e-12);
    assert.ok(Math.abs(ang2.angleDeg - 44.975) < 0.1);
    assert.ok(Math.abs(pos2.value - Math.tan(expTheta2)) < 1e-12);
    assert.ok(Math.abs(pos2.value - 1.0) < 0.002);
  });

  test("Test 2: Green light (532 nm), 600 lines/mm, L = 1 m", () => {
    const lambda = 532e-9;
    const dExp = 1 / 600000;
    const ev = evaluateDiffractionState({ wavelengthM: lambda, gratingDensityLpMm: 600, screenDistanceM: 1, selectedOrder: 1 });
    assert.equal(ev.valid, true);
    const expTheta = Math.asin(lambda / dExp);
    assert.ok(Math.abs(ev.selectedOrderResult.angleRad - expTheta) < 1e-12);
    assert.ok(Math.abs(ev.selectedOrderResult.angleDeg - 18.615) < 0.05);
    assert.ok(Math.abs(ev.selectedOrderResult.screenPosM - Math.tan(expTheta)) < 1e-12);
    assert.ok(Math.abs(ev.selectedOrderResult.screenPosM - 0.3368) < 0.002);
  });

  test("Test 3: Red light (650 nm), 600 lines/mm, L = 1 m", () => {
    const lambda = 650e-9;
    const dExp = 1 / 600000;
    const ev = evaluateDiffractionState({ wavelengthM: lambda, gratingDensityLpMm: 600, screenDistanceM: 1, selectedOrder: 1 });
    assert.equal(ev.valid, true);
    const expTheta = Math.asin(lambda / dExp);
    assert.ok(Math.abs(ev.selectedOrderResult.angleRad - expTheta) < 1e-12);
    assert.ok(Math.abs(ev.selectedOrderResult.angleDeg - 22.955) < 0.05);
    assert.ok(Math.abs(ev.selectedOrderResult.screenPosM - Math.tan(expTheta)) < 1e-12);
    assert.ok(Math.abs(ev.selectedOrderResult.screenPosM - 0.4236) < 0.002);
  });

  test("Test 4: Higher grating density (1200 lines/mm, 589 nm, m = 1)", () => {
    const ev = evaluateDiffractionState({ wavelengthM: 589e-9, gratingDensityLpMm: 1200, screenDistanceM: 1, selectedOrder: 1 });
    assert.equal(ev.valid, true);
    assert.ok(Math.abs(ev.gratingSpacingUm - 1e6 / 1200000) < 1e-12);
    assert.equal(ev.maxAbsOrder, 1);
    assert.deepEqual(ev.allowedOrders, [-1, 0, 1]);
    assert.ok(Math.abs(ev.selectedOrderResult.angleDeg - 44.975) < 0.05);
  });

  test("Test 5: Impossible diffraction order rejected cleanly without clamping", () => {
    const ev = evaluateDiffractionState({ wavelengthM: 650e-9, gratingDensityLpMm: 600, screenDistanceM: 1, selectedOrder: 2 });
    assert.equal(ev.valid, true);
    assert.equal(ev.maxAbsOrder, 2); // Note: 2*650e-9/(1/600000) = 0.78 -> order 2 IS allowed; order 3 is impossible (1.17 > 1)!
    const evOrd3 = evaluateDiffractionState({ wavelengthM: 650e-9, gratingDensityLpMm: 600, screenDistanceM: 1, selectedOrder: 3 });
    assert.equal(evOrd3.selectedOrderResult.valid, false);
    assert.equal(evOrd3.selectedOrderResult.error, "Order not physically allowed");
    assert.equal(evOrd3.selectedOrderResult.angleRad, undefined);

    // Also verify 650 nm + 900 lines/mm rejects order 2 (2 * 650e-9 * 9e5 = 1.17 > 1)
    const angImp = computeDiffractionAngle({ wavelengthM: 650e-9, gratingSpacingM: 1 / 900000, order: 2 });
    assert.equal(angImp.valid, false);
    assert.equal(angImp.angleDeg, null);
    assert.ok(angImp.error.includes("not physically allowed"));
  });

  test("Test 6: Doubling screen distance leaves diffraction angle unchanged and doubles y_m", () => {
    const ev1 = evaluateDiffractionState({ wavelengthM: 589e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: 1 });
    const ev2 = evaluateDiffractionState({ wavelengthM: 589e-9, gratingDensityLpMm: 600, screenDistanceM: 2.0, selectedOrder: 1 });
    assert.equal(ev1.selectedOrderResult.angleRad, ev2.selectedOrderResult.angleRad);
    assert.ok(Math.abs(ev2.selectedOrderResult.screenPosM - 2 * ev1.selectedOrderResult.screenPosM) < 1e-12);
  });

  test("Test 7: Symmetry under normal incidence (alpha = 0)", () => {
    const evP = evaluateDiffractionState({ wavelengthM: 532e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: 2, incidentAngleRad: 0 });
    const evN = evaluateDiffractionState({ wavelengthM: 532e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: -2, incidentAngleRad: 0 });
    assert.ok(Math.abs(evP.selectedOrderResult.angleRad + evN.selectedOrderResult.angleRad) < 1e-15);
    assert.ok(Math.abs(evP.selectedOrderResult.screenPosM + evN.selectedOrderResult.screenPosM) < 1e-15);
    // Zeroth order strictly 0
    const ev0 = evaluateDiffractionState({ wavelengthM: 532e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: 0, incidentAngleRad: 0 });
    assert.equal(ev0.selectedOrderResult.angleRad, 0);
    assert.equal(ev0.selectedOrderResult.screenPosM, 0);
  });

  test("Test 8: Oblique incidence shifts orders asymmetrically and zeroth order follows incident ray", () => {
    const alphaRad = degToRad(10);
    const ev = evaluateDiffractionState({
      wavelengthM: 589e-9,
      gratingDensityLpMm: 600,
      screenDistanceM: 1.0,
      selectedOrder: 0,
      incidentAngleRad: alphaRad
    });
    assert.equal(ev.valid, true);
    // m = 0 follows straight-through incident angle theta_0 = alpha
    assert.ok(Math.abs(ev.selectedOrderResult.angleRad - alphaRad) < 1e-12);
    assert.ok(Math.abs(ev.selectedOrderResult.screenPosM - Math.tan(alphaRad)) < 1e-12);

    // Check asymmetry: |theta_+1| != |theta_-1|, allowed orders shifted negatively (-3 allowed, +2 rejected because sin(10)+0.7068 < 1 while -3: 0.1736 - 1.0602 = -0.8866!)
    assert.ok(ev.allowedOrders.includes(-3));
    assert.ok(!ev.allowedOrders.includes(3));
    const ordP1 = ev.ordersTable.find((o) => o.order === 1);
    const ordN1 = ev.ordersTable.find((o) => o.order === -1);
    assert.ok(Math.abs(Math.abs(ordP1.angleDeg) - Math.abs(ordN1.angleDeg)) > 5);
  });

  test("Test 9: Number of illuminated grating lines N narrows peaks & scales resolving power", () => {
    const ev100 = evaluateDiffractionState({ wavelengthM: 589e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: 1, numLinesN: 100 });
    const ev1000 = evaluateDiffractionState({ wavelengthM: 589e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, selectedOrder: 1, numLinesN: 1000 });
    assert.equal(ev100.selectedOrderResult.angleRad, ev1000.selectedOrderResult.angleRad);
    assert.equal(ev100.selectedOrderResult.resolvingPower, 100);
    assert.equal(ev1000.selectedOrderResult.resolvingPower, 1000);

    // Intensity slightly offset (+0.001 rad) from principal peak drops dramatically for N=1000 vs N=100
    const offTheta = ev1000.selectedOrderResult.angleRad + 0.001;
    const i100 = computeIntensityAtAngle({ angleRad: offTheta, wavelengthM: 589e-9, gratingSpacingM: ev100.gratingSpacingM, numLinesN: 100 }).value;
    const i1000 = computeIntensityAtAngle({ angleRad: offTheta, wavelengthM: 589e-9, gratingSpacingM: ev1000.gratingSpacingM, numLinesN: 1000 }).value;
    assert.ok(i1000 < i100);
  });

  test("Test 10: Finite grating intensity distribution peaks cleanly at exact principal angles without NaN", () => {
    const lambda = 532e-9;
    const d = 1 / 600000;
    const theta1 = computeDiffractionAngle({ wavelengthM: lambda, gratingSpacingM: d, order: 1 }).angleRad;

    const peak0 = computeIntensityAtAngle({ angleRad: 0, wavelengthM: lambda, gratingSpacingM: d, numLinesN: 1000 });
    const peak1 = computeIntensityAtAngle({ angleRad: theta1, wavelengthM: lambda, gratingSpacingM: d, numLinesN: 1000 });
    assert.equal(peak0.valid, true);
    assert.equal(peak1.valid, true);
    assert.equal(peak0.value, 1.0);
    assert.ok(Math.abs(peak1.value - 1.0) < 1e-12);

    // With finite slit envelope a = 0.4*d, central peak = 1.0 while m=1 is attenuated by sinc^2(beta) < 1
    const envPeak1 = computeIntensityAtAngle({
      angleRad: theta1,
      wavelengthM: lambda,
      gratingSpacingM: d,
      numLinesN: 1000,
      slitWidthM: 0.4 * d,
      useFiniteSlitEnvelope: true
    });
    assert.equal(envPeak1.valid, true);
    assert.ok(Number.isFinite(envPeak1.value) && envPeak1.value > 0 && envPeak1.value < 1);
  });

  test("Test 11: Wavelength & Grating Density calculators recover exact source values (normal & oblique)", () => {
    const lambdaExp = 632.8e-9;
    const d = 1 / 600000;
    const alpha = degToRad(-8);
    const theta2 = computeDiffractionAngle({ wavelengthM: lambdaExp, gratingSpacingM: d, order: 2, incidentAngleRad: alpha }).angleRad;
    const L = 1.25;
    const y2 = computeScreenPosition({ screenDistanceM: L, angleRad: theta2 }).value;

    const calcDirect = calculateWavelengthFromMeasurement({
      gratingDensityLpMm: 600,
      order: 2,
      diffractionAngleRad: theta2,
      incidentAngleRad: alpha
    });
    assert.equal(calcDirect.valid, true);
    assert.ok(Math.abs(calcDirect.wavelengthNm - 632.8) < 1e-9);

    const calcGeom = calculateWavelengthFromMeasurement({
      gratingDensityLpMm: 600,
      order: 2,
      screenDistanceM: L,
      measuredDisplacementM: y2,
      incidentAngleRad: alpha
    });
    assert.equal(calcGeom.valid, true);
    assert.ok(Math.abs(calcGeom.wavelengthNm - 632.8) < 1e-9);

    const densCalc = calculateGratingDensityFromMeasurement({
      wavelengthM: lambdaExp,
      order: 2,
      diffractionAngleRad: theta2,
      incidentAngleRad: alpha
    });
    assert.equal(densCalc.valid, true);
    assert.ok(Math.abs(densCalc.densityLpMm - 600) < 1e-9);
  });

  test("Test 12: Reject invalid, zero, negative, NaN, Infinity inputs and m = 0 in wavelength solver", () => {
    const base = { wavelengthM: 589e-9, gratingDensityLpMm: 600, screenDistanceM: 1.0, numLinesN: 1000 };
    assert.equal(evaluateDiffractionState({ ...base, wavelengthM: 0 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, wavelengthM: -500e-9 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, gratingDensityLpMm: 0 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, gratingDensityLpMm: -300 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, screenDistanceM: -1 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, numLinesN: 0 }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, incidentAngleRad: degToRad(95) }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, wavelengthM: NaN }).valid, false);
    assert.equal(evaluateDiffractionState({ ...base, screenDistanceM: Infinity }).valid, false);

    // Wavelength solver must reject m = 0 cleanly
    const mZeroSolve = calculateWavelengthFromMeasurement({ gratingDensityLpMm: 600, order: 0, diffractionAngleRad: 0 });
    assert.equal(mZeroSolve.valid, false);

    // Non-positive dispersion/angular mismatch rejected cleanly
    const signMismatch = calculateWavelengthFromMeasurement({ gratingDensityLpMm: 600, order: 1, diffractionAngleRad: degToRad(-15) });
    assert.equal(signMismatch.valid, false);

    // Max possible order sanity check
    const maxOrd = computeMaxPossibleOrder({ wavelengthM: nmToM(589), gratingSpacingM: 1 / 600000 });
    assert.equal(maxOrd.valid, true);
    assert.equal(maxOrd.value, 2);
  });
});
