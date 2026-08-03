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
  fitAuto: document.querySelector("#fit-auto"),
  fitPage: document.querySelector("#fit-page"),
  fitWidth: document.querySelector("#fit-width"),
  language: document.querySelector("#reader-language"),
  instructions: document.querySelector("#reader-instructions"),
  keyboardHint: document.querySelector(".keyboard-hint"),
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;
const FRAME_PADDING = 24;
const AUTO_WIDTH_BREAKPOINT = 720;
const SWIPE_DISTANCE = 56;
const INTERFACE_COPY = {
  en: {
    language: "Language", zoomOut: "Zoom out", zoomIn: "Zoom in", resetZoom: (percentage) => `Reset zoom, currently ${percentage}`,
    auto: "Auto", page: "Page", width: "Width", previous: "Previous page", next: "Next page", cover: "COVER",
    pageLabel: (page, count) => `PAGE ${page} / ${count}`, loading: "Loading page…", loadError: "This page could not be loaded.",
    fullscreen: "Full screen", exitFullscreen: "Exit full screen", openPage: (title) => `Open ${title}`,
    instructions: "Use the previous and next buttons, the left and right arrow keys, or swipe horizontally when the page is fully visible.",
    keyboardHint: "← / → pages · + / − zoom · 0 reset",
  },
  hu: {
    language: "Nyelv", zoomOut: "Kicsinyítés", zoomIn: "Nagyítás", resetZoom: (percentage) => `Nagyítás visszaállítása, jelenleg ${percentage}`,
    auto: "Auto", page: "Oldal", width: "Szélesség", previous: "Előző oldal", next: "Következő oldal", cover: "BORÍTÓ",
    pageLabel: (page, count) => `OLDAL ${page} / ${count}`, loading: "Oldal betöltése…", loadError: "Az oldal nem tölthető be.",
    fullscreen: "Teljes képernyő", exitFullscreen: "Kilépés a teljes képernyőből", openPage: (title) => `${title} megnyitása`,
    instructions: "Használd az előző és következő gombot, a bal és jobb nyilat, vagy lapozz oldalra, amikor a teljes oldal látható.",
    keyboardHint: "← / → lapozás · + / − nagyítás · 0 visszaállítás",
  },
};

let manifest = null;
let current = 0;
let zoom = 1;
let viewMode = "auto";
let language = "en";
let lastResolvedMode = null;
let resizeFrame = 0;
let swipeStart = null;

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

function copy() {
  return INTERFACE_COPY[language] ?? INTERFACE_COPY.en;
}

function translated(base, translations) {
  return language === "en" ? base : translations?.[language] ?? base;
}

function pageTitle(page) {
  return translated(page.title, page.titleTranslations);
}

function projectTitle() {
  return translated(manifest.title, manifest.titleTranslations);
}

function pageFile(page) {
  return page.files?.[language] ?? page.file;
}

function clampZoom(value) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function resolvedViewMode() {
  if (viewMode !== "auto") return viewMode;
  return elements.frame.clientWidth <= AUTO_WIDTH_BREAKPOINT ? "width" : "page";
}

function saveReadingPreference() {
  try {
    localStorage.setItem("markd-reader-view", viewMode);
    localStorage.setItem("markd-reader-zoom", String(zoom));
    localStorage.setItem("markd-reader-language", language);
  } catch {
    // Reading preferences are optional when browser storage is unavailable.
  }
}

function restoreReadingPreference() {
  try {
    const storedMode = localStorage.getItem("markd-reader-view");
    const storedZoomValue = localStorage.getItem("markd-reader-zoom");
    const storedLanguage = localStorage.getItem("markd-reader-language");
    const storedZoom = storedZoomValue === null ? null : Number(storedZoomValue);
    if (["auto", "page", "width"].includes(storedMode)) viewMode = storedMode;
    if (storedZoom !== null && Number.isFinite(storedZoom)) zoom = clampZoom(storedZoom);
    if (["en", "hu"].includes(storedLanguage)) language = storedLanguage;
  } catch {
    // Keep the responsive defaults.
  }
}

function updateReadingControls() {
  const percentage = `${Math.round(zoom * 100)}%`;
  elements.zoomReset.textContent = percentage;
  elements.zoomReset.setAttribute("aria-label", copy().resetZoom(percentage));
  elements.zoomOut.disabled = zoom <= MIN_ZOOM;
  elements.zoomIn.disabled = zoom >= MAX_ZOOM;
  elements.fitAuto.setAttribute("aria-pressed", String(viewMode === "auto"));
  elements.fitPage.setAttribute("aria-pressed", String(viewMode === "page"));
  elements.fitWidth.setAttribute("aria-pressed", String(viewMode === "width"));
}

function updateLanguageControls() {
  const strings = copy();
  document.documentElement.lang = language;
  elements.language.value = language;
  elements.language.setAttribute("aria-label", strings.language);
  elements.language.previousElementSibling.textContent = strings.language;
  elements.zoomOut.setAttribute("aria-label", strings.zoomOut);
  elements.zoomIn.setAttribute("aria-label", strings.zoomIn);
  elements.fitAuto.textContent = strings.auto;
  elements.fitPage.textContent = strings.page;
  elements.fitWidth.textContent = strings.width;
  elements.previous.setAttribute("aria-label", strings.previous);
  elements.previous.title = strings.previous;
  elements.next.setAttribute("aria-label", strings.next);
  elements.next.title = strings.next;
  elements.instructions.textContent = strings.instructions;
  elements.keyboardHint.textContent = strings.keyboardHint;
  elements.fullscreen.textContent = document.fullscreenElement ? strings.exitFullscreen : strings.fullscreen;
  updateReadingControls();
  if (!manifest) return;
  elements.title.textContent = projectTitle().toUpperCase();
  [...elements.dots.children].forEach((dot, index) => {
    const title = pageTitle(manifest.pages[index]);
    dot.setAttribute("aria-label", strings.openPage(title));
    dot.title = manifest.pages[index].kind === "cover" ? title : `${strings.pageLabel(storyPageNumber(index), manifest.pages.filter((item) => item.kind !== "cover").length)}: ${title}`;
  });
}

function setLanguage(nextLanguage) {
  const available = manifest?.languages?.map((item) => item.code) ?? ["en"];
  language = available.includes(nextLanguage) ? nextLanguage : "en";
  saveReadingPreference();
  updateLanguageControls();
  if (manifest) showPage(current, false);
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
  const mode = resolvedViewMode();
  const modeChanged = lastResolvedMode !== null && lastResolvedMode !== mode;
  const baseScale = mode === "width"
    ? availableWidth / size.width
    : Math.min(availableWidth / size.width, availableHeight / size.height);

  elements.surface.style.width = `${Math.max(1, size.width * baseScale * zoom)}px`;
  elements.surface.style.height = `${Math.max(1, size.height * baseScale * zoom)}px`;
  lastResolvedMode = mode;
  updateReadingControls();

  requestAnimationFrame(() => {
    if (preserveCenter && !modeChanged) {
      elements.frame.scrollLeft = Math.max(0, centerX * elements.frame.scrollWidth - elements.frame.clientWidth / 2);
      elements.frame.scrollTop = Math.max(0, centerY * elements.frame.scrollHeight - elements.frame.clientHeight / 2);
    } else if (modeChanged) {
      elements.frame.scrollTo({ left: 0, top: 0 });
    }
  });
}

function scheduleGeometryUpdate(preserveCenter = true) {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => updatePageGeometry(preserveCenter));
}

function setZoom(value) {
  const nextZoom = clampZoom(value);
  if (nextZoom === zoom) return;
  zoom = nextZoom;
  saveReadingPreference();
  updatePageGeometry(true);
}

function setViewMode(mode) {
  if (!["auto", "page", "width"].includes(mode)) return;
  viewMode = mode;
  zoom = 1;
  saveReadingPreference();
  lastResolvedMode = null;
  updatePageGeometry(false);
  requestAnimationFrame(() => elements.frame.scrollTo({ left: 0, top: 0 }));
}

function resetReader() {
  setViewMode("auto");
}

function preloadNearbyPages(cacheKey) {
  [manifest.pages[current - 1], manifest.pages[current + 1]].filter(Boolean).forEach((page) => {
    const image = new Image();
    image.decoding = "async";
    image.src = `${pageFile(page)}${cacheKey}`;
  });
}

function showPage(index, pushHash = true) {
  if (!manifest) return;
  current = Math.max(0, Math.min(index, manifest.pages.length - 1));
  const page = manifest.pages[current];
  const isCover = page.kind === "cover";
  const storyCount = manifest.pages.filter((candidate) => candidate.kind !== "cover").length;
  const pageLabel = isCover ? copy().cover : copy().pageLabel(storyPageNumber(current), storyCount);
  const localizedTitle = pageTitle(page);
  const cacheKey = manifest.publishedAt ? `?publish=${encodeURIComponent(manifest.publishedAt)}` : "";

  elements.frame.setAttribute("aria-busy", "true");
  elements.image.classList.add("changing");
  elements.loading.hidden = false;
  elements.loading.textContent = copy().loading;
  elements.image.onload = () => {
    elements.frame.setAttribute("aria-busy", "false");
    elements.loading.hidden = true;
    elements.image.classList.remove("changing");
  };
  elements.image.onerror = () => {
    elements.frame.setAttribute("aria-busy", "false");
    elements.loading.hidden = false;
    elements.loading.textContent = copy().loadError;
  };
  elements.image.src = `${pageFile(page)}${cacheKey}`;
  elements.image.alt = isCover ? `${projectTitle()}, ${localizedTitle}` : `${projectTitle()}, ${localizedTitle}, ${pageLabel.toLowerCase()}`;
  elements.pageTitle.textContent = localizedTitle;
  elements.pageNumber.textContent = pageLabel;
  elements.previous.disabled = current === 0;
  elements.next.disabled = current === manifest.pages.length - 1;

  [...elements.dots.children].forEach((dot, dotIndex) => {
    const active = dotIndex === current;
    dot.classList.toggle("active", active);
    if (active) dot.setAttribute("aria-current", "page");
    else dot.removeAttribute("aria-current");
  });

  elements.frame.scrollTo({ left: 0, top: 0 });
  if (pushHash) history.replaceState(null, "", `#page=${current + 1}`);
  document.title = `${localizedTitle} — ${projectTitle()}`;
  preloadNearbyPages(cacheKey);
}

function isInteractiveTarget(target) {
  return target instanceof Element && Boolean(target.closest("button, a, input, select, textarea, [contenteditable='true']"));
}

function navigationDirection(delta) {
  const rtl = manifest?.readingDirection === "rtl";
  showPage(current + (rtl ? -delta : delta));
}

elements.previous.addEventListener("click", () => showPage(current - 1));
elements.next.addEventListener("click", () => showPage(current + 1));
elements.zoomOut.addEventListener("click", () => setZoom(zoom - ZOOM_STEP));
elements.zoomReset.addEventListener("click", () => setZoom(1));
elements.zoomIn.addEventListener("click", () => setZoom(zoom + ZOOM_STEP));
elements.fitAuto.addEventListener("click", () => setViewMode("auto"));
elements.fitPage.addEventListener("click", () => setViewMode("page"));
elements.fitWidth.addEventListener("click", () => setViewMode("width"));
elements.language.addEventListener("change", (event) => setLanguage(event.target.value));

window.addEventListener("keydown", (event) => {
  if (isInteractiveTarget(event.target)) return;
  if (event.key === "ArrowLeft" || event.key === "PageUp") {
    event.preventDefault();
    navigationDirection(-1);
  } else if (event.key === "ArrowRight" || event.key === "PageDown") {
    event.preventDefault();
    navigationDirection(1);
  } else if (event.key === " ") {
    event.preventDefault();
    navigationDirection(event.shiftKey ? -1 : 1);
  } else if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    setZoom(zoom + ZOOM_STEP);
  } else if (event.key === "-" || event.key === "_") {
    event.preventDefault();
    setZoom(zoom - ZOOM_STEP);
  } else if (event.key === "0") {
    event.preventDefault();
    resetReader();
  } else if (event.key === "Home") {
    event.preventDefault();
    showPage(0);
  } else if (event.key === "End") {
    event.preventDefault();
    showPage(manifest.pages.length - 1);
  }
});

elements.frame.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "touch" || elements.frame.scrollWidth > elements.frame.clientWidth + 2) return;
  swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
});

elements.frame.addEventListener("pointerup", (event) => {
  if (!swipeStart || swipeStart.id !== event.pointerId) return;
  const deltaX = event.clientX - swipeStart.x;
  const deltaY = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(deltaX) < SWIPE_DISTANCE || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
  navigationDirection(deltaX < 0 ? 1 : -1);
});

elements.frame.addEventListener("pointercancel", () => {
  swipeStart = null;
});

window.addEventListener("hashchange", () => showPage(requestedPage(), false));

const canFullscreen = typeof document.documentElement.requestFullscreen === "function" && typeof document.exitFullscreen === "function";
if (!canFullscreen) elements.fullscreen.hidden = true;
elements.fullscreen.addEventListener("click", async () => {
  if (!canFullscreen) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Fullscreen can be blocked by the browser; the reader remains fully usable.
  }
});

document.addEventListener("fullscreenchange", () => {
  elements.fullscreen.textContent = document.fullscreenElement ? copy().exitFullscreen : copy().fullscreen;
  scheduleGeometryUpdate(false);
});

const resizeObserver = new ResizeObserver(() => scheduleGeometryUpdate(true));
resizeObserver.observe(elements.frame);
window.visualViewport?.addEventListener("resize", () => scheduleGeometryUpdate(true));
window.addEventListener("orientationchange", () => scheduleGeometryUpdate(false));

restoreReadingPreference();
updateLanguageControls();
updateReadingControls();

fetch("manifest.json", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Comic not found");
    return response.json();
  })
  .then((data) => {
    if (!Array.isArray(data.pages) || !data.pages.length) throw new Error("No pages published");
    manifest = data;
    const availableLanguages = Array.isArray(data.languages) && data.languages.length ? data.languages.filter((item) => item && ["en", "hu"].includes(item.code)) : [{ code: "en", label: "English" }];
    elements.language.replaceChildren(...availableLanguages.map((item) => {
      const option = document.createElement("option");
      option.value = item.code;
      option.textContent = item.label;
      return option;
    }));
    elements.language.closest("label").hidden = availableLanguages.length < 2;
    if (!availableLanguages.some((item) => item.code === language)) language = data.defaultLanguage ?? "en";
    const size = pageSize();
    elements.image.width = size.width;
    elements.image.height = size.height;
    elements.dots.replaceChildren(...data.pages.map((page, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.addEventListener("click", () => showPage(index));
      return button;
    }));
    updateLanguageControls();
    updatePageGeometry(false);
    showPage(requestedPage(), false);
    elements.viewer.focus({ preventScroll: true });
  })
  .catch((error) => {
    elements.frame.setAttribute("aria-busy", "false");
    elements.loading.textContent = error.message;
    elements.previous.disabled = true;
    elements.next.disabled = true;
  });
