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
  frame: document.querySelector("#page-frame"),
  surface: document.querySelector("#page-surface"),
  zoomOut: document.querySelector("#zoom-out"),
  zoomReset: document.querySelector("#zoom-reset"),
  zoomIn: document.querySelector("#zoom-in"),
  fitPage: document.querySelector("#fit-page"),
  fitWidth: document.querySelector("#fit-width"),
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;
const FRAME_PADDING = 20;

let manifest = null;
let current = 0;
let zoom = 1;
let viewMode = "page";

function requestedPage() {
  const value = new URLSearchParams(location.hash.slice(1)).get("page");
  return Math.max(0, (Number(value) || 1) - 1);
}

function storyPageNumber(index) {
  return manifest.pages.slice(0, index + 1).filter((page) => page.kind !== "cover").length;
}

function pageSize() {
  const width = Number(manifest?.pageSize?.width) || 1600;
  const height = Number(manifest?.pageSize?.height) || 2400;
  return { width, height };
}

function clampZoom(value) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function saveReadingPreference() {
  try {
    localStorage.setItem("markd-reader-view", viewMode);
    localStorage.setItem("markd-reader-zoom", String(zoom));
  } catch {
    // Reading preferences are optional when browser storage is unavailable.
  }
}

function restoreReadingPreference() {
  try {
    const storedMode = localStorage.getItem("markd-reader-view");
    const storedZoomValue = localStorage.getItem("markd-reader-zoom");
    const storedZoom = storedZoomValue === null ? null : Number(storedZoomValue);
    if (storedMode === "page" || storedMode === "width") viewMode = storedMode;
    if (storedZoom !== null && Number.isFinite(storedZoom)) zoom = clampZoom(storedZoom);
  } catch {
    // Keep the accessible defaults.
  }
}

function updateReadingControls() {
  const percentage = `${Math.round(zoom * 100)}%`;
  elements.zoomReset.textContent = percentage;
  elements.zoomReset.setAttribute("aria-label", `Reset zoom, currently ${percentage}`);
  elements.zoomOut.disabled = zoom <= MIN_ZOOM;
  elements.zoomIn.disabled = zoom >= MAX_ZOOM;
  elements.fitPage.setAttribute("aria-pressed", String(viewMode === "page"));
  elements.fitWidth.setAttribute("aria-pressed", String(viewMode === "width"));
}

function updatePageGeometry(preserveCenter = false) {
  if (!manifest) return;

  const oldScrollWidth = elements.frame.scrollWidth;
  const oldScrollHeight = elements.frame.scrollHeight;
  const centerX = oldScrollWidth ? (elements.frame.scrollLeft + elements.frame.clientWidth / 2) / oldScrollWidth : 0.5;
  const centerY = oldScrollHeight ? (elements.frame.scrollTop + elements.frame.clientHeight / 2) / oldScrollHeight : 0.5;
  const availableWidth = Math.max(1, elements.frame.clientWidth - FRAME_PADDING);
  const availableHeight = Math.max(1, elements.frame.clientHeight - FRAME_PADDING);
  const size = pageSize();
  const baseScale = viewMode === "width"
    ? availableWidth / size.width
    : Math.min(availableWidth / size.width, availableHeight / size.height);

  elements.surface.style.width = `${Math.max(1, Math.round(size.width * baseScale * zoom))}px`;
  elements.surface.style.height = `${Math.max(1, Math.round(size.height * baseScale * zoom))}px`;
  updateReadingControls();

  requestAnimationFrame(() => {
    if (preserveCenter) {
      elements.frame.scrollLeft = Math.max(0, centerX * elements.frame.scrollWidth - elements.frame.clientWidth / 2);
      elements.frame.scrollTop = Math.max(0, centerY * elements.frame.scrollHeight - elements.frame.clientHeight / 2);
    }
  });
}

function setZoom(value) {
  const nextZoom = clampZoom(value);
  if (nextZoom === zoom) return;
  zoom = nextZoom;
  saveReadingPreference();
  updatePageGeometry(true);
}

function setViewMode(mode) {
  viewMode = mode;
  zoom = 1;
  saveReadingPreference();
  updatePageGeometry(false);
  requestAnimationFrame(() => {
    elements.frame.scrollLeft = 0;
    elements.frame.scrollTop = 0;
  });
}

function resetReader() {
  viewMode = "page";
  zoom = 1;
  saveReadingPreference();
  updatePageGeometry(false);
  requestAnimationFrame(() => elements.frame.scrollTo({ left: 0, top: 0 }));
}

function showPage(index, pushHash = true) {
  if (!manifest) return;
  current = Math.max(0, Math.min(index, manifest.pages.length - 1));
  const page = manifest.pages[current];
  const isCover = page.kind === "cover";
  const storyCount = manifest.pages.filter((candidate) => candidate.kind !== "cover").length;
  const pageLabel = isCover ? "COVER" : `PAGE ${storyPageNumber(current)} / ${storyCount}`;
  const cacheKey = manifest.publishedAt ? `?publish=${encodeURIComponent(manifest.publishedAt)}` : "";
  elements.image.classList.add("changing");
  elements.loading.hidden = false;
  elements.image.onload = () => {
    elements.loading.hidden = true;
    elements.image.classList.remove("changing");
  };
  elements.image.src = `${page.file}${cacheKey}`;
  elements.image.alt = isCover ? `${manifest.title}, comic cover` : `${manifest.title}, ${page.title}, ${pageLabel.toLowerCase()}`;
  elements.pageTitle.textContent = page.title;
  elements.pageNumber.textContent = pageLabel;
  elements.previous.disabled = current === 0;
  elements.next.disabled = current === manifest.pages.length - 1;
  [...elements.dots.children].forEach((dot, dotIndex) => dot.classList.toggle("active", dotIndex === current));
  elements.frame.scrollTo({ left: 0, top: 0 });
  if (pushHash) history.replaceState(null, "", `#page=${current + 1}`);
  document.title = `${page.title} — ${manifest.title}`;
  const upcoming = manifest.pages[current + 1];
  if (upcoming) new Image().src = `${upcoming.file}${cacheKey}`;
}

elements.previous.addEventListener("click", () => showPage(current - 1));
elements.next.addEventListener("click", () => showPage(current + 1));
elements.zoomOut.addEventListener("click", () => setZoom(zoom - ZOOM_STEP));
elements.zoomReset.addEventListener("click", () => setZoom(1));
elements.zoomIn.addEventListener("click", () => setZoom(zoom + ZOOM_STEP));
elements.fitPage.addEventListener("click", () => setViewMode("page"));
elements.fitWidth.addEventListener("click", () => setViewMode("width"));

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "PageUp") {
    event.preventDefault();
    showPage(current - 1);
    return;
  }
  if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
    event.preventDefault();
    showPage(current + 1);
    return;
  }
  if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    setZoom(zoom + ZOOM_STEP);
    return;
  }
  if (event.key === "-" || event.key === "_") {
    event.preventDefault();
    setZoom(zoom - ZOOM_STEP);
    return;
  }
  if (event.key === "0") {
    event.preventDefault();
    resetReader();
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

const resizeObserver = new ResizeObserver(() => updatePageGeometry(false));
resizeObserver.observe(elements.frame);

restoreReadingPreference();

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
    updatePageGeometry(false);
    showPage(requestedPage(), false);
    elements.viewer.focus();
  })
  .catch((error) => {
    elements.loading.textContent = error.message;
    elements.previous.disabled = true;
    elements.next.disabled = true;
  });
