const filterButtons = document.querySelectorAll("[data-certificate-filter]");
const certificateCards = document.querySelectorAll("[data-certificate-categories]");
const filterControls = document.querySelector("[data-certificate-filters]");
const certificateStatus = document.querySelector("[data-certificate-status]");

if (filterControls && certificateStatus && certificateCards.length) {
  const updateCount = (count) => {
    certificateStatus.textContent = `Showing ${count} of ${certificateCards.length} certificates`;
  };

  filterControls.hidden = false;
  certificateStatus.hidden = false;
  updateCount(certificateCards.length);

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const selectedCategory = button.dataset.certificateFilter;
      let visibleCount = 0;

      filterButtons.forEach((filterButton) => {
        filterButton.setAttribute("aria-pressed", String(filterButton === button));
      });

      certificateCards.forEach((card) => {
        const categories = card.dataset.certificateCategories.split(" ");
        card.hidden = selectedCategory !== "all" && !categories.includes(selectedCategory);
        if (!card.hidden) visibleCount += 1;
      });

      updateCount(visibleCount);
    });
  });
}

const gallery = document.querySelector("#certificate-gallery");
const previewDialog = document.querySelector(".certificate-dialog");
const previewTitle = document.querySelector("#certificate-dialog-title");
const previewDescription = document.querySelector("#certificate-dialog-description");
const previewImage = document.querySelector("[data-preview-image]");
const closePreviewButton = document.querySelector("[data-close-preview]");

if (gallery && previewDialog && previewTitle && previewDescription && previewImage && closePreviewButton) {
  gallery.addEventListener("click", (event) => {
    const link = event.target.closest(".certificate-image-link");
    if (!link) return;

    const card = link.closest("figure");
    const thumbnail = link.querySelector("img");
    if (!card || !thumbnail) return;

    event.preventDefault();
    previewTitle.textContent = card.querySelector(".certificate-title").textContent;
    previewDescription.textContent = card.querySelector("small").textContent;
    previewImage.src = link.href;
    previewImage.alt = thumbnail.alt;
    previewDialog.showModal();
  });

  closePreviewButton.addEventListener("click", () => previewDialog.close());
  previewDialog.addEventListener("click", (event) => {
    if (event.target === previewDialog) previewDialog.close();
  });
  previewDialog.addEventListener("close", () => previewImage.removeAttribute("src"));
}
