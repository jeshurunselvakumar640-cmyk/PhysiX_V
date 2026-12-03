/**
 * PhysiX • Educational Homepage Controller
 * Clean, lightweight, accessible, mobile-first interaction controller.
 * Navigates to /experiments for the full 14-experiment catalog.
 */

export function initHomepage(options = {}) {
  const {
    onExplore = () => {},
    onStartLearning = () => {},
    onOpenExperiment = () => {},
    onOpenSandbox = () => {},
    onOpenVectraAi = () => {},
    onOpenTests = () => {},
    onOpenProfile = () => {},
    onOpenLeaderboard = () => {},
    onOpenHelp = () => {},
    onOpenTerms = () => {},
    onOpenPrivacy = () => {}
  } = options;

  const homeEl = document.getElementById("physix-home");
  if (!homeEl) {
    return { destroy: () => {}, resume: () => {} };
  }

  // Mobile Menu Elements
  const mobileToggle = document.getElementById("home-mobile-toggle");
  const mobileMenu = document.getElementById("home-mobile-menu");
  const iconMenu = mobileToggle?.querySelector(".icon-menu");
  const iconClose = mobileToggle?.querySelector(".icon-close");

  function closeMobileMenu() {
    if (!mobileMenu) return;
    mobileMenu.classList.add("hidden");
    mobileToggle?.setAttribute("aria-expanded", "false");
    iconMenu?.classList.remove("hidden");
    iconClose?.classList.add("hidden");
  }

  function toggleMobileMenu() {
    if (!mobileMenu) return;
    const isHidden = mobileMenu.classList.contains("hidden");
    mobileMenu.classList.toggle("hidden", !isHidden);
    mobileToggle?.setAttribute("aria-expanded", isHidden ? "true" : "false");
    iconMenu?.classList.toggle("hidden", isHidden);
    iconClose?.classList.toggle("hidden", !isHidden);
  }

  mobileToggle?.addEventListener("click", toggleMobileMenu);

  // Navigation Handlers
  document.getElementById("home-nav-tests")?.addEventListener("click", () => {
    closeMobileMenu();
    onOpenTests();
  });

  document.getElementById("home-nav-leaderboard")?.addEventListener("click", () => {
    closeMobileMenu();
    onOpenLeaderboard();
  });

  document.getElementById("home-nav-profile")?.addEventListener("click", () => {
    closeMobileMenu();
    onOpenProfile();
  });

  mobileMenu?.querySelectorAll("[data-mobile-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = el.getAttribute("data-mobile-nav");
      closeMobileMenu();
      if (target === "tests") {
        onOpenTests();
      } else if (target === "leaderboard") {
        onOpenLeaderboard();
      } else if (target === "profile") {
        onOpenProfile();
      } else if (target === "experiments") {
        onExplore();
      }
    });
  });

  // Hero & Strip Quick Actions
  document.getElementById("home-strip-quizzes")?.addEventListener("click", () => onOpenTests());
  document.getElementById("home-strip-progress")?.addEventListener("click", () => onOpenProfile());
  document.getElementById("home-strip-badges")?.addEventListener("click", () => onOpenLeaderboard());
  document.getElementById("hero-btn-start")?.addEventListener("click", () => onStartLearning());

  // Physics Sandbox & Vectra AI Buttons
  document.getElementById("home-btn-sandbox")?.addEventListener("click", () => {
    onOpenSandbox();
  });

  document.getElementById("home-btn-vectra")?.addEventListener("click", () => {
    onOpenVectraAi();
  });

  // Footer Action Links
  document.getElementById("footer-btn-tests")?.addEventListener("click", () => onOpenTests());
  document.getElementById("footer-btn-profile")?.addEventListener("click", () => onOpenProfile());
  document.getElementById("footer-btn-vectra")?.addEventListener("click", () => onOpenVectraAi());
  document.getElementById("footer-btn-help")?.addEventListener("click", () => onOpenHelp());
  document.getElementById("home-link-terms")?.addEventListener("click", () => onOpenTerms());
  document.getElementById("home-link-privacy")?.addEventListener("click", () => onOpenPrivacy());

  homeEl.querySelectorAll("[data-open-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const expId = btn.getAttribute("data-open-exp");
      if (expId) onOpenExperiment(expId);
    });
  });

  return {
    destroy: () => {
      mobileToggle?.removeEventListener("click", toggleMobileMenu);
    },
    resume: () => {
      closeMobileMenu();
    }
  };
}
