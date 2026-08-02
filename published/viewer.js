const elements = {
  title: document.querySelector("#comic-title"),
  pageTitle: document.querySelector("#page-title"),
  pageNumber: document.querySelector("#page-number"),
  image: document.querySelector("#comic-page"),
  loading: document.querySelector("#loading"),
  previous: document.querySelector("#previous"),
  next: document.querySelector("#next"),
  dots: document.querySelector("#page-dots"),
  fullscreen: document.querySelector("#fullscreen"),
  viewer: document.querySelector("#viewer"),
};

let manifest = null;
let current = 0;

function requestedPage() {
  const value = new URLSearchParams(location.hash.slice(1)).get("page");
  return Math.max(0, (Number(value) || 1) - 1);
}

function storyPageNumber(index) {
  return manifest.pages.slice(0, index + 1).filter((page) => page.kind !== "cover").length;
}

function showPage(index, pushHash = true) {
  if (!manifest) return;
  current = Math.max(0, Math.min(index, manifest.pages.length - 1));
  const page = manifest.pages[current];
  const isCover = page.kind === "cover";
  const storyCount = manifest.pages.filter((candidate) => candidate.kind !== "cover").length;
  const pageLabel = isCover ? "COVER" : `PAGE ${storyPageNumber(current)} / ${storyCount}`;
  elements.image.classList.add("changing");
  elements.loading.hidden = false;
  elements.image.onload = () => {
    elements.loading.hidden = true;
    elements.image.classList.remove("changing");
  };
  elements.image.src = page.file;
  elements.image.alt = isCover ? `${manifest.title}, comic cover` : `${manifest.title}, ${page.title}, ${pageLabel.toLowerCase()}`;
  elements.pageTitle.textContent = page.title;
  elements.pageNumber.textContent = pageLabel;
  elements.previous.disabled = current === 0;
  elements.next.disabled = current === manifest.pages.length - 1;
  [...elements.dots.children].forEach((dot, dotIndex) => dot.classList.toggle("active", dotIndex === current));
  if (pushHash) history.replaceState(null, "", `#page=${current + 1}`);
  document.title = `${page.title} — ${manifest.title}`;
  const upcoming = manifest.pages[current + 1];
  if (upcoming) new Image().src = upcoming.file;
}

elements.previous.addEventListener("click", () => showPage(current - 1));
elements.next.addEventListener("click", () => showPage(current + 1));
window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "PageUp") {
    event.preventDefault();
    showPage(current - 1);
  }
  if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
    event.preventDefault();
    showPage(current + 1);
  }
});
window.addEventListener("hashchange", () => showPage(requestedPage(), false));
elements.fullscreen.addEventListener("click", async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
});
document.addEventListener("fullscreenchange", () => {
  elements.fullscreen.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen";
});

fetch("manifest.json", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Comic not found");
    return response.json();
  })
  .then((data) => {
    if (!Array.isArray(data.pages) || !data.pages.length) throw new Error("No pages published");
    manifest = data;
    elements.title.textContent = data.title.toUpperCase();
    elements.dots.replaceChildren(...data.pages.map((page, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `Open ${page.title}`);
      button.addEventListener("click", () => showPage(index));
      return button;
    }));
    showPage(requestedPage(), false);
    elements.viewer.focus();
  })
  .catch((error) => {
    elements.loading.textContent = error.message;
    elements.previous.disabled = true;
    elements.next.disabled = true;
  });
