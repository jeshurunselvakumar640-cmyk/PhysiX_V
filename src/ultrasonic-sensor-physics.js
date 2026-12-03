/**
 * PhysiX — Pure Acoustic Physics Engine for Ultrasonic Distance Measurement (UDM)
 * Default Hardware Reference Model: HC-SR04-style 40 kHz ultrasonic transceiver (5 V, >= 10 us trigger, 8-cycle burst)
 * Sound Speed Model (ordinary laboratory air): v = 331.3 + 0.606 * T_celsius (m/s)
 */

export const UDM_LIMITS = {
  minTempC: -40,
  maxTempC: 85,
  minDistanceCm: 2,
  maxDistanceCm: 400,
  minTriggerUs: 10,
  maxTriggerUs: 100,
  minFreqKhz: 20,
  maxFreqKhz: 100,
  minTimeoutUs: 2000,
  maxTimeoutUs: 60000,
  minAngleDeg: -60,
  maxAngleDeg: 60
};

export const UDM_SENSOR_MODELS = {
  hcsr04: {
    id: "hcsr04",
    name: "HC-SR04 Standard (40 kHz)",
    operatingVoltageV: 5.0,
    frequencyKhz: 40,
    burstCycles: 8,
    minTriggerUs: 10,
    minRangeCm: 2,
    maxRangeCm: 400,
    beamHalfAngleDeg: 15,
    maxReadableAngleDeg: 35,
    defaultTimeoutUs: 30000
  },
  jsn_sr04t: {
    id: "jsn_sr04t",
    name: "JSN-SR04T Waterproof (40 kHz)",
    operatingVoltageV: 5.0,
    frequencyKhz: 40,
    burstCycles: 8,
    minTriggerUs: 10,
    minRangeCm: 20,
    maxRangeCm: 450,
    beamHalfAngleDeg: 22,
    maxReadableAngleDeg: 40,
    defaultTimeoutUs: 38000
  },
  custom: {
    id: "custom",
    name: "Custom Configurable Module",
    operatingVoltageV: 5.0,
    frequencyKhz: 40,
    burstCycles: 8,
    minTriggerUs: 10,
    minRangeCm: 2,
    maxRangeCm: 500,
    beamHalfAngleDeg: 18,
    maxReadableAngleDeg: 38,
    defaultTimeoutUs: 35000
  }
};

export const TARGET_SURFACES = {
  metal: { id: "metal", label: "Flat Aluminum Plate", reflectivity: 1.0 },
  wood: { id: "wood", label: "Painted Acrylic / Wood Block", reflectivity: 0.85 },
  cardboard: { id: "cardboard", label: "Textured Cardboard", reflectivity: 0.6 },
  foam: { id: "foam", label: "Acoustic Absorbent Foam", reflectivity: 0.16 },
  none: { id: "none", label: "No Target / Open Space", reflectivity: 0.0 }
};

/**
 * Computes approximate speed of sound in dry air over ordinary laboratory temperatures.
 * Model: v = 331.3 + 0.606 * T  (m/s, T in degrees Celsius).
 */
export function speedOfSoundAirMs(temperatureC) {
  if (!Number.isFinite(temperatureC) || temperatureC < UDM_LIMITS.minTempC || temperatureC > UDM_LIMITS.maxTempC) {
    return null;
  }
  return 331.3 + 0.606 * temperatureC;
}

/**
 * Computes one-way target distance (cm) from a fixed echo round-trip time (us) and air temperature (C).
 */
export function computeDistanceFromFixedEchoTime(echoTimeUs, temperatureC) {
  const v = speedOfSoundAirMs(temperatureC);
  if (v === null || !Number.isFinite(echoTimeUs) || echoTimeUs <= 0) {
    return null;
  }
  const timeSec = echoTimeUs * 1e-6;
  const distMeters = (v * timeSec) / 2.0;
  return distMeters * 100.0;
}

/**
 * Deterministic echo signal strength [0..1] combining surface reflectivity, angular misalignment, and spreading.
 */
export function computeEchoStrength({
  distanceCm,
  reflectivity = 1.0,
  targetAngleDeg = 0,
  maxReadableAngleDeg = 35
}) {
  if (!Number.isFinite(distanceCm) || distanceCm <= 0) return 0;
  if (!Number.isFinite(reflectivity) || reflectivity <= 0) return 0;

  const absAngle = Math.abs(Number(targetAngleDeg) || 0);
  if (absAngle > maxReadableAngleDeg) {
    return 0.02;
  }
  const angleRad = (absAngle * Math.PI) / 180;
  const angularFactor = Math.max(0, Math.pow(Math.cos(angleRad * (90 / Math.max(20, maxReadableAngleDeg))), 2));
  const spreadingFactor = Math.max(0.28, 1 - 0.55 * Math.min(1, distanceCm / 450));
  return Math.max(0, Math.min(1, reflectivity * angularFactor * spreadingFactor));
}

/**
 * Main Ultrasonic Distance Measurement forward/receiver model.
 */
export function calculateUdmMeasurement(input = {}) {
  const modelKey = UDM_SENSOR_MODELS[input.sensorModel] ? input.sensorModel : "hcsr04";
  const model = UDM_SENSOR_MODELS[modelKey];

  const sensorPowerOn = input.sensorPowerOn !== false;
  const targetPresent = input.targetPresent !== false && input.surfaceType !== "none";
  const temperatureC = Number(input.temperatureC ?? 20);
  const targetDistanceCm = Number(input.targetDistanceCm ?? 50);
  const triggerDurationUs = Number(input.triggerDurationUs ?? 10);
  const timeoutUs = Number(input.timeoutUs ?? model.defaultTimeoutUs);
  const frequencyKhz = Number(input.frequencyKhz ?? model.frequencyKhz);
  const minRangeCm = Number(input.minRangeCm ?? model.minRangeCm);
  const maxRangeCm = Number(input.maxRangeCm ?? model.maxRangeCm);
  const reflectivity = Number(
    input.reflectivity !== undefined
      ? input.reflectivity
      : TARGET_SURFACES[input.surfaceType]?.reflectivity ?? 1.0
  );
  const targetAngleDeg = Number(input.targetAngleDeg ?? 0);
  const averagingCount = Math.max(1, Math.min(32, Math.round(Number(input.averagingCount ?? 1))));
  const noiseAmplitudeCm = Math.max(0, Number(input.noiseAmplitudeCm ?? 0));
  const noiseSampleUnit = Number(input.noiseSampleUnit ?? 0); // normalized [-1, +1] deterministic sample for tests/frames

  const speedMs = speedOfSoundAirMs(temperatureC);
  if (speedMs === null) {
    return {
      valid: false,
      echoDetected: false,
      statusCode: "INVALID_TEMPERATURE",
      statusLabel: `Invalid temperature (must be ${UDM_LIMITS.minTempC} to ${UDM_LIMITS.maxTempC} °C)`,
      speedMs: null,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (!sensorPowerOn) {
    return {
      valid: false,
      echoDetected: false,
      statusCode: "SENSOR_OFF",
      statusLabel: "Sensor Powered OFF (5 V Supply Disabled)",
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (!Number.isFinite(triggerDurationUs) || triggerDurationUs < model.minTriggerUs) {
    return {
      valid: false,
      echoDetected: false,
      statusCode: "INVALID_TRIGGER",
      statusLabel: `Trigger too short (requires >= ${model.minTriggerUs} us TTL pulse)`,
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (!Number.isFinite(frequencyKhz) || frequencyKhz < UDM_LIMITS.minFreqKhz || frequencyKhz > UDM_LIMITS.maxFreqKhz) {
    return {
      valid: false,
      echoDetected: false,
      statusCode: "INVALID_FREQUENCY",
      statusLabel: `Frequency out of bounds (${UDM_LIMITS.minFreqKhz}-${UDM_LIMITS.maxFreqKhz} kHz)`,
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (!targetPresent) {
    return {
      valid: true,
      echoDetected: false,
      statusCode: "ECHO_TIMEOUT",
      statusLabel: `No Target Echo — Timeout at ${(timeoutUs / 1000).toFixed(1)} ms`,
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (!Number.isFinite(targetDistanceCm) || targetDistanceCm <= 0) {
    return {
      valid: false,
      echoDetected: false,
      statusCode: "INVALID_DISTANCE",
      statusLabel: "Target distance must be positive",
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  if (targetDistanceCm < minRangeCm || targetDistanceCm > maxRangeCm) {
    return {
      valid: true,
      echoDetected: false,
      statusCode: "OUT_OF_RANGE",
      statusLabel: `Target Outside Configured Range (${minRangeCm}-${maxRangeCm} cm)`,
      speedMs,
      idealTimeUs: null,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  const distMeters = targetDistanceCm * 0.01;
  const idealTimeSec = (2.0 * distMeters) / speedMs;
  const idealTimeUs = idealTimeSec * 1e6;

  if (idealTimeUs > timeoutUs) {
    return {
      valid: true,
      echoDetected: false,
      statusCode: "ECHO_TIMEOUT",
      statusLabel: `Echo Exceeded Timeout Window (${timeoutUs} us)`,
      speedMs,
      idealTimeUs,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength: 0,
      frequencyKhz,
      triggerDurationUs
    };
  }

  const echoStrength = computeEchoStrength({
    distanceCm: targetDistanceCm,
    reflectivity,
    targetAngleDeg,
    maxReadableAngleDeg: model.maxReadableAngleDeg
  });

  if (echoStrength < 0.12) {
    return {
      valid: true,
      echoDetected: false,
      statusCode: "WEAK_ECHO",
      statusLabel: Math.abs(targetAngleDeg) > model.maxReadableAngleDeg
        ? `Echo Deflected (Target Angle ${targetAngleDeg.toFixed(0)} deg exceeds beam cone)`
        : "Echo Below Receiver Threshold (Low Surface Reflectivity)",
      speedMs,
      idealTimeUs,
      measuredTimeUs: null,
      measuredDistanceCm: null,
      errorCm: null,
      errorPct: null,
      echoStrength,
      frequencyKhz,
      triggerDurationUs
    };
  }

  const effectiveNoiseCm = noiseAmplitudeCm > 0
    ? (noiseAmplitudeCm / Math.sqrt(averagingCount)) * Math.max(-1, Math.min(1, noiseSampleUnit))
    : 0;
  const noisyDistMeters = Math.max(0.005, distMeters + effectiveNoiseCm * 0.01);
  const measuredTimeUs = ((2.0 * noisyDistMeters) / speedMs) * 1e6;
  const measuredDistanceCm = ((speedMs * (measuredTimeUs * 1e-6)) / 2.0) * 100.0;

  const errorCm = measuredDistanceCm - targetDistanceCm;
  const errorPct = (Math.abs(errorCm) / targetDistanceCm) * 100.0;

  return {
    valid: true,
    echoDetected: true,
    statusCode: "ECHO_LOCKED",
    statusLabel: `Echo Locked (${echoStrength >= 0.6 ? "Strong" : "Moderate"} Return)`,
    speedMs,
    idealTimeUs,
    measuredTimeUs,
    measuredDistanceCm,
    errorCm,
    errorPct,
    echoStrength,
    frequencyKhz,
    triggerDurationUs
  };
}
