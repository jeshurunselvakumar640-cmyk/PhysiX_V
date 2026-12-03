import { renderMathInDOM, renderMathInText } from "./math-renderer.js";
import { db, doc, updateDoc } from "./firebase.js";

/**
 * PhysiX Interactive Guided Walkthrough System
 * Action-driven step-by-step learning guide across all 14 physics experiments.
 */

let _authReadyPromise = null;
export function setAuthReadyPromise(p) {
  _authReadyPromise = p;
}

export function getTutorialStorageKey(userId) {
  const cleanId = userId && userId !== "guest" ? userId : "guest";
  return `physix_tutorials_${cleanId}`;
}

export function getCompletedTutorials(userId) {
  try {
    const raw = localStorage.getItem(getTutorialStorageKey(userId));
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch (err) {
    console.warn("[Tutorial] Error reading completion state:", err);
    return {};
  }
}

export function isExperimentTutorialCompleted(expId, userId) {
  const normalized = normalizeExpId(expId);
  const completed = getCompletedTutorials(userId);
  if (completed[normalized]) return true;

  if (userId && userId !== "guest") {
    const guestCompleted = getCompletedTutorials("guest");
    if (guestCompleted[normalized]) {
      markExperimentTutorialCompleted(normalized, userId);
      return true;
    }
  }
  return false;
}

export function markExperimentTutorialCompleted(expId, userId) {
  const normalized = normalizeExpId(expId);
  try {
    const completed = getCompletedTutorials(userId);
    completed[normalized] = true;
    localStorage.setItem(getTutorialStorageKey(userId), JSON.stringify(completed));

    if (userId && userId !== "guest" && db) {
      updateDoc(doc(db, "users", userId), {
        [`tutorialsCompleted.${normalized}`]: true
      }).catch((err) => {
        console.warn("[Tutorial] Cloud sync notice (will retry on next sync):", err);
      });
    }
  } catch (err) {
    console.warn("[Tutorial] Error saving completion state:", err);
  }
}

export function syncTutorialsWithCloud(userId, cloudTutorials = {}) {
  if (!userId || userId === "guest" || !cloudTutorials) return;
  try {
    const local = getCompletedTutorials(userId);
    const guest = getCompletedTutorials("guest");
    const merged = { ...guest, ...local, ...cloudTutorials };
    localStorage.setItem(getTutorialStorageKey(userId), JSON.stringify(merged));
    return merged;
  } catch (err) {
    console.warn("[Tutorial] Error syncing tutorials with cloud:", err);
  }
}

export function resetExperimentTutorial(expId, userId) {
  const normalized = normalizeExpId(expId);
  try {
    const completed = getCompletedTutorials(userId);
    delete completed[normalized];
    localStorage.setItem(getTutorialStorageKey(userId), JSON.stringify(completed));
  } catch (err) {
    console.warn("[Tutorial] Error resetting tutorial state:", err);
  }
}

export function normalizeExpId(expId) {
  if (!expId) return "projectile";
  if (expId === "diffraction-grating" || expId === "diffraction") return "diffraction";
  if (expId === "optical-fibre" || expId === "optical") return "optical";
  if (expId === "physics-sandbox" || expId === "sandbox") return "sandbox";
  if (expId === "colour-sensor" || expId === "color-sensor") return "colour-sensor";
  if (expId === "hall-effect" || expId === "hall") return "hall-effect";
  if (expId === "diode" || expId === "diode-vi" || expId === "pn-junction" || expId === "diode-characteristics") return "diode";
  if (expId === "pof-attenuation" || expId === "optical-attenuation" || expId === "pof") return "pof-attenuation";
  if (expId === "planck" || expId === "plancks-constant" || expId === "planck-constant" || expId === "plancks-constant-led" || expId === "planck-led" || expId === "plancks-led" || expId === "led-planck") return "planck";
  if (expId === "laser-divergence" || expId === "laser" || expId === "laser-beam-divergence") return "laser-divergence";
  if (expId === "ultrasonic-sensor" || expId === "ultrasonic" || expId === "udm" || expId === "ultrasonic-distance") return "ultrasonic-sensor";
  if (expId === "wedge-film" || expId === "wedge" || expId === "wedge-shaped-film" || expId === "thin-film-wedge") return "wedge-film";
  if (expId === "newtons-rings" || expId === "newton" || expId === "newtons-ring" || expId === "newton-rings") return "newtons-rings";
  if (expId === "rtd-sensor" || expId === "rtd" || expId === "rtd-sensors" || expId === "pt100") return "rtd-sensor";
  return "projectile";
}

export function getExperimentFriendlyName(expId) {
  const normalized = normalizeExpId(expId);
  switch (normalized) {
    case "projectile": return "2D Projectile Motion";
    case "optical": return "Optical Fibre NA";
    case "colour-sensor": return "Colour Sensor (TCS3200)";
    case "hall-effect": return "Hall Effect Experiment";
    case "diffraction": return "Diffraction Grating";
    case "diode": return "Diode V-I Characteristics";
    case "pof-attenuation": return "Plastic Optical Fiber Attenuation";
    case "planck": return "Planck's Constant Using LEDs";
    case "laser-divergence": return "Laser Beam Divergence";
    case "ultrasonic-sensor": return "Exp 10: Ultrasonic Sensor (UDM)";
    case "wedge-film": return "Wedge-Shaped Film";
    case "newtons-rings": return "Newton's Rings";
    case "rtd-sensor": return "Exp 13: RTD Sensors (Pt100 / Pt1000)";
    case "sandbox": return "Physics Sandbox";
    default: return "Interactive Physics Lab";
  }
}

// =========================================================================
// INTERACTIVE ACTION-DRIVEN WALKTHROUGH DEFINITIONS (ALL 14 EXPERIMENTS)
// =========================================================================

export const TUTORIAL_DEFINITIONS = {
  projectile: [
    {
      id: "proj-step-1",
      selector: "#velocity",
      title: "Adjust Initial Velocity",
      category: "STEP 1 • LAUNCH SPEED",
      description: "Drag the Initial Velocity slider ($v_0$) to set how fast the cannonball leaves the barrel. Higher muzzle speed increases both range and peak height.",
      actionType: "slider",
      actionPrompt: "Move the Initial Velocity slider to continue",
      placement: "left"
    },
    {
      id: "proj-step-2",
      selector: "#angle",
      title: "Adjust Launch Angle",
      category: "STEP 2 • ELEVATION ANGLE",
      description: "Change the Launch Angle ($\\theta$) slider between $0^\\circ$ and $90^\\circ$. Notice how $45^\\circ$ maximizes horizontal range ONLY under ideal zero-drag conditions with equal launch and landing height ($h_0 = 0$).",
      principle: "Horizontal range obeys $R = \\frac{v_0^2 \\sin(2\\theta)}{g}$ only when landing height equals launch height.",
      expectedResult: "Increasing angle from $15^\\circ$ toward $45^\\circ$ extends ground range; above $45^\\circ$ apex height increases while level-ground range drops.",
      actionType: "slider",
      actionPrompt: "Adjust the Launch Angle slider to continue",
      placement: "left"
    },
    {
      id: "proj-step-3",
      selector: "#height",
      auxSelectors: ["#exp-projectile-section .height-btn"],
      title: "Adjust Initial Height",
      category: "STEP 3 • PLATFORM ELEVATION",
      description: "Raise or lower the launch tower height ($h_0$) using the slider or quick elevation presets (Ground, 5m, 10m Tower, 20m Platform).",
      actionType: "slider",
      actionPrompt: "Change the Initial Height slider or click a height button",
      placement: "left"
    },
    {
      id: "proj-step-4",
      selector: "#gravity",
      auxSelectors: ["#exp-projectile-section .planet-btn"],
      title: "Select Gravity / Planet Preset",
      category: "STEP 4 • GRAVITATIONAL FIELD",
      description: "Vary gravitational acceleration ($g$) with the slider or select a celestial preset (Earth, Moon, Mars, Jupiter) to observe how gravity shapes airtime and range.",
      actionType: "slider",
      actionPrompt: "Adjust the Gravity slider or choose a planet preset",
      placement: "left"
    },
    {
      id: "proj-step-5",
      selector: "#launch",
      title: "Fire the Projectile",
      category: "STEP 5 • LAUNCH SIMULATION",
      description: "Everything is configured. Click Fire Cannon to launch the projectile and observe live velocity telemetry and trajectory results.",
      actionType: "click",
      actionPrompt: "Click Fire Cannon to launch the projectile",
      placement: "top"
    }
  ],

  optical: [
    {
      id: "opt-step-1",
      selector: "#of-btn-power-switch",
      title: "Turn On Main Trainer Power",
      category: "STEP 1 • POWER SUPPLY",
      description: "Press the Power button on the Optical Trainer Kit chassis to energize the bench transmitter.",
      actionType: "click",
      actionPrompt: "Click the Power button on the trainer kit",
      placement: "bottom"
    },
    {
      id: "opt-step-2",
      selector: "#of-btn-laser-switch",
      title: "Activate Laser Diode Emitter",
      category: "STEP 2 • OPTICAL SOURCE",
      description: "Click the LASER button to switch on the coherent beam source ready to feed the step-index optical fibre.",
      actionType: "click",
      actionPrompt: "Click the LASER button to turn on the optical beam",
      placement: "bottom"
    },
    {
      id: "opt-step-3",
      selector: "#of-btn-jig-toggle",
      auxSelectors: ["#of-btn-cable-toggle"],
      title: "Couple Fibre & Lock Jig Clamp",
      category: "STEP 3 • FIBRE ALIGNMENT",
      description: "Click the Jig Clamp (or Emitter Port) to couple the optical fibre cable and direct the divergent output cone onto the concentric target screen.",
      actionType: "click",
      actionPrompt: "Click the Jig Clamp to mount the optical fibre",
      placement: "bottom"
    },
    {
      id: "opt-step-4",
      selector: "#of-slider-distance",
      auxSelectors: ["#of-btn-dec-dist", "#of-btn-inc-dist"],
      title: "Vary Screen Distance (L)",
      category: "STEP 4 • SPOT MEASUREMENT",
      description: "Slide the target screen distance $L$ along the optical rail and watch how spot diameter $W$ grows while $NA = \\frac{W}{\\sqrt{4L^2 + W^2}}$ stays invariant.",
      principle: "Acceptance angle $\\theta_a = \\arcsin(NA)$ depends solely on core/cladding/medium refractive indices (unlike optical attenuation, which depends on fibre length loss).",
      expectedResult: "Increasing screen distance $L$ enlarges spot diameter $W$ linearly without changing Numerical Aperture.",
      actionType: "slider",
      actionPrompt: "Move the Screen Distance slider to measure a new position",
      placement: "left"
    },
    {
      id: "opt-step-5",
      selector: "#of-btn-record",
      title: "Record Your Observation",
      category: "STEP 5 • LOG TELEMETRY",
      description: "Click Record Observation to save your measured $(L, W, NA)$ trial into the laboratory logbook table.",
      actionType: "click",
      actionPrompt: "Click Record Observation to log the trial",
      placement: "top"
    }
  ],

  "colour-sensor": [
    {
      id: "cs-step-1",
      selector: "#cs-btn-power-switch",
      title: "Power ON Sensor Rail",
      category: "STEP 1 • 5V SUPPLY",
      description: "Turn ON the main 5V DC power supply for the TCS3200 programmable colour light-to-frequency converter.",
      actionType: "click",
      actionPrompt: "Click the 5V Power switch to energize the sensor",
      placement: "bottom"
    },
    {
      id: "cs-step-2",
      selector: "#cs-btn-illum-switch",
      title: "Enable White LED Ring",
      category: "STEP 2 • ILLUMINATION",
      description: "Switch ON the white LED array so reflected broadband light strikes the mounted target colour swatch.",
      actionType: "click",
      actionPrompt: "Click the White LEDs toggle to illuminate the specimen",
      placement: "bottom"
    },
    {
      id: "cs-step-3",
      selector: "#exp-colour-sensor-section .cs-swatch-chip",
      highlightSelector: "#exp-colour-sensor-section .cs-swatches-grid",
      auxSelectors: ["#exp-colour-sensor-section .cs-swatch-chip"],
      title: "Select a Specimen Swatch",
      category: "STEP 3 • TARGET COLOUR",
      description: "Click any calibrated colour swatch chip to mount it on the bench and observe its RGB photodiode output frequencies.",
      actionType: "click",
      actionPrompt: "Click any colour swatch in the grid",
      placement: "top"
    },
    {
      id: "cs-step-4",
      selector: "#cs-slider-distance",
      auxSelectors: ["#cs-btn-dec-dist", "#cs-btn-inc-dist"],
      title: "Adjust Standoff Distance",
      category: "STEP 4 • INVERSE-SQUARE LAW",
      description: "Move the standoff distance slider ($d$) between the sensor and target surface to observe radiant irradiance attenuation.",
      actionType: "slider",
      actionPrompt: "Adjust the Standoff Distance slider",
      placement: "left"
    },
    {
      id: "cs-step-5",
      selector: "#cs-btn-record",
      title: "Log Frequency Reading",
      category: "STEP 5 • RECORD TRIAL",
      description: "Click Record Observation to store the RGB frequency ratios and reconstructed spectral match fidelity.",
      principle: "The TCS3200 converts incident irradiance passing R/G/B/Clear photodiode filters into a square-wave output frequency.",
      expectedResult: "White surfaces yield strong balanced RGB frequencies; colored swatches peak in their dominant spectral channel.",
      actionType: "click",
      actionPrompt: "Click Record Observation to save this reading",
      placement: "top"
    }
  ],

  "hall-effect": [
    {
      id: "hall-step-1",
      selector: "#hall-btn-power-magnet",
      title: "Energize Electromagnet Supply",
      category: "STEP 1 • MAGNET COIL",
      description: "Press the red Magnet Power button on the industrial console to establish the perpendicular magnetic field $B$.",
      actionType: "click",
      actionPrompt: "Click the Magnet Power control",
      placement: "top"
    },
    {
      id: "hall-step-2",
      selector: "#hall-btn-power-sample",
      title: "Enable Sample Constant Current",
      category: "STEP 2 • PROBE CURRENT",
      description: "Press the Sample Current power switch so charge carriers drift longitudinally through the semiconductor wafer.",
      actionType: "click",
      actionPrompt: "Click the Sample Current power switch",
      placement: "top"
    },
    {
      id: "hall-step-3",
      selector: "#hall-slider-current",
      auxSelectors: ["#hall-btn-inc-current", "#hall-btn-dec-current"],
      title: "Adjust Sample Current (Is)",
      category: "STEP 3 • CARRIER DRIFT",
      description: "Slide Sample Current $I_S$ to increase carrier drift speed and amplify the transverse Hall voltage $V_H$.",
      actionType: "slider",
      actionPrompt: "Move the Sample Current slider",
      placement: "left"
    },
    {
      id: "hall-step-4",
      selector: "#hall-slider-field",
      auxSelectors: ["#hall-btn-inc-field", "#hall-btn-dec-field"],
      title: "Vary Magnetic Flux Density (B)",
      category: "STEP 4 • LORENTZ FORCE",
      description: "Adjust the magnetic flux density $B$ (Tesla) and observe the linear response of $V_H = \\frac{R_H I B}{t}$. Flipping $B$ polarity or P-type vs N-type reverses Hall voltage polarity.",
      principle: "Electrons (N-type, $R_H < 0$) and holes (P-type, $R_H > 0$) deflect toward the same geometric face under Lorentz force, producing opposite Hall voltage signs.",
      expectedResult: "Doubling magnetic field $B$ doubles $|V_H|$; reversing field sign negates $V_H$.",
      actionType: "slider",
      actionPrompt: "Move the Magnetic Field (B) slider",
      placement: "left"
    },
    {
      id: "hall-step-5",
      selector: "#hall-btn-record",
      title: "Record Hall Voltage Point",
      category: "STEP 5 • LOG DATA",
      description: "Click Record Observation to capture $(I, B, V_H, R_H, n)$ and plot your calibration graph.",
      actionType: "click",
      actionPrompt: "Click Record Observation to save the measurement",
      placement: "top"
    }
  ],

  diffraction: [
    {
      id: "dg-step-1",
      selector: "#dg-wl-slider",
      title: "Tune Laser Wavelength (λ)",
      category: "STEP 1 • COHERENT SOURCE",
      description: "Adjust the laser wavelength slider across the visible spectrum ($400\\text{–}700\\text{ nm}$) and see how diffraction angles shift according to $d\\sin\\theta = m\\lambda$.",
      principle: "Constructive interference principal maxima occur where adjacent-slit path difference $d\\sin\\theta_m$ equals an integer number of wavelengths $m\\lambda$.",
      expectedResult: "Red light ($650\\text{ nm}$) diffracts at larger angles than blue ($450\\text{ nm}$) for identical grating spacing $d$.",
      actionType: "slider",
      actionPrompt: "Move the Wavelength slider",
      placement: "top"
    },
    {
      id: "dg-step-2",
      selector: "#dg-density-slider",
      title: "Change Grating Line Density (N)",
      category: "STEP 2 • SLIT SPACING",
      description: "Vary the grating ruling density (lines/mm) to modify slit pitch $d = 1/N$ and inspect how beam dispersion spreads apart.",
      actionType: "slider",
      actionPrompt: "Adjust the Grating Line Density slider",
      placement: "top"
    },
    {
      id: "dg-step-3",
      selector: "#dg-dist-slider",
      title: "Adjust Detector Screen Distance (L)",
      category: "STEP 3 • OPTICAL BENCH",
      description: "Translate the detector screen along the bench to observe first- and second-order spectral line spacing $y = L\\tan\\theta$.",
      actionType: "slider",
      actionPrompt: "Move the Screen Distance slider",
      placement: "top"
    },
    {
      id: "dg-step-4",
      selector: "#dg-btn-record",
      title: "Record Diffraction Trial",
      category: "STEP 4 • DATA LOGGING",
      description: "Click Record Observation to save the measured slit pitch, angle $\\theta$, and order displacement into your lab table.",
      actionType: "click",
      actionPrompt: "Click Record Observation to log the trial",
      placement: "top"
    }
  ],

  sandbox: [
    {
      id: "sb-step-1",
      selector: "#btn-add-ball",
      auxSelectors: ["#btn-add-box", "#btn-add-platform"],
      title: "Spawn a Rigid Body",
      category: "STEP 1 • OBJECT SPAWNER",
      description: "Click + Ball (or + Box / + Platform) to drop a dynamic rigid body onto the 2D physics canvas.",
      actionType: "click",
      actionPrompt: "Click + Ball to add a physics object",
      placement: "right"
    },
    {
      id: "sb-step-2",
      selector: "#sandbox-gravity",
      auxSelectors: ["#exp-sandbox-section .sandbox-planet-btn"],
      title: "Modify Global Gravity (g)",
      category: "STEP 2 • GRAVITY FIELD",
      description: "Drag the Gravity slider or tap a planetary preset (Moon, Mars, Zero-G) to alter free-fall acceleration.",
      actionType: "slider",
      actionPrompt: "Adjust the Gravity slider or choose a planet preset",
      placement: "right"
    },
    {
      id: "sb-step-3",
      selector: "#exp-sandbox-section .shc-dpad-btn",
      highlightSelector: "#sandbox-forces-deck-card",
      auxSelectors: ["#exp-sandbox-section .shc-dpad-btn", "#exp-sandbox-section .btn-kick", "#exp-sandbox-section .shc-btn-kick"],
      title: "Apply a Force or Impulse",
      category: "STEP 3 • DYNAMICS DECK",
      description: "Click a directional thrust arrow or Kick impulse button in the Forces Deck to accelerate the active object ($\\vec{a} = \\vec{F}/m$).",
      actionType: "click",
      actionPrompt: "Click any direction or Kick button in the Forces Deck",
      placement: "right"
    },
    {
      id: "sb-step-4",
      selector: "#btn-sandbox-run",
      title: "Toggle Run / Pause Physics",
      category: "STEP 4 • TIME CONTROL",
      description: "Click the Run/Pause simulation switch to inspect instantaneous velocity, kinetic energy ($KE$), and potential energy ($PE$) telemetry.",
      actionType: "click",
      actionPrompt: "Click the Run / Pause toggle button",
      placement: "bottom"
    }
  ],

  diode: [
    {
      id: "diode-step-1",
      selector: "#diode-power-toggle",
      title: "Switch ON DC Circuit Power",
      category: "STEP 1 • POWER SWITCH",
      description: "Flip the Master Power switch to energize the semiconductor diode characterization circuit.",
      actionType: "click",
      actionPrompt: "Click the ON/OFF power switch",
      placement: "bottom"
    },
    {
      id: "diode-step-2",
      selector: "#diode-btn-auto-fwd",
      auxSelectors: ["#diode-btn-auto-rev"],
      title: "Wire the Forward-Bias Circuit",
      category: "STEP 2 • CIRCUIT WIRING",
      description: "Click Auto Connect Forward to wire the DC source, P-N diode, milliammeter in series, and voltmeter in parallel.",
      actionType: "click",
      actionPrompt: "Click Auto Connect Forward to wire the bench",
      placement: "bottom"
    },
    {
      id: "diode-step-3",
      selector: "#diode-fwd-btn-inc",
      auxSelectors: ["#diode-fwd-btn-dec", "#diode-fwd-knob"],
      title: "Step Up Forward Voltage (Vf)",
      category: "STEP 3 • KNEE VOLTAGE",
      description: "Increase Forward Bias voltage past the silicon cut-in barrier ($\\sim 0.7\\text{ V}$) and watch the analog milliammeter needle deflect sharply.",
      actionType: "click",
      actionPrompt: "Click + to increase the Forward Voltage supply",
      placement: "top"
    },
    {
      id: "diode-step-4",
      selector: "#diode-btn-record",
      title: "Record V-I Observation",
      category: "STEP 4 • CHARACTERISTIC CURVE",
      description: "Click Record Observation to plot $(V_F, I_F)$ onto the 1st-quadrant V-I characteristic graph.",
      actionType: "click",
      actionPrompt: "Click Record Observation to log this V-I point",
      placement: "top"
    }
  ],

  "pof-attenuation": [
    {
      id: "pof-step-1",
      selector: "#pof-btn-power",
      title: "Switch ON Laser Optical Source",
      category: "STEP 1 • TRANSMITTER",
      description: "Energize the wavelength-tunable semiconductor laser source (450–660 nm) on the dual-rail optical bench.",
      actionType: "click",
      actionPrompt: "Click the Optical Source power switch",
      placement: "bottom"
    },
    {
      id: "pof-step-2",
      selector: "#pof-btn-measure",
      title: "Measure Output Optical Power (Pout)",
      category: "STEP 2 • POWER METER",
      description: "Press Measure P_out to verify transmitted optical power in mW/uW/nW and dBm on the digital power meter.",
      actionType: "click",
      actionPrompt: "Click Measure P_out",
      placement: "top"
    },
    {
      id: "pof-step-3",
      selector: "#pof-btn-connect",
      title: "Couple Optical Fibre Under Test",
      category: "STEP 3 • FIBRE LINK",
      description: "Toggle the FC connector coupling between the launch collimator and the buffered optical fibre.",
      actionType: "click",
      actionPrompt: "Click Fibre Connected / Disconnected",
      placement: "bottom"
    },
    {
      id: "pof-step-4",
      selector: "#pof-length-slider",
      title: "Adjust Fibre Length (L)",
      category: "STEP 4 • BEER-LAMBERT LOSS",
      description: "Vary optical fibre length ($0.10\\text{–}10.00\\text{ km}$) to observe exponential attenuation in transmitted power.",
      actionType: "slider",
      actionPrompt: "Move the Fibre Length slider",
      placement: "top"
    },
    {
      id: "pof-step-5",
      selector: "#pof-btn-record-obs",
      title: "Record Attenuation Observation",
      category: "STEP 5 • LOG TABLE",
      description: "Click Record Observation to log $L$, $P_{\\text{in}}$, $P_{\\text{out}}$, total loss (dB), and $\\alpha$ (dB/km).",
      actionType: "click",
      actionPrompt: "Click Record Observation",
      placement: "top"
    }
  ],

  planck: [
    {
      id: "planck-step-1",
      selector: "#pc-wl-slider",
      title: "Select LED Emission Wavelength",
      category: "STEP 1 • LED TEST FIXTURE",
      description: "Mount a preset LED (405–650 nm) or tune a custom wavelength to set its optical frequency $f = c/\\lambda$ and representative Shockley I-V model.",
      actionType: "slider",
      actionPrompt: "Adjust the LED wavelength slider or preset",
      placement: "left"
    },
    {
      id: "planck-step-2",
      selector: "#pc-vs-slider",
      title: "Adjust DC Power Supply Voltage",
      category: "STEP 2 • VARIABLE DC SUPPLY",
      description: "Increase supply voltage $V_s$ ($0\\text{–}5\\text{ V}$) and observe series ammeter current $I$, parallel LED voltage $V_{\\text{LED}}$, and LED luminescence.",
      actionType: "slider",
      actionPrompt: "Move the DC Supply Voltage slider",
      placement: "left"
    },
    {
      id: "planck-step-3",
      selector: "#pc-btn-sweep",
      title: "Run Sweep or Measure Threshold",
      category: "STEP 3 • THRESHOLD DETECTION",
      description: "Run an automatic voltage sweep (or tune manually to your criterion current $I_{\\text{th}}$) to extract the LED turn-on threshold voltage $V_{\\text{th}}$.",
      principle: "Practical LED turn-on threshold $V_{\\text{th}}$ exceeds or differs slightly from ideal $h\\nu/e$ due to series resistance, thermal energy $k_B T$, and diode current criteria.",
      expectedResult: "Shorter-wavelength (blue/violet) LEDs turn on at significantly higher threshold voltage than red LEDs.",
      actionType: "click",
      actionPrompt: "Click Run Automatic Sweep or adjust Vs",
      placement: "left"
    },
    {
      id: "planck-step-4",
      selector: "#pc-btn-record",
      title: "Record Multi-Wavelength Readings",
      category: "STEP 4 • REGRESSION FOR h",
      description: "Record $V_{\\text{th}}$ across multiple LED colours to plot $V_{\\text{th}}$ vs $f$ and compute Planck's constant $h = e \\cdot \\text{slope}$.",
      actionType: "click",
      actionPrompt: "Click Record Reading to log the LED",
      placement: "top"
    }
  ],

  "laser-divergence": [
    {
      id: "ld-step-1",
      selector: "#ld-power-switch",
      title: "Power ON Laser Emitter",
      category: "STEP 1 • GAUSSIAN BEAM",
      description: "Toggle the laser switch to emit a monochromatic Gaussian beam down the optical rail.",
      actionType: "click",
      actionPrompt: "Toggle the laser power switch",
      placement: "bottom"
    },
    {
      id: "ld-step-2",
      selector: "#exp-laser-divergence-section .ld-waist-preset-btn",
      highlightSelector: "#exp-laser-divergence-section .ld-subgroup-waist",
      auxSelectors: ["#exp-laser-divergence-section .ld-waist-preset-btn"],
      title: "Choose Beam Waist (w₀)",
      category: "STEP 2 • RAYLEIGH RANGE",
      description: "Pick an initial beam waist radius $w_0$ ($0.25$, $0.50$, or $0.75\\text{ mm}$) to control diffraction expansion rate $\\theta = \\frac{\\lambda}{\\pi w_0}$.",
      actionType: "click",
      actionPrompt: "Click a Beam Waist preset button",
      placement: "bottom"
    },
    {
      id: "ld-step-3",
      selector: "#ld-dist-slider",
      title: "Slide Screen Distance (L)",
      category: "STEP 3 • BEAM EXPANSION",
      description: "Move the detector screen along the graduated rail and observe spot diameter expansion on the millimeter reticle.",
      actionType: "slider",
      actionPrompt: "Move the Screen Distance slider",
      placement: "bottom"
    },
    {
      id: "ld-step-4",
      selector: "#ld-btn-record",
      title: "Record Spot Diameter",
      category: "STEP 4 • LINEAR FIT",
      description: "Click Record Observation to plot spot diameter $W(L)$ vs. distance and fit divergence angle.",
      actionType: "click",
      actionPrompt: "Click Record Observation",
      placement: "top"
    }
  ],

  "ultrasonic-sensor": [
    {
      id: "udm-tour-1",
      selector: "#udm-btn-power",
      title: "Verify Sensor 5 V Power & Apparatus",
      category: "STEP 1 • HC-SR04 MODULE",
      description: "Inspect the HC-SR04 module (VCC, TRIG, ECHO, GND) and MCU timer board. Confirm the 5 V excitation supply is ON.",
      principle: "An ultrasonic distance sensor emits an 8-cycle 40 kHz burst after receiving a $\\ge 10\\,\\mu\\text{s}$ TTL trigger pulse.",
      expectedResult: "With supply active, wave packets propagate from TX, reflect off the target, and return to RX.",
      actionType: "click",
      actionPrompt: "Click Sensor Power ON/OFF to confirm supply control",
      placement: "top"
    },
    {
      id: "udm-step-2",
      selector: "#udm-slider-dist",
      title: "Adjust Target Distance (d)",
      category: "STEP 2 • STANDOFF RANGE",
      description: "Move the Target Distance slider or drag the target block on the bench rail to a new standoff distance.",
      principle: "Round-trip time-of-flight satisfies $t = \\frac{2d}{v}$ so measured distance is $d = \\frac{v \\cdot t}{2}$ (divided by 2 for outbound + return travel).",
      expectedResult: "Increasing target distance widens the CH2 ECHO pulse linearly in microseconds.",
      actionType: "slider",
      actionPrompt: "Move the Target Distance slider",
      placement: "top"
    },
    {
      id: "udm-step-3",
      selector: "#udm-slider-temp",
      title: "Vary Ambient Air Temperature (T)",
      category: "STEP 3 • SPEED OF SOUND",
      description: "Adjust Air Temperature ($^\\circ\\text{C}$) and observe sound speed change under $v = 331.3 + 0.606\\,T\\;(\\text{m/s})$.",
      principle: "Warmer air increases speed of sound $v$, reducing physical echo transit time $t$ for the same target standoff.",
      expectedResult: "At $20^\\circ\\text{C}$ ($v = 343.42\\text{ m/s}$), a $100\\text{ cm}$ target gives $t \\approx 5824\\,\\mu\\text{s}$; warming to $40^\\circ\\text{C}$ shortens $t$.",
      actionType: "slider",
      actionPrompt: "Adjust the Air Temperature slider",
      placement: "top"
    },
    {
      id: "udm-step-4",
      selector: "#udm-btn-trigger-ping",
      title: "Trigger Time-of-Flight Measurement",
      category: "STEP 4 • PULSE & ECHO",
      description: "Click Measure Distance (Pulse) to emit a burst and lock the round-trip echo timing.",
      principle: "The timing oscilloscope captures CH1 trigger ($\\ge 10\\,\\mu\\text{s}$) and measures the high duration of CH2 echo.",
      expectedResult: "The digital readout updates calculated distance $d_{\\text{meas}}$, error %, and echo status.",
      actionType: "click",
      actionPrompt: "Click Measure Distance (Pulse)",
      placement: "bottom"
    },
    {
      id: "udm-step-5",
      selector: "#udm-select-surface",
      title: "Test Surface Reflectivity & Timeout in Advanced Controls",
      category: "STEP 5 • ECHO LOSS & TIMEOUT",
      description: "Change Target Material to test acoustic reflectivity or select No Target to observe a genuine echo timeout.",
      principle: "When no target returns an echo within timeout, a valid sensor reports timeout/no-echo rather than fabricating zero distance.",
      expectedResult: "Switching to No Target displays Timeout / No Echo on both the bench LCD and oscilloscope.",
      actionType: "select",
      actionPrompt: "Select a target material option",
      placement: "left"
    },
    {
      id: "udm-step-6",
      selector: "#udm-btn-record",
      title: "Record Calibration Observation",
      category: "STEP 6 • LOG & REGRESSION",
      description: "Click Record Reading to log $(d_{\\text{ref}}, t, v, d_{\\text{meas}})$ and plot the calibration curve.",
      principle: "Multi-point calibration fits $d_{\\text{meas}} = a \\cdot d_{\\text{ref}} + b$ to verify sensor linearity ($a \\approx 1$).",
      expectedResult: "The table increments and plotted points appear on the calibration graph.",
      actionType: "click",
      actionPrompt: "Click Record Reading",
      placement: "top"
    }
  ],

  "wedge-film": [
    {
      id: "wf-step-1",
      selector: "#wf-slider-wavelength",
      title: "Select Monochromatic Wavelength (λ)",
      category: "STEP 1 • ILLUMINATION SOURCE",
      description: "Tune the spectral source wavelength ($400\\text{–}700\\text{ nm}$) and see fringe spacing $\\beta = \\frac{\\lambda L}{2d}$ scale linearly with $\\lambda$.",
      actionType: "slider",
      actionPrompt: "Adjust the Wavelength slider",
      placement: "top"
    },
    {
      id: "wf-step-2",
      selector: "#wf-slider-length",
      title: "Modify Air Wedge Length (L)",
      category: "STEP 2 • WEDGE GEOMETRY",
      description: "Adjust wedge length $L$ between the glass plates to alter the air-film wedge angle $\\alpha \\approx d/L$.",
      actionType: "slider",
      actionPrompt: "Move the Wedge Length slider",
      placement: "top"
    },
    {
      id: "wf-step-3",
      selector: "#wf-slider-pos",
      auxSelectors: ["#wf-btn-align-fringe", "#wf-btn-step-fwd-fine", "#wf-btn-step-back-fine"],
      title: "Traverse Microscope Crosshairs (x)",
      category: "STEP 3 • FRINGE MICROMETRY",
      description: "Move the travelling microscope carriage across the straight, equally spaced parallel interference fringes to align the crosshair on a dark fringe center.",
      principle: "Unlike circular Newton's Rings, an air-wedge film of angle $\\theta = d/L$ forms straight parallel fringes of uniform width $\\beta = \\frac{\\lambda}{2\\mu\\theta\\cos r}$.",
      expectedResult: "Stepping one full fringe width shifts the observed order $m$ by 1 along a straight line.",
      actionType: "slider",
      actionPrompt: "Slide the Microscope Position (x) control",
      placement: "top"
    },
    {
      id: "wf-step-4",
      selector: "#wf-btn-record-deck",
      title: "Record Fringe Position",
      category: "STEP 4 • WIRE DIAMETER",
      description: "Click Record Observation to log dark fringe order $m$ and calculate spacer wire diameter $d$.",
      actionType: "click",
      actionPrompt: "Click Record Observation",
      placement: "top"
    }
  ],

  "newtons-rings": [
    {
      id: "nr-step-1",
      selector: "#nr-pos-slider",
      auxSelectors: ["#nr-btn-step-inc-fine", "#nr-btn-step-dec-fine"],
      title: "Traverse Microscope Crosshair",
      category: "STEP 1 • RING MICROMETRY",
      description: "Slide the travelling microscope radially from the dark central contact spot to measure concentric dark ring diameters $D_n$.",
      principle: "Under ideal contact ($t = 0$), reflected light exhibits a dark central spot due to the $\\pi$ ($\\lambda/2$) Stokes phase reversal at the denser lower glass plate.",
      expectedResult: "Measured ring diameters grow as $\\sqrt{n}$ while radial spacing decreases outward.",
      actionType: "slider",
      actionPrompt: "Move the Microscope Position slider",
      placement: "left"
    },
    {
      id: "nr-step-2",
      selector: "#nr-wl-slider",
      title: "Vary Illumination Wavelength (λ)",
      category: "STEP 2 • SPECTRAL LINE",
      description: "Adjust the monochromatic wavelength ($400\\text{–}700\\text{ nm}$) and see ring radii expand as $r_n = \\sqrt{n\\lambda R / \\mu}$.",
      actionType: "slider",
      actionPrompt: "Adjust the Wavelength slider",
      placement: "left"
    },
    {
      id: "nr-step-3",
      selector: "#nr-medium-select",
      title: "Change Inter-Lens Medium (μ)",
      category: "STEP 3 • REFRACTIVE INDEX",
      description: "Switch the medium between the plano-convex lens and flat plate (Air, Water, Oil) to observe how refractive index contracts the rings.",
      actionType: "select",
      actionPrompt: "Choose a medium from the dropdown",
      placement: "left"
    },
    {
      id: "nr-step-4",
      selector: "#nr-btn-record",
      title: "Record Ring Diameter",
      category: "STEP 4 • $D_n^2$ REGRESSION",
      description: "Click Record Measurement to log ring diameters and extract $\\lambda$ and $\\mu$ from the $D_n^2$ vs. $n$ plot.",
      actionType: "click",
      actionPrompt: "Click Record Measurement",
      placement: "top"
    }
  ],

  "rtd-sensor": [
    {
      id: "rtd-step-1",
      selector: "#rtd-sensor-select",
      title: "Select Platinum RTD Element",
      category: "STEP 1 • PROBE NOMINAL R0",
      description: "Choose Pt100 ($R_0 = 100\\,\\Omega$ at $0^\\circ\\text{C}$) or Pt1000 ($R_0 = 1000\\,\\Omega$ at $0^\\circ\\text{C}$).",
      principle: "IEC 60751 nominal resistance $R_0$ defines the resistance strictly at $0^\\circ\\text{C}$; resistance at any other temperature rises according to Callendar–Van Dusen.",
      expectedResult: "Pt1000 scales both $R(T)$ and sensitivity $\\Omega/^\\circ\\text{C}$ by a factor of 10 compared to Pt100.",
      actionType: "select",
      actionPrompt: "Select an RTD sensor type",
      placement: "left"
    },
    {
      id: "rtd-step-2",
      selector: "#rtd-temp-slider",
      title: "Vary Bath Temperature (T)",
      category: "STEP 2 • CALLENDAR-VAN DUSEN",
      description: "Adjust the thermal chamber temperature (including sub-zero below $0^\\circ\\text{C}$ or heated bath above $0^\\circ\\text{C}$).",
      principle: "For $T \\ge 0^\\circ\\text{C}$, $R(T)=R_0(1+AT+BT^2)$; for $T<0^\\circ\\text{C}$, the $C(T-100)T^3$ term applies.",
      expectedResult: "Higher temperature increases measured resistance $R$ and sensor voltage $V = I \\cdot R$.",
      actionType: "slider",
      actionPrompt: "Move the Bath Temperature slider",
      placement: "left"
    },
    {
      id: "rtd-step-3",
      selector: "#rtd-wiring-select",
      title: "Compare 2-Wire, 3-Wire & 4-Wire Connections",
      category: "STEP 3 • LEAD COMPENSATION",
      description: "Switch wiring configuration between 2-wire, 3-wire, and 4-wire Kelvin to inspect lead-resistance error.",
      principle: "2-wire adds series lead resistance $R_{\\text{lead,total}}$; 3-wire reduces matched lead error; ideal 4-wire Kelvin eliminates lead contribution.",
      expectedResult: "2-wire increases $R_{\\text{meas}}$ and causes a positive temperature offset, whereas 4-wire matches true element resistance.",
      actionType: "select",
      actionPrompt: "Select a wiring configuration",
      placement: "left"
    },
    {
      id: "rtd-step-4",
      selector: "#rtd-current-slider",
      title: "Inspect Constant-Current Excitation (I_ex)",
      category: "STEP 4 • V = I·R & SELF-HEATING",
      description: "Vary excitation current inside Advanced Controls and observe proportional change in DMM sensor voltage $V = I R$.",
      principle: "At $I = 1\\text{ mA}$ and $R = 100\\,\\Omega$, sensor voltage is $V = 0.001 \\times 100 = 0.1\\text{ V} = 100\\text{ mV}$.",
      expectedResult: "Doubling excitation current doubles $V_{\\text{sense}}$ while $R_{\\text{RTD}}$ stays fixed (unless self-heating is enabled).",
      actionType: "slider",
      actionPrompt: "Adjust the Excitation Current slider",
      placement: "left"
    },
    {
      id: "rtd-step-5",
      selector: "#rtd-mode-select",
      title: "Explore Resistance-to-Temperature Inversion",
      category: "STEP 5 • INVERSE SOLVER",
      description: "Switch Calculation Mode inside Advanced Controls to Mode B ($R \\to T$) to numerically invert measured resistance to temperature.",
      principle: "Non-linear quadratic/quartic Callendar–Van Dusen requires bounded numerical inversion rather than a crude single-slope linear fit.",
      expectedResult: "Entering $138.506\\,\\Omega$ for Pt100 recovers $T = 100.00^\\circ\\text{C}$.",
      actionType: "select",
      actionPrompt: "Change the Calculation Mode dropdown",
      placement: "left"
    },
    {
      id: "rtd-step-6",
      selector: "#rtd-btn-record",
      title: "Record & Verify Calibration Curves",
      category: "STEP 6 • LOGBOOK & GRAPHS",
      description: "Click Measure & Record Reading to log points, view $R(T)$, $T(R)$, and error plots, and fit platinum TCR $\\alpha$.",
      principle: "Fitting multiple readings between $0^\\circ\\text{C}$ and $100^\\circ\\text{C}$ extracts $\\alpha \\approx 0.00385\\;^\\circ\\text{C}^{-1}$.",
      expectedResult: "Observation row, linear fit line, and three graphs update together.",
      actionType: "click",
      actionPrompt: "Click Measure & Record Reading",
      placement: "top"
    }
  ],

  "plancks-constant-led": [
    {
      id: "pc-led-step-1",
      selector: "#pc-wl-slider",
      title: "Select LED Emission Wavelength",
      category: "STEP 1 • LED TEST FIXTURE",
      description: "Mount a preset LED (405–650 nm) or tune a custom wavelength to set its optical frequency $f = c/\\lambda$ and representative Shockley I-V model.",
      actionType: "slider",
      actionPrompt: "Adjust the LED wavelength slider or preset",
      placement: "left"
    },
    {
      id: "pc-led-step-2",
      selector: "#pc-vs-slider",
      title: "Adjust DC Power Supply Voltage",
      category: "STEP 2 • VARIABLE DC SUPPLY",
      description: "Increase supply voltage $V_s$ ($0\\text{–}5\\text{ V}$) and observe series ammeter current $I$, parallel LED voltage $V_{\\text{LED}}$, and LED luminescence.",
      actionType: "slider",
      actionPrompt: "Move the DC Supply Voltage slider",
      placement: "left"
    },
    {
      id: "pc-led-step-3",
      selector: "#pc-btn-sweep",
      title: "Run Sweep or Measure Threshold",
      category: "STEP 3 • THRESHOLD DETECTION",
      description: "Run an automatic voltage sweep (or tune manually to your criterion current $I_{\\text{th}}$) to extract the LED turn-on threshold voltage $V_{\\text{th}}$.",
      principle: "Practical LED turn-on threshold $V_{\\text{th}}$ exceeds or differs slightly from ideal $h\\nu/e$ due to series resistance, thermal energy $k_B T$, and diode current criteria.",
      expectedResult: "Shorter-wavelength (blue/violet) LEDs turn on at significantly higher threshold voltage than red LEDs.",
      actionType: "click",
      actionPrompt: "Click Run Automatic Sweep or adjust Vs",
      placement: "left"
    },
    {
      id: "pc-led-step-4",
      selector: "#pc-btn-record",
      title: "Record Multi-Wavelength Readings",
      category: "STEP 4 • REGRESSION FOR h",
      description: "Record $V_{\\text{th}}$ across multiple LED colours to plot $V_{\\text{th}}$ vs $f$ and compute Planck's constant $h = e \\cdot \\text{slope}$.",
      actionType: "click",
      actionPrompt: "Click Record Reading to log the LED",
      placement: "top"
    }
  ]
};

const TOUR_COMPLETION_SUMMARIES = {
  projectile: {
    learned: "Evaluated 2D parabolic kinematics under gravity with independent horizontal velocity and vertical free-fall.",
    relationships: "45° yields maximum horizontal range only under zero drag and equal launch/landing height (h0 = 0).",
    equations: "R = (v0^2 sin 2*theta)/g,   y(t) = h0 + v0*sin(theta)*t - (1/2)g*t^2"
  },
  optical: {
    learned: "Determined step-index fibre Numerical Aperture (NA), acceptance angle, and critical TIR angle.",
    relationships: "Higher core refractive index n1 widens acceptance cone; output divergence angle depends only on NA, not screen distance L.",
    equations: "NA = sqrt(n1^2 - n2^2) / n0 = W / sqrt(4L^2 + W^2)"
  },
  "colour-sensor": {
    learned: "Explored programmable light-to-frequency conversion (TCS3200 S2/S3 RGB filters and S0/S1 output scaling).",
    relationships: "Measured frequency decreases with distance and rises linearly with target reflectance and illumination intensity.",
    equations: "f_out proportional to E * R_spectral * scale(S0,S1)"
  },
  sandbox: {
    learned: "Investigated rigid-body Newtonian dynamics, gravitational acceleration, thrust impulses, and energy transfer.",
    relationships: "Applied net impulse changes momentum mv; total mechanical energy divides between kinetic KE and potential PE.",
    equations: "a = F_net / m,   KE = (1/2)mv^2,   PE = mgh"
  },
  "hall-effect": {
    learned: "Measured transverse Hall voltage across N-type and P-type semiconductors to identify carrier sign and concentration.",
    relationships: "Reversing magnetic field B or switching N-type vs P-type flips Hall voltage polarity.",
    equations: "V_H = (R_H * I * B) / t,   R_H = +- 1 / (n * e)"
  },
  diffraction: {
    learned: "Measured angular separation of principal spectral maxima using a plane transmission diffraction grating.",
    relationships: "Longer wavelength and higher grating ruling density N increase diffraction angle theta.",
    equations: "d * sin(theta_m) = m * lambda,   d = 1/N"
  },
  diode: {
    learned: "Plotted forward and reverse V-I characteristics of a semiconductor P-N junction.",
    relationships: "Current stays negligible until forward bias exceeds knee barrier (~0.7 V Si), then rises exponentially.",
    equations: "I = I_0 * (exp(V / (n * V_T)) - 1)"
  },
  "pof-attenuation": {
    learned: "Quantified optical power propagation loss in dB and attenuation coefficient alpha (dB/km) via Direct and Cutback methods.",
    relationships: "Transmitted power decays exponentially with length L; Cutback cancels fixed coupling/connector losses.",
    equations: "A(dB) = 10 log10(P_in / P_out),   P_out = P_in * 10^(-A/10)"
  },
  planck: {
    learned: "Determined Planck's constant h from multi-wavelength LED turn-on threshold voltages.",
    relationships: "Higher-frequency (shorter-wavelength) LEDs require larger turn-on voltage V_th; threshold differs from ideal h*nu/e by diode activation offsets.",
    equations: "e * V_th approx h * nu - phi_loss,   h = e * (dV_th / d_nu)"
  },
  "laser-divergence": {
    learned: "Measured Gaussian laser beam spot expansion along the propagation axis.",
    relationships: "Tighter beam waist w0 causes faster far-field divergence angle theta.",
    equations: "theta = lambda / (pi * w0),   w(z) = w0 * sqrt(1 + (z / z_R)^2)"
  },
  "ultrasonic-sensor": {
    learned: "Measured target standoff using 40 kHz pulse-echo time-of-flight and temperature-compensated sound speed.",
    relationships: "Higher air temperature increases sound speed v, shortening echo time at fixed distance; missing targets yield timeout.",
    equations: "d = (v * t) / 2,   v = 331.3 + 0.606 * T (m/s)"
  },
  "wedge-film": {
    learned: "Measured straight parallel fringes in an air wedge to compute wedge angle and thin spacer thickness.",
    relationships: "Fringe width beta increases with wavelength and longer wedge length L.",
    equations: "beta = lambda / (2 * mu * theta * cos r),   d = L * theta"
  },
  "newtons-rings": {
    learned: "Measured concentric interference ring diameters D_n; reflected light yields a dark center due to phase shift.",
    relationships: "Ring diameter squares (D_n^2) vary linearly with order n; refractive medium contracts ring size by 1/sqrt(mu).",
    equations: "D_n^2 = 4 * n * lambda * R / mu"
  },
  "rtd-sensor": {
    learned: "Characterized Pt100/Pt1000 resistance variation with temperature and compared 2-wire vs 3-wire vs 4-wire compensation.",
    relationships: "Resistance increases monotonically with T under Callendar-Van Dusen; 2-wire adds series lead resistance.",
    equations: "R(T) = R0[1 + A*T + B*T^2 + (T<0 ? C(T-100)T^3 : 0)],   V = I*R"
  }
};

// =========================================================================
// REUSABLE INTERACTIVE WALKTHROUGH CONTROLLER
// =========================================================================

class TutorialManager {
  constructor() {
    this.currentExpId = null;
    this.currentSteps = [];
    this.currentStepIndex = 0;
    this.isActive = false;
    this.isCompletedView = false;
    this._stepCompleted = false;
    this._stepAbortController = null;
    this._advanceTimer = null;
    this._repositionRaf = null;
    this._activeTargetEl = null;

    this.getActiveUserId = () => "guest";
    this.showToast = (msg) => console.log(msg);
    this.ensureTargetVisible = null;

    this.overlayEl = null;
    this.spotlightEl = null;
    this.cardEl = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleViewportChange = this.handleViewportChange.bind(this);
  }

  init({ getActiveUserId, showToast, ensureTargetVisible }) {
    if (typeof getActiveUserId === "function") {
      this.getActiveUserId = getActiveUserId;
    }
    if (typeof showToast === "function") {
      this.showToast = showToast;
    }
    if (typeof ensureTargetVisible === "function") {
      this.ensureTargetVisible = ensureTargetVisible;
    }

    this.createDomElements();
    window.addEventListener("resize", this.handleViewportChange);
    window.addEventListener("scroll", this.handleViewportChange, { passive: true, capture: true });
    window.addEventListener("keydown", this.handleKeyDown);
  }

  createDomElements() {
    if (document.getElementById("physix-tutorial-overlay")) {
      this.overlayEl = document.getElementById("physix-tutorial-overlay");
      this.spotlightEl = document.getElementById("physix-tutorial-spotlight");
      this.cardEl = document.getElementById("physix-tutorial-card");
      return;
    }

    const overlay = document.createElement("div");
    overlay.id = "physix-tutorial-overlay";
    overlay.className = "physix-tutorial-overlay hidden";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "false");
    overlay.setAttribute("aria-label", "PhysiX Interactive Guided Walkthrough");

    // Note: No blocking fullscreen backdrop here so highlighted controls stay directly interactive.
    const spotlight = document.createElement("div");
    spotlight.id = "physix-tutorial-spotlight";
    spotlight.className = "tutorial-spotlight";
    overlay.appendChild(spotlight);

    const card = document.createElement("div");
    card.id = "physix-tutorial-card";
    card.className = "tutorial-card";
    overlay.appendChild(card);

    document.body.appendChild(overlay);
    this.overlayEl = overlay;
    this.spotlightEl = spotlight;
    this.cardEl = card;
  }

  async maybeTriggerFirstTimeTutorial(expId, delayMs = 380) {
    const normalized = normalizeExpId(expId);
    if (this.isActive) return;

    this._triggerToken = (this._triggerToken || 0) + 1;
    const token = this._triggerToken;
    if (this._triggerTimer) {
      clearTimeout(this._triggerTimer);
      this._triggerTimer = null;
    }

    if (_authReadyPromise) {
      try {
        await Promise.race([
          _authReadyPromise,
          new Promise((r) => setTimeout(r, 650))
        ]);
      } catch (e) {}
    }

    if (token !== this._triggerToken || this.isActive) return;
    if (document.body.classList.contains("on-homepage") || document.body.classList.contains("on-standalone-page")) return;

    const userId = this.getActiveUserId();
    if (isExperimentTutorialCompleted(normalized, userId)) return;

    this._triggerTimer = setTimeout(() => {
      this._triggerTimer = null;
      if (token !== this._triggerToken || this.isActive) return;
      if (document.body.classList.contains("on-homepage") || document.body.classList.contains("on-standalone-page")) return;
      const currentUserId = this.getActiveUserId();
      if (isExperimentTutorialCompleted(normalized, currentUserId)) return;
      this.startTutorial(normalized, false);
    }, delayMs);
  }

  startTutorial(expId, force = false) {
    const normalized = normalizeExpId(expId);
    const steps = TUTORIAL_DEFINITIONS[normalized];

    if (!steps || steps.length === 0) {
      console.warn(`[Tutorial] No steps defined for experiment: ${normalized}`);
      return;
    }

    this.cleanupStepListeners();
    this.currentExpId = normalized;
    this.currentSteps = steps;
    this.currentStepIndex = 0;
    this.isActive = true;
    this.isCompletedView = false;
    this._stepCompleted = false;

    if (!this.overlayEl) {
      this.createDomElements();
    }

    this.overlayEl.classList.remove("hidden");
    document.body.classList.add("tutorial-active");
    this.renderCurrentStep();
  }

  cleanupStepListeners() {
    if (this._advanceTimer) {
      clearTimeout(this._advanceTimer);
      this._advanceTimer = null;
    }
    if (this._stepAbortController) {
      this._stepAbortController.abort();
      this._stepAbortController = null;
    }
    if (this._activeTargetEl) {
      this._activeTargetEl.classList.remove("tutorial-target-active");
      this._activeTargetEl = null;
    }
  }

  renderCurrentStep() {
    if (!this.isActive || !this.currentSteps || this.currentSteps.length === 0) return;

    this.cleanupStepListeners();

    if (this.isCompletedView) {
      this.renderCompletionView();
      return;
    }

    const step = this.currentSteps[this.currentStepIndex];
    if (!step) return;

    if (typeof step.tabAction === "function") {
      try { step.tabAction(); } catch (e) {}
    }

    let actionTargetEl = document.querySelector(step.selector);
    let highlightTargetEl = document.querySelector(step.highlightSelector || step.selector) || actionTargetEl;

    // Auto-expand Advanced Controls Drawer or collapsible section if control resides there
    if ((actionTargetEl || highlightTargetEl) && typeof this.ensureTargetVisible === "function") {
      try {
        this.ensureTargetVisible(actionTargetEl || highlightTargetEl);
      } catch {}
    }

    // Missing-selector safe guard: gracefully skip missing step without crashing
    if (!actionTargetEl && !highlightTargetEl) {
      if (this.currentStepIndex < this.currentSteps.length - 1) {
        this.currentStepIndex++;
        this.renderCurrentStep();
        return;
      }
      this.showCompletionView();
      return;
    }

    const isActionRequired = step.required !== false && Boolean(actionTargetEl);

    // If a selector is missing in DOM for any reason, don't trap the user
    this._stepCompleted = !isActionRequired;

    const totalSteps = this.currentSteps.length;
    const stepNum = this.currentStepIndex + 1;
    const isFirstStep = this.currentStepIndex === 0;
    const isLastStep = this.currentStepIndex === totalSteps - 1;
    const waitLabel = step.actionPrompt || "Perform the highlighted action to continue";

    this.cardEl.innerHTML = `
      <div class="tutorial-card-header">
        <div class="tutorial-card-meta">
          <span class="tutorial-badge">${step.category || `STEP ${stepNum}`}</span>
          <span class="tutorial-counter">Step ${stepNum} of ${totalSteps}</span>
        </div>
        <button type="button" class="tutorial-close-btn" id="tutorial-btn-close" title="Exit Walkthrough" aria-label="Exit Walkthrough">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div class="tutorial-card-body">
        <h3 class="tutorial-card-title">${step.title}</h3>
        <p class="tutorial-card-desc">${renderMathInText(step.description)}</p>
        ${step.principle ? `<div class="tutorial-principle"><strong>Principle:</strong> ${renderMathInText(step.principle)}</div>` : ""}
        ${step.expectedResult ? `<div class="tutorial-expected"><strong>Expected Result:</strong> ${renderMathInText(step.expectedResult)}</div>` : ""}
      </div>

      <div id="tutorial-action-status" class="tutorial-action-status ${this._stepCompleted ? "is-done" : "is-waiting"}">
        <span class="tutorial-status-dot"></span>
        <span id="tutorial-action-status-text">${this._stepCompleted ? "Ready to continue" : waitLabel}</span>
      </div>

      <div class="tutorial-card-progress">
        <div class="tutorial-progress-bar">
          <div class="tutorial-progress-fill" style="width: ${(stepNum / totalSteps) * 100}%"></div>
        </div>
      </div>

      <div class="tutorial-card-footer">
        <div class="tutorial-btn-group-left">
          <button type="button" class="tutorial-btn tutorial-btn-skip" id="tutorial-btn-skip">
            Exit
          </button>
          <button type="button" class="tutorial-btn tutorial-btn-restart" id="tutorial-btn-restart" title="Restart Walkthrough">
            Restart
          </button>
        </div>
        <div class="tutorial-btn-group">
          ${!isFirstStep ? `
            <button type="button" class="tutorial-btn tutorial-btn-back" id="tutorial-btn-back">
              Previous
            </button>
          ` : ""}
          <button type="button" class="tutorial-btn tutorial-btn-skip-step" id="tutorial-btn-skip-step" title="Skip this step and advance">
            Skip Step
          </button>
          <button type="button" class="tutorial-btn tutorial-btn-next ${isLastStep ? "tutorial-btn-finish" : ""} ${this._stepCompleted ? "" : "tutorial-btn-locked"}" id="tutorial-btn-next" ${this._stepCompleted ? "" : "disabled"}>
            ${isLastStep ? "Complete" : "Next"}
          </button>
        </div>
      </div>
    `;

    document.getElementById("tutorial-btn-close")?.addEventListener("click", () => this.skipTutorial());
    document.getElementById("tutorial-btn-skip")?.addEventListener("click", () => this.skipTutorial());
    document.getElementById("tutorial-btn-restart")?.addEventListener("click", () => this.restartTutorial());
    document.getElementById("tutorial-btn-back")?.addEventListener("click", () => this.prevStep());
    document.getElementById("tutorial-btn-skip-step")?.addEventListener("click", () => this.skipStep());
    document.getElementById("tutorial-btn-next")?.addEventListener("click", () => {
      if (!this._stepCompleted) {
        this.showToast(waitLabel);
        return;
      }
      if (isLastStep) {
        this.showCompletionView();
      } else {
        this.nextStep();
      }
    });

    renderMathInDOM(this.cardEl);

    if (highlightTargetEl) {
      this._activeTargetEl = highlightTargetEl;
      highlightTargetEl.classList.add("tutorial-target-active");
      const inSimMode = document.body.classList.contains("sim-mode-active");
      highlightTargetEl.scrollIntoView({
        behavior: inSimMode ? "instant" : "smooth",
        block: inSimMode ? "nearest" : "center",
        inline: "nearest"
      });
    }

    this.updatePositioning(highlightTargetEl, step.placement);
    requestAnimationFrame(() => {
      if (this.isActive && !this.isCompletedView) {
        this.updatePositioning(highlightTargetEl, step.placement);
      }
    });
    setTimeout(() => {
      if (this.isActive && !this.isCompletedView) {
        this.updatePositioning(highlightTargetEl, step.placement);
      }
    }, 180);

    if (isActionRequired && actionTargetEl) {
      this.bindStepAction(step, actionTargetEl);
    }
  }

  bindStepAction(step, actionTargetEl) {
    this._stepAbortController = new AbortController();
    const { signal } = this._stepAbortController;
    const actionType = step.actionType || "click";
    const baselineValue = "value" in actionTargetEl ? String(actionTargetEl.value) : null;

    const completeAction = (customMsg) => {
      if (this._stepCompleted || !this.isActive) return;
      this._stepCompleted = true;
      if (this._stepAbortController) {
        this._stepAbortController.abort();
        this._stepAbortController = null;
      }

      const statusBox = document.getElementById("tutorial-action-status");
      const statusText = document.getElementById("tutorial-action-status-text");
      const nextBtn = document.getElementById("tutorial-btn-next");
      const isLastStep = this.currentStepIndex === this.currentSteps.length - 1;

      if (statusBox) {
        statusBox.classList.remove("is-waiting");
        statusBox.classList.add("is-done");
      }
      if (statusText) {
        statusText.textContent = customMsg || (isLastStep ? "Step completed! Finishing walkthrough..." : "Step completed! Moving to next step...");
      }
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.classList.remove("tutorial-btn-locked");
      }

      this._advanceTimer = setTimeout(() => {
        if (!this.isActive || this.isCompletedView) return;
        if (isLastStep) {
          this.showCompletionView();
        } else {
          this.currentStepIndex++;
          this.renderCurrentStep();
        }
      }, 650);
    };

    if (actionType === "slider") {
      const handleSliderChange = () => {
        if (baselineValue === null || String(actionTargetEl.value) !== baselineValue) {
          completeAction();
        }
      };
      actionTargetEl.addEventListener("input", handleSliderChange, { signal });
      actionTargetEl.addEventListener("change", handleSliderChange, { signal });

      if (Array.isArray(step.auxSelectors)) {
        step.auxSelectors.forEach((sel) => {
          document.querySelectorAll(sel).forEach((el) => {
            el.addEventListener("click", () => {
              setTimeout(() => {
                if (baselineValue === null || String(actionTargetEl.value) !== baselineValue) {
                  completeAction();
                } else {
                  // Preset matched existing default value, still reflects intentional user preset click
                  completeAction();
                }
              }, 20);
            }, { signal });
          });
        });
      }
    } else if (actionType === "select") {
      actionTargetEl.addEventListener("change", () => {
        if (baselineValue === null || String(actionTargetEl.value) !== baselineValue) {
          completeAction();
        }
      }, { signal });
    } else {
      // click or toggle
      const targets = [actionTargetEl];
      if (Array.isArray(step.auxSelectors)) {
        step.auxSelectors.forEach((sel) => {
          document.querySelectorAll(sel).forEach((el) => targets.push(el));
        });
      }
      const uniqueTargets = [...new Set(targets)];
      uniqueTargets.forEach((el) => {
        el.addEventListener("click", () => {
          setTimeout(() => completeAction(), 30);
        }, { signal });
        el.addEventListener("change", () => {
          setTimeout(() => completeAction(), 30);
        }, { signal });
      });
    }
  }

  showCompletionView() {
    this.isCompletedView = true;
    const userId = this.getActiveUserId();
    if (this.currentExpId) {
      markExperimentTutorialCompleted(this.currentExpId, userId);
    }
    // Notify the host app so the first-time guided-tour XP reward can be awarded exactly once
    try {
      window.dispatchEvent(new CustomEvent("physix:tutorial-completed", {
        detail: { expId: this.currentExpId, expName: getExperimentFriendlyName(this.currentExpId) }
      }));
    } catch (e) { }
    this.renderCompletionView();
  }

  renderCompletionView() {
    this.cleanupStepListeners();
    this.spotlightEl.style.opacity = "0";
    this.cardEl.classList.add("centered");
    this.cardEl.style.top = "50%";
    this.cardEl.style.left = "50%";
    this.cardEl.style.transform = "translate(-50%, -50%)";

    const expName = getExperimentFriendlyName(this.currentExpId);
    const total = this.currentSteps.length;
    const summary = TOUR_COMPLETION_SUMMARIES[this.currentExpId] || {
      learned: `Completed core operating workflow for ${expName}.`,
      relationships: "Observed how apparatus parameters govern the output measurements.",
      equations: "Refer to Theory & Equations panel below."
    };

    this.cardEl.innerHTML = `
      <div class="tutorial-card-header">
        <div class="tutorial-card-meta">
          <span class="tutorial-badge">EXPERIMENT COMPLETED</span>
          <span class="tutorial-counter">${total} / ${total} Steps</span>
        </div>
        <button type="button" class="tutorial-close-btn" id="tutorial-btn-close" title="Close" aria-label="Close Walkthrough">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div class="tutorial-complete-banner">
        <div class="tutorial-complete-icon">&#10003;</div>
        <div>
          <strong style="display:block;font-size:0.95rem;">Experiment Completed: ${expName}</strong>
          <span style="font-size:0.82rem;">Guided procedure complete — record observations to log your findings.</span>
        </div>
      </div>

      <div class="tutorial-card-body">
        <div class="tutorial-completion-summary">
          <div><strong>What You Learned:</strong> ${summary.learned}</div>
          <div><strong>Observed Relationship:</strong> ${summary.relationships}</div>
          <div class="tutorial-summary-eq"><strong>Key Equation:</strong> ${summary.equations}</div>
        </div>
      </div>

      <div class="tutorial-card-progress">
        <div class="tutorial-progress-bar">
          <div class="tutorial-progress-fill" style="width: 100%; background: #10B981;"></div>
        </div>
      </div>

      <div class="tutorial-card-footer">
        <div class="tutorial-btn-group-left">
          <button type="button" class="tutorial-btn tutorial-btn-back" id="tutorial-btn-restart">
            Restart Walkthrough
          </button>
        </div>
        <div class="tutorial-btn-group">
          <button type="button" class="tutorial-btn tutorial-btn-finish" id="tutorial-btn-done">
            Explore Freely
          </button>
        </div>
      </div>
    `;

    document.getElementById("tutorial-btn-close")?.addEventListener("click", () => this.finishTutorial(true));
    document.getElementById("tutorial-btn-done")?.addEventListener("click", () => this.finishTutorial(false));
    document.getElementById("tutorial-btn-restart")?.addEventListener("click", () => this.restartTutorial());
  }

  restartTutorial() {
    this.cleanupStepListeners();
    this.isCompletedView = false;
    this.currentStepIndex = 0;
    this._stepCompleted = false;
    this.renderCurrentStep();
  }

  updatePositioning(targetEl, preferredPlacement = "bottom") {
    if (!targetEl || !this.isElementVisible(targetEl)) {
      this.spotlightEl.style.opacity = "0";
      this.cardEl.classList.add("centered");
      this.cardEl.style.top = "50%";
      this.cardEl.style.left = "50%";
      this.cardEl.style.transform = "translate(-50%, -50%)";
      return;
    }

    this.cardEl.classList.remove("centered");
    this.cardEl.style.transform = "none";
    this.spotlightEl.style.opacity = "1";

    const rect = targetEl.getBoundingClientRect();
    const PADDING = 8;
    const spotTop = Math.max(4, rect.top - PADDING);
    const spotLeft = Math.max(4, rect.left - PADDING);
    const spotWidth = Math.min(window.innerWidth - 8, rect.width + PADDING * 2);
    const spotHeight = Math.min(window.innerHeight - 8, rect.height + PADDING * 2);

    this.spotlightEl.style.top = `${spotTop}px`;
    this.spotlightEl.style.left = `${spotLeft}px`;
    this.spotlightEl.style.width = `${spotWidth}px`;
    this.spotlightEl.style.height = `${spotHeight}px`;

    const cardRect = this.cardEl.getBoundingClientRect();
    const cardWidth = cardRect.width || 360;
    const cardHeight = cardRect.height || 240;
    const margin = 14;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let cardLeft = 0;
    let cardTop = 0;
    const isCompactLandscape = (viewportW <= 960 && viewportH <= 620) ||
      (document.body.classList.contains("sim-mode-active") && viewportW > viewportH);
    const edgePad = isCompactLandscape ? 10 : 12;

    if (isCompactLandscape) {
      const spotCenterX = spotLeft + spotWidth / 2;
      if (spotCenterX > viewportW * 0.52) {
        cardLeft = edgePad;
      } else {
        cardLeft = Math.max(edgePad, viewportW - cardWidth - edgePad);
      }
      cardTop = spotTop + spotHeight / 2 - cardHeight / 2;
    } else if (viewportW <= 680) {
      cardLeft = Math.max(12, (viewportW - cardWidth) / 2);
      const spaceAbove = spotTop;
      const spaceBelow = viewportH - (spotTop + spotHeight);
      if (spaceAbove >= cardHeight + margin || spotTop > viewportH * 0.45) {
        cardTop = Math.max(12, spotTop - cardHeight - margin);
      } else {
        cardTop = Math.min(viewportH - cardHeight - 12, spotTop + spotHeight + margin);
      }
      if (spaceBelow < cardHeight + margin && spaceAbove < cardHeight + margin) {
        cardTop = spotTop > viewportH / 2 ? 12 : viewportH - cardHeight - 12;
      }
    } else {
      let placement = preferredPlacement;
      const spaceBelow = viewportH - (spotTop + spotHeight);
      const spaceAbove = spotTop;
      const spaceRight = viewportW - (spotLeft + spotWidth);
      const spaceLeft = spotLeft;

      if (placement === "bottom" && spaceBelow < cardHeight + margin && spaceAbove > spaceBelow) {
        placement = "top";
      } else if (placement === "top" && spaceAbove < cardHeight + margin && spaceBelow > spaceAbove) {
        placement = "bottom";
      } else if (placement === "right" && spaceRight < cardWidth + margin && spaceLeft > spaceRight) {
        placement = "left";
      } else if (placement === "left" && spaceLeft < cardWidth + margin && spaceRight > spaceLeft) {
        placement = "right";
      }

      if (placement === "bottom") {
        cardTop = spotTop + spotHeight + margin;
        cardLeft = spotLeft + spotWidth / 2 - cardWidth / 2;
      } else if (placement === "top") {
        cardTop = spotTop - cardHeight - margin;
        cardLeft = spotLeft + spotWidth / 2 - cardWidth / 2;
      } else if (placement === "right") {
        cardLeft = spotLeft + spotWidth + margin;
        cardTop = spotTop + spotHeight / 2 - cardHeight / 2;
      } else {
        cardLeft = spotLeft - cardWidth - margin;
        cardTop = spotTop + spotHeight / 2 - cardHeight / 2;
      }
    }

    const clampedLeft = Math.max(edgePad, Math.min(viewportW - cardWidth - edgePad, cardLeft));
    const clampedTop = Math.max(edgePad, Math.min(viewportH - cardHeight - edgePad, cardTop));
    this.cardEl.style.left = `${clampedLeft}px`;
    this.cardEl.style.top = `${clampedTop}px`;
  }

  isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  nextStep() {
    if (!this._stepCompleted) {
      const step = this.currentSteps[this.currentStepIndex];
      this.showToast(step?.actionPrompt || "Please complete the current step first.");
      return;
    }
    if (this.currentStepIndex < this.currentSteps.length - 1) {
      this.currentStepIndex++;
      this.renderCurrentStep();
    } else {
      this.showCompletionView();
    }
  }

  skipStep() {
    this.cleanupStepListeners();
    if (this.currentStepIndex < this.currentSteps.length - 1) {
      this.currentStepIndex++;
      this.renderCurrentStep();
    } else {
      this.showCompletionView();
    }
  }

  prevStep() {
    if (this.isCompletedView) {
      this.isCompletedView = false;
      this.renderCurrentStep();
      return;
    }
    if (this.currentStepIndex > 0) {
      this.currentStepIndex--;
      this.renderCurrentStep();
    }
  }

  skipTutorial() {
    const userId = this.getActiveUserId();
    if (this.currentExpId) {
      markExperimentTutorialCompleted(this.currentExpId, userId);
    }
    this.destroyTour();
    this.showToast("Walkthrough closed. Replay anytime via Guided Tour.");
  }

  finishTutorial(silent = false) {
    const userId = this.getActiveUserId();
    if (this.currentExpId) {
      markExperimentTutorialCompleted(this.currentExpId, userId);
    }
    this.destroyTour();
    if (!silent) {
      this.showToast(`${getExperimentFriendlyName(this.currentExpId)} Walkthrough Completed!`);
    }
  }

  destroyTour() {
    this._triggerToken = (this._triggerToken || 0) + 1;
    if (this._triggerTimer) {
      clearTimeout(this._triggerTimer);
      this._triggerTimer = null;
    }
    this.cleanupStepListeners();
    this.isActive = false;
    this.isCompletedView = false;
    if (this.overlayEl) {
      this.overlayEl.classList.add("hidden");
    }
    document.body.classList.remove("tutorial-active");
  }

  handleKeyDown(e) {
    if (!this.isActive) return;

    if (e.key === "Escape") {
      e.preventDefault();
      this.skipTutorial();
    } else if (e.key === "ArrowRight" && !this.isCompletedView) {
      if (this._stepCompleted) {
        e.preventDefault();
        this.nextStep();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      this.prevStep();
    }
  }

  handleViewportChange() {
    if (!this.isActive || this.isCompletedView || !this.currentSteps) return;
    if (this._repositionRaf) cancelAnimationFrame(this._repositionRaf);
    this._repositionRaf = requestAnimationFrame(() => {
      const step = this.currentSteps[this.currentStepIndex];
      if (!step) return;
      const targetEl = document.querySelector(step.highlightSelector || step.selector);
      this.updatePositioning(targetEl, step.placement);
    });
  }
}

export const tutorialManager = new TutorialManager();
