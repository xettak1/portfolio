document.querySelectorAll(".menu-toggle").forEach((button) => {
  const menu = document.getElementById(button.getAttribute("aria-controls"));

  const setOpen = (open) => {
    button.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
  };

  button.addEventListener("click", () => {
    setOpen(button.getAttribute("aria-expanded") !== "true");
  });

  document.addEventListener("click", (event) => {
    if (!button.parentElement.contains(event.target)) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      button.focus();
    }
  });
});

const hero = document.querySelector(".hero");
const portrait = document.querySelector(".hero-photo");

if (hero && portrait && "IntersectionObserver" in window) {
  const portraitObserver = new IntersectionObserver(([entry]) => {
    portrait.classList.toggle("is-floating", !entry.isIntersecting);
  });
  portraitObserver.observe(hero);
}
