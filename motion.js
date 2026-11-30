const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

if (!motionPreference.matches && "IntersectionObserver" in window) {
  // ============================================================
  // 1. REVEAL ANIMATIONS - Staggered entrance with smooth curves
  // ============================================================
  const revealSelectors = [
    ".hero-copy",
    ".hero-portrait-frame",
    ".gal-head",
    ".projects-hero-inner",
    "main > section",
    ".project-section-heading",
    ".project-card",
    ".gallery figure",
    ".exp > li",
    ".skills > *",
    ".contact-list > li",
    ".cgrid > figure",
    ".vids > figure",
    "footer .wrap",
  ];
  const revealTargets = new Set([
    ...revealSelectors.flatMap((selector) => Array.from(document.querySelectorAll(selector))),
    ...document.querySelectorAll("[data-reveal], [data-reveal-group]"),
  ]);
  const siblingIndexes = new Map();

  revealTargets.forEach((element) => {
    const parent = element.parentElement;
    const siblingIndex = siblingIndexes.get(parent) ?? 0;
    siblingIndexes.set(parent, siblingIndex + 1);
    if (!element.hasAttribute("data-reveal")) element.dataset.reveal = "";
    // Staggered delay capped at 4 items per group, 60ms each for snappy feel
    element.style.setProperty("--reveal-delay", `${Math.min(siblingIndex, 4) * 60}ms`);
  });

  if (revealTargets.size > 0) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -4% 0px" });

    document.documentElement.classList.add("motion-ready");
    revealTargets.forEach((element) => observer.observe(element));

    // Focus accessibility: reveal on focus
    document.addEventListener("focusin", (event) => {
      revealTargets.forEach((element) => {
        if (element.contains(event.target)) {
          element.classList.add("is-visible");
          observer.unobserve(element);
        }
      });
    });
  }

  // ============================================================
  // 2. PARALLAX HERO - Smooth parallax on scroll (GPU accelerated)
  // ============================================================
  const heroPortrait = document.querySelector(".hero-portrait-frame");
  const heroBackground = document.querySelector("body::before") || document.body;

  if (heroPortrait) {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          const parallaxOffset = scrollY * 0.15; // Subtle 15% parallax
          heroPortrait.style.transform = `translate3d(0, ${parallaxOffset}px, 0)`;
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
  }

  // ============================================================
  // 3. COUNTER ANIMATIONS - For stats/numbers (if any)
  // ============================================================
  const animateCounters = () => {
    const counters = document.querySelectorAll("[data-count]");
    counters.forEach((counter) => {
      const target = +counter.dataset.count;
      const duration = 1500;
      const startTime = performance.now();
      const step = (now) => {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
        counter.textContent = Math.floor(eased * target);
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };

  // Trigger counter animation when visible
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        animateCounters();
        counterObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });
  document.querySelectorAll("[data-count]").forEach((el) => counterObserver.observe(el));

  // ============================================================
  // 4. MICRO-INTERACTIONS - Button ripple, card hover lift
  // ============================================================
  // Button ripple effect
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn, .certificate-filters button, .nav-links a");
    if (!btn) return;

    const ripple = document.createElement("span");
    ripple.className = "ripple";
    const rect = btn.getBoundingClientRect();
    ripple.style.cssText = `
      position: absolute;
      left: ${e.clientX - rect.left}px;
      top: ${e.clientY - rect.top}px;
      width: 0;
      height: 0;
      border-radius: 50%;
      background: currentColor;
      opacity: 0.3;
      transform: translate(-50%, -50%);
      pointer-events: none;
      animation: ripple 0.4s ease-out forwards;
    `;
    btn.style.position = "relative";
    btn.style.overflow = "hidden";
    btn.appendChild(ripple);
    ripple.addEventListener("animationend", () => ripple.remove());
  });

  // ============================================================
  // 5. SMOOTH SCROLL FOR ANCHOR LINKS
  // ============================================================
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      const targetId = this.getAttribute("href");
      if (targetId === "#") return;
      const target = document.querySelector(targetId);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        target.focus({ preventScroll: true });
      }
    });
  });

  // ============================================================
  // 6. IMAGE LOAD FADE-IN
  // ============================================================
  document.querySelectorAll("img[loading='lazy']").forEach((img) => {
    img.addEventListener("load", () => {
      img.style.animation = "fade-in 0.4s ease-out forwards";
    });
    // If already cached
    if (img.complete) img.style.animation = "fade-in 0.4s ease-out forwards";
  });

  // ============================================================
  // 7. NAV HIGHLIGHT ON SCROLL
  // ============================================================
  const sections = document.querySelectorAll("main > section[id]");
  const navLinks = document.querySelectorAll(".nav-links a");
  if (sections.length && navLinks.length) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((link) => {
              link.toggleAttribute("aria-current", link.getAttribute("href") === `#${id}` || link.getAttribute("href") === `${id}.html`);
            });
          }
        });
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0.01 }
    );
    sections.forEach((s) => navObserver.observe(s));
  }
}

// ============================================================
// CSS KEYFRAMES INJECTED VIA JS FOR DYNAMIC ANIMATIONS
// ============================================================
const style = document.createElement("style");
style.textContent = `
  @keyframes ripple {
    to { width: 300px; height: 300px; opacity: 0; }
  }
  @keyframes fade-in {
    from { opacity: 0; transform: scale(0.98); }
    to { opacity: 1; transform: scale(1); }
  }
  @keyframes slide-up {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
`;
document.head.appendChild(style);