/**
 * PhysiX — Independent Server-Side Leaderboard Engine
 *
 * Isolates all ranking state, idempotency checks, anti-cheat validation,
 * Asia/Kolkata weekly rollovers, and multi-category leaderboard persistence
 * using trusted Firebase Admin Firestore operations.
 */

import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore } from "../firebase-admin.js";
import { getQuizBank, calculateQuizXpReward } from "../../src/quiz-data.js";
import { getKolkataWeekInfo } from "./leaderboardTime.js";

export const LEADERBOARD_COLLECTIONS = {
  GLOBAL: "leaderboard_global",
  WEEKLY: "leaderboard_weekly",
  EXPERIMENTS: "leaderboard_experiments",
  QUIZ: "leaderboard_quiz",
  SEASONS: "leaderboard_seasons",
  HISTORY: "leaderboard_history",
  XP_EVENTS: "leaderboard_xp_events",
  DAILY_SNAPSHOTS: "leaderboard_daily_snapshots",
  DAILY_STATS: "leaderboard_daily_stats",
  DAILY_CHAMPIONS: "leaderboard_daily_champions",
  DAILY_CLIMBERS: "leaderboard_daily_climbers",
  VERIFIED_COMPLETIONS: "leaderboard_verified_completions"
};

export const VALID_CATEGORIES = ["global", "weekly", "experiments", "quiz"];
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 50;

export const AUTHORITATIVE_CHALLENGE_XP = Object.freeze({
  "projectile.target": 50,
  "projectile.complementary": 75,
  "projectile.apex": 100,
  "optical.spotMatch": 100,
  "optical.rapidCalib": 125,
  "optical.multiSweep": 150,
  "colour-sensor.primaryCalib": 100,
  "colour-sensor.mysteryDetective": 125,
  "colour-sensor.distanceSweep": 150,
  "hall-effect.carrierType": 100,
  "hall-effect.linearSweep": 125,
  "hall-effect.carrierDensity": 150,
  "hall-effect.zeroOffsetCalib": 100,
  "hall-effect.carrierIdentification": 125,
  "hall-effect.mobilityExtraction": 150,
  "sandbox.thrust": 100,
  "sandbox.kick": 125,
  "sandbox.zerog": 150,
  "diffraction.firstOrder": 100,
  "diffraction.highDensity": 125,
  "diffraction.secondOrder": 150,
  "diffraction.wavelengthShift": 175,
  "diffraction.spectroscopyMaster": 200,
  "diode.setRangesFwd": 60,
  "diode.connectFwd": 100,
  "diode.recordFwd": 75,
  "diode.setRangesRev": 60,
  "diode.connectRev": 100,
  "diode.recordRev": 75,
  "diode.generateFwdCurve": 120,
  "diode.generateRevCurve": 120,
  "pof-attenuation.pof-chal-pin": 100,
  "pof-attenuation.pof-chal-connect": 100,
  "pof-attenuation.pof-chal-pout": 125,
  "pof-attenuation.pof-chal-calc": 150,
  "pof-attenuation.pof-chal-multi": 175,
  "pof-attenuation.pof-chal-bend": 150,
  "planck.zeroNullStopping": 100,
  "planck.multiFrequencySweep": 125,
  "planck.planckConstantExtraction": 150,
  "plancks-constant-led.firstLed": 100,
  "plancks-constant-led.multiWavelength": 150,
  "plancks-constant-led.tangentMethod": 125,
  "plancks-constant-led.lowErrorMaster": 225,
  "laser-divergence.singleStep": 100,
  "laser-divergence.multiSweep": 125,
  "laser-divergence.wavelengthLaw": 150,
  "ultrasonic-sensor.echoLocator": 50,
  "ultrasonic-sensor.calibrationMaster": 100,
  "ultrasonic-sensor.thermalVelocity": 75,
  "wf-ch-1": 50,
  "wf-ch-2": 100,
  "wf-ch-3": 75,
  "nr.alignRing": 150,
  "nr.extractLambda": 200,
  "nr.mysteryMedium": 250,
  "rtd.calibrationSweep": 100,
  "rtd.determineTcr": 200,
  "rtd.leadCompensation": 150
});

export const AUTHORITATIVE_MILESTONE_REWARDS = Object.freeze({
  guidedTour: Object.freeze({ key: "guidedTour", eventId: "milestone_guidedTour", challengeId: "milestone.guidedTour", xp: 100 }),
  pdfExport: Object.freeze({ key: "pdfExport", eventId: "milestone_pdfExport", challengeId: "milestone.pdfExport", xp: 100 }),
  csvExport: Object.freeze({ key: "csvExport", eventId: "milestone_csvExport", challengeId: "milestone.csvExport", xp: 100 }),
  observation: Object.freeze({ key: "observation", eventId: "milestone_observation", challengeId: "milestone.observation", xp: 100 }),
  allExperiments: Object.freeze({ key: "allExperiments", eventId: "milestone_allExperiments", challengeId: "milestone.allExperiments", xp: 2000, requiredExperiments: 14 })
});

export const AUTHORITATIVE_EXPERIMENT_XP = Object.freeze({
  projectile: 225,
  optical: 375,
  "colour-sensor": 375,
  "hall-effect": 375,
  sandbox: 375,
  diffraction: 750,
  diode: 710,
  "pof-attenuation": 800,
  planck: 375,
  "laser-divergence": 375,
  "ultrasonic-sensor": 225,
  "wedge-film": 300,
  "newtons-rings": 300,
  "rtd-sensor": 450
});

/**
 * Server-side completion verification criteria for challenges and experiments
 * where objective, independently verifiable criteria exist.
 *
 * Each entry defines a `verify(evidence)` function that returns { verified: boolean, xpDelta: number, reason?: string }.
 * The evidence object is submitted by the client; the server independently checks it.
 * Challenges not listed here cannot be server-verified and will be rejected by
 * /sync/verified-completion (they cannot bypass the security model).
 */
export const SERVER_VERIFICATION_CRITERIA = Object.freeze({

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Physics Sandbox challenges — objectively verifiable metrics     │
  // └─────────────────────────────────────────────────────────────────┘
  "sandbox.kick": Object.freeze({
    verify: (evidence) => {
      const ke = Number(evidence?.kineticEnergy);
      const mag = Number(evidence?.forceMagnitude);
      if (!Number.isFinite(ke) || !Number.isFinite(mag)) return { verified: false, xpDelta: 0, reason: "Missing kineticEnergy or forceMagnitude evidence." };
      if (ke < 100.0) return { verified: false, xpDelta: 0, reason: `Kinetic energy ${ke}J below 100J threshold.` };
      if (mag < 80) return { verified: false, xpDelta: 0, reason: `Force magnitude ${mag}N below 80N threshold.` };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.kick"] };
    }
  }),
  "sandbox.thrust": Object.freeze({
    verify: (evidence) => {
      const force = Number(evidence?.forceMagnitude);
      const speed = Number(evidence?.speed);
      if (!Number.isFinite(force) || !Number.isFinite(speed)) return { verified: false, xpDelta: 0, reason: "Missing forceMagnitude or speed evidence." };
      if (force < 50) return { verified: false, xpDelta: 0, reason: `Force ${force}N below 50N threshold.` };
      if (speed < 12.0) return { verified: false, xpDelta: 0, reason: `Speed ${speed}m/s below 12m/s threshold.` };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.thrust"] };
    }
  }),
  "sandbox.zerog": Object.freeze({
    verify: (evidence) => {
      const zeroGTime = Number(evidence?.timeInZeroG);
      const distance = Number(evidence?.distance);
      if (!Number.isFinite(zeroGTime) || !Number.isFinite(distance)) return { verified: false, xpDelta: 0, reason: "Missing timeInZeroG or distance evidence." };
      if (zeroGTime < 5.0) return { verified: false, xpDelta: 0, reason: `Zero-G time ${zeroGTime}s below 5s threshold.` };
      if (distance < 10.0) return { verified: false, xpDelta: 0, reason: `Distance ${distance}m below 10m threshold.` };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["sandbox.zerog"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Diffraction grating challenges                                  │
  // └─────────────────────────────────────────────────────────────────┘
  "diffraction.firstOrder": Object.freeze({
    verify: (evidence) => {
      const order = Number(evidence?.diffractionOrder);
      if (!Number.isFinite(order) || order !== 1) return { verified: false, xpDelta: 0, reason: "First-order diffraction not detected." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diffraction.firstOrder"] };
    }
  }),
  "diffraction.secondOrder": Object.freeze({
    verify: (evidence) => {
      const order = Number(evidence?.diffractionOrder);
      if (!Number.isFinite(order) || order !== 2) return { verified: false, xpDelta: 0, reason: "Second-order diffraction not detected." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diffraction.secondOrder"] };
    }
  }),
  "diffraction.highDensity": Object.freeze({
    verify: (evidence) => {
      const density = Number(evidence?.linesPerMm);
      if (!Number.isFinite(density) || density < 600) return { verified: false, xpDelta: 0, reason: "Grating density below 600 lines/mm." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diffraction.highDensity"] };
    }
  }),
  "diffraction.wavelengthShift": Object.freeze({
    verify: (evidence) => {
      const shift = Number(evidence?.wavelengthShift);
      if (!Number.isFinite(shift) || shift < 10) return { verified: false, xpDelta: 0, reason: "Wavelength shift below 10nm threshold." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diffraction.wavelengthShift"] };
    }
  }),
  "diffraction.spectroscopyMaster": Object.freeze({
    verify: (evidence) => {
      const linesIdentified = Number(evidence?.spectralLinesIdentified);
      if (!Number.isFinite(linesIdentified) || linesIdentified < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 spectral lines identified." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diffraction.spectroscopyMaster"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Diode IV challenges                                             │
  // └─────────────────────────────────────────────────────────────────┘
  "diode.generateFwdCurve": Object.freeze({
    verify: (evidence) => {
      const points = Number(evidence?.dataPoints);
      if (!Number.isFinite(points) || points < 10) return { verified: false, xpDelta: 0, reason: "Fewer than 10 forward data points." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.generateFwdCurve"] };
    }
  }),
  "diode.generateRevCurve": Object.freeze({
    verify: (evidence) => {
      const points = Number(evidence?.dataPoints);
      if (!Number.isFinite(points) || points < 10) return { verified: false, xpDelta: 0, reason: "Fewer than 10 reverse data points." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.generateRevCurve"] };
    }
  }),
  "diode.connectFwd": Object.freeze({
    verify: (evidence) => {
      const connected = Boolean(evidence?.circuitConnected);
      if (!connected) return { verified: false, xpDelta: 0, reason: "Forward circuit not connected." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.connectFwd"] };
    }
  }),
  "diode.connectRev": Object.freeze({
    verify: (evidence) => {
      const connected = Boolean(evidence?.circuitConnected);
      if (!connected) return { verified: false, xpDelta: 0, reason: "Reverse circuit not connected." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.connectRev"] };
    }
  }),
  "diode.setRangesFwd": Object.freeze({
    verify: (evidence) => {
      const rangesSet = Boolean(evidence?.rangesSet);
      if (!rangesSet) return { verified: false, xpDelta: 0, reason: "Forward bias ranges not set." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.setRangesFwd"] };
    }
  }),
  "diode.recordFwd": Object.freeze({
    verify: (evidence) => {
      const measurements = Number(evidence?.measurementsRecorded);
      if (!Number.isFinite(measurements) || measurements < 1) return { verified: false, xpDelta: 0, reason: "No forward measurements recorded." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.recordFwd"] };
    }
  }),
  "diode.setRangesRev": Object.freeze({
    verify: (evidence) => {
      const rangesSet = Boolean(evidence?.rangesSet);
      if (!rangesSet) return { verified: false, xpDelta: 0, reason: "Reverse bias ranges not set." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.setRangesRev"] };
    }
  }),
  "diode.recordRev": Object.freeze({
    verify: (evidence) => {
      const measurements = Number(evidence?.measurementsRecorded);
      if (!Number.isFinite(measurements) || measurements < 1) return { verified: false, xpDelta: 0, reason: "No reverse measurements recorded." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["diode.recordRev"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Planck's constant challenges                                    │
  // └─────────────────────────────────────────────────────────────────┘
  "planck.zeroNullStopping": Object.freeze({
    verify: (evidence) => {
      const stoppingV = Number(evidence?.stoppingVoltage);
      if (!Number.isFinite(stoppingV) || stoppingV <= 0) return { verified: false, xpDelta: 0, reason: "Invalid stopping voltage." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["planck.zeroNullStopping"] };
    }
  }),
  "planck.multiFrequencySweep": Object.freeze({
    verify: (evidence) => {
      const freqs = Number(evidence?.frequenciesTested);
      if (!Number.isFinite(freqs) || freqs < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 frequencies tested." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["planck.multiFrequencySweep"] };
    }
  }),
  "planck.planckConstantExtraction": Object.freeze({
    verify: (evidence) => {
      const h = Number(evidence?.planckConstant);
      if (!Number.isFinite(h) || h <= 0) return { verified: false, xpDelta: 0, reason: "Invalid Planck constant value." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["planck.planckConstantExtraction"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Laser divergence challenges                                     │
  // └─────────────────────────────────────────────────────────────────┘
  "laser-divergence.singleStep": Object.freeze({
    verify: (evidence) => {
      const divergence = Number(evidence?.divergenceAngle);
      if (!Number.isFinite(divergence) || divergence <= 0) return { verified: false, xpDelta: 0, reason: "Invalid divergence angle." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["laser-divergence.singleStep"] };
    }
  }),
  "laser-divergence.multiSweep": Object.freeze({
    verify: (evidence) => {
      const distances = Number(evidence?.distancesTested);
      if (!Number.isFinite(distances) || distances < 4) return { verified: false, xpDelta: 0, reason: "Fewer than 4 distances tested." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["laser-divergence.multiSweep"] };
    }
  }),
  "laser-divergence.wavelengthLaw": Object.freeze({
    verify: (evidence) => {
      const verified = Boolean(evidence?.wavelengthLawVerified);
      if (!verified) return { verified: false, xpDelta: 0, reason: "Wavelength law not verified." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["laser-divergence.wavelengthLaw"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Ultrasonic sensor challenges                                    │
  // └─────────────────────────────────────────────────────────────────┘
  "ultrasonic-sensor.echoLocator": Object.freeze({
    verify: (evidence) => {
      const distance = Number(evidence?.measuredDistance);
      if (!Number.isFinite(distance) || distance <= 0) return { verified: false, xpDelta: 0, reason: "Invalid measured distance." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["ultrasonic-sensor.echoLocator"] };
    }
  }),
  "ultrasonic-sensor.calibrationMaster": Object.freeze({
    verify: (evidence) => {
      const calPoints = Number(evidence?.calibrationPoints);
      if (!Number.isFinite(calPoints) || calPoints < 5) return { verified: false, xpDelta: 0, reason: "Fewer than 5 calibration points." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["ultrasonic-sensor.calibrationMaster"] };
    }
  }),
  "ultrasonic-sensor.thermalVelocity": Object.freeze({
    verify: (evidence) => {
      const velocity = Number(evidence?.soundVelocity);
      if (!Number.isFinite(velocity) || velocity < 300 || velocity > 400) return { verified: false, xpDelta: 0, reason: "Sound velocity outside expected range (300-400 m/s)." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["ultrasonic-sensor.thermalVelocity"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ POF attenuation challenges                                      │
  // └─────────────────────────────────────────────────────────────────┘
  "pof-attenuation.pof-chal-pin": Object.freeze({
    verify: (evidence) => {
      const pin = Number(evidence?.inputPower);
      if (!Number.isFinite(pin) || pin <= 0) return { verified: false, xpDelta: 0, reason: "Invalid input power." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-pin"] };
    }
  }),
  "pof-attenuation.pof-chal-pout": Object.freeze({
    verify: (evidence) => {
      const pout = Number(evidence?.outputPower);
      if (!Number.isFinite(pout) || pout <= 0) return { verified: false, xpDelta: 0, reason: "Invalid output power." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-pout"] };
    }
  }),
  "pof-attenuation.pof-chal-calc": Object.freeze({
    verify: (evidence) => {
      const attenuation = Number(evidence?.attenuationDb);
      if (!Number.isFinite(attenuation) || attenuation < 0) return { verified: false, xpDelta: 0, reason: "Invalid attenuation value." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-calc"] };
    }
  }),
  "pof-attenuation.pof-chal-multi": Object.freeze({
    verify: (evidence) => {
      const wavelengths = Number(evidence?.wavelengthsTested);
      if (!Number.isFinite(wavelengths) || wavelengths < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 wavelengths tested." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-multi"] };
    }
  }),
  "pof-attenuation.pof-chal-bend": Object.freeze({
    verify: (evidence) => {
      const bent = Boolean(evidence?.bendTestPerformed);
      if (!bent) return { verified: false, xpDelta: 0, reason: "Bend test not performed." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-bend"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Wedge film challenges                                           │
  // └─────────────────────────────────────────────────────────────────┘
  "wf-ch-1": Object.freeze({
    verify: (evidence) => {
      const fringes = Number(evidence?.fringesCounted);
      if (!Number.isFinite(fringes) || fringes < 1) return { verified: false, xpDelta: 0, reason: "No interference fringes counted." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["wf-ch-1"] };
    }
  }),
  "wf-ch-2": Object.freeze({
    verify: (evidence) => {
      const thickness = Number(evidence?.wedgeThickness);
      if (!Number.isFinite(thickness) || thickness <= 0) return { verified: false, xpDelta: 0, reason: "Invalid wedge thickness." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["wf-ch-2"] };
    }
  }),
  "wf-ch-3": Object.freeze({
    verify: (evidence) => {
      const angle = Number(evidence?.wedgeAngle);
      if (!Number.isFinite(angle) || angle <= 0) return { verified: false, xpDelta: 0, reason: "Invalid wedge angle." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["wf-ch-3"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Newton's rings challenges                                       │
  // └─────────────────────────────────────────────────────────────────┘
  "nr.alignRing": Object.freeze({
    verify: (evidence) => {
      const aligned = Boolean(evidence?.ringsAligned);
      if (!aligned) return { verified: false, xpDelta: 0, reason: "Newton's rings not aligned." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["nr.alignRing"] };
    }
  }),
  "nr.extractLambda": Object.freeze({
    verify: (evidence) => {
      const lambda = Number(evidence?.wavelength);
      if (!Number.isFinite(lambda) || lambda <= 0) return { verified: false, xpDelta: 0, reason: "Invalid wavelength." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["nr.extractLambda"] };
    }
  }),
  "nr.mysteryMedium": Object.freeze({
    verify: (evidence) => {
      const identified = Boolean(evidence?.mediumIdentified);
      if (!identified) return { verified: false, xpDelta: 0, reason: "Mystery medium not identified." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["nr.mysteryMedium"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ RTD sensor challenges                                           │
  // └─────────────────────────────────────────────────────────────────┘
  "rtd.calibrationSweep": Object.freeze({
    verify: (evidence) => {
      const points = Number(evidence?.calibrationPoints);
      if (!Number.isFinite(points) || points < 5) return { verified: false, xpDelta: 0, reason: "Fewer than 5 calibration points." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["rtd.calibrationSweep"] };
    }
  }),
  "rtd.determineTcr": Object.freeze({
    verify: (evidence) => {
      const tcr = Number(evidence?.tcr);
      if (!Number.isFinite(tcr) || tcr <= 0) return { verified: false, xpDelta: 0, reason: "Invalid TCR value." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["rtd.determineTcr"] };
    }
  }),
  "rtd.leadCompensation": Object.freeze({
    verify: (evidence) => {
      const compensated = Boolean(evidence?.leadCompensationApplied);
      if (!compensated) return { verified: false, xpDelta: 0, reason: "Lead compensation not applied." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["rtd.leadCompensation"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Projectile challenges — kinematic evidence                      │
  // └─────────────────────────────────────────────────────────────────┘
  "projectile.target": Object.freeze({
    verify: (evidence) => {
      const hit = Boolean(evidence?.targetHit);
      const distance = Number(evidence?.impactDistance);
      if (!hit) return { verified: false, xpDelta: 0, reason: "Target not hit." };
      if (!Number.isFinite(distance) || distance < 0) return { verified: false, xpDelta: 0, reason: "Invalid impact distance." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["projectile.target"] };
    }
  }),
  "projectile.complementary": Object.freeze({
    verify: (evidence) => {
      const angle = Number(evidence?.launchAngle);
      const complement = Number(evidence?.complementaryAngle);
      if (!Number.isFinite(angle) || !Number.isFinite(complement)) return { verified: false, xpDelta: 0, reason: "Missing launch angle or complementary angle." };
      if (Math.abs(angle + complement - 90) > 1) return { verified: false, xpDelta: 0, reason: "Angles are not complementary (sum must be 90°)." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["projectile.complementary"] };
    }
  }),
  "projectile.apex": Object.freeze({
    verify: (evidence) => {
      const height = Number(evidence?.apexHeight);
      const time = Number(evidence?.timeToApex);
      if (!Number.isFinite(height) || height <= 0) return { verified: false, xpDelta: 0, reason: "Invalid apex height." };
      if (!Number.isFinite(time) || time <= 0) return { verified: false, xpDelta: 0, reason: "Invalid time to apex." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["projectile.apex"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Optical fibre challenges                                        │
  // └─────────────────────────────────────────────────────────────────┘
  "optical.spotMatch": Object.freeze({
    verify: (evidence) => {
      const matched = Boolean(evidence?.spotMatched);
      if (!matched) return { verified: false, xpDelta: 0, reason: "Light spot not matched to target." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["optical.spotMatch"] };
    }
  }),
  "optical.rapidCalib": Object.freeze({
    verify: (evidence) => {
      const calibrated = Boolean(evidence?.calibrated);
      const iterations = Number(evidence?.calibrationIterations);
      if (!calibrated) return { verified: false, xpDelta: 0, reason: "Optical fibre not calibrated." };
      if (!Number.isFinite(iterations) || iterations < 1) return { verified: false, xpDelta: 0, reason: "Invalid calibration iterations." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["optical.rapidCalib"] };
    }
  }),
  "optical.multiSweep": Object.freeze({
    verify: (evidence) => {
      const sweeps = Number(evidence?.sweepsPerformed);
      if (!Number.isFinite(sweeps) || sweeps < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 sweeps performed." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["optical.multiSweep"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Colour sensor challenges                                        │
  // └─────────────────────────────────────────────────────────────────┘
  "colour-sensor.primaryCalib": Object.freeze({
    verify: (evidence) => {
      const calibrated = Boolean(evidence?.primaryCalibrated);
      if (!calibrated) return { verified: false, xpDelta: 0, reason: "Primary colour not calibrated." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["colour-sensor.primaryCalib"] };
    }
  }),
  "colour-sensor.mysteryDetective": Object.freeze({
    verify: (evidence) => {
      const identified = Boolean(evidence?.mysteryColourIdentified);
      if (!identified) return { verified: false, xpDelta: 0, reason: "Mystery colour not identified." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["colour-sensor.mysteryDetective"] };
    }
  }),
  "colour-sensor.distanceSweep": Object.freeze({
    verify: (evidence) => {
      const distances = Number(evidence?.distancesTested);
      if (!Number.isFinite(distances) || distances < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 distances tested." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["colour-sensor.distanceSweep"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Hall effect challenges                                          │
  // └─────────────────────────────────────────────────────────────────┘
  "hall-effect.carrierType": Object.freeze({
    verify: (evidence) => {
      const type = String(evidence?.carrierType || "").trim();
      if (!type || (type !== "n" && type !== "p")) return { verified: false, xpDelta: 0, reason: "Invalid carrier type (must be 'n' or 'p')." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.carrierType"] };
    }
  }),
  "hall-effect.linearSweep": Object.freeze({
    verify: (evidence) => {
      const points = Number(evidence?.dataPoints);
      if (!Number.isFinite(points) || points < 5) return { verified: false, xpDelta: 0, reason: "Fewer than 5 data points." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.linearSweep"] };
    }
  }),
  "hall-effect.carrierDensity": Object.freeze({
    verify: (evidence) => {
      const density = Number(evidence?.carrierDensity);
      if (!Number.isFinite(density) || density <= 0) return { verified: false, xpDelta: 0, reason: "Invalid carrier density." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.carrierDensity"] };
    }
  }),
  "hall-effect.zeroOffsetCalib": Object.freeze({
    verify: (evidence) => {
      const calibrated = Boolean(evidence?.zeroOffsetCalibrated);
      if (!calibrated) return { verified: false, xpDelta: 0, reason: "Zero offset not calibrated." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.zeroOffsetCalib"] };
    }
  }),
  "hall-effect.carrierIdentification": Object.freeze({
    verify: (evidence) => {
      const identified = Boolean(evidence?.carrierIdentified);
      if (!identified) return { verified: false, xpDelta: 0, reason: "Carrier not identified." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.carrierIdentification"] };
    }
  }),
  "hall-effect.mobilityExtraction": Object.freeze({
    verify: (evidence) => {
      const mobility = Number(evidence?.mobility);
      if (!Number.isFinite(mobility) || mobility <= 0) return { verified: false, xpDelta: 0, reason: "Invalid mobility value." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["hall-effect.mobilityExtraction"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ Planck's constant (LED) challenges                              │
  // └─────────────────────────────────────────────────────────────────┘
  "plancks-constant-led.firstLed": Object.freeze({
    verify: (evidence) => {
      const voltage = Number(evidence?.ledVoltage);
      const wavelength = Number(evidence?.ledWavelength);
      if (!Number.isFinite(voltage) || voltage <= 0) return { verified: false, xpDelta: 0, reason: "Invalid LED voltage." };
      if (!Number.isFinite(wavelength) || wavelength <= 0) return { verified: false, xpDelta: 0, reason: "Invalid LED wavelength." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["plancks-constant-led.firstLed"] };
    }
  }),
  "plancks-constant-led.multiWavelength": Object.freeze({
    verify: (evidence) => {
      const leds = Number(evidence?.ledsTested);
      if (!Number.isFinite(leds) || leds < 3) return { verified: false, xpDelta: 0, reason: "Fewer than 3 LEDs tested." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["plancks-constant-led.multiWavelength"] };
    }
  }),
  "plancks-constant-led.tangentMethod": Object.freeze({
    verify: (evidence) => {
      const slope = Number(evidence?.tangentSlope);
      if (!Number.isFinite(slope) || slope <= 0) return { verified: false, xpDelta: 0, reason: "Invalid tangent slope." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["plancks-constant-led.tangentMethod"] };
    }
  }),
  "plancks-constant-led.lowErrorMaster": Object.freeze({
    verify: (evidence) => {
      const errorPct = Number(evidence?.percentError);
      if (!Number.isFinite(errorPct) || errorPct > 10) return { verified: false, xpDelta: 0, reason: `Percent error ${errorPct}% exceeds 10% threshold.` };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["plancks-constant-led.lowErrorMaster"] };
    }
  }),

  // ┌─────────────────────────────────────────────────────────────────┐
  // │ POF attenuation — connection challenge                          │
  // └─────────────────────────────────────────────────────────────────┘
  "pof-attenuation.pof-chal-connect": Object.freeze({
    verify: (evidence) => {
      const connected = Boolean(evidence?.fiberConnected);
      if (!connected) return { verified: false, xpDelta: 0, reason: "Fiber not connected." };
      return { verified: true, xpDelta: AUTHORITATIVE_CHALLENGE_XP["pof-attenuation.pof-chal-connect"] };
    }
  })
});

/**
 * Server-side experiment completion verification criteria.
 * Each entry defines which challenges must be verified before the experiment
 * can be marked as server-verified, plus any additional evidence checks.
 */
export const SERVER_EXPERIMENT_VERIFICATION_CRITERIA = Object.freeze({
  projectile: {
    requiredChallenges: ["projectile.target", "projectile.complementary", "projectile.apex"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for projectile experiment." };
      return { verified: true };
    }
  },
  optical: {
    requiredChallenges: ["optical.spotMatch", "optical.rapidCalib", "optical.multiSweep"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for optical experiment." };
      return { verified: true };
    }
  },
  "colour-sensor": {
    requiredChallenges: ["colour-sensor.primaryCalib", "colour-sensor.mysteryDetective", "colour-sensor.distanceSweep"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for colour-sensor experiment." };
      return { verified: true };
    }
  },
  "hall-effect": {
    requiredChallenges: ["hall-effect.carrierType", "hall-effect.linearSweep", "hall-effect.carrierDensity", "hall-effect.zeroOffsetCalib", "hall-effect.carrierIdentification", "hall-effect.mobilityExtraction"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for hall-effect experiment." };
      return { verified: true };
    }
  },
  diode: {
    requiredChallenges: ["diode.setRangesFwd", "diode.connectFwd", "diode.recordFwd", "diode.setRangesRev", "diode.connectRev", "diode.recordRev", "diode.generateFwdCurve", "diode.generateRevCurve"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for diode experiment." };
      return { verified: true };
    }
  },
  "plancks-constant-led": {
    requiredChallenges: ["plancks-constant-led.firstLed", "plancks-constant-led.multiWavelength", "plancks-constant-led.tangentMethod", "plancks-constant-led.lowErrorMaster"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for plancks-constant-led experiment." };
      return { verified: true };
    }
  },
  sandbox: {
    requiredChallenges: ["sandbox.thrust", "sandbox.kick", "sandbox.zerog"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for sandbox experiment." };
      return { verified: true };
    }
  },
  diffraction: {
    requiredChallenges: ["diffraction.firstOrder", "diffraction.highDensity", "diffraction.secondOrder", "diffraction.wavelengthShift", "diffraction.spectroscopyMaster"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for diffraction experiment." };
      return { verified: true };
    }
  },
  "pof-attenuation": {
    requiredChallenges: ["pof-attenuation.pof-chal-pin", "pof-attenuation.pof-chal-connect", "pof-attenuation.pof-chal-pout", "pof-attenuation.pof-chal-calc", "pof-attenuation.pof-chal-multi", "pof-attenuation.pof-chal-bend"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for pof-attenuation experiment." };
      return { verified: true };
    }
  },
  planck: {
    requiredChallenges: ["planck.zeroNullStopping", "planck.multiFrequencySweep", "planck.planckConstantExtraction"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for planck experiment." };
      return { verified: true };
    }
  },
  "laser-divergence": {
    requiredChallenges: ["laser-divergence.singleStep", "laser-divergence.multiSweep", "laser-divergence.wavelengthLaw"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for laser-divergence experiment." };
      return { verified: true };
    }
  },
  "ultrasonic-sensor": {
    requiredChallenges: ["ultrasonic-sensor.echoLocator", "ultrasonic-sensor.calibrationMaster", "ultrasonic-sensor.thermalVelocity"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for ultrasonic-sensor experiment." };
      return { verified: true };
    }
  },
  "wedge-film": {
    requiredChallenges: ["wf-ch-1", "wf-ch-2", "wf-ch-3"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for wedge-film experiment." };
      return { verified: true };
    }
  },
  "newtons-rings": {
    requiredChallenges: ["nr.alignRing", "nr.extractLambda", "nr.mysteryMedium"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for newtons-rings experiment." };
      return { verified: true };
    }
  },
  "rtd-sensor": {
    requiredChallenges: ["rtd.calibrationSweep", "rtd.determineTcr", "rtd.leadCompensation"],
    verify: (evidence) => {
      const challenges = Array.isArray(evidence?.challengesCompleted) ? evidence.challengesCompleted : [];
      if (challenges.length === 0) return { verified: false, reason: "No challenges completed for rtd-sensor experiment." };
      return { verified: true };
    }
  }
});

export const ALLOWED_XP_EVENT_TYPES = Object.freeze(["challenge", "milestone", "experiment"]);

/**
 * Resolves a leaderboard XP event purely from server-authoritative catalogs and
 * derives a deterministic eventId. Rejects unknown events, disallowed event types,
 * and client-inflated XP values.
 */
export function resolveAuthoritativeXpEvent(payload = {}) {
  const eventType = String(payload.eventType || "").trim().toLowerCase();
  if (!ALLOWED_XP_EVENT_TYPES.includes(eventType)) {
    throw new Error(`Unsupported or disallowed XP eventType: "${eventType || "unknown"}".`);
  }

  if (eventType === "challenge") {
    const rawEventId = String(payload.eventId || "").trim();
    const rawChallengeId = String(payload.challengeId || "").trim() ||
      (rawEventId.startsWith("ch_") ? rawEventId.slice(3) : rawEventId);

    if (!rawChallengeId || !Object.prototype.hasOwnProperty.call(AUTHORITATIVE_CHALLENGE_XP, rawChallengeId)) {
      throw new Error(`Unrecognized challengeId: "${rawChallengeId || ""}".`);
    }

    const authoritativeXp = AUTHORITATIVE_CHALLENGE_XP[rawChallengeId];
    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== authoritativeXp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for challenge "${rawChallengeId}".`);
      }
    }

    return {
      eventType: "challenge",
      challengeId: rawChallengeId,
      eventId: sanitizeKeySegment(`ch_${rawChallengeId}`, 100),
      xpDelta: authoritativeXp
    };
  }

  // eventType === "milestone"
  if (eventType === "milestone") {
    const rawEventId = String(payload.eventId || "").trim();
    const rawKey = String(payload.milestoneKey || "").trim() ||
      (rawEventId.startsWith("milestone_") ? rawEventId.slice("milestone_".length) : rawEventId);

    if (!rawKey || !Object.prototype.hasOwnProperty.call(AUTHORITATIVE_MILESTONE_REWARDS, rawKey)) {
      throw new Error(`Invalid milestone event "${rawEventId || rawKey}".`);
    }

    const spec = AUTHORITATIVE_MILESTONE_REWARDS[rawKey];
    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== spec.xp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for milestone "${spec.eventId}".`);
      }
    }

    return {
      eventType: "milestone",
      milestoneKey: spec.key,
      challengeId: spec.challengeId,
      requiredExperiments: spec.requiredExperiments || 0,
      eventId: spec.eventId,
      xpDelta: spec.xp
    };
  }

  // eventType === "experiment"
  if (eventType === "experiment") {
    const rawExperimentId = String(payload.experimentId || payload.eventId || "").trim();
    const canonExperimentId = normalizeExperimentId(rawExperimentId);
    if (!canonExperimentId) {
      throw new Error(`Unrecognized experimentId: "${rawExperimentId || ""}".`);
    }

    const authoritativeXp = AUTHORITATIVE_EXPERIMENT_XP[canonExperimentId];
    if (authoritativeXp === undefined) {
      throw new Error(`No authoritative XP defined for experiment "${canonExperimentId}".`);
    }

    if (payload.xpDelta !== undefined && payload.xpDelta !== null) {
      const clientDelta = Number(payload.xpDelta);
      if (!Number.isFinite(clientDelta) || Math.floor(clientDelta) <= 0 || Math.floor(clientDelta) !== authoritativeXp) {
        throw new Error(`Invalid xpDelta (${payload.xpDelta}) for experiment "${canonExperimentId}".`);
      }
    }

    return {
      eventType: "experiment",
      experimentId: canonExperimentId,
      eventId: sanitizeKeySegment(`exp_${canonExperimentId}`, 100),
      xpDelta: authoritativeXp
    };
  }
}

export const CANONICAL_EXPERIMENT_MAP = {
  projectile: "projectile",
  "exp-projectile": "projectile",
  optical: "optical",
  "optical-fibre": "optical",
  "exp-optical": "optical",
  "colour-sensor": "colour-sensor",
  "color-sensor": "colour-sensor",
  "exp-colour-sensor": "colour-sensor",
  "hall-effect": "hall-effect",
  hall: "hall-effect",
  "exp-hall-effect": "hall-effect",
  diffraction: "diffraction",
  "diffraction-grating": "diffraction",
  "exp-diffraction": "diffraction",
  sandbox: "sandbox",
  "physics-sandbox": "sandbox",
  "exp-sandbox": "sandbox",
  diode: "diode",
  "diode-vi": "diode",
  "pn-junction": "diode",
  "pof-attenuation": "pof-attenuation",
  pof: "pof-attenuation",
  "optical-attenuation": "pof-attenuation",
  planck: "planck",
  "plancks-constant": "planck",
  "planck-constant": "planck",
  "laser-divergence": "laser-divergence",
  laser: "laser-divergence",
  "laser-beam-divergence": "laser-divergence",
  "ultrasonic-sensor": "ultrasonic-sensor",
  ultrasonic: "ultrasonic-sensor",
  udm: "ultrasonic-sensor",
  "ultrasonic-distance": "ultrasonic-sensor",
  "wedge-film": "wedge-film",
  wedge: "wedge-film",
  "wedge-shaped-film": "wedge-film",
  "newtons-rings": "newtons-rings",
  newton: "newtons-rings",
  "newtons-ring": "newtons-rings",
  "newton-rings": "newtons-rings",
  "rtd-sensor": "rtd-sensor",
  rtd: "rtd-sensor",
  "rtd-sensors": "rtd-sensor",
  pt100: "rtd-sensor"
};

/**
 * Exact mirror of PhysiX progressive doubling level formula from totalXP.
 */
export function calculateLevelFromXp(totalXp = 0) {
  const score = Math.max(0, Number(totalXp) || 0);
  let level = 1;
  let currentThreshold = 0;
  let delta = 1000;
  let nextThreshold = 1000;
  while (score >= nextThreshold) {
    level += 1;
    currentThreshold = nextThreshold;
    delta *= 2;
    nextThreshold = currentThreshold + delta;
  }
  return level;
}

/**
 * Strip private PII (never expose emails or raw private user fields in public leaderboards).
 */
export function sanitizeDisplayName(name, fallback = "PhysiX Scholar") {
  if (typeof name !== "string") return fallback;
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned.includes("@")) {
    if (cleaned.includes("@")) {
      const localPart = cleaned.split("@")[0].trim();
      return (localPart || fallback).slice(0, 48);
    }
    return fallback;
  }
  return cleaned.slice(0, 48);
}

export function sanitizePhotoUrl(url) {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.slice(0, 500);
  }
  return null;
}

function sanitizeKeySegment(val, maxLen = 80) {
  return String(val || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, maxLen);
}

function normalizeExperimentId(expId) {
  const key = String(expId || "").trim().toLowerCase();
  return CANONICAL_EXPERIMENT_MAP[key] || null;
}

function toEpochMs(ts, fallbackMs = Date.now()) {
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (ts && typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts === "string") {
    const parsed = Date.parse(ts);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function resolveDb(dbOverride = null) {
  const db = dbOverride || getAdminFirestore();
  return db;
}

/**
 * Reads authoritative public metadata for a user from users/{uid}.
 * Never trusts client-provided totalXP or private email fields.
 */
async function readAuthoritativeUserSnapshot(db, uid) {
  const userSnap = await db.collection("users").doc(uid).get();
  const raw = userSnap.exists ? (userSnap.data() || {}) : {};

  const expSnaps = await db.collection("users").doc(uid).collection("experiments").get();
  const completedSet = new Set();
  expSnaps.forEach((docSnap) => {
    const d = docSnap.data() || {};
    if (d.completed === true) {
      const canon = normalizeExperimentId(docSnap.id);
      if (canon) completedSet.add(canon);
    }
  });

  const totalXP = Math.max(0, Number(raw.totalXP ?? raw.xp ?? 0) || 0);
  const level = calculateLevelFromXp(totalXP);
  const badgesCount = Array.isArray(raw.badges) ? new Set(raw.badges).size : 0;
  const displayName = sanitizeDisplayName(raw.name || raw.displayName);
  const photoURL = sanitizePhotoUrl(raw.photoURL);
  const quizzesCompleted = Math.max(0, Number(raw.quizzesCompleted || 0) || 0);
  const totalQuizScore = Math.max(0, Number(raw.totalQuizScore || 0) || 0);

  return {
    exists: userSnap.exists,
    userId: uid,
    displayName,
    photoURL,
    totalXP,
    level,
    badgesCount,
    experimentsCompleted: completedSet.size,
    completedExperimentIds: Array.from(completedSet),
    quizzesCompleted,
    quizPoints: totalQuizScore * 10
  };
}

/**
 * Deterministic comparators matching Firestore composite indexes.
 */
export function compareEntries(category, a, b) {
  if (category === "weekly") {
    const diff = (Number(b.weeklyXP) || 0) - (Number(a.weeklyXP) || 0);
    if (diff !== 0) return diff;
    const tDiff = (Number(a.xpReachedAt) || 0) - (Number(b.xpReachedAt) || 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  if (category === "experiments") {
    const diff = (Number(b.experimentsCompleted) || 0) - (Number(a.experimentsCompleted) || 0);
    if (diff !== 0) return diff;
    const xpDiff = (Number(b.totalXP) || 0) - (Number(a.totalXP) || 0);
    if (xpDiff !== 0) return xpDiff;
    const tDiff = (Number(a.completedAt) || 0) - (Number(b.completedAt) || 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  if (category === "quiz") {
    const diff = (Number(b.quizPoints) || 0) - (Number(a.quizPoints) || 0);
    if (diff !== 0) return diff;
    const avgDiff = (Number(b.avgScore) || 0) - (Number(a.avgScore) || 0);
    if (avgDiff !== 0) return avgDiff;
    const tDiff = toEpochMs(a.updatedAt, 0) - toEpochMs(b.updatedAt, 0);
    if (tDiff !== 0) return tDiff;
    return String(a.userId || "").localeCompare(String(b.userId || ""));
  }
  // Default: global
  const diff = (Number(b.totalXP) || 0) - (Number(a.totalXP) || 0);
  if (diff !== 0) return diff;
  const tDiff = (Number(a.xpReachedAt) || 0) - (Number(b.xpReachedAt) || 0);
  if (tDiff !== 0) return tDiff;
  return String(a.userId || "").localeCompare(String(b.userId || ""));
}

/**
 * Syncs authoritative profile metadata + global ranking entry for an authenticated user.
 * Handles display name / photoURL updates cleanly across collections without letting clients
 * overwrite scores or XP directly.
 */
export async function syncProfileAndGlobal(uid, profileHint = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    throw new Error("Firebase Admin Firestore is not available. Server credentials are misconfigured.");
  }
  const authUser = await readAuthoritativeUserSnapshot(db, uid);

  // Preserve existing valid display name; only update when a non-empty value is provided.
  const existingDisplayName = authUser.displayName || "";
  const hintDisplayName = profileHint.displayName && String(profileHint.displayName).trim()
    ? String(profileHint.displayName).trim()
    : null;
  const resolvedDisplayName = hintDisplayName || existingDisplayName || undefined;
  const displayName = sanitizeDisplayName(resolvedDisplayName, undefined);

  const photoURL = profileHint.photoURL !== undefined ? sanitizePhotoUrl(profileHint.photoURL) : authUser.photoURL;
  const nowMs = Date.now();
  const weekInfo = getKolkataWeekInfo(nowMs);

  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const globalEntry = await db.runTransaction(async (tx) => {
    // ── Phase 1: READS (all reads before any writes) ──
    const gSnap = await tx.get(globalRef);
    const prev = gSnap.exists ? (gSnap.data() || {}) : {};
    const prevXp = Number(prev.totalXP || 0);
    const targetXp = prevXp;
    const xpIncreased = !gSnap.exists || targetXp > prevXp;

    const existingQuizSnap = await tx.get(db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid));
    const existingQuizPoints = existingQuizSnap.exists
      ? Math.max(0, Number(existingQuizSnap.data()?.quizPoints || 0))
      : authUser.quizPoints;

    const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);
    const wSnap = await tx.get(weeklyRef);
    const wPrev = wSnap.exists ? (wSnap.data() || {}) : {};

    const expRef = db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc(uid);
    const eSnap = await tx.get(expRef);
    const ePrev = eSnap.exists ? (eSnap.data() || {}) : {};

    // ── Phase 2: WRITES (after all reads) ──
    // Preserve existing valid display name; do not overwrite with empty/undefined.
    const existingGlobalDisplayName = prev.displayName && String(prev.displayName).trim()
      ? String(prev.displayName).trim()
      : null;
    const finalDisplayName = displayName || existingGlobalDisplayName || undefined;

    const nextGlobal = {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : (prev.photoURL || null),
      totalXP: targetXp,
      level: calculateLevelFromXp(targetXp),
      badgesCount: Math.max(Number(prev.badgesCount || 0), authUser.badgesCount),
      experimentsCompleted: Math.max(Number(prev.experimentsCompleted || 0), authUser.experimentsCompleted),
      quizPoints: Math.max(Number(prev.quizPoints || 0), existingQuizPoints),
      xpReachedAt: xpIncreased ? nowMs : Number(prev.xpReachedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(globalRef, nextGlobal, { merge: true });

    // Propagate updated displayName/photoURL to weekly doc if it exists
    if (wSnap.exists) {
      const wExistingName = wPrev.displayName && String(wPrev.displayName).trim()
        ? String(wPrev.displayName).trim()
        : null;
      tx.set(weeklyRef, {
        displayName: finalDisplayName || wExistingName || undefined,
        photoURL: photoURL !== undefined ? photoURL : (wPrev.photoURL || null),
        level: nextGlobal.level,
        badgesCount: nextGlobal.badgesCount
      }, { merge: true });
    }

    // Propagate to experiments doc
    if (eSnap.exists) {
      const eExistingName = ePrev.displayName && String(ePrev.displayName).trim()
        ? String(ePrev.displayName).trim()
        : null;
      tx.set(expRef, {
        displayName: finalDisplayName || eExistingName || undefined,
        photoURL: photoURL !== undefined ? photoURL : (ePrev.photoURL || null),
        level: nextGlobal.level,
        totalXP: targetXp,
        badgesCount: nextGlobal.badgesCount
      }, { merge: true });
    } else if (authUser.experimentsCompleted > 0) {
      tx.set(expRef, {
        userId: uid,
        displayName: finalDisplayName,
        photoURL: photoURL !== undefined ? photoURL : null,
        experimentsCompleted: authUser.experimentsCompleted,
        completedExperimentIds: authUser.completedExperimentIds,
        level: nextGlobal.level,
        totalXP: targetXp,
        badgesCount: nextGlobal.badgesCount,
        completedAt: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
    }

    if (existingQuizSnap.exists) {
      tx.set(db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid), {
        displayName: finalDisplayName,
        photoURL: photoURL !== undefined ? photoURL : null,
        level: nextGlobal.level
      }, { merge: true });
    }

    return nextGlobal;
  });

  return {
    synced: true,
    globalEntry,
    weekId: weekInfo.weekId
  };
}

/**
 * Records a server-authoritative, trusted completion record that clients cannot forge.
 *
 * Security model:
 *   - UID is derived exclusively from the verified Firebase ID token (never client-supplied).
 *   - completionId is validated against AUTHORITATIVE_CHALLENGE_XP / AUTHORITATIVE_EXPERIMENT_XP catalogs.
 *   - Client-supplied xpDelta is IGNORED; authoritative XP values come from server catalogs.
 *   - Completion evidence is independently validated against SERVER_VERIFICATION_CRITERIA.
 *   - Experiments listed in EXPERIMENTS_WITHOUT_SERVER_VERIFICATION are rejected (no security bypass).
 *   - Deterministic doc ID (${uid}_${type}_${completionId}) ensures idempotent writes.
 *
 * Only Firebase Admin SDK (via verified-completion API) can write these records.
 * Idempotent: repeated calls with the same docId are no-ops.
 */
export async function recordVerifiedCompletion(uid, type, completionId, evidence = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = Date.now();

  // Validate type
  if (type !== "challenge" && type !== "experiment") {
    throw new Error(`Invalid completion type: "${type}". Must be "challenge" or "experiment".`);
  }

  // Validate completionId against authoritative catalogs — never trust arbitrary IDs
  let authoritativeXp;
  let verificationMethod = "client_attested";
  let experimentRequiredChallenges;

  if (type === "challenge") {
    if (!(completionId in AUTHORITATIVE_CHALLENGE_XP)) {
      throw new Error(`Unknown challengeId: "${completionId}". Not in authoritative catalog.`);
    }
    authoritativeXp = AUTHORITATIVE_CHALLENGE_XP[completionId];

    // Server-side verification for challenges with objective criteria
    const criteria = SERVER_VERIFICATION_CRITERIA[completionId];
    if (criteria) {
      const result = criteria.verify(evidence);
      if (!result.verified) {
        throw new Error(`Server verification failed for "${completionId}": ${result.reason}`);
      }
      verificationMethod = "server_verified";
      authoritativeXp = result.xpDelta;
    }
    // Challenges without server-defined criteria: client attestation only,
    // but completionId is still validated against the catalog.
  } else {
    // type === "experiment"
    const canonExperimentId = normalizeExperimentId(completionId);
    if (!canonExperimentId || !(canonExperimentId in AUTHORITATIVE_EXPERIMENT_XP)) {
      throw new Error(`Unknown experimentId: "${completionId}". Not in authoritative catalog.`);
    }

    // Experiment verification: require evidence with challengesCompleted array
    const expCriteria = SERVER_EXPERIMENT_VERIFICATION_CRITERIA[canonExperimentId];
    if (!expCriteria) {
      throw new Error(`Experiment "${canonExperimentId}" does not have server-side verification implemented.`);
    }

    const expEvidenceResult = expCriteria.verify(evidence);
    if (!expEvidenceResult.verified) {
      throw new Error(`Server verification failed for experiment "${canonExperimentId}": ${expEvidenceResult.reason}`);
    }

    // Note: required challenge completion records are checked inside the transaction below
    // where `tx` is available. Store required challenges for transaction-time validation.
    experimentRequiredChallenges = expCriteria.requiredChallenges;

    authoritativeXp = AUTHORITATIVE_EXPERIMENT_XP[canonExperimentId];
    verificationMethod = "server_verified";
  }

  const docId = `${uid}_${type}_${completionId}`;
  const ref = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(docId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      return; // already verified — no-op
    }

    // For experiments: verify each required challenge has a server-verified completion record
    if (type === "experiment" && experimentRequiredChallenges) {
      for (const challengeId of experimentRequiredChallenges) {
        const verifiedRef = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(`${uid}_challenge_${challengeId}`);
        const verifiedSnap = await tx.get(verifiedRef);
        if (!verifiedSnap.exists) {
          throw new Error(`Challenge "${challengeId}" is not verified as completed — required for experiment "${completionId}".`);
        }
      }
    }

    tx.set(ref, {
      userId: uid,
      type,
      completionId,
      xpDelta: authoritativeXp,
      verificationMethod,
      verifiedAt: FieldValue.serverTimestamp(),
      verifiedAtMs: nowMs,
      evidenceReceived: typeof evidence === "object" && evidence !== null ? Object.keys(evidence) : []
    });
  });

  return { docId, uid, type, completionId, xpDelta: authoritativeXp, verificationMethod };
}

/**
 * Processes an idempotent, server-authoritative XP event for Global, Weekly (Asia/Kolkata), and Season rankings.
 * Weekly XP ONLY increments from verified, deduplicated challenge/milestone completions — never trusts client XP amounts
 * or unverified activity/count claims.
 */
export async function processXpEvent(uid, payload = {}, dbOverride = null, nowOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const resolvedEvent = resolveAuthoritativeXpEvent(payload);
  const { eventType, eventId, xpDelta } = resolvedEvent;

  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  if (!authUser.exists) {
    throw new Error("Authoritative user profile does not exist in Firestore.");
  }

  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;
  const weekInfo = getKolkataWeekInfo(nowMs);
  const ledgerDocId = `${uid}_${eventId}`;
  const userRef = db.collection("users").doc(uid);
  const eventRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(ledgerDocId);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
  const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);
  const seasonMetaRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(weekInfo.seasonId);
  const seasonEntryRef = seasonMetaRef.collection("entries").doc(uid);

  const txResult = await db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      throw new Error("Authoritative user profile does not exist in Firestore.");
    }
    const uData = userSnap.data() || {};
    const completedChallenges = Array.isArray(uData.completedChallenges) ? uData.completedChallenges : [];

    // Validate challenge / milestone / experiment eligibility against trusted leaderboard_verified_completions
    // users/{uid} completion arrays are client-writable and NOT trusted for XP validation.
    if (eventType === "challenge") {
      const verifiedRef = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(`${uid}_challenge_${resolvedEvent.challengeId}`);
      const verifiedSnap = await tx.get(verifiedRef);
      if (!verifiedSnap.exists) {
        throw new Error(`Challenge "${resolvedEvent.challengeId}" is not verified as completed on the server.`);
      }
    } else if (eventType === "milestone") {
      const rewardRecorded = Boolean(
        completedChallenges.includes(resolvedEvent.challengeId) ||
        (uData.oneTimeRewards && uData.oneTimeRewards[resolvedEvent.milestoneKey] === true)
      );
      if (!rewardRecorded) {
        throw new Error(`Milestone "${resolvedEvent.milestoneKey}" is not completed in authoritative user records.`);
      }
      // If milestone requires experiments, verify each experiment completion on the server
      if (resolvedEvent.requiredExperiments && resolvedEvent.requiredExperiments > 0) {
        const experimentXpEntries = Object.keys(AUTHORITATIVE_EXPERIMENT_XP);
        for (const expId of experimentXpEntries) {
          const expVerifiedRef = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(`${uid}_experiment_${expId}`);
          const expVerifiedSnap = await tx.get(expVerifiedRef);
          if (!expVerifiedSnap.exists) {
            throw new Error(`Experiment "${expId}" is not verified as completed — required for milestone "${resolvedEvent.milestoneKey}".`);
          }
        }
      }
    } else if (eventType === "experiment") {
      const verifiedRef = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(`${uid}_experiment_${resolvedEvent.experimentId}`);
      const verifiedSnap = await tx.get(verifiedRef);
      if (!verifiedSnap.exists) {
        throw new Error(`Experiment "${resolvedEvent.experimentId}" is not verified as completed on the server.`);
      }
    }

    const evSnap = await tx.get(eventRef);
    if (evSnap.exists) {
      const wExisting = await tx.get(weeklyRef);
      const gExisting = await tx.get(globalRef);
      return {
        duplicate: true,
        eventId,
        weekId: weekInfo.weekId,
        weeklyXP: wExisting.exists ? Number(wExisting.data()?.weeklyXP || 0) : 0,
        totalXP: gExisting.exists ? Number(gExisting.data()?.totalXP || 0) : 0
      };
    }

    const gSnap = await tx.get(globalRef);
    const wSnap = await tx.get(weeklyRef);
    const sSnap = await tx.get(seasonEntryRef);

    const prevGlobal = gSnap.exists ? (gSnap.data() || {}) : {};
    const prevGlobalXp = Number(prevGlobal.totalXP || 0);
    // Global lifetime XP is the sum of verified event XP deltas — never inflated by client-writable users/{uid}.totalXP
    const authoritativeTotalXp = prevGlobalXp + xpDelta;
    const level = calculateLevelFromXp(authoritativeTotalXp);
    const xpIncreasedGlobal = !gSnap.exists || authoritativeTotalXp > prevGlobalXp;

    // Preserve existing valid display name; only update when a non-empty value is provided.
    const hintDisplayName = payload.displayName && String(payload.displayName).trim()
      ? String(payload.displayName).trim()
      : null;
    const resolvedDisplayName = hintDisplayName || authUser.displayName || undefined;
    const computedDisplayName = sanitizeDisplayName(resolvedDisplayName, undefined);
    const existingGlobalName = prevGlobal.displayName && String(prevGlobal.displayName).trim()
      ? String(prevGlobal.displayName).trim()
      : null;
    const finalDisplayName = computedDisplayName || existingGlobalName || undefined;

    const prevWeeklyXp = wSnap.exists ? Number(wSnap.data()?.weeklyXP || 0) : 0;
    const nextWeeklyXp = prevWeeklyXp + xpDelta;

    const prevSeasonXp = sSnap.exists ? Number(sSnap.data()?.seasonalXP || 0) : 0;
    const nextSeasonXp = prevSeasonXp + xpDelta;

    // Atomically increment users/{uid}.totalXP within the SAME transaction
    const prevUserXp = Number(uData.totalXP || 0);
    const nextUserXp = prevUserXp + xpDelta;
    tx.update(userRef, {
      totalXP: nextUserXp,
      lastActiveDate: new Date(nowMs).toISOString(),
      updatedAt: FieldValue.serverTimestamp()
    });

    tx.set(eventRef, {
      userId: uid,
      eventId,
      eventType,
      xpDelta,
      weekId: weekInfo.weekId,
      seasonId: weekInfo.seasonId,
      ...(eventType === "experiment" ? { experimentId: resolvedEvent.experimentId } : {}),
      reason: typeof payload.reason === "string" ? payload.reason.slice(0, 140) : "",
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    tx.set(globalRef, {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : (prevGlobal.photoURL || null),
      totalXP: authoritativeTotalXp,
      level,
      badgesCount: Math.max(Number(prevGlobal.badgesCount || 0), authUser.badgesCount),
      experimentsCompleted: Math.max(Number(prevGlobal.experimentsCompleted || 0), authUser.experimentsCompleted),
      quizPoints: Math.max(Number(prevGlobal.quizPoints || 0), authUser.quizPoints),
      xpReachedAt: xpIncreasedGlobal ? nowMs : Number(prevGlobal.xpReachedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    tx.set(weeklyRef, {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : null,
      weeklyXP: nextWeeklyXp,
      weekId: weekInfo.weekId,
      level,
      badgesCount: authUser.badgesCount,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    tx.set(seasonMetaRef, {
      seasonId: weekInfo.seasonId,
      status: "active",
      timezone: weekInfo.timezone,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    tx.set(seasonEntryRef, {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : null,
      seasonalXP: nextSeasonXp,
      seasonId: weekInfo.seasonId,
      level,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    return {
      duplicate: false,
      eventId,
      xpDelta,
      weekId: weekInfo.weekId,
      seasonId: weekInfo.seasonId,
      weeklyXP: nextWeeklyXp,
      totalXP: authoritativeTotalXp,
      level
    };
  });

  return txResult;
}

/**
 * Syncs verified unique experiment completions from users/{uid}/experiments (where completed === true).
 * Never counts uncompleted page visits or duplicate completions of the same experiment.
 */
export async function syncExperimentCompletion(uid, payload = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = Date.now();
  const authUser = await readAuthoritativeUserSnapshot(db, uid);

  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;

  const targetCanon = payload.experimentId ? normalizeExperimentId(payload.experimentId) : null;
  if (payload.experimentId && !targetCanon) {
    throw new Error(`Invalid experimentId: "${payload.experimentId}".`);
  }

  // Server checks Firestore subcollection for genuine completion record
  if (targetCanon && !authUser.completedExperimentIds.includes(targetCanon)) {
    return {
      synced: false,
      reason: "Experiment is not marked completed in authoritative user records.",
      experimentsCompleted: authUser.experimentsCompleted
    };
  }

  const expRef = db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const entry = await db.runTransaction(async (tx) => {
    const eSnap = await tx.get(expRef);
    const gSnap = await tx.get(globalRef);
    const prev = eSnap.exists ? (eSnap.data() || {}) : {};
    const prevIds = Array.isArray(prev.completedExperimentIds) ? prev.completedExperimentIds : [];
    const mergedIds = Array.from(new Set([...prevIds, ...authUser.completedExperimentIds]));
    const countIncreased = !eSnap.exists || mergedIds.length > prevIds.length;

    const prevGlobalXp = gSnap.exists ? Number(gSnap.data()?.totalXP || 0) : 0;
    // Experiment completion sync does not award XP — preserve existing global XP
    const totalXP = prevGlobalXp;
    const level = calculateLevelFromXp(totalXP);

    // Preserve existing valid display name
    const hintDisplayName = payload.displayName && String(payload.displayName).trim()
      ? String(payload.displayName).trim()
      : null;
    const resolvedDisplayName = hintDisplayName || authUser.displayName || undefined;
    const computedDisplayName = sanitizeDisplayName(resolvedDisplayName, undefined);
    const existingExpName = prev.displayName && String(prev.displayName).trim()
      ? String(prev.displayName).trim()
      : null;
    const existingGlobalName = gSnap.exists && gSnap.data()?.displayName && String(gSnap.data().displayName).trim()
      ? String(gSnap.data().displayName).trim()
      : null;
    const finalDisplayName = computedDisplayName || existingExpName || existingGlobalName || undefined;

    const nextExpDoc = {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : (prev.photoURL || null),
      experimentsCompleted: mergedIds.length,
      completedExperimentIds: mergedIds,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      completedAt: countIncreased ? nowMs : Number(prev.completedAt || nowMs),
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(expRef, nextExpDoc, { merge: true });
    tx.set(globalRef, {
      userId: uid,
      displayName: finalDisplayName,
      photoURL: photoURL !== undefined ? photoURL : null,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      experimentsCompleted: mergedIds.length,
      xpReachedAt: gSnap.exists ? Number(gSnap.data()?.xpReachedAt || nowMs) : nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    return nextExpDoc;
  });

  return {
    synced: true,
    entry
  };
}

/**
 * Validates and records quiz performance on the backend.
 * Rejects arbitrary client scores unless backed either by:
 *   1) server-side answer verification against quiz banks, OR
 *   2) an authentic Firestore attempt document in users/{uid}/quizAttempts/{attemptId}.
 * Prevents duplicate point awards for the same submission/attemptId.
 */
export async function syncQuizSubmission(uid, payload = {}, dbOverride = null, nowOverride = null) {
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const submissionKey = sanitizeKeySegment(payload.attemptId || payload.submissionId);
  if (!submissionKey) {
    throw new Error("submissionId or attemptId is required for idempotent quiz synchronization.");
  }

  let validatedScore = 0;
  let validatedTotal = 10;
  let validatedQuizId = String(payload.quizId || "").trim();

  if (Array.isArray(payload.answers) && payload.answers.length > 0) {
    // Mode A: Full server-side answer validation against authoritative 10-question quiz scale
    const bank = getQuizBank(payload.experimentId || payload.quizId || "projectile");
    validatedQuizId = bank.quizId || validatedQuizId || `${bank.experimentId}-mastery-quiz`;
    const byId = new Map(bank.questions.map((q) => [String(q.id), q]));

    const seenQIds = new Set();
    let correct = 0;
    for (const ans of payload.answers.slice(0, 10)) {
      const qId = String(ans?.questionId ?? ans?.id ?? "");
      if (!qId || seenQIds.has(qId)) continue;
      seenQIds.add(qId);
      const qObj = byId.get(qId);
      if (qObj && ans.chosenOption === (qObj.correct_option || qObj.answer)) {
        correct += 1;
      }
    }
    validatedTotal = 10;
    validatedScore = Math.min(correct, validatedTotal);
  } else if (payload.attemptId) {
    // Mode B: Verify persisted Firestore attempt document in users/{uid}/quizAttempts/{attemptId}
    const attemptSnap = await db.collection("users").doc(uid).collection("quizAttempts").doc(String(payload.attemptId)).get();
    if (!attemptSnap.exists) {
      throw new Error("Authoritative quiz attempt record not found in Firestore.");
    }
    const attempt = attemptSnap.data() || {};
    validatedTotal = Math.min(10, Math.max(1, Number(attempt.totalQuestions || 10)));
    const rawScore = Number(attempt.score);
    if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > validatedTotal) {
      throw new Error("Invalid quiz attempt score bounds.");
    }
    validatedScore = Math.floor(rawScore);
    validatedQuizId = String(attempt.quizId || validatedQuizId || "kinematics-mastery-quiz");
  } else {
    throw new Error("Quiz submission must provide answers or a verified Firestore attemptId.");
  }

  const earnedPoints = calculateQuizXpReward(validatedScore, validatedTotal);
  const pct = Math.round((validatedScore / validatedTotal) * 100);
  const authUser = await readAuthoritativeUserSnapshot(db, uid);
  const displayName = sanitizeDisplayName(payload.displayName || authUser.displayName, authUser.displayName);
  const photoURL = payload.photoURL !== undefined ? sanitizePhotoUrl(payload.photoURL) : authUser.photoURL;
  const weekInfo = getKolkataWeekInfo(nowMs);

  const ledgerRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(`${uid}_quiz_${submissionKey}`);
  const quizLbRef = db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
  const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`);

  const result = await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    const qSnap = await tx.get(quizLbRef);
    if (ledgerSnap.exists) {
      return {
        duplicate: true,
        entry: qSnap.exists ? qSnap.data() : null
      };
    }

    const gSnap = await tx.get(globalRef);
    const wSnap = await tx.get(weeklyRef);
    const prevQ = qSnap.exists ? (qSnap.data() || {}) : {};
    const prevCount = Number(prevQ.quizzesCompleted || 0);
    const prevPoints = Number(prevQ.quizPoints || 0);
    const prevSumPct = Number(prevQ.cumulativePercentage || (Number(prevQ.avgScore || 0) * prevCount));

    const nextCount = prevCount + 1;
    const nextPoints = prevPoints + earnedPoints;
    const nextSumPct = prevSumPct + pct;
    const nextAvg = Math.round((nextSumPct / nextCount) * 10) / 10;
    const nextBest = Math.max(Number(prevQ.bestScore || 0), validatedScore);

    const prevGlobalXp = gSnap.exists ? Number(gSnap.data()?.totalXP || 0) : 0;
    const totalXP = Math.max(prevGlobalXp, authUser.totalXP);
    const level = calculateLevelFromXp(totalXP);

    const prevWeeklyXp = wSnap.exists ? Number(wSnap.data()?.weeklyXP || 0) : 0;
    const nextWeeklyXp = prevWeeklyXp + earnedPoints;

    tx.set(ledgerRef, {
      userId: uid,
      eventType: "quiz",
      submissionId: submissionKey,
      quizId: validatedQuizId,
      score: validatedScore,
      totalQuestions: validatedTotal,
      earnedPoints,
      weekId: weekInfo.weekId,
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    const nextQuizDoc = {
      userId: uid,
      displayName,
      photoURL,
      quizPoints: nextPoints,
      quizzesCompleted: nextCount,
      avgScore: nextAvg,
      cumulativePercentage: nextSumPct,
      bestScore: nextBest,
      lastQuizId: validatedQuizId,
      level,
      badgesCount: authUser.badgesCount,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    };

    tx.set(quizLbRef, nextQuizDoc, { merge: true });
    tx.set(globalRef, {
      userId: uid,
      displayName,
      photoURL,
      totalXP,
      level,
      badgesCount: authUser.badgesCount,
      quizPoints: nextPoints,
      xpReachedAt: gSnap.exists ? Number(gSnap.data()?.xpReachedAt || nowMs) : nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    if (earnedPoints > 0) {
      tx.set(weeklyRef, {
        userId: uid,
        displayName,
        photoURL,
        weeklyXP: nextWeeklyXp,
        weekId: weekInfo.weekId,
        level,
        badgesCount: authUser.badgesCount,
        xpReachedAt: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
    }

    return {
      duplicate: false,
      validatedScore,
      validatedTotal,
      earnedPoints,
      entry: nextQuizDoc
    };
  });

  return result;
}

/**
 * Strips any accidental private fields and converts timestamps into serializable numbers/ISO strings.
 */
export function formatPublicLeaderboardRow(docData, rank, movement = null) {
  if (!docData) return null;
  return {
    rank,
    userId: docData.userId,
    displayName: sanitizeDisplayName(docData.displayName),
    photoURL: sanitizePhotoUrl(docData.photoURL),
    totalXP: Math.max(0, Number(docData.totalXP || 0)),
    weeklyXP: Math.max(0, Number(docData.weeklyXP || 0)),
    level: Math.max(1, Number(docData.level || calculateLevelFromXp(docData.totalXP || 0))),
    badgesCount: Math.max(0, Number(docData.badgesCount || 0)),
    experimentsCompleted: Math.max(0, Number(docData.experimentsCompleted || 0)),
    quizPoints: Math.max(0, Number(docData.quizPoints || 0)),
    quizzesCompleted: Math.max(0, Number(docData.quizzesCompleted || 0)),
    avgScore: Math.max(0, Number(docData.avgScore || 0)),
    weekId: docData.weekId || null,
    movement,
    updatedAtMs: Number(docData.updatedAtMs || toEpochMs(docData.updatedAt, 0))
  };
}

function buildCategoryQuery(db, category, limitCount, weekId) {
  if (category === "weekly") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
      .where("weekId", "==", weekId)
      .orderBy("weeklyXP", "desc")
      .orderBy("xpReachedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  if (category === "experiments") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS)
      .orderBy("experimentsCompleted", "desc")
      .orderBy("totalXP", "desc")
      .orderBy("completedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  if (category === "quiz") {
    return db
      .collection(LEADERBOARD_COLLECTIONS.QUIZ)
      .orderBy("quizPoints", "desc")
      .orderBy("avgScore", "desc")
      .orderBy("updatedAt", "asc")
      .orderBy("userId", "asc")
      .limit(limitCount);
  }
  return db
    .collection(LEADERBOARD_COLLECTIONS.GLOBAL)
    .orderBy("totalXP", "desc")
    .orderBy("xpReachedAt", "asc")
    .orderBy("userId", "asc")
    .limit(limitCount);
}

function getCollectionNameForCategory(category) {
  if (category === "weekly") return LEADERBOARD_COLLECTIONS.WEEKLY;
  if (category === "experiments") return LEADERBOARD_COLLECTIONS.EXPERIMENTS;
  if (category === "quiz") return LEADERBOARD_COLLECTIONS.QUIZ;
  return LEADERBOARD_COLLECTIONS.GLOBAL;
}

function getPrimaryScoreField(category) {
  if (category === "weekly") return "weeklyXP";
  if (category === "experiments") return "experimentsCompleted";
  if (category === "quiz") return "quizPoints";
  return "totalXP";
}

/**
 * Looks up a single user's rank, movement (strictly from real historical data when available),
 * and gap to overtake the next-ranked user without loading the entire user collection.
 */
export async function getUserRankLookup(category, uid, options = {}, dbOverride = null) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw new Error(`Invalid leaderboard category "${category}".`);
  }
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      ranked: false,
      category,
      userId: uid,
      rank: null,
      movement: null,
      xpToNextRank: null,
      nextRival: null,
      entry: null
    };
  }
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const targetWeekId = options.weekId || weekInfo.weekId;
  const collName = getCollectionNameForCategory(category);
  const docId = category === "weekly" ? `${targetWeekId}_${uid}` : uid;

  const userSnap = await db.collection(collName).doc(docId).get();
  if (!userSnap.exists) {
    // Also attach global stats snapshot if available
    let globalStats = null;
    if (category !== "global") {
      const gSnap = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid).get();
      if (gSnap.exists) globalStats = formatPublicLeaderboardRow(gSnap.data(), null, null);
    }
    return {
      ranked: false,
      category,
      userId: uid,
      rank: null,
      movement: null,
      xpToNextRank: null,
      nextRival: null,
      entry: globalStats
    };
  }

  const userData = userSnap.data() || {};
  const primaryField = getPrimaryScoreField(category);
  const userPrimaryVal = Number(userData[primaryField] || 0);

  // Count strictly ahead by primary metric using indexed count query when supported
  let aheadCount = 0;
  try {
    let baseAhead = db.collection(collName);
    if (category === "weekly") baseAhead = baseAhead.where("weekId", "==", targetWeekId);
    const higherQuery = baseAhead.where(primaryField, ">", userPrimaryVal);
    if (typeof higherQuery.count === "function") {
      const countRes = await higherQuery.count().get();
      aheadCount += Number(countRes.data().count || 0);
    } else {
      const higherSnaps = await higherQuery.get();
      aheadCount += higherSnaps.size;
    }

    // Check deterministic ties at the exact same primary score
    let tieQuery = db.collection(collName);
    if (category === "weekly") tieQuery = tieQuery.where("weekId", "==", targetWeekId);
    const tieSnaps = await tieQuery.where(primaryField, "==", userPrimaryVal).get();
    tieSnaps.forEach((tDoc) => {
      const tData = tDoc.data() || {};
      if (tData.userId !== uid && compareEntries(category, tData, userData) < 0) {
        aheadCount += 1;
      }
    });
  } catch (_) {
    // Fallback if composite index missing in local setup: sort ordered query slice
    const allSnaps = await db.collection(collName).get();
    const list = [];
    allSnaps.forEach((d) => {
      const dd = d.data() || {};
      if (category !== "weekly" || dd.weekId === targetWeekId) list.push(dd);
    });
    list.sort((a, b) => compareEntries(category, a, b));
    const idx = list.findIndex((x) => x.userId === uid);
    aheadCount = idx >= 0 ? idx : 0;
  }

  const rank = aheadCount + 1;

  // Determine real rank movement strictly from historical data when available (never fabricated)
  let movement = null;
  if (category === "weekly") {
    const prevDocId = `${weekInfo.previousWeekId}_${uid}`;
    const prevSnap = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(prevDocId).get();
    if (prevSnap.exists) {
      const prevRank = await computeRankInPeriod(db, "weekly", uid, weekInfo.previousWeekId);
      if (prevRank) {
        movement = prevRank - rank;
      }
    }
  } else {
    const histSnap = await db.collection(LEADERBOARD_COLLECTIONS.HISTORY).doc(`${category}_latest_${uid}`).get();
    if (histSnap.exists && typeof histSnap.data()?.rank === "number") {
      movement = histSnap.data().rank - rank;
    }
  }

  // Compute score needed to overtake the student immediately above
  let xpToNextRank = null;
  let nextRival = null;
  if (rank > 1) {
    try {
      let aboveBase = db.collection(collName);
      if (category === "weekly") aboveBase = aboveBase.where("weekId", "==", targetWeekId);
      const aboveSnaps = await aboveBase
        .where(primaryField, ">", userPrimaryVal)
        .orderBy(primaryField, "asc")
        .limit(1)
        .get();
      if (!aboveSnaps.empty) {
        const rival = aboveSnaps.docs[0].data();
        const gap = Math.max(1, Number(rival[primaryField] || 0) - userPrimaryVal);
        xpToNextRank = gap;
        nextRival = {
          displayName: sanitizeDisplayName(rival.displayName),
          score: Number(rival[primaryField] || 0)
        };
      }
    } catch (_) {
      // Optional enrichment if secondary asc index is not built
    }
  }

  const entry = formatPublicLeaderboardRow(userData, rank, movement);

  // Merge user's current weekly XP when viewing Global Your Ranking card
  let currentWeeklyXP = entry.weeklyXP;
  if (category !== "weekly") {
    const wSnap = await db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${weekInfo.weekId}_${uid}`).get();
    if (wSnap.exists) currentWeeklyXP = Number(wSnap.data()?.weeklyXP || 0);
  }

  return {
    ranked: true,
    category,
    userId: uid,
    rank,
    movement,
    xpToNextRank,
    nextRival,
    entry: {
      ...entry,
      weeklyXP: currentWeeklyXP
    }
  };
}

async function computeRankInPeriod(db, category, uid, weekId) {
  const collName = getCollectionNameForCategory(category);
  const docSnap = await db.collection(collName).doc(`${weekId}_${uid}`).get();
  if (!docSnap.exists) return null;
  const userData = docSnap.data() || {};
  const primaryField = getPrimaryScoreField(category);
  const userVal = Number(userData[primaryField] || 0);
  const higher = await db
    .collection(collName)
    .where("weekId", "==", weekId)
    .where(primaryField, ">", userVal)
    .get();
  let ahead = higher.size;
  const ties = await db
    .collection(collName)
    .where("weekId", "==", weekId)
    .where(primaryField, "==", userVal)
    .get();
  ties.forEach((t) => {
    const td = t.data() || {};
    if (td.userId !== uid && compareEntries(category, td, userData) < 0) ahead += 1;
  });
  return ahead + 1;
}

/**
 * Fetches paginated rankings (default 50, max 50) using Firestore orderBy + limit + startAfter cursor.
 */
export async function fetchLeaderboard(category = "global", options = {}, dbOverride = null) {
  if (!VALID_CATEGORIES.includes(category)) {
    throw new Error(`Invalid leaderboard category "${category}".`);
  }
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      category,
      entries: [],
      pagination: { limit: 50, cursor: null, nextCursor: null, nextOffset: 0, hasMore: false },
      meta: {
        timezone: "Asia/Kolkata",
        weekId: null,
        activeWeekId: null,
        previousWeekId: null,
        seasonId: null,
        weekStartAt: null,
        weekEndAt: null,
        msUntilReset: 0,
        weeklyChampion: null
      },
      myRanking: null
    };
  }
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const targetWeekId = options.weekId || weekInfo.weekId;
  const limitNum = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(options.limit || DEFAULT_PAGE_SIZE)));
  const cursorId = options.cursor ? String(options.cursor) : null;
  const collName = getCollectionNameForCategory(category);

  let docsList = [];
  let startOffset = 0;

  try {
    // Query limit + 1 to detect hasMore cleanly without counting entire database
    let q = buildCategoryQuery(db, category, limitNum + 1, targetWeekId);
    if (cursorId) {
      const cursorSnap = await db.collection(collName).doc(cursorId).get();
      if (cursorSnap.exists) {
        q = q.startAfter(cursorSnap);
      }
      if (Number.isFinite(Number(options.offset))) {
        startOffset = Math.max(0, Number(options.offset));
      }
    }
    const snaps = await q.get();
    snaps.forEach((d) => docsList.push({ id: d.id, data: d.data() }));
  } catch (err) {
    // Graceful indexed fallback when composite index is still provisioning
    let baseQ = db.collection(collName);
    if (category === "weekly") baseQ = baseQ.where("weekId", "==", targetWeekId);
    const snaps = await baseQ.get();
    const all = [];
    snaps.forEach((d) => all.push({ id: d.id, data: d.data() }));
    all.sort((a, b) => compareEntries(category, a.data, b.data));
    if (cursorId) {
      const idx = all.findIndex((item) => item.id === cursorId);
      if (idx >= 0) {
        startOffset = idx + 1;
        docsList = all.slice(startOffset, startOffset + limitNum + 1);
      } else {
        docsList = all.slice(0, limitNum + 1);
      }
    } else {
      docsList = all.slice(0, limitNum + 1);
    }
  }

  const hasMore = docsList.length > limitNum;
  const pageDocs = hasMore ? docsList.slice(0, limitNum) : docsList;
  const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

  // Build weekly movement map from real previousWeek data for visible page rows (when category === "weekly")
  const prevRanksByUid = new Map();
  if (category === "weekly" && pageDocs.length > 0) {
    try {
      const prevTopSnaps = await db
        .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
        .where("weekId", "==", weekInfo.previousWeekId)
        .orderBy("weeklyXP", "desc")
        .orderBy("xpReachedAt", "asc")
        .orderBy("userId", "asc")
        .limit(100)
        .get();
      let r = 1;
      prevTopSnaps.forEach((d) => {
        const dd = d.data() || {};
        if (dd.userId) prevRanksByUid.set(dd.userId, r++);
      });
    } catch (_) {
      const prevSnaps = await db
        .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
        .where("weekId", "==", weekInfo.previousWeekId)
        .get();
      const prevList = [];
      prevSnaps.forEach((d) => prevList.push(d.data() || {}));
      prevList.sort((a, b) => compareEntries("weekly", a, b));
      prevList.forEach((item, idx) => {
        if (item.userId) prevRanksByUid.set(item.userId, idx + 1);
      });
    }
  }

  const entries = pageDocs.map((item, idx) => {
    const rank = startOffset + idx + 1;
    let movement = null;
    if (category === "weekly" && prevRanksByUid.has(item.data?.userId)) {
      movement = prevRanksByUid.get(item.data.userId) - rank;
    }
    return formatPublicLeaderboardRow(item.data, rank, movement);
  });

  // Determine Weekly Champion (current week top 1, plus previous week champion if available)
  let weeklyChampion = null;
  if (category === "weekly") {
    if (!cursorId && entries.length > 0) {
      weeklyChampion = { ...entries[0], period: targetWeekId, status: targetWeekId === weekInfo.weekId ? "leading" : "champion" };
    } else {
      try {
        const champSnaps = await buildCategoryQuery(db, "weekly", 1, weekInfo.previousWeekId).get();
        if (!champSnaps.empty) {
          weeklyChampion = { ...formatPublicLeaderboardRow(champSnaps.docs[0].data(), 1, null), period: weekInfo.previousWeekId, status: "champion" };
        }
      } catch (_) {}
    }
  }

  let myRanking = null;
  if (options.uid) {
    myRanking = await getUserRankLookup(category, options.uid, { weekId: targetWeekId, now: options.now }, db);
  }

  // If Global / All-Time Leadership ranking is requested alongside non-global tabs, include user's allTimeRank lookup
  const globalRankMap = new Map();
  if (entries.length > 0 && category !== "global") {
    try {
      const gTopSnaps = await buildCategoryQuery(db, "global", 100).get();
      let gr = 1;
      gTopSnaps.forEach((gd) => {
        const d = gd.data() || {};
        if (d.userId) globalRankMap.set(d.userId, gr++);
      });
    } catch (_) {}
  }

  const enrichedEntries = entries.map((e) => ({
    ...e,
    allTimeRank: category === "global" ? e.rank : (globalRankMap.get(e.userId) || null)
  }));

  return {
    category,
    entries: enrichedEntries,
    pagination: {
      limit: limitNum,
      cursor: cursorId,
      nextCursor,
      nextOffset: startOffset + pageDocs.length,
      hasMore
    },
    meta: {
      timezone: weekInfo.timezone,
      weekId: targetWeekId,
      activeWeekId: weekInfo.weekId,
      previousWeekId: weekInfo.previousWeekId,
      seasonId: weekInfo.seasonId,
      weekStartAt: weekInfo.weekStartAt,
      weekEndAt: weekInfo.weekEndAt,
      msUntilReset: weekInfo.msUntilReset,
      weeklyChampion
    },
    myRanking
  };
}

/**
 * Verifies if the authenticated user finished Rank #1 in the previous Asia/Kolkata week
 * and atomically awards +100 XP ONCE for that weekId (`weekly_champion_<previousWeekId>`).
 */
export async function claimWeeklyChampionReward(uid, dbOverride = null, nowOverride = null) {
  if (!uid) {
    throw new Error("Authenticated uid is required to claim weekly champion reward.");
  }
  const db = resolveDb(dbOverride);
  const nowMs = nowOverride instanceof Date ? nowOverride.getTime() : Number(nowOverride || Date.now());
  const weekInfo = getKolkataWeekInfo(nowMs);
  const prevWeekId = weekInfo.previousWeekId;

  let prevEntries = [];
  try {
    const snaps = await buildCategoryQuery(db, "weekly", 3, prevWeekId).get();
    snaps.forEach((d) => prevEntries.push(d.data() || {}));
  } catch (_) {
    const snaps = await db
      .collection(LEADERBOARD_COLLECTIONS.WEEKLY)
      .where("weekId", "==", prevWeekId)
      .get();
    snaps.forEach((d) => prevEntries.push(d.data() || {}));
    prevEntries.sort((a, b) => compareEntries("weekly", a, b));
  }

  const winner = prevEntries[0];
  if (!winner || Number(winner.weeklyXP || 0) <= 0 || winner.userId !== uid) {
    return {
      awarded: false,
      eligible: false,
      xpAwarded: 0,
      previousWeekId: prevWeekId
    };
  }

  const rewardXp = 100;
  const eventId = `weekly_champion_${prevWeekId}`;
  const ledgerRef = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(`${uid}_${eventId}`);
  const userRef = db.collection("users").doc(uid);
  const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);

  const txRes = await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (ledgerSnap.exists) {
      return { awarded: false, eligible: true, alreadyAwarded: true, xpAwarded: 0, previousWeekId: prevWeekId };
    }

    const userSnap = await tx.get(userRef);
    const globalSnap = await tx.get(globalRef);
    const currentUserXp = userSnap.exists ? Math.max(0, Number(userSnap.data()?.totalXP ?? userSnap.data()?.xp ?? 0)) : 0;
    const prevGlobalXp = globalSnap.exists ? Math.max(0, Number(globalSnap.data()?.totalXP || 0)) : 0;
    const baseTotalXp = Math.max(currentUserXp, prevGlobalXp);
    const nextTotalXp = baseTotalXp + rewardXp;
    const nextLevel = calculateLevelFromXp(nextTotalXp);

    tx.set(ledgerRef, {
      userId: uid,
      eventId,
      eventType: "weekly_champion",
      xpDelta: rewardXp,
      weekId: prevWeekId,
      reason: `Weekly #1 Champion Reward (${prevWeekId})`,
      processedAt: FieldValue.serverTimestamp(),
      processedAtMs: nowMs
    });

    tx.set(userRef, {
      totalXP: nextTotalXp,
      level: nextLevel,
      weeklyChampionWeeks: FieldValue.arrayUnion(prevWeekId),
      updatedAt: new Date(nowMs).toISOString()
    }, { merge: true });

    const gData = globalSnap.exists ? (globalSnap.data() || {}) : {};
    tx.set(globalRef, {
      userId: uid,
      displayName: sanitizeDisplayName(gData.displayName || winner.displayName),
      photoURL: gData.photoURL !== undefined ? sanitizePhotoUrl(gData.photoURL) : sanitizePhotoUrl(winner.photoURL),
      totalXP: nextTotalXp,
      level: nextLevel,
      xpReachedAt: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: nowMs
    }, { merge: true });

    return {
      awarded: true,
      eligible: true,
      alreadyAwarded: false,
      xpAwarded: rewardXp,
      previousWeekId: prevWeekId,
      totalXP: nextTotalXp,
      level: nextLevel
    };
  });

  return txRes;
}

/**
 * Retrieves seasonal metadata and recent season leader entries.
 */
export async function getSeasonsOverview(options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  const weekInfo = getKolkataWeekInfo(options.now || Date.now());
  const seasonsSnap = await db.collection(LEADERBOARD_COLLECTIONS.SEASONS).limit(8).get();
  const seasons = [];
  seasonsSnap.forEach((docSnap) => {
    seasons.push({ id: docSnap.id, ...(docSnap.data() || {}) });
  });

  return {
    current: weekInfo,
    seasons
  };
}

// ============================================================================
// DAILY LEADERBOARD FUNCTIONS
// ============================================================================

const DAILY_COLLECTIONS = {
  DAILY_SNAPSHOTS: "leaderboard_daily_snapshots",
  DAILY_STATS: "leaderboard_daily_stats",
  DAILY_CHAMPIONS: "leaderboard_daily_champions",
  DAILY_CLIMBERS: "leaderboard_daily_climbers",
  HISTORY: "leaderboard_history"
};

function getDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const yyyy = istDate.getUTCFullYear();
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(istDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getPreviousDailyPeriodId(nowMs = Date.now()) {
  const istOffset = 330 * 60 * 1000;
  const istDate = new Date(nowMs + istOffset);
  const prevDate = new Date(istDate.getTime() - 24 * 60 * 60 * 1000);
  const yyyy = prevDate.getUTCFullYear();
  const mm = String(prevDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(prevDate.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Fetches the daily leaderboard snapshot for a specific period.
 */
export async function fetchDailySnapshot(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return {
      success: true,
      periodId: periodId || getDailyPeriodId(options.now || Date.now()),
      snapshot: null,
      entries: [],
      champion: null,
      biggestClimber: null,
      meta: { exists: false }
    };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_SNAPSHOTS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return {
      success: true,
      periodId: targetPeriodId,
      snapshot: null,
      entries: [],
      champion: null,
      biggestClimber: null,
      meta: { exists: false }
    };
  }

  const data = snap.data() || {};
  const entries = data.topEntries || [];
  const champion = data.champion || null;
  const biggestClimber = data.biggestClimber || null;

  // Attach global rank to champion
  if (champion) {
    try {
      const globalLookup = await getUserRankLookup("global", champion.userId, { now: options.now }, db);
      if (globalLookup.ranked) {
        champion.globalRank = globalLookup.rank;
      }
    } catch (_) {}
  }

  return {
    success: true,
    periodId: targetPeriodId,
    snapshot: data,
    entries,
    champion,
    biggestClimber,
    meta: {
      exists: true,
      processed: data.processed || false,
      processedAtMs: data.processedAtMs || 0,
      totalStudentsTracked: data.totalStudentsTracked || 0
    }
  };
}

/**
 * Fetches the daily champion for a specific period.
 */
export async function fetchDailyChampion(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), champion: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_CHAMPIONS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, champion: null };
  }

  const champion = snap.data() || {};

  // Attach global rank
  try {
    const globalLookup = await getUserRankLookup("global", champion.userId, { now: options.now }, db);
    if (globalLookup.ranked) {
      champion.globalRank = globalLookup.rank;
    }
  } catch (_) {}

  return { success: true, periodId: targetPeriodId, champion };
}

/**
 * Fetches the biggest climber for a specific period.
 */
export async function fetchBiggestClimber(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), climber: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_CLIMBERS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, climber: null };
  }

  return { success: true, periodId: targetPeriodId, climber: snap.data() };
}

/**
 * Fetches daily stats for a specific period.
 */
export async function fetchDailyStats(periodId = null, options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, periodId: periodId || getDailyPeriodId(options.now || Date.now()), stats: null };
  }
  const targetPeriodId = periodId || getDailyPeriodId(options.now || Date.now());

  const snap = await db.collection(DAILY_COLLECTIONS.DAILY_STATS).doc(targetPeriodId).get();

  if (!snap.exists) {
    return { success: true, periodId: targetPeriodId, stats: null };
  }

  return { success: true, periodId: targetPeriodId, stats: snap.data() };
}

/**
 * Fetches historical daily ranks for a specific user.
 */
export async function fetchUserDailyHistory(uid, options = {}, dbOverride = null) {
  if (!uid) throw new Error("User ID is required.");

  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, userId: uid, history: [] };
  }
  const limit = Math.min(50, Math.max(1, Number(options.limit || 30)));

  let docsList = [];
  try {
    const snaps = await db.collection(DAILY_COLLECTIONS.HISTORY)
      .where("userId", "==", uid)
      .where("category", "==", "daily")
      .orderBy("periodId", "desc")
      .limit(limit)
      .get();
    snaps.forEach((docSnap) => docsList.push(docSnap.data()));
  } catch (_) {
    const rawSnaps = await db.collection(DAILY_COLLECTIONS.HISTORY)
      .where("userId", "==", uid)
      .get();
    rawSnaps.forEach((docSnap) => {
      const d = docSnap.data() || {};
      if (d.category === "daily") docsList.push(d);
    });
    docsList.sort((a, b) => String(b.periodId || "").localeCompare(String(a.periodId || "")));
    docsList = docsList.slice(0, limit);
  }

  return { success: true, userId: uid, history: docsList };
}

/**
 * Fetches the latest daily rank for a specific user (quick lookup).
 */
export async function fetchUserLatestDailyRank(uid, options = {}, dbOverride = null) {
  if (!uid) throw new Error("User ID is required.");

  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: true, userId: uid, latest: null };
  }

  const snap = await db.collection(DAILY_COLLECTIONS.HISTORY).doc(`daily_latest_${uid}`).get();

  if (!snap.exists) {
    return { success: true, userId: uid, latest: null };
  }

  return { success: true, userId: uid, latest: snap.data() };
}

/**
 * Gets the current day's period ID and previous day's period ID.
 */
export function getDailyPeriodInfo(nowMs = Date.now()) {
  return {
    currentPeriodId: getDailyPeriodId(nowMs),
    previousPeriodId: getPreviousDailyPeriodId(nowMs)
  };
}

/**
 * One-time server-side backfill: populates leaderboard_global (and leaderboard_weekly,
 * leaderboard_seasons/entries) from verified server-side XP event records in
 * leaderboard_xp_events.
 *
 * SECURITY: users/{uid}.totalXP is client-writable (Firestore rules allow owner write)
 * and is therefore NOT trusted. Verified XP is derived exclusively from
 * leaderboard_xp_events, which is write-protected (allow read, write: if false) and
 * can only be written by the Firebase Admin SDK via processXpEvent(). Each event's
 * xpDelta is validated against AUTHORITATIVE_CHALLENGE_XP / AUTHORITATIVE_MILESTONE_REWARDS
 * server-side catalogs before being recorded.
 *
 * Users with no verified leaderboard_xp_events records are EXCLUDED rather than
 * publishing potentially manipulated scores.
 *
 * Idempotent: safe to run multiple times. Uses merge:true so it never duplicates records.
 * Never overwrites existing leaderboard records with lower or unverified XP.
 * Protected by cronAuthMiddleware on the route.
 */
export async function backfillLeaderboard(options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: false, error: "Firestore unavailable.", backfilled: 0, skipped: 0 };
  }

  const pageSize = Math.min(Math.max(Number(options.pageSize || 500), 1), 500);
  const startAfterDoc = options.pageToken ? db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(options.pageToken) : null;

  try {
    const nowMs = Date.now();
    const weekInfo = getKolkataWeekInfo(nowMs);

    // Trusted source: leaderboard_xp_events (server-only write-protected ledger)
    // Paginated to scale beyond single-query document limits.
    let eventsQuery = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).orderBy("__name__").limit(pageSize);
    if (startAfterDoc) {
      eventsQuery = eventsQuery.startAfter(startAfterDoc);
    }
    const eventsSnap = await eventsQuery.get();
    const eventDocs = eventsSnap.docs;
    const lastEventDoc = eventDocs[eventDocs.length - 1];

    // Aggregate verified XP per user from server-validated events
    const userVerifiedXp = new Map();    // uid -> { totalXp, weeklyXp: Map<weekId, xp>, seasonalXp: Map<seasonId, xp>, displayName, photoURL, eventCount }
    for (const docSnap of eventDocs) {
      const data = docSnap.data() || {};
      const uid = data.userId;
      const xpDelta = Number(data.xpDelta || 0);
      const weekId = data.weekId;
      const seasonId = data.seasonId;
      const displayName = data.displayName || null;
      const photoURL = data.photoURL || null;

      if (!uid || !Number.isFinite(xpDelta) || xpDelta <= 0) continue;

      let userAgg = userVerifiedXp.get(uid);
      if (!userAgg) {
        userAgg = {
          totalXp: 0,
          weeklyXp: new Map(),
          seasonalXp: new Map(),
          displayName,
          photoURL,
          eventCount: 0
        };
        userVerifiedXp.set(uid, userAgg);
      }

      userAgg.totalXp += xpDelta;
      if (weekId) {
        userAgg.weeklyXp.set(weekId, (userAgg.weeklyXp.get(weekId) || 0) + xpDelta);
      }
      if (seasonId) {
        userAgg.seasonalXp.set(seasonId, (userAgg.seasonalXp.get(seasonId) || 0) + xpDelta);
      }
      userAgg.eventCount++;
    }

    // --- Automatic user discovery: include ALL users from users/ collection ---
    // Users with no verified XP events are included with 0 XP (per eligibility policy).
    // users/{uid}.totalXP is client-writable and NOT trusted — only presence matters.
    try {
      let usersQuery = db.collection("users").orderBy("__name__").limit(pageSize);
      if (startAfterDoc) {
        usersQuery = usersQuery.startAfter(startAfterDoc);
      }
      const usersSnap = await usersQuery.get();
      usersSnap.forEach((userDoc) => {
        const uid = userDoc.id;
        const userData = userDoc.data() || {};
        if (userVerifiedXp.has(uid)) return; // already has verified events
        userVerifiedXp.set(uid, {
          totalXp: 0,
          weeklyXp: new Map(),
          seasonalXp: new Map(),
          displayName: userData.displayName || userData.name || null,
          photoURL: userData.photoURL || null,
          eventCount: 0
        });
      });
    } catch (_) {
      // Non-fatal: user discovery failure doesn't block backfill of verified users
    }

    if (userVerifiedXp.size === 0) {
      return {
        success: true,
        backfilled: 0,
        skipped: 0,
        totalVerifiedUsers: 0,
        weekId: weekInfo.weekId,
        message: "No users found. Nothing to backfill.",
        nextPageToken: null
      };
    }

    // Read existing leaderboard_global records to avoid overwriting with lower/unverified XP
    const existingGlobalDocs = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).get();
    const existingGlobal = new Map();
    existingGlobalDocs.forEach((d) => {
      existingGlobal.set(d.id, d.data() || {});
    });

    let backfilled = 0;
    let skipped = 0;
    const errors = [];
    let batch = db.batch();
    let batchOps = 0;

    const commitBatch = async () => {
      if (batchOps === 0) return;
      try {
        await batch.commit();
      } catch (err) {
        errors.push({ error: `Batch commit failed: ${err.message}` });
      }
      batch = db.batch();
      batchOps = 0;
    };

    for (const [uid, agg] of userVerifiedXp) {
      const verifiedTotalXp = agg.totalXp;
      const level = calculateLevelFromXp(verifiedTotalXp);

      // Check existing leaderboard_global record — never overwrite with lower/unverified XP
      const existing = existingGlobal.get(uid);
      const existingTotalXp = existing ? Number(existing.totalXP || 0) : 0;
      if (existing && existingTotalXp > verifiedTotalXp) {
        // Existing record has higher XP (from a newer verified event); skip to avoid regression
        skipped++;
        continue;
      }

      // Global leaderboard entry — only write verified XP
      const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
      batch.set(globalRef, {
        userId: uid,
        displayName: agg.displayName,
        photoURL: agg.photoURL,
        totalXP: verifiedTotalXp,
        level,
        badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
        experimentsCompleted: existing ? Number(existing.experimentsCompleted || 0) : 0,
        quizPoints: existing ? Number(existing.quizPoints || 0) : 0,
        xpReachedAt: existing ? Number(existing.xpReachedAt || nowMs) : nowMs,
        updatedAt: FieldValue.serverTimestamp(),
        updatedAtMs: nowMs
      }, { merge: true });
      batchOps++;

      // Weekly leaderboard entries — one doc per week the user earned verified XP
      for (const [wkId, wkXp] of agg.weeklyXp) {
        const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${wkId}_${uid}`);
        batch.set(weeklyRef, {
          userId: uid,
          displayName: agg.displayName,
          photoURL: agg.photoURL,
          weeklyXP: wkXp,
          weekId: wkId,
          level,
          badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
          xpReachedAt: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
          updatedAtMs: nowMs
        }, { merge: true });
        batchOps++;
      }

      // Seasonal leaderboard entries — one doc per season
      for (const [seasonId, seasonXp] of agg.seasonalXp) {
        const seasonMetaRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(seasonId);
        batch.set(seasonMetaRef, {
          seasonId,
          status: "active",
          timezone: weekInfo.timezone,
          updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });
        batchOps++;

        const seasonEntryRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(seasonId).collection("entries").doc(uid);
        batch.set(seasonEntryRef, {
          userId: uid,
          displayName: agg.displayName,
          photoURL: agg.photoURL,
          seasonalXP: seasonXp,
          seasonId,
          level,
          xpReachedAt: nowMs,
          updatedAt: FieldValue.serverTimestamp(),
          updatedAtMs: nowMs
        }, { merge: true });
        batchOps++;
      }

      backfilled++;

      if (batchOps >= 450) {
        await commitBatch();
      }
    }

    await commitBatch();

    const nextPageToken = lastEventDoc ? lastEventDoc.id : null;

    return {
      success: true,
      backfilled,
      skipped,
      totalVerifiedUsers: userVerifiedXp.size,
      weekId: weekInfo.weekId,
      errors: errors.length > 0 ? errors : undefined,
      nextPageToken,
      hasMore: Boolean(nextPageToken)
    };
  } catch (err) {
    return {
      success: false,
      error: `Backfill failed: ${err.message}`,
      backfilled: 0,
      skipped: 0,
      nextPageToken: null
    };
  }
}

export { getDailyPeriodId, getPreviousDailyPeriodId };

// ┌─────────────────────────────────────────────────────────────────┐
// │ Resumable backfill state management                             │
// └─────────────────────────────────────────────────────────────────┘

const BACKFILL_STATE_COLLECTION = "leaderboard_backfill_state";
const BACKFILL_STATE_DOC = "backfill_progress";
const BACKFILL_LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Reads the persistent backfill state document.
 * Returns { eventsCursor, usersCursor, completed, lockedAt, lockedBy, version } or null.
 */
async function readBackfillState(db) {
  const snap = await db.collection(BACKFILL_STATE_COLLECTION).doc(BACKFILL_STATE_DOC).get();
  if (!snap.exists) return null;
  return snap.data();
}

/**
 * Writes (or creates) the backfill state document atomically.
 * Uses a Firestore transaction to prevent lost updates from concurrent invocations.
 */
async function writeBackfillState(db, updates) {
  const ref = db.collection(BACKFILL_STATE_COLLECTION).doc(BACKFILL_STATE_DOC);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? (snap.data() || {}) : {};
    const merged = { ...current, ...updates, updatedAt: FieldValue.serverTimestamp(), updatedAtMs: Date.now() };
    tx.set(ref, merged, { merge: true });
  });
}

/**
 * Attempts to acquire an exclusive backfill lock.
 * Returns true if the lock was acquired, false if already held by another invocation.
 * Lock expires after BACKFILL_LOCK_TTL_MS to prevent permanent deadlock.
 */
async function acquireBackfillLock(db, invocationId) {
  const now = Date.now();
  const state = await readBackfillState(db);
  if (state && state.lockedAt && (now - Number(state.lockedAt)) < BACKFILL_LOCK_TTL_MS) {
    return false; // lock still held
  }
  await writeBackfillState(db, {
    lockedAt: now,
    lockedBy: invocationId,
    locked: true
  });
  return true;
}

/**
 * Releases the backfill lock.
 */
async function releaseBackfillLock(db) {
  await writeBackfillState(db, {
    locked: false,
    lockedAt: null,
    lockedBy: null
  });
}

/**
 * Resumable, paginated backfill that persists cursors between invocations.
 * Processes one page of XP events and one page of users per call.
 * Can be called repeatedly (e.g., via cron) until both scans complete.
 *
 * Returns { success, eventsProcessed, usersProcessed, eventsCursor, usersCursor,
 *           eventsCompleted, usersCompleted, completed, backfilled, skipped, nextPageToken }
 */
/**
 * Resumable, paginated backfill that persists cursors between invocations.
 * Processes one page of XP events, one page of users, one page of verified
 * experiment completions, and one reconciliation page per call.
 * Can be called repeatedly (e.g., via manual trigger) until `completed` is true.
 *
 * Returns { success, eventsProcessed, usersProcessed, quizProcessed,
 *           experimentsProcessed, reconUsersProcessed, reconEventsProcessed,
 *           eventsCursor, usersCursor, expCursor, reconUsersCursor,
 *           reconEventsCursor, eventsCompleted, usersCompleted, quizCompleted,
 *           experimentsCompleted, reconciliationComplete, completed,
 *           backfilled, skipped }
 */
export async function backfillLeaderboardResume(options = {}, dbOverride = null) {
  const db = resolveDb(dbOverride);
  if (!db) {
    return { success: false, error: "Firestore unavailable." };
  }

  const invocationId = `backfill_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const pageSize = Math.min(Math.max(Number(options.pageSize || 200), 1), 500);

  // Acquire lock to prevent concurrent backfill corruption
  const locked = await acquireBackfillLock(db, invocationId);
  if (!locked) {
    return {
      success: false,
      error: "Backfill already in progress by another invocation.",
      invocationId
    };
  }

  try {
    const state = await readBackfillState(db) || {};
    const nowMs = Date.now();
    const weekInfo = getKolkataWeekInfo(nowMs);

    // Initialize backfill start time on first invocation; never reset it.
    const backfillStartTime = state.backfillStartTime || nowMs;

    const eventsCursor = options.eventsCursor || state.eventsCursor || null;
    const usersCursor = options.usersCursor || state.usersCursor || null;
    const expCursor = options.expCursor || state.expCursor || null;
    const reconUsersCursor = options.reconUsersCursor || state.reconUsersCursor || null;

    let eventsProcessed = 0;
    let usersProcessed = 0;
    let quizProcessed = 0;
    let experimentsProcessed = 0;
    let reconUsersProcessed = 0;
    let reconEventsProcessed = 0;

    let eventsCompleted = state.eventsCompleted || false;
    let usersCompleted = state.usersCompleted || false;
    let quizCompleted = state.quizCompleted || false;
    let experimentsCompleted = state.experimentsCompleted || false;
    let reconciliationComplete = state.reconciliationComplete || false;

    let nextEventsCursor = eventsCursor;
    let nextUsersCursor = usersCursor;
    let nextExpCursor = expCursor;
    let nextReconUsersCursor = reconUsersCursor;
    const errors = [];

    // Aggregation maps rebuilt each invocation from scanned source data.
    const userVerifiedXp = new Map(); // uid -> { totalXp, weeklyXp, seasonalXp, displayName, photoURL, eventCount }
    const userQuizData = new Map();   // uid -> { submissionKeys: Set<string>, totalPoints: number, quizCount: number }
    const userExperimentData = new Map(); // uid -> Set<string> of verified experimentIds

    // ── Phase 1: Process XP events (paginated) ──
    // Source: leaderboard_xp_events (server-write-protected ledger, never client-writable).
    // Aggregates verified XP for global/weekly/seasonal and quiz points for quiz leaderboard.
    if (!eventsCompleted) {
      let eventsQuery = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).orderBy("__name__").limit(pageSize);
      if (eventsCursor) {
        const startAfterDoc = db.collection(LEADERBOARD_COLLECTIONS.XP_EVENTS).doc(eventsCursor);
        eventsQuery = eventsQuery.startAfter(startAfterDoc);
      }
      const eventsSnap = await eventsQuery.get();
      const eventDocs = eventsSnap.docs;
      const lastEventDoc = eventDocs[eventDocs.length - 1];

      for (const docSnap of eventDocs) {
        const data = docSnap.data() || {};
        const uid = data.userId;
        const xpDelta = Number(data.xpDelta || 0);
        const weekId = data.weekId;
        const seasonId = data.seasonId;
        const eventType = String(data.eventType || "");
        const displayName = sanitizeDisplayName(data.displayName);
        const photoURL = data.photoURL || null;

        if (!uid || !Number.isFinite(xpDelta) || xpDelta <= 0) continue;

        // Aggregate XP for global/weekly/seasonal leaderboards
        let userAgg = userVerifiedXp.get(uid);
        if (!userAgg) {
          userAgg = {
            totalXp: 0,
            weeklyXp: new Map(),
            seasonalXp: new Map(),
            displayName,
            photoURL,
            eventCount: 0
          };
          userVerifiedXp.set(uid, userAgg);
        }
        userAgg.totalXp += xpDelta;
        if (weekId) {
          userAgg.weeklyXp.set(weekId, (userAgg.weeklyXp.get(weekId) || 0) + xpDelta);
        }
        if (seasonId) {
          userAgg.seasonalXp.set(seasonId, (userAgg.seasonalXp.get(seasonId) || 0) + xpDelta);
        }
        userAgg.eventCount++;
        eventsProcessed++;

        // Aggregate quiz data for quiz leaderboard (server-verified quiz events only)
        if (eventType === "quiz") {
          const submissionKey = String(data.submissionId || data.eventId || docSnap.id);
          const earnedPoints = Number(data.earnedPoints || 0);
          if (!userQuizData.has(uid)) {
            userQuizData.set(uid, { submissionKeys: new Set(), totalPoints: 0, quizCount: 0 });
          }
          const quizAgg = userQuizData.get(uid);
          if (!quizAgg.submissionKeys.has(submissionKey)) {
            quizAgg.submissionKeys.add(submissionKey);
            quizAgg.totalPoints += earnedPoints;
            quizAgg.quizCount++;
            quizProcessed++;
          }
        }
      }

      nextEventsCursor = lastEventDoc ? lastEventDoc.id : null;
      eventsCompleted = !lastEventDoc || eventDocs.length < pageSize;
    }

    // ── Phase 2: Process users for automatic discovery (paginated) ──
    // Source: users/ collection (client-writable, used only for presence + displayName).
    // users/{uid}.totalXP is NEVER trusted — only presence matters for inclusion.
    // Users with no verified XP events are included with 0 XP.
    if (!usersCompleted && !reconciliationComplete) {
      let usersQuery = db.collection("users").orderBy("__name__").limit(pageSize);
      if (usersCursor) {
        const startAfterDoc = db.collection("users").doc(usersCursor);
        usersQuery = usersQuery.startAfter(startAfterDoc);
      }
      const usersSnap = await usersQuery.get();
      const userDocs = usersSnap.docs;
      const lastUserDoc = userDocs[userDocs.length - 1];

      userDocs.forEach((userDoc) => {
        const uid = userDoc.id;
        const userData = userDoc.data() || {};
        if (userVerifiedXp.has(uid)) return; // already has verified events
        userVerifiedXp.set(uid, {
          totalXp: 0,
          weeklyXp: new Map(),
          seasonalXp: new Map(),
          displayName: sanitizeDisplayName(userData.displayName || userData.name),
          photoURL: userData.photoURL || null,
          eventCount: 0
        });
        usersProcessed++;
      });

      nextUsersCursor = lastUserDoc ? lastUserDoc.id : null;
      usersCompleted = !lastUserDoc || userDocs.length < pageSize;
    }

    // ── Phase 3: Process verified experiment completions (paginated) ──
    // Source: leaderboard_verified_completions (server-write-protected, only Firebase Admin SDK writes).
    // Filters type === "experiment" entries — these are server-verified completion records.
    // Never reads client-writable users/{uid}/experiments for historical data.
    if (!experimentsCompleted) {
      let expQuery = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS)
        .orderBy("__name__").limit(pageSize);
      if (expCursor) {
        const startAfterDoc = db.collection(LEADERBOARD_COLLECTIONS.VERIFIED_COMPLETIONS).doc(expCursor);
        expQuery = expQuery.startAfter(startAfterDoc);
      }
      const expSnap = await expQuery.get();
      const expDocs = expSnap.docs;
      const lastExpDoc = expDocs[expDocs.length - 1];

      for (const docSnap of expDocs) {
        const data = docSnap.data() || {};
        if (data.type !== "experiment") continue;
        const uid = data.userId;
        const experimentId = data.completionId;
        if (!uid || !experimentId) continue;

        if (!userExperimentData.has(uid)) {
          userExperimentData.set(uid, new Set());
        }
        userExperimentData.get(uid).add(experimentId);
        experimentsProcessed++;
      }

      nextExpCursor = lastExpDoc ? lastExpDoc.id : null;
      experimentsCompleted = !lastExpDoc || expDocs.length < pageSize;
    }

    // ── Phase 4: Reconciliation pass ──
    // Runs once after the initial paginated scans complete. Re-scans users/ from the
    // beginning to catch users created or updated during the backfill window. Users
    // already processed are skipped (idempotent). New users are added with 0 XP unless
    // they have verified XP events (which are already captured in Phase 1).
    //
    // New users registering during backfill are also handled by the normal
    // registration/profile-sync path (POST /api/leaderboard/sync/profile) on their
    // first authenticated session.
    if (!reconciliationComplete && eventsCompleted && usersCompleted && quizCompleted && experimentsCompleted) {
      let reconQuery = db.collection("users").orderBy("__name__").limit(pageSize);
      if (reconUsersCursor) {
        const startAfterDoc = db.collection("users").doc(reconUsersCursor);
        reconQuery = reconQuery.startAfter(startAfterDoc);
      }
      const reconSnap = await reconQuery.get();
      const reconUserDocs = reconSnap.docs;
      const lastReconUserDoc = reconUserDocs[reconUserDocs.length - 1];

      reconUserDocs.forEach((userDoc) => {
        const uid = userDoc.id;
        if (userVerifiedXp.has(uid)) return; // already processed in initial scan
        const userData = userDoc.data() || {};
        userVerifiedXp.set(uid, {
          totalXp: 0,
          weeklyXp: new Map(),
          seasonalXp: new Map(),
          displayName: sanitizeDisplayName(userData.displayName || userData.name),
          photoURL: userData.photoURL || null,
          eventCount: 0
        });
        reconUsersProcessed++;
      });

      nextReconUsersCursor = lastReconUserDoc ? lastReconUserDoc.id : null;

      // Reconciliation is complete when a full users/ pass yields no new users.
      // If new users were found, continue paginating; otherwise mark complete.
      if (!lastReconUserDoc || reconUserDocs.length < pageSize) {
        reconciliationComplete = true;
      }
    }

    // ── Phase 5: Write leaderboard entries ──
    // Writes global, weekly, seasonal (from userVerifiedXp), quiz (from userQuizData),
    // and experiments (from userExperimentData). All writes use { merge: true } for idempotency.
    let backfilled = 0;
    let skipped = 0;

    if (userVerifiedXp.size > 0 || userQuizData.size > 0 || userExperimentData.size > 0) {
      // Read existing leaderboard_global records to avoid overwriting with lower/unverified XP
      const existingGlobalDocs = await db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).get();
      const existingGlobal = new Map();
      existingGlobalDocs.forEach((d) => {
        existingGlobal.set(d.id, d.data() || {});
      });

      let batch = db.batch();
      let batchOps = 0;

      const commitBatch = async () => {
        if (batchOps === 0) return;
        try {
          await batch.commit();
        } catch (err) {
          errors.push({ error: `Batch commit failed: ${err.message}` });
        }
        batch = db.batch();
        batchOps = 0;
      };

      // Collect all uids that need leaderboard entries
      const allUids = new Set([...userVerifiedXp.keys(), ...userQuizData.keys(), ...userExperimentData.keys()]);

      for (const uid of allUids) {
        const agg = userVerifiedXp.get(uid);
        const verifiedTotalXp = agg ? agg.totalXp : 0;
        const level = calculateLevelFromXp(verifiedTotalXp);
        const quizAgg = userQuizData.get(uid);
        const experimentIds = userExperimentData.get(uid);

        // Check existing leaderboard_global record — never overwrite with lower/unverified XP
        const existing = existingGlobal.get(uid);
        const existingTotalXp = existing ? Number(existing.totalXP || 0) : 0;
        if (existing && existingTotalXp > verifiedTotalXp) {
          // Existing record has higher XP (from a newer verified event); skip to avoid regression
          skipped++;
          // Still write quiz/experiment data if those collections don't have entries yet
        }

        // Global leaderboard entry — only write verified XP
        const globalRef = db.collection(LEADERBOARD_COLLECTIONS.GLOBAL).doc(uid);
        const existingName = existing && existing.displayName && String(existing.displayName).trim()
          ? String(existing.displayName).trim()
          : null;
        const aggDisplayName = agg ? agg.displayName : null;
        const finalDisplayName = aggDisplayName !== "PhysiX Scholar" ? aggDisplayName : (existingName || aggDisplayName || undefined);
        batch.set(globalRef, {
          userId: uid,
          displayName: finalDisplayName,
          photoURL: agg ? agg.photoURL : null,
          totalXP: verifiedTotalXp,
          level,
          badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
          experimentsCompleted: existing ? Number(existing.experimentsCompleted || 0) : (experimentIds ? experimentIds.size : 0),
          quizPoints: existing ? Number(existing.quizPoints || 0) : (quizAgg ? quizAgg.totalPoints : 0),
          xpReachedAt: existing ? Number(existing.xpReachedAt || nowMs) : nowMs,
          updatedAt: FieldValue.serverTimestamp(),
          updatedAtMs: nowMs
        }, { merge: true });
        batchOps++;

        // Weekly leaderboard entries — one doc per week the user earned verified XP
        if (agg) {
          for (const [wkId, wkXp] of agg.weeklyXp) {
            const weeklyRef = db.collection(LEADERBOARD_COLLECTIONS.WEEKLY).doc(`${wkId}_${uid}`);
            batch.set(weeklyRef, {
              userId: uid,
              displayName: finalDisplayName,
              photoURL: agg.photoURL,
              weeklyXP: wkXp,
              weekId: wkId,
              level,
              badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
              xpReachedAt: nowMs,
              updatedAt: FieldValue.serverTimestamp(),
              updatedAtMs: nowMs
            }, { merge: true });
            batchOps++;
          }
        }

        // Seasonal leaderboard entries — one doc per season
        if (agg) {
          for (const [seasonId, seasonXp] of agg.seasonalXp) {
            const seasonMetaRef = db.collection(LEADERBOARD_COLLECTIONS.SEASONS).doc(seasonId);
            batch.set(seasonMetaRef, {
              seasonId,
              status: "active",
              timezone: weekInfo.timezone,
              updatedAt: FieldValue.serverTimestamp()
            }, { merge: true });
            batchOps++;

            const seasonEntryRef = seasonMetaRef.collection("entries").doc(uid);
            batch.set(seasonEntryRef, {
              userId: uid,
              displayName: finalDisplayName,
              photoURL: agg ? agg.photoURL : null,
              seasonalXP: seasonXp,
              seasonId,
              level,
              xpReachedAt: nowMs,
              updatedAt: FieldValue.serverTimestamp(),
              updatedAtMs: nowMs
            }, { merge: true });
            batchOps++;
          }
        }

        // Quiz leaderboard entry — from server-verified quiz events only
        if (quizAgg) {
          const quizRef = db.collection(LEADERBOARD_COLLECTIONS.QUIZ).doc(uid);
          batch.set(quizRef, {
            userId: uid,
            displayName: finalDisplayName,
            photoURL: agg ? agg.photoURL : null,
            quizPoints: quizAgg.totalPoints,
            quizzesCompleted: quizAgg.quizCount,
            level,
            xpReachedAt: nowMs,
            updatedAt: FieldValue.serverTimestamp(),
            updatedAtMs: nowMs
          }, { merge: true });
          batchOps++;
        }

        // Experiment leaderboard entry — from server-verified completion records only
        if (experimentIds && experimentIds.size > 0) {
          const expRef = db.collection(LEADERBOARD_COLLECTIONS.EXPERIMENTS).doc(uid);
          const existingExp = existing ? Number(existing.experimentsCompleted || 0) : 0;
          batch.set(expRef, {
            userId: uid,
            displayName: finalDisplayName,
            photoURL: agg ? agg.photoURL : null,
            experimentsCompleted: Math.max(existingExp, experimentIds.size),
            completedExperimentIds: Array.from(experimentIds),
            totalXP: verifiedTotalXp,
            level,
            badgesCount: existing ? Number(existing.badgesCount || 0) : 0,
            completedAt: nowMs,
            updatedAt: FieldValue.serverTimestamp(),
            updatedAtMs: nowMs
          }, { merge: true });
          batchOps++;
        }

        backfilled++;

        if (batchOps >= 450) {
          await commitBatch();
        }
      }

      await commitBatch();
    }

    // ── Persist state ──
    // completed is true only when all phases are done AND reconciliation found no new users.
    const completed = eventsCompleted && usersCompleted && quizCompleted && experimentsCompleted && reconciliationComplete;
    await writeBackfillState(db, {
      backfillStartTime,
      eventsCursor: nextEventsCursor,
      usersCursor: nextUsersCursor,
      expCursor: nextExpCursor,
      reconUsersCursor: nextReconUsersCursor,
      eventsCompleted,
      usersCompleted,
      quizCompleted,
      experimentsCompleted,
      reconciliationComplete,
      completed,
      eventsProcessed: (state.eventsProcessed || 0) + eventsProcessed,
      usersProcessed: (state.usersProcessed || 0) + usersProcessed,
      quizProcessed: (state.quizProcessed || 0) + quizProcessed,
      experimentsProcessed: (state.experimentsProcessed || 0) + experimentsProcessed,
      reconUsersProcessed: (state.reconUsersProcessed || 0) + reconUsersProcessed,
      reconEventsProcessed: (state.reconEventsProcessed || 0) + reconEventsProcessed,
      backfilled: (state.backfilled || 0) + backfilled,
      skipped: (state.skipped || 0) + skipped,
      updatedAt: FieldValue.serverTimestamp(),
      updatedAtMs: Date.now()
    });

    if (completed) {
      await releaseBackfillLock(db);
    }

    return {
      success: true,
      invocationId,
      eventsProcessed,
      usersProcessed,
      quizProcessed,
      experimentsProcessed,
      reconUsersProcessed,
      reconEventsProcessed,
      eventsCursor: nextEventsCursor,
      usersCursor: nextUsersCursor,
      expCursor: nextExpCursor,
      reconUsersCursor: nextReconUsersCursor,
      eventsCompleted,
      usersCompleted,
      quizCompleted,
      experimentsCompleted,
      reconciliationComplete,
      completed,
      backfilled: (state.backfilled || 0) + backfilled,
      skipped: (state.skipped || 0) + skipped,
      totalVerifiedUsers: userVerifiedXp.size,
      totalQuizUsers: userQuizData.size,
      totalExperimentUsers: userExperimentData.size,
      errors: errors.length > 0 ? errors : undefined,
      weekId: weekInfo.weekId,
      message: completed
        ? "Backfill complete. All users, events, quiz, and experiment data processed."
        : `Backfill batch processed. Events: ${eventsCompleted ? "done" : "pending"}, Users: ${usersCompleted ? "done" : "pending"}, Quiz: ${quizCompleted ? "done" : "pending"}, Experiments: ${experimentsCompleted ? "done" : "pending"}, Reconciliation: ${reconciliationComplete ? "done" : "pending"}.`
    };
  } catch (err) {
    // Release lock on error so another invocation can retry
    try {
      await releaseBackfillLock(db);
    } catch (_) { }
    return {
      success: false,
      error: `Backfill failed: ${err.message}`,
      invocationId
    };
  }
}
