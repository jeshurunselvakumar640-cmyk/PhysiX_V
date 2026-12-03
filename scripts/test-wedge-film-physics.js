import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  LIMITS,
  validateInputs,
  computeWedgeAngleFromSpacer,
  computeSpacerThicknessFromAngle,
  computeFilmThicknessAtPosition,
  computeRefractionCosine,
  computeFringeWidth,
  computeFringePosition,
  computeRelativeIntensity,
  computeVisibleFringeCount,
  calculateFringeWidthFromPositions,
  calculateSpacerThicknessFromFringes,
  computeAllMetrics
} from "../src/wedge-film-physics.js";

describe("Wedge-Shaped Film Physics Engine Validation (Part 14)", () => {
  test("TEST 1: Baseline configuration (λ=589nm, μ=1.0, L=50mm, d=0.05mm)", () => {
    const ang = computeWedgeAngleFromSpacer(0.05, 50);
    assert.equal(ang.valid, true);
    assert.ok(Math.abs(ang.wedgeAngleRad - 0.001) < 1e-12);

    const fw = computeFringeWidth({
      wavelengthNm: 589,
      mediumIndex: 1.0,
      wedgeAngleRad: ang.wedgeAngleRad,
      incidentAngleDeg: 0
    });
    assert.equal(fw.valid, true);
    assert.ok(Math.abs(fw.fringeWidthMm - 0.2945) < 1e-9);

    const expectedDark = [0, 0.2945, 0.5890, 0.8835, 1.1780, 1.4725];
    for (let m = 0; m <= 5; m++) {
      const darkPos = computeFringePosition({
        wavelengthNm: 589,
        mediumIndex: 1.0,
        wedgeAngleRad: 0.001,
        fringeOrder: m,
        fringeType: "dark",
        observationMode: "reflected"
      });
      assert.equal(darkPos.valid, true);
      assert.ok(Math.abs(darkPos.positionMm - expectedDark[m]) < 1e-9, `Dark m=${m}`);
    }

    const expectedBright = [0.14725, 0.44175, 0.73625];
    for (let m = 0; m <= 2; m++) {
      const brightPos = computeFringePosition({
        wavelengthNm: 589,
        mediumIndex: 1.0,
        wedgeAngleRad: 0.001,
        fringeOrder: m,
        fringeType: "bright",
        observationMode: "reflected"
      });
      assert.equal(brightPos.valid, true);
      assert.ok(Math.abs(brightPos.positionMm - expectedBright[m]) < 1e-9, `Bright m=${m}`);
    }
  });

  test("TEST 2: Increasing wavelength from 589 nm to 650 nm increases fringe width", () => {
    const base = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.001 });
    const red = computeFringeWidth({ wavelengthNm: 650, mediumIndex: 1.0, wedgeAngleRad: 0.001 });
    assert.ok(red.fringeWidthMm > base.fringeWidthMm);
    assert.ok(Math.abs(red.fringeWidthMm / base.fringeWidthMm - 650 / 589) < 1e-9);
  });

  test("TEST 3: Doubling wedge angle halves fringe width", () => {
    const a1 = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.001 });
    const a2 = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.002 });
    assert.ok(Math.abs(a2.fringeWidthMm - a1.fringeWidthMm / 2) < 1e-12);
  });

  test("TEST 4: Increasing refractive index from 1.0 to 1.333 shrinks fringe width by 1/1.333", () => {
    const air = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.001 });
    const water = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.333, wedgeAngleRad: 0.001 });
    assert.ok(water.fringeWidthMm < air.fringeWidthMm);
    assert.ok(Math.abs(air.fringeWidthMm / water.fringeWidthMm - 1.333) < 1e-9);
  });

  test("TEST 5: Doubling spacer thickness at constant plate length doubles θ and halves β", () => {
    const ang1 = computeWedgeAngleFromSpacer(0.05, 50);
    const ang2 = computeWedgeAngleFromSpacer(0.10, 50);
    assert.ok(Math.abs(ang2.wedgeAngleRad - 2 * ang1.wedgeAngleRad) < 1e-12);

    const beta1 = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: ang1.wedgeAngleRad });
    const beta2 = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: ang2.wedgeAngleRad });
    assert.ok(Math.abs(beta2.fringeWidthMm - beta1.fringeWidthMm / 2) < 1e-12);

    // Reverse d = L * θ consistency check
    const spacerBack = computeSpacerThicknessFromAngle(ang2.wedgeAngleRad, 50);
    assert.equal(spacerBack.valid, true);
    assert.ok(Math.abs(spacerBack.spacerThicknessMm - 0.10) < 1e-12);
  });

  test("TEST 6: Intensity validation (Reflected vs Transmitted, dark minima, bright maxima)", () => {
    const iRefContact = computeRelativeIntensity({
      positionMm: 0,
      wavelengthNm: 589,
      wedgeAngleRad: 0.001,
      mediumIndex: 1.0,
      observationMode: "reflected"
    });
    const iTransContact = computeRelativeIntensity({
      positionMm: 0,
      wavelengthNm: 589,
      wedgeAngleRad: 0.001,
      mediumIndex: 1.0,
      observationMode: "transmitted"
    });
    assert.equal(iRefContact, 0);
    assert.equal(iTransContact, 1);

    for (let m = 0; m <= 6; m++) {
      const darkPos = computeFringePosition({
        wavelengthNm: 589,
        mediumIndex: 1.0,
        wedgeAngleRad: 0.001,
        fringeOrder: m,
        fringeType: "dark",
        observationMode: "reflected"
      }).positionMm;
      const brightPos = computeFringePosition({
        wavelengthNm: 589,
        mediumIndex: 1.0,
        wedgeAngleRad: 0.001,
        fringeOrder: m,
        fringeType: "bright",
        observationMode: "reflected"
      }).positionMm;

      const iDark = computeRelativeIntensity({
        positionMm: darkPos,
        wavelengthNm: 589,
        wedgeAngleRad: 0.001,
        mediumIndex: 1.0,
        observationMode: "reflected"
      });
      const iBright = computeRelativeIntensity({
        positionMm: brightPos,
        wavelengthNm: 589,
        wedgeAngleRad: 0.001,
        mediumIndex: 1.0,
        observationMode: "reflected"
      });
      assert.ok(iDark < 1e-12, `Dark m=${m} intensity=${iDark}`);
      assert.ok(iBright > 1 - 1e-12, `Bright m=${m} intensity=${iBright}`);
    }
  });

  test("TEST 7: Measurement calculator round-trip & oblique incidence correction", () => {
    // Ground truth: λ=532 nm, μ=1.333, L=60 mm, d=0.075 mm -> θ = 0.00125 rad
    const trueL = 60;
    const trueD = 0.075;
    const trueTheta = trueD / trueL;
    const x2 = computeFringePosition({
      wavelengthNm: 532,
      mediumIndex: 1.333,
      wedgeAngleRad: trueTheta,
      fringeOrder: 2,
      fringeType: "dark",
      observationMode: "reflected"
    }).positionMm;
    const x12 = computeFringePosition({
      wavelengthNm: 532,
      mediumIndex: 1.333,
      wedgeAngleRad: trueTheta,
      fringeOrder: 12,
      fringeType: "dark",
      observationMode: "reflected"
    }).positionMm;

    const spanRes = calculateFringeWidthFromPositions({
      positionMm1: x2,
      order1: 2,
      positionMm2: x12,
      order2: 12
    });
    assert.equal(spanRes.valid, true);

    const calc = calculateSpacerThicknessFromFringes({
      wavelengthNm: 532,
      mediumIndex: 1.333,
      plateLengthMm: trueL,
      fringeWidthMm: spanRes.fringeWidthMm
    });
    assert.equal(calc.valid, true);
    assert.ok(Math.abs(calc.wedgeAngleRad - trueTheta) < 1e-12);
    assert.ok(Math.abs(calc.spacerThicknessMm - trueD) < 1e-9);

    // Oblique incidence (i = 20°, Air μ=1.0): cos(20°) widens β strictly by 1 / cos(20°)
    const bNormal = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.001, incidentAngleDeg: 0 }).fringeWidthMm;
    const bOblique = computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0.001, incidentAngleDeg: 20 }).fringeWidthMm;
    assert.ok(Math.abs(bOblique - bNormal / Math.cos((20 * Math.PI) / 180)) < 1e-9);
  });

  test("TEST 8: Boundary & invalid physical input rejections", () => {
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0, mediumIndex: 1, plateLengthMm: 50, spacerThicknessMm: 0.05 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 0, wedgeAngleRad: 0.001, mediumIndex: 1, plateLengthMm: 50, spacerThicknessMm: 0.05 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 0.5, plateLengthMm: 50, spacerThicknessMm: 0.05 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1, plateLengthMm: 50, spacerThicknessMm: -0.02 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1, plateLengthMm: -10, spacerThicknessMm: 0.05 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1, plateLengthMm: 50, spacerThicknessMm: 0.05, fringeOrder: LIMITS.maxOrder + 5 }).valid, false);

    assert.equal(computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.0, wedgeAngleRad: 0 }).valid, false);
    assert.equal(calculateFringeWidthFromPositions({ positionMm1: 1.0, order1: 4, positionMm2: 1.0, order2: 4 }).valid, false);
    assert.equal(calculateFringeWidthFromPositions({ positionMm1: -0.5, order1: 1, positionMm2: 1.0, order2: 4 }).valid, false);
    assert.equal(calculateSpacerThicknessFromFringes({ wavelengthNm: 589, mediumIndex: 1, plateLengthMm: 50, fringeWidthMm: 0 }).valid, false);
    assert.equal(calculateSpacerThicknessFromFringes({ wavelengthNm: 589, mediumIndex: 1, plateLengthMm: 0, fringeWidthMm: 0.2945 }).valid, false);

    // Local thickness t(x) = x * θ and complete fringe count check
    const thick = computeFilmThicknessAtPosition(10, 0.001);
    assert.ok(Math.abs(thick.thicknessUm - 10) < 1e-9);
    assert.equal(computeVisibleFringeCount(4.0, 0.2945), 13);

    // Unified computeAllMetrics smoke check
    const all = computeAllMetrics({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1.0, plateLengthMm: 50, spacerThicknessMm: 0.05, fringeOrder: 1 });
    assert.equal(all.valid, true);
    assert.ok(Math.abs(all.fringeWidthMm - 0.2945) < 1e-9);
    assert.ok(Math.abs(all.calculatedSpacerMm - 0.05) < 1e-9);
  });

  test("PART 2: Independent oblique-incidence validation (λ=589nm, μ=1.333, L=50mm, d=0.05mm, i=0°,10°,20°,30°)", () => {
    const wlM = 589e-9;
    const mu = 1.333;
    const theta = 0.001; // d / L = 0.05 / 50

    for (const iDeg of [0, 10, 20, 30]) {
      const iRad = (iDeg * Math.PI) / 180;
      const expectedSinR = Math.sin(iRad) / mu;
      const expectedRRad = Math.asin(expectedSinR);
      const expectedCosR = Math.cos(expectedRRad);
      const expectedBetaMm = (wlM / (2 * mu * theta * expectedCosR)) * 1e3;

      const gotCosR = computeRefractionCosine(iDeg, mu);
      assert.ok(Math.abs(gotCosR - expectedCosR) < 1e-12, `cos(r) mismatch at i=${iDeg}°`);

      const fw = computeFringeWidth({
        wavelengthNm: 589,
        mediumIndex: mu,
        wedgeAngleRad: theta,
        incidentAngleDeg: iDeg
      });
      assert.equal(fw.valid, true);
      assert.ok(Math.abs(fw.fringeWidthMm - expectedBetaMm) < 1e-12, `β mismatch at i=${iDeg}°`);

      // Check first 5 dark fringes (m = 0..4) and first 5 bright fringes (m = 0..4)
      for (let m = 0; m < 5; m++) {
        const expDarkMm = m * expectedBetaMm;
        const expBrightMm = (m + 0.5) * expectedBetaMm;

        const gotDark = computeFringePosition({
          wavelengthNm: 589,
          mediumIndex: mu,
          wedgeAngleRad: theta,
          fringeOrder: m,
          fringeType: "dark",
          observationMode: "reflected",
          incidentAngleDeg: iDeg
        });
        const gotBright = computeFringePosition({
          wavelengthNm: 589,
          mediumIndex: mu,
          wedgeAngleRad: theta,
          fringeOrder: m,
          fringeType: "bright",
          observationMode: "reflected",
          incidentAngleDeg: iDeg
        });

        assert.ok(Math.abs(gotDark.positionMm - expDarkMm) < 1e-12, `x_dark(${m}) mismatch at i=${iDeg}°`);
        assert.ok(Math.abs(gotBright.positionMm - expBrightMm) < 1e-12, `x_bright(${m}) mismatch at i=${iDeg}°`);

        const iRefDark = computeRelativeIntensity({
          positionMm: expDarkMm,
          wavelengthNm: 589,
          wedgeAngleRad: theta,
          mediumIndex: mu,
          observationMode: "reflected",
          incidentAngleDeg: iDeg
        });
        const iTransDark = computeRelativeIntensity({
          positionMm: expDarkMm,
          wavelengthNm: 589,
          wedgeAngleRad: theta,
          mediumIndex: mu,
          observationMode: "transmitted",
          incidentAngleDeg: iDeg
        });
        const iRefBright = computeRelativeIntensity({
          positionMm: expBrightMm,
          wavelengthNm: 589,
          wedgeAngleRad: theta,
          mediumIndex: mu,
          observationMode: "reflected",
          incidentAngleDeg: iDeg
        });
        const iTransBright = computeRelativeIntensity({
          positionMm: expBrightMm,
          wavelengthNm: 589,
          wedgeAngleRad: theta,
          mediumIndex: mu,
          observationMode: "transmitted",
          incidentAngleDeg: iDeg
        });

        assert.ok(iRefDark < 1e-12, `I_ref(dark) not zero at i=${iDeg}°, m=${m}`);
        assert.ok(iRefBright > 1 - 1e-12, `I_ref(bright) not unity at i=${iDeg}°, m=${m}`);
        assert.ok(Math.abs((iRefDark + iTransDark) - 1) < 1e-12, "Complementary dark sum != 1");
        assert.ok(Math.abs((iRefBright + iTransBright) - 1) < 1e-12, "Complementary bright sum != 1");
      }
    }

    // Reject invalid incidence angles and impossible refraction conditions (sin(i)/mu >= 1 or mu < 1)
    assert.ok(Number.isNaN(computeRefractionCosine(-5, 1.333)));
    assert.ok(Number.isNaN(computeRefractionCosine(90, 1.333)));
    assert.ok(Number.isNaN(computeRefractionCosine(45, 0.5))); // sin(45)/0.5 > 1
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1.333, plateLengthMm: 50, spacerThicknessMm: 0.05, incidentAngleDeg: -1 }).valid, false);
    assert.equal(validateInputs({ wavelengthNm: 589, wedgeAngleRad: 0.001, mediumIndex: 1.333, plateLengthMm: 50, spacerThicknessMm: 0.05, incidentAngleDeg: 35 }).valid, false);
    assert.equal(computeFringeWidth({ wavelengthNm: 589, mediumIndex: 0.8, wedgeAngleRad: 0.001, incidentAngleDeg: 60 }).valid, false);
    assert.equal(computeFringeWidth({ wavelengthNm: 589, mediumIndex: 1.333, wedgeAngleRad: 0.001, incidentAngleDeg: 90 }).valid, false);
  });
});
