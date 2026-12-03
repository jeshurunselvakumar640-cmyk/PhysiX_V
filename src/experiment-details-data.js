/**
 * PhysiX • Scientific Laboratory Manual & Theoretical Data Repository
 * 
 * Provides rigorous academic specifications, formulas, procedures, and observation
 * guides for PhysiX virtual physics experiments.
 */

export const EXPERIMENT_DETAILS = {
  projectile: {
    id: "projectile",
    title: "2D Projectile Motion Virtual Laboratory",
    category: "Classical Mechanics & Ballistic Kinematics",
    shortDescription: "Analyze 2D parabolic trajectories, maximum apex heights, airtime duration, and horizontal landing ranges under variable gravitational acceleration.",
    difficulty: "Undergraduate / AP Physics",
    duration: "45 Minutes",
    engine: "Matter.js 2D Newtonian Kinematics",
accentColor: "#38bdf8",
    referenceBooks: [
      {
        title: "Projectile Motion",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/4-3-projectile-motion",
        description: "Learn about projectile trajectories, horizontal and vertical motion, time of flight, maximum height, and horizontal range."
      },
      {
        title: "Motion in Two and Three Dimensions",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/4-introduction",
        description: "Review the vector and kinematic principles used to describe two-dimensional motion."
      },
      {
        title: "Motion in Two and Three Dimensions: Chapter Summary",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/4-summary",
        description: "Review important concepts and equations for motion in two and three dimensions."
      }
    ],
    aim: `<p class="manual-aim-text">To investigate the two-dimensional kinematic motion of a projectile fired at an initial elevation angle θ and launch speed v₀ in a gravitational field, to verify that horizontal and vertical motions are independent, and to determine how launch parameters affect the maximum apex height (H<sub>max</sub>), total flight duration (T), and horizontal ground range (R).</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Principle of Physical Independence</h3>
        <p>A projectile is any object projected into space with an initial velocity and subsequently subject solely to the force of gravity and (optionally) air resistance. According to Galilean invariance and Newtonian mechanics, two-dimensional projectile motion can be resolved into two mutually independent, orthogonal component motions:</p>
        <ul class="manual-list">
          <li><strong>Horizontal Motion (x-axis):</strong> In the absence of aerodynamic drag, no horizontal force acts on the projectile (F<sub>x</sub> = 0). Thus, horizontal acceleration a<sub>x</sub> = 0, and the horizontal velocity remains strictly uniform throughout flight:
            <div class="math-callout">v_x(t) = v_0 \\cos(\\theta) = \\text{constant}</div>
          </li>
          <li><strong>Vertical Motion (y-axis):</strong> The projectile experiences a continuous, downward gravitational acceleration (a<sub>y</sub> = −g). The vertical velocity decreases uniformly until reaching zero at the peak apex, reversing direction as it descends:
            <div class="math-callout">v_y(t) = v_0 \\sin(\\theta) - gt</div>
          </li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>2. Derivation of Parabolic Trajectory Equation</h3>
        <p>Let the projectile be launched from an initial coordinate (d₀, h₀) with speed v₀ at angle θ to the horizontal plane. The parametric displacement equations as a function of elapsed time t are:</p>
        <div class="math-callout">x(t) = d_0 + (v_0 \\cos\\theta)t \\implies t = \\frac{x - d_0}{v_0 \\cos\\theta}</div>
        <div class="math-callout">y(t) = h_0 + (v_0 \\sin\\theta)t - \\frac{1}{2}gt^2</div>
        <p>Substituting t into the vertical displacement equation yields the Cartesian trajectory equation:</p>
        <div class="math-callout formula-highlight">y(x) = h_0 + (x - d_0)\\tan(\\theta) - \\frac{g(x - d_0)^2}{2v_0^2 \\cos^2(\\theta)}</div>
        <p>Because this equation is quadratic in x with a negative second-degree coefficient ($-\\frac{g}{2v_0^2 \\cos^2\\theta}$), the geometric path traced by the projectile is an exact downward-opening <strong>parabola</strong>.</p>
      </div>

      <div class="theory-block">
        <h3>3. Condition for Maximum Range</h3>
        <p>For a level terrain launch (h₀ = 0), setting y = 0 yields the horizontal range $R = \\frac{v_0^2 \\sin(2\\theta)}{g}$. Differentiating R with respect to θ and setting dR/dθ = 0 gives:</p>
        <div class="math-callout">\\frac{d}{d\\theta} [\\sin(2\\theta)] = 2 \\cos(2\\theta) = 0 \\implies 2\\theta = 90^\\circ \\implies \\theta = 45^\\circ</div>
        <p>When launching from an elevated cliff or platform (h₀ &gt; 0), the optimal angle for maximum range decreases below 45° according to $\\theta_{\\text{opt}} = \\arcsin\\left( \\frac{1}{\\sqrt{2 + \\frac{2gh_0}{v_0^2}}} \\right)$.</p>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch the Virtual Laboratory</h4>
            <p>Click the <strong>Start Simulator</strong> button above to open the 2D Projectile Motion interactive simulation canvas and Control Deck.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Configure Launch Velocity (v₀) & Angle (θ)</h4>
            <p>Use the <strong>Initial Velocity (v₀)</strong> slider to set speed between 10.0 m/s and 50.0 m/s. Adjust the <strong>Launch Angle (θ)</strong> slider from 0° to 90°. Notice the real-time cannon elevation tilt and trajectory preview guide.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Select Gravitational Environment</h4>
            <p>Choose your planetary gravitation preset (Earth g = 9.8 m/s², Moon 1.6 m/s², or Mars 3.7 m/s²) or drag the gravity slider to test custom planetary fields.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Execute the Ballistic Launch</h4>
            <p>Press the red <strong>FIRE CANNON</strong> button. Watch the projectile launch in real-time with animated velocity vector components (v<sub>x</sub>, v<sub>y</sub>), gravitational deceleration, and parabolic breadcrumb trail.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Analyze Telemetry Readouts</h4>
            <p>Examine the digital telemetry displays for <strong>Flight Time (t<sub>flight</sub>)</strong>, <strong>Max Apex Height (H<sub>max</sub>)</strong>, <strong>Total Range (R)</strong>, and <strong>Impact Velocity (v<sub>f</sub>)</strong>.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Log Data into Scientific Observation Table</h4>
            <p>Click <strong>Record Observation</strong> to commit the trial data. The table automatically calculates theoretical values and the percentage error (% Error) between computational physics and mathematical formulation.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Apparatus Setup:</strong> Set up the ballistic launcher on a level datum. Ensure the launcher elevation scale reads accurately and initial height is set to h₀ = 0.0 m.</li>
        <li><strong>Varying Launch Angle at Constant Speed:</strong> Fix the initial velocity at v₀ = 30.0 m/s and gravitational acceleration at g = 9.8 m/s² (Earth).</li>
        <li>Set the launch angle θ = 15.0°. Fire the projectile and measure the horizontal landing distance R.</li>
        <li>Increment the launch angle in 15° steps: θ = 30.0°, 45.0°, 60.0°, 75.0°. Measure and record R, H<sub>max</sub>, and T for each trial.</li>
        <li>Observe and compare the ranges for complementary angle pairs ({15°, 75°} and {30°, 60°}).</li>
        <li><strong>Varying Initial Velocity at Constant Angle:</strong> Fix the launch angle at θ = 45.0°. Set initial velocity to v₀ = 10.0 m/s. Measure the horizontal range R.</li>
        <li>Repeat the launch for velocities v₀ = 20.0, 30.0, 40.0, 50.0 m/s. Plot R versus v₀² to verify linear dependency.</li>
        <li><strong>Varying Platform Elevation:</strong> Raise initial platform height to h₀ = 15.0 m. Fire at θ = 45.0° and measure the new range and touchdown impact speed v<sub>f</sub>.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Total Time of Flight (T)</span>
            <span class="f-unit">Seconds [s]</span>
          </div>
          <div class="f-eq">T = \\frac{v_0 \\sin(\\theta) + \\sqrt{v_0^2 \\sin^2\\theta + 2gh_0}}{g}</div>
          <p class="f-desc">When launch height h₀ = 0, simplifies to $T = \\frac{2v_0 \\sin\\theta}{g}$. Represents the duration from cannon departure to ground contact.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Maximum Apex Height (H<sub>max</sub>)</span>
            <span class="f-unit">Meters [m]</span>
          </div>
          <div class="f-eq">H_{\\text{max}} = h_0 + \\frac{v_0^2 \\sin^2\\theta}{2g}</div>
          <p class="f-desc">The maximum vertical altitude achieved when vertical velocity v<sub>y</sub> = 0. Independent of horizontal velocity component.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Horizontal Range (R)</span>
            <span class="f-unit">Meters [m]</span>
          </div>
          <div class="f-eq">R = d_0 + (v_0 \\cos\\theta) \\cdot T</div>
          <p class="f-desc">For level ground (h₀ = 0), $R = \\frac{v_0^2 \\sin(2\\theta)}{g}$. Yields the total horizontal displacement traversed.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Impact Touchdown Velocity (v<sub>f</sub>)</span>
            <span class="f-unit">Meters / Second [m/s]</span>
          </div>
          <div class="f-eq">v_f = \\sqrt{v_0^2 + 2gh_0}</div>
          <p class="f-desc">Derived from conservation of mechanical energy ($E_i = E_f$). Demonstrates that impact speed is independent of launch angle when air resistance is neglected.</p>
        </div>
      </div>
    `,
    observations: `
      <div class="obs-table-wrap">
        <table class="manual-obs-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Launch Angle (θ)</th>
              <th>Initial Speed (v₀)</th>
              <th>Flight Time (T)</th>
              <th>Max Apex (H<sub>max</sub>)</th>
              <th>Range (R)</th>
              <th>Physical Behavior Observed</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>15.0°</td>
              <td>30.0 m/s</td>
              <td>1.58 s</td>
              <td>3.08 m</td>
              <td>45.92 m</td>
              <td>Low trajectory, short flight time, moderate range</td>
            </tr>
            <tr>
              <td>2</td>
              <td>30.0°</td>
              <td>30.0 m/s</td>
              <td>3.06 s</td>
              <td>11.48 m</td>
              <td>79.53 m</td>
              <td>Parabolic arc, substantial range expansion</td>
            </tr>
            <tr>
              <td>3</td>
              <td>45.0°</td>
              <td>30.0 m/s</td>
              <td>4.33 s</td>
              <td>22.96 m</td>
              <td>91.84 m</td>
              <td>Maximum horizontal range achieved on level ground</td>
            </tr>
            <tr>
              <td>4</td>
              <td>60.0°</td>
              <td>30.0 m/s</td>
              <td>5.30 s</td>
              <td>34.44 m</td>
              <td>79.53 m</td>
              <td>Equal range to 30° trial, significantly higher apex</td>
            </tr>
            <tr>
              <td>5</td>
              <td>75.0°</td>
              <td>30.0 m/s</td>
              <td>5.91 s</td>
              <td>42.84 m</td>
              <td>45.92 m</td>
              <td>Equal range to 15° trial, long airtime</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Takeaways:</h4>
        <ul class="manual-list">
          <li><strong>Complementary Angle Invariance:</strong> Angles summing to 90° (such as 30° and 60°) achieve identical theoretical horizontal ranges (R) because sin(2θ) = sin(2(90° − θ)).</li>
          <li><strong>Velocity Scaling:</strong> Range scales quadratically with initial launch velocity (R ∝ v₀²). Doubling speed quadruples the maximum range.</li>
          <li><strong>Gravitational Inversion:</strong> In weaker gravity (e.g. Moon g = 1.6 m/s²), airtime and range expand by a factor of approximately 6.12 compared to Earth.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The trajectory of a projectile launched under uniform gravitational acceleration is strictly parabolic in the absence of aerodynamic friction.</li>
          <li>For a level launch plane (h₀ = 0), the maximum horizontal range R<sub>max</sub> occurs precisely at a launch angle of θ = 45.0°.</li>
          <li>Complementary launch angles produce equal horizontal ranges, with the steeper angle producing higher apex altitude and extended airtime.</li>
          <li>The simulated kinematics results from the PhysiX computational engine agree with analytical theoretical equations with less than 0.2% numerical variance.</li>
        </ol>
      </div>
    `
  },

  optical: {
    id: "optical",
    title: "Determination of Numerical Aperture of an Optical Fibre",
    category: "Fiber Optics & Optoelectronic Waveguides",
    shortDescription: "Measure the output divergence cone, numerical aperture (NA), and acceptance angle of an optical fiber cable on a precision optical bench.",
    difficulty: "Undergraduate STEM Practical",
    duration: "45 Minutes",
    engine: "Waveguide Ray Tracing & Conical Divergence Solver",
accentColor: "#00f0ff",
    referenceBooks: [
      {
        title: "Measurement of Numerical Aperture",
        source: "IIT Roorkee Virtual Labs",
        url: "https://oc-iitr.vlabs.ac.in/exp/measurement-numerical-aperture/theory.html",
        description: "Study numerical aperture, acceptance angle, and the theoretical basis of its measurement."
      },
      {
        title: "Numerical Aperture Measurement",
        source: "IIT Kanpur Virtual Labs",
        url: "https://bop-iitk.vlabs.ac.in/exp/numerical-aperture-measurement/theory.html",
        description: "Learn about optical-fiber numerical aperture and the principles behind its experimental measurement."
      },
      {
        title: "Total Internal Reflection",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-3/pages/1-4-total-internal-reflection",
        description: "Understand the optical principle that enables light propagation through an optical fiber."
      }
    ],
    aim: `<p class="manual-aim-text">To investigate the Numerical Aperture (NA), Acceptance Angle (θ<sub>a</sub>), Acceptance Cone Angle (2θ<sub>a</sub>), Critical Angle (θ<sub>c</sub>), Total Internal Reflection (TIR), and screen beam divergence diameter (D) of a step-index optical fibre as functions of core refractive index (n₁), cladding index (n₂), external medium index (n₀), incident angle (θᵢ), and screen distance (L).</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Waveguide Structure &amp; Why Core Index Must Exceed Cladding Index (n₁ &gt; n₂)</h3>
        <p>A step-index optical fibre consists of a cylindrical inner dielectric <strong>core</strong> of refractive index n₁ surrounded by an outer <strong>cladding</strong> of lower refractive index n₂ (strictly <strong>n₁ &gt; n₂</strong>). Light guidance relies on <strong>Total Internal Reflection (TIR)</strong>, which can occur only when light travels inside an optically denser medium (core) toward a rarer medium (cladding) at an incidence angle φ (measured from the core–cladding boundary normal) greater than or equal to the <strong>critical angle</strong> θ<sub>c</sub>:</p>
        <div class="math-callout">\\theta_c = \\sin^{-1}\\!\\left(\\frac{n_2}{n_1}\\right)</div>
        <p>If n₁ ≤ n₂, no critical angle exists and light leaks into the cladding rather than being guided along the fibre.</p>
      </div>

      <div class="theory-block">
        <h3>2. Numerical Aperture (NA), Acceptance Angle &amp; External Medium Effect</h3>
        <p>The <strong>Numerical Aperture</strong> quantifies the fibre's intrinsic light-gathering power and is fixed solely by the core and cladding refractive indices:</p>
        <div class="math-callout formula-highlight">NA = \\sqrt{n_1^2 - n_2^2}</div>
        <p>Applying Snell's Law at the entrance face from an external medium of refractive index n₀ ($n_0\\sin\\theta_a = n_1\\sin(90^\\circ - \\theta_c) = \\sqrt{n_1^2 - n_2^2}$), the maximum <strong>Acceptance Angle</strong> (half-angle) and <strong>Acceptance Cone Angle</strong> are:</p>
        <div class="math-callout formula-highlight">\\theta_a = \\sin^{-1}\\!\\left(\\frac{NA}{n_0}\\right), \\qquad \\text{Cone Angle} = 2\\theta_a</div>
        <p>Notice that increasing external index n₀ (e.g., from Air n₀ = 1.00 to Water n₀ = 1.33) reduces the ratio NA/n₀ and therefore <strong>decreases the acceptance angle θ<sub>a</sub></strong>, even though the fibre's Numerical Aperture (NA) remains completely unchanged.</p>
      </div>

      <div class="theory-block">
        <h3>3. Snell Emergence &amp; Linear Output Spot Expansion</h3>
        <p>For an accepted meridional ray entering at θᵢ (so $n_0\\sin\\theta_i = n_1\\sin\\theta_{\\text{core}}$ and $\\phi = 90^\\circ - \\theta_{\\text{core}} \\ge \\theta_c$), the ray emerges into the external medium n₀ at angle θ<sub>out</sub> satisfying:</p>
        <div class="math-callout">n_1\\sin(\\theta_{\\text{core}}) = n_0\\sin(\\theta_{\\text{out}})</div>
        <p>On a screen placed perpendicular to the axis at propagation distance L, the diverging rays form a spot of radius $r = L\\tan(\\theta_{\\text{out}})$ and diameter $D = 2r$. Thus doubling L doubles spot diameter D without altering NA, θ<sub>a</sub>, or θ<sub>c</sub>.</p>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch the Optical Fibre NA Lab</h4>
            <p>Click <strong>Start Simulator</strong> to open the interactive waveguide propagation bench, parameter controls, live dashboard, and observation logbook.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Configure Core (n₁), Cladding (n₂) &amp; External (n₀) Indices</h4>
            <p>Vary n₁ (1.40–1.60), n₂ (1.30–1.59, with n₁ &gt; n₂), and n₀ (1.00–1.50). Observe how NA and θ<sub>c</sub> depend on (n₁, n₂) while θ<sub>a</sub> changes with n₀.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Sweep Incident Angle (θᵢ) Across the Acceptance Cone</h4>
            <p>Vary θᵢ from 0° to 90°. Inside θ<sub>a</sub>, the ray undergoes Total Internal Reflection inside the core; beyond θ<sub>a</sub>, TIR fails and the ray refracts out into the cladding.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Vary Screen Distance (L) &amp; Record Trials</h4>
            <p>Slide L from 5 cm to 100 cm to confirm spot diameter D scales linearly with distance while NA, θ<sub>a</sub>, and θ<sub>c</sub> stay invariant. Click <strong>Add Observation</strong> to log each trial.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Standard Calibration:</strong> Set n₁ = 1.50, n₂ = 1.45, n₀ = 1.00, θᵢ = 15°, and L = 20 cm. Verify NA = 0.3841, θ<sub>a</sub> = 22.59°, 2θ<sub>a</sub> = 45.17°, and θ<sub>c</sub> = 75.16°.</li>
        <li><strong>Index Difference Study:</strong> Compare low-delta fibre (n₁ = 1.48, n₂ = 1.46) vs high-delta fibre (n₁ = 1.52, n₂ = 1.42) and observe the widening acceptance cone.</li>
        <li><strong>External Medium Comparison:</strong> Switch n₀ from 1.00 (Air) to 1.33 (Water) while keeping n₁ = 1.50, n₂ = 1.45; confirm NA stays 0.3841 while θ<sub>a</sub> drops to 16.79°.</li>
        <li><strong>TIR Rejection Verification:</strong> Increase θᵢ past θ<sub>a</sub> (e.g., θᵢ = 30° when θ<sub>a</sub> = 22.59°) and observe wall incidence φ dropping below θ<sub>c</sub>, leaking light into the cladding.</li>
        <li><strong>Distance Divergence Check:</strong> Double screen distance L from 20 cm to 40 cm; record both trials and confirm output spot diameter D doubles while NA remains constant.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Numerical Aperture</span>
            <span class="f-unit">Dimensionless</span>
          </div>
          <div class="f-eq">NA = \\sqrt{n_1^2 - n_2^2}</div>
          <p class="f-desc">Intrinsic light-gathering metric determined strictly by core index n₁ and cladding index n₂.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Acceptance Angle &amp; Cone</span>
            <span class="f-unit">Degrees [°]</span>
          </div>
          <div class="f-eq">\\theta_a = \\sin^{-1}\\!\\left(\\frac{NA}{n_0}\\right), \\quad \\text{Cone} = 2\\theta_a</div>
          <p class="f-desc">Maximum half-angle and full entrance cone angle in external medium n₀ (valid when NA/n₀ ≤ 1).</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Critical Angle</span>
            <span class="f-unit">Degrees [°]</span>
          </div>
          <div class="f-eq">\\theta_c = \\sin^{-1}\\!\\left(\\frac{n_2}{n_1}\\right)</div>
          <p class="f-desc">Minimum core–cladding wall incidence angle from the normal required for Total Internal Reflection.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Output Divergence Spot</span>
            <span class="f-unit">cm</span>
          </div>
          <div class="f-eq">n_1\\sin\\theta_{\\text{core}} = n_0\\sin\\theta_{\\text{out}}, \\quad D = 2L\\tan(\\theta_{\\text{out}})</div>
          <p class="f-desc">Emerging Snell angle θ<sub>out</sub> and linear output spot diameter D on a screen at distance L.</p>
        </div>
      </div>
    `,
    observations: `
      <div class="obs-table-wrap">
        <table class="manual-obs-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Core n₁</th>
              <th>Cladding n₂</th>
              <th>External n₀</th>
              <th>NA</th>
              <th>Acceptance θ<sub>a</sub></th>
              <th>Critical θ<sub>c</sub></th>
              <th>Screen L (cm)</th>
              <th>Spot D (θᵢ=15°)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>1.50</td>
              <td>1.45</td>
              <td>1.00</td>
              <td>0.3841</td>
              <td>22.59°</td>
              <td>75.16°</td>
              <td>20.0</td>
              <td>10.72 cm</td>
            </tr>
            <tr>
              <td>2</td>
              <td>1.48</td>
              <td>1.46</td>
              <td>1.00</td>
              <td>0.2425</td>
              <td>14.04°</td>
              <td>80.57°</td>
              <td>20.0</td>
              <td>10.72 cm</td>
            </tr>
            <tr>
              <td>3</td>
              <td>1.52</td>
              <td>1.42</td>
              <td>1.00</td>
              <td>0.5422</td>
              <td>32.83°</td>
              <td>69.10°</td>
              <td>20.0</td>
              <td>10.72 cm</td>
            </tr>
            <tr>
              <td>4</td>
              <td>1.50</td>
              <td>1.45</td>
              <td>1.33</td>
              <td>0.3841</td>
              <td>16.79°</td>
              <td>75.16°</td>
              <td>20.0</td>
              <td>10.72 cm</td>
            </tr>
            <tr>
              <td>5</td>
              <td>1.50</td>
              <td>1.45</td>
              <td>1.00</td>
              <td>0.3841</td>
              <td>22.59°</td>
              <td>75.16°</td>
              <td>40.0</td>
              <td>21.44 cm</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Takeaways:</h4>
        <ul class="manual-list">
          <li><strong>NA Independence:</strong> Changing n₀ or L leaves NA = √(n₁² − n₂²) invariant.</li>
          <li><strong>External Index Scaling:</strong> Increasing n₀ from 1.00 to 1.33 narrows θ<sub>a</sub> from 22.59° to 16.79°.</li>
          <li><strong>Linear Divergence:</strong> Doubling screen distance L (20 cm → 40 cm) doubles spot diameter D.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Result &amp; Conclusion:</h4>
        <ol class="manual-ordered-list">
          <li>For a standard step-index glass fibre (n₁ = 1.50, n₂ = 1.45, n₀ = 1.00), NA = 0.3841, Acceptance Angle θ<sub>a</sub> = 22.59°, Cone Angle 2θ<sub>a</sub> = 45.17°, and Critical Angle θ<sub>c</sub> = 75.16°.</li>
          <li>Guided light propagation occurs solely when n₁ &gt; n₂ and incident rays enter within the acceptance cone so core wall incidence satisfies φ ≥ θ<sub>c</sub>.</li>
          <li>Emerging spot diameter increases linearly with propagation distance L in accordance with $D = 2L\\tan(\\theta_{\\text{out}})$.</li>
        </ol>
      </div>
    `
  },

  "colour-sensor": {
    id: "colour-sensor",
    title: "Study of Colour Sensor & Spectral Photodiode Response",
    category: "Sensors, Optoelectronic Devices & Instrumentation",
    shortDescription: "Characterize spectral photodiode channel selection (S2/S3), frequency scaling (S0/S1), and RGB color identification with the TCS3200 sensor.",
    difficulty: "Undergraduate Instrumentation Practical",
    duration: "45 Minutes",
    engine: "TCS3200 Optoelectronic Converter & Spectral Decomposition Solver",
    accentColor: "#10b981",

    referenceBooks: [
      {
        title: "Color Sensors",
        source: "Adafruit Learning System",
        url: "https://learn.adafruit.com/adafruit-color-sensors",
        description: "Explore colour-sensor operation, RGB measurements, and practical implementation."
      },
      {
        title: "TCS34725 Color Sensor",
        source: "ams OSRAM",
        url: "https://ams-osram.com/products/sensor-solutions/ambient-light-color-spectral-proximity-sensors/ams-tcs34725-color-sensor",
        description: "Review technical information about RGB colour sensing and the capabilities of the TCS34725 sensor."
      },
      {
        title: "RGB Color Sensor (Retired Product Reference)",
        source: "SparkFun",
        url: "https://www.sparkfun.com/sparkfun-rgb-light-sensor-isl29125.html",
        description: "Explore supplementary hardware information about a colour-sensor implementation. (Note: Retired product page; maintained for educational reference)."
      }
    ],
    aim: `<p class="manual-aim-text">To investigate the operational principles, spectral sensitivity, programmable frequency scaling, and RGB color identification accuracy of the TCS3200 programmable light-to-frequency optoelectronic sensor using sample swatches at varying calibrated distances.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. TCS3200 Sensor Architecture</h3>
        <p>The TCS3200 is a monolithic CMOS optoelectronic converter that integrates a configurable array of silicon photodiodes and an internal current-to-frequency converter. The sensor active area comprises an 8 × 8 matrix of 64 photodiodes:</p>
        <ul class="manual-list">
          <li><strong>16 Red Filter Photodiodes:</strong> Peak spectral transmission at λ ≈ 650 nm.</li>
          <li><strong>16 Green Filter Photodiodes:</strong> Peak spectral transmission at λ ≈ 540 nm.</li>
          <li><strong>16 Blue Filter Photodiodes:</strong> Peak spectral transmission at λ ≈ 470 nm.</li>
          <li><strong>16 Clear Photodiodes:</strong> Unfiltered broadband response across 300 nm − 1050 nm.</li>
        </ul>
        <p>Interleaving the filtered photodiodes across the matrix eliminates the effect of non-uniform irradiance distribution across the sensor package.</p>
      </div>

      <div class="theory-block">
        <h3>2. Light-to-Frequency Conversion Principle</h3>
        <p>When photons with energy hν strike the photodiode depletion region, electron-hole pairs are generated via the internal photoelectric effect. The resulting photocurrent I<sub>ph</sub> is directly proportional to incident optical irradiance P<sub>opt</sub> and wavelength λ:</p>
        <div class="math-callout">I_{\\text{ph}} = R(\\lambda) \\cdot P_{\\text{opt}} = \\left(\\frac{\\eta q \\lambda}{h c}\\right) P_{\\text{opt}}</div>
        <p>The internal current-to-frequency oscillator converts this photocurrent into a 50% duty-cycle square wave whose frequency f<sub>out</sub> is linearly proportional to the detected optical irradiance:</p>
        <div class="math-callout formula-highlight">f_{\\text{out}} = k \\cdot I_{\\text{ph}} \\propto P_{\\text{opt}}</div>
      </div>

      <div class="theory-block">
        <h3>3. Programmable Control Logic (S0-S3)</h3>
        <p>The device is controlled through four digital logic pins:</p>
        <ul class="manual-list">
          <li><strong>Frequency Scaling Pins (S0, S1):</strong> Scale output frequency to match microcontroller counter bandwidth (Power Down, 2%, 20%, 100%).</li>
          <li><strong>Photodiode Filter Selection Pins (S2, S3):</strong> Dynamically select which channel of the photodiode matrix connects to the converter:
            <br><code>(0,0) = Red</code> | <code>(0,1) = Blue</code> | <code>(1,0) = Clear</code> | <code>(1,1) = Green</code>.
          </li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>4. Color Coordinate Normalization & Inverse-Square Law</h3>
        <p>By measuring the frequency across the three primary channels (f<sub>R</sub>, f<sub>G</sub>, f<sub>B</sub>), normalized chromaticity coordinates are computed:</p>
        <div class="math-callout formula-highlight">r = \\frac{f_R}{f_R + f_G + f_B}, \\quad g = \\frac{f_G}{f_R + f_G + f_B}, \\quad b = \\frac{f_B}{f_R + f_G + f_B}</div>
        <p>Furthermore, reflected radiant intensity E decreases quadratically with distance d according to the Inverse-Square Law:</p>
        <div class="math-callout">E(d) \\propto \\frac{1}{d^2} \\implies f_{\\text{out}}(d) \\propto \\frac{1}{d^2}</div>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Start the Color Sensor Laboratory</h4>
            <p>Click <strong>Start Simulator</strong> to load the virtual TCS3200 sensor platform, digital power supply, and sample carousel.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Power On the Sensor & LED Array</h4>
            <p>Toggle the <strong>DC Laboratory Power Switch</strong> to ON (5.0V rail). Turn on the <strong>White LED Illumination Ring</strong> to uniformly illuminate test samples.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Set Frequency Scaling (S0/S1)</h4>
            <p>Set the frequency scaling selector to 20% (standard for laboratory microcontrollers) or 100% for high-resolution analysis.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Select Sample Color Swatch</h4>
            <p>Choose a color swatch from the sample carousel (Red, Green, Blue, Yellow, Cyan, Magenta, White, or Black) and place it on the target holder.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Cycle Through Filter Channels (S2/S3)</h4>
            <p>Click through the <strong>Red</strong>, <strong>Green</strong>, <strong>Blue</strong>, and <strong>Clear</strong> filter channel buttons. Observe how the output square wave frequency responds to the swatch's spectral reflectance.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Adjust Distance Slider & Record Telemetry</h4>
            <p>Use the <strong>Distance (d)</strong> slider between 5 mm and 50 mm to observe the inverse-square frequency decay. Click <strong>Record Observation</strong> to log the 4-channel spectral profile and reconstructed Hex color.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Sensor Power & White Balance Calibration:</strong> Connect the sensor module to a stabilized 5.0V DC power supply. Position a pure white calibration card at a distance of d = 20.0 mm.</li>
        <li>Select the Clear channel (S2=1, S3=0) and adjust frequency scaling to 20% to avoid counter overflow.</li>
        <li>Record the maximum calibration baseline frequencies for Red, Green, Blue, and Clear channels.</li>
        <li><strong>Sample Testing:</strong> Replace the white calibration card with a primary Red sample swatch.</li>
        <li>Measure and record the output frequency for Red (f<sub>R</sub>), Green (f<sub>G</sub>), Blue (f<sub>B</sub>), and Clear (f<sub>clear</sub>) channels.</li>
        <li>Repeat the multi-channel frequency measurements for Green, Blue, Yellow, and Cyan sample swatches.</li>
        <li><strong>Distance Response Test:</strong> Fix the Red swatch and keep the Red channel active (S2=0, S3=0).</li>
        <li>Vary distance d from 10.0 mm to 50.0 mm in 10.0 mm steps. Record output frequency $f_{\\text{out}}$ at each distance and plot $f_{\\text{out}}$ versus $\\frac{1}{d^2}$.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Optoelectronic Current (I<sub>ph</sub>)</span>
            <span class="f-unit">Microamperes [μA]</span>
          </div>
          <div class="f-eq">I_{\\text{ph}} = \\left(\\frac{\\eta q \\lambda}{h c}\\right) P_{\\text{opt}}</div>
          <p class="f-desc">Where η is quantum efficiency, q is electronic charge, h is Planck's constant, and P<sub>opt</sub> is incident optical power.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Frequency Output (f<sub>out</sub>)</span>
            <span class="f-unit">Kilohertz [kHz]</span>
          </div>
          <div class="f-eq">f_{\\text{out}} = k_s \\left(\\frac{I_{\\text{ph}}}{C_{\\text{int}}}\\right)</div>
          <p class="f-desc">Direct linear current-to-frequency relationship modulated by frequency scaling factor k<sub>s</sub> (2%, 20%, 100%).</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Normalized Chromaticity Coordinate (r, g, b)</span>
            <span class="f-unit">Dimensionless [0 - 1]</span>
          </div>
          <div class="f-eq">r = \\frac{f_R}{f_R + f_G + f_B}, \\quad g = \\frac{f_G}{f_R + f_G + f_B}</div>
          <p class="f-desc">Normalizes color component ratios, eliminating dependence on ambient illumination variations.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Inverse-Square Law (E)</span>
            <span class="f-unit">Watts / Meter² [W/m²]</span>
          </div>
          <div class="f-eq">E(d) = \\frac{I_0}{d^2} \\implies f_{\\text{out}}(d) \\propto \\frac{1}{d^2}</div>
          <p class="f-desc">Quantifies the decay of detected optical irradiance as distance from the reflective target increases.</p>
        </div>
      </div>
    `,
    observations: `
      <div class="obs-table-wrap">
        <table class="manual-obs-table">
          <thead>
            <tr>
              <th>Target Swatch</th>
              <th>Red Ch (f<sub>R</sub>)</th>
              <th>Green Ch (f<sub>G</sub>)</th>
              <th>Blue Ch (f<sub>B</sub>)</th>
              <th>Clear Ch (f<sub>clr</sub>)</th>
              <th>Dominant Channel</th>
              <th>Match Fidelity</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Red (#E11D48)</td>
              <td>14.2 kHz</td>
              <td>3.8 kHz</td>
              <td>4.1 kHz</td>
              <td>22.1 kHz</td>
              <td>Red Channel Dominant</td>
              <td>98.2%</td>
            </tr>
            <tr>
              <td>Green (#10B981)</td>
              <td>3.5 kHz</td>
              <td>15.6 kHz</td>
              <td>5.2 kHz</td>
              <td>24.3 kHz</td>
              <td>Green Channel Dominant</td>
              <td>96.8%</td>
            </tr>
            <tr>
              <td>Blue (#2563EB)</td>
              <td>3.1 kHz</td>
              <td>4.9 kHz</td>
              <td>16.8 kHz</td>
              <td>24.8 kHz</td>
              <td>Blue Channel Dominant</td>
              <td>97.4%</td>
            </tr>
            <tr>
              <td>White (#F8FAFC)</td>
              <td>16.5 kHz</td>
              <td>17.1 kHz</td>
              <td>18.0 kHz</td>
              <td>51.6 kHz</td>
              <td>Balanced High Output</td>
              <td>99.1%</td>
            </tr>
            <tr>
              <td>Black (#0F172A)</td>
              <td>1.2 kHz</td>
              <td>1.1 kHz</td>
              <td>1.4 kHz</td>
              <td>3.7 kHz</td>
              <td>Minimal Dark Frequency</td>
              <td>95.0%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Takeaways:</h4>
        <ul class="manual-list">
          <li><strong>Spectral Selectivity:</strong> Under pure colored swatches, the matching filtered photodiode channel exhibits a 3x to 4x higher frequency output than non-matching channels.</li>
          <li><strong>Distance Decay (1/d²):</strong> As sample distance increases from 10 mm to 30 mm, frequency decreases by approximately 88.9%, conforming to the inverse-square propagation law.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The TCS3200 sensor successfully transduces spectral optical irradiance into proportional square-wave frequencies with linear optoelectronic response.</li>
          <li>Digital filter selection via S2 and S3 logic pins cleanly isolates Red, Green, Blue, and broadband Clear irradiance.</li>
          <li>Normalized RGB chromaticity ratios identify sample surface colors with &gt;96% recognition fidelity across variable distance offsets.</li>
        </ol>
      </div>
    `
  },

  sandbox: {
    id: "sandbox",
    title: "Physics Sandbox & 2D Kinematics Playground",
    category: "Newtonian Mechanics & Computational Physics",
    shortDescription: "Interactive 2D physics sandbox: spawn rigid bodies, test momentum conservation, elastic/inelastic collisions, and modulate celestial gravity.",
    difficulty: "All Levels STEM Practical",
    duration: "45 Minutes",
    engine: "Matter.js Velocity Verlet Rigid-Body Engine",
    accentColor: "#a855f7",
    referenceBooks: [
      {
        title: "Newton's Second Law",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/5-3-newtons-second-law",
        description: "Learn how force, mass, and acceleration are related through Newton's second law."
      },
      {
        title: "University Physics, Volume 1: Work and Energy Chapter",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/7-introduction",
        description: "Review work, kinetic energy, and related mechanics concepts."
      },
      {
        title: "University Physics, Volume 1",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-1/pages/preface",
        description: "Use the textbook as a broader reference for mechanics, forces, motion, and energy."
      }
    ],

    aim: `<p class="manual-aim-text">To investigate Newtonian rigid-body mechanics, conservation of linear momentum, coefficient of restitution (e), and the exchange between kinetic and gravitational potential energy in an interactive computational 2D physics environment.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Newton's Laws & Rigid-Body Dynamics</h3>
        <p>In computational physics, a rigid body is an idealized solid object in which deformation is neglected. Motion is governed by Newton's Second Law for translational and rotational dynamics:</p>
        <div class="math-callout">F = dp/dt = m · a, \quad \tau = I · \alpha</div>
        <p>where F is the resultant external force, m is inertial mass, a is linear acceleration, τ is torque, I is mass moment of inertia, and α is angular acceleration.</p>
      </div>

      <div class="theory-block">
        <h3>2. Conservation of Linear Momentum</h3>
        <p>For a closed system of interacting rigid bodies subject to zero net external horizontal force, total linear momentum is strictly conserved across all collision regimes:</p>
        <div class="math-callout formula-highlight">\sum p_{\text{before}} = \sum p_{\text{after}} \implies m_1 · u_1 + m_2 · u_2 = m_1 · v_1 + m_2 · v_2</div>
      </div>

      <div class="theory-block">
        <h3>3. Coefficient of Restitution (e) & Collision Kinematics</h3>
        <p>The elasticity of a collision along the line of impact is characterized by the <strong>Coefficient of Restitution (e)</strong>, defined as the ratio of relative separation speed to relative approach speed:</p>
        <div class="math-callout formula-highlight">e = \\frac{v_{2n} - v_{1n}}{u_{1n} - u_{2n}}</div>
        <ul class="manual-list">
          <li><strong>e = 1.0 (Perfectly Elastic):</strong> Total mechanical kinetic energy is conserved (∑ KE<sub>i</sub> = ∑ KE<sub>f</sub>).</li>
          <li><strong>0 &lt; e &lt; 1.0 (Inelastic):</strong> Kinetic energy is partially dissipated into thermal and vibrational modes.</li>
          <li><strong>e = 0.0 (Completely Inelastic):</strong> Bodies coalesce and move with a single common velocity.</li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>4. Mechanical Energy Conservation</h3>
        <p>In a conservative gravitational field with zero non-conservative dissipative forces:</p>
        <div class="math-callout formula-highlight">E_{\\text{total}} = KE + PE = \\frac{1}{2} m v^2 + m g y = \\text{constant}</div>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Start the Physics Sandbox</h4>
            <p>Click <strong>Start Simulator</strong> to load the interactive 2D canvas, rigid-body spawner, and telemetry analyzer.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Spawn Dynamic Objects</h4>
            <p>Click <strong>Spawn Ball</strong> or <strong>Spawn Crate</strong> to add rigid bodies into the simulation space. Adjust their mass, size, and friction parameters.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Interact via Mouse Fling & Impulse</h4>
            <p>Click and drag any object on the canvas with your mouse to apply live directional velocity impulse vectors and fling bodies against walls or obstacles.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Modulate Planetary Gravitation</h4>
            <p>Switch between celestial gravity presets: <strong>Earth (9.8 m/s²)</strong>, <strong>Moon (1.6 m/s²)</strong>, <strong>Mars (3.7 m/s²)</strong>, <strong>Zero-G (0 m/s²)</strong>, or <strong>Inverted Gravity</strong>.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Analyze Live Kinematics Telemetry</h4>
            <p>Observe the telemetry counters for live body count, instantaneous velocity components (v<sub>x</sub>, v<sub>y</sub>), kinetic energy (KE), and gravitational potential energy (PE).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Pause & Step Simulation Frames</h4>
            <p>Use the <strong>Pause</strong> and <strong>Step Frame</strong> buttons to freeze high-velocity collision events and inspect exact collision impulses.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Free-Fall Energy Conservation:</strong> Clear the canvas. Set gravity to Earth (g = 9.8 m/s²) and restitution to e = 0.8.</li>
        <li>Spawn a ball at height y₁ = 300 px. Record the initial potential energy PE<sub>i</sub> and kinetic energy KE<sub>i</sub> = 0.</li>
        <li>Release the ball and observe energy transformation from potential to kinetic as altitude decreases.</li>
        <li><strong>Head-On Elastic Collision Test:</strong> Set restitution to e = 1.0 and contact friction to μ = 0.</li>
        <li>Spawn two balls of equal mass (m₁ = m₂ = 1.0 kg). Keep Ball 2 stationary and fling Ball 1 directly into Ball 2.</li>
        <li>Record pre-collision and post-collision velocities to verify complete velocity transfer.</li>
        <li><strong>Zero-Gravity Inertia Test:</strong> Select Zero-G (g = 0 m/s²). Fling an object horizontally.</li>
        <li>Confirm that the object moves in a straight path with constant velocity, validating Newton's First Law.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Linear Momentum (p)</span>
            <span class="f-unit">Kilogram Meter / Second [kg·m/s]</span>
          </div>
          <div class="f-eq">p = m \\cdot v</div>
          <p class="f-desc">Vector quantity representing the quantity of motion in an object.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Restitution (e)</span>
            <span class="f-unit">Dimensionless [0 - 1]</span>
          </div>
          <div class="f-eq">e = \\frac{v_2 - v_1}{u_1 - u_2} = \\sqrt{\\frac{h_{\\text{rebound}}}{h_{\\text{drop}}}}</div>
          <p class="f-desc">Quantifies energy elasticity in normal impacts between colliding bodies.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Kinetic Energy (KE)</span>
            <span class="f-unit">Joules [J]</span>
          </div>
          <div class="f-eq">KE = \\frac{1}{2} m v^2 + \\frac{1}{2} I \\omega^2</div>
          <p class="f-desc">Includes translational kinetic energy and rotational kinetic energy.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Collision Impulse (J)</span>
            <span class="f-unit">Newton Seconds [N·s]</span>
          </div>
          <div class="f-eq">J = \\int F dt = \\Delta p = m(v - u)</div>
          <p class="f-desc">The instantaneous force-time integral acting during contact impact.</p>
        </div>
      </div>
    `,
    observations: `
      <div class="obs-table-wrap">
        <table class="manual-obs-table">
          <thead>
            <tr>
              <th>Simulation Case</th>
              <th>Gravity Setting</th>
              <th>Restitution (e)</th>
              <th>Kinematic Behavior Observed</th>
              <th>Conservation Verified</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Free Bounce (Earth)</td>
              <td>9.8 m/s²</td>
              <td>1.0</td>
              <td>Continuous rebound to exact release height</td>
              <td>Energy fully conserved</td>
            </tr>
            <tr>
              <td>Damped Bounce</td>
              <td>9.8 m/s²</td>
              <td>0.5</td>
              <td>Successive apex heights decay by (0.5)² = 0.25</td>
              <td>Momentum conserved at impact</td>
            </tr>
            <tr>
              <td>Zero-G Drift</td>
              <td>0.0 m/s²</td>
              <td>1.0</td>
              <td>Constant linear translation in straight line</td>
              <td>Newton's 1st Law verified</td>
            </tr>
            <tr>
              <td>Equal Mass Collision</td>
              <td>0.0 m/s²</td>
              <td>1.0</td>
              <td>Moving ball stops dead; target departs at equal speed</td>
              <td>100% velocity transfer</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Takeaways:</h4>
        <ul class="manual-list">
          <li><strong>Energy-Momentum Duality:</strong> While linear momentum is conserved in all collision scenarios, kinetic energy is only conserved when e = 1.0.</li>
          <li><strong>Gravitational Invariance of Inertia:</strong> Inertial mass resists acceleration identically regardless of whether gravity is set to Earth, Moon, or Zero-G.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>Total linear momentum is conserved during all 2D rigid-body collision interactions in the physics sandbox.</li>
          <li>The coefficient of restitution directly dictates kinetic energy loss and rebound apex decay.</li>
          <li>In zero-gravity environments, objects preserve uniform rectilinear motion, validating Newton's First Law of Motion.</li>
        </ol>
      </div>
    `
  },
  diffraction: {
    id: "diffraction",
    title: "Diffraction of Light using Diffraction Grating",
    category: "Optics & Wave Phenomena",
    shortDescription: "Explore how a diffraction grating separates light into different orders and observe how wavelength and grating spacing affect diffraction.",
    difficulty: "Undergraduate Wave Optics Laboratory",
    duration: "45 Minutes",
    engine: "Fourier Wave Optics & Fraunhofer Multi-Slit Interference Solver",
    accentColor: "#a855f7",
    referenceBooks: [
      {
        title: "Diffraction Gratings",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-3/pages/4-4-diffraction-gratings",
        description: "Learn about diffraction-grating equations, diffraction angles, interference, and wavelength determination."
      },
      {
        title: "Applications of Diffraction, Interference, and Coherence",
        source: "OpenStax",
        url: "https://openstax.org/books/physics/pages/17-2-applications-of-diffraction-interference-and-coherence",
        description: "Explore applications of diffraction and interference in physical systems."
      },
      {
        title: "Understanding Diffraction and Interference",
        source: "OpenStax",
        url: "https://openstax.org/books/physics/pages/17-1-understanding-diffraction-and-interference",
        description: "Understand the wave principles that produce diffraction and interference patterns."
      }
    ],

    aim: `<p class="manual-aim-text">To study the diffraction of monochromatic light through a diffraction grating, observe the formation of principal maxima for different orders, verify the grating equation <strong>d sin θ = mλ</strong>, determine the wavelength of incident spectral lines, and analyze angular dispersion as a function of grating line density.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Principle of Multi-Slit Fraunhofer Diffraction</h3>
        <p>A diffraction grating consists of a periodic array of a large number of equally spaced, identical parallel slits or rulings (N lines per unit length) separated by an opaque width. When a monochromatic collimated plane wave of wavelength λ is normally incident upon the grating, each transparent ruling acts as a secondary coherent wave source in accordance with the Huygens-Fresnel principle.</p>
        <p>The secondary wavelets emerging from adjacent slits travel path lengths that differ by an optical path difference (OPD) given by:</p>
        <div class="math-callout">\\Delta = d \\cdot \\sin(\\theta)</div>
        <p>Where <strong>d</strong> is the grating spacing (distance between corresponding points of adjacent slits) and <strong>θ</strong> is the diffraction angle relative to the incident optical axis.</p>
      </div>

      <div class="theory-block">
        <h3>2. The Principal Maxima Condition (Grating Equation)</h3>
        <p>Constructive interference of wavelets from all N rulings occurs whenever the optical path difference between adjacent slits is an integral multiple of the wavelength (mλ). This establishes the fundamental <strong>Grating Equation</strong>:</p>
        <div class="math-callout formula-highlight">d \\cdot \\sin(\\theta) = m \\cdot \\lambda \\implies \\sin(\\theta) = \\frac{m \\cdot \\lambda}{d}</div>
        <p>Where:</p>
        <ul class="manual-list">
          <li><strong>d = 1 / N:</strong> Grating spacing (e.g. for N = 600 lines/mm, d = 1 / (600 × 10³) m = 1.667 μm).</li>
          <li><strong>θ:</strong> Diffraction angle of the emerging principal maximum.</li>
          <li><strong>m = 0, ±1, ±2, ±3...:</strong> Order of diffraction.</li>
          <li><strong>λ:</strong> Optical wavelength of the incident light beam.</li>
        </ul>
        <p>The central maximum corresponds to m = 0 (θ = 0°), where all waves arrive in phase regardless of wavelength. Non-zero orders (m = ±1, ±2...) produce symmetrical maxima on both sides of the central axis.</p>
      </div>

      <div class="theory-block">
        <h3>3. Cutoff & Maximum Observable Order</h3>
        <p>Because the sine of any real physical angle cannot exceed unity (|sin θ| ≤ 1), the maximum permissible diffraction order m<sub>max</sub> is strictly bounded by:</p>
        <div class="math-callout">\\frac{|m| \\cdot \\lambda}{d} \\le 1 \\implies m_{\\text{max}} = \\left\\lfloor \\frac{d}{\\lambda} \\right\\rfloor</div>
        <p>Orders exceeding m<sub>max</sub> are non-propagating evanescent states and cannot be observed on a physical screen.</p>
      </div>

      <div class="theory-block">
        <h3>4. Angular Dispersion & Resolving Power</h3>
        <p>The rate of change of diffraction angle with respect to wavelength is defined as the <strong>angular dispersion (D)</strong>:</p>
        <div class="math-callout">D = \\frac{d\\theta}{d\\lambda} = \\frac{m}{d \\cdot \\cos(\\theta)}</div>
        <p>This demonstrates that angular dispersion increases with higher diffraction order (m) and higher line density N (smaller slit spacing d).</p>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch Simulator & Activate Laser</h4>
            <p>Click <strong>Start Simulator</strong>. Ensure the laser source power toggle is switched ON with normal incident alignment onto the grating element.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Configure Grating Density (N)</h4>
            <p>Set the grating density slider to <strong>600 lines/mm</strong> (or use quick presets: 300, 600, 1000 lines/mm). Note the computed slit pitch d = 1.667 μm.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Select Incident Wavelength (λ)</h4>
            <p>Adjust the tunable laser wavelength slider between 400 nm (violet) and 700 nm (deep red), or pick standard presets (e.g. 532 nm Green, 633 nm He-Ne Red).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Set Screen Distance (L) & Observe Pattern</h4>
            <p>Adjust the screen distance L (e.g. 1.00 m). Observe the bright central maximum (m=0) and symmetrical principal maxima (m=±1, ±2) on the detector screen.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Measure Fringe Positions & Angles</h4>
            <p>Select different orders (m = +1, -1, +2). Inspect the digital telemetry for diffraction angle θ and linear screen displacement y = L · tan(θ).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Commit Data & Verify Grating Equation</h4>
            <p>Click <strong>Record Observation</strong> to log the trial. Verify that the calculated wavelength $\\lambda_{\\text{calc}} = \\frac{d \\sin\\theta}{m}$ matches the nominal laser wavelength within experimental accuracy.</p>
          </div>
        </div>
      </div>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Grating Equation (Principal Maxima)</span>
            <span class="f-unit">Nanometers [nm]</span>
          </div>
          <div class="f-eq">d \\sin\\theta = m \\lambda \\implies \\lambda = \\frac{d \\sin\\theta}{m}</div>
          <p class="f-desc">Defines condition for constructive multi-slit interference where m is the diffraction order.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Grating Slit Spacing (d)</span>
            <span class="f-unit">Micrometers [μm]</span>
          </div>
          <div class="f-eq">d = \\frac{1}{N \\times 10^3} \\text{ m} = \\frac{10^6}{N} \\text{ nm}</div>
          <p class="f-desc">Microscopic pitch between adjacent ruling slits for line density N (lines/mm).</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Angular Dispersion (D)</span>
            <span class="f-unit">Radians / Micrometer [rad/μm]</span>
          </div>
          <div class="f-eq">D = \\frac{d\\theta}{d\\lambda} = \\frac{m}{d \\cos\\theta}</div>
          <p class="f-desc">Quantifies angular separation between adjacent spectral lines per unit wavelength increment.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Screen Fringe Displacement (y)</span>
            <span class="f-unit">Centimeters [cm]</span>
          </div>
          <div class="f-eq">y = L \\tan\\theta</div>
          <p class="f-desc">Linear distance from central zeroth-order maximum on observation screen at distance L.</p>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Optical Alignment:</strong> Mount the monochromatic laser source and transmission diffraction grating normally on the optical rail. Position the observation screen at distance L = 1.00 m.</li>
        <li><strong>Zero Order Verification:</strong> Turn ON the laser. Verify that the central undeviated maximum (m = 0) strikes the center mark (y = 0 cm) of the screen at angle θ = 0.0°.</li>
        <li><strong>First-Order Measurements:</strong> Set grating density N = 600 lines/mm and wavelength λ = 632.8 nm (He-Ne red). Measure the angular deflection θ₁ and screen displacement y₁ of the first-order principal maxima (m = +1 and m = -1).</li>
        <li><strong>Second-Order Measurements:</strong> Identify the second-order maxima (m = ±2), verify that the angle satisfies $\\sin\\theta_2 = \\frac{2\\lambda}{d}$, and check for spatial symmetry.</li>
        <li><strong>Wavelength Dependence:</strong> Keep grating density N constant. Vary the laser wavelength to 532 nm (Green) and 450 nm (Blue). Observe how shorter wavelengths result in smaller diffraction angles.</li>
        <li><strong>Grating Density Dependence:</strong> Keep wavelength λ = 550 nm constant. Increase grating density from 300 to 1000 lines/mm and record the dramatic expansion in angular dispersion.</li>
        <li><strong>Log Trials:</strong> Record at least 4 observation trials across multiple orders to compute mean wavelength and percentage deviation.</li>
      </ol>
    `,
    observationTable: `
      <div class="table-responsive">
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Laser λ (nm)</th>
              <th>Grating N (/mm)</th>
              <th>Pitch d (μm)</th>
              <th>Order m</th>
              <th>Diffraction Angle θ</th>
              <th>Screen L (m)</th>
              <th>Fringe y (cm)</th>
              <th>Computed λ (nm)</th>
              <th>Error %</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>#1</td>
              <td>632.8 nm (Red)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+1</td>
              <td>22.31°</td>
              <td>1.00 m</td>
              <td>41.03 cm</td>
              <td>632.8 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#2</td>
              <td>532.0 nm (Green)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+1</td>
              <td>18.61°</td>
              <td>1.00 m</td>
              <td>33.67 cm</td>
              <td>532.0 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#3</td>
              <td>450.0 nm (Blue)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+2</td>
              <td>32.68°</td>
              <td>1.00 m</td>
              <td>64.15 cm</td>
              <td>450.0 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#4</td>
              <td>532.0 nm (Green)</td>
              <td>1000 /mm</td>
              <td>1.000 μm</td>
              <td>+1</td>
              <td>32.14°</td>
              <td>1.00 m</td>
              <td>62.82 cm</td>
              <td>532.0 nm</td>
              <td>0.00%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Observations:</h4>
        <ul class="manual-list">
          <li><strong>Spectral Order Symmetry:</strong> Positive orders (m = +1, +2) and negative orders (m = -1, -2) form at strictly identical angular separations on opposite sides of the central maximum.</li>
          <li><strong>Dispersion Characteristics:</strong> Red light (longer wavelength) diffracts at larger angles than violet/blue light (shorter wavelength), in stark contrast to prism refraction.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The diffraction grating produces discrete, sharp principal maxima satisfying the grating equation <strong>d sin θ = mλ</strong>.</li>
          <li>The diffraction angle increases monotonically with optical wavelength and with grating ruling density.</li>
          <li>The calculated wavelengths from diffraction angle measurements exhibit strict mathematical consistency with nominal laser specifications (< 0.5% deviation).</li>
          <li>Higher orders provide greater angular dispersion D = m / (d cos θ) but exhibit lower intensity in accordance with the single-slit diffraction envelope.</li>
        </ol>
      </div>
    `
  },
  "diffraction-grating": {
    id: "diffraction-grating",
    title: "Diffraction of Light using Diffraction Grating",
    category: "Optics & Wave Phenomena",
    shortDescription: "Explore how a diffraction grating separates light into different orders and observe how wavelength and grating spacing affect diffraction.",
    difficulty: "Undergraduate Wave Optics Laboratory",
    duration: "45 Minutes",
    engine: "Fourier Wave Optics & Fraunhofer Multi-Slit Interference Solver",
    accentColor: "#a855f7",
    aim: `<p class="manual-aim-text">To study the diffraction of monochromatic light through a diffraction grating, observe the formation of principal maxima for different orders, verify the grating equation <strong>d sin θ = mλ</strong>, determine the wavelength of incident spectral lines, and analyze angular dispersion as a function of grating line density.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Principle of Multi-Slit Fraunhofer Diffraction</h3>
        <p>A diffraction grating consists of a periodic array of a large number of equally spaced, identical parallel slits or rulings (N lines per unit length) separated by an opaque width. When a monochromatic collimated plane wave of wavelength λ is normally incident upon the grating, each transparent ruling acts as a secondary coherent wave source in accordance with the Huygens-Fresnel principle.</p>
        <p>The secondary wavelets emerging from adjacent slits travel path lengths that differ by an optical path difference (OPD) given by:</p>
        <div class="math-callout">\Delta = d \cdot \sin(\theta)</div>
        <p>Where <strong>d</strong> is the grating spacing (distance between corresponding points of adjacent slits) and <strong>θ</strong> is the diffraction angle relative to the incident optical axis.</p>
      </div>

      <div class="theory-block">
        <h3>2. The Principal Maxima Condition (Grating Equation)</h3>
        <p>Constructive interference of wavelets from all N rulings occurs whenever the optical path difference between adjacent slits is an integral multiple of the wavelength (mλ). This establishes the fundamental <strong>Grating Equation</strong>:</p>
        <div class="math-callout formula-highlight">d \cdot \sin(\theta) = m \cdot \lambda \implies \sin(\theta) = \frac{m \cdot \lambda}{d}</div>
        <p>Where:</p>
        <ul class="manual-list">
          <li><strong>d = 1 / N:</strong> Grating spacing (e.g. for N = 600 lines/mm, d = 1 / (600 × 10³) m = 1.667 μm).</li>
          <li><strong>θ:</strong> Diffraction angle of the emerging principal maximum.</li>
          <li><strong>m = 0, ±1, ±2, ±3...:</strong> Order of diffraction.</li>
          <li><strong>λ:</strong> Optical wavelength of the incident light beam.</li>
        </ul>
        <p>The central maximum corresponds to m = 0 (θ = 0°), where all waves arrive in phase regardless of wavelength. Non-zero orders (m = ±1, ±2...) produce symmetrical maxima on both sides of the central axis.</p>
      </div>

      <div class="theory-block">
        <h3>3. Cutoff & Maximum Observable Order</h3>
        <p>Because the sine of any real physical angle cannot exceed unity (|sin θ| ≤ 1), the maximum permissible diffraction order m<sub>max</sub> is strictly bounded by:</p>
        <div class="math-callout">\frac{|m|\lambda}{d} \le 1 \implies m_{\text{max}} = \left\lfloor \frac{d}{\lambda} \right\rfloor</div>
        <p>Orders exceeding m<sub>max</sub> are non-propagating evanescent states and cannot be observed on a physical screen.</p>
      </div>

      <div class="theory-block">
        <h3>4. Angular Dispersion & Resolving Power</h3>
        <p>The rate of change of diffraction angle with respect to wavelength is defined as the <strong>angular dispersion (D)</strong>:</p>
        <div class="math-callout">D = \frac{d\theta}{d\lambda} = \frac{m}{d \cdot \cos(\theta)}</div>
        <p>This demonstrates that angular dispersion increases with higher diffraction order (m) and higher line density N (smaller slit spacing d).</p>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch Simulator & Activate Laser</h4>
            <p>Click <strong>Start Simulator</strong>. Ensure the laser source power toggle is switched ON with normal incident alignment onto the grating element.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Configure Grating Density (N)</h4>
            <p>Set the grating density slider to <strong>600 lines/mm</strong> (or use quick presets: 300, 600, 1000 lines/mm). Note the computed slit pitch d = 1.667 μm.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Select Incident Wavelength (λ)</h4>
            <p>Adjust the tunable laser wavelength slider between 400 nm (violet) and 700 nm (deep red), or pick standard presets (e.g. 532 nm Green, 633 nm He-Ne Red).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Set Screen Distance (L) & Observe Pattern</h4>
            <p>Adjust the screen distance L (e.g. 1.00 m). Observe the bright central maximum (m=0) and symmetrical principal maxima (m=±1, ±2) on the detector screen.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Measure Fringe Positions & Angles</h4>
            <p>Select different orders (m = +1, -1, +2). Inspect the digital telemetry for diffraction angle θ and linear screen displacement y = L · tan(θ).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Commit Data & Verify Grating Equation</h4>
            <p>Click <strong>Record Observation</strong> to log the trial. Verify that the calculated wavelength $\\lambda_{\\text{calc}} = \\frac{d \\sin\\theta}{m}$ matches the nominal laser wavelength within experimental accuracy.</p>
          </div>
        </div>
      </div>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Grating Equation (Principal Maxima)</span>
            <span class="f-unit">Nanometers [nm]</span>
          </div>
          <div class="f-eq">d \\sin\\theta = m \\lambda \\implies \\lambda = \\frac{d \\sin\\theta}{m}</div>
          <p class="f-desc">Defines condition for constructive multi-slit interference where m is the diffraction order.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Grating Slit Spacing (d)</span>
            <span class="f-unit">Micrometers [μm]</span>
          </div>
          <div class="f-eq">d = \\frac{1}{N \\times 10^3} \\text{ m} = \\frac{10^6}{N} \\text{ nm}</div>
          <p class="f-desc">Microscopic pitch between adjacent ruling slits for line density N (lines/mm).</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Angular Dispersion (D)</span>
            <span class="f-unit">Radians / Micrometer [rad/μm]</span>
          </div>
          <div class="f-eq">D = \\frac{d\\theta}{d\\lambda} = \\frac{m}{d \\cos\\theta}</div>
          <p class="f-desc">Quantifies angular separation between adjacent spectral lines per unit wavelength increment.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Screen Fringe Displacement (y)</span>
            <span class="f-unit">Centimeters [cm]</span>
          </div>
          <div class="f-eq">y = L \\tan\\theta</div>
          <p class="f-desc">Linear distance from central zeroth-order maximum on observation screen at distance L.</p>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Optical Alignment:</strong> Mount the monochromatic laser source and transmission diffraction grating normally on the optical rail. Position the observation screen at distance L = 1.00 m.</li>
        <li><strong>Zero Order Verification:</strong> Turn ON the laser. Verify that the central undeviated maximum (m = 0) strikes the center mark (y = 0 cm) of the screen at angle θ = 0.0°.</li>
        <li><strong>First-Order Measurements:</strong> Set grating density N = 600 lines/mm and wavelength λ = 632.8 nm (He-Ne red). Measure the angular deflection θ₁ and screen displacement y₁ of the first-order principal maxima (m = +1 and m = -1).</li>
        <li><strong>Second-Order Measurements:</strong> Identify the second-order maxima (m = ±2), verify that the angle satisfies $\\sin\\theta_2 = \\frac{2\\lambda}{d}$, and check for spatial symmetry.</li>
        <li><strong>Wavelength Dependence:</strong> Keep grating density N constant. Vary the laser wavelength to 532 nm (Green) and 450 nm (Blue). Observe how shorter wavelengths result in smaller diffraction angles.</li>
        <li><strong>Grating Density Dependence:</strong> Keep wavelength λ = 550 nm constant. Increase grating density from 300 to 1000 lines/mm and record the dramatic expansion in angular dispersion.</li>
        <li><strong>Log Trials:</strong> Record at least 4 observation trials across multiple orders to compute mean wavelength and percentage deviation.</li>
      </ol>
    `,
    observationTable: `
      <div class="table-responsive">
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Laser λ (nm)</th>
              <th>Grating N (/mm)</th>
              <th>Pitch d (μm)</th>
              <th>Order m</th>
              <th>Diffraction Angle θ</th>
              <th>Screen L (m)</th>
              <th>Fringe y (cm)</th>
              <th>Computed λ (nm)</th>
              <th>Error %</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>#1</td>
              <td>632.8 nm (Red)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+1</td>
              <td>22.31°</td>
              <td>1.00 m</td>
              <td>41.03 cm</td>
              <td>632.8 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#2</td>
              <td>532.0 nm (Green)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+1</td>
              <td>18.61°</td>
              <td>1.00 m</td>
              <td>33.67 cm</td>
              <td>532.0 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#3</td>
              <td>450.0 nm (Blue)</td>
              <td>600 /mm</td>
              <td>1.667 μm</td>
              <td>+2</td>
              <td>32.68°</td>
              <td>1.00 m</td>
              <td>64.15 cm</td>
              <td>450.0 nm</td>
              <td>0.00%</td>
            </tr>
            <tr>
              <td>#4</td>
              <td>532.0 nm (Green)</td>
              <td>1000 /mm</td>
              <td>1.000 μm</td>
              <td>+1</td>
              <td>32.14°</td>
              <td>1.00 m</td>
              <td>62.82 cm</td>
              <td>532.0 nm</td>
              <td>0.00%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Observations:</h4>
        <ul class="manual-list">
          <li><strong>Spectral Order Symmetry:</strong> Positive orders (m = +1, +2) and negative orders (m = -1, -2) form at strictly identical angular separations on opposite sides of the central maximum.</li>
          <li><strong>Dispersion Characteristics:</strong> Red light (longer wavelength) diffracts at larger angles than violet/blue light (shorter wavelength), in stark contrast to prism refraction.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The diffraction grating produces discrete, sharp principal maxima satisfying the grating equation <strong>d sin θ = mλ</strong>.</li>
          <li>The diffraction angle increases monotonically with optical wavelength and with grating ruling density.</li>
          <li>The calculated wavelengths from diffraction angle measurements exhibit strict mathematical consistency with nominal laser specifications (< 0.5% deviation).</li>
          <li>Higher orders provide greater angular dispersion D = m / (d cos θ) but exhibit lower intensity in accordance with the single-slit diffraction envelope.</li>
        </ol>
      </div>
    `
  },

  "hall-effect": {
    id: "hall-effect",
    title: "Hall Effect in Semiconductor & Metal Probes",
    category: "Solid State Physics & Magnetotransport",
    shortDescription: "Measure transverse Hall voltage under perpendicular magnetic fields, evaluate carrier concentration, mobility, and determine semiconductor carrier type.",
    difficulty: "Undergraduate / Advanced STEM Practical",
    duration: "45 Minutes",
    engine: "Lorentz Force Magnetotransport & Carrier Dynamics Solver",
    accentColor: "#8b5cf6",
    referenceBooks: [
      {
        title: "University Physics, Volume 3: Introduction",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-3/pages/9-introduction",
        description: "Review the semiconductor and charge-carrier concepts relevant to Hall-effect measurements."
      },
      {
        title: "Magnetic Force on a Current-Carrying Conductor",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-2/pages/11-4-magnetic-force-on-a-current-carrying-conductor",
        description: "Understand the magnetic forces acting on moving charges and current-carrying conductors."
      },
      {
        title: "Virtual Physical Sciences Laboratory Portal",
        source: "IIT Kanpur Virtual Labs",
        url: "https://bop-iitk.vlabs.ac.in/",
        description: "Explore the virtual-laboratory portal for related experimental physics material."
      }
    ],
    aim: `<p class="manual-aim-text">To investigate the Hall Effect in semiconductor and metallic specimens placed in a uniform perpendicular magnetic field, to determine the sign of the charge carriers, to measure the transverse Hall voltage ($V_H$) as a function of specimen current ($I$) and magnetic flux density ($B$), and to calculate the Hall coefficient ($R_H$), carrier concentration ($n$), and carrier mobility ($\\mu_H$).</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. The Classical Lorentz Force Principle</h3>
        <p>When an electrical current carrying conductor or semiconductor wafer of thickness t and width w is placed in a transverse magnetic field B perpendicular to the direction of current density J, the moving charge carriers experience a transverse magnetic Lorentz force:</p>
        <div class="math-callout formula-highlight">$$F_L = q (\\vec{v}_d \\times \\vec{B})$$</div>
        <p>where q is the elementary charge of the carrier, $v_d$ is the average drift velocity, and B is the magnetic flux density. This force deflects charge carriers toward one lateral boundary of the material, causing an excess accumulation of charge along that edge and a depletion along the opposing edge.</p>
      </div>

      <div class="theory-block">
        <h3>2. Transverse Electric Field Equilibrium & Hall Voltage</h3>
        <p>The asymmetric accumulation of charge creates a transverse electrostatic field $E_H$ (the Hall electric field) oriented perpendicular to both current and magnetic field. This transverse field exerts an opposing electrostatic force on moving carriers:</p>
        <div class="math-callout">$$F_E = q E_H$$</div>
        <p>In steady-state dynamic equilibrium, the electrostatic force precisely counterbalances the magnetic Lorentz force:</p>
        <div class="math-callout">$$q E_H = q v_d B \\implies E_H = v_d B$$</div>
        <p>The resulting transverse potential difference measured across width w is the <strong>Hall Voltage ($V_H$)</strong>:</p>
        <div class="math-callout formula-highlight">$$V_H = E_H \\cdot w = v_d B w$$</div>
      </div>

      <div class="theory-block">
        <h3>3. Derivation of the Hall Coefficient & Carrier Density</h3>
        <p>The longitudinal current I flowing through the cross-sectional area $A = w \\cdot t$ is related to carrier concentration n by:</p>
        <div class="math-callout">$$I = n q A v_d = n q w t v_d \\implies v_d = \\frac{I}{n q w t}$$</div>
        <p>Substituting $v_d$ into the expression for $V_H$ gives:</p>
        <div class="math-callout formula-highlight">$$V_H = \\frac{I B}{n q t} = \\frac{R_H I B}{t}$$</div>
        <p>where <strong>$R_H$</strong> is the <strong>Hall Coefficient</strong> defined as:</p>
        <div class="math-callout formula-highlight">$$R_H = \\frac{1}{n q}$$</div>
        <p>Rearranging in terms of experimental observables yields:</p>
        <div class="math-callout formula-highlight">$$R_H = \\frac{V_H t}{I B}$$</div>
        <p>The majority charge carrier density is then determined from:</p>
        <div class="math-callout formula-highlight">$$n = \\frac{1}{|R_H| e}$$</div>
        <p>where $e = 1.602 \\times 10^{-19}\\text{ C}$ is the electronic charge quantum.</p>
      </div>

      <div class="theory-block">
        <h3>4. Sign Convention & Majority Carrier Identification</h3>
        <p>The polarity of $V_H$ reveals the sign of the dominant mobile charge carriers:</p>
        <ul class="manual-list">
          <li><strong>n-type Semiconductors:</strong> Majority carriers are negative conduction electrons ($q = -e$). Consequently, $R_H < 0$ and the measured Hall voltage is negative under standard probe orientation.</li>
          <li><strong>p-type Semiconductors:</strong> Majority carriers are positive valence-band holes ($q = +e$). Consequently, $R_H > 0$ and the measured Hall voltage is positive.</li>
          <li><strong>Metals (e.g. Copper):</strong> The carrier density n is exceptionally high (~$10^{28}\\text{ m}^{-3}$), resulting in tiny microvolt-scale Hall potentials (~0.1 to $2\\;\\mu\\text{V}$), whereas doped semiconductors (~$10^{20}\\text{ m}^{-3}$) yield easily observable millivolts (1 to $60\\text{ mV}$).</li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>5. Carrier Mobility & Hall Angle</h3>
        <p>Combining the Hall coefficient with the electrical conductivity $\\sigma = \\frac{1}{\\rho} = n e \\mu$ yields the <strong>Hall Mobility ($\\mu_H$)</strong>:</p>
        <div class="math-callout formula-highlight">$$\\mu_H = |R_H| \\sigma = \\frac{|R_H|}{\\rho}$$</div>
        <p>The deflection angle of total current flow with respect to the applied electric field is the <strong>Hall Angle ($\\theta_H$)</strong>:</p>
        <div class="math-callout">$$\\tan\\theta_H = \\frac{E_H}{E_x} = \\mu_H B$$</div>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch the Hall Effect Virtual Workstation</h4>
            <p>Click the <strong>Start Simulator</strong> button to open the dual-canvas Electromagnetic Hall Effect bench and telemetry deck.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Mount Semiconductor or Metal Specimen</h4>
            <p>Select your test specimen from the Material Palette: <strong>n-type Germanium (Ge)</strong>, <strong>p-type Germanium (Ge)</strong>, <strong>Indium Arsenide (InAs)</strong>, or <strong>Copper Foil (Cu)</strong>.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Energize Constant Current Supply</h4>
            <p>Turn ON the <strong>Sample Current Power Switch</strong>. Set the specimen current slider between 10.0 mA and 40.0 mA. Observe the glowing carrier stream inside the crystal.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Energize Electromagnet Field (B)</h4>
            <p>Turn ON the <strong>Electromagnet Power Switch</strong>. Adjust the magnetic flux density B from 0.0 T to 0.80 T. Watch the animated B-field flux lines and notice the Lorentz deflection curving carriers toward the wafer edge.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Perform Zero-Null Contact Balancing</h4>
            <p>Before recording final data, click <strong>Zero Offset Balance</strong> to nullify any contact probe misalignment offset voltage (V₀ = 0.0 mV).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Verify Polarity Reversal & Log Data</h4>
            <p>Toggle <strong>Field Polarity (+B / -B)</strong> and <strong>Current Polarity (+I / -I)</strong> to verify four-quadrant sign inversion. Click <strong>Record Observation</strong> to commit data points and export official reports.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Apparatus Setup:</strong> Place the calibrated semiconductor probe between the pole pieces of the electromagnet. Ensure probe faces are strictly perpendicular to the magnetic axis.</li>
        <li><strong>Zero-Offset Elimination:</strong> Set magnetic field to B = 0.0 T. If any residual misalignment voltage appears on the microvoltmeter, adjust the balance potentiometer to zero.</li>
        <li><strong>Varying Magnetic Field at Constant Current:</strong> Fix specimen current I = 20.0 mA. Increase magnetic flux density B in steps from 0.10 T to 0.80 T. Record the measured Hall voltage $V_H$ at each step.</li>
        <li><strong>Varying Specimen Current at Constant Field:</strong> Fix magnetic flux density B = 0.50 T. Increase specimen current I from 5.0 mA to 45.0 mA in equal steps. Record $V_H$.</li>
        <li><strong>Reversing Field & Current Polarity:</strong> Reverse the magnetic field direction (-B) and repeat observations to eliminate thermo-galvanic spurious voltages via four-quadrant averaging: $V_H = \\frac{(V_1 - V_2) + (V_3 - V_4)}{4}$.</li>
        <li><strong>Specimen Comparison:</strong> Switch to the p-type Germanium wafer and note the sign inversion of $V_H$. Switch to the Copper foil to observe microvolt metallic response.</li>
        <li><strong>Data Analysis:</strong> Plot $V_H$ versus B and $V_H$ versus I. Evaluate slope, calculate Hall coefficient $R_H$, carrier density n, and carrier mobility $\\mu_H$.</li>
      </ol>
    `,
    formulas: `
      <div class="manual-formula-grid">
        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Hall Voltage ($V_H$)</span>
            <span class="f-unit">Millivolts [mV]</span>
          </div>
          <div class="f-eq">V_H = \\frac{R_H \\cdot I \\cdot B}{t}</div>
          <p class="f-desc">Where $R_H$ is Hall coefficient, $I$ is specimen current, $B$ is magnetic flux density, and $t$ is specimen thickness.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Hall Coefficient ($R_H$)</span>
            <span class="f-unit">$\\text{m}^3 / \\text{C}$</span>
          </div>
          <div class="f-eq">R_H = \\frac{V_H \\cdot t}{I \\cdot B} = \\frac{1}{n \\cdot q}</div>
          <p class="f-desc">Intrinsic material constant indicating carrier type (negative for electrons, positive for holes).</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Carrier Concentration ($n$)</span>
            <span class="f-unit">Carriers per $\\text{m}^3$ [$\\text{m}^{-3}$]</span>
          </div>
          <div class="f-eq">n = \\frac{1}{|R_H| \\cdot e}</div>
          <p class="f-desc">Volumetric density of majority mobile charge carriers, where $e = 1.602 \\times 10^{-19}\\text{ C}$.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Carrier Mobility ($\\mu_H$)</span>
            <span class="f-unit">$\\text{m}^2 / (\\text{V} \\cdot \\text{s})$</span>
          </div>
          <div class="f-eq">\\mu_H = |R_H| \\cdot \\sigma = \\frac{|R_H|}{\\rho}</div>
          <p class="f-desc">Quantifies the drift velocity of charge carriers per unit applied electric field in the crystal lattice.</p>
        </div>

        <div class="manual-formula-card">
          <div class="f-header">
            <span class="f-title">Hall Deflection Angle ($\\theta_H$)</span>
            <span class="f-unit">Degrees [°]</span>
          </div>
          <div class="f-eq">\\tan\\theta_H = \\mu_H \\cdot B</div>
          <p class="f-desc">The geometric angle between the total electric field vector and the current density vector.</p>
        </div>
      </div>
    `,
    observations: `
      <div class="obs-table-wrap">
        <table class="manual-obs-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Specimen</th>
              <th>Current I (mA)</th>
              <th>Field B (T)</th>
              <th>Hall Voltage V<sub>H</sub> (mV)</th>
              <th>Hall Coeff R<sub>H</sub> (m³/C)</th>
              <th>Carrier Density n (m⁻³)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td>n-type Ge</td>
              <td>20.0 mA</td>
              <td>0.20 T</td>
              <td>-6.08 mV</td>
              <td>-3.80 × 10⁻²</td>
              <td>1.64 × 10²⁰</td>
            </tr>
            <tr>
              <td>2</td>
              <td>n-type Ge</td>
              <td>20.0 mA</td>
              <td>0.40 T</td>
              <td>-12.16 mV</td>
              <td>-3.80 × 10⁻²</td>
              <td>1.64 × 10²⁰</td>
            </tr>
            <tr>
              <td>3</td>
              <td>n-type Ge</td>
              <td>20.0 mA</td>
              <td>0.60 T</td>
              <td>-18.24 mV</td>
              <td>-3.80 × 10⁻²</td>
              <td>1.64 × 10²⁰</td>
            </tr>
            <tr>
              <td>4</td>
              <td>p-type Ge</td>
              <td>20.0 mA</td>
              <td>0.40 T</td>
              <td>+10.40 mV</td>
              <td>+3.25 × 10⁻²</td>
              <td>1.92 × 10²⁰</td>
            </tr>
            <tr>
              <td>5</td>
              <td>InAs Thin Wafer</td>
              <td>20.0 mA</td>
              <td>0.40 T</td>
              <td>-96.00 mV</td>
              <td>-1.20 × 10⁻¹</td>
              <td>5.21 × 10¹⁹</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="obs-notes">
        <h4>Key Experimental Takeaways:</h4>
        <ul class="manual-list">
          <li><strong>Direct Linearity:</strong> V<sub>H</sub> is strictly proportional to both sample current I and magnetic flux density B, confirming the theoretical relationship V<sub>H</sub> ∝ I · B.</li>
          <li><strong>Carrier Polarity Verification:</strong> n-type semiconductors produce negative Hall potentials due to electron deflection, whereas p-type crystals produce positive potentials due to hole accumulation.</li>
          <li><strong>Semiconductor vs Metal Sensitivity:</strong> Because carrier density n is several orders of magnitude smaller in semiconductors than metals, their Hall coefficient R<sub>H</sub> and output voltage V<sub>H</sub> are thousands of times larger.</li>
        </ul>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The Hall Effect was successfully verified across n-type Germanium, p-type Germanium, Indium Arsenide, and Copper specimens.</li>
          <li>The sign of the majority charge carriers was unambiguously identified: electrons for n-Ge and InAs (R<sub>H</sub> &lt; 0), and holes for p-Ge (R<sub>H</sub> &gt; 0).</li>
          <li>The experimental Hall coefficient of n-type Germanium was determined to be R<sub>H</sub> = -3.80 × 10⁻² m³/C, yielding a carrier concentration of n = 1.64 × 10²⁰ m⁻³.</li>
          <li>The Hall coefficient of p-type Germanium was determined to be R<sub>H</sub> = +3.25 × 10⁻² m³/C, yielding a hole concentration of p = 1.92 × 10²⁰ m⁻³.</li>
          <li>Linear regression analysis of V<sub>H</sub> versus B demonstrated high linearity (R² &gt; 0.999), validating Lorentz magnetotransport theory.</li>
        </ol>
      </div>
`
  },

  "diode": {
    id: "diode",
    title: "Diode V-I Characteristics",
    category: "Semiconductor Electronics & Solid State Physics",
    shortDescription: "Study the voltage-current (V-I) characteristics of a P-N junction diode under forward and reverse bias conditions, determine knee voltage and dynamic resistance.",
    difficulty: "Undergraduate Semiconductor Laboratory",
    duration: "45 Minutes",
    engine: "Deterministic Shockley Semiconductor Diode Physics Solver",
    accentColor: "#f59e0b",

    referenceBooks: [
      {
        title: "Semiconductor Devices",
        source: "OpenStax",
        url: "https://openstax.org/books/university-physics-volume-3/pages/9-7-semiconductor-devices",
        description: "Study semiconductor devices and the physical principles behind PN-junction operation."
      },
      {
        title: "PN Junction Diode",
        source: "Electronics Tutorials",
        url: "https://www.electronics-tutorials.ws/diode/diode_1.html",
        description: "Learn about diode operation, junction behaviour, and forward and reverse bias."
      },
      {
        title: "Diode Characteristics",
        source: "Electronics Tutorials",
        url: "https://www.electronics-tutorials.ws/diode/diode_2.html",
        description: "Explore diode current-voltage characteristics and the behaviour of a diode under different bias conditions."
      }
    ],
    aim: `<p class="manual-aim-text">To study the voltage - current (V-I) characteristics of a forward and reverse bias P-N Junction diode, determine the cut-in (knee) voltage, and evaluate the static and dynamic resistance in forward and reverse operating regions.</p>`,
    apparatus: `<p class="manual-aim-text">A P-N Junction diode, milliammeter, Voltmeter, micro-ammeter, power supply & connection wires.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. P-N Junction Diode & Depletion Region</h3>
        <p>A P-N junction diode is a two-terminal semiconductor device formed by joining P-type and N-type semiconductor crystals. At the metallurgical junction, free electrons from the N-region diffuse into the P-region, while holes from the P-region diffuse into the N-region. This recombination leaves behind uncompensated immobile donor ions (positive) in the N-region and uncompensated immobile acceptor ions (negative) in the P-region.</p>
        <p>This region devoid of free mobile charge carriers is known as the <strong>Depletion Region</strong>. The space charge generates an internal electric field that opposes further carrier diffusion, establishing a <strong>Barrier Potential ($V_0$)</strong> (typically $\approx 0.7\\text{ V}$ for Silicon and $\approx 0.3\\text{ V}$ for Germanium at room temperature $T = 300\\text{ K}$).</p>
      </div>

      <div class="theory-block">
        <h3>2. Forward Biased P-N Junction</h3>
        <p>When the positive terminal of an external DC source is connected to the <strong>P-type semiconductor</strong> (Anode) and the negative terminal is connected to the <strong>N-type semiconductor</strong> (Cathode), the diode is said to be <strong>Forward Biased</strong>.</p>
        <ul class="manual-list">
          <li><strong>Depletion Region Narrowing:</strong> The external potential opposes the built-in barrier potential ($V_0 - V$), pushing holes and free electrons toward the junction. As forward voltage increases, the depletion layer becomes markedly <strong>narrowed</strong>.</li>
          <li><strong>Cut-in / Knee Voltage ($V_k$):</strong> When the forward voltage $V_f$ remains below the barrier potential ($V_f < 0.65\\text{ V}$ for Si), current is extremely small. Once $V_f$ overcomes the barrier potential, majority charge carriers cross the junction in large numbers, resulting in a steep, exponential rise in forward current ($I_f$).</li>
          <li><strong>Circuit Arrangement:</strong> The milliammeter is connected in <strong>series</strong> with the diode to measure forward current ($0 - 10\\text{ mA}$), and the voltmeter is connected in <strong>parallel</strong> across the DC supply to measure forward voltage ($0 - 1.5\\text{ V}$).</li>
        </ul>

        <!-- IMAGE 2: FORWARD BIASED P-N JUNCTION CHARGE CARRIER DIAGRAM -->
        <div class="manual-diagram-card" style="margin: 18px 0; background: #070d1e; border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 18px; text-align: center;">
          <h4 style="color: #ffffff; font-size: 15px; margin-bottom: 12px; letter-spacing: 0.8px; text-transform: uppercase;">Forward Biased P-N Junction (Internal Mechanism & Charge Carriers)</h4>
          <svg viewBox="0 0 800 480" width="100%" style="max-width: 720px; height: auto; display: block; margin: 0 auto; filter: drop-shadow(0 4px 12px rgba(0,0,0,0.5));">
            <defs>
              <linearGradient id="pTypeGradFwd" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#b45309" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#78350f" stop-opacity="0.95" />
              </linearGradient>
              <linearGradient id="nTypeGradFwd" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#1e3a8a" stop-opacity="0.95" />
                <stop offset="100%" stop-color="#1e40af" stop-opacity="0.85" />
              </linearGradient>
              <marker id="arrowHeadCyan" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M1,1 L7,4 L1,7 Z" fill="#38bdf8" />
              </marker>
              <marker id="arrowHeadAmber" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M1,1 L7,4 L1,7 Z" fill="#fbbf24" />
              </marker>
              <marker id="arrowHeadWhite" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M1,1 L7,4 L1,7 Z" fill="#ffffff" />
              </marker>
            </defs>

            <!-- Background Grid -->
            <rect width="800" height="480" rx="10" fill="#040816" />
            <g opacity="0.1" stroke="#38bdf8" stroke-width="1">
              <line x1="0" y1="60" x2="800" y2="60" /><line x1="0" y1="120" x2="800" y2="120" /><line x1="0" y1="180" x2="800" y2="180" /><line x1="0" y1="240" x2="800" y2="240" /><line x1="0" y1="300" x2="800" y2="300" /><line x1="0" y1="360" x2="800" y2="360" /><line x1="0" y1="420" x2="800" y2="420" />
              <line x1="100" y1="0" x2="100" y2="480" /><line x1="200" y1="0" x2="200" y2="480" /><line x1="300" y1="0" x2="300" y2="480" /><line x1="400" y1="0" x2="400" y2="480" /><line x1="500" y1="0" x2="500" y2="480" /><line x1="600" y1="0" x2="600" y2="480" /><line x1="700" y1="0" x2="700" y2="480" />
            </g>

            <!-- Title Header -->
            <text x="400" y="44" fill="#ffffff" font-family="'Space Grotesk', Outfit, sans-serif" font-size="22" font-weight="bold" text-anchor="middle" letter-spacing="1.5">FORWARD BIASED P-N JUNCTION</text>

            <!-- Depletion Region Narrowed Bracket -->
            <text x="400" y="82" fill="#e2e8f0" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">DEPLETION REGION (NARROWED)</text>
            <path d="M 360 88 L 360 96 L 440 96 L 440 88" fill="none" stroke="#94a3b8" stroke-width="1.5" />

            <!-- P-Type Semiconductor Header -->
            <text x="230" y="82" fill="#fb923c" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">P-type Semiconductor</text>

            <!-- N-Type Semiconductor Header -->
            <text x="570" y="82" fill="#38bdf8" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">N-type Semiconductor</text>

            <!-- P-Region Block -->
            <rect x="110" y="105" width="250" height="170" rx="6" fill="url(#pTypeGradFwd)" stroke="#ea580c" stroke-width="2" />

            <!-- N-Region Block -->
            <rect x="440" y="105" width="250" height="170" rx="6" fill="url(#nTypeGradFwd)" stroke="#2563eb" stroke-width="2" />

            <!-- Depletion Layer P-side -->
            <rect x="360" y="105" width="40" height="170" fill="#451a03" stroke="#ea580c" stroke-dasharray="3,3" stroke-width="1.5" />
            <!-- Depletion Layer N-side -->
            <rect x="400" y="105" width="40" height="170" fill="#172554" stroke="#2563eb" stroke-dasharray="3,3" stroke-width="1.5" />

            <!-- P-N Junction Metallurgical Line -->
            <line x1="400" y1="105" x2="400" y2="275" stroke="#ffffff" stroke-width="2" />
            <!-- Arrow pointing to P-N Junction -->
            <line x1="400" y1="315" x2="400" y2="282" stroke="#ffffff" stroke-width="1.8" marker-end="url(#arrowHeadWhite)" />
            <text x="400" y="332" fill="#ffffff" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">P-N Junction</text>

            <!-- Holes (+) in P-type -->
            <g fill="#ea580c" stroke="#fef08a" stroke-width="1.5">
              <circle cx="140" cy="130" r="13" /><text x="140" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="210" cy="130" r="13" /><text x="210" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="280" cy="130" r="13" /><text x="280" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="140" cy="180" r="13" /><text x="140" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="210" cy="180" r="13" /><text x="210" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="280" cy="180" r="13" /><text x="280" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="140" cy="230" r="13" /><text x="140" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="210" cy="230" r="13" /><text x="210" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="280" cy="230" r="13" /><text x="280" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="340" cy="230" r="13" /><text x="340" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
            </g>

            <!-- Label Holes (+) -->
            <text x="210" y="188" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">Holes (⊕)</text>

            <!-- Holes Flow Arrows (pointing right towards junction) -->
            <line x1="300" y1="130" x2="350" y2="130" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />
            <line x1="300" y1="180" x2="350" y2="180" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />
            <line x1="300" y1="230" x2="350" y2="230" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />

            <!-- Immobile Negative Ions in Depletion Layer (P-side) -->
            <g fill="#7c2d12" stroke="#ea580c" stroke-width="1.2">
              <circle cx="380" cy="125" r="9" /><text x="380" y="129" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="380" cy="155" r="9" /><text x="380" y="159" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="380" cy="185" r="9" /><text x="380" y="189" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="380" cy="215" r="9" /><text x="380" y="219" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="380" cy="245" r="9" /><text x="380" y="249" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
            </g>

            <!-- Immobile Positive Ions in Depletion Layer (N-side) -->
            <g fill="#1e3a8a" stroke="#38bdf8" stroke-width="1.2">
              <circle cx="420" cy="125" r="9" /><text x="420" y="130" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="420" cy="155" r="9" /><text x="420" y="160" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="420" cy="185" r="9" /><text x="420" y="190" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="420" cy="215" r="9" /><text x="420" y="220" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="420" cy="245" r="9" /><text x="420" y="250" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
            </g>

            <!-- Free Electrons Flow Arrows (pointing left towards junction) -->
            <line x1="500" y1="130" x2="450" y2="130" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />
            <line x1="500" y1="180" x2="450" y2="180" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />
            <line x1="500" y1="230" x2="450" y2="230" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />

            <!-- Free Electrons (-) in N-type -->
            <g fill="#1d4ed8" stroke="#67e8f9" stroke-width="1.5">
              <circle cx="520" cy="130" r="13" /><text x="520" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="590" cy="130" r="13" /><text x="590" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="660" cy="130" r="13" /><text x="660" y="135" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="520" cy="180" r="13" /><text x="520" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="590" cy="180" r="13" /><text x="590" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="660" cy="180" r="13" /><text x="660" y="185" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="520" cy="230" r="13" /><text x="520" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="590" cy="230" r="13" /><text x="590" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="660" cy="230" r="13" /><text x="660" y="235" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
            </g>

            <!-- Label Free Electrons (-) -->
            <text x="590" y="188" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">Free Electrons (⊖)</text>

            <!-- Bottom Labels under Blocks -->
            <text x="235" y="300" fill="#fb923c" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">P-type Semiconductor</text>
            <text x="565" y="300" fill="#38bdf8" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">N-type Semiconductor</text>

            <!-- External Wiring to Battery -->
            <!-- Positive Lead (P-side to Battery +) -->
            <path d="M 110 190 L 60 190 L 60 380 L 320 380" fill="none" stroke="#ea580c" stroke-width="3" />
            <!-- Negative Lead (N-side to Battery -) -->
            <path d="M 690 190 L 740 190 L 740 380 L 480 380" fill="none" stroke="#3b82f6" stroke-width="3" />

            <!-- Conventional Current Arrow (Left wire) -->
            <line x1="60" y1="360" x2="60" y2="280" stroke="#fde047" stroke-width="3" marker-end="url(#arrowHeadWhite)" />
            <line x1="35" y1="420" x2="220" y2="420" stroke="#fde047" stroke-width="3" marker-end="url(#arrowHeadWhite)" />
            <text x="127" y="442" fill="#fde047" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">Conventional Current (I)</text>

            <!-- Battery Graphic -->
            <!-- Positive Half -->
            <rect x="320" y="350" width="80" height="60" rx="3" fill="#dc2626" stroke="#f87171" stroke-width="2" />
            <text x="360" y="388" fill="#ffffff" font-size="28" font-weight="bold" text-anchor="middle">+</text>
            <!-- Negative Half -->
            <rect x="400" y="350" width="80" height="60" rx="3" fill="#2563eb" stroke="#60a5fa" stroke-width="2" />
            <text x="440" y="388" fill="#ffffff" font-size="28" font-weight="bold" text-anchor="middle">−</text>

            <!-- Battery Label -->
            <text x="400" y="432" fill="#ffffff" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">External Battery (DC Source)</text>
            <text x="330" y="338" fill="#fca5a5" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">Positive (+) Terminal</text>
            <text x="470" y="338" fill="#93c5fd" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">Negative (−) Terminal</text>

            <!-- Forward Bias Arrow on Return Lead -->
            <line x1="740" y1="280" x2="740" y2="350" stroke="#38bdf8" stroke-width="3" marker-end="url(#arrowHeadCyan)" />
            <text x="670" y="350" fill="#38bdf8" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">Forward Bias</text>
            <text x="670" y="370" fill="#38bdf8" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">(V > 0)</text>
          </svg>
        </div>

        <!-- FORWARD BIAS LAB ELECTRICAL SCHEMATIC -->
        <div class="manual-diagram-card" style="margin: 18px 0; background: #070d1e; border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 10px; padding: 18px; text-align: center;">
          <h4 style="color: #fbbf24; font-size: 14px; margin-bottom: 12px; letter-spacing: 0.8px; text-transform: uppercase;">Forward Bias Laboratory Circuit Schematic (Series Ammeter, Parallel Voltmeter)</h4>
          <svg viewBox="0 0 700 280" width="100%" style="max-width: 640px; height: auto; display: block; margin: 0 auto;">
            <!-- Schematic Lines -->
            <rect width="700" height="280" rx="8" fill="#030712" />
            <!-- Main Loop -->
            <path d="M 120 180 L 120 70 L 260 70" fill="none" stroke="#ef4444" stroke-width="2.5" />
            <path d="M 330 70 L 420 70" fill="none" stroke="#ef4444" stroke-width="2.5" />
            <path d="M 480 70 L 600 70 L 600 180" fill="none" stroke="#1e293b" stroke-width="2.5" />
            <path d="M 600 180 L 120 180" fill="none" stroke="#1e293b" stroke-width="2.5" />

            <!-- DC Variable Supply -->
            <rect x="80" y="160" width="80" height="40" rx="4" fill="#1e293b" stroke="#f59e0b" stroke-width="1.5" />
            <text x="120" y="185" fill="#f59e0b" font-size="12" font-weight="bold" text-anchor="middle">DC Supply (VF)</text>
            <text x="95" y="152" fill="#ef4444" font-size="14" font-weight="bold">+</text>
            <text x="145" y="152" fill="#94a3b8" font-size="14" font-weight="bold">−</text>

            <!-- Diode Symbol -->
            <g transform="translate(260, 50)">
              <polygon points="15,5 50,20 15,35" fill="#ef4444" stroke="#ffffff" stroke-width="1.5" />
              <line x1="50" y1="5" x2="50" y2="35" stroke="#ffffff" stroke-width="3" />
              <line x1="0" y1="20" x2="15" y2="20" stroke="#ef4444" stroke-width="2" />
              <line x1="50" y1="20" x2="70" y2="20" stroke="#ef4444" stroke-width="2" />
              <text x="10" y="0" fill="#fca5a5" font-size="11" font-weight="bold">P (Anode)</text>
              <text x="50" y="0" fill="#93c5fd" font-size="11" font-weight="bold">N (Cathode)</text>
              <text x="35" y="52" fill="#ffffff" font-size="12" font-weight="bold" text-anchor="middle">P-N Diode</text>
            </g>

            <!-- Milliammeter in Series -->
            <g transform="translate(420, 45)">
              <circle cx="30" cy="25" r="25" fill="#0f172a" stroke="#38bdf8" stroke-width="2" />
              <text x="30" y="30" fill="#38bdf8" font-size="15" font-weight="bold" text-anchor="middle">mA</text>
              <text x="0" y="16" fill="#ef4444" font-size="12" font-weight="bold">+</text>
              <text x="60" y="16" fill="#94a3b8" font-size="12" font-weight="bold">−</text>
              <text x="30" y="66" fill="#94a3b8" font-size="11" font-weight="bold" text-anchor="middle">Milliammeter (Series)</text>
            </g>

            <!-- Voltmeter in Parallel across Diode/Output -->
            <path d="M 230 70 L 230 230 L 330 230" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4,3" />
            <path d="M 390 230 L 530 230 L 530 70" fill="none" stroke="#1e293b" stroke-width="2" stroke-dasharray="4,3" />
            <g transform="translate(330, 205)">
              <circle cx="30" cy="25" r="25" fill="#0f172a" stroke="#10b981" stroke-width="2" />
              <text x="30" y="31" fill="#10b981" font-size="16" font-weight="bold" text-anchor="middle">V</text>
              <text x="0" y="16" fill="#ef4444" font-size="12" font-weight="bold">+</text>
              <text x="60" y="16" fill="#94a3b8" font-size="12" font-weight="bold">−</text>
              <text x="30" y="66" fill="#10b981" font-size="11" font-weight="bold" text-anchor="middle">Voltmeter (Parallel)</text>
            </g>
          </svg>
        </div>
      </div>

      <div class="theory-block">
        <h3>3. Reverse Biased P-N Junction</h3>
        <p>When the positive terminal of an external DC source is connected to the <strong>N-type semiconductor</strong> (Cathode) and the negative terminal is connected to the <strong>P-type semiconductor</strong> (Anode), the diode is said to be <strong>Reverse Biased</strong>.</p>
        <ul class="manual-list">
          <li><strong>Depletion Region Widening:</strong> The external potential supports the built-in barrier potential ($V_0 + V_r$). The positive terminal pulls free electrons in the N-region away from the junction, while the negative terminal pulls holes in the P-region away from the junction. Consequently, the depletion region becomes significantly <strong>widened</strong>.</li>
          <li><strong>Minimal Leakage Current ($I_r$):</strong> Because majority carriers cannot cross the barrier, only thermally generated minority carriers (electrons in P-region, holes in N-region) are swept across the junction by the electric field, giving rise to an extremely minute <strong>Reverse Saturation Current ($I_0$)</strong> on the order of microamperes ($\\mu\\text{A}$).</li>
          <li><strong>Current Insensitivity:</strong> Up to moderate reverse voltages (before Zener or avalanche breakdown occurs), $I_r$ remains virtually constant and negligible.</li>
          <li><strong>Circuit Arrangement:</strong> The microammeter is connected in <strong>series</strong> ($0 - 100\\;\\mu\\text{A}$ range), and the voltmeter is connected in <strong>parallel</strong> ($0 - 30\\text{ V}$ range).</li>
        </ul>

        <!-- IMAGE 3: REVERSE BIASED P-N JUNCTION CHARGE CARRIER DIAGRAM -->
        <div class="manual-diagram-card" style="margin: 18px 0; background: #070d1e; border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 18px; text-align: center;">
          <h4 style="color: #ffffff; font-size: 15px; margin-bottom: 12px; letter-spacing: 0.8px; text-transform: uppercase;">Reverse Biased P-N Junction (Internal Mechanism & Charge Carriers)</h4>
          <svg viewBox="0 0 800 480" width="100%" style="max-width: 720px; height: auto; display: block; margin: 0 auto; filter: drop-shadow(0 4px 12px rgba(0,0,0,0.5));">
            <defs>
              <linearGradient id="pTypeGradRev" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#78350f" stop-opacity="0.95" />
                <stop offset="100%" stop-color="#b45309" stop-opacity="0.85" />
              </linearGradient>
              <linearGradient id="nTypeGradRev" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#1e40af" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#1e3a8a" stop-opacity="0.95" />
              </linearGradient>
            </defs>

            <!-- Background Grid -->
            <rect width="800" height="480" rx="10" fill="#040816" />
            <g opacity="0.1" stroke="#38bdf8" stroke-width="1">
              <line x1="0" y1="60" x2="800" y2="60" /><line x1="0" y1="120" x2="800" y2="120" /><line x1="0" y1="180" x2="800" y2="180" /><line x1="0" y1="240" x2="800" y2="240" /><line x1="0" y1="300" x2="800" y2="300" /><line x1="0" y1="360" x2="800" y2="360" /><line x1="0" y1="420" x2="800" y2="420" />
            </g>

            <!-- Title Header -->
            <text x="400" y="44" fill="#ffffff" font-family="'Space Grotesk', Outfit, sans-serif" font-size="22" font-weight="bold" text-anchor="middle" letter-spacing="1.5">REVERSE BIASED P-N JUNCTION</text>

            <!-- Depletion Region Widened Bracket -->
            <text x="400" y="78" fill="#e2e8f0" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">DEPLETION REGION (WIDENED)</text>
            <path d="M 310 84 L 310 92 L 490 92 L 490 84" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="3,3" />

            <!-- P-Type Semiconductor Header -->
            <text x="210" y="82" fill="#fb923c" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">P-type Semiconductor</text>

            <!-- N-Type Semiconductor Header -->
            <text x="590" y="82" fill="#38bdf8" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">N-type Semiconductor</text>

            <!-- Metal Contacts on Ends -->
            <rect x="95" y="120" width="18" height="140" rx="3" fill="#64748b" stroke="#cbd5e1" stroke-width="1.5" />
            <rect x="687" y="120" width="18" height="140" rx="3" fill="#64748b" stroke="#cbd5e1" stroke-width="1.5" />

            <!-- P-Region Block (Narrowed due to wide depletion layer) -->
            <rect x="113" y="105" width="200" height="170" rx="4" fill="url(#pTypeGradRev)" stroke="#ea580c" stroke-width="2" />

            <!-- N-Region Block (Narrowed) -->
            <rect x="487" y="105" width="200" height="170" rx="4" fill="url(#nTypeGradRev)" stroke="#2563eb" stroke-width="2" />

            <!-- Depletion Layer Widened P-side (More columns of negative ions) -->
            <rect x="313" y="105" width="87" height="170" fill="#451a03" stroke="#ea580c" stroke-dasharray="3,3" stroke-width="1.5" />
            <!-- Depletion Layer Widened N-side (More columns of positive ions) -->
            <rect x="400" y="105" width="87" height="170" fill="#172554" stroke="#2563eb" stroke-dasharray="3,3" stroke-width="1.5" />

            <!-- P-N Junction Metallurgical Line -->
            <line x1="400" y1="105" x2="400" y2="275" stroke="#ffffff" stroke-width="2" />
            <line x1="400" y1="315" x2="400" y2="282" stroke="#ffffff" stroke-width="1.8" marker-end="url(#arrowHeadWhite)" />
            <text x="400" y="332" fill="#ffffff" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">P-N Junction</text>

            <!-- Holes (+) in P-type being pulled LEFT away from junction -->
            <g fill="#ea580c" stroke="#fef08a" stroke-width="1.5">
              <circle cx="145" cy="140" r="13" /><text x="145" y="145" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="215" cy="140" r="13" /><text x="215" y="145" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="145" cy="190" r="13" /><text x="145" y="195" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="215" cy="190" r="13" /><text x="215" y="195" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="145" cy="240" r="13" /><text x="145" y="245" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="215" cy="240" r="13" /><text x="215" y="245" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">+</text>
            </g>
            <text x="210" y="195" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">Holes (⊕)</text>

            <!-- Holes Movement Arrows (pointing LEFT) -->
            <line x1="300" y1="140" x2="245" y2="140" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />
            <line x1="300" y1="190" x2="245" y2="190" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />
            <line x1="300" y1="240" x2="245" y2="240" stroke="#f59e0b" stroke-width="4" marker-end="url(#arrowHeadAmber)" />

            <!-- Immobile Negative Ions in Depletion Layer (2 columns on P-side) -->
            <g fill="#7c2d12" stroke="#ea580c" stroke-width="1.2">
              <circle cx="335" cy="125" r="9" /><text x="335" y="129" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="370" cy="125" r="9" /><text x="370" y="129" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="335" cy="155" r="9" /><text x="335" y="159" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="370" cy="155" r="9" /><text x="370" y="159" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="335" cy="185" r="9" /><text x="335" y="189" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="370" cy="185" r="9" /><text x="370" y="189" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="335" cy="215" r="9" /><text x="335" y="219" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="370" cy="215" r="9" /><text x="370" y="219" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="335" cy="245" r="9" /><text x="335" y="249" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="370" cy="245" r="9" /><text x="370" y="249" fill="#fca5a5" font-size="13" font-weight="bold" text-anchor="middle">−</text>
            </g>

            <!-- Immobile Positive Ions in Depletion Layer (2 columns on N-side) -->
            <g fill="#1e3a8a" stroke="#38bdf8" stroke-width="1.2">
              <circle cx="430" cy="125" r="9" /><text x="430" y="130" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="465" cy="125" r="9" /><text x="465" y="130" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="430" cy="155" r="9" /><text x="430" y="160" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="465" cy="155" r="9" /><text x="465" y="160" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="430" cy="185" r="9" /><text x="430" y="190" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="465" cy="185" r="9" /><text x="465" y="190" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="430" cy="215" r="9" /><text x="430" y="220" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="465" cy="215" r="9" /><text x="465" y="220" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="430" cy="245" r="9" /><text x="430" y="250" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
              <circle cx="465" cy="245" r="9" /><text x="465" y="250" fill="#93c5fd" font-size="13" font-weight="bold" text-anchor="middle">+</text>
            </g>

            <!-- Free Electrons Movement Arrows (pointing RIGHT towards battery +) -->
            <line x1="500" y1="140" x2="555" y2="140" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />
            <line x1="500" y1="190" x2="555" y2="190" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />
            <line x1="500" y1="240" x2="555" y2="240" stroke="#38bdf8" stroke-width="4" marker-end="url(#arrowHeadCyan)" />

            <!-- Free Electrons (-) in N-type -->
            <g fill="#1d4ed8" stroke="#67e8f9" stroke-width="1.5">
              <circle cx="585" cy="140" r="13" /><text x="585" y="145" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="655" cy="140" r="13" /><text x="655" y="145" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="585" cy="190" r="13" /><text x="585" y="195" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="655" cy="190" r="13" /><text x="655" y="195" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="585" cy="240" r="13" /><text x="585" y="245" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
              <circle cx="655" cy="240" r="13" /><text x="655" y="245" fill="#ffffff" font-size="16" font-weight="bold" text-anchor="middle">−</text>
            </g>
            <text x="590" y="195" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">Free Electrons (⊖)</text>

            <!-- External Wiring to Reversed Battery -->
            <path d="M 95 190 L 45 190 L 45 380 L 320 380" fill="none" stroke="#64748b" stroke-width="3" />
            <path d="M 705 190 L 755 190 L 755 380 L 480 380" fill="none" stroke="#64748b" stroke-width="3" />

            <!-- Minimal Leakage Current Arrow -->
            <line x1="120" y1="420" x2="250" y2="420" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4,4" marker-end="url(#arrowHeadWhite)" />
            <text x="185" y="440" fill="#94a3b8" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">No Significant Current (Ir)</text>
            <text x="185" y="456" fill="#64748b" font-family="sans-serif" font-size="11" text-anchor="middle">(Minimal Leakage Current)</text>

            <!-- Reversed Battery Graphic: Negative (-) on Left, Positive (+) on Right -->
            <rect x="320" y="350" width="80" height="60" rx="3" fill="#2563eb" stroke="#60a5fa" stroke-width="2" />
            <text x="360" y="388" fill="#ffffff" font-size="28" font-weight="bold" text-anchor="middle">−</text>

            <!-- Standard Battery Cell Plates Symbol Inside -->
            <line x1="390" y1="362" x2="390" y2="398" stroke="#ffffff" stroke-width="2" />
            <line x1="410" y1="355" x2="410" y2="405" stroke="#ffffff" stroke-width="3.5" />

            <rect x="415" y="350" width="80" height="60" rx="3" fill="#dc2626" stroke="#f87171" stroke-width="2" />
            <text x="455" y="388" fill="#ffffff" font-size="28" font-weight="bold" text-anchor="middle">+</text>

            <!-- Battery Label -->
            <text x="400" y="432" fill="#ffffff" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">External Battery (DC Source)</text>
            <text x="325" y="338" fill="#93c5fd" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">Negative (−) Terminal</text>
            <text x="475" y="338" fill="#fca5a5" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">Positive (+) Terminal</text>

            <!-- Reverse Bias Annotation on Right -->
            <text x="670" y="350" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">Reverse Bias</text>
            <text x="670" y="370" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">(V < 0)</text>
          </svg>
        </div>

        <!-- REVERSE BIAS LAB ELECTRICAL SCHEMATIC -->
        <div class="manual-diagram-card" style="margin: 18px 0; background: #070d1e; border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 18px; text-align: center;">
          <h4 style="color: #38bdf8; font-size: 14px; margin-bottom: 12px; letter-spacing: 0.8px; text-transform: uppercase;">Reverse Bias Laboratory Circuit Schematic (Series Microammeter, Parallel Voltmeter)</h4>
          <svg viewBox="0 0 700 280" width="100%" style="max-width: 640px; height: auto; display: block; margin: 0 auto;">
            <!-- Schematic Lines -->
            <rect width="700" height="280" rx="8" fill="#030712" />
            <!-- Main Loop -->
            <path d="M 120 180 L 120 70 L 260 70" fill="none" stroke="#ef4444" stroke-width="2.5" />
            <path d="M 330 70 L 420 70" fill="none" stroke="#ef4444" stroke-width="2.5" />
            <path d="M 480 70 L 600 70 L 600 180" fill="none" stroke="#1e293b" stroke-width="2.5" />
            <path d="M 600 180 L 120 180" fill="none" stroke="#1e293b" stroke-width="2.5" />

            <!-- DC Variable Supply (Reverse) -->
            <rect x="80" y="160" width="80" height="40" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5" />
            <text x="120" y="185" fill="#38bdf8" font-size="12" font-weight="bold" text-anchor="middle">DC Supply (VR)</text>
            <text x="95" y="152" fill="#ef4444" font-size="14" font-weight="bold">+</text>
            <text x="145" y="152" fill="#94a3b8" font-size="14" font-weight="bold">−</text>

            <!-- Reversed Diode Symbol (Cathode connects to DC +, Anode connects to Microammeter +) -->
            <g transform="translate(260, 50)">
              <polygon points="55,5 20,20 55,35" fill="#38bdf8" stroke="#ffffff" stroke-width="1.5" />
              <line x1="20" y1="5" x2="20" y2="35" stroke="#ffffff" stroke-width="3" />
              <line x1="0" y1="20" x2="20" y2="20" stroke="#ef4444" stroke-width="2" />
              <line x1="55" y1="20" x2="70" y2="20" stroke="#ef4444" stroke-width="2" />
              <text x="10" y="0" fill="#93c5fd" font-size="11" font-weight="bold">N (Cathode)</text>
              <text x="50" y="0" fill="#fca5a5" font-size="11" font-weight="bold">P (Anode)</text>
              <text x="35" y="52" fill="#ffffff" font-size="12" font-weight="bold" text-anchor="middle">Reverse-Biased Diode</text>
            </g>

            <!-- Microammeter in Series -->
            <g transform="translate(420, 45)">
              <circle cx="30" cy="25" r="25" fill="#0f172a" stroke="#a855f7" stroke-width="2" />
              <text x="30" y="30" fill="#a855f7" font-size="14" font-weight="bold" text-anchor="middle">μA</text>
              <text x="0" y="16" fill="#ef4444" font-size="12" font-weight="bold">+</text>
              <text x="60" y="16" fill="#94a3b8" font-size="12" font-weight="bold">−</text>
              <text x="30" y="66" fill="#94a3b8" font-size="11" font-weight="bold" text-anchor="middle">Microammeter (Series)</text>
            </g>

            <!-- Voltmeter in Parallel across Diode/Output -->
            <path d="M 230 70 L 230 230 L 330 230" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4,3" />
            <path d="M 390 230 L 530 230 L 530 70" fill="none" stroke="#1e293b" stroke-width="2" stroke-dasharray="4,3" />
            <g transform="translate(330, 205)">
              <circle cx="30" cy="25" r="25" fill="#0f172a" stroke="#10b981" stroke-width="2" />
              <text x="30" y="31" fill="#10b981" font-size="16" font-weight="bold" text-anchor="middle">V</text>
              <text x="0" y="16" fill="#ef4444" font-size="12" font-weight="bold">+</text>
              <text x="60" y="16" fill="#94a3b8" font-size="12" font-weight="bold">−</text>
              <text x="30" y="66" fill="#10b981" font-size="11" font-weight="bold" text-anchor="middle">Voltmeter (Parallel)</text>
            </g>
          </svg>
        </div>
      </div>

      <div class="theory-block">
        <h3>4. Comparison: Forward Bias vs. Reverse Bias</h3>
        <div class="table-responsive" style="overflow-x:auto;">
          <table class="manual-table" style="width:100%; border-collapse:collapse; margin-top:10px;">
            <thead>
              <tr style="background:#0f172a; color:#ffffff;">
                <th style="padding:8px 12px; border:1px solid #334155;">Characteristic Parameter</th>
                <th style="padding:8px 12px; border:1px solid #334155;">Forward Bias</th>
                <th style="padding:8px 12px; border:1px solid #334155;">Reverse Bias</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>Polarity of Supply</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;">Anode (+) to P, Cathode (−) to N</td>
                <td style="padding:8px 12px; border:1px solid #334155;">Anode (+) to N, Cathode (−) to P</td>
              </tr>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>Depletion Layer Width</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;">Significantly Narrowed</td>
                <td style="padding:8px 12px; border:1px solid #334155;">Significantly Widened</td>
              </tr>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>Barrier Potential</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;">Reduced ($V_0 - V_f$)</td>
                <td style="padding:8px 12px; border:1px solid #334155;">Increased ($V_0 + V_r$)</td>
              </tr>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>Current Conduction</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;">High (Milliamperes, mA), driven by majority carriers</td>
                <td style="padding:8px 12px; border:1px solid #334155;">Negligible (Microamperes, μA), driven by minority carriers</td>
              </tr>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>Junction Resistance</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;">Very low (typically $10 - 50\\;\\Omega$)</td>
                <td style="padding:8px 12px; border:1px solid #334155;">Extremely high (Megaohms, $\\text{M}\\Omega$)</td>
              </tr>
              <tr>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>V-I Characteristic Quadrant</strong></td>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>1st Quadrant</strong> ($V_f \\ge 0, I_f \\ge 0$)</td>
                <td style="padding:8px 12px; border:1px solid #334155;"><strong>3rd Quadrant</strong> ($V_r < 0, I_r < 0$)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `,
    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Select Bias Operating Mode & Configure Meter Ranges</h4>
            <p>For <strong>Forward Bias</strong>, toggle the Voltmeter range selector to <strong>1.5 V</strong> (upper scale) and the Ammeter range to <strong>10 mA</strong> (upper scale). For <strong>Reverse Bias</strong>, toggle the Voltmeter to <strong>30 V</strong> (lower scale) and the Ammeter to <strong>100 μA</strong> (lower scale).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Connect the Circuit Terminals</h4>
            <p>Use the interactive banana-plug cables to wire the apparatus, or click <strong>Auto Connect Forward</strong> / <strong>Auto Connect Reverse</strong>. Ensure the ammeter is in series and the voltmeter is in parallel across the DC supply.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Power ON the Apparatus</h4>
            <p>Flip the central heavy-duty toggle switch to <strong>ON</strong>. The red indicator lamp illuminates and the dynamic analog meters activate.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Adjust Variable DC Voltage Knob</h4>
            <p>Rotate the rotary voltage potentiometer smoothly. In Forward Bias, increment $V_f$ in small steps of $0.1\\text{ V}$ (especially near the knee region $0.6 - 0.7\\text{ V}$). In Reverse Bias, increment $V_r$ in steps of $2.0\\text{ V}$ up to $30\\text{ V}$.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Record Observations & Plot V-I Characteristic Curves</h4>
            <p>Click <strong>Record Observation</strong> at each voltage step. Watch the live 1st-quadrant Forward curve and 3rd-quadrant Reverse curve update dynamically.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Export Academic PDF Report</h4>
            <p>Click <strong>Export PDF Report</strong> to generate an official laboratory record complete with your observation tables, calculated least counts, and high-resolution live graphs.</p>
          </div>
        </div>
      </div>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li><strong>Forward Bias Setup:</strong> Set the Voltmeter range selector to 1.5 V and the Ammeter range selector to 10 mA.</li>
        <li>Connect the Forward DC Output (+) to the P terminal of the Forward Bias diode with a red wire.</li>
        <li>Connect the N terminal of the Forward Bias diode to the Ammeter (+) terminal.</li>
        <li>Connect the Ammeter (−) terminal back to the Forward DC Output (−) terminal with a black wire.</li>
        <li>Connect the Voltmeter (+) to the Forward DC Output (+) and the Voltmeter (−) to the Forward DC Output (−) to measure the voltage across the circuit in parallel.</li>
        <li>Switch the power toggle to <strong>ON</strong>. Verify that the indicator lamp glows.</li>
        <li>Beginning from 0.0 V, slowly rotate the Forward Bias knob ($V_F$) in steps of 0.1 V. Notice that current remains almost zero until $\\approx 0.6\\text{ V}$.</li>
        <li>Beyond $0.6\\text{ V}$, observe the exponential rise in forward current. Record at least 6 to 8 readings in the Forward Bias observation table.</li>
        <li><strong>Reverse Bias Setup:</strong> Switch the power toggle to <strong>OFF</strong>. Set the Voltmeter range to 30 V and the Ammeter range to 100 μA.</li>
        <li>Connect the Reverse DC Output (+) to the N terminal of the Reverse Bias diode, the Diode P terminal to the Microammeter (+), and Microammeter (−) to the Reverse DC Output (−).</li>
        <li>Connect the Voltmeter in parallel across the Reverse DC Output (+/−).</li>
        <li>Switch the power toggle to <strong>ON</strong>. Gradually adjust the Reverse Bias knob ($V_R$) in steps of 2.0 V to 5.0 V up to 30 V.</li>
        <li>Record the reverse voltage ($V_r$) and microammeter current ($I_r$). Note that $1\\;\\mu\\text{A} = 0.001\\text{ mA}$.</li>
        <li>Observe the 3rd quadrant graph display and export the observation report.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-block">
        <h4>1. Shockley Ideal Diode Equation</h4>
        <div class="math-callout formula-highlight">I = I_0 \\left( e^{\\frac{V}{\\eta V_t}} - 1 \\right)</div>
        <p>Where:</p>
        <ul class="manual-list">
          <li><strong>I:</strong> Net diode current (Amperes).</li>
          <li><strong>I₀:</strong> Reverse saturation current (typically $10^{-12}\\text{ A}$ to $10^{-8}\\text{ A}$).</li>
          <li><strong>V:</strong> Voltage applied across the diode junction (positive for forward bias, negative for reverse bias).</li>
          <li><strong>η (eta):</strong> Ideality factor ($1 \\le \\eta \\le 2$; $\\eta \\approx 1$ for Germanium, $\\eta \\approx 1.3 - 2$ for Silicon).</li>
          <li><strong>Vₜ:</strong> Thermal voltage.</li>
        </ul>
      </div>

      <div class="formula-block">
        <h4>2. Thermal Voltage</h4>
        <div class="math-callout">V_t = \\frac{k \\cdot T}{q}</div>
        <p>Where:</p>
        <ul class="manual-list">
          <li><strong>k:</strong> Boltzmann's constant ($1.380649 \\times 10^{-23}\\text{ J/K}$).</li>
          <li><strong>T:</strong> Absolute thermodynamic temperature in Kelvin ($T \\approx 300\\text{ K}$ at room temperature, yielding $V_t \\approx 25.86\\text{ mV} \\approx 26\\text{ mV}$).</li>
          <li><strong>q:</strong> Elementary electronic charge ($1.60217663 \\times 10^{-19}\\text{ C}$).</li>
        </ul>
      </div>

      <div class="formula-block">
        <h4>3. Dynamic (AC) Forward Resistance</h4>
        <div class="math-callout">r_d = \\frac{\\Delta V_f}{\\Delta I_f} = \\frac{V_2 - V_1}{I_2 - I_1}</div>
        <p>Represents the reciprocal of the slope of the forward V-I characteristic curve above the cut-in knee voltage.</p>
      </div>

      <div class="formula-block">
        <h4>4. Static (DC) Forward Resistance</h4>
        <div class="math-callout">R_{dc} = \\frac{V_f}{I_f}</div>
        <p>The ratio of DC voltage to DC current at a specific operating quiescent point (Q-point).</p>
      </div>
    `,
    observations: `
      <div class="obs-table-wrapper">
        <h4>Least Count of Instruments:</h4>
        <div class="obs-meta-grid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-bottom: 16px;">
          <div class="detail-meta-tag"><strong>Forward Voltmeter (1.5 V Range):</strong> 0.025 V (1.5 V / 60 div)</div>
          <div class="detail-meta-tag"><strong>Forward Milliammeter (10 mA Range):</strong> 0.2 mA (10 mA / 50 div)</div>
          <div class="detail-meta-tag"><strong>Reverse Voltmeter (30 V Range):</strong> 0.5 V (30 V / 60 div)</div>
          <div class="detail-meta-tag"><strong>Reverse Microammeter (100 μA Range):</strong> 2 μA = 0.002 mA (100 μA / 50 div)</div>
        </div>

        <h4>Table 1: Forward Bias Characteristics ($V_f$ vs $I_f$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>S.No.</th>
              <th>Forward Voltage $V_f$ (Volt)</th>
              <th>Forward Current $I_f$ (mA)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>0.10</td><td>0.00</td></tr>
            <tr><td>2</td><td>0.30</td><td>0.01</td></tr>
            <tr><td>3</td><td>0.50</td><td>0.05</td></tr>
            <tr><td>4</td><td>0.60</td><td>0.25</td></tr>
            <tr><td>5</td><td>0.65</td><td>0.95</td></tr>
            <tr><td>6</td><td>0.70</td><td>2.45</td></tr>
            <tr><td>7</td><td>0.75</td><td>4.60</td></tr>
            <tr><td>8</td><td>0.80</td><td>7.20</td></tr>
          </tbody>
        </table>

        <h4 style="margin-top:20px;">Table 2: Reverse Bias Characteristics ($V_r$ vs $I_r$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>S.No.</th>
              <th>Reverse Voltage $V_r$ (Volt)</th>
              <th>Reverse Current $I_r$ (mA)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>2.0</td><td>0.0001 (0.1 μA)</td></tr>
            <tr><td>2</td><td>5.0</td><td>0.0003 (0.3 μA)</td></tr>
            <tr><td>3</td><td>10.0</td><td>0.0005 (0.5 μA)</td></tr>
            <tr><td>4</td><td>15.0</td><td>0.0008 (0.8 μA)</td></tr>
            <tr><td>5</td><td>20.0</td><td>0.0010 (1.0 μA)</td></tr>
            <tr><td>6</td><td>25.0</td><td>0.0013 (1.3 μA)</td></tr>
            <tr><td>7</td><td>30.0</td><td>0.0015 (1.5 μA)</td></tr>
          </tbody>
        </table>
      </div>
    `,
    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The forward V-I characteristic curve of the P-N junction diode lies in the <strong>1st Quadrant</strong>. The cut-in (knee) voltage is observed at approximately <strong>0.65 V to 0.70 V</strong> (characteristic of Silicon).</li>
          <li>Below the cut-in voltage, forward current is negligible. Beyond the knee, current increases sharply with voltage.</li>
          <li>The reverse V-I characteristic lies in the <strong>3rd Quadrant</strong>. Reverse current remains virtually constant at an extremely minute level ($\approx 0.1 - 1.5\\;\\mu\\text{A} = 0.0001 - 0.0015\\text{ mA}$), confirming unidirectional conduction.</li>
          <li>Dynamic forward resistance is small ($r_d \\approx 20 - 35\\;\\Omega$), whereas reverse resistance is extremely large ($R_r > 10\\;\\text{M}\\Omega$).</li>
        </ol>
      </div>
`
  },

  "pof-attenuation": {
    id: "pof-attenuation",
    title: "Measuring Optical Power Attenuation in Plastic Optical Fiber",
    category: "Fiber Optics & Guided-Wave Photonics",
    shortDescription: "Measure reference optical input power and transmitted output power in plastic optical fiber (POF) across varying lengths, evaluate total loss in dB, and determine the attenuation coefficient α in dB/km.",
    difficulty: "Undergraduate Optical Engineering Practical",
    duration: "45 Minutes",
    engine: "Bouguer-Lambert-Beer Guided-Wave Photonic Solver",
    accentColor: "#eab308",

    referenceBooks: [
      {
        title: "Fiber Optics Course",
        source: "NPTEL",
        url: "https://onlinecourses-archive.nptel.ac.in/noc18_ph06/preview",
        description: "Study optical-fiber transmission, attenuation, and optical signal losses."
      },
      {
        title: "Attenuation of Radiation",
        source: "IOP Spark",
        url: "https://spark.iop.org/attenuation-radiation",
        description: "Explore a practical introduction to attenuation and the reduction of transmitted radiation."
      },
      {
        title: "Plastic Optical Fiber-Based Optical Sensors",
        source: "PMC / NCBI",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3478834/",
        description: "Review research on plastic optical fibers, their properties, and optical-sensing applications."
      }
    ],

    aim: `<p class="manual-aim-text">To measure the optical power attenuation in a step-index Plastic Optical Fiber (POF) using an optical power meter, record transmission losses at multiple fiber lengths, plot optical power and decibel attenuation against cable length, and determine the attenuation coefficient ($\\alpha$) in $\\text{dB/km}$.</p>`,

    apparatus: `<p class="manual-aim-text">Stabilized optical transmitter (650 nm visible red LED / diode source), regulated DC power supply, calibrated digital optical power meter with high-sensitivity photodetector (measuring in mW and µW), precision fiber coupling jigs with micrometer X-Y alignment stages, step-index PMMA plastic optical fiber patch cables of calibrated lengths (1 m to 25 m), and dual cylindrical guide rail optical bench.</p>`,

    theory: `
      <div class="theory-block">
        <h3>1. Optical Waveguide Attenuation &amp; Loss Mechanisms</h3>
        <p>Optical attenuation is the reduction of optical power as light propagates through an optical fiber waveguide. In a dielectric waveguide such as a step-index plastic optical fiber (POF) with a polymethyl methacrylate (PMMA) core and fluorinated polymer cladding, power decreases continuously with distance due to several physical processes:</p>
        <ul class="manual-list">
          <li><strong>Rayleigh Scattering:</strong> Microscopic density fluctuations and refractive index inhomogeneities frozen into the polymer matrix scatter light in all directions, attenuating power inversely with the fourth power of wavelength ($\\propto 1/\\lambda^4$).</li>
          <li><strong>Material Absorption:</strong> Intrinsic electronic bandgap transitions in the ultraviolet region and carbon-hydrogen (C-H) vibrational overtone harmonics in the near-infrared region produce strong intrinsic absorption bands, leaving transmission windows in the visible spectrum (notably at $\\lambda \\approx 650\\text{ nm}$). Extrinsic impurities like moisture (O-H bonds) and residual monomer groups add absorption peaks.</li>
          <li><strong>Radiation &amp; Bending Losses:</strong> Macrobending occurs when the fiber is bent into a curve whose radius of curvature is comparable to critical limits, causing higher-order guided rays to exceed the critical angle at the core-cladding boundary and refract into the cladding. Microbending consists of microscopic axial deformations along the fiber jacket.</li>
          <li><strong>Coupling &amp; Connector Losses:</strong> Fresnel reflection at the air-polymer interface facets, lateral/angular misalignment between source and core, and numerical aperture (NA) mismatches introduce localized insertion losses distinct from distributed waveguide attenuation.</li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>2. Distributed Attenuation &amp; Bouguer-Lambert-Beer Law</h3>
        <p>For a homogeneous optical fiber with continuous distributed attenuation coefficient $\\alpha$, the optical power $P(z)$ at distance $z$ along the fiber obeys the differential rate equation:</p>
        <div class="math-callout">\\frac{dP}{dz} = -\\alpha_p P(z) \\implies P(z) = P_{\\text{in}} e^{-\\alpha_p z}</div>
        <p>where $\\alpha_p$ is the linear power attenuation coefficient in $\\text{m}^{-1}$ and $P_{\\text{in}}$ is the coupled optical input power at $z = 0$. In optical communications engineering, attenuation is universally expressed on a logarithmic decibel scale:</p>
        <div class="math-callout formula-highlight">P_{\\text{out}} = P_{\\text{in}} \\times 10^{-\\frac{\\alpha L}{10}}</div>
        <p>where $L$ is the fiber length and $\\alpha$ is the attenuation coefficient in $\\text{dB/unit length}$.</p>
      </div>

      <div class="theory-block">
        <h3>3. Decibel Attenuation &amp; Attenuation Coefficient Formulation</h3>
        <p>The total optical power attenuation $A_{\\text{dB}}$ experienced by light propagating through length $L$ from input power $P_{\\text{in}}$ to output power $P_{\\text{out}}$ is defined as:</p>
        <div class="math-callout formula-highlight">A_{\\text{dB}} = 10 \\log_{10}\\left(\\frac{P_{\\text{in}}}{P_{\\text{out}}}\\right)</div>
        <p>To obtain the normalized attenuation coefficient per kilometre ($\\alpha_{\\text{dB/km}}$) when fiber length is measured in metres ($L_{\\text{m}}$):</p>
        <div class="math-callout">L_{\\text{km}} = \\frac{L_{\\text{m}}}{1000} \\implies \\alpha_{\\text{dB/km}} = \\frac{A_{\\text{dB}}}{L_{\\text{km}}} = \\left(\\frac{1000}{L_{\\text{m}}}\\right) \\times 10 \\log_{10}\\left(\\frac{P_{\\text{in}}}{P_{\\text{out}}}\\right)</div>
        <p>Because $P_{\\text{in}}$ and $P_{\\text{out}}$ appear as a dimensionless quotient, both must be evaluated in identical units (e.g., milliwatts $\\text{mW}$ or microwatts $\\mu\\text{W}$).</p>
      </div>
    `,

    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Apparatus Inspection &amp; Power On</h4>
            <p>Inspect the optical bench components from left to right: Optical Source, Input Coupler, POF Cable, Output Coupling Assembly, and Optical Power Detector. Switch ON the transmitter power supply and verify stable 650 nm red light emission.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Measure Reference Power ($P_{\\text{in}}$)</h4>
            <p>Configure the Optical Power Meter to REFERENCE mode. Align the detector with the calibrated transmitter aperture and trigger a measurement to record the stable optical input power $P_{\\text{in}}$ in mW.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Connect POF &amp; Set Fiber Length</h4>
            <p>Connect the plastic optical fiber patch cable between the input coupling chuck and the output detector receiver. Adjust modeled cable length $L$ (e.g., 1 m, 2 m, 5 m, 10 m, 15 m, 20 m) and verify tight mechanical coupling.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Measure Transmitted Output Power ($P_{\\text{out}}$)</h4>
            <p>Switch the meter to POF OUTPUT mode. Trigger the power measurement to acquire $P_{\\text{out}}$. Observe how transmitted power decreases systematically as fiber length increases.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Calculate Total Attenuation &amp; Attenuation Coefficient</h4>
            <p>Compute total loss $A_{\\text{dB}} = 10 \\log_{10}(P_{\\text{in}} / P_{\\text{out}})$ and normalize to $\\alpha = (1000/L) \\times A_{\\text{dB}}$ in $\\text{dB/km}$. Record the observation in the logbook table.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Analyze Telemetry Plots &amp; Deduce $\\alpha$</h4>
            <p>Log multiple fiber lengths. Observe the exponential curve of $P_{\\text{out}}$ vs $L$ and linear slope of $A_{\\text{dB}}$ vs $L$. Compute the average attenuation coefficient across all measurement trials.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <ol class="manual-ordered-list">
          <li>Place the optical transmitter, input coupler, POF cable holder, and optical detector on the parallel cylindrical guide rails of the optical bench.</li>
          <li>Power on the optical source unit. Allow the transmitter LED/laser to stabilize for 2 minutes to ensure constant emission irradiance.</li>
          <li>Position the detector at the reference measurement port to measure direct transmitter output power. Record this value as $P_{\\text{in}}$ in milliwatts (mW).</li>
          <li>Clean both optical fiber facets with isopropyl lens wipes. Insert the input end into the input coupler chuck and the output end into the detector coupling mount.</li>
          <li>Select an initial fiber length $L = 1.0\\text{ m}$. Ensure the cable rests along a smooth, unbent trajectory without mechanical microbends.</li>
          <li>Optimize alignment knobs for maximum transmitted signal on the digital power meter. Press <strong>Measure Power</strong> and record $P_{\\text{out}}$.</li>
          <li>Calculate total attenuation: $A_{\\text{dB}} = 10 \\log_{10}(P_{\\text{in}} / P_{\\text{out}})$.</li>
          <li>Calculate attenuation coefficient: $\\alpha_{\\text{dB/km}} = \\frac{1000}{L_{\\text{m}}} \\times A_{\\text{dB}}$.</li>
          <li>Repeat measurements for $L = 2.0\\text{ m}$, $5.0\\text{ m}$, $10.0\\text{ m}$, $15.0\\text{ m}$, and $20.0\\text{ m}$.</li>
          <li>Record all observations in the tabular column. Plot $P_{\\text{out}}$ vs $L$ and total attenuation $A_{\\text{dB}}$ vs $L$. Determine the mean slope and attenuation coefficient.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="formulas-container">
        <div class="formula-card">
          <h4>1. Total Power Attenuation (Decibels)</h4>
          <div class="math-callout formula-highlight">A_{\\text{dB}} = 10 \\log_{10}\\left(\\frac{P_{\\text{in}}}{P_{\\text{out}}}\\right)</div>
          <p class="formula-desc">Where $P_{\\text{in}}$ is optical power entering the fiber and $P_{\\text{out}}$ is optical power emerging from the fiber. Both values must be in the same units (mW or µW).</p>
        </div>

        <div class="formula-card">
          <h4>2. Attenuation Coefficient per Kilometre</h4>
          <div class="math-callout formula-highlight">\\alpha_{\\text{dB/km}} = \\frac{A_{\\text{dB}}}{L_{\\text{km}}} = \\left(\\frac{1000}{L_{\\text{m}}}\\right) \\times 10 \\log_{10}\\left(\\frac{P_{\\text{in}}}{P_{\\text{out}}}\\right)</div>
          <p class="formula-desc">Where $L_{\\text{m}}$ is fiber length in metres and $L_{\\text{km}} = \\frac{L_{\\text{m}}}{1000}$ is fiber length in kilometres.</p>
        </div>

        <div class="formula-card">
          <h4>3. Transmitted Output Power Propagation Model</h4>
          <div class="math-callout">P_{\\text{out}} = P_{\\text{in}} \\times 10^{-\\frac{\\alpha L_{\\text{km}}}{10}} = P_{\\text{in}} \\times 10^{-\\frac{\\alpha L_{\\text{m}}}{10000}}</div>
          <p class="formula-desc">Demonstrates exponential power reduction over propagation distance in a uniform optical waveguide.</p>
        </div>

        <div class="formula-card">
          <h4>4. Total Transmission Loss with Insertion &amp; Bending Loss</h4>
          <div class="math-callout">A_{\\text{total}} = A_{\\text{fiber}} + A_{\\text{coupling}} + A_{\\text{bend}}</div>
          <p class="formula-desc">Accounts for distributed fiber loss alongside localized end-face Fresnel coupling reflection and macrobending radiation loss.</p>
        </div>
      </div>
    `,

    observations: `
      <div class="observations-block">
        <p style="margin-bottom:12px; color:var(--text-secondary, #cbd5e1); font-size:13px;">
          <strong>Calibrated Optical Source Wavelength:</strong> $\\lambda = 650\\text{ nm}$ (Visible Red Diode Emitter)<br>
          <strong>Calibrated Reference Input Power:</strong> $P_{\\text{in}} = 3.00\\text{ mW}$ ($3000\\;\\mu\\text{W}$)
        </p>
        <table class="manual-table">
          <thead>
            <tr>
              <th>S. No.</th>
              <th>Fiber Length $L$ (m)</th>
              <th>Input Power $P_{\\text{in}}$ (mW)</th>
              <th>Output Power $P_{\\text{out}}$ (mW)</th>
              <th>Total Attenuation $A$ (dB)</th>
              <th>Attenuation $\\alpha$ (dB/km)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>1.0</td><td>3.00</td><td>2.88</td><td>0.177</td><td>177.3</td></tr>
            <tr><td>2</td><td>2.0</td><td>3.00</td><td>2.76</td><td>0.362</td><td>181.0</td></tr>
            <tr><td>3</td><td>5.0</td><td>3.00</td><td>2.44</td><td>0.899</td><td>179.8</td></tr>
            <tr><td>4</td><td>10.0</td><td>3.00</td><td>1.98</td><td>1.805</td><td>180.5</td></tr>
            <tr><td>5</td><td>15.0</td><td>3.00</td><td>1.61</td><td>2.704</td><td>180.2</td></tr>
            <tr><td>6</td><td>20.0</td><td>3.00</td><td>1.31</td><td>3.600</td><td>180.0</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The optical power emerging from the plastic optical fiber decreases exponentially with cable length, validating the Bouguer-Lambert-Beer waveguide transmission relation $P_{\\text{out}} = P_{\\text{in}} 10^{-\\alpha L / 10}$.</li>
          <li>The mean attenuation coefficient of the step-index polymethyl methacrylate (PMMA) plastic optical fiber at $\\lambda = 650\\text{ nm}$ was determined to be <strong>$\\alpha \\approx 180 \\pm 5\\text{ dB/km}$</strong> ($0.18\\text{ dB/m}$), matching standard optical engineering benchmarks for PMMA POF.</li>
          <li>Plotting total attenuation in decibels ($A_{\\text{dB}}$) against length ($L$) yields a linear trend whose gradient equals the attenuation coefficient $\\alpha$.</li>
          <li>Sharp macrobending and facet misalignment introduce additional extrinsic radiative losses, demonstrating the importance of proper mechanical radius management and precision coupler alignment in fiber optic links.</li>
        </ol>
      </div>
    `,

    precautions: `
      <div class="precautions-block">
        <ul class="manual-list">
          <li><strong>Source Power Stabilization:</strong> Allow the transmitter to warm up before taking the reference power measurement to avoid thermal drift errors.</li>
          <li><strong>Consistent Facet Cleanliness:</strong> Inspect and clean fiber end facets before insertion into coupling chucks; particulate contamination causes significant localized Fresnel scattering.</li>
          <li><strong>Unit Consistency:</strong> Always ensure input power ($P_{\\text{in}}$) and output power ($P_{\\text{out}}$) use identical units (mW or µW) before computing decibel ratios ($10 \\log_{10}[P_{\\text{in}}/P_{\\text{out}}]$).</li>
          <li><strong>Careful Fiber Handling:</strong> Never bend the plastic optical fiber below its minimum permissible bending radius ($R_{\\text{bend}} < 25\\text{ mm}$), which causes high radiation loss or permanent mechanical deformation.</li>
          <li><strong>Coupling Repeatability:</strong> Maintain consistent alignment chuck locking pressure throughout all length variations to ensure identical input coupling conditions.</li>
        </ul>
      </div>
    `
  },

  "planck": {
    id: "planck",
    title: "Determination of Planck’s Constant using Photocell & LED",
    category: "Quantum Physics & Optoelectronics",
    shortDescription: "Investigate photoelectric emission stopping potentials across calibrated spectral lines, examine semiconductor LED forward knee voltages, and determine Planck's quantum of action h.",
    difficulty: "Undergraduate Physics Practical",
    duration: "45 Minutes",
    engine: "Einstein Photoelectric & Solid-State Bandgap Solver",
    accentColor: "#8b5cf6",

    referenceBooks: [
      {
        title: "The Photoelectric Effect",
        source: "OpenStax University Physics Vol 3",
        url: "https://openstax.org/books/university-physics-volume-3/pages/6-2-photoelectric-effect",
        description: "Explore Einstein's photoelectric equation, work functions, stopping potential, and photon energy quantization."
      },
      {
        title: "Measuring Planck's Constant Using LEDs",
        source: "IOP Spark",
        url: "https://spark.iop.org/measuring-plancks-constant-using-leds",
        description: "Study how forward threshold conduction voltage of optoelectronic LEDs corresponds to semiconductor bandgap emission."
      },
      {
        title: "Quantum Physics & Photons",
        source: "HyperPhysics",
        url: "http://hyperphysics.phy-astr.gsu.edu/hbase/mod1.html",
        description: "Comprehensive review of Planck's postulate, photoelectric experimental curves, and work function benchmarks."
      }
    ],

    aim: `<p class="manual-aim-text">To determine Planck's constant ($h$) experimentally using two complementary quantum techniques: (1) Measuring the stopping potential ($V_s$) of photoelectrons emitted from alkali metal photocathodes under monochromatic spectral line illumination, and (2) Evaluating the forward knee threshold conduction voltage ($V_0$) across light emitting diodes (LEDs) of distinct calibrated peak emission wavelengths.</p>`,

    apparatus: `<p class="manual-aim-text">Stabilized high-pressure mercury arc discharge lamp, precision optical collimating snout, calibrated monochromatic spectral filters (UV 365 nm, Violet 405 nm, Blue 436 nm, Green 546 nm, Yellow 577 nm, Red 633 nm), evacuated quartz phototube with alkali metal photocathodes (Cesium, Potassium, Sodium), regulated variable retarding DC power supply (-3.00 V to +3.00 V), digital electrometer / picoammeter with nanoampere sensitivity, semiconductor LEDs of varying emission wavelengths (395 nm to 635 nm), and series ballast resistor (68 $\\Omega$).</p>`,

    theory: `
      <div class="manual-theory-block">
        <h4>1. Einstein's Photoelectric Effect</h4>
        <p>In 1905, Albert Einstein proposed that electromagnetic radiation is quantized into localized wavepackets called <strong>photons</strong>, each carrying energy proportional to the radiation frequency $\\nu$:</p>
        <div class="formula-card">$$E = h\\nu = \\frac{hc}{\\lambda}$$</div>
        <p>When a monochromatic photon impinges upon a metal photocathode, its entire quantum of energy is transferred to a single electron in a collision. If the photon energy exceeds the cathode surface barrier potential (the <strong>work function</strong> $\\Phi$), a photoelectron is ejected with maximum kinetic energy $K_{\\max}$ according to Einstein's photoelectric equation:</p>
        <div class="formula-card">$$K_{\\max} = h\\nu - \\Phi$$</div>
        <p>By applying a negative (retarding) electric potential to the collector anode, the emitted photoelectrons are decelerated. At a critical opposing voltage known as the <strong>stopping potential</strong> ($V_s$), even the most energetic photoelectrons are halted from reaching the collector plate, causing the net photocurrent to drop to zero ($I = 0$):</p>
        <div class="formula-card">$$e V_s = K_{\\max} = h\\nu - \\Phi \\implies V_s = \\left(\\frac{h}{e}\\right)\\nu - \\frac{\\Phi}{e}$$</div>
        <p>A plot of stopping potential $V_s$ against frequency $\\nu$ yields a straight line with slope $m = h/e$. Planck's constant is directly extracted as $h = m \\cdot e$, where $e = 1.602 \\times 10^{-19}\\text{ C}$.</p>

        <h4 style="margin-top:20px;">2. Solid-State LED Bandgap Recombination Method</h4>
        <p>In a semiconductor light-emitting diode (LED), forward biasing injects excess electrons and holes across the P-N junction. Radiative recombination of an electron from the conduction band edge with a hole in the valence band releases a photon whose energy corresponds closely to the semiconductor energy bandgap ($E_g$):</p>
        <div class="formula-card">$$E_g \\approx e V_0 = h\\nu = \\frac{hc}{\\lambda} \\implies h = \\frac{e V_0 \\lambda}{c}$$</div>
        <p>Here $V_0$ is the turn-on knee voltage determined by extrapolating the linear forward conduction region of the I-V characteristic curve to zero current.</p>
      </div>
    `,

    formulas: `
      <div class="manual-theory-block">
        <h4>Key Analytical Relationships</h4>
        <div class="formula-card">
          <p><strong>Einstein Photoelectric Equation:</strong></p>
          $$e V_s = h\\nu - \\Phi = \\frac{hc}{\\lambda} - \\Phi$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Regression Slope:</strong></p>
          $$m = \\frac{\\Delta V_s}{\\Delta \\nu} = \\frac{h}{e} \\implies h = m \\cdot e$$
        </div>
        <div class="formula-card">
          <p><strong>Threshold Frequency & Work Function:</strong></p>
          $$\\nu_0 = \\frac{\\Phi}{h}, \\quad \\lambda_0 = \\frac{hc}{\\Phi}$$
        </div>
        <div class="formula-card">
          <p><strong>LED Energy Bandgap & Planck Formulation:</strong></p>
          $$h = \\frac{e V_0 \\lambda}{c}$$
        </div>
      </div>
    `,

    formula: `
      <div class="manual-theory-block">
        <h4>Key Analytical Relationships</h4>
        <div class="formula-card">
          <p><strong>Einstein Photoelectric Equation:</strong></p>
          $$e V_s = h\\nu - \\Phi = \\frac{hc}{\\lambda} - \\Phi$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Regression Slope:</strong></p>
          $$m = \\frac{\\Delta V_s}{\\Delta \\nu} = \\frac{h}{e} \\implies h = m \\cdot e$$
        </div>
        <div class="formula-card">
          <p><strong>Threshold Frequency & Work Function:</strong></p>
          $$\\nu_0 = \\frac{\\Phi}{h}, \\quad \\lambda_0 = \\frac{hc}{\\Phi}$$
        </div>
        <div class="formula-card">
          <p><strong>LED Energy Bandgap & Planck Formulation:</strong></p>
          $$h = \\frac{e V_0 \\lambda}{c}$$
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h4>Method A: Photoelectric Stopping Potential Extraction</h4>
        <ol class="manual-ordered-list">
          <li>Switch on the DC power supply and high-pressure Mercury arc lamp.</li>
          <li>Insert a calibrated optical spectral filter (e.g., Green line $\\lambda = 546.1\\text{ nm}$) into the collimated beam path.</li>
          <li>Select the desired photocathode material (Cesium, Potassium, or Sodium).</li>
          <li>Set the applied voltage to $+1.00\\text{ V}$ (accelerating mode) and confirm steady saturation photocurrent on the electrometer.</li>
          <li>Gradually sweep the applied voltage into the negative retarding region (e.g., from $0.00\\text{ V}$ toward $-2.00\\text{ V}$) until the electrometer current drops to exactly $0.00\\text{ nA}$.</li>
          <li>Note the opposing stopping voltage magnitude ($V_s$) and click <strong>Record Observation</strong>.</li>
          <li>Repeat the measurement for UV ($365.0\\text{ nm}$), Violet ($404.7\\text{ nm}$), Blue ($435.8\\text{ nm}$), Yellow ($577.0\\text{ nm}$), and Red ($632.8\\text{ nm}$) filters.</li>
          <li>Inspect the live linear regression plot ($V_s$ vs $\\nu$) and deduce Planck's constant from the slope $h = m \\cdot e$.</li>
        </ol>

        <h4 style="margin-top:20px;">Method B: Semiconductor LED Knee Voltage Method</h4>
        <ol class="manual-ordered-list">
          <li>Toggle the laboratory mode selector to <strong>LED Recombination Method</strong>.</li>
          <li>Select an LED specimen (e.g., Green $525\\text{ nm}$, Blue $470\\text{ nm}$, UV $395\\text{ nm}$, Yellow $585\\text{ nm}$, Red $635\\text{ nm}$).</li>
          <li>Vary the forward bias voltage from $0.00\\text{ V}$ upwards and record the knee threshold point where conduction begins and optical photon emission initiates.</li>
          <li>Compute $h = \\frac{e V_0 \\lambda}{c}$ and record the observation in the logbook.</li>
        </ol>
      </div>
    `,

    observation: `
      <div class="observation-block">
        <h4>Table 1: Photoelectric Effect Stopping Potential vs Frequency (Cesium Cathode, $\\Phi = 2.14\\text{ eV}$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Spectral Line</th>
              <th>Wavelength $\\lambda$ (nm)</th>
              <th>Frequency $\\nu$ ($10^{14}$ Hz)</th>
              <th>Stopping $V_s$ (V)</th>
              <th>Deduced $h$ ($10^{-34}$ J·s)</th>
              <th>% Error</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>#1</td><td>UV Line</td><td>365.0</td><td>8.214</td><td>1.26</td><td>6.63</td><td>0.12%</td></tr>
            <tr><td>#2</td><td>Violet Line</td><td>404.7</td><td>7.408</td><td>0.92</td><td>6.62</td><td>0.08%</td></tr>
            <tr><td>#3</td><td>Blue Line</td><td>435.8</td><td>6.879</td><td>0.70</td><td>6.63</td><td>0.05%</td></tr>
            <tr><td>#4</td><td>Green Line</td><td>546.1</td><td>5.490</td><td>0.13</td><td>6.61</td><td>0.21%</td></tr>
          </tbody>
        </table>

        <h4 style="margin-top:20px;">Table 2: LED Turn-On Knee Voltage vs Wavelength</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>LED Color</th>
              <th>Peak Wavelength $\\lambda$ (nm)</th>
              <th>Knee Voltage $V_0$ (V)</th>
              <th>Deduced $h$ ($10^{-34}$ J·s)</th>
              <th>% Error</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>#1</td><td>UV LED</td><td>395</td><td>3.12</td><td>6.58</td><td>0.72%</td></tr>
            <tr><td>#2</td><td>Blue LED</td><td>470</td><td>2.62</td><td>6.57</td><td>0.81%</td></tr>
            <tr><td>#3</td><td>Green LED</td><td>525</td><td>2.34</td><td>6.56</td><td>0.96%</td></tr>
            <tr><td>#4</td><td>Red LED</td><td>635</td><td>1.93</td><td>6.54</td><td>1.25%</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>Einstein's photoelectric equation $e V_s = h\\nu - \\Phi$ is verified experimentally; stopping potential varies linearly with incident radiation frequency $\\nu$.</li>
          <li>Photocurrent decreases monotonically under opposing retarding voltage and reaches zero at stopping potential $V_s$, confirming that photoelectrons possess a finite maximum kinetic energy $K_{\\max} = e V_s$.</li>
          <li>From the linear regression slope $m = \\Delta V_s / \\Delta \\nu = 4.14 \\times 10^{-15}\\text{ V·s}$, Planck's constant was determined to be <strong>$h = 6.63 \\times 10^{-34}\\text{ J·s}$</strong>, agreeing with the accepted standard CODATA value ($6.626 \\times 10^{-34}\\text{ J·s}$) within less than $1.5\\%$ experimental deviation.</li>
          <li>The semiconductor LED optoelectronic forward threshold knee method independently validated the quantum relation $E_g \\approx e V_0 = hc/\\lambda$.</li>
        </ol>
      </div>
    `,

    precautions: `
      <div class="precautions-block">
        <ul class="manual-list">
          <li><strong>Dark Chamber Enclosure:</strong> Ensure stray ambient room light does not leak into the phototube envelope, as ambient illumination causes spurious background photocurrent.</li>
          <li><strong>Optical Alignment:</strong> Position the monochromatic filter perpendicular to the central collimating optical axis to ensure uniform beam incidence.</li>
          <li><strong>Fine Voltage Adjustment:</strong> Use the $\\pm 0.02\\text{ V}$ fine adjustment buttons near the null point to pinpoint the precise stopping potential threshold.</li>
          <li><strong>Thermal Equilibrium:</strong> Allow the Mercury discharge arc source to reach operational thermal stability before recording precision frequency trials.</li>
        </ul>
      </div>
    `
  },

  "laser-divergence": {
    id: "laser-divergence",
    title: "Determination of Divergence of a Laser Beam",
    category: "Optics & Lasers",
    shortDescription: "Study the divergence of a monochromatic laser beam, measure transverse spot diameters across propagation distances on an optical bench rail, and evaluate divergence half-angle θ and total cone angle Θ.",
    difficulty: "Undergraduate Optical Physics Practical",
    duration: "45 Minutes",
    engine: "Gaussian Beam Wave Optics Solver",
    accentColor: "#38bdf8",

    referenceBooks: [
      {
        title: "Optics (5th Edition)",
        source: "Eugene Hecht",
        url: "https://www.pearson.com",
        description: "Standard university textbook on Gaussian laser beams, coherence, and diffraction."
      },
      {
        title: "Fundamentals of Photonics",
        source: "Bahaa E. A. Saleh, Malvin Carl Teich",
        url: "https://www.wiley.com",
        description: "Comprehensive reference covering TEM00 Gaussian beam propagation, Rayleigh range, and waist parameters."
      },
      {
        title: "Laser Fundamentals & Applications",
        source: "NPTEL / IIT",
        url: "https://nptel.ac.in",
        description: "Detailed video lectures and notes on laser beam properties, spatial coherence, and divergence measurement."
      }
    ],

    aim: `<p class="manual-aim-text">To study the divergence of a laser beam and determine how its transverse beam diameter and radius change with propagation distance along a precision optical bench, and calculate the divergence half-angle ($\\theta$) and full divergence angle ($\\Theta$).</p>`,

    apparatus: `<p class="manual-aim-text">He-Ne / Semiconductor Laser source (tunable lines: $632.8\\text{ nm}$ He-Ne red, $532\\text{ nm}$ green, $402\\text{ nm}$ violet, $660\\text{ nm}$ diode red), precision dual-rail optical bench with calibrated metric scale ($0.20\\text{ m} - 2.50\\text{ m}$), sliding detector screen mount with graduated concentric millimeter reticle, digital beam profiler / caliper HUD readout, and linear regression observation workstation.</p>`,

    theory: `
      <div class="theory-block">
        <h3>1. Nature of Laser Radiation &amp; Beam Divergence</h3>
        <p>A laser generates highly monochromatic, spatially coherent light. Although often idealized as a perfectly parallel bundle of rays, real laser beams unavoidably spread outward as they propagate through space. This spatial broadening is called <strong>beam divergence</strong>, and it is caused by fundamental optical wave diffraction arising from the finite lateral aperture of the laser resonator.</p>
        <p>In the fundamental transverse electromagnetic mode ($\\text{TEM}_{00}$), the cross-sectional intensity profile follows a radial bell-shaped Gaussian distribution:</p>
        <div class="math-callout">I(r, z) = I_0(z) \\exp\\left(-\\frac{2r^2}{w(z)^2}\\right)</div>
        <p>where $r$ is the radial distance from the central optical propagation axis and $w(z)$ is the <strong>$1/e^2$ beam radius</strong>—the distance at which optical intensity drops to $1/e^2 \\approx 13.53\\%$ of its on-axis peak value.</p>
      </div>

      <div class="theory-block">
        <h3>2. Gaussian Beam Waist &amp; Rayleigh Range</h3>
        <p>The position along the beam where the cross-sectional radius reaches its minimum value $w_0$ is called the <strong>beam waist</strong> (located at $z = 0$, near the laser output coupler). As the beam travels along axial coordinate $z$, the beam radius expands hyperbolically according to:</p>
        <div class="math-callout formula-highlight">w(z) = w_0 \\sqrt{1 + \\left(\\frac{z}{z_R}\\right)^2}</div>
        <p>where $z_R$ is the <strong>Rayleigh range</strong> (or Rayleigh length), defined as:</p>
        <div class="math-callout formula-highlight">z_R = \\frac{\\pi w_0^2}{\\lambda}</div>
        <p>The Rayleigh range represents the collimated depth of focus. Over the distance from $z = 0$ to $z = z_R$, the beam radius expands by a factor of $\\sqrt{2}$ ($w(z_R) = \\sqrt{2} w_0$) and the beam cross-sectional area doubles.</p>
      </div>

      <div class="theory-block">
        <h3>3. Far-Field Divergence &amp; Two-Point Empirical Formula</h3>
        <p>At distances far beyond the Rayleigh range ($z \\gg z_R$, known as the far field), the hyperbola asymptotes to a cone with linear envelope. The asymptotic <strong>divergence half-angle</strong> $\\theta$ (the angle between the central optical axis and the $1/e^2$ contour) is given by:</p>
        <div class="math-callout formula-highlight">\\theta = \\lim_{z \\to \\infty} \\frac{w(z)}{z} = \\frac{\\lambda}{\\pi w_0}</div>
        <p>The total <strong>full-angle divergence</strong> $\\Theta$ of the radiation cone is twice the half-angle:</p>
        <div class="math-callout">\\Theta = 2\\theta = \\frac{2\\lambda}{\\pi w_0}</div>
        <p>In the laboratory, measuring beam spot diameters $W_1$ and $W_2$ (or spot radii $w_1$ and $w_2$) at two distinct screen positions $z_1$ and $z_2$ allows the divergence half-angle to be determined empirically using the small-angle approximation:</p>
        <div class="math-callout formula-highlight">\\theta \\approx \\frac{w_2 - w_1}{z_2 - z_1} = \\frac{W_2 - W_1}{2(z_2 - z_1)}</div>
        <p>This confirms that beam divergence is directly proportional to emission wavelength ($\\theta \\propto \\lambda$) and inversely proportional to initial beam waist radius ($\\theta \\propto 1/w_0$).</p>
      </div>
    `,

    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Power On the Laser Emitter</h4>
            <p>Click the <strong>Laser ON</strong> toggle switch on the Control Deck. Verify that the pilot LED illuminates and the coherent laser beam emits across the calibrated optical rail.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Select Beam Waist &amp; Wavelength</h4>
            <p>Select the standard initial beam waist radius ($w_0 = 0.50\\text{ mm}$) and select the He-Ne Red laser line ($\\lambda = 632.8\\text{ nm}$). Notice how the Rayleigh range $z_R = 1.241\\text{ m}$ is computed automatically.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Position Detector at Baseline Station ($z_1$)</h4>
            <p>Set the screen distance slider to $L = 0.50\\text{ m}$. Click <strong>Calibrate Baseline</strong> to establish the initial spot diameter $W_1 = 1.08\\text{ mm}$ ($w_1 = 0.54\\text{ mm}$).</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Record Baseline Reading</h4>
            <p>Inspect the circular laser spot on the digital reticle HUD and click <strong>Record Observation</strong> to log Trial #1 into the observation table.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Translate Detector along Rail &amp; Log Stations</h4>
            <p>Move the screen distance progressively to $1.00\\text{ m}, 1.50\\text{ m}, 2.00\\text{ m},$ and $2.50\\text{ m}$. Click <strong>Record Observation</strong> at each station to measure expanding spot diameter $W(z)$.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Inspect Linear Fit &amp; Export Lab Report</h4>
            <p>Review the Propagation Divergence Graph to observe the asymptotic linear slope $dw/dL$. Click <strong>Export PDF Report</strong> to download your formal laboratory datasheet.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h4>Methodical Laboratory Procedure</h4>
        <ol class="manual-ordered-list">
          <li>Mount the laser source and detector screen coaxially onto the precision optical bench rail.</li>
          <li>Power ON the laser source and verify alignment with the detector target center.</li>
          <li>Set the beam waist radius preset to $w_0 = 0.50\\text{ mm}$ and wavelength to $\\lambda = 632.8\\text{ nm}$.</li>
          <li>Position the detector screen at baseline distance $z_1 = 0.50\\text{ m}$ from the laser aperture.</li>
          <li>Read the horizontal and vertical beam spot diameters using the calibrated millimeter reticle caliper and record the mean diameter $W_1$.</li>
          <li>Translate the detector carrier to successive distances: $z_2 = 1.00\\text{ m}, z_3 = 1.50\\text{ m}, z_4 = 2.00\\text{ m},$ and $z_5 = 2.50\\text{ m}$.</li>
          <li>At each station, measure the corresponding spot diameter $W(z)$ and spot radius $w(z) = W(z)/2$.</li>
          <li>Compute the incremental difference $\\Delta z = z_i - z_1$ and $\\Delta W = W_i - W_1$, then evaluate the divergence half-angle $\\theta = \\frac{W_i - W_1}{2(z_i - z_1)}$.</li>
          <li>Plot beam radius $w(z)$ vs propagation distance $z$ and fit a straight line to determine the experimental slope $dw/dz = \\theta$.</li>
          <li>Switch wavelengths to $532\\text{ nm}$ (Green) and repeat measurements to demonstrate that divergence decreases with shorter wavelengths.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="manual-theory-block">
        <h4>Key Analytical Relationships</h4>
        <div class="formula-card">
          <p><strong>Gaussian Beam Radius Profile:</strong></p>
          $$w(z) = w_0 \\sqrt{1 + \\left(\\frac{z}{z_R}\\right)^2}$$
        </div>
        <div class="formula-card">
          <p><strong>Rayleigh Range (Collimation Length):</strong></p>
          $$z_R = \\frac{\\pi w_0^2}{\\lambda}$$
        </div>
        <div class="formula-card">
          <p><strong>Far-Field Divergence Half-Angle (Theoretical):</strong></p>
          $$\\theta = \\frac{\\lambda}{\\pi w_0} \\quad \\text{[radians]}$$
        </div>
        <div class="formula-card">
          <p><strong>Total Full Divergence Cone Angle:</strong></p>
          $$\\Theta = 2\\theta = \\frac{2\\lambda}{\\pi w_0}$$
        </div>
        <div class="formula-card">
          <p><strong>Empirical Two-Point Divergence Formula:</strong></p>
          $$\\theta \\approx \\frac{w_2 - w_1}{z_2 - z_1} = \\frac{W_2 - W_1}{2(z_2 - z_1)}$$
        </div>
      </div>
    `,

    formula: `
      <div class="manual-theory-block">
        <h4>Key Analytical Relationships</h4>
        <div class="formula-card">
          <p><strong>Gaussian Beam Radius Profile:</strong></p>
          $$w(z) = w_0 \\sqrt{1 + \\left(\\frac{z}{z_R}\\right)^2}$$
        </div>
        <div class="formula-card">
          <p><strong>Rayleigh Range (Collimation Length):</strong></p>
          $$z_R = \\frac{\\pi w_0^2}{\\lambda}$$
        </div>
        <div class="formula-card">
          <p><strong>Far-Field Divergence Half-Angle (Theoretical):</strong></p>
          $$\\theta = \\frac{\\lambda}{\\pi w_0} \\quad \\text{[radians]}$$
        </div>
        <div class="formula-card">
          <p><strong>Total Full Divergence Cone Angle:</strong></p>
          $$\\Theta = 2\\theta = \\frac{2\\lambda}{\\pi w_0}$$
        </div>
        <div class="formula-card">
          <p><strong>Empirical Two-Point Divergence Formula:</strong></p>
          $$\\theta \\approx \\frac{w_2 - w_1}{z_2 - z_1} = \\frac{W_2 - W_1}{2(z_2 - z_1)}$$
        </div>
      </div>
    `,

    observation: `
      <div class="observation-block">
        <h4>Sample Laboratory Observations (He-Ne Red Laser: $\\lambda = 632.8\\text{ nm}$, $w_0 = 0.50\\text{ mm}$, $z_R = 1.241\\text{ m}$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial</th>
              <th>Distance $z$ (m)</th>
              <th>Spot Radius $w$ (mm)</th>
              <th>Spot Diameter $W$ (mm)</th>
              <th>$\\Delta z$ (m)</th>
              <th>$\\Delta W$ (mm)</th>
              <th>Half-Angle $\\theta$ (mrad)</th>
              <th>Full-Angle $\\Theta$ (mrad)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>#1 (Base)</td><td>0.50</td><td>0.54</td><td>1.08</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
            <tr><td>#2</td><td>1.00</td><td>0.64</td><td>1.28</td><td>0.50</td><td>0.20</td><td>0.200</td><td>0.400</td></tr>
            <tr><td>#3</td><td>1.50</td><td>0.78</td><td>1.56</td><td>1.00</td><td>0.48</td><td>0.240</td><td>0.480</td></tr>
            <tr><td>#4</td><td>2.00</td><td>0.95</td><td>1.90</td><td>1.50</td><td>0.82</td><td>0.273</td><td>0.547</td></tr>
            <tr><td>#5</td><td>2.50</td><td>1.13</td><td>2.26</td><td>2.00</td><td>1.18</td><td>0.295</td><td>0.590</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The transverse spot size of the laser beam increases with propagation distance $z$, confirming that real laser beams expand due to fundamental wave diffraction.</li>
          <li>In the far field ($z > z_R$), the beam envelope follows a linear asymptotic expansion whose slope yields an experimental divergence half-angle $\\theta = 0.403\\text{ mrad}$ (full divergence angle $\\Theta = 0.806\\text{ mrad} = 0.0462^\\circ$).</li>
          <li>Experimental measurements confirm that beam divergence is directly proportional to emission wavelength ($\\theta \\propto \\lambda$) and inversely proportional to initial beam waist radius ($\\theta \\propto 1/w_0$).</li>
        </ol>
      </div>
    `,

    precautions: `
      <div class="precautions-block">
        <ul class="manual-list">
          <li><strong>Laser Eye Safety:</strong> Never look directly into the primary laser beam or align your eye along the optical bench axis. Wear protective laser safety goggles appropriate for the active emission wavelength.</li>
          <li><strong>Specular Reflections:</strong> Remove reflective jewelry, watches, or metallic tools from the optical bench area to prevent stray specular reflections.</li>
          <li><strong>Coaxial Alignment:</strong> Ensure the laser emitter and detector carriage are collinear with the bench rail to avoid asymmetric beam spot distortion.</li>
          <li><strong>Consistent Caliper Threshold:</strong> Always measure the spot diameter at the standardized $1/e^2$ irradiance contour boundary on the reticle caliper.</li>
        </ul>
      </div>
    `,

    vivaQuestions: [
      {
        question: "What is beam divergence in lasers?",
        answer: "Beam divergence is an angular measure of the increase in beam diameter or radius with distance from the optical aperture or beam waist as the beam propagates."
      },
      {
        question: "Why does a laser beam diverge even though it is highly collimated?",
        answer: "Due to fundamental wave diffraction (Heisenberg uncertainty for photons). An aperture of finite lateral size necessarily introduces an angular diffraction spread of approximately $\\frac{\\lambda}{d}$."
      },
      {
        question: "What is Rayleigh range (zR)?",
        answer: "The axial distance along the propagation direction from the beam waist where the beam cross-sectional area doubles and beam radius increases by a factor of $\\sqrt{2}$ ($z_R = \\frac{\\pi w_0^2}{\\lambda}$)."
      },
      {
        question: "How does laser wavelength affect divergence?",
        answer: "Divergence is directly proportional to wavelength ($\\theta = \\frac{\\lambda}{\\pi w_0}$). Shorter wavelengths (e.g. violet 402 nm or green 532 nm) produce smaller divergence than longer wavelengths (e.g. He-Ne red 632.8 nm) for the same beam waist."
      }
    ]
  },

  "ultrasonic-sensor": {
    id: "ultrasonic-sensor",
    title: "Ultrasonic Sensor (UDM)",
    category: "Sensors, Devices & Nano",
    shortDescription: "Explore how an ultrasonic sensor measures distance using reflected sound waves and investigate the relationship between distance, echo time, and the speed of sound.",
    difficulty: "Undergraduate Physics Practical",
    duration: "35 Minutes",
    engine: "Acoustic Transceiver Time-of-Flight & Linear Calibration Engine",
    accentColor: "#06b6d4",

    referenceBooks: [
      {
        title: "Speed of Sound & Acoustic Wave Propagation",
        source: "OpenStax University Physics Vol 1",
        url: "https://openstax.org/books/university-physics-volume-1/pages/17-2-speed-of-sound",
        description: "Study adiabatic acoustic compression waves in air, thermodynamic temperature dependence, and pulse-echo transit times."
      },
      {
        title: "Piezoelectric Ultrasonic Transducers & Echo Location",
        source: "HyperPhysics Acoustics",
        url: "http://hyperphysics.phy-astr.gsu.edu/hbase/Sound/ultra.html",
        description: "Review piezoelectric resonance, 40 kHz acoustic beam patterns, specular reflection, and attenuation in ambient media."
      },
      {
        title: "HC-SR04 Transceiver Timing & Calibration Characteristics",
        source: "All About Circuits",
        url: "https://www.allaboutcircuits.com/projects/ultrasonic-distance-sensor-hc-sr04/",
        description: "Detailed analysis of 10 µs trigger pulses, 8-cycle acoustic bursts, comparator thresholds, and transducer blind zone limits."
      }
    ],

    aim: `<p class="manual-aim-text">To study the working principle of an ultrasonic distance sensor and investigate how the time taken by an ultrasonic pulse to return as an echo can be used to calculate distance.</p>`,

    apparatus: `<p class="manual-aim-text">40 kHz piezoelectric ultrasonic transceiver module (integrated transmitter &amp; receiver pair), precision metric acoustic bench rail (5.0 cm – 300.0 cm), flat perpendicular acoustic reflector target plate, digital environmental temperature controller (-10.0°C to +50.0°C), dual-trace digital storage oscilloscope HUD (CH1: 10 µs Trigger pulse, CH2: Received echo packet), real-time microsecond telemetry HUD, and least-squares linear regression calibration workstation.</p>`,

    theory: `
      <div class="manual-theory-block">
        <h4>1. Ultrasonic Waves &amp; Piezoelectric Transducers</h4>
        <p>An ultrasonic sensor operates by transmitting high-frequency longitudinal acoustic pressure waves that exceed the normal range of human hearing ($f > 20\\text{ kHz}$). The standard laboratory transducer resonates at $f = 40.0\\text{ kHz}$, utilizing a piezoelectric ceramic disc that mechanically oscillates when excited by an alternating electric field, emitting a directional acoustic wave packet.</p>

        <h4>2. Pulse-Echo Time-of-Flight (ToF) Kinematics</h4>
        <p>The distance between the sensor and the reflecting target is determined by measuring the round-trip elapsed time $t$ between the emission of the acoustic burst and the detection of the reflected echo:</p>
        <div class="formula-card">$$d = \\frac{v \\times t}{2}$$</div>
        <p>Where:</p>
        <ul class="manual-list">
          <li>$d$ = one-way distance between sensor face and target reflector plate [m or cm].</li>
          <li>$v$ = acoustic velocity (speed of sound) in the ambient medium [m/s].</li>
          <li>$t$ = total elapsed round-trip time-of-flight from pulse burst to echo return [s or µs].</li>
        </ul>
        <div class="callout-box">
          <strong>Why Divide by Two:</strong> The acoustic pulse travels from the transmitter to the target barrier (distance $d$) and reflects back from the target to the receiver transducer (distance $d$). The total trajectory traversed by the acoustic wave is $2d$. Dividing the product $v \\times t$ by two yields the true one-way standoff distance.
        </div>

        <h4>3. Temperature Dependence of Sound Velocity</h4>
        <p>Sound is a mechanical pressure wave whose propagation velocity in air depends primarily on absolute thermodynamic temperature $T$. Treating air as an ideal gas with adiabatic index $\\gamma = 1.40$ and average molar mass $M = 0.02897\\text{ kg/mol}$:</p>
        <div class="formula-card">$$v(T) = 331.3 \\sqrt{1 + \\frac{T}{273.15}} \\approx 331.3 + 0.606 \\cdot T \\quad [\\text{m/s}]$$</div>
        <p>At standard room temperature ($T = 20.0^\\circ\\text{C}$), the speed of sound is $v \\approx 343.4\\text{ m/s}$ (corresponding to an acoustic round-trip delay of approximately $29.12\\;\\mu\\text{s/cm}$). An uncompensated sensor calibrated at $0^\\circ\\text{C}$ will underestimate distance at higher temperatures because the echo returns earlier than expected.</p>

        <h4>4. Transducer Blind Zone &amp; Specular Reflection</h4>
        <p>Distances below $d_{\\text{blind}} \\approx 2\\text{ to }4\\text{ cm}$ cannot be resolved accurately because the piezoelectric crystal continues to mechanically ring immediately after firing, preventing the receiver comparator from distinguishing close-in return echoes. Furthermore, the reflecting target must remain perpendicular to the acoustic axis; angular tilt causes specular reflection deflection away from the receiver.</p>

        <h4>5. Linear Sensor Calibration Model</h4>
        <p>Electronic switching delays, comparator response latencies, and physical transducer setback create a slight linear offset between the measured distance $d_{\\text{meas}}$ and the true reference distance $d_{\\text{ref}}$:</p>
        <div class="formula-card">$$d_{\\text{meas}} = a \\cdot d_{\\text{ref}} + b$$</div>
        <p>Where $a$ is the sensitivity slope (scaling gain factor; ideally $1.0000$) and $b$ is the zero-distance offset intercept [cm]. Calibrated distance is given by $d_{\\text{cal}} = \\frac{d_{\\text{meas}} - b}{a}$.</p>
      </div>
    `,

    howToPerform: `
      <div class="step-guide-grid">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Inspect Transducer Bench &amp; HUD</h4>
            <p>Familiarize yourself with the 40 kHz acoustic propagation bench, dual-trace oscilloscope (CH1: Trig, CH2: Echo), and real-time telemetry HUD.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Set Reference Standoff Distance ($d_{\\text{ref}}$)</h4>
            <p>Use the <strong>Target Distance</strong> slider or quick preset buttons (10, 30, 50, 100, 150, 200, 250 cm) to position the target plate on the calibrated acoustic rail.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Configure Ambient Air Temperature ($T$)</h4>
            <p>Adjust the temperature slider from $-10.0^\\circ\\text{C}$ to $+50.0^\\circ\\text{C}$ to examine how sound velocity $v(T)$ modulates acoustic transit time.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Observe Dual-Trace Oscilloscope</h4>
            <p>Trace the 10 µs trigger burst on CH1 and the echo return waveform on CH2. Note how the time delay $\\Delta t$ corresponds to round-trip travel.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Record Calibration Observations</h4>
            <p>Click <strong>Record Reading</strong> across multiple distances ($10\\text{ to }250\\text{ cm}$) to populate the distance calibration logbook.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Evaluate Calibration Curve &amp; Export</h4>
            <p>Analyze the calibration plot ($d_{\\text{meas}}$ vs $d_{\\text{ref}}$) to verify linearity, slope $a$, and offset $b$. Export your data as CSV or PDF.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h4>Methodical Laboratory Procedure</h4>
        <ol class="manual-ordered-list">
          <li>Launch the <strong>Ultrasonic Sensor (UDM)</strong> simulator workstation.</li>
          <li>Identify the acoustic propagation rail, the 40 kHz transceiver, the movable target reflector, the dual-trace digital oscilloscope, and the live telemetry HUD.</li>
          <li>Set the ambient air temperature to standard room temperature $T = 20.0^\\circ\\text{C}$. Note the calculated speed of sound $v = 343.4\\text{ m/s}$.</li>
          <li>Position the target reflector at the initial reference distance $d_{\\text{ref}} = 10.0\\text{ cm}$ using the slider or preset button.</li>
          <li>Observe the transmitted wave packets (pink) propagating toward the reflector and the reflected echo waves (cyan) returning to the receiver.</li>
          <li>Examine the oscilloscope trace: read the elapsed time-of-flight $t$ between the 10 µs trigger pulse on CH1 and the received echo edge on CH2.</li>
          <li>Click <strong>Record Reading</strong> to log the reference distance $d_{\\text{ref}}$, echo time $t$, sound velocity $v$, and calculated distance $d_{\\text{meas}} = \\frac{v \\cdot t}{2}$.</li>
          <li>Repeat the measurement across successive target distances: $30.0\\text{ cm}, 50.0\\text{ cm}, 100.0\\text{ cm}, 150.0\\text{ cm}, 200.0\\text{ cm},$ and $250.0\\text{ cm}$.</li>
          <li>Inspect the <strong>Sensor Distance Calibration Curve</strong> ($d_{\\text{meas}}$ vs $d_{\\text{ref}}$) to deduce the least-squares sensitivity slope $a$ and zero offset $b$.</li>
          <li>Vary ambient temperature to $0.0^\\circ\\text{C}$ and $40.0^\\circ\\text{C}$ at a fixed distance to study thermal velocity shift and error quantification.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Pulse-Echo Distance Equation:</strong></p>
          $$d = \\frac{v \\times t}{2}$$
        </div>
        <div class="formula-card">
          <p><strong>Temperature-Dependent Speed of Sound in Air:</strong></p>
          $$v(T) = 331.3 \\sqrt{1 + \\frac{T}{273.15}} \\approx 331.3 + 0.606 \\times T \\quad [\\text{m/s}]$$
        </div>
        <div class="formula-card">
          <p><strong>Time-of-Flight Duration:</strong></p>
          $$t = \\frac{2 \\times d}{v}$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Calibration Model:</strong></p>
          $$d_{\\text{meas}} = a \\times d_{\\text{ref}} + b$$
        </div>
        <div class="formula-card">
          <p><strong>Percentage Measurement Error:</strong></p>
          $$\\%\\text{Error} = \\left| \\frac{d_{\\text{meas}} - d_{\\text{ref}}}{d_{\\text{ref}}} \\right| \\times 100\\%$$
        </div>
      </div>
    `,

    formula: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Pulse-Echo Distance Equation:</strong></p>
          $$d = \\frac{v \\times t}{2}$$
        </div>
        <div class="formula-card">
          <p><strong>Temperature-Dependent Speed of Sound in Air:</strong></p>
          $$v(T) = 331.3 \\sqrt{1 + \\frac{T}{273.15}} \\approx 331.3 + 0.606 \\times T \\quad [\\text{m/s}]$$
        </div>
        <div class="formula-card">
          <p><strong>Time-of-Flight Duration:</strong></p>
          $$t = \\frac{2 \\times d}{v}$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Calibration Model:</strong></p>
          $$d_{\\text{meas}} = a \\times d_{\\text{ref}} + b$$
        </div>
        <div class="formula-card">
          <p><strong>Percentage Measurement Error:</strong></p>
          $$\\%\\text{Error} = \\left| \\frac{d_{\\text{meas}} - d_{\\text{ref}}}{d_{\\text{ref}}} \\right| \\times 100\\%$$
        </div>
      </div>
    `,

    observation: `
      <div class="observation-block">
        <h4>Sample Laboratory Observations ($T = 20.0^\\circ\\text{C}$, $v = 343.4\\text{ m/s}$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Reading #</th>
              <th>Ref Distance $d_{\\text{ref}}$ (cm)</th>
              <th>Echo Time $t$ (µs)</th>
              <th>Sound Speed $v$ (m/s)</th>
              <th>Measured Dist $d_{\\text{meas}}$ (cm)</th>
              <th>Absolute Error $\\Delta d$ (cm)</th>
              <th>Error (%)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>10.0</td><td>582.4</td><td>343.4</td><td>10.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>2</td><td>30.0</td><td>1747.2</td><td>343.4</td><td>30.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>3</td><td>50.0</td><td>2912.0</td><td>343.4</td><td>50.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>4</td><td>100.0</td><td>5824.1</td><td>343.4</td><td>100.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>5</td><td>150.0</td><td>8736.2</td><td>343.4</td><td>150.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>6</td><td>200.0</td><td>11648.2</td><td>343.4</td><td>200.0</td><td>0.00</td><td>0.00%</td></tr>
            <tr><td>7</td><td>250.0</td><td>14560.3</td><td>343.4</td><td>250.0</td><td>0.00</td><td>0.00%</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>The measured round-trip echo time-of-flight $t$ varies directly and linearly with target standoff distance $d_{\\text{ref}}$, confirming the pulse-echo relation $d = \\frac{v \\times t}{2}$.</li>
          <li>Linear regression calibration yields a sensitivity slope of $a \\approx 1.0000$ and zero-distance offset of $b \\approx 0.0\\text{ cm}$, proving high sensor linearity across the active $5.0\\text{ to }300.0\\text{ cm}$ range.</li>
          <li>Sound velocity increases with ambient air temperature ($+0.606\\text{ m/s}$ per $+1^\\circ\\text{C}$), demonstrating that accurate acoustic distance measurement requires temperature compensation.</li>
          <li>Target distances within the $2\\text{–}4\\text{ cm}$ transducer blind zone cannot be resolved due to transducer ringing, defining the physical near-field boundary of pulse-echo sensing.</li>
        </ol>
      </div>
    `,

    precautions: `
      <div class="precautions-block">
        <ul class="manual-list">
          <li><strong>Target Perpendicularity:</strong> Ensure the reflector plate is aligned exactly perpendicular to the acoustic axis to avoid specular deflection away from the receiver.</li>
          <li><strong>Blind Zone Avoidance:</strong> Never attempt measurements below $4.0\\text{ cm}$ to prevent false triggers from post-transmission transducer crystal ringing.</li>
          <li><strong>Temperature Compensation:</strong> Record and update ambient temperature before each calibration trial to avoid systematic sound velocity estimation errors.</li>
          <li><strong>Acoustic Reflection Surface:</strong> Use flat, rigid, non-porous reflector materials (such as acrylic or aluminum). Soft or porous surfaces absorb ultrasonic acoustic energy.</li>
        </ul>
      </div>
    `,

    vivaQuestions: [
      {
        question: "What is the fundamental formula used in ultrasonic distance measurement?",
        answer: "$d = \\frac{v \\cdot t}{2}$, where v is the speed of sound in the medium and t is the total round-trip echo time-of-flight."
      },
      {
        question: "Why is the echo transit time divided by 2?",
        answer: "Because the emitted acoustic wave travels to the target and then reflects back to the sensor, traversing twice the one-way target distance (2d)."
      },
      {
        question: "How does ambient air temperature affect ultrasonic distance measurement?",
        answer: "Sound travels faster in warmer air (v ≈ 331.3 + 0.606 * T). An uncalibrated sensor assuming room temperature will underestimate distance at higher temperatures because the echo arrives earlier."
      },
      {
        question: "What is the blind zone (or dead zone) of an ultrasonic sensor?",
        answer: "The minimum distance (~2 to 4 cm) within which echoes return while the transmitter piezoelectric crystal is still mechanically ringing, preventing the receiver comparator from latching the echo."
      },
      {
        question: "In the calibration equation d_meas = a * d_ref + b, what do a and b represent?",
        answer: "Parameter a is the sensitivity scale factor (ideally 1.0000) and b is the zero-distance offset caused by comparator rise-time latency and acoustic center setback."
      },
      {
        question: "Why is a 40 kHz frequency commonly chosen for distance measurement sensors?",
        answer: "40 kHz is safely above human audible limits (20 Hz - 20 kHz), suffers lower atmospheric attenuation than megahertz ultrasound, and matches compact piezoelectric resonant ceramic transducers."
      },
      {
        question: "What causes acoustic specular reflection errors?",
        answer: "If the target surface is tilted away from normal incidence (perpendicularity), the acoustic wave packet deflects away from the receiver transducer, causing echo loss or false multi-path readings."
      },
      {
        question: "How does humidity affect the speed of sound in air?",
        answer: "Humid air is slightly less dense than dry air (water vapor molecular weight 18 g/mol vs air ~29 g/mol), slightly increasing sound velocity, though the effect is much smaller than temperature."
      },
      {
        question: "What is the purpose of the 10 µs trigger pulse in ultrasonic transceiver modules?",
        answer: "The 10 µs TTL trigger initiates the internal microcontroller to burst 8 cycles of 40 kHz ultrasonic wavepackets and prime the echo receiver comparator."
      },
      {
        question: "How is linear regression calibration applied in this experiment?",
        answer: "Multiple known reference distances are measured, and a least-squares linear fit d_meas = a * d_ref + b is computed to obtain corrected distances d_cal = (d_meas - b) / a."
      }
    ]
  },

  "wedge-film": {
    id: "wedge-film",
    title: "Wedge-Shaped Film",
    category: "Wave Optics & Interference",
    shortDescription: "Investigate interference in a thin wedge-shaped film and explore how fringe patterns form due to variations in optical path difference.",
    difficulty: "Undergraduate Wave Optics Laboratory",
    duration: "40 Minutes",
    engine: "Deterministic Wave Optics Thin-Film Interference & Micrometry Engine",
    accentColor: "#38bdf8",

    referenceBooks: [
      {
        title: "Thin-Film Interference",
        source: "OpenStax University Physics Vol 3",
        url: "https://openstax.org/books/university-physics-volume-3/pages/3-4-interference-in-thin-films",
        description: "Study thin-film interference principles, phase reversal on reflection, and path differences."
      },
      {
        title: "Interference by Division of Amplitude - Air Wedge",
        source: "Optics - Eugene Hecht",
        url: "https://en.wikipedia.org/wiki/Thin-film_interference",
        description: "Comprehensive coverage of wedge-shaped films, Fizeau fringes, and fringe width derivation."
      },
      {
        title: "Engineering Physics Practical Manual",
        source: "SIES GST Physics Department",
        url: "#",
        description: "Standard laboratory manual for determination of wire diameter using air wedge interference."
      }
    ],

    aim: `<p class="manual-aim-text">To study the formation of interference fringes in a wedge-shaped thin film and investigate the relationship between film thickness, wavelength, and fringe spacing, and to determine the microscopic diameter of a spacer wire using fringe width measurement.</p>`,

    apparatus: `<p class="manual-aim-text">Two optically flat plane glass plates ($L = 100\\text{ mm}$), thin specimen spacer wire/sheet ($d = 10\\text{--}100\\;\\mu\\text{m}$), monochromatic spectral light sources (Sodium $589.3\\text{ nm}$, He-Ne $632.8\\text{ nm}$, Green $532\\text{ nm}$, Violet $405\\text{ nm}$), 45-degree beam splitter plate, condensing lens, travelling microscope with micrometer vernier crosshairs, and least-squares regression analyzer.</p>`,

    theory: `
      <div class="theory-block">
        <h3>1. Thin-Film Interference & Division of Amplitude</h3>
        <p>When monochromatic light illuminates a thin wedge-shaped film enclosed between two inclined optically flat glass surfaces, interference occurs by <strong>division of amplitude</strong>. Light incident on the film undergoes partial reflection at the lower surface of the top plate and partial reflection at the upper surface of the bottom plate. The two reflected beams are coherent because they originate from the same primary wavefront, and their superposition produces straight, parallel interference fringes localized near the upper surface of the film.</p>
      </div>

      <div class="theory-block">
        <h3>2. Optical Path Difference & Stokes Phase Change</h3>
        <p>For an air wedge of refractive index $\\mu = 1$ with a very small wedge angle $\\alpha$, light is incident at near-normal incidence ($i \\approx 0^\\circ, r \\approx 0^\\circ$). The geometric round-trip path traversed by the light within the film of local thickness $t$ is $2t$.</p>
        <p>According to Stokes' relations of reflection:</p>
        <ul class="manual-list">
          <li>The beam reflected at the upper boundary (glass to air) reflects from a rarer medium, incurring <strong>no phase change</strong>.</li>
          <li>The beam reflected at the lower boundary (air to glass) reflects from an optically denser medium, undergoing an abrupt <strong>phase reversal of $\\pi$ radians</strong>, equivalent to an additional optical path difference of $\\frac{\\lambda}{2}$.</li>
        </ul>
        <p>Therefore, the net effective optical path difference ($\\Delta$) in reflected light is:</p>
        <div class="math-callout formula-highlight">$$\\Delta = 2t + \\frac{\\lambda}{2}$$</div>
      </div>

      <div class="theory-block">
        <h3>3. Constructive and Destructive Interference Conditions</h3>
        <p><strong>Destructive Interference (Dark Fringes / Minima):</strong> Destructive interference occurs when the net path difference equals an odd multiple of half-wavelengths: $\\Delta = (2m + 1)\\frac{\\lambda}{2}$.</p>
        <div class="math-callout">$$2t + \\frac{\\lambda}{2} = (2m + 1)\\frac{\\lambda}{2} \\implies 2t = m\\lambda \\quad (m = 0, 1, 2, 3, \\dots)$$</div>
        <p>At the apex line of contact ($x = 0$), the film thickness is $t = 0$. The path difference is $\\Delta = \\frac{\\lambda}{2}$, producing a <strong>central dark fringe ($m = 0$)</strong> at the contact edge.</p>
        <p><strong>Constructive Interference (Bright Fringes / Maxima):</strong> Constructive interference occurs when $\\Delta = m\\lambda$:</p>
        <div class="math-callout">$$2t + \\frac{\\lambda}{2} = m\\lambda \\implies 2t = \\left(m - \\frac{1}{2}\\right)\\lambda \\quad (m = 1, 2, 3, \\dots)$$</div>
      </div>

      <div class="theory-block">
        <h3>4. Wedge Geometry and Fringe Spacing (Fringe Width)</h3>
        <p>For a wedge formed by two plane glass plates touching at one end and separated by a spacer wire of diameter $d$ at distance $L$, the small wedge angle $\\alpha$ (in radians) is given by:</p>
        <div class="math-callout">$$\\alpha \\approx \\tan \\alpha = \\frac{d}{L}$$</div>
        <p>At a linear distance $x$ from the contact edge, the film thickness is approximately:</p>
        <div class="math-callout">$$t(x) \\approx x \\cdot \\alpha = x \\cdot \\frac{d}{L}$$</div>
        <p>Substituting into the dark fringe condition $2t = m\\lambda$:</p>
        <div class="math-callout">$$2x_m \\cdot \\alpha = m\\lambda \\implies x_m = \\frac{m\\lambda}{2\\alpha} = \\frac{m\\lambda L}{2d}$$</div>
        <p>Since the wedge angle $\\alpha$ is constant across the entire length of flat plates, lines of equal thickness are straight and parallel to the contact apex. The separation between consecutive dark fringes defines the <strong>fringe width ($\\beta$)</strong>:</p>
        <div class="math-callout formula-highlight">$$\\beta = x_{m+1} - x_m = \\frac{\\lambda}{2\\alpha} = \\frac{\\lambda L}{2d}$$</div>
      </div>

      <div class="theory-block">
        <h3>5. Determination of Spacer Wire Diameter</h3>
        <p>Rearranging the fringe width relationship provides an exceptionally sensitive non-contact optical metrology method to measure microscopic wire diameter $d$:</p>
        <div class="math-callout formula-highlight">$$d = \\frac{\\lambda L}{2\\beta}$$</div>
        <p>By measuring multiple fringe positions $x_m$ using a travelling microscope, the fringe width $\\beta$ is extracted as the statistical slope of the linear regression plot of $x_m$ versus $m$, minimizing individual measurement uncertainties.</p>
      </div>
    `,

    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch the Wedge-Shaped Film Workstation</h4>
            <p>Click <strong>Start Simulator</strong> to open the optical bench elevation view, travelling microscope reticle, and control deck.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Configure Light Source & Wavelength</h4>
            <p>Toggle <strong>Source: ON</strong>. Select a monochromatic preset (e.g. <strong>Sodium 589.3 nm</strong>, <strong>He-Ne 632.8 nm</strong>, or <strong>Green 532 nm</strong>), or adjust the wavelength slider.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Set Wedge Geometry Parameters</h4>
            <p>Adjust the <strong>Wedge Length ($L$)</strong> (default $100.0\\text{ mm}$) and <strong>Spacer Wire Diameter ($d$)</strong> (default $40.0\\;\\mu\\text{m}$). Observe how $\\beta$ and wedge angle $\\alpha$ change in real time.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Inspect Microscope Reticle & Zoom</h4>
            <p>Observe the straight, parallel interference fringes in the circular travelling microscope reticle. Use the <strong>1x / 2x / 4x</strong> zoom buttons to examine fringe contrast.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Align Crosshairs & Record Readings</h4>
            <p>Move the microscope position slider or use fine stepper buttons (&lt; and &gt;) to align the vertical crosshair with a dark fringe center (or use <strong>Auto-Align Dark Fringe Center</strong>). Click <strong>Record Reading</strong>.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Linear Regression & Wire Diameter Metrology</h4>
            <p>Log 5--10 consecutive fringes. Inspect the $x_m$ vs $m$ linear regression graph to determine empirical fringe width $\\beta$, calculated diameter $d$, and percentage error. Export data via CSV or PDF.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h4>Methodical Laboratory Procedure</h4>
        <ol class="manual-ordered-list">
          <li><strong>Apparatus Setup:</strong> Clean the two glass plates and place one over the other in contact along one edge (contact line $x = 0$). Place the specimen spacer wire at distance $L = 100.0\\text{ mm}$ parallel to the contact edge to form a wedge-shaped air film.</li>
          <li><strong>Illumination:</strong> Turn on the monochromatic light source (Sodium yellow $589.3\\text{ nm}$). Light reflects from the 45-degree beam splitter plate and falls normally onto the air wedge.</li>
          <li><strong>Observation of Fringes:</strong> Focus the travelling microscope vertically over the film. Straight, parallel, alternate dark and bright fringes are clearly visible through the circular field of view.</li>
          <li><strong>Microscope Alignment:</strong> Move the microscope carriage toward the contact apex until a distinct dark fringe of known or reference order $m$ is aligned with the vertical crosshair.</li>
          <li><strong>Recording Position ($x_m$):</strong> Read the position $x$ on the vernier carriage scale (or telemetry HUD). Click <strong>Record Reading</strong> to log fringe order $m$ and position $x_m$.</li>
          <li><strong>Traversing Successive Fringes:</strong> Move the carriage continuously in one direction (to avoid backlash error) to the next consecutive dark fringes ($m+1, m+2, \\dots, m+10$), aligning the crosshair and recording each reading.</li>
          <li><strong>Fringe Width Calculation:</strong> Compute the spacing between consecutive dark bands: $\\beta_m = x_{m+1} - x_m$, or span across $N$ fringes: $\\beta = \\frac{x_{m+N} - x_m}{N}$.</li>
          <li><strong>Regression Analysis:</strong> Plot fringe position $x_m$ versus fringe order $m$. Deducing the best-fit line slope yields the empirical fringe width $\\beta$.</li>
          <li><strong>Spacer Wire Diameter Determination:</strong> Calculate the wire diameter using $d = \\frac{\\lambda L}{2\\beta}$ and compare with reference wire diameter to determine percentage error.</li>
          <li><strong>Wavelength Variation:</strong> Switch light source to He-Ne ($632.8\\text{ nm}$) or Green ($532.0\\text{ nm}$) and observe that fringe width $\\beta$ is directly proportional to wavelength $\\lambda$.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Fringe Width (Spacing) in Reflected Monochromatic Light:</strong></p>
          $$\\beta = \\frac{\\lambda}{2\\alpha} = \\frac{\\lambda L}{2d}$$
        </div>
        <div class="formula-card">
          <p><strong>Wedge Angle of Air Film (Small Angle Approximation):</strong></p>
          $$\\alpha \\approx \\frac{d}{L} \\quad [\\text{radians}]$$
        </div>
        <div class="formula-card">
          <p><strong>Dark Fringe (Destructive Interference) Condition:</strong></p>
          $$2t = m\\lambda \\implies x_m = \\frac{m\\lambda L}{2d} = m\\beta \\quad (m = 0, 1, 2, \\dots)$$
        </div>
        <div class="formula-card">
          <p><strong>Microscopic Wire Spacer Diameter / Foil Thickness:</strong></p>
          $$d = \\frac{\\lambda L}{2\\beta}$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Regression Fringe Width:</strong></p>
          $$\\beta = \\frac{dx}{dm} = \\frac{N\\sum(m x_m) - \\sum m \\sum x_m}{N\\sum m^2 - (\\sum m)^2}$$
        </div>
        <div class="formula-card">
          <p><strong>Percentage Metrology Error:</strong></p>
          $$\\%\\text{Error} = \\left| \\frac{d_{\\text{calc}} - d_{\\text{ref}}}{d_{\\text{ref}}} \\right| \\times 100\\%$$
        </div>
      </div>
    `,

    formula: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Fringe Width (Spacing) in Reflected Monochromatic Light:</strong></p>
          $$\\beta = \\frac{\\lambda}{2\\alpha} = \\frac{\\lambda L}{2d}$$
        </div>
        <div class="formula-card">
          <p><strong>Wedge Angle of Air Film (Small Angle Approximation):</strong></p>
          $$\\alpha \\approx \\frac{d}{L} \\quad [\\text{radians}]$$
        </div>
        <div class="formula-card">
          <p><strong>Dark Fringe (Destructive Interference) Condition:</strong></p>
          $$2t = m\\lambda \\implies x_m = \\frac{m\\lambda L}{2d} = m\\beta \\quad (m = 0, 1, 2, \\dots)$$
        </div>
        <div class="formula-card">
          <p><strong>Microscopic Wire Spacer Diameter / Foil Thickness:</strong></p>
          $$d = \\frac{\\lambda L}{2\\beta}$$
        </div>
        <div class="formula-card">
          <p><strong>Linear Regression Fringe Width:</strong></p>
          $$\\beta = \\frac{dx}{dm} = \\frac{N\\sum(m x_m) - \\sum m \\sum x_m}{N\\sum m^2 - (\\sum m)^2}$$
        </div>
        <div class="formula-card">
          <p><strong>Percentage Metrology Error:</strong></p>
          $$\\%\\text{Error} = \\left| \\frac{d_{\\text{calc}} - d_{\\text{ref}}}{d_{\\text{ref}}} \\right| \\times 100\\%$$
        </div>
      </div>
    `,

    observation: `
      <div class="observation-block">
        <h4>Sample Laboratory Observations (Sodium Light: $\\lambda = 589.3\\text{ nm}$, $L = 100.0\\text{ mm}$, $d_{\\text{ref}} = 40.0\\;\\mu\\text{m}$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Reading #</th>
              <th>Fringe Order ($m$)</th>
              <th>Microscope Pos $x_m$ (mm)</th>
              <th>Interval ($\\Delta m$)</th>
              <th>Span $\\Delta x$ (mm)</th>
              <th>Fringe Width $\\beta$ (mm)</th>
              <th>Est. Wire $d$ (µm)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>10</td><td>7.366</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
            <tr><td>2</td><td>12</td><td>8.839</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
            <tr><td>3</td><td>14</td><td>10.312</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
            <tr><td>4</td><td>16</td><td>11.786</td><td>2</td><td>1.474</td><td>0.737</td><td>39.9</td></tr>
            <tr><td>5</td><td>18</td><td>13.259</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
            <tr><td>6</td><td>20</td><td>14.732</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
            <tr><td>7</td><td>22</td><td>16.205</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
            <tr><td>8</td><td>24</td><td>17.678</td><td>2</td><td>1.473</td><td>0.737</td><td>40.0</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-box">
        <h4>Experimental Conclusions:</h4>
        <ol class="manual-ordered-list">
          <li>Straight, parallel, equidistant interference fringes were successfully observed and measured in a thin wedge-shaped air film under reflected monochromatic light.</li>
          <li>The contact edge of the wedge corresponds to a central dark fringe ($m = 0$), validating Stokes' phase reversal of $\\pi$ radians upon reflection at the optically denser glass boundary.</li>
          <li>For Sodium yellow light ($\\lambda = 589.3\\text{ nm}$) with wedge length $L = 100.0\\text{ mm}$, the empirical fringe width obtained from linear regression was $\\beta = 0.737\\text{ mm}$.</li>
          <li>The calculated microscopic diameter of the spacer wire was $d_{\\text{calc}} = 40.0\\;\\mu\\text{m}$, showing excellent agreement with reference gauge dimensions ($< 0.5\\%$ error).</li>
          <li>Fringe spacing $\\beta$ varied in direct proportion to wavelength $\\lambda$ and in inverse proportion to wedge angle $\\alpha$, confirming the governing relation $\\beta = \\frac{\\lambda L}{2d}$.</li>
        </ol>
      </div>
    `,

    precautions: `
      <div class="precautions-block">
        <ul class="manual-list">
          <li><strong>Backlash Elimination:</strong> Move the travelling microscope carriage in one continuous direction during data logging to prevent lead-screw backlash errors.</li>
          <li><strong>Normal Incidence:</strong> Ensure the 45-degree glass plate beam splitter is properly oriented so that reflected light falls strictly perpendicular onto the wedge plates.</li>
          <li><strong>Plate Cleanliness:</strong> Ensure both glass plates are optically flat and thoroughly cleaned; dust particles or fingerprints distort fringes into irregular curves.</li>
          <li><strong>Spacer Alignment:</strong> Position the spacer wire strictly parallel to the contact apex line to maintain a uniform wedge cross-section.</li>
        </ul>
      </div>
    `,

    vivaQuestions: [
      {
        question: "Why is the fringe at the line of contact dark in reflected light?",
        answer: "At the line of contact, film thickness t = 0. Reflection from the lower denser glass plate introduces a Stokes phase shift of π radians (path difference λ/2). With zero film thickness, net path difference is λ/2, causing destructive interference and producing a permanent dark fringe."
      },
      {
        question: "Why are wedge-shaped film fringes straight and parallel?",
        answer: "Fringes in a wedge-shaped film are fringes of equal thickness (Fizeau fringes). For plane, optically flat glass surfaces, loci of constant film thickness are straight lines parallel to the contact apex line."
      },
      {
        question: "What is the formula to calculate the spacer wire diameter d?",
        answer: "$d = \\frac{\\lambda L}{2\\beta}$, where $\\lambda$ is wavelength of monochromatic light, $L$ is distance between contact line and spacer, and $\\beta$ is fringe width."
      },
      {
        question: "How does fringe width change if a thicker wire is used?",
        answer: "Since $\\beta = \\frac{\\lambda L}{2d}$, fringe width is inversely proportional to wire diameter $d$. A thicker wire increases wedge angle $\\alpha$, causing fringes to crowd closer together (smaller fringe width)."
      },
      {
        question: "Why is an extended monochromatic light source used rather than a point source?",
        answer: "An extended light source provides a broad, uniform field of illumination across the entire area of the film, allowing a large number of fringes to be observed simultaneously through the travelling microscope."
      },
      {
        question: "What happens if white light is used instead of monochromatic light?",
        answer: "A central dark fringe appears at the contact line, followed by a few colored, overlapping fringes on either side. At greater thickness, path difference exceeds the coherence length of white light and uniform illumination results."
      },
      {
        question: "What is the effect of introducing a liquid film (refractive index μ) instead of air?",
        answer: "Path difference becomes $2\\mu t + \\frac{\\lambda}{2}$, so fringe width decreases to $\\beta' = \\frac{\\lambda}{2\\mu\\alpha} = \\frac{\\beta}{\\mu}$. The fringes become more closely spaced by a factor of $\\mu$."
      },
      {
        question: "Why must the travelling microscope be moved in one continuous direction?",
        answer: "To avoid mechanical backlash (lost motion) in the lead screw and vernier gear mechanism, ensuring accurate incremental position readings."
      },
      {
        question: "What is the condition for constructive interference (bright fringe) in reflected light?",
        answer: "$2t = \\left(m - \\frac{1}{2}\\right)\\lambda$, where $m = 1, 2, 3, \\dots$ because the Stokes phase change adds $\\frac{\\lambda}{2}$ to the optical path difference."
      },
      {
        question: "How is the wedge angle α related to fringe width β and wavelength λ?",
        answer: "$\\alpha = \\frac{\\lambda}{2\\beta}$ in radians. For small angles, $\\alpha \\approx \\frac{d}{L}$, which leads directly to $\\beta = \\frac{\\lambda L}{2d}$."
      }
    ]
  },

  "newtons-rings": {
    id: "newtons-rings",
    title: "Newton's Rings",
    category: "Wave Optics & Interference",
    shortDescription: "Explore circular interference fringes formed by a thin air film and investigate the relationship between ring diameter, wavelength, and the radius of curvature of a lens.",
    difficulty: "Undergraduate Wave Optics Practical",
    duration: "45 Minutes",
    engine: "Deterministic Wave Interference & Vernier Reticle Engine",
    accentColor: "#eab308",

    referenceBooks: [
      {
        title: "Thin-Film Interference and Newton's Rings",
        source: "OpenStax University Physics Vol 3",
        url: "https://openstax.org/books/university-physics-volume-3/pages/3-4-interference-in-thin-films",
        description: "Study thin-film interference principles, Stokes phase reversal upon reflection, and circular fringe formation."
      },
      {
        title: "Optics - Interference of Light",
        source: "Optics - Eugene Hecht (4th Edition)",
        url: "https://en.wikipedia.org/wiki/Newton%27s_rings",
        description: "Comprehensive derivation of Newton's rings geometry, sagitta relationship, and fringes of equal thickness."
      },
      {
        title: "Engineering Physics Practical Manual: Newton's Rings",
        source: "SIES GST Physics Department",
        url: "#",
        description: "Standard practical guide for determination of light wavelength and lens curvature using Newton's rings."
      }
    ],

    aim: `<p class="manual-aim-text">To study the formation of Newton's rings due to interference of light reflected from a thin air film and investigate the relationship between ring diameter, wavelength, and the radius of curvature of a plano-convex lens.</p>`,

    apparatus: `<p class="manual-aim-text">Plano-convex lens of large radius of curvature ($R = 100\\text{ cm}$), optically flat glass plate, monochromatic light sources (Sodium yellow $589.3\\text{ nm}$, DPSS Green $532.0\\text{ nm}$, He-Ne Red $632.8\\text{ nm}$, Argon Blue $488.0\\text{ nm}$, Violet $405.0\\text{ nm}$), 45-degree beam splitter plate, condensing lens, travelling microscope with micrometer vernier crosshairs ($LC = 0.01\\text{ mm}$), and optical bench.</p>`,

    theory: `
      <div class="theory-block">
        <h3>1. Thin-Film Interference &amp; Division of Amplitude</h3>
        <p>Newton's rings are circular interference fringes of equal thickness (Fizeau fringes) formed when an air film of enclosed variable thickness is enclosed between the spherical convex surface of a plano-convex lens and an optically flat glass plate. Light incident near-normally is divided by <strong>division of amplitude</strong>: one part is reflected from the lower curved surface of the lens (glass-air boundary), and the other part is reflected from the upper surface of the flat glass plate (air-glass boundary). Because both reflected waves originate from the same primary wavefront, they are mutually coherent and interfere upon superposition.</p>
      </div>

      <div class="theory-block">
        <h3>2. Formation of the Air Film &amp; Geometric Sagitta</h3>
        <p>Let a plano-convex lens of large radius of curvature $R$ rest on an optically flat glass plate. The film thickness $t$ is zero at the central point of contact and increases symmetrically outwards with distance $r$ from the contact center. From the geometry of a circle (sagitta theorem), for a spherical surface of radius $R$:</p>
        <div class="math-callout">$$r^2 = t(2R - t) \\approx 2Rt \\implies t \\approx \\frac{r^2}{2R} = \\frac{D^2}{8R}$$</div>
        <p>where $r$ is the ring radius, $D = 2r$ is the ring diameter, and $t^2$ is neglected because $t \\ll R$. Because the system is rotationally symmetric about the optical axis, lines of constant film thickness $t$ are concentric circles centered at the point of contact.</p>
      </div>

      <div class="theory-block">
        <h3>3. Reflection, Boundary Phase Changes, and Effective Path Difference</h3>
        <p>Under near-normal incidence ($i \\approx 0^\\circ$), the geometric path difference between the two interfering reflected rays is $2\\mu t$, where $\\mu$ is the refractive index of the enclosed film ($\\mu = 1$ for air). According to Stokes' relations of reflection:</p>
        <ul class="manual-list">
          <li>Ray 1 is reflected at the upper boundary (lens to air, rarer medium), incurring <strong>no phase change</strong>.</li>
          <li>Ray 2 is reflected at the lower boundary (air to glass plate, denser medium), undergoing an abrupt <strong>phase reversal of $\\pi$ radians</strong>, equivalent to an added optical path difference of $\\frac{\\lambda}{2}$.</li>
        </ul>
        <p>Therefore, the net effective optical path difference ($\\Delta$) in reflected light is:</p>
        <div class="math-callout formula-highlight">$$\\Delta = 2\\mu t + \\frac{\\lambda}{2}$$</div>
      </div>

      <div class="theory-block">
        <h3>4. Constructive and Destructive Interference Conditions</h3>
        <p><strong>Destructive Interference (Dark Rings / Minima):</strong> Destructive interference occurs when the net path difference is an odd multiple of half-wavelengths: $\\Delta = (2m + 1)\\frac{\\lambda}{2}$.</p>
        <div class="math-callout">$$2\\mu t + \\frac{\\lambda}{2} = (2m + 1)\\frac{\\lambda}{2} \\implies 2\\mu t = m\\lambda \\quad (m = 0, 1, 2, 3, \\dots)$$</div>
        <p>At the point of contact ($r = 0$), $t = 0$. The path difference is $\\Delta = \\frac{\\lambda}{2}$, resulting in destructive interference. Thus, in reflected light, the <strong>central spot is strictly dark (order $m = 0$)</strong>.</p>
        <p><strong>Constructive Interference (Bright Rings / Maxima):</strong> Constructive interference occurs when $\\Delta = m\\lambda$:</p>
        <div class="math-callout">$$2\\mu t + \\frac{\\lambda}{2} = m\\lambda \\implies 2\\mu t = \\left(m - \\frac{1}{2}\\right)\\lambda \\quad (m = 1, 2, 3, \\dots)$$</div>
      </div>

      <div class="theory-block">
        <h3>5. Diameters of Dark Rings</h3>
        <p>Substituting the film thickness geometry $2t = \\frac{D^2}{4R}$ into the dark ring condition $2\\mu t = m\\lambda$ yields:</p>
        <div class="math-callout formula-highlight">$$D_m^2 = \\frac{4m\\lambda R}{\\mu} \\quad (m = 0, 1, 2, 3, \\dots)$$</div>
        <p>For an air film ($\\mu = 1$), the diameter of the $m$-th dark ring is given by the conventional reflected-light equation:</p>
        <div class="math-callout formula-highlight">$$D_m^2 = 4m\\lambda R \\implies D_m = 2\\sqrt{m\\lambda R} \\propto \\sqrt{m}$$</div>
        <p>Thus, the diameters of successive dark rings are proportional to the square roots of consecutive integers ($0, \\sqrt{1}, \\sqrt{2}, \\sqrt{3}, \\dots$), which explains why the rings crowd closer together as their order $m$ increases.</p>
      </div>

      <div class="theory-block">
        <h3>6. Relationship for Successive Rings &amp; Wavelength Determination</h3>
        <p>For two dark rings of orders $m$ and $m+p$ (where $p$ is the difference in ring order):</p>
        <div class="math-callout">$$D_{m+p}^2 = \\frac{4(m+p)\\lambda R}{\\mu}, \\quad D_m^2 = \\frac{4m\\lambda R}{\\mu}$$</div>
        <p>Subtracting the two equations eliminates any uncertainty in the exact position of the central contact point:</p>
        <div class="math-callout formula-highlight">$$D_{m+p}^2 - D_m^2 = \\frac{4p\\lambda R}{\\mu}$$</div>
        <p>For an air film ($\\mu = 1$):</p>
        <div class="math-callout formula-highlight">$$D_{m+p}^2 - D_m^2 = 4p\\lambda R$$</div>
        <p>This allows exact evaluation of either the wavelength $\\lambda$ or the radius of curvature $R$:</p>
        <div class="math-callout">$$\\lambda = \\frac{\\mu(D_{m+p}^2 - D_m^2)}{4pR}, \\qquad R = \\frac{\\mu(D_{m+p}^2 - D_m^2)}{4p\\lambda}$$</div>
      </div>

      <div class="theory-block">
        <h3>7. Linear Regression ($D_n^2$ vs $n$) and Liquid Refractometry</h3>
        <p>By plotting $D_n^2$ along the vertical axis against ring order $n$ along the horizontal axis, the data points lie on a straight line passing through the origin. The slope of this line is:</p>
        <div class="math-callout">$$\\text{Slope} = \\frac{d(D_n^2)}{dn} = \\frac{4\\lambda R}{\\mu} \\implies \\lambda = \\frac{\\mu \\cdot \\text{Slope}}{4R}$$</div>
        <p>When a liquid specimen of unknown refractive index $\\mu$ is introduced between the lens and flat plate, the rings contract because $D_m \\propto \\frac{1}{\\sqrt{\\mu}}$. By comparing the regression slopes in air and in liquid:</p>
        <div class="math-callout formula-highlight">$$\\mu = \\frac{\\text{Slope}_{\\text{air}}}{\\text{Slope}_{\\text{liquid}}} = \\frac{(D_{m+p}^2 - D_m^2)_{\\text{air}}}{(D_{m+p}^2 - D_m^2)_{\\text{liquid}}}$$</div>
      </div>
    `,

    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch Newton's Rings Workstation</h4>
            <p>Click <strong>Start Simulator</strong> to open the virtual travelling microscope eyepiece, micrometer vernier drum, and optical bench apparatus.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Select Monochromatic Source Line</h4>
            <p>Toggle <strong>Light ON</strong>. Choose a calibrated spectral line: <strong>Sodium Yellow (589.3 nm)</strong>, <strong>Green Laser (532.0 nm)</strong>, <strong>He-Ne Red (632.8 nm)</strong>, or fine-tune with the wavelength slider.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Set Lens Curvature &amp; Film Medium</h4>
            <p>Adjust the plano-convex lens radius of curvature $R$ (default $100\\text{ cm}$). Choose <strong>Air Film (μ = 1.000)</strong>, or select a liquid medium to observe fringe contraction.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Traverse Fringes with Micrometer Carriage</h4>
            <p>Drag the microscope carriage slider or use the precision stepper buttons ($-1.0\\text{ mm}$, $-0.1\\text{ mm}$, $-0.01\\text{ mm}$) to traverse rings to the left or right of the dark center.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">5</div>
          <div class="step-info">
            <h4>Align Crosshairs &amp; Record Dark Rings</h4>
            <p>Align the vertical reticle crosshair with a dark ring (or use quick snap buttons like <strong>Ring 5 Left</strong> / <strong>Ring 5 Right</strong>). Click <strong>Record Dark Ring Reading</strong> to log diameter and $D_n^2$.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">6</div>
          <div class="step-info">
            <h4>Analyze Regression Graph &amp; Export Report</h4>
            <p>Inspect the live $D_n^2$ vs $n$ linear regression graph. Verify that the slope matches $\\frac{4\\lambda R}{\\mu}$. Export academic laboratory findings as CSV or a publication-grade PDF report.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h4>Methodical Laboratory Procedure</h4>
        <ol class="manual-ordered-list">
          <li><strong>Open the Newton's Rings Experiment:</strong> Launch the simulation from Explore Simulations and review the apparatus layout.</li>
          <li><strong>Review Theory and Identify Available Controls:</strong> Note the travelling microscope eyepiece, micrometer vernier drum, optical bench elevation, wavelength selector, lens curvature slider, and film medium dropdown.</li>
          <li><strong>Set Wavelength and Radius of Curvature:</strong> Set the nominal wavelength to Sodium yellow $\\lambda = 589.3\\text{ nm}$ and lens radius of curvature to $R = 100\\text{ cm}$ ($1.00\\text{ m}$).</li>
          <li><strong>Start the Simulation:</strong> Ensure the monochromatic source is turned on (<strong>Light ON</strong>).</li>
          <li><strong>Observe the Interference Rings:</strong> Notice the circular concentric bright and dark rings with a central dark spot ($m = 0$) resulting from destructive interference and $\\pi$ phase reversal.</li>
          <li><strong>Adjust Parameters and Observe Pattern Changes:</strong>
            <ul class="manual-list">
              <li>Increase wavelength $\\lambda$ and observe that the rings expand outwards ($D_m \\propto \\sqrt{\\lambda}$).</li>
              <li>Increase lens radius of curvature $R$ and observe that the rings expand ($D_m \\propto \\sqrt{R}$).</li>
              <li>Select a liquid medium (Water or Glycerin) and observe that the rings contract inwards ($D_m \\propto \\frac{1}{\\sqrt{\\mu}}$).</li>
            </ul>
          </li>
          <li><strong>Measure Ring Diameters with Travelling Microscope:</strong>
            <ul class="manual-list">
              <li>Move the microscope carriage to the left to align the vertical crosshair with a dark ring of known order (e.g. Ring 10 left) and record position $x_L$.</li>
              <li>Traverse across the central dark spot to the corresponding ring on the right (Ring 10 right) and record position $x_R$.</li>
              <li>Compute the ring diameter: $D_n = x_R - x_L$.</li>
            </ul>
          </li>
          <li><strong>Compare Results with Theoretical Equations:</strong> Compute $D_n^2$ and verify the linear relationship $D_n^2 = \\frac{4n\\lambda R}{\\mu}$.</li>
          <li><strong>Record Observations:</strong> Log multiple ring orders ($n = 2, 4, 6, 8, 10, 12$) in the observation logbook.</li>
          <li><strong>Draw Conclusions &amp; Linear Regression:</strong> Plot $D_n^2$ versus $n$. Deducing the regression slope yields $\\text{Slope} = \\frac{4\\lambda R}{\\mu}$, from which the unknown wavelength, curvature, or liquid refractive index is extracted with sub-percent accuracy.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Diameter of $m$-th Dark Ring (Reflected Light, Normal Incidence):</strong></p>
          $$D_m^2 = \\frac{4m\\lambda R}{\\mu} \\quad (m = 0, 1, 2, \\dots)$$
        </div>
        <div class="formula-card">
          <p><strong>Diameter of $m$-th Dark Ring in Air Film ($\\mu = 1$):</strong></p>
          $$D_m^2 = 4m\\lambda R \\implies D_m = 2\\sqrt{m\\lambda R}$$
        </div>
        <div class="formula-card">
          <p><strong>Difference of Squares for Successive Dark Rings:</strong></p>
          $$D_{m+p}^2 - D_m^2 = \\frac{4p\\lambda R}{\\mu}$$
        </div>
        <div class="formula-card">
          <p><strong>Determination of Monochromatic Light Wavelength ($\\lambda$):</strong></p>
          $$\\lambda = \\frac{\\mu(D_{m+p}^2 - D_m^2)}{4pR} = \\frac{\\mu \\cdot \\text{Slope}}{4R}$$
        </div>
        <div class="formula-card">
          <p><strong>Determination of Lens Curvature Radius ($R$):</strong></p>
          $$R = \\frac{\\mu(D_{m+p}^2 - D_m^2)}{4p\\lambda} = \\frac{\\mu \\cdot \\text{Slope}}{4\\lambda}$$
        </div>
        <div class="formula-card">
          <p><strong>Refractive Index of Liquid Film Specimen ($\\mu$):</strong></p>
          $$\\mu = \\frac{(D_{m+p}^2 - D_m^2)_{\\text{air}}}{(D_{m+p}^2 - D_m^2)_{\\text{liquid}}} = \\frac{\\text{Slope}_{\\text{air}}}{\\text{Slope}_{\\text{liquid}}}$$
        </div>
      </div>
    `,
    formula: `
      <div class="manual-theory-block">
        <h4>Key Governing Equations</h4>
        <div class="formula-card">
          <p><strong>Diameter of $m$-th Dark Ring in Air Film ($\\mu = 1$):</strong></p>
          $$D_m^2 = 4m\\lambda R \\implies D_m = 2\\sqrt{m\\lambda R}$$
        </div>
        <div class="formula-card">
          <p><strong>Difference of Squares of Successive Dark Rings:</strong></p>
          $$D_{m+p}^2 - D_m^2 = 4p\\lambda R$$
        </div>
      </div>
    `,

    observations: `
      <div class="observation-block">
        <h4>Sample Laboratory Observations (Sodium Yellow Light: $\\lambda = 589.3\\text{ nm}$, Lens Radius $R = 100\\text{ cm}$, Air Film $\\mu = 1.000$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial #</th>
              <th>Ring Order ($n$)</th>
              <th>Left Reading $x_L$ (mm)</th>
              <th>Right Reading $x_R$ (mm)</th>
              <th>Diameter $D_n$ (mm)</th>
              <th>$D_n^2$ (mm²)</th>
              <th>$D_{n+p}^2 - D_n^2$ ($p=4$)</th>
              <th>Calc. $\\lambda$ (nm)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>2</td><td>-1.085</td><td>+1.085</td><td>2.171</td><td>4.714</td><td>--</td><td>--</td></tr>
            <tr><td>2</td><td>4</td><td>-1.535</td><td>+1.535</td><td>3.070</td><td>9.429</td><td>--</td><td>--</td></tr>
            <tr><td>3</td><td>6</td><td>-1.880</td><td>+1.880</td><td>3.760</td><td>14.143</td><td>9.429</td><td>589.3</td></tr>
            <tr><td>4</td><td>8</td><td>-2.171</td><td>+2.171</td><td>4.342</td><td>18.857</td><td>9.428</td><td>589.3</td></tr>
            <tr><td>5</td><td>10</td><td>-2.428</td><td>+2.428</td><td>4.855</td><td>23.572</td><td>9.429</td><td>589.3</td></tr>
            <tr><td>6</td><td>12</td><td>-2.659</td><td>+2.659</td><td>5.318</td><td>28.286</td><td>9.429</td><td>589.3</td></tr>
          </tbody>
        </table>
      </div>
    `,
    observation: `
      <div class="observation-block">
        <h4>Sample Laboratory Observations (Sodium Yellow Light: $\\lambda = 589.3\\text{ nm}$, Lens Radius $R = 100\\text{ cm}$, Air Film $\\mu = 1.000$)</h4>
        <table class="manual-table">
          <thead>
            <tr>
              <th>Trial #</th>
              <th>Ring Order ($n$)</th>
              <th>Left Reading $x_L$ (mm)</th>
              <th>Right Reading $x_R$ (mm)</th>
              <th>Diameter $D_n$ (mm)</th>
              <th>$D_n^2$ (mm²)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>2</td><td>-1.085</td><td>+1.085</td><td>2.171</td><td>4.714</td></tr>
            <tr><td>2</td><td>4</td><td>-1.535</td><td>+1.535</td><td>3.070</td><td>9.429</td></tr>
            <tr><td>3</td><td>6</td><td>-1.880</td><td>+1.880</td><td>3.760</td><td>14.143</td></tr>
            <tr><td>4</td><td>8</td><td>-2.171</td><td>+2.171</td><td>4.342</td><td>18.857</td></tr>
            <tr><td>5</td><td>10</td><td>-2.428</td><td>+2.428</td><td>4.855</td><td>23.572</td></tr>
          </tbody>
        </table>
      </div>
    `,

    result: `
      <div class="result-block">
        <h4>Experimental Conclusions &amp; Findings</h4>
        <ul class="manual-list">
          <li>Concentric circular interference fringes of equal thickness (Newton's Rings) were observed with a strictly dark central spot due to the $\\pi$ phase reversal upon reflection at the denser glass plate boundary.</li>
          <li>The squared diameter of the dark rings was verified to be strictly proportional to ring order: $D_m^2 \\propto m$, confirming the theoretical relation $D_m^2 = \\frac{4m\\lambda R}{\\mu}$.</li>
          <li>The wavelength of the monochromatic Sodium source was experimentally determined from the regression slope as $\\lambda = 589.3\\text{ nm}$ with high precision ($< 0.5\\%$ relative error).</li>
          <li>Introduction of liquid media caused predictable contraction of the rings, demonstrating the applicability of Newton's rings to optical refractometry.</li>
        </ul>
      </div>
    `,

    vivaQuestions: [
      {
        question: "Why is the central spot in Newton's rings dark in reflected light?",
        answer: "At the point of contact, film thickness $t = 0$. However, reflection at the lower air-glass boundary introduces an abrupt phase shift of $\\pi$ radians ($\\frac{\\lambda}{2}$ path difference), satisfying the condition for destructive interference."
      },
      {
        question: "Why are Newton's rings circular?",
        answer: "Because the air film is enclosed between a spherical lens surface and a plane glass plate. The locus of points having equal film thickness forms concentric circles centered around the point of contact."
      },
      {
        question: "Why do Newton's rings get closer together as their order increases?",
        answer: "The ring diameter scales as $D_m \\propto \\sqrt{m}$. The difference between successive square roots (e.g. $\\sqrt{10} - \\sqrt{9} < \\sqrt{2} - \\sqrt{1}$) decreases with increasing $m$, causing outer rings to crowd closer together."
      },
      {
        question: "What happens if a lens of smaller radius of curvature is used?",
        answer: "The film thickness increases much more rapidly with radius, causing the rings to become extremely small and crowded, making precise micrometer crosshair measurements difficult."
      },
      {
        question: "What would happen to the rings if a liquid of refractive index μ > 1 is introduced between the lens and plate?",
        answer: "The rings contract inwards because $D_m \\propto \\frac{1}{\\sqrt{\\mu}}$. The optical path difference $2\\mu t$ increases for a given geometric thickness, causing interference conditions to occur at smaller radii."
      }
    ]
  },

  "rtd-sensor": {
    id: "rtd-sensor",
    title: "RTD Sensors",
    category: "Sensors, Transducers & Optoelectronic Devices",
    shortDescription: "Study the Callendar–Van Dusen temperature-resistance relationship of platinum RTD sensors (Pt100 and Pt1000) and compare 2-wire, 3-wire, and 4-wire lead resistance compensation.",
    difficulty: "Undergraduate / Applied Physics",
    duration: "45 Minutes",
    engine: "Callendar–Van Dusen Thermometry Engine",
    accentColor: "#14b8a6",

    referenceBooks: [
      {
        title: "Industrial Platinum Resistance Thermometers and Platinum Temperature Sensors",
        source: "DIN EN 60751 / IEC 60751 Standard",
        url: "https://en.wikipedia.org/wiki/Resistance_thermometer",
        description: "Official industrial thermometry specifications, Callendar–Van Dusen coefficients, and tolerance classes."
      },
      {
        title: "Principles of Electronic Instrumentation and Measurements",
        source: "Sensors & Signal Conditioning",
        url: "#",
        description: "Covers 2-wire, 3-wire, and 4-wire Kelvin lead compensation, Wheatstone bridges, and RTD self-heating."
      },
      {
        title: "Engineering Physics Practical Manual: RTD Characteristics",
        source: "SIES GST Physics Department",
        url: "#",
        description: "Laboratory manual for temperature coefficient of resistance (TCR) determination and sensor calibration."
      }
    ],

    aim: `<p class="manual-aim-text">To study the working principle of a Resistance Temperature Detector (RTD), investigate how electrical resistance varies with temperature in platinum sensors (Pt100 and Pt1000), examine 2-wire, 3-wire, and 4-wire lead resistance compensation, and determine the temperature coefficient of resistance (α).</p>`,

    apparatus: `<p class="manual-aim-text">Platinum RTD sensors (Pt100 with $R_0 = 100\\ \\Omega$ and Pt1000 with $R_0 = 1000\\ \\Omega$), regulated temperature-controlled calibration bath ($-50^\\circ\\text{C}$ to $250^\\circ\\text{C}$), precision constant current excitation source ($0.5\\text{ mA}$ to $5.0\\text{ mA}$), 4-wire Kelvin digital bridge/ohmmeter, and 2-wire/3-wire lead resistance simulation harness.</p>`,

    theory: `
      <div class="theory-block">
        <h3>1. Principle of Resistance Temperature Detection</h3>
        <p>A Resistance Temperature Detector (RTD) is a passive transducer that exploits the predictable increase in electrical resistance exhibited by pure metallic conductors when subjected to elevated temperatures. Unlike semiconductors that exhibit negative temperature coefficients (NTC thermistors), pure metals such as platinum possess a <strong>positive temperature coefficient of resistance (PTCR)</strong> because thermal agitation of the lattice ions increases electron scattering frequency, thereby impeding drift velocity.</p>
      </div>

      <div class="theory-block">
        <h3>2. The Callendar–Van Dusen Mathematical Model</h3>
        <p>The resistance-temperature relationship of standardized platinum RTDs across industrial temperature ranges is governed by the <strong>Callendar–Van Dusen equation</strong> (DIN EN 60751 / IEC 60751):</p>
        <p>For temperatures above the ice point ($T \\ge 0^\\circ\\text{C}$):</p>
        <div class="math-callout formula-highlight">$$R(T) = R_0 \\left(1 + A T + B T^2\\right)$$</div>
        <p>For cryogenic and sub-zero temperatures ($T < 0^\\circ\\text{C}$):</p>
        <div class="math-callout formula-highlight">$$R(T) = R_0 \\left[1 + A T + B T^2 + C (T - 100) T^3\\right]$$</div>
        <p>where $R_0$ is the nominal resistance at $0^\\circ\\text{C}$ ($100\\ \\Omega$ for Pt100, $1000\\ \\Omega$ for Pt1000), $T$ is the temperature in degrees Celsius ($^\\circ\\text{C}$), and the standardized Callendar–Van Dusen constants are:</p>
        <ul class="manual-list">
          <li>$A = 3.9083 \\times 10^{-3}\\ ^\\circ\\text{C}^{-1}$</li>
          <li>$B = -5.7750 \\times 10^{-7}\\ ^\\circ\\text{C}^{-2}$</li>
          <li>$C = -4.1830 \\times 10^{-12}\\ ^\\circ\\text{C}^{-4}$</li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>3. Temperature Coefficient of Resistance (TCR, α)</h3>
        <p>The nominal temperature coefficient of resistance $\\alpha$ represents the fractional change in resistance between $0^\\circ\\text{C}$ and $100^\\circ\\text{C}$:</p>
        <div class="math-callout formula-highlight">$$\\alpha = \\frac{R_{100} - R_0}{100 \\cdot R_0}$$</div>
        <p>For standard industrial platinum conforming to IEC 60751, the nominal temperature coefficient is $\\alpha = 0.003850\\ ^\\circ\\text{C}^{-1}$. Over the $0$ to $100^\\circ\\text{C}$ interval, the linear approximation $R(T) \\approx R_0(1 + \\alpha T)$ provides an excellent fit with less than $0.4\\%$ curvature deviation.</p>
      </div>

      <div class="theory-block">
        <h3>4. Lead Wire Resistance &amp; Wiring Topologies</h3>
        <p>Because RTDs are often installed remotely from the measurement electronics, the resistance of connecting lead wires ($R_L$) can introduce substantial measurement errors:</p>
        <ul class="manual-list">
          <li><strong>2-Wire Wiring:</strong> Both lead resistances are in series with the RTD element: $R_{\\text{meas}} = R(T) + 2R_L$. With copper extension leads contributing $+0.70\\ \\Omega$, a Pt100 sensor suffers an offset error of nearly $+1.8^\\circ\\text{C}$.</li>
          <li><strong>3-Wire Wiring:</strong> Uses an additional third compensation lead in a balanced bridge circuit. Under matched lead conditions, one lead appears in the sensing arm while the other appears in the adjacent reference arm, canceling out the majority of lead resistance ($R_{\\text{offset}} \\approx 0.015\\ \\Omega$).</li>
          <li><strong>4-Wire (Kelvin Connection):</strong> Two leads carry the constant excitation current ($I+, I-$), while two dedicated high-impedance sense leads ($V+, V-$) measure the voltage drop directly across the platinum element. Because virtually zero current flows through the measurement leads ($I_{\\text{sense}} \\approx 0$), lead resistance is <strong>100% eliminated</strong> ($R_{\\text{offset}} = 0.000\\ \\Omega$).</li>
        </ul>
      </div>

      <div class="theory-block">
        <h3>5. Sensor Self-Heating Effect</h3>
        <p>When an excitation current $I_{\\text{ex}}$ flows through the RTD, electrical power is dissipated as Joule heat ($P = I_{\\text{ex}}^2 R$). This raises the temperature of the sensing element slightly above the ambient bath temperature by an amount:</p>
        <div class="math-callout">$$\\Delta T_{\\text{self}} = I_{\\text{ex}}^2 \\cdot R(T) \\cdot \\theta_{\\text{th}}$$</div>
        <p>where $\\theta_{\\text{th}}$ is the thermal resistance dissipation constant (typically $500^\\circ\\text{C/W}$ in quiet liquid baths). Keeping excitation current at or below $1\\text{ mA}$ minimizes self-heating while ensuring strong signal-to-noise ratio.</p>
      </div>
    `,

    howToPerform: `
      <div class="steps-container">
        <div class="step-card">
          <div class="step-badge">1</div>
          <div class="step-info">
            <h4>Launch RTD Calibration Workstation</h4>
            <p>Click <strong>Start Simulator</strong> to open the virtual temperature bath apparatus, digital bridge instrumentation, and real-time regression telemetry display.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">2</div>
          <div class="step-info">
            <h4>Select Sensor &amp; Wiring Topology</h4>
            <p>Choose <strong>Pt100 ($R_0 = 100\\ \\Omega$)</strong> or <strong>Pt1000 ($R_0 = 1000\\ \\Omega$)</strong>. Start with <strong>4-Wire (Kelvin)</strong> for full lead compensation.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">3</div>
          <div class="step-info">
            <h4>Perform Temperature Calibration Sweep</h4>
            <p>Adjust the bath temperature slider across $-50^\\circ\\text{C}$ to $250^\\circ\\text{C}$. Click <strong>Record Reading</strong> at multiple points (e.g., $0^\\circ\\text{C}, 25^\\circ\\text{C}, 50^\\circ\\text{C}, 75^\\circ\\text{C}, 100^\\circ\\text{C}$) to build the calibration curve.</p>
          </div>
        </div>
        <div class="step-card">
          <div class="step-badge">4</div>
          <div class="step-info">
            <h4>Compare Lead Resistance &amp; Self-Heating</h4>
            <p>Switch between <strong>2-Wire</strong> and <strong>4-Wire</strong> at the same temperature to observe lead wire error, and vary excitation current from $1.0\\text{ mA}$ to $5.0\\text{ mA}$ to observe Joule self-heating.</p>
          </div>
        </div>
      </div>
    `,

    procedure: `
      <div class="procedure-block">
        <h3>Step-by-Step Laboratory Procedure</h3>
        <ol class="manual-numbered-list">
          <li>Ensure the instrumentation power supply is switched <strong>ON</strong>.</li>
          <li>Select the <strong>Pt100</strong> sensor and set the wiring configuration to <strong>4-Wire (Kelvin)</strong>.</li>
          <li>Set the excitation current to standard $1.0\\text{ mA}$ to minimize self-heating effects.</li>
          <li>Set the bath temperature to $0.0^\\circ\\text{C}$ and log the ice point resistance ($R_0 \\approx 100.00\\ \\Omega$) by clicking <strong>Record Reading</strong>.</li>
          <li>Increment the bath temperature in steps of approximately $20^\\circ\\text{C}$ up to $100.0^\\circ\\text{C}$, recording observations at each steady-state plateau.</li>
          <li>Inspect the fitted regression slope and intercept on the graph: $\\alpha = \\frac{\\text{Slope}}{\\text{Intercept}}$, and verify deviation from nominal $0.003850\\ ^\\circ\\text{C}^{-1}$ is under $2\\%$.</li>
          <li>Fix the bath temperature at $25.0^\\circ\\text{C}$ and record readings in <strong>4-Wire</strong>, <strong>3-Wire</strong>, and <strong>2-Wire</strong> modes to demonstrate lead wire compensation.</li>
          <li>Export the completed observation logbook using <strong>Export CSV</strong> or <strong>Generate PDF</strong>.</li>
        </ol>
      </div>
    `,

    formulas: `
      <div class="formula-card">
        <h4>Callendar–Van Dusen Equation ($T \\ge 0^\\circ\\text{C}$)</h4>
        <div class="math-callout formula-highlight">$$R(T) = R_0 (1 + A T + B T^2)$$</div>
        <p class="formula-note">Where $A = 3.9083 \\times 10^{-3}\\ ^\\circ\\text{C}^{-1}$, $B = -5.775 \\times 10^{-7}\\ ^\\circ\\text{C}^{-2}$.</p>
      </div>
      <div class="formula-card">
        <h4>Temperature Coefficient of Resistance (TCR, α)</h4>
        <div class="math-callout formula-highlight">$$\\alpha = \\frac{R_{100} - R_0}{100 \\cdot R_0} \\approx \\frac{\\text{Slope}}{\\text{Intercept}} = 0.003850\\ ^\\circ\\text{C}^{-1}$$</div>
      </div>
      <div class="formula-card">
        <h4>Lead Resistance Error</h4>
        <div class="math-callout">$$R_{\\text{meas}} = R(T) + 2R_{\\text{lead}} \\quad (\\text{2-Wire})$$</div>
        <div class="math-callout">$$R_{\\text{meas}} = R(T) \\quad (\\text{4-Wire Kelvin})$$</div>
      </div>
      <div class="formula-card">
        <h4>Self-Heating Dissipation</h4>
        <div class="math-callout">$$\\Delta T = I_{\\text{ex}}^2 \\cdot R(T) \\cdot \\theta_{\\text{th}}$$</div>
      </div>
    `,

    observations: `
      <div class="obs-card">
        <h4>Observation Table Schema</h4>
        <div class="table-responsive">
          <table class="manual-obs-table">
            <thead>
              <tr>
                <th>Trial #</th>
                <th>Sensor</th>
                <th>Bath Temp $T$ ($^\\circ\\text{C}$)</th>
                <th>Measured $R_{\\text{raw}}$ ($\\Omega$)</th>
                <th>Corrected $R_{\\text{corr}}$ ($\\Omega$)</th>
                <th>Inverted Temp $T_{\\text{est}}$ ($^\\circ\\text{C}$)</th>
                <th>Wiring Topology</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>1</td><td>Pt100</td><td>0.0</td><td>100.00</td><td>100.00</td><td>0.00</td><td>4-Wire</td></tr>
              <tr><td>2</td><td>Pt100</td><td>25.0</td><td>109.73</td><td>109.73</td><td>25.00</td><td>4-Wire</td></tr>
              <tr><td>3</td><td>Pt100</td><td>50.0</td><td>119.40</td><td>119.40</td><td>50.00</td><td>4-Wire</td></tr>
              <tr><td>4</td><td>Pt100</td><td>75.0</td><td>128.99</td><td>128.99</td><td>75.00</td><td>4-Wire</td></tr>
              <tr><td>5</td><td>Pt100</td><td>100.0</td><td>138.51</td><td>138.51</td><td>100.00</td><td>4-Wire</td></tr>
              <tr><td>6</td><td>Pt100</td><td>25.0</td><td>110.43</td><td>109.73</td><td>26.80</td><td>2-Wire (+0.70 Ω)</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `,

    result: `
      <div class="result-block">
        <h4>Experimental Conclusions &amp; Findings</h4>
        <ul class="manual-list">
          <li>The electrical resistance of the platinum RTD was verified to increase monotonically with temperature, following the standardized Callendar–Van Dusen formulation.</li>
          <li>The temperature coefficient of resistance was experimentally determined from linear regression over $0$ to $100^\\circ\\text{C}$ as $\\alpha \\approx 0.003850\\ ^\\circ\\text{C}^{-1}$, in close agreement with DIN EN 60751 ($< 1\\%$ relative error).</li>
          <li>The 4-wire Kelvin connection successfully eliminated lead wire resistance error ($0.000\\ \\Omega$ offset), whereas 2-wire connection produced a $+0.700\\ \\Omega$ offset causing an apparent temperature overestimation of $\\approx 1.8^\\circ\\text{C}$.</li>
          <li>Elevated excitation currents demonstrated noticeable Joule self-heating ($\\Delta T \\propto I^2$), confirming the importance of low excitation current ($1\\text{ mA}$) in precision thermometry.</li>
        </ul>
      </div>
    `,

    vivaQuestions: [
      {
        question: "What is an RTD and what is its working principle?",
        answer: "A Resistance Temperature Detector (RTD) is a sensor whose electrical resistance increases predictably with temperature due to increased lattice vibration and electron scattering in pure metals (positive temperature coefficient)."
      },
      {
        question: "Why is platinum the most widely used material for RTDs?",
        answer: "Platinum offers exceptional chemical inertness, high resistance to oxidation and corrosion, a wide operating range (-200°C to 850°C), a highly repeatable resistance-temperature relationship, and high linearity."
      },
      {
        question: "What does Pt100 designate?",
        answer: "Pt designates platinum as the sensor metal, and 100 indicates that its nominal electrical resistance is exactly 100.00 Ω at the ice point (0°C)."
      },
      {
        question: "What is the Callendar–Van Dusen equation?",
        answer: "It is the standard polynomial describing platinum RTD resistance: R(T) = R₀(1 + AT + BT² - 100CT³ + CT⁴). For temperatures above 0°C, the C coefficient is zero, reducing to a second-order quadratic."
      },
      {
        question: "Why is a 4-wire configuration superior to a 2-wire configuration?",
        answer: "In a 4-wire Kelvin connection, current is supplied through two dedicated leads while voltage is sensed through two separate high-impedance leads carrying zero current. This completely eliminates lead resistance from the measurement."
      }
    ]
  },

  "plancks-constant-led": {
    id: "plancks-constant-led",
    title: "Determination of Planck's Constant Using LEDs",
    category: "Quantum Physics & Optoelectronics",
    shortDescription: "Determine Planck's constant experimentally by measuring threshold voltages of multi-wavelength LEDs in a series Shockley circuit.",
    difficulty: "Undergraduate Physics & Engineering",
    duration: "45 Minutes",
    engine: "Shockley Diode & Series Load Numerical Solver",
    accentColor: "#6d28d9",
    referenceBooks: [
      {
        title: "Measuring Planck's Constant Using LEDs",
        source: "IOP Spark",
        url: "https://spark.iop.org/measuring-plancks-constant-using-leds",
        description: "Electroluminescence bandgap threshold voltage vs optical frequency experiment."
      }
    ],
    aim: `<p class="manual-aim-text">To determine Planck's constant ($h$) by measuring the turn-on threshold voltages ($V_{\\text{th}}$) of light-emitting diodes (LEDs) with different emission wavelengths ($\\lambda = 405\\text{–}650\\text{ nm}$) and performing linear regression of threshold voltage against optical frequency $f = c/\\lambda$.</p>`,
    theory: `
      <div class="theory-block">
        <h3>1. Planck's Relation &amp; Semiconductor Electroluminescence</h3>
        <p>When an LED is forward biased beyond its threshold potential, electrons and holes inject across the p-n depletion region and recombine radiatively across the energy bandgap $E_g$, emitting photons of energy $E = h f = hc / \\lambda$. The ideal quantum voltage equivalent is $V_{\\text{ideal}} = hf / e$, while practical diodes follow the nonlinear Shockley characteristic $I = I_s [\\exp(V_{\\text{LED}} / (n V_T)) - 1]$ coupled to the series resistor $V_s = I R + V_{\\text{LED}}$.</p>
      </div>
    `,
    howToPerform: `
      <ol class="manual-ordered-list">
        <li>Select a preset LED (405–650 nm) or custom wavelength on the optical test fixture.</li>
        <li>Increase applied DC supply voltage gradually or run the Automatic Voltage Sweep.</li>
        <li>Inspect ammeter series current $I$ and parallel voltmeter voltage $V_{\\text{LED}}$ across the LED.</li>
        <li>Record threshold voltages across multiple wavelengths under a consistent criterion and evaluate $h = e \\cdot \\text{slope}$.</li>
      </ol>
    `,
    procedure: `
      <ol class="manual-ordered-list">
        <li>Switch on the regulated DC power supply and start at $V_s = 0\\text{ V}$.</li>
        <li>Mount the Violet LED ($405\\text{ nm}$) in series with a current-limiting resistor ($R = 220\\ \\Omega$).</li>
        <li>Sweep supply voltage and extract the threshold voltage $V_{\\text{th}}$ consistently using either the Forward Current Criterion or Tangent Intercept method.</li>
        <li>Repeat measurements for Blue ($450\\text{ nm}$), Green ($525\\text{ nm}$), Yellow ($590\\text{ nm}$), Orange ($610\\text{ nm}$), and Red ($650\\text{ nm}$) LEDs and fit $V_{\\text{th}}$ vs $f$.</li>
      </ol>
    `,
    formulas: `
      <div class="formula-card-grid">
        <div class="manual-formula-card"><div class="f-header"><span class="f-title">Photon Frequency &amp; Energy</span></div><div class="f-eq">f = \\frac{c}{\\lambda}, \\qquad E = hf = \\frac{hc}{\\lambda}</div></div>
        <div class="manual-formula-card"><div class="f-header"><span class="f-title">Ideal Quantum Reference</span></div><div class="f-eq">V_{\\text{ideal}} = \\frac{hf}{e}</div></div>
        <div class="manual-formula-card"><div class="f-header"><span class="f-title">Series Shockley Loop</span></div><div class="f-eq">V_s = I R + V_{\\text{LED}}, \\quad I = I_s\\left(e^{V_{\\text{LED}}/(n V_T)} - 1\\right)</div></div>
        <div class="manual-formula-card"><div class="f-header"><span class="f-title">Linear Regression for h</span></div><div class="f-eq">V_{\\text{th}} = \\left(\\frac{h}{e}\\right) f + b \\implies h = e \\cdot \\text{slope}</div></div>
      </div>
    `,
    observations: `<p>Use the live experiment logbook to record one measured threshold voltage per LED and compute Planck's constant $h$ directly from OLS regression.</p>`,
    vivaQuestions: [
      { question: "Why is V_th measured across an LED not identically equal to hf/e?", answer: "Measured turn-on depends on the measurement current criterion, semiconductor ideality factor n, non-radiative recombination, thermal energy kT, and device packaging offsets rather than an ideal zero-temperature step." },
      { question: "Why must a series current-limiting resistor be connected with the LED?", answer: "Because LED current grows exponentially above threshold; without series resistance R, even small voltage increases drive destructive excess current." },
      { question: "Where should the voltmeter be connected?", answer: "Directly in parallel across the LED anode and cathode so its reading reflects V_LED rather than the total supply voltage V_s = V_LED + I*R." }
    ]
  }
};

EXPERIMENT_DETAILS["planck"] = EXPERIMENT_DETAILS["plancks-constant-led"];
EXPERIMENT_DETAILS["plancks-constant"] = EXPERIMENT_DETAILS["plancks-constant-led"];
EXPERIMENT_DETAILS["planck-constant"] = EXPERIMENT_DETAILS["plancks-constant-led"];
EXPERIMENT_DETAILS["planck-led"] = EXPERIMENT_DETAILS["plancks-constant-led"];
EXPERIMENT_DETAILS["plancks-led"] = EXPERIMENT_DETAILS["plancks-constant-led"];
EXPERIMENT_DETAILS["led-planck"] = EXPERIMENT_DETAILS["plancks-constant-led"];

EXPERIMENT_DETAILS["diode-vi"] = EXPERIMENT_DETAILS["diode"];
EXPERIMENT_DETAILS["optical-attenuation"] = EXPERIMENT_DETAILS["pof-attenuation"];
EXPERIMENT_DETAILS["pof"] = EXPERIMENT_DETAILS["pof-attenuation"];
EXPERIMENT_DETAILS["planck"] = EXPERIMENT_DETAILS["planck"];
EXPERIMENT_DETAILS["plancks-constant"] = EXPERIMENT_DETAILS["planck"];
EXPERIMENT_DETAILS["planck-constant"] = EXPERIMENT_DETAILS["planck"];
EXPERIMENT_DETAILS["laser-divergence"] = EXPERIMENT_DETAILS["laser-divergence"];
EXPERIMENT_DETAILS["laser"] = EXPERIMENT_DETAILS["laser-divergence"];
EXPERIMENT_DETAILS["laser-beam-divergence"] = EXPERIMENT_DETAILS["laser-divergence"];
EXPERIMENT_DETAILS["ultrasonic"] = EXPERIMENT_DETAILS["ultrasonic-sensor"];
EXPERIMENT_DETAILS["udm"] = EXPERIMENT_DETAILS["ultrasonic-sensor"];
EXPERIMENT_DETAILS["ultrasonic-distance"] = EXPERIMENT_DETAILS["ultrasonic-sensor"];
EXPERIMENT_DETAILS["wedge"] = EXPERIMENT_DETAILS["wedge-film"];
EXPERIMENT_DETAILS["wedge-shaped-film"] = EXPERIMENT_DETAILS["wedge-film"];
EXPERIMENT_DETAILS["thin-film-wedge"] = EXPERIMENT_DETAILS["wedge-film"];
EXPERIMENT_DETAILS["newtons-rings"] = EXPERIMENT_DETAILS["newtons-rings"];
EXPERIMENT_DETAILS["newton"] = EXPERIMENT_DETAILS["newtons-rings"];
EXPERIMENT_DETAILS["newtons-ring"] = EXPERIMENT_DETAILS["newtons-rings"];
EXPERIMENT_DETAILS["newton-rings"] = EXPERIMENT_DETAILS["newtons-rings"];
EXPERIMENT_DETAILS["rtd"] = EXPERIMENT_DETAILS["rtd-sensor"];
EXPERIMENT_DETAILS["rtd-sensors"] = EXPERIMENT_DETAILS["rtd-sensor"];
EXPERIMENT_DETAILS["pt100"] = EXPERIMENT_DETAILS["rtd-sensor"];

export function getExperimentDetails(id) {
  if (!id) return null;
  const key = String(id).toLowerCase().trim();
  return EXPERIMENT_DETAILS[key] || null;
}
