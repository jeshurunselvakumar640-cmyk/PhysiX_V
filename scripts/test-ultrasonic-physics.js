import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  speedOfSoundAirMs,
  computeDistanceFromFixedEchoTime,
  calculateUdmMeasurement
} from "../src/ultrasonic-sensor-physics.js";

describe("Ultrasonic Sensor (UDM) Physics Engine — Part 5 Validation Suite", () => {
  test("1. 10 cm target at 20 C produces v = 343.42 m/s and t ≈ 582.38 us", () => {
    const res = calculateUdmMeasurement({ targetDistanceCm: 10, temperatureC: 20 });
    assert.equal(res.valid, true);
    assert.equal(res.echoDetected, true);
    assert.ok(Math.abs(res.speedMs - 343.42) < 1e-6);
    assert.ok(Math.abs(res.measuredTimeUs - 582.38) < 0.05);
    assert.ok(Math.abs(res.measuredDistanceCm - 10.0) < 1e-6);
  });

  test("2. 20 cm target at 20 C produces t ≈ 1164.75 us", () => {
    const res = calculateUdmMeasurement({ targetDistanceCm: 20, temperatureC: 20 });
    assert.equal(res.echoDetected, true);
    assert.ok(Math.abs(res.measuredTimeUs - 1164.75) < 0.15);
    assert.ok(Math.abs(res.measuredDistanceCm - 20.0) < 1e-6);
  });

  test("3. 50 cm target at 20 C produces t ≈ 2911.89 us", () => {
    const res = calculateUdmMeasurement({ targetDistanceCm: 50, temperatureC: 20 });
    assert.equal(res.echoDetected, true);
    assert.ok(Math.abs(res.measuredTimeUs - 2911.89) < 0.25);
    assert.ok(Math.abs(res.measuredDistanceCm - 50.0) < 1e-6);
  });

  test("4. 100 cm target at 20 C produces t ≈ 5823.77 us", () => {
    const res = calculateUdmMeasurement({ targetDistanceCm: 100, temperatureC: 20 });
    assert.equal(res.echoDetected, true);
    assert.ok(Math.abs(res.measuredTimeUs - 5823.77) < 0.4);
    assert.ok(Math.abs(res.measuredDistanceCm - 100.0) < 1e-6);
  });

  test("5. 200 cm target at 20 C produces t ≈ 11647.55 us", () => {
    const res = calculateUdmMeasurement({ targetDistanceCm: 200, temperatureC: 20 });
    assert.equal(res.echoDetected, true);
    assert.ok(Math.abs(res.measuredTimeUs - 11647.55) < 0.6);
    assert.ok(Math.abs(res.measuredDistanceCm - 200.0) < 1e-6);
  });

  test("6. Same target distance at different temperatures: higher air temp increases v and decreases echo time; same echo time at different temp shifts calculated distance", () => {
    const cold = calculateUdmMeasurement({ targetDistanceCm: 100, temperatureC: 0 });
    const hot = calculateUdmMeasurement({ targetDistanceCm: 100, temperatureC: 40 });
    assert.ok(hot.speedMs > cold.speedMs);
    assert.ok(hot.measuredTimeUs < cold.measuredTimeUs);

    // Fixed echo time (say 5000 us) implies longer distance in warmer air
    const dCold = computeDistanceFromFixedEchoTime(5000, 0);
    const dHot = computeDistanceFromFixedEchoTime(5000, 40);
    assert.ok(dHot > dCold);
  });

  test("7. Target moving closer decreases round-trip time monotonically", () => {
    const far = calculateUdmMeasurement({ targetDistanceCm: 120, temperatureC: 22 });
    const near = calculateUdmMeasurement({ targetDistanceCm: 40, temperatureC: 22 });
    assert.ok(near.measuredTimeUs < far.measuredTimeUs);
  });

  test("8. Target moving farther away increases round-trip time monotonically", () => {
    const r1 = calculateUdmMeasurement({ targetDistanceCm: 35, temperatureC: 22 });
    const r2 = calculateUdmMeasurement({ targetDistanceCm: 175, temperatureC: 22 });
    assert.ok(r2.measuredTimeUs > r1.measuredTimeUs);
  });

  test("9. No target / echo timeout returns no measurement without fabricating zero distance", () => {
    const noTarget = calculateUdmMeasurement({ targetPresent: false, targetDistanceCm: 50, temperatureC: 20 });
    assert.equal(noTarget.echoDetected, false);
    assert.equal(noTarget.statusCode, "ECHO_TIMEOUT");
    assert.equal(noTarget.measuredDistanceCm, null);
    assert.equal(noTarget.measuredTimeUs, null);

    const shortTimeout = calculateUdmMeasurement({ targetDistanceCm: 250, temperatureC: 20, timeoutUs: 5000 });
    assert.equal(shortTimeout.echoDetected, false);
    assert.equal(shortTimeout.statusCode, "ECHO_TIMEOUT");
    assert.equal(shortTimeout.measuredDistanceCm, null);
  });

  test("10. Target outside configured measurement range returns OUT_OF_RANGE safely", () => {
    const tooClose = calculateUdmMeasurement({ targetDistanceCm: 1, minRangeCm: 2, maxRangeCm: 400 });
    const tooFar = calculateUdmMeasurement({ targetDistanceCm: 420, minRangeCm: 2, maxRangeCm: 400 });
    assert.equal(tooClose.echoDetected, false);
    assert.equal(tooClose.statusCode, "OUT_OF_RANGE");
    assert.equal(tooClose.measuredDistanceCm, null);
    assert.equal(tooFar.echoDetected, false);
    assert.equal(tooFar.statusCode, "OUT_OF_RANGE");
    assert.equal(tooFar.measuredDistanceCm, null);
  });

  test("11. Sensor OFF disables emission and distance calculation", () => {
    const off = calculateUdmMeasurement({ sensorPowerOn: false, targetDistanceCm: 50, temperatureC: 20 });
    assert.equal(off.valid, false);
    assert.equal(off.echoDetected, false);
    assert.equal(off.statusCode, "SENSOR_OFF");
    assert.equal(off.measuredDistanceCm, null);
  });

  test("12. Invalid temperature rejected cleanly", () => {
    assert.equal(speedOfSoundAirMs(-100), null);
    assert.equal(speedOfSoundAirMs(Number.NaN), null);
    const bad = calculateUdmMeasurement({ targetDistanceCm: 50, temperatureC: 150 });
    assert.equal(bad.valid, false);
    assert.equal(bad.statusCode, "INVALID_TEMPERATURE");
  });

  test("13. Invalid trigger duration (< 10 us) rejected cleanly", () => {
    const shortTrig = calculateUdmMeasurement({ targetDistanceCm: 50, temperatureC: 20, triggerDurationUs: 4 });
    assert.equal(shortTrig.valid, false);
    assert.equal(shortTrig.statusCode, "INVALID_TRIGGER");
    assert.equal(shortTrig.measuredDistanceCm, null);
  });

  test("14. Target angled steeply away from sensor loses echo", () => {
    const tilted = calculateUdmMeasurement({ targetDistanceCm: 80, temperatureC: 20, targetAngleDeg: 45 });
    assert.equal(tilted.echoDetected, false);
    assert.equal(tilted.statusCode, "WEAK_ECHO");
    assert.equal(tilted.measuredDistanceCm, null);
  });

  test("15. Low echo strength from absorbent material drops below receiver threshold", () => {
    const weak = calculateUdmMeasurement({
      targetDistanceCm: 350,
      temperatureC: 20,
      reflectivity: 0.14
    });
    assert.equal(weak.echoDetected, false);
    assert.equal(weak.statusCode, "WEAK_ECHO");
    assert.equal(weak.measuredDistanceCm, null);
  });
});
