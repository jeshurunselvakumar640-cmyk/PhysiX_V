import test from "node:test";
import assert from "node:assert/strict";
import {
  mwToDbm,
  dbmToMw,
  computeLinkForward,
  computeDirectMethod,
  computeCutbackMethod,
  validateLinkInputs
} from "../src/fiber-attenuation-physics.js";

function approxEqual(actual, expected, tol, msg) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg || "Value mismatch"}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

test("Fiber Attenuation Physics Engine Validation (Section 8 Suite)", async (t) => {
  await t.test("Test 1: Basic attenuation (Pin=1 mW, alpha=3 dB/km, L=1 km)", () => {
    const res = computeLinkForward({ sourcePowerMw: 1, alphaDbPerKm: 3, lengthKm: 1 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.outputPowerMw, 0.501187, 1e-5, "Pout mW");
    approxEqual(res.totalLossDb, 3.0, 1e-9, "Total loss dB");
    approxEqual(res.transmissionPct, 50.1187, 1e-3, "Transmission %");
    approxEqual(res.powerLossPct, 49.8813, 1e-3, "Power loss %");
  });

  await t.test("Test 2: Increased fibre length (Pin=1 mW, alpha=3 dB/km, L=2 km)", () => {
    const res = computeLinkForward({ sourcePowerMw: 1, alphaDbPerKm: 3, lengthKm: 2 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.outputPowerMw, 0.251189, 1e-5, "Pout mW");
    approxEqual(res.totalLossDb, 6.0, 1e-9, "Total loss dB");
    approxEqual(res.transmissionPct, 25.1189, 1e-3, "Transmission %");
  });

  await t.test("Test 3: Higher attenuation coefficient (Pin=1 mW, alpha=10 dB/km, L=1 km)", () => {
    const res = computeLinkForward({ sourcePowerMw: 1, alphaDbPerKm: 10, lengthKm: 1 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.outputPowerMw, 0.1, 1e-9, "Pout mW");
    approxEqual(res.totalLossDb, 10.0, 1e-9, "Total loss dB");
    approxEqual(res.transmissionPct, 10.0, 1e-6, "Transmission %");
  });

  await t.test("Test 4: Lower attenuation coefficient (Pin=1 mW, alpha=1 dB/km, L=1 km)", () => {
    const res = computeLinkForward({ sourcePowerMw: 1, alphaDbPerKm: 1, lengthKm: 1 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.outputPowerMw, 0.794328, 1e-5, "Pout mW");
    approxEqual(res.totalLossDb, 1.0, 1e-9, "Total loss dB");
    approxEqual(res.transmissionPct, 79.4328, 1e-3, "Transmission %");
  });

  await t.test("Test 5: Different input power (Pin=2 mW, alpha=3 dB/km, L=1 km)", () => {
    const res = computeLinkForward({ sourcePowerMw: 2, alphaDbPerKm: 3, lengthKm: 1 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.outputPowerMw, 1.002374, 1e-5, "Pout mW");
    approxEqual(res.totalLossDb, 3.0, 1e-9, "Total loss dB");
  });

  await t.test("Test 6: Direct attenuation calculation (Pin=1 mW, Pout=0.5 mW, L=1 km)", () => {
    const res = computeDirectMethod({ pinMw: 1, poutMw: 0.5, lengthKm: 1 });
    assert.strictEqual(res.valid, true);
    approxEqual(res.totalLossDb, 3.0103, 1e-4, "Total loss dB");
    approxEqual(res.attenuationCoeffDbPerKm, 3.0103, 1e-4, "Attenuation coeff dB/km");
  });

  await t.test("Test 7: Additional connector loss keeps intrinsic fibre alpha unchanged", () => {
    const res = computeLinkForward({
      sourcePowerMw: 1,
      alphaDbPerKm: 3,
      lengthKm: 1,
      connectorLossDb: 1,
      couplingLossDb: 0,
      bendLossDb: 0
    });
    assert.strictEqual(res.valid, true);
    approxEqual(res.totalLossDb, 4.0, 1e-9, "Total link loss dB");
    approxEqual(res.outputPowerMw, 0.398107, 1e-5, "Pout mW");
    assert.strictEqual(res.alphaDbPerKm, 3, "Fibre attenuation stays 3 dB/km, not 4 dB/km");
    assert.strictEqual(res.fibreLossDb, 3, "Fibre loss stays 3 dB");
    assert.strictEqual(res.additionalLossDb, 1, "Connector loss separated cleanly");
  });

  await t.test("Test 8: Additional bend loss (3 dB fibre + 2 dB bend = 5 dB)", () => {
    const res = computeLinkForward({
      sourcePowerMw: 1,
      alphaDbPerKm: 3,
      lengthKm: 1,
      bendLossDb: 2
    });
    assert.strictEqual(res.valid, true);
    approxEqual(res.totalLossDb, 5.0, 1e-9, "Total loss dB");
    approxEqual(res.outputPowerMw, 0.316228, 1e-5, "Pout mW");
  });

  await t.test("Test 9: dBm conversion & inverse conversion", () => {
    const d1 = mwToDbm(1);
    assert.strictEqual(d1.valid, true);
    approxEqual(d1.value, 0, 1e-9, "1 mW -> 0 dBm");

    const dHalf = mwToDbm(0.5);
    assert.strictEqual(dHalf.valid, true);
    approxEqual(dHalf.value, -3.0103, 1e-4, "0.5 mW -> -3.0103 dBm");

    const inv = dbmToMw(dHalf.value);
    approxEqual(inv.value, 0.5, 1e-9, "Inverse dBm -> mW");
  });

  await t.test("Test 10: Cutback method (Llong=1 km, Lshort=0.2 km, Plong=0.460238 mW, Pshort=0.8 mW)", () => {
    const res = computeCutbackMethod({
      lengthLongKm: 1.0,
      lengthShortKm: 0.2,
      powerLongMw: 0.460238,
      powerShortMw: 0.8
    });
    assert.strictEqual(res.valid, true);
    approxEqual(res.lengthDiffKm, 0.8, 1e-9, "Length difference km");
    approxEqual(res.alphaDbPerKm, 3.00134, 0.0001, "Exact (10/0.8)*log10(0.8/0.460238) ~ 3 dB/km");
    const exact = computeCutbackMethod({
      lengthLongKm: 1.0,
      lengthShortKm: 0.2,
      powerLongMw: 0.8 * Math.pow(10, -2.4 / 10),
      powerShortMw: 0.8
    });
    approxEqual(exact.alphaDbPerKm, 3.0, 1e-9, "Exact cutback recovery to machine precision");
  });

  await t.test("Test 11: Safe validation rejecting invalid / zero / negative / inconsistent inputs", () => {
    const badForward = [
      { sourcePowerMw: 0, lengthKm: 1, alphaDbPerKm: 3 },
      { sourcePowerMw: -1, lengthKm: 1, alphaDbPerKm: 3 },
      { sourcePowerMw: 1, lengthKm: 0, alphaDbPerKm: 3 },
      { sourcePowerMw: 1, lengthKm: -2, alphaDbPerKm: 3 },
      { sourcePowerMw: 1, lengthKm: 1, alphaDbPerKm: -5 },
      { sourcePowerMw: NaN, lengthKm: 1, alphaDbPerKm: 3 },
      { sourcePowerMw: Infinity, lengthKm: 1, alphaDbPerKm: 3 }
    ];
    for (const c of badForward) {
      assert.strictEqual(validateLinkInputs(c).valid, false);
      assert.strictEqual(computeLinkForward(c).valid, false);
    }

    assert.strictEqual(computeDirectMethod({ pinMw: 1, poutMw: 0, lengthKm: 1 }).valid, false);
    assert.strictEqual(computeDirectMethod({ pinMw: 1, poutMw: 2, lengthKm: 1 }).valid, false);
    assert.strictEqual(computeCutbackMethod({ lengthLongKm: 0.5, lengthShortKm: 0.8, powerLongMw: 0.5, powerShortMw: 0.8 }).valid, false);
    assert.strictEqual(computeCutbackMethod({ lengthLongKm: 1, lengthShortKm: 1, powerLongMw: 0.5, powerShortMw: 0.8 }).valid, false);
    assert.strictEqual(computeCutbackMethod({ lengthLongKm: 1, lengthShortKm: 0.2, powerLongMw: 0, powerShortMw: 0.8 }).valid, false);
  });
});
