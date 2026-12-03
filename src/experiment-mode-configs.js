/**
 * PhysiX — Declarative Simulation Mode Configurations for All 14 Experiments
 * Defines 2-4 essential Basic Controls, Compact Measurement Summary, and
 * Collapsible Categorized Advanced Controls Drawer groups per experiment.
 */

export function registerAllSimulationModeConfigs(simulationModeManager) {
  // 1. PROJECTILE MOTION
  simulationModeManager.registerConfig("projectile", {
    code: "EXP-01",
    title: "2D Projectile Motion",
    stageRootSelector: ".dashboard",
    leftCardSelector: ".simulation-card",
    rightCardSelector: "aside.controls-card",
    resetSelector: "#reset",
    getStatus: () => ({ text: "Kinematics Ready", active: true }),
    basicControlSelectors: [
      "aside.controls-card .control-group:nth-of-type(1)", // Initial Velocity
      "aside.controls-card .control-group:nth-of-type(2)", // Launch Angle
      "aside.controls-card .control-group:nth-of-type(3)"  // Initial Height
    ],
    basicActionSelectors: ["#launch", "#reset"],
    summaryItems: [
      { label: "Max Height", selector: "#res-max-height" },
      { label: "Flight Time", selector: "#res-flight-time" },
      { label: "Range", selector: "#res-range" },
      { label: "Impact Vel", selector: "#res-impact-vel" }
    ],
    advancedCategories: [
      {
        id: "env",
        title: "Environmental Conditions (Gravity)",
        description: "Select Earth, Moon, Mars, or Jupiter gravitational acceleration.",
        defaultOpen: true,
        selectors: ["aside.controls-card .control-group:nth-of-type(4)"]
      },
      {
        id: "viz",
        title: "Display & Visualization Overlays",
        description: "Toggle velocity vectors, ghost traces, and target markers.",
        defaultOpen: true,
        selectors: ["aside.controls-card .toggles-group", "#btn-randomize-target"]
      },
      {
        id: "meas",
        title: "Measurement & Trail Management",
        selectors: ["#clear-trails", "#btn-record-obs-table"]
      }
    ]
  });

  // 2. OPTICAL FIBRE — NUMERICAL APERTURE
  simulationModeManager.registerConfig("optical", {
    code: "EXP-02",
    title: "Optical Fibre Numerical Aperture",
    stageRootSelector: ".of-dashboard",
    leftCardSelector: "#of-realistic-trainer",
    rightCardSelector: "aside.of-screen-panel",
    resetSelector: "#of-btn-sim-reset",
    getStatus: () => ({ text: "Ray Optics Bench", active: true }),
    basicControlSelectors: [
      "aside.of-screen-panel .of-param-group:nth-of-type(1)", // Core n1
      "aside.of-screen-panel .of-param-group:nth-of-type(2)", // Cladding n2
      "aside.of-screen-panel .of-param-group:nth-of-type(4)"  // Incident Angle
    ],
    basicActionSelectors: ["#of-btn-power-switch", "#of-btn-laser-switch", "#of-btn-record", "#of-btn-sim-reset"],
    summaryItems: [
      { label: "Numerical Aperture", selector: "#of-val-na" },
      { label: "Acceptance Angle", selector: "#of-val-accept" },
      { label: "Critical Angle", selector: "#of-val-crit" },
      { label: "Condition", selector: "#of-val-guidance" }
    ],
    advancedCategories: [
      {
        id: "apparatus",
        title: "Apparatus Configuration & Coupling",
        defaultOpen: true,
        selectors: ["#of-btn-cable-toggle", "#of-btn-jig-toggle", "#of-btn-sensor-toggle"]
      },
      {
        id: "phys",
        title: "External Medium & Wavelength",
        defaultOpen: true,
        selectors: [
          "aside.of-screen-panel .of-param-group:nth-of-type(3)", // External n0
          "aside.of-screen-panel .of-param-group:nth-of-type(5)", // Screen Distance L
          "#of-slider-wavelength"
        ]
      }
    ]
  });

  // 3. TCS3200 COLOUR SENSOR
  simulationModeManager.registerConfig("colour-sensor", {
    code: "EXP-03",
    title: "TCS3200 Colour Sensor",
    stageRootSelector: ".cs-workspace-grid",
    leftCardSelector: ".cs-workspace-grid > section:first-child, .cs-workspace-grid > div:first-child",
    rightCardSelector: "#cs-controls-panel",
    resetSelector: "#cs-btn-reset",
    getStatus: () => ({
      text: document.getElementById("cs-scan-status-pill")?.textContent?.trim() || "Sensor Ready",
      active: true
    }),
    basicControlSelectors: [
      "#cs-controls-panel .cs-swatch-section",
      "#cs-controls-panel .cs-distance-section",
      "#cs-controls-panel .cs-power-section"
    ],
    basicActionSelectors: ["#cs-btn-scan-rgb", "#cs-btn-illum-switch", "#cs-btn-record", "#cs-btn-reset"],
    summaryItems: [
      { label: "Detected", selector: "#cs-detected-color-name" },
      { label: "Red Freq", selector: "#cs-freq-red" },
      { label: "Green Freq", selector: "#cs-freq-green" },
      { label: "Blue Freq", selector: "#cs-freq-blue" }
    ],
    advancedCategories: [
      {
        id: "sensor",
        title: "Sensor Configuration (Supply, Scaling S0/S1, Filter S2/S3)",
        defaultOpen: true,
        selectors: ["#cs-controls-panel .cs-scaling-section", "#cs-controls-panel .cs-filter-section"]
      },
      {
        id: "env",
        title: "Environmental Light & Custom Target",
        defaultOpen: true,
        selectors: ["#cs-controls-panel .cs-ambient-section", "#cs-controls-panel .cs-custom-section"]
      },
      {
        id: "cal",
        title: "Calibration & Mystery Challenge Mode",
        selectors: ["#cs-controls-panel .cs-calibration-section"]
      }
    ]
  });

  // 4. PHYSICS SANDBOX
  simulationModeManager.registerConfig("sandbox", {
    code: "EXP-04",
    title: "2D Physics Sandbox",
    stageRootSelector: ".sandbox-dashboard",
    leftCardSelector: ".sandbox-viewport-col",
    rightCardSelector: ".sandbox-controller-col",
    resetSelector: "#btn-sandbox-reset",
    getStatus: () => ({ text: "Rigid-Body Engine", active: true }),
    basicControlSelectors: [
      ".sandbox-controller-col .shc-col-left",
      ".sandbox-controller-col .shc-speed-group"
    ],
    basicActionSelectors: ["#btn-sandbox-run", "#btn-add-ball", "#btn-add-box", "#btn-sandbox-reset"],
    summaryItems: [
      { label: "Objects", selector: "#sandbox-obj-count" },
      { label: "Gravity", selector: "#sandbox-gravity-val" },
      { label: "Kinetic E", selector: "#sandbox-ke-val" },
      { label: "Speed", selector: "#sandbox-speed-val" }
    ],
    advancedCategories: [
      {
        id: "props",
        title: "Material, Mass & Physical Properties",
        defaultOpen: true,
        selectors: [".sandbox-controller-col .shc-col-right", ".sandbox-controller-col .shc-impulse-group"]
      },
      {
        id: "presets",
        title: "Scene Presets & Environment",
        selectors: [".sandbox-presets-bar"]
      }
    ]
  });

  // 5. HALL EFFECT SEMICONDUCTOR LAB
  simulationModeManager.registerConfig("hall-effect", {
    code: "EXP-05",
    title: "Hall Effect Experiment",
    stageRootSelector: ".hall-workspace",
    leftCardSelector: "section.hall-panel",
    rightCardSelector: "aside.hall-panel",
    resetSelector: "#hall-btn-reset",
    getStatus: () => ({ text: "Electromagnet Bench", active: true }),
    basicControlSelectors: [
      "aside.hall-panel .hall-field-group:nth-of-type(1)", // Current & polarity
      "aside.hall-panel .hall-field-group:nth-of-type(2)"  // Magnetic field & polarity
    ],
    basicActionSelectors: ["#hall-btn-power-magnet", "#hall-btn-power-sample", "#hall-btn-record", "#hall-btn-reset"],
    summaryItems: [
      { label: "Hall Voltage V_H", selector: "#hall-res-vh" },
      { label: "Hall Coeff R_H", selector: "#hall-res-rh" },
      { label: "Carrier Conc n", selector: "#hall-res-n" },
      { label: "Polarity", selector: "#hall-res-sign" }
    ],
    advancedCategories: [
      {
        id: "semi",
        title: "Semiconductor Type & Carrier Concentration",
        defaultOpen: true,
        selectors: ["aside.hall-panel .hall-field-group:nth-of-type(3)"]
      },
      {
        id: "geom",
        title: "Sample Geometry (Thickness, Width, Length)",
        defaultOpen: true,
        selectors: ["aside.hall-panel .hall-field-group:nth-of-type(4)"]
      }
    ]
  });

  // 6. DIFFRACTION GRATING
  simulationModeManager.registerConfig("diffraction", {
    code: "EXP-06",
    title: "Diffraction Grating",
    stageRootSelector: ".dg-workspace",
    leftCardSelector: "section.dg-panel",
    rightCardSelector: "aside.dg-panel",
    resetSelector: "#dg-btn-reset",
    getStatus: () => ({ text: "Spectrometer Bench", active: true }),
    basicControlSelectors: [
      "aside.dg-panel .dg-field-group:nth-of-type(1)", // Wavelength
      "aside.dg-panel .dg-field-group:nth-of-type(2)", // Grating line density
      "aside.dg-panel .dg-field-group:nth-of-type(3)"  // Screen distance
    ],
    basicActionSelectors: ["#dg-btn-toggle-laser", "#dg-btn-record", "#dg-btn-reset"],
    summaryItems: [
      { label: "1st Order Theta", selector: "#dg-res-theta1" },
      { label: "Position y_1", selector: "#dg-res-y1" },
      { label: "Grating d", selector: "#dg-res-d" },
      { label: "Max Order", selector: "#dg-res-max-order" }
    ],
    advancedCategories: [
      {
        id: "align",
        title: "Incident Angle & Beam Configuration",
        defaultOpen: true,
        selectors: ["aside.dg-panel .dg-field-group:nth-of-type(4)"]
      },
      {
        id: "slits",
        title: "Illuminated Slits (Resolving Power)",
        defaultOpen: true,
        selectors: ["aside.dg-panel .dg-field-group:nth-of-type(5)"]
      }
    ]
  });

  // 7. DIODE V-I CHARACTERISTICS
  simulationModeManager.registerConfig("diode", {
    code: "EXP-06B",
    title: "Diode V-I Characteristics",
    resetSelector: "#diode-btn-reset-all",
    getStatus: () => ({ text: "Forward / Reverse Bias", active: true }),
    advancedCategories: [
      {
        id: "supply",
        title: "Forward & Reverse Bias Supply Controls",
        defaultOpen: true,
        selectors: ["#diode-sec-fwd-supply", "#diode-sec-rev-supply"]
      },
      {
        id: "meters",
        title: "Voltmeter & Ammeter Range Settings",
        selectors: ["#diode-vm-range-box", "#diode-am-range-box"]
      }
    ]
  });

  // 8. POF / OPTICAL FIBRE ATTENUATION
  simulationModeManager.registerConfig("pof-attenuation", {
    code: "EXP-07",
    title: "Optical Fibre Attenuation Laboratory",
    stageRootSelector: ".fa-workspace",
    leftCardSelector: ".fa-main-col",
    rightCardSelector: "aside.fa-side-col",
    resetSelector: "#pof-btn-reset",
    getStatus: () => ({
      text: document.getElementById("pof-status-pill")?.textContent?.trim() || "Laser ON",
      active: !document.getElementById("pof-status-pill")?.classList.contains("status-off")
    }),
    basicControlSelectors: [
      "aside.fa-side-col .fa-field-group:nth-of-type(1)", // Wavelength
      "aside.fa-side-col .fa-field-group:nth-of-type(2)", // Source Power Pin
      "aside.fa-side-col .fa-field-group:nth-of-type(3)"  // Fibre Length L
    ],
    basicActionSelectors: ["#pof-btn-power", "#pof-btn-connect", "#pof-btn-measure", "#pof-btn-record-obs"],
    summaryItems: [
      { label: "P_in", selector: "#pof-kpi-pin" },
      { label: "P_out", selector: "#pof-kpi-pout" },
      { label: "Total Loss", selector: "#pof-kpi-loss" },
      { label: "Coeff alpha", selector: "#pof-kpi-alpha" }
    ],
    advancedCategories: [
      {
        id: "phys",
        title: "Attenuation Model & Extrinsic Link Losses",
        description: "Adjust configurable attenuation coefficient alpha and fixed connector/coupling losses.",
        defaultOpen: true,
        selectors: [
          "aside.fa-side-col .fa-field-group:nth-of-type(4)",
          "aside.fa-side-col .fa-field-group:nth-of-type(5)"
        ]
      },
      {
        id: "bend",
        title: "Bend Fixture & Mandrel Configuration",
        defaultOpen: true,
        selectors: ["aside.fa-side-col .fa-field-group:nth-of-type(6)"]
      },
      {
        id: "method",
        title: "Cutback Method & Meter Range Settings",
        selectors: ["aside.fa-side-col .fa-field-group:nth-of-type(7)"]
      }
    ]
  });

  // 9. PLANCK'S CONSTANT USING LEDS
  simulationModeManager.registerConfig("planck", {
    code: "EXP-08",
    title: "Planck's Constant Using LEDs",
    stageRootSelector: ".pc-workspace",
    leftCardSelector: "section.pc-panel",
    rightCardSelector: "aside.pc-panel",
    resetSelector: "#pc-btn-reset",
    getStatus: () => ({ text: "LED Circuit Active", active: true }),
    basicControlSelectors: [
      "aside.pc-panel .pc-field-group:nth-of-type(1)", // LED wavelength
      "aside.pc-panel .pc-field-group:nth-of-type(2)"  // Applied DC voltage
    ],
    basicActionSelectors: ["#pc-btn-power", "#pc-btn-sweep", "#pc-btn-record", "#pc-btn-reset"],
    summaryItems: [
      { label: "Current I", selector: "#pc-kpi-current" },
      { label: "Threshold V_th", selector: "#pc-kpi-vth" },
      { label: "Frequency nu", selector: "#pc-kpi-freq" },
      { label: "Measured h", selector: "#pc-kpi-h" }
    ],
    advancedCategories: [
      {
        id: "circuit",
        title: "Apparatus Series Resistor & Junction Temp",
        defaultOpen: true,
        selectors: [
          "aside.pc-panel .pc-field-group:nth-of-type(3)",
          "aside.pc-panel .pc-field-group:nth-of-type(4)"
        ]
      },
      {
        id: "method",
        title: "Threshold Extraction Method",
        defaultOpen: true,
        selectors: ["aside.pc-panel .pc-field-group:nth-of-type(5)"]
      }
    ]
  });

  // 10. LASER BEAM DIVERGENCE
  simulationModeManager.registerConfig("laser-divergence", {
    code: "EXP-09",
    title: "Laser Beam Divergence",
    stageRootSelector: ".ld-dashboard",
    leftCardSelector: ".ld-apparatus-card",
    rightCardSelector: ".ld-hardware-deck",
    resetSelector: "#ld-btn-reset",
    getStatus: () => ({ text: "Gaussian Beam Bench", active: true }),
    basicControlSelectors: [
      ".ld-hardware-deck .ld-group-distance",
      ".ld-hardware-deck .ld-group-wavelength"
    ],
    basicActionSelectors: ["#ld-btn-toggle-laser", "#ld-btn-record", "#ld-btn-reset"],
    summaryItems: [
      { label: "Distance z", selector: "#ld-hud-distance" },
      { label: "Spot Radius", selector: "#ld-hud-radius" },
      { label: "Divergence", selector: "#ld-hud-theta" }
    ],
    advancedCategories: [
      {
        id: "beam",
        title: "Source Power & Beam Waist Configuration",
        defaultOpen: true,
        selectors: [".ld-hardware-deck .ld-group-power-waist"]
      }
    ]
  });

  // 11. ULTRASONIC SENSOR (UDM)
  simulationModeManager.registerConfig("ultrasonic-sensor", {
    code: "EXP-10",
    title: "Ultrasonic Sensor (UDM) Laboratory",
    stageRootSelector: "#udm-stage-root",
    leftCardSelector: "#udm-left-stage",
    rightCardSelector: "#udm-controls-container",
    resetSelector: "#udm-btn-calibrate-reset",
    getStatus: () => ({
      text: document.getElementById("udm-top-status-pill")?.textContent?.trim() || "40 kHz Active",
      active: !document.getElementById("udm-top-status-pill")?.classList.contains("is-error")
    }),
    basicControlSelectors: ["#udm-ctrl-dist", "#udm-ctrl-temp", "#udm-ctrl-power"],
    basicActionSelectors: ["#udm-btn-trigger-ping", "#udm-btn-pause-anim", "#udm-btn-record"],
    summaryItems: [
      { label: "Target Dist", selector: "#udm-hud-ref-dist" },
      { label: "Calc Dist", selector: "#udm-hud-meas-dist" },
      { label: "Echo Time", selector: "#udm-hud-tof" },
      { label: "Sound Speed", selector: "#udm-hud-speed" }
    ],
    advancedCategories: [
      {
        id: "apparatus",
        title: "Apparatus & Transducer Model",
        description: "Configure sensor module preset, operating frequency, and detection bounds.",
        defaultOpen: true,
        selectors: ["#udm-adv-model"]
      },
      {
        id: "timing",
        title: "Measurement Settings (Trigger, Timeout & Averaging)",
        defaultOpen: true,
        selectors: ["#udm-adv-timing", "#udm-btn-continuous-ping"]
      },
      {
        id: "env",
        title: "Target Surface, Incidence Angle & Noise Model",
        defaultOpen: true,
        selectors: ["#udm-adv-target"]
      }
    ]
  });

  // 12. WEDGE-SHAPED FILM INTERFERENCE
  simulationModeManager.registerConfig("wedge-film", {
    code: "EXP-11",
    title: "Wedge-Shaped Film Interference",
    stageRootSelector: ".wf-workspace",
    leftCardSelector: "section.wf-panel",
    rightCardSelector: "aside.wf-panel",
    resetSelector: "#wf-btn-reset",
    getStatus: () => ({ text: "Straight Parallel Fringes", active: true }),
    basicControlSelectors: [
      "aside.wf-panel .wf-field-group:nth-of-type(1)", // Wavelength
      "aside.wf-panel .wf-field-group:nth-of-type(2)"  // Wedge Geometry
    ],
    basicActionSelectors: ["#wf-btn-start", "#wf-btn-pause", "#wf-btn-record-deck", "#wf-btn-reset"],
    summaryItems: [
      { label: "Fringe Width beta", selector: "#wf-res-beta" },
      { label: "Wedge Angle theta", selector: "#wf-res-theta" },
      { label: "Spacer t", selector: "#wf-res-thickness" }
    ],
    advancedCategories: [
      {
        id: "medium",
        title: "Film Medium Refractive Index & Oblique Incidence",
        defaultOpen: true,
        selectors: ["aside.wf-panel .wf-field-group:nth-of-type(3)"]
      },
      {
        id: "meas",
        title: "Fringe Order & Measurement Mode",
        defaultOpen: true,
        selectors: ["aside.wf-panel .wf-field-group:nth-of-type(4)"]
      }
    ]
  });

  // 13. NEWTON'S RINGS INTERFERENCE
  simulationModeManager.registerConfig("newtons-rings", {
    code: "EXP-12",
    title: "Newton's Rings Experiment",
    stageRootSelector: ".nr-workspace",
    leftCardSelector: "section.nr-panel",
    rightCardSelector: "aside.nr-panel",
    resetSelector: "#nr-btn-reset",
    getStatus: () => ({ text: "Circular Interference Pattern", active: true }),
    basicControlSelectors: [
      "#nr-source-group",
      "#nr-radius-group",
      "[data-tour-id='nr-order-group']"
    ],
    basicActionSelectors: ["#nr-btn-start", "#nr-btn-pause", "#nr-btn-record", "#nr-btn-reset"],
    summaryItems: [
      { label: "Ring Diameter D_n", selector: "#nr-res-dn" },
      { label: "Radius R_calc", selector: "#nr-res-radius" },
      { label: "Wavelength", selector: "#nr-res-wl" }
    ],
    advancedCategories: [
      {
        id: "medium",
        title: "Refractive Index & Film Medium",
        defaultOpen: true,
        selectors: ["aside.nr-panel .nr-field-group:nth-of-type(4)"]
      },
      {
        id: "meas",
        title: "Observation Configuration & Measurement Mode",
        defaultOpen: true,
        selectors: ["aside.nr-panel .nr-field-group:nth-of-type(5)"]
      }
    ]
  });

  // 14. RTD SENSORS LABORATORY
  simulationModeManager.registerConfig("rtd-sensor", {
    code: "EXP-13",
    title: "RTD Sensors Laboratory",
    stageRootSelector: "#rtd-stage-root",
    leftCardSelector: "#rtd-left-stage",
    rightCardSelector: "#rtd-controls-container",
    getStatus: () => ({
      text: document.getElementById("rtd-kpi-status")?.textContent?.trim() || "Pt100 • 4-Wire",
      active: !document.getElementById("rtd-kpi-status")?.textContent?.includes("OFF")
    }),
    basicControlSelectors: ["#rtd-ctrl-temp", "#rtd-ctrl-sensor", "#rtd-ctrl-wiring"],
    basicActionSelectors: ["#rtd-btn-record", "#rtd-btn-power"],
    summaryItems: [
      { label: "Bath Temp", selector: "#rtd-kpi-temp" },
      { label: "Measured R", selector: "#rtd-kpi-resistance" },
      { label: "Voltage V", selector: "#rtd-kpi-voltage" },
      { label: "Sensor", selector: "#rtd-kpi-sensor" }
    ],
    advancedCategories: [
      {
        id: "mode",
        title: "Measurement Mode (T->R vs R->T Inversion) & Units",
        defaultOpen: true,
        selectors: ["#rtd-adv-mode"]
      },
      {
        id: "excitation",
        title: "Excitation Current & Lead Resistance Model",
        defaultOpen: true,
        selectors: ["#rtd-adv-excitation"]
      },
      {
        id: "calibration",
        title: "Calibration Offset, Noise, ADC & Thermal Response",
        defaultOpen: true,
        selectors: ["#rtd-adv-calibration"]
      }
    ]
  });
}
