import assert from "node:assert/strict";
import test from "node:test";
import {
  OPTICAL_BOUNDS,
  validateOpticalInputs,
  calculateOpticalFibrePhysics
} from "../src/optical-fibre-physics.js";

function approx(actual, expected, tol = 0.02, msg = "") {
  assert.ok(actual !== null && Number.isFinite(actual), `${msg} expected finite number, got ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg} expected ${expected} ± ${tol}, got ${actual}`
  );
}

test("Test Case 1: Standard Step-Index Fibre (n1=1.50, n2=1.45, n0=1.00)", () => {
  const res = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 20
  });

  assert.equal(res.valid, true);
  assert.equal(res.acceptanceAngleValid, true);
  approx(res.na, Math.sqrt(1.5 ** 2 - 1.45 ** 2), 1e-12, "Exact NA");
  approx(res.na, 0.3841, 0.001, "Rounded NA ~0.3841");
  approx(res.acceptanceAngleDeg, (Math.asin(res.na) * 180) / Math.PI, 1e-10, "Exact Acceptance Angle");
  approx(res.acceptanceAngleDeg, 22.585, 0.02, "Acceptance Angle ~22.58°");
  approx(res.acceptanceConeDeg, 2 * res.acceptanceAngleDeg, 1e-10, "Acceptance Cone Angle = 2*theta_a");
  approx(res.criticalAngleDeg, (Math.asin(1.45 / 1.5) * 180) / Math.PI, 1e-10, "Exact Critical Angle");
  approx(res.criticalAngleDeg, 75.16, 0.02, "Critical Angle ~75.16°");
  assert.equal(res.accepted, true);
  assert.equal(res.tirOccurs, true);
  approx(res.outputAngleDeg, 15.0, 0.01, "Snell Output Angle");
  approx(res.spotDiameterCm, 2 * 20 * Math.tan((15 * Math.PI) / 180), 0.02, "Spot Diameter at L=20");
});

test("Test Case 2: Smaller Refractive Index Difference (n1=1.48, n2=1.46, n0=1.00)", () => {
  const res = calculateOpticalFibrePhysics({
    coreIndex: 1.48,
    claddingIndex: 1.46,
    externalIndex: 1.0,
    incidentAngleDeg: 10,
    distanceL: 20
  });

  assert.equal(res.valid, true);
  approx(res.na, Math.sqrt(1.48 ** 2 - 1.46 ** 2), 1e-12, "Exact NA");
  approx(res.na, 0.2425, 0.001, "NA ~0.2425");
  approx(res.acceptanceAngleDeg, (Math.asin(res.na) * 180) / Math.PI, 1e-10, "Exact Acceptance Angle");
  approx(res.acceptanceAngleDeg, 14.04, 0.02, "Acceptance Angle ~14.04°");
  approx(res.criticalAngleDeg, (Math.asin(1.46 / 1.48) * 180) / Math.PI, 1e-10, "Exact Critical Angle");
  approx(res.criticalAngleDeg, 80.57, 0.03, "Critical Angle ~80.57°");
  assert.equal(res.accepted, true);
});

test("Test Case 3: Larger Refractive Index Difference (n1=1.52, n2=1.42, n0=1.00)", () => {
  const res = calculateOpticalFibrePhysics({
    coreIndex: 1.52,
    claddingIndex: 1.42,
    externalIndex: 1.0,
    incidentAngleDeg: 20,
    distanceL: 20
  });

  assert.equal(res.valid, true);
  approx(res.na, Math.sqrt(1.52 ** 2 - 1.42 ** 2), 1e-12, "Exact NA");
  approx(res.acceptanceAngleDeg, (Math.asin(res.na) * 180) / Math.PI, 1e-10, "Exact Acceptance Angle");
  approx(res.criticalAngleDeg, (Math.asin(1.42 / 1.52) * 180) / Math.PI, 1e-10, "Exact Critical Angle");
  assert.equal(res.accepted, true);
});

test("Test Case 4: External Medium Effect (n1=1.50, n2=1.45, n0=1.33 vs n0=1.00)", () => {
  const air = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 20
  });
  const water = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.33,
    incidentAngleDeg: 15,
    distanceL: 20
  });

  approx(water.na, 0.3841, 0.001, "NA in water");
  approx(water.acceptanceAngleDeg, 16.79, 0.02, "Acceptance angle in water");
  assert.ok(Math.abs(air.na - water.na) < 1e-12, "Changing n0 must NOT change NA");
  assert.ok(water.acceptanceAngleDeg < air.acceptanceAngleDeg, "Higher n0 lowers acceptance angle");
});

test("Test Case 5: Screen Distance Scaling (20 cm -> 40 cm doubles spot diameter, leaves NA/angles invariant)", () => {
  const r20 = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 20
  });
  const r40 = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 40
  });

  assert.equal(r20.na, r40.na, "NA must remain unchanged when L changes");
  assert.equal(r20.acceptanceAngleDeg, r40.acceptanceAngleDeg, "Acceptance angle must remain unchanged");
  assert.equal(r20.criticalAngleDeg, r40.criticalAngleDeg, "Critical angle must remain unchanged");
  approx(r40.spotDiameterCm, 2 * r20.spotDiameterCm, 1e-6, "Output spot diameter must double");
  approx(r40.coneSpotDiameterCm, 2 * r20.coneSpotDiameterCm, 1e-6, "Cone spot diameter must double");
});

test("Ray Acceptance & TIR Failure when Incident Angle exceeds Acceptance Angle", () => {
  const rejected = calculateOpticalFibrePhysics({
    coreIndex: 1.5,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 30, // exceeds 22.57°
    distanceL: 20
  });

  assert.equal(rejected.valid, true);
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.tirOccurs, false);
  assert.equal(rejected.spotDiameterCm, 0);
  assert.ok(rejected.wallIncidenceDeg < rejected.criticalAngleDeg, "Wall incidence must be below critical angle");
  assert.ok(rejected.claddingLeakAngleDeg > 0, "Should compute cladding leak refraction angle");
});

test("Boundary Condition: NA / n0 > 1 handled cleanly without invalid arcsin", () => {
  const highDelta = calculateOpticalFibrePhysics({
    coreIndex: 1.6,
    claddingIndex: 1.15,
    externalIndex: 1.0, // NA = sqrt(2.56 - 1.3225) = 1.1124 > 1
    incidentAngleDeg: 45,
    distanceL: 20
  });

  assert.equal(highDelta.valid, true);
  assert.equal(highDelta.acceptanceAngleValid, false);
  assert.equal(highDelta.acceptanceAngleDeg, null);
  assert.equal(highDelta.acceptanceConeDeg, null);
  assert.ok(highDelta.warnings.length > 0);
});

test("Validation: Rejects n1 <= n2, zero/negative indices, invalid L, invalid angles", () => {
  const equalIdx = calculateOpticalFibrePhysics({
    coreIndex: 1.45,
    claddingIndex: 1.45,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 20
  });
  assert.equal(equalIdx.valid, false);
  assert.equal(equalIdx.na, null);
  assert.ok(equalIdx.errors[0].includes("n₁"));

  const invertedIdx = calculateOpticalFibrePhysics({
    coreIndex: 1.40,
    claddingIndex: 1.48,
    externalIndex: 1.0,
    incidentAngleDeg: 15,
    distanceL: 20
  });
  assert.equal(invertedIdx.valid, false);
  assert.equal(invertedIdx.tirOccurs, false);

  const badCheck = validateOpticalInputs({
    coreIndex: 1.5,
    claddingIndex: 0,
    externalIndex: -1,
    incidentAngleDeg: 95,
    distanceL: 0
  });
  assert.equal(badCheck.valid, false);
  assert.equal(badCheck.errors.length, 4);
  assert.equal(OPTICAL_BOUNDS.coreIndex.default, 1.5);
});
