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
  if (expId === "planck" || expId === "plancks-constant" || expId === "planck-constant") return "planck";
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
    case "planck": return "Planck's Constant Experiment";
    case "laser-divergence": return "Laser Beam Divergence";
    case "ultrasonic-sensor": return "Ultrasonic Sensor (UDM)";
    case "wedge-film": return "Wedge-Shaped Film";
    case "newtons-rings": return "Newton's Rings";
    case "rtd-sensor": return "RTD Sensors (Pt100 / Pt1000)";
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
      description: "Change the Launch Angle ($\\theta$) slider between $0^\\circ$ and $90^\\circ$. Notice how the cannon barrel tilts and predicts the trajectory arc ($45^\\circ$ maximizes level-ground range).",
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
      description: "Adjust the magnetic flux density $B$ (Tesla) and observe the linear response of $V_H = \\frac{R_H I B}{t}$.",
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
      title: "Switch ON 650 nm Optical Source",
      category: "STEP 1 • TRANSMITTER",
      description: "Energize the stabilized 650 nm LED optical transmitter on the bench rail.",
      actionType: "click",
      actionPrompt: "Click the Optical Source power switch",
      placement: "bottom"
    },
    {
      id: "pof-step-2",
      selector: "#pof-btn-measure",
      title: "Measure Baseline Input Power (Pin)",
      category: "STEP 2 • REFERENCE CALIBRATION",
      description: "Press MEASURE POWER in Reference mode to record baseline coupled power before attaching long fiber spans.",
      actionType: "click",
      actionPrompt: "Click MEASURE POWER to capture P_in",
      placement: "top"
    },
    {
      id: "pof-step-3",
      selector: "#pof-btn-connect",
      title: "Connect Plastic Optical Fiber",
      category: "STEP 3 • POF LINK",
      description: "Click Connect Fiber to bridge the 1 mm PMMA plastic optical fiber between transmitter and receiver couplers.",
      actionType: "click",
      actionPrompt: "Click Connect Fiber",
      placement: "bottom"
    },
    {
      id: "pof-step-4",
      selector: "#pof-length-slider",
      title: "Adjust Fiber Length (L)",
      category: "STEP 4 • BEER-LAMBERT LOSS",
      description: "Vary fiber length ($1.0\\text{–}25.0\\text{ m}$) to observe exponential attenuation in transmitted power.",
      actionType: "slider",
      actionPrompt: "Move the Fiber Length slider",
      placement: "top"
    },
    {
      id: "pof-step-5",
      selector: "#pof-btn-record-obs",
      title: "Record Attenuation Observation",
      category: "STEP 5 • LOG TABLE",
      description: "Click Record Observation to log $L$, $P_{\\text{in}}$, $P_{\\text{out}}$, and attenuation rate $\\alpha$ (dB/km).",
      actionType: "click",
      actionPrompt: "Click Record Observation",
      placement: "top"
    }
  ],

  planck: [
    {
      id: "planck-step-1",
      selector: "#planck-btn-power-dc",
      title: "Power ON Photocell Bench",
      category: "STEP 1 • DC EXCITATION",
      description: "Ensure the DC Voltage Supply is active so you can measure photocurrent vs. retarding potential.",
      actionType: "click",
      actionPrompt: "Click the DC Power button",
      placement: "bottom"
    },
    {
      id: "planck-step-2",
      selector: "#planck-cathode-select",
      title: "Choose Cathode Target Metal",
      category: "STEP 2 • WORK FUNCTION (Φ)",
      description: "Select a photosensitive cathode material (Cesium, Sodium, Potassium, or Calcium) to observe how work function $\\Phi$ shifts stopping potential $V_0$.",
      actionType: "select",
      actionPrompt: "Select a different cathode material from the dropdown",
      placement: "left"
    },
    {
      id: "planck-step-3",
      selector: "#planck-volt-slider",
      auxSelectors: ["#planck-btn-v-dec-fine", "#planck-btn-v-inc-fine"],
      title: "Sweep Retarding Voltage",
      category: "STEP 3 • STOPPING POTENTIAL",
      description: "Slide the stopping voltage negative until measured photocurrent drops to zero ($eV_0 = h\\nu - \\Phi$).",
      actionType: "slider",
      actionPrompt: "Move the Voltage slider (or click fine ±0.02V step)",
      placement: "left"
    },
    {
      id: "planck-step-4",
      selector: "#planck-btn-record",
      title: "Log Frequency vs. V0 Point",
      category: "STEP 4 • EXTRACT PLANCK'S h",
      description: "Click Record Data Point to add $(\\nu, V_0)$ to your regression plot for calculating Planck's constant $h$.",
      actionType: "click",
      actionPrompt: "Click Record Data Point",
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
      id: "udm-step-1",
      selector: "#udm-slider-dist",
      title: "Position Target Reflector (d)",
      category: "STEP 1 • STANDOFF RANGE",
      description: "Adjust Target Reflector Distance along the acoustic bench ($5\\text{–}300\\text{ cm}$) and watch the 40 kHz echo transit time shift on the oscilloscope.",
      actionType: "slider",
      actionPrompt: "Move the Target Distance slider",
      placement: "top"
    },
    {
      id: "udm-step-2",
      selector: "#udm-slider-temp",
      title: "Modulate Air Temperature (T)",
      category: "STEP 2 • SPEED OF SOUND",
      description: "Vary ambient temperature ($-10^\\circ\\text{C}$ to $+50^\\circ\\text{C}$) to see how $v(T) = 331.3\\sqrt{1 + T/273.15}$ shifts acoustic time-of-flight.",
      actionType: "slider",
      actionPrompt: "Adjust the Ambient Temperature slider",
      placement: "top"
    },
    {
      id: "udm-step-3",
      selector: "#udm-btn-trigger-ping",
      title: "Trigger Ultrasonic Burst",
      category: "STEP 3 • TIME OF FLIGHT",
      description: "Fire a 10 µs ultrasonic burst and inspect Channel 1 (trigger) and Channel 2 (echo pulse) on the oscilloscope.",
      actionType: "click",
      actionPrompt: "Click Trigger Ping to emit an ultrasonic pulse",
      placement: "bottom"
    },
    {
      id: "udm-step-4",
      selector: "#udm-btn-record",
      title: "Record Calibration Reading",
      category: "STEP 4 • CALIBRATION CURVE",
      description: "Click Record Reading to append distance telemetry and generate the linear calibration fit.",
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
      description: "Move the travelling microscope carriage across the parallel interference fringes to align the crosshair on a dark fringe center.",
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
      title: "Choose Platinum RTD Element",
      category: "STEP 1 • SENSOR ELEMENT",
      description: "Select Pt100 ($R_0 = 100\\,\\Omega$) or Pt1000 ($R_0 = 1000\\,\\Omega$) to configure the Callendar–Van Dusen bridge element.",
      actionType: "select",
      actionPrompt: "Select an RTD type from the dropdown",
      placement: "left"
    },
    {
      id: "rtd-step-2",
      selector: "#rtd-temp-slider",
      title: "Sweep Bath Temperature (T)",
      category: "STEP 2 • THERMAL BATH",
      description: "Adjust thermal bath temperature ($-50^\\circ\\text{C}$ to $+250^\\circ\\text{C}$) and watch platinum resistance rise linearly.",
      actionType: "slider",
      actionPrompt: "Move the Temperature slider",
      placement: "left"
    },
    {
      id: "rtd-step-3",
      selector: "#rtd-current-slider",
      title: "Test Excitation & Self-Heating",
      category: "STEP 3 • EXCITATION CURRENT",
      description: "Adjust probe excitation current ($0.5\\text{–}5.0\\text{ mA}$) to observe Joule self-heating offset $\\Delta T_{\\text{sh}} = I^2 R / \\delta$.",
      actionType: "slider",
      actionPrompt: "Adjust the Excitation Current slider",
      placement: "left"
    },
    {
      id: "rtd-step-4",
      selector: "#rtd-btn-record",
      title: "Record Resistance Point",
      category: "STEP 4 • CALLENDAR–VAN DUSEN",
      description: "Click Record Reading to plot $R(T)$ vs. $T$ and compute temperature coefficient of resistance ($\\alpha$).",
      actionType: "click",
      actionPrompt: "Click Record Reading",
      placement: "top"
    }
  ]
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

    this.overlayEl = null;
    this.spotlightEl = null;
    this.cardEl = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleViewportChange = this.handleViewportChange.bind(this);
  }

  init({ getActiveUserId, showToast }) {
    if (typeof getActiveUserId === "function") {
      this.getActiveUserId = getActiveUserId;
    }
    if (typeof showToast === "function") {
      this.showToast = showToast;
    }

    this.createDomElements();
    window.addEventListener("resize", this.handleViewportChange);
    window.addEventListener("scroll", this.handleViewportChange, { passive: true });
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

    const actionTargetEl = document.querySelector(step.selector);
    const highlightTargetEl = document.querySelector(step.highlightSelector || step.selector) || actionTargetEl;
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
      highlightTargetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }

    this.updatePositioning(highlightTargetEl, step.placement);
    setTimeout(() => {
      if (this.isActive && !this.isCompletedView) {
        this.updatePositioning(highlightTargetEl, step.placement);
      }
    }, 240);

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

    this.cardEl.innerHTML = `
      <div class="tutorial-card-header">
        <div class="tutorial-card-meta">
          <span class="tutorial-badge">WALKTHROUGH COMPLETE</span>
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
          <strong style="display:block;font-size:0.95rem;">${expName} Ready</strong>
          <span style="font-size:0.82rem;">All interactive steps completed successfully.</span>
        </div>
      </div>

      <div class="tutorial-card-body">
        <p class="tutorial-card-desc">
          You have practiced the core controls for ${expName}. Feel free to experiment freely with any parameters, record observations, or test yourself with the Physics Quiz.
        </p>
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

    if (viewportW <= 680) {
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

    const clampedLeft = Math.max(12, Math.min(viewportW - cardWidth - 12, cardLeft));
    const clampedTop = Math.max(12, Math.min(viewportH - cardHeight - 12, cardTop));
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
