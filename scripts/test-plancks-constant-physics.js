import test from "node:test";
import assert from "node:assert/strict";
import {
  CONSTANTS,
  computePhotonProperties,
  getLedModelParameters,
  solveLedSeriesCircuit,
  computeModelThresholdVoltage,
  computePlanckRegression,
  validateInputs
} from "../src/plancks-constant-physics.js";

function approxEqual(actual, expected, tol, msg) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg || "Mismatch"}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

test("Planck's Constant Physics Engine Validation (Phase 13 Suite)", async (t) => {
  await t.test("Tests 1–7: Wavelength-to-frequency, photon energy, and ideal voltage for 400–700 nm", () => {
    const cases = [
      { wl: 400, fTHz: 749.481, eEv: 3.0996 },
      { wl: 450, fTHz: 666.205, eEv: 2.7552 },
      { wl: 500, fTHz: 599.585, eEv: 2.4797 },
      { wl: 550, fTHz: 545.077, eEv: 2.2543 },
      { wl: 600, fTHz: 499.654, eEv: 2.0664 },
      { wl: 650, fTHz: 461.219, eEv: 1.9075 },
      { wl: 700, fTHz: 428.275, eEv: 1.7712 }
    ];

    for (const c of cases) {
      const p = computePhotonProperties(c.wl);
      assert.strictEqual(p.valid, true, `Valid photon properties at ${c.wl} nm`);
      approxEqual(p.frequencyTHz, c.fTHz, 0.002, `Frequency at ${c.wl} nm`);
      approxEqual(p.photonEnergyEv, c.eEv, 0.0002, `Photon energy at ${c.wl} nm`);
      approxEqual(p.idealThresholdV, c.eEv, 0.0002, `Ideal voltage at ${c.wl} nm`);
      approxEqual(p.photonEnergyJ, p.photonEnergyEv * CONSTANTS.E, 1e-24, `J <-> eV conversion at ${c.wl} nm`);
    }
  });

  await t.test("Test 8: Circuit validation satisfies Vs = VLED + I*R and non-negative power", () => {
    const wavelengths = [405, 450, 525, 590, 610, 650];
    const voltages = [0, 1.2, 2.45, 3.6, 5.0];
    const resistors = [100, 220, 470, 1000];

    for (const wl of wavelengths) {
      for (const vs of voltages) {
        for (const R of resistors) {
          const sol = solveLedSeriesCircuit({
            wavelengthNm: wl,
            supplyVoltageV: vs,
            seriesResistanceOhm: R,
            temperatureK: 300,
            powerOn: true
          });
          assert.strictEqual(sol.valid, true);
          approxEqual(sol.ledVoltageV + sol.resistorVoltageV, vs, 1e-8, `KVL Vs=Vled+IR (${wl}nm,${vs}V,${R}Ohm)`);
          assert.ok(sol.ledCurrentA >= 0);
          assert.ok(sol.resistorPowerW >= 0);
          assert.ok(sol.ledPowerW >= 0);
          assert.ok(sol.supplyPowerW >= 0);
          approxEqual(sol.ledPowerW + sol.resistorPowerW, sol.supplyPowerW, 1e-8, "Power conservation");
        }
      }
    }

    // Power OFF output must be identically zero
    const off = solveLedSeriesCircuit({
      wavelengthNm: 525,
      supplyVoltageV: 4.5,
      seriesResistanceOhm: 220,
      powerOn: false
    });
    assert.strictEqual(off.ledCurrentA, 0);
    assert.strictEqual(off.ledVoltageV, 0);
  });

  await t.test("Test 9: Temperature shift consistently changes I-V response and threshold voltage", () => {
    const cold = solveLedSeriesCircuit({
      wavelengthNm: 525,
      supplyVoltageV: 3.0,
      seriesResistanceOhm: 220,
      temperatureK: 240,
      powerOn: true
    });
    const hot = solveLedSeriesCircuit({
      wavelengthNm: 525,
      supplyVoltageV: 3.0,
      seriesResistanceOhm: 220,
      temperatureK: 340,
      powerOn: true
    });

    assert.strictEqual(cold.valid, true);
    assert.strictEqual(hot.valid, true);
    assert.ok(hot.ledCurrentMa > cold.ledCurrentMa, "Higher T lowers barrier and increases forward current at fixed Vs");
    assert.ok(hot.ledVoltageV < cold.ledVoltageV, "Higher T lowers forward LED voltage across series load");

    const thCold = computeModelThresholdVoltage({ wavelengthNm: 525, temperatureK: 240 });
    const thHot = computeModelThresholdVoltage({ wavelengthNm: 525, temperatureK: 340 });
    assert.ok(thHot.thresholdVoltageV < thCold.thresholdVoltageV, "Higher T reduces threshold voltage");
  });

  await t.test("Test 10: Regression recovers exact h from synthetic V = (h/e)f while simulated LEDs stay non-ideal", () => {
    const wavelengths = [405, 450, 525, 590, 610, 650];
    const synthetic = wavelengths.map((wl) => {
      const p = computePhotonProperties(wl);
      return { frequencyHz: p.frequencyHz, thresholdVoltageV: p.idealThresholdV };
    });
    const reg = computePlanckRegression(synthetic);
    assert.strictEqual(reg.valid, true);
    approxEqual(reg.planckConstantJs, CONSTANTS.H, 1e-44, "Exact h recovery from V=(h/e)f");
    approxEqual(reg.interceptV, 0, 1e-12, "Zero intercept for ideal synthetic set");
    approxEqual(reg.rSquared, 1, 1e-12, "R^2 = 1 for ideal synthetic set");

    // Verify representative LED model thresholds are distinct from ideal hf/e
    const redModel = getLedModelParameters(650, 300);
    const redTh = computeModelThresholdVoltage({ wavelengthNm: 650, temperatureK: 300 });
    assert.ok(Math.abs(redTh.thresholdVoltageV - redModel.idealThresholdV) > 0.02, "LED model is not hardcoded equal to ideal hf/e");
  });

  await t.test("Test 11: Reject invalid, negative, zero, out-of-range, and NaN/Infinity inputs cleanly", () => {
    const invalidCases = [
      { wavelengthNm: 0, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: -500, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 250, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 850, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: -1, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: 3, seriesResistanceOhm: 0, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: 3, seriesResistanceOhm: -100, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: -200 },
      { wavelengthNm: NaN, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: Infinity, seriesResistanceOhm: 220, temperatureK: 300 },
      { wavelengthNm: 525, supplyVoltageV: 3, seriesResistanceOhm: 220, temperatureK: 300, customModelParams: { idealityFactorN: -2 } }
    ];

    for (const c of invalidCases) {
      const v = validateInputs(c);
      assert.strictEqual(v.valid, false);
      const s = solveLedSeriesCircuit(c);
      assert.strictEqual(s.valid, false);
    }

    // Regression must reject single-point or duplicate-frequency datasets
    assert.strictEqual(computePlanckRegression([]).valid, false);
    assert.strictEqual(computePlanckRegression([{ frequencyTHz: 500, thresholdVoltageV: 2.0 }]).valid, false);
    assert.strictEqual(
      computePlanckRegression([
        { frequencyTHz: 500, thresholdVoltageV: 2.0 },
        { frequencyTHz: 500, thresholdVoltageV: 2.1 }
      ]).valid,
      false
    );
  });
});
