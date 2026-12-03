import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  computeRtdResistance,
  invertRtdResistanceToTemp,
  calculateRtdMeasurement
} from "../src/rtd-sensor-physics.js";

describe("RTD Sensors Physics Engine — Part 6 Validation Suite", () => {
  test("1. Pt100 at 0 C evaluates to 100.000 Ohm and V = 100 mV at 1 mA", () => {
    const res = calculateRtdMeasurement({ sensorId: "pt100", temperatureC: 0, excitationMa: 1, wiring: "4-wire" });
    assert.equal(res.valid, true);
    assert.ok(Math.abs(res.rtdResistanceOhm - 100.0) < 1e-6);
    assert.ok(Math.abs(res.voltageV - 0.1) < 1e-9);
    assert.ok(Math.abs(res.voltageMv - 100.0) < 1e-6);
  });

  test("2. Pt100 at 25 C evaluates to ~109.735 Ohm", () => {
    const r = computeRtdResistance(25, 100);
    assert.ok(Math.abs(r - 109.735) < 0.002, `got ${r}`);
  });

  test("3. Pt100 at 50 C evaluates to ~119.397 Ohm", () => {
    const r = computeRtdResistance(50, 100);
    assert.ok(Math.abs(r - 119.397) < 0.002, `got ${r}`);
  });

  test("4. Pt100 at 100 C evaluates to ~138.5055 Ohm", () => {
    const r = computeRtdResistance(100, 100);
    assert.ok(Math.abs(r - 138.5055) < 0.001, `got ${r}`);
  });

  test("5. Pt100 at 150 C evaluates to ~157.325 Ohm", () => {
    const r = computeRtdResistance(150, 100);
    assert.ok(Math.abs(r - 157.325) < 0.002, `got ${r}`);
  });

  test("6. Pt100 at 200 C evaluates to ~175.856 Ohm", () => {
    const r = computeRtdResistance(200, 100);
    assert.ok(Math.abs(r - 175.856) < 0.002, `got ${r}`);
  });

  test("7. Pt1000 at 0 C evaluates to 1000.000 Ohm", () => {
    const r = computeRtdResistance(0, 1000);
    assert.ok(Math.abs(r - 1000.0) < 1e-6);
  });

  test("8. Pt1000 at 100 C equals 10x Pt100 (~1385.055 Ohm)", () => {
    const r = computeRtdResistance(100, 1000);
    assert.ok(Math.abs(r - 1385.055) < 0.01);
  });

  test("9. Sub-zero temperature (-50 C and -150 C) applies full CVD C*(T-100)*T^3 term", () => {
    const rSub50 = computeRtdResistance(-50, 100);
    // Manual check: 100 * (1 + 3.9083e-3*(-50) - 5.775e-7*(2500) - 4.183e-12*(-150)*(-125000)) = 80.3063 Ohm
    assert.ok(Math.abs(rSub50 - 80.3063) < 0.01, `got ${rSub50}`);
    const rNoCTerm = 100 * (1 + 3.9083e-3 * -150 - 5.775e-7 * (-150) ** 2);
    const rFullSub150 = computeRtdResistance(-150, 100);
    assert.ok(Math.abs(rFullSub150 - rNoCTerm) > 0.05, "C term must materially contribute at -150 C");
  });

  test("10. Temperature-to-resistance and resistance-to-temperature round-trip across sub-zero and elevated temps", () => {
    for (const t of [-120, -25, 0, 37.5, 100, 320]) {
      const r = computeRtdResistance(t, 100);
      const tInv = invertRtdResistanceToTemp(r, 100);
      assert.ok(Math.abs(tInv - t) < 1e-4, `Round trip failed at ${t}: ${tInv}`);

      const modeB = calculateRtdMeasurement({
        sensorId: "pt100",
        mode: "res_to_temp",
        inputResistanceOhm: r,
        wiring: "4-wire"
      });
      assert.equal(modeB.valid, true);
      assert.ok(Math.abs(modeB.trueTempC - t) < 1e-4);
    }
  });

  test("11. 2-wire configuration includes R_lead,total in measured resistance", () => {
    const res = calculateRtdMeasurement({
      sensorId: "pt100",
      temperatureC: 0,
      wiring: "2-wire",
      leadResistancePerWireOhm: 0.35
    });
    assert.ok(Math.abs(res.leadAddedOhm - 0.7) < 1e-9);
    assert.ok(Math.abs(res.measuredResistanceOhm - 100.7) < 1e-6);
  });

  test("12. 3-wire configuration compensates matched lead resistance down to documented asymmetry", () => {
    const res = calculateRtdMeasurement({
      sensorId: "pt100",
      temperatureC: 0,
      wiring: "3-wire",
      leadResistancePerWireOhm: 0.5,
      threeWireMismatchOhm: 0.015
    });
    assert.ok(Math.abs(res.leadAddedOhm - 0.015) < 1e-9);
    assert.ok(Math.abs(res.measuredResistanceOhm - 100.015) < 1e-6);
  });

  test("13. 4-wire Kelvin configuration eliminates ideal lead contribution", () => {
    const res = calculateRtdMeasurement({
      sensorId: "pt100",
      temperatureC: 0,
      wiring: "4-wire",
      leadResistancePerWireOhm: 2.0
    });
    assert.equal(res.leadAddedOhm, 0);
    assert.ok(Math.abs(res.measuredResistanceOhm - 100.0) < 1e-6);
  });

  test("14. Zero or invalid excitation current rejected cleanly", () => {
    const zeroI = calculateRtdMeasurement({ sensorId: "pt100", temperatureC: 25, excitationMa: 0 });
    const negI = calculateRtdMeasurement({ sensorId: "pt100", temperatureC: 25, excitationMa: -1 });
    assert.equal(zeroI.valid, false);
    assert.equal(zeroI.statusCode, "INVALID_CURRENT");
    assert.equal(negI.valid, false);
  });

  test("15. Invalid R0 rejected cleanly", () => {
    const badR0 = calculateRtdMeasurement({ sensorId: "custom", customR0: -50, temperatureC: 25 });
    assert.equal(badR0.valid, false);
    assert.equal(badR0.statusCode, "INVALID_R0");
  });

  test("16. Out-of-range temperature rejected cleanly", () => {
    const hot = calculateRtdMeasurement({ sensorId: "pt100", temperatureC: 920 });
    const cold = calculateRtdMeasurement({ sensorId: "pt100", temperatureC: -240 });
    assert.equal(hot.valid, false);
    assert.equal(hot.statusCode, "OUT_OF_RANGE");
    assert.equal(cold.valid, false);
    assert.equal(cold.statusCode, "OUT_OF_RANGE");
  });

  test("17. Calibration offset, noise perturbation, and positive TCR slope verified", () => {
    const withOffset = calculateRtdMeasurement({
      sensorId: "pt100",
      temperatureC: 0,
      calibrationOffsetOhm: 0.5,
      noiseStdOhm: 0.1,
      noiseSampleUnit: 1.0,
      wiring: "4-wire"
    });
    assert.ok(Math.abs(withOffset.measuredResistanceOhm - 100.6) < 1e-6);

    const tLow = computeRtdResistance(0, 100);
    const tHigh = computeRtdResistance(150, 100);
    assert.ok(tHigh > tLow, "Platinum RTD resistance must increase monotonically with temperature");
  });
});
