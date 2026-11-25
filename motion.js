const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

if (!motionPreference.matches && "IntersectionObserver" in window) {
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
    element.style.setProperty("--reveal-delay", `${Math.min(siblingIndex, 4) * 70}ms`);
  });

  if (revealTargets.size > 0) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });

    document.documentElement.classList.add("motion-ready");
    revealTargets.forEach((element) => observer.observe(element));

    document.addEventListener("focusin", (event) => {
      revealTargets.forEach((element) => {
        if (element.contains(event.target)) {
          element.classList.add("is-visible");
          observer.unobserve(element);
        }
      });
    });
  }
}
