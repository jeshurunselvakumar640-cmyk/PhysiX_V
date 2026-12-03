import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  PRESET_SWATCHES,
  SCALING_TABLE,
  FILTER_PIN_TABLE,
  getFactoryWhiteReference100Hz,
  simulateSensorChannelFrequencies,
  reconstructRgbFromMeasuredFrequencies
} from "../src/colour-sensor-physics.js";

function measureAndDetect(swatchId, overrides = {}) {
  const sample = PRESET_SWATCHES[swatchId];
  const sim = simulateSensorChannelFrequencies({
    powerOn: true,
    supplyVoltageV: 5.0,
    ledOn: true,
    scaling: "20%",
    filterChannel: "clear",
    distanceCm: 2.0,
    ambientPct: 10,
    sample,
    ...overrides
  });

  const recon = reconstructRgbFromMeasuredFrequencies({
    frequenciesHz: sim.frequenciesHz,
    scaleFactor: sim.scaleFactor,
    whiteRef100Hz: getFactoryWhiteReference100Hz(),
    powerOn: sim.operable,
    saturated: sim.saturated
  });

  return { sim, recon };
}

describe("TCS3200 Colour Sensor Physics & Colorimetry Suite (Tests 1–15)", () => {
  test("TEST 1: Red object — Red channel dominates and detects RED", () => {
    const { sim, recon } = measureAndDetect("red");
    assert.ok(sim.frequenciesHz.red > sim.frequenciesHz.green);
    assert.ok(sim.frequenciesHz.red > sim.frequenciesHz.blue);
    assert.equal(recon.detectedColor, "RED");
    assert.ok(recon.r > 200 && recon.g < 60 && recon.b < 60);
  });

  test("TEST 2: Green object — Green channel dominates and detects GREEN", () => {
    const { sim, recon } = measureAndDetect("green");
    assert.ok(sim.frequenciesHz.green > sim.frequenciesHz.red);
    assert.ok(sim.frequenciesHz.green > sim.frequenciesHz.blue);
    assert.equal(recon.detectedColor, "GREEN");
    assert.ok(recon.g > 200 && recon.r < 60);
  });

  test("TEST 3: Blue object — Blue channel dominates and detects BLUE", () => {
    const { sim, recon } = measureAndDetect("blue");
    assert.ok(sim.frequenciesHz.blue > sim.frequenciesHz.red);
    assert.ok(sim.frequenciesHz.blue > sim.frequenciesHz.green);
    assert.equal(recon.detectedColor, "BLUE");
    assert.ok(recon.b > 200 && recon.r < 60);
  });

  test("TEST 4: White object — Strong responses across all colour channels and detects WHITE", () => {
    const { sim, recon } = measureAndDetect("white", { ambientPct: 0 });
    assert.ok(sim.frequenciesHz.red > 8000);
    assert.ok(sim.frequenciesHz.green > 8000);
    assert.ok(sim.frequenciesHz.blue > 8000);
    assert.equal(recon.detectedColor, "WHITE");
    assert.ok(recon.r >= 240 && recon.g >= 240 && recon.b >= 240);
  });

  test("TEST 5: Black object — Low reflected-light responses and detects BLACK", () => {
    const { sim, recon } = measureAndDetect("black", { ambientPct: 0 });
    assert.ok(sim.frequenciesHz.red < 1000);
    assert.ok(sim.frequenciesHz.green < 1000);
    assert.ok(sim.frequenciesHz.blue < 1000);
    assert.equal(recon.detectedColor, "BLACK");
    assert.ok(recon.r < 30 && recon.g < 30 && recon.b < 30);
  });

  test("TEST 6: Yellow object — Stronger red and green components and detects YELLOW", () => {
    const { sim, recon } = measureAndDetect("yellow");
    assert.ok(sim.frequenciesHz.red > sim.frequenciesHz.blue * 3);
    assert.ok(sim.frequenciesHz.green > sim.frequenciesHz.blue * 3);
    assert.equal(recon.detectedColor, "YELLOW");
    assert.ok(recon.r > 200 && recon.g > 180 && recon.b < 60);
  });

  test("TEST 7: Cyan object — Stronger green and blue components and detects CYAN", () => {
    const { sim, recon } = measureAndDetect("cyan");
    assert.ok(sim.frequenciesHz.green > sim.frequenciesHz.red * 3);
    assert.ok(sim.frequenciesHz.blue > sim.frequenciesHz.red * 3);
    assert.equal(recon.detectedColor, "CYAN");
    assert.ok(recon.g > 180 && recon.b > 200 && recon.r < 60);
  });

  test("TEST 8: Magenta object — Stronger red and blue components and detects MAGENTA", () => {
    const { sim, recon } = measureAndDetect("magenta");
    assert.ok(sim.frequenciesHz.red > sim.frequenciesHz.green * 2.5);
    assert.ok(sim.frequenciesHz.blue > sim.frequenciesHz.green * 2.5);
    assert.equal(recon.detectedColor, "MAGENTA");
    assert.ok(recon.r > 190 && recon.b > 190 && recon.g < 60);
  });

  test("TEST 9: Frequency scaling — 20% = 0.2 x 100% and 2% = 0.02 x 100%", () => {
    const base100 = simulateSensorChannelFrequencies({
      powerOn: true,
      ledOn: true,
      scaling: "100%",
      filterChannel: "clear",
      distanceCm: 3.5,
      ambientPct: 25,
      sample: PRESET_SWATCHES.cyan
    });
    const sc20 = simulateSensorChannelFrequencies({
      powerOn: true,
      ledOn: true,
      scaling: "20%",
      filterChannel: "clear",
      distanceCm: 3.5,
      ambientPct: 25,
      sample: PRESET_SWATCHES.cyan
    });
    const sc2 = simulateSensorChannelFrequencies({
      powerOn: true,
      ledOn: true,
      scaling: "2%",
      filterChannel: "clear",
      distanceCm: 3.5,
      ambientPct: 25,
      sample: PRESET_SWATCHES.cyan
    });

    for (const ch of ["red", "green", "blue", "clear"]) {
      assert.ok(Math.abs(sc20.frequenciesHz[ch] - 0.2 * base100.frequenciesHz[ch]) < 1e-6);
      assert.ok(Math.abs(sc2.frequenciesHz[ch] - 0.02 * base100.frequenciesHz[ch]) < 1e-6);
    }
    assert.equal(SCALING_TABLE["100%"].S0, "HIGH");
    assert.equal(SCALING_TABLE["100%"].S1, "HIGH");
    assert.equal(SCALING_TABLE["20%"].S0, "HIGH");
    assert.equal(SCALING_TABLE["20%"].S1, "LOW");
    assert.equal(SCALING_TABLE["2%"].S0, "LOW");
    assert.equal(SCALING_TABLE["2%"].S1, "HIGH");
    assert.equal(SCALING_TABLE["0%"].S0, "LOW");
    assert.equal(SCALING_TABLE["0%"].S1, "LOW");
  });

  test("TEST 10: Distance attenuation — increasing distance monotonically reduces received illumination", () => {
    const d1 = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, distanceCm: 1.0, ambientPct: 0, sample: PRESET_SWATCHES.white });
    const d3 = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, distanceCm: 3.0, ambientPct: 0, sample: PRESET_SWATCHES.white });
    const d6 = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, distanceCm: 6.0, ambientPct: 0, sample: PRESET_SWATCHES.white });
    const d10 = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, distanceCm: 10.0, ambientPct: 0, sample: PRESET_SWATCHES.white });

    assert.ok(d1.activeFrequencyHz > d3.activeFrequencyHz);
    assert.ok(d3.activeFrequencyHz > d6.activeFrequencyHz);
    assert.ok(d6.activeFrequencyHz > d10.activeFrequencyHz);
  });

  test("TEST 11: Ambient light & Zero-light boundary", () => {
    const dark = simulateSensorChannelFrequencies({ powerOn: true, ledOn: false, ambientPct: 0, sample: PRESET_SWATCHES.red });
    assert.equal(dark.activeFrequencyHz, 0);
    const darkRecon = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: dark.frequenciesHz,
      scaleFactor: dark.scaleFactor,
      powerOn: dark.operable
    });
    assert.equal(darkRecon.r, 0);
    assert.equal(darkRecon.g, 0);
    assert.equal(darkRecon.b, 0);
    assert.ok(darkRecon.warning);

    const lowAmb = simulateSensorChannelFrequencies({ powerOn: true, ledOn: false, ambientPct: 20, sample: PRESET_SWATCHES.white });
    const highAmb = simulateSensorChannelFrequencies({ powerOn: true, ledOn: false, ambientPct: 80, sample: PRESET_SWATCHES.white });
    assert.ok(highAmb.activeFrequencyHz > lowAmb.activeFrequencyHz);
  });

  test("TEST 12: Filter selection S2/S3 truth table & single active frequency selection", () => {
    assert.deepEqual(FILTER_PIN_TABLE.red, { S2: "LOW", S3: "LOW", label: "Red", shortLabel: "RED" });
    assert.deepEqual(FILTER_PIN_TABLE.blue, { S2: "LOW", S3: "HIGH", label: "Blue", shortLabel: "BLUE" });
    assert.deepEqual(FILTER_PIN_TABLE.clear, { S2: "HIGH", S3: "LOW", label: "Clear", shortLabel: "CLEAR" });
    assert.deepEqual(FILTER_PIN_TABLE.green, { S2: "HIGH", S3: "HIGH", label: "Green", shortLabel: "GREEN" });

    for (const ch of ["red", "green", "blue", "clear"]) {
      const sim = simulateSensorChannelFrequencies({
        powerOn: true,
        ledOn: true,
        scaling: "20%",
        filterChannel: ch,
        distanceCm: 2.0,
        ambientPct: 10,
        sample: PRESET_SWATCHES.orange
      });
      assert.equal(sim.activeFrequencyHz, sim.frequenciesHz[ch]);
      assert.equal(sim.s2Pin, FILTER_PIN_TABLE[ch].S2);
      assert.equal(sim.s3Pin, FILTER_PIN_TABLE[ch].S3);
    }
  });

  test("TEST 13: Power OFF stops measurements and outputs 0 Hz / 0% duty", () => {
    const off = simulateSensorChannelFrequencies({
      powerOn: false,
      ledOn: true,
      scaling: "100%",
      filterChannel: "red",
      distanceCm: 2.0,
      ambientPct: 80,
      sample: PRESET_SWATCHES.red
    });
    assert.equal(off.operable, false);
    assert.equal(off.activeFrequencyHz, 0);
    assert.equal(off.frequenciesHz.red, 0);
    assert.equal(off.frequenciesHz.clear, 0);
    assert.equal(off.periodUs, null);
    assert.equal(off.dutyCyclePct, 0);
  });

  test("TEST 14: Waveform timing T = 1/f and 50% duty cycle", () => {
    const sim = simulateSensorChannelFrequencies({
      powerOn: true,
      ledOn: true,
      scaling: "20%",
      filterChannel: "clear",
      distanceCm: 2.0,
      ambientPct: 0,
      sample: PRESET_SWATCHES.white
    });
    assert.ok(sim.activeFrequencyHz > 0);
    const expectedPeriodUs = 1e6 / sim.activeFrequencyHz;
    assert.ok(Math.abs(sim.periodUs - expectedPeriodUs) < 1e-6);
    assert.equal(sim.dutyCyclePct, 50.0);
  });

  test("TEST 15 (Calibration independence): RGB relies strictly on measured frequencies, not swatch label", () => {
    // Feed red-dominant frequencies with swapped swatch metadata -> still classifies RED
    const { sim } = measureAndDetect("red", { ambientPct: 0 });
    const fakeBlueInput = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: sim.frequenciesHz,
      scaleFactor: sim.scaleFactor,
      whiteRef100Hz: getFactoryWhiteReference100Hz(),
      powerOn: true
    });
    assert.equal(fakeBlueInput.detectedColor, "RED");
  });

  test("AUDIT 11: Custom hex colours derive reflectance optically without preset label lookups", () => {
    const tealSample = { id: "custom", name: "Custom (#14B8A6)", rRef: 20 / 255, gRef: 184 / 255, bRef: 166 / 255 };
    const simTeal = simulateSensorChannelFrequencies({
      powerOn: true, ledOn: true, scaling: "20%", distanceCm: 2.0, ambientPct: 0, sample: tealSample
    });
    const reconTeal = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: simTeal.frequenciesHz, scaleFactor: simTeal.scaleFactor,
      whiteRef100Hz: getFactoryWhiteReference100Hz(), powerOn: true
    });
    assert.ok(simTeal.frequenciesHz.green > simTeal.frequenciesHz.red * 3);
    assert.ok(simTeal.frequenciesHz.blue > simTeal.frequenciesHz.red * 3);
    assert.equal(reconTeal.detectedColor, "CYAN");

    const pureBlackCustom = { id: "custom", name: "Custom (#000000)", rRef: 0, gRef: 0, bRef: 0 };
    const simZeroRefl = simulateSensorChannelFrequencies({
      powerOn: true, ledOn: true, scaling: "20%", distanceCm: 2.0, ambientPct: 50, sample: pureBlackCustom
    });
    assert.equal(simZeroRefl.activeFrequencyHz, 0);
  });

  test("AUDIT 12: Low light warning, high/saturation pre-scaler limit, LED OFF + ambient behavior", () => {
    // Saturation via high irradiance (> 500 kHz full-scale): clamps pre-scaler at 500 kHz * factor
    const sat100 = simulateSensorChannelFrequencies({
      powerOn: true, ledOn: true, scaling: "100%", distanceCm: 2.0, sample: PRESET_SWATCHES.white, irradianceOverride: 20.0
    });
    const sat20 = simulateSensorChannelFrequencies({
      powerOn: true, ledOn: true, scaling: "20%", distanceCm: 2.0, sample: PRESET_SWATCHES.white, irradianceOverride: 20.0
    });
    assert.equal(sat100.saturated, true);
    assert.equal(sat100.frequenciesHz.clear, 500000);
    assert.equal(sat20.frequenciesHz.clear, 100000);

    const reconSat = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: sat20.frequenciesHz, scaleFactor: sat20.scaleFactor,
      whiteRef100Hz: getFactoryWhiteReference100Hz(), powerOn: true, saturated: sat20.saturated
    });
    assert.equal(reconSat.status, "SATURATED");
    assert.ok(reconSat.warning);

    // Very low illumination (LED OFF + 3% ambient) triggers LOW ILLUMINATION warning
    const lowLight = simulateSensorChannelFrequencies({
      powerOn: true, ledOn: false, scaling: "20%", ambientPct: 3, sample: PRESET_SWATCHES.red
    });
    const reconLow = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: lowLight.frequenciesHz, scaleFactor: lowLight.scaleFactor,
      whiteRef100Hz: getFactoryWhiteReference100Hz(), powerOn: true
    });
    assert.equal(reconLow.status, "LOW ILLUMINATION");
    assert.ok(reconLow.warning);
  });

  test("AUDIT 13: Changing object label without changing reflectance leaves output identical", () => {
    const sampleA = { id: "red", name: "Red", label: "Red Card", hex: "#ef4444", rRef: 0.7, gRef: 0.2, bRef: 0.1 };
    const sampleB = { id: "blue", name: "Totally Blue Fake Label", label: "Fake", hex: "#0000ff", rRef: 0.7, gRef: 0.2, bRef: 0.1 };

    const outA = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, scaling: "20%", distanceCm: 2.5, ambientPct: 15, sample: sampleA });
    const outB = simulateSensorChannelFrequencies({ powerOn: true, ledOn: true, scaling: "20%", distanceCm: 2.5, ambientPct: 15, sample: sampleB });
    assert.deepEqual(outA.frequenciesHz, outB.frequenciesHz);
    assert.equal(outA.activeFrequencyHz, outB.activeFrequencyHz);
  });

  test("AUDIT 14: Invalid or near-zero calibration references do not silently fall back to factory defaults", () => {
    const { sim } = measureAndDetect("red", { ambientPct: 0 });
    const badCalib = reconstructRgbFromMeasuredFrequencies({
      frequenciesHz: sim.frequenciesHz,
      scaleFactor: sim.scaleFactor,
      whiteRef100Hz: { red: 0, green: 50, blue: NaN, clear: 0 },
      powerOn: true
    });
    assert.equal(badCalib.status, "INVALID CALIBRATION");
    assert.equal(badCalib.detectedColor, "INVALID CALIBRATION");
    assert.equal(badCalib.r, 0);
    assert.ok(badCalib.warning);
  });
});
