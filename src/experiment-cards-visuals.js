/**
 * PhysiX Shared Visual Card Metadata & Artwork Library
 * Used consistently across Homepage (#home-exp-grid) and Labs Catalog (#exp-page-labs-grid).
 */

const BADGE_ICONS = {
  mechanics: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
  optics: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
  sensors: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"></rect><rect x="9.5" y="9.5" width="5" height="5" rx="0.5"></rect><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"></path></svg>`,
  magnetism: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v7a6 6 0 0 0 12 0V4"></path><path d="M6 8h3M15 8h3"></path><path d="M4 4h4v7a4 4 0 0 0 8 0V4h4"></path></svg>`,
  sandbox: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>`,
  modern: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)"></ellipse><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-30 12 12)"></ellipse><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(90 12 12)"></ellipse><circle cx="12" cy="12" r="1.8" fill="currentColor"></circle></svg>`,
  electronics: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="8" y2="12"></line><polygon points="8 6 16 12 8 18 8 6"></polygon><line x1="16" y1="6" x2="16" y2="18"></line><line x1="16" y1="12" x2="22" y2="12"></line></svg>`
};

export const EXPERIMENT_CARD_VISUALS = {
  projectile: {
    id: "projectile",
    title: "Projectile Motion",
    badge: "Mechanics",
    badgeColor: "#4F46E5",
    badgeIcon: BADGE_ICONS.mechanics,
    bannerBg: "linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 52%, #F3EFFF 100%)",
    filterKey: "mechanics",
    shortDesc: "Explore the motion of a projectile under gravity.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="0" y="114" width="260" height="21" fill="#CBEBD8" />
        <line x1="0" y1="114" x2="260" y2="114" stroke="#7FC9A1" stroke-width="2" />
        <!-- Dashed parabolic trajectory -->
        <path d="M58 92 Q145 8 232 114" stroke="#334155" stroke-width="2" stroke-dasharray="4 4" fill="none" />
        <!-- Cannon wheel & barrel -->
        <g transform="translate(26, 86)">
          <rect x="8" y="4" width="32" height="12" rx="6" transform="rotate(-32 24 10)" fill="#334155" />
          <rect x="2" y="16" width="28" height="8" rx="3" fill="#64748B" />
          <circle cx="14" cy="24" r="9" fill="#1E293B" stroke="#94A3B8" stroke-width="2" />
          <circle cx="14" cy="24" r="3" fill="#CBD5E1" />
        </g>
        <!-- Red projectile sphere -->
        <circle cx="192" cy="56" r="9.5" fill="#EF4444" />
        <circle cx="189" cy="53" r="3" fill="#FCA5A5" />
      </svg>`
  },

  optical: {
    id: "optical",
    title: "Optical Fiber – Numerical Aperture",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #F3EEFF 0%, #E6DDFF 55%, #EFF6FF 100%)",
    filterKey: "optics",
    shortDesc: "Study the numerical aperture of optical fibers.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cg-opt-pipe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0F172A" />
            <stop offset="50%" stop-color="#38BDF8" />
            <stop offset="100%" stop-color="#0F172A" />
          </linearGradient>
          <linearGradient id="cg-opt-cone" x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0%" stop-color="#FDE047" stop-opacity="0.9" />
            <stop offset="50%" stop-color="#A855F7" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#A855F7" stop-opacity="0" />
          </linearGradient>
        </defs>
        <!-- Light acceptance cone emerging from end face -->
        <polygon points="154,67 254,32 254,102" fill="url(#cg-opt-cone)" />
        <line x1="154" y1="67" x2="252" y2="42" stroke="#FBBF24" stroke-width="1.6" stroke-opacity="0.8" />
        <line x1="154" y1="67" x2="252" y2="67" stroke="#FEF08A" stroke-width="2.2" />
        <line x1="154" y1="67" x2="252" y2="92" stroke="#FBBF24" stroke-width="1.6" stroke-opacity="0.8" />
        <!-- Optical cable -->
        <path d="M-8 56 C55 46, 105 56, 152 56 L152 78 C105 78, 55 68, -8 78 Z" fill="url(#cg-opt-pipe)" />
        <ellipse cx="152" cy="67" rx="6" ry="11" fill="#FDE047" stroke="#E0F2FE" stroke-width="2" />
        <ellipse cx="152" cy="67" rx="3" ry="6" fill="#FFFFFF" />
      </svg>`
  },

  "colour-sensor": {
    id: "colour-sensor",
    title: "TCS3200 Colour Sensor",
    badge: "Sensors",
    badgeColor: "#047857",
    badgeIcon: BADGE_ICONS.sensors,
    bannerBg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 55%, #EDE9FE 100%)",
    filterKey: "sensors",
    shortDesc: "Detect and differentiate colours using the TCS3200 sensor.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Sensor PCB angled -->
        <g transform="translate(38, 30) rotate(-14 60 40)">
          <rect x="12" y="16" width="96" height="66" rx="8" fill="#1D4ED8" stroke="#1E3A8A" stroke-width="2" />
          <rect x="44" y="34" width="32" height="28" rx="4" fill="#1E293B" stroke="#93C5FD" stroke-width="1.5" />
          <rect x="52" y="42" width="16" height="12" rx="2" fill="#60A5FA" fill-opacity="0.7" />
          <!-- 4 white LED dots around sensor -->
          <circle cx="28" cy="28" r="4" fill="#FEF08A" stroke="#CBD5E1" stroke-width="1" />
          <circle cx="92" cy="28" r="4" fill="#FEF08A" stroke="#CBD5E1" stroke-width="1" />
          <circle cx="28" cy="68" r="4" fill="#FEF08A" stroke="#CBD5E1" stroke-width="1" />
          <circle cx="92" cy="68" r="4" fill="#FEF08A" stroke="#CBD5E1" stroke-width="1" />
          <!-- Header pins -->
          <rect x="74" y="6" width="28" height="12" rx="2" fill="#111827" />
          <line x1="79" y1="2" x2="79" y2="8" stroke="#CBD5E1" stroke-width="2.5" />
          <line x1="86" y1="2" x2="86" y2="8" stroke="#CBD5E1" stroke-width="2.5" />
          <line x1="93" y1="2" x2="93" y2="8" stroke="#CBD5E1" stroke-width="2.5" />
          <line x1="100" y1="2" x2="100" y2="8" stroke="#CBD5E1" stroke-width="2.5" />
        </g>
        <!-- RGB target spheres -->
        <circle cx="195" cy="70" r="14" fill="#EF4444" />
        <circle cx="190" cy="65" r="4" fill="#FECACA" />
        <circle cx="176" cy="100" r="14" fill="#22C55E" />
        <circle cx="171" cy="95" r="4" fill="#BBF7D0" />
        <circle cx="212" cy="100" r="14" fill="#2563EB" />
        <circle cx="207" cy="95" r="4" fill="#BFDBFE" />
      </svg>`
  },

  "newtons-rings": {
    id: "newtons-rings",
    title: "Newton's Rings",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #EEF2FF 0%, #E4DDFF 58%, #F3EFFF 100%)",
    filterKey: "wave",
    shortDesc: "Study interference patterns in Newton's rings.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Concentric perspective interference rings -->
        <ellipse cx="130" cy="86" rx="108" ry="34" stroke="#8B70D6" stroke-opacity="0.35" stroke-width="5" />
        <ellipse cx="130" cy="86" rx="88" ry="27" stroke="#6D28D9" stroke-opacity="0.45" stroke-width="4.5" />
        <ellipse cx="130" cy="86" rx="68" ry="21" stroke="#4F46E5" stroke-opacity="0.55" stroke-width="4" />
        <ellipse cx="130" cy="86" rx="48" ry="15" stroke="#6D28D9" stroke-opacity="0.68" stroke-width="3.5" />
        <ellipse cx="130" cy="86" rx="28" ry="9" stroke="#312E81" stroke-opacity="0.72" stroke-width="3" />
        <ellipse cx="130" cy="86" rx="12" ry="4" fill="#1E1B4B" fill-opacity="0.7" />
        <!-- Plano-convex glass lens dome -->
        <path d="M68 78C68 42 192 42 192 78Z" fill="#FFFFFF" fill-opacity="0.78" stroke="#93C5FD" stroke-width="1.8" />
        <ellipse cx="130" cy="78" rx="62" ry="11" fill="#E0E7FF" fill-opacity="0.65" stroke="#A5B4FC" stroke-width="1.4" />
        <ellipse cx="110" cy="56" rx="18" ry="5" transform="rotate(-14 110 56)" fill="#FFFFFF" fill-opacity="0.75" />
      </svg>`
  },

  "wedge-film": {
    id: "wedge-film",
    title: "Wedge Shaped Film",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #EFF6FF 0%, #E0E7FF 52%, #F5F3FF 100%)",
    filterKey: "wave",
    shortDesc: "Observe interference fringes in a wedge-shaped film.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cg-wedge-fringe" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#93C5FD" stop-opacity="0.5" />
            <stop offset="16%" stop-color="#38BDF8" stop-opacity="0.65" />
            <stop offset="32%" stop-color="#34D399" stop-opacity="0.65" />
            <stop offset="48%" stop-color="#FDE047" stop-opacity="0.7" />
            <stop offset="64%" stop-color="#FB923C" stop-opacity="0.7" />
            <stop offset="80%" stop-color="#F472B6" stop-opacity="0.65" />
            <stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.55" />
          </linearGradient>
        </defs>
        <!-- Bottom glass plate -->
        <rect x="26" y="106" width="208" height="10" rx="3" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.4" />
        <!-- Wedge prism with vertical interference bands -->
        <polygon points="34,106 218,106 218,32" fill="url(#cg-wedge-fringe)" stroke="#94A3B8" stroke-width="1.8" />
        <line x1="96" y1="81" x2="96" y2="106" stroke="#1E293B" stroke-opacity="0.32" stroke-width="3" />
        <line x1="124" y1="70" x2="124" y2="106" stroke="#1E293B" stroke-opacity="0.32" stroke-width="3" />
        <line x1="152" y1="59" x2="152" y2="106" stroke="#1E293B" stroke-opacity="0.32" stroke-width="3" />
        <line x1="180" y1="47" x2="180" y2="106" stroke="#1E293B" stroke-opacity="0.32" stroke-width="3" />
        <line x1="205" y1="37" x2="205" y2="106" stroke="#1E293B" stroke-opacity="0.32" stroke-width="3" />
      </svg>`
  },

  "hall-effect": {
    id: "hall-effect",
    title: "Hall Effect",
    badge: "Magnetism",
    badgeColor: "#C2410C",
    badgeIcon: BADGE_ICONS.magnetism,
    bannerBg: "linear-gradient(135deg, #FFF7ED 0%, #FDEEE2 48%, #F3EFFF 100%)",
    filterKey: "quantum",
    shortDesc: "Study the Hall effect in semiconductors.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Leads -->
        <path d="M22 98 C44 98, 56 88, 72 80" stroke="#DC2626" stroke-width="3" stroke-linecap="round" />
        <path d="M238 98 C216 98, 204 88, 188 80" stroke="#DC2626" stroke-width="3" stroke-linecap="round" />
        <!-- 3D Semiconductor wafer -->
        <polygon points="62,74 130,52 198,74 130,96" fill="#64748B" />
        <polygon points="62,74 130,96 130,110 62,88" fill="#334155" />
        <polygon points="198,74 130,96 130,110 198,88" fill="#475569" />
        <circle cx="72" cy="80" r="3.5" fill="#F59E0B" />
        <circle cx="188" cy="80" r="3.5" fill="#F59E0B" />
        <!-- Upward Magnetic Field Arrow B -->
        <line x1="130" y1="74" x2="130" y2="28" stroke="#2563EB" stroke-width="3.2" stroke-linecap="round" />
        <polygon points="130,18 123,30 137,30" fill="#2563EB" />
        <text x="142" y="34" fill="#1E293B" font-family="Inter, sans-serif" font-size="16" font-weight="800">B</text>
      </svg>`
  },

  "diffraction-grating": {
    id: "diffraction-grating",
    title: "Diffraction Grating",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #EEF2FF 0%, #E7E0FF 50%, #FCE7F3 100%)",
    filterKey: "wave",
    shortDesc: "Explore the diffraction pattern produced by a grating.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cg-dg-spec" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#EF4444" />
            <stop offset="22%" stop-color="#F59E0B" />
            <stop offset="44%" stop-color="#EAB308" />
            <stop offset="65%" stop-color="#22C55E" />
            <stop offset="84%" stop-color="#3B82F6" />
            <stop offset="100%" stop-color="#8B5CF6" />
          </linearGradient>
        </defs>
        <!-- Incoming white light beam -->
        <rect x="6" y="64" width="66" height="8" fill="#E2E8F0" />
        <!-- Spectrum dispersion fan -->
        <polygon points="108,68 256,18 256,118" fill="url(#cg-dg-spec)" fill-opacity="0.88" />
        <!-- Vertical slotted diffraction grating -->
        <polygon points="66,30 112,24 112,110 66,104" fill="#334155" stroke="#1E293B" stroke-width="1.5" />
        <line x1="74" y1="33" x2="74" y2="101" stroke="#CBD5E1" stroke-width="2" />
        <line x1="82" y1="32" x2="82" y2="102" stroke="#CBD5E1" stroke-width="2" />
        <line x1="90" y1="31" x2="90" y2="103" stroke="#CBD5E1" stroke-width="2" />
        <line x1="98" y1="30" x2="98" y2="104" stroke="#CBD5E1" stroke-width="2" />
        <line x1="106" y1="29" x2="106" y2="105" stroke="#CBD5E1" stroke-width="2" />
      </svg>`
  },

  sandbox: {
    id: "sandbox",
    title: "Physics Sandbox",
    badge: "Physics Sandbox",
    badgeColor: "#15803D",
    badgeIcon: BADGE_ICONS.sandbox,
    bannerBg: "linear-gradient(135deg, #ECFDF5 0%, #DCFCE7 55%, #F0FDF4 100%)",
    filterKey: "mechanics",
    shortDesc: "Experiment with forces, motion and collisions.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Platform -->
        <polygon points="26,96 202,78 234,94 58,112" fill="#856D5D" />
        <polygon points="26,96 58,112 58,122 26,106" fill="#57473C" />
        <polygon points="58,112 234,94 234,104 58,122" fill="#6E5A4C" />
        <!-- Bounce arc -->
        <path d="M104 68 Q156 18 202 82" stroke="#334155" stroke-width="2" stroke-dasharray="5 5" fill="none" />
        <!-- 3D Amber Block -->
        <polygon points="74,64 100,56 118,64 92,72" fill="#FBBF24" />
        <polygon points="74,64 92,72 92,98 74,90" fill="#D97706" />
        <polygon points="118,64 92,72 92,98 118,90" fill="#F59E0B" />
      </svg>`
  },

  planck: {
    id: "planck",
    title: "Planck's Constant (LEDs)",
    badge: "Modern Physics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.modern,
    bannerBg: "linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 55%, #EFF6FF 100%)",
    filterKey: "quantum",
    shortDesc: "Determine Planck's constant h using multi-wavelength LEDs in a Shockley circuit.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="30" y="34" width="66" height="66" rx="8" fill="#1E293B" stroke="#475569" stroke-width="2" />
        <rect x="40" y="46" width="46" height="20" rx="4" fill="#0F172A" />
        <text x="63" y="60" text-anchor="middle" fill="#38BDF8" font-size="10" font-weight="bold">2.45 V</text>
        <path d="M96 52 H130 M184 52 H214 V92 H96" stroke="#DC2626" stroke-width="2.4" fill="none" />
        <rect x="130" y="44" width="38" height="16" rx="5" fill="#FDE68A" stroke="#78350F" stroke-width="1.4" />
        <circle cx="198" cy="52" r="16" fill="#22C55E" fill-opacity="0.28" />
        <path d="M188 56 V44 A10 10 0 0 1 208 44 V56 Z" fill="#16A34A" stroke="#14532D" stroke-width="1.5" />
      </svg>`
  },

  "pof-attenuation": {
    id: "pof-attenuation",
    title: "Fiber Attenuation",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #F1EEFF 0%, #E2DCFF 55%, #E0F2FE 100%)",
    filterKey: "optics",
    shortDesc: "Study signal loss in optical fibers.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Glowing diverging fiber rays -->
        <line x1="138" y1="68" x2="246" y2="38" stroke="#60A5FA" stroke-width="2" stroke-opacity="0.7" />
        <line x1="138" y1="68" x2="252" y2="52" stroke="#38BDF8" stroke-width="2.2" stroke-opacity="0.85" />
        <line x1="138" y1="68" x2="254" y2="68" stroke="#818CF8" stroke-width="2.6" />
        <line x1="138" y1="68" x2="252" y2="84" stroke="#38BDF8" stroke-width="2.2" stroke-opacity="0.85" />
        <line x1="138" y1="68" x2="246" y2="98" stroke="#60A5FA" stroke-width="2" stroke-opacity="0.7" />
        <ellipse cx="185" cy="68" rx="48" ry="26" fill="#60A5FA" fill-opacity="0.16" />
        <!-- Curved black fiber jacket -->
        <path d="M-8 106 Q46 68 134 68" stroke="#1E293B" stroke-width="16" stroke-linecap="round" fill="none" />
        <path d="M-8 106 Q46 68 134 68" stroke="#475569" stroke-width="4" stroke-linecap="round" fill="none" />
        <ellipse cx="136" cy="68" rx="4.5" ry="7.5" fill="#93C5FD" stroke="#E0F2FE" stroke-width="1.5" />
      </svg>`
  },

  diode: {
    id: "diode",
    title: "Diode I-V Curve",
    badge: "Electronics",
    badgeColor: "#0F766E",
    badgeIcon: BADGE_ICONS.electronics,
    bannerBg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 52%, #E0F2FE 100%)",
    filterKey: "quantum",
    shortDesc: "Explore the I-V characteristics of a diode.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- I & V axes -->
        <line x1="108" y1="24" x2="108" y2="114" stroke="#334155" stroke-width="2.2" />
        <line x1="46" y1="96" x2="210" y2="96" stroke="#334155" stroke-width="2.2" />
        <text x="114" y="28" fill="#1E293B" font-family="Inter, sans-serif" font-size="14" font-weight="800">I</text>
        <text x="216" y="101" fill="#1E293B" font-family="Inter, sans-serif" font-size="14" font-weight="800">V</text>
        <!-- Reverse & forward exponential curve -->
        <path d="M52 100 L108 96 L138 96 Q156 96 164 82 Q173 60 180 28" stroke="#EF4444" stroke-width="3" stroke-linecap="round" fill="none" />
      </svg>`
  },

  "laser-divergence": {
    id: "laser-divergence",
    title: "Laser Divergence",
    badge: "Optics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.optics,
    bannerBg: "linear-gradient(135deg, #F3EFFF 0%, #ECE4FF 52%, #FEE2E2 100%)",
    filterKey: "optics",
    shortDesc: "Study the divergence of a laser beam.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cg-laser-cone" x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0%" stop-color="#EF4444" stop-opacity="0.92" />
            <stop offset="65%" stop-color="#F87171" stop-opacity="0.4" />
            <stop offset="100%" stop-color="#FCA5A5" stop-opacity="0.06" />
          </linearGradient>
        </defs>
        <!-- Diverging red laser cone -->
        <polygon points="88,68 250,34 250,102" fill="url(#cg-laser-cone)" />
        <line x1="88" y1="68" x2="248" y2="68" stroke="#DC2626" stroke-width="2" stroke-opacity="0.7" />
        <!-- Laser barrel -->
        <rect x="20" y="54" width="66" height="28" rx="6" fill="#1E293B" />
        <rect x="76" y="56" width="12" height="24" rx="2" fill="#64748B" />
        <circle cx="88" cy="68" r="5" fill="#EF4444" />
        <circle cx="88" cy="68" r="2.2" fill="#FEE2E2" />
      </svg>`
  },

  "ultrasonic-sensor": {
    id: "ultrasonic-sensor",
    title: "Ultrasonic Sensor (UDM)",
    badge: "Sensors",
    badgeColor: "#047857",
    badgeIcon: BADGE_ICONS.sensors,
    bannerBg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 52%, #E0F2FE 100%)",
    filterKey: "sensors",
    shortDesc: "Measure distance using ultrasonic waves.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- HC-SR04 PCB board -->
        <g transform="translate(34, 34)">
          <rect x="4" y="6" width="96" height="52" rx="6" fill="#2563EB" stroke="#1E40AF" stroke-width="2" />
          <!-- Twin transducer cylinders -->
          <circle cx="28" cy="32" r="17" fill="#E2E8F0" stroke="#64748B" stroke-width="2" />
          <circle cx="28" cy="32" r="10" fill="#334155" />
          <circle cx="76" cy="32" r="17" fill="#E2E8F0" stroke="#64748B" stroke-width="2" />
          <circle cx="76" cy="32" r="10" fill="#334155" />
          <!-- 4 pins at bottom -->
          <rect x="40" y="58" width="2.5" height="12" fill="#94A3B8" />
          <rect x="47" y="58" width="2.5" height="12" fill="#94A3B8" />
          <rect x="54" y="58" width="2.5" height="12" fill="#94A3B8" />
          <rect x="61" y="58" width="2.5" height="12" fill="#94A3B8" />
        </g>
        <!-- Concentric acoustic wavefronts -->
        <path d="M156 50 A26 26 0 0 1 156 84" stroke="#0EA5E9" stroke-width="3" stroke-linecap="round" />
        <path d="M170 40 A40 40 0 0 1 170 94" stroke="#0EA5E9" stroke-width="3" stroke-linecap="round" stroke-opacity="0.78" />
        <path d="M185 30 A54 54 0 0 1 185 104" stroke="#0EA5E9" stroke-width="3" stroke-linecap="round" stroke-opacity="0.55" />
      </svg>`
  },

  "rtd-sensor": {
    id: "rtd-sensor",
    title: "RTD Sensors",
    badge: "Sensors",
    badgeColor: "#047857",
    badgeIcon: BADGE_ICONS.sensors,
    bannerBg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 55%, #F1F5F9 100%)",
    filterKey: "sensors",
    shortDesc: "Study temperature measurement using RTD sensors.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Flexible black braided sensor cable -->
        <path d="M164 56 C198 36, 224 44, 210 72 C200 92, 168 94, 152 104" stroke="#1E293B" stroke-width="5.5" stroke-linecap="round" fill="none" />
        <!-- Metallic stainless probe rod rotated -->
        <g transform="translate(110, 74) rotate(-20)">
          <rect x="-74" y="-5" width="96" height="10" rx="5" fill="#94A3B8" stroke="#64748B" stroke-width="1" />
          <rect x="20" y="-8" width="38" height="16" rx="4" fill="#CBD5E1" stroke="#64748B" stroke-width="1.2" />
          <rect x="56" y="-5" width="12" height="10" rx="2" fill="#475569" />
          <line x1="-66" y1="-2" x2="16" y2="-2" stroke="#F8FAFC" stroke-width="1.6" stroke-opacity="0.7" />
        </g>
      </svg>`
  },

  "plancks-constant-led": {
    id: "plancks-constant-led",
    title: "Planck's Constant (LEDs)",
    badge: "Modern Physics",
    badgeColor: "#6D28D9",
    badgeIcon: BADGE_ICONS.modern,
    bannerBg: "linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 55%, #EFF6FF 100%)",
    filterKey: "quantum",
    shortDesc: "Determine Planck's constant h from threshold voltages of multi-wavelength LEDs.",
    svg: `
      <svg viewBox="0 0 260 135" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="30" y="34" width="66" height="66" rx="8" fill="#1E293B" stroke="#475569" stroke-width="2" />
        <rect x="40" y="46" width="46" height="20" rx="4" fill="#0F172A" />
        <text x="63" y="60" text-anchor="middle" fill="#38BDF8" font-size="10" font-weight="bold">2.45 V</text>
        <path d="M96 52 H130 M184 52 H214 V92 H96" stroke="#DC2626" stroke-width="2.4" fill="none" />
        <rect x="130" y="44" width="38" height="16" rx="5" fill="#FDE68A" stroke="#78350F" stroke-width="1.4" />
        <circle cx="198" cy="52" r="16" fill="#22C55E" fill-opacity="0.28" />
        <path d="M188 56 V44 A10 10 0 0 1 208 44 V56 Z" fill="#16A34A" stroke="#14532D" stroke-width="1.5" />
      </svg>`
  }
};

// Normalize common aliases so lookups always find the right visual metadata
export function getExperimentCardVisual(expId) {
  if (!expId) return EXPERIMENT_CARD_VISUALS.projectile;
  const key = String(expId).toLowerCase();
  if (key === "plancks-constant-led" || key === "planck-led" || key === "plancks-led" || key === "led-planck") return EXPERIMENT_CARD_VISUALS["plancks-constant-led"];
  if (key === "diffraction" || key === "diffraction-grating") return EXPERIMENT_CARD_VISUALS["diffraction-grating"];
  if (key === "optical-attenuation" || key === "pof" || key === "pof-attenuation") return EXPERIMENT_CARD_VISUALS["pof-attenuation"];
  if (key === "ultrasonic" || key === "udm" || key === "ultrasonic-sensor") return EXPERIMENT_CARD_VISUALS["ultrasonic-sensor"];
  if (key === "rtd" || key === "rtd-sensors" || key === "pt100" || key === "rtd-sensor") return EXPERIMENT_CARD_VISUALS["rtd-sensor"];
  if (key === "photoelectric" || key === "plancks-constant" || key === "planck-constant" || key === "planck" || key === "plancks-constant-led" || key === "planck-led") return EXPERIMENT_CARD_VISUALS.planck;
  if (key === "diode-vi" || key === "pn-junction" || key === "diode") return EXPERIMENT_CARD_VISUALS.diode;
  if (key === "optical-fibre" || key === "optical") return EXPERIMENT_CARD_VISUALS.optical;
  if (key === "physics-sandbox" || key === "sandbox") return EXPERIMENT_CARD_VISUALS.sandbox;
  if (key === "newton" || key === "newtons-ring" || key === "newton-rings" || key === "newtons-rings") return EXPERIMENT_CARD_VISUALS["newtons-rings"];
  if (key === "wedge" || key === "wedge-shaped-film" || key === "thin-film-wedge" || key === "wedge-film") return EXPERIMENT_CARD_VISUALS["wedge-film"];
  if (key === "hall" || key === "hall-effect") return EXPERIMENT_CARD_VISUALS["hall-effect"];
  if (key === "color-sensor" || key === "colour-sensor") return EXPERIMENT_CARD_VISUALS["colour-sensor"];
  if (key === "laser" || key === "laser-beam-divergence" || key === "laser-divergence") return EXPERIMENT_CARD_VISUALS["laser-divergence"];
  return EXPERIMENT_CARD_VISUALS[key] || EXPERIMENT_CARD_VISUALS.projectile;
}
