"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { clampOffset, getCropGeometry } from "@/src/editor/cropMath";
import { CLASSIC_SPEECH_BALLOON_PATH, CLASSIC_THOUGHT_BALLOON_PATH, leaderGeometry, letteringFontWeight, letteringLayout, letteringWarnings, linkedBubblePairs, nudgeTextPosition, presentationForType, thoughtTrailGeometry } from "@/src/editor/letteringModel";
import { applyPageConsistentFontSize, autoFitProjectText, autoFitTextElement, normalizeProjectFontSizes } from "@/src/editor/textLayout";
import { clampPageZoom, PAGE_ZOOM_STEP } from "@/src/editor/zoomMath";
import { exportPagePng, pageHasTranslation, renderPagePngBlob } from "@/src/export/renderPage";
import { assignLayout, layoutPresets, presetForCount } from "@/src/layouts/layoutPresets";
import { loadAssetBlobs, loadProject, saveAssetBlob, saveProject } from "@/src/persistence/database";
import { createCharacterPalette, mergeLetteringPalettes, paletteForSpeaker, resolveLetteringColors } from "@/src/project/letteringPalettes";
import { pageJsonFilename, projectJsonSnapshot, serializeProjectJson } from "@/src/project/projectExport";
import { defaultTextElement, importStoryJson, migrateStoredTextElement } from "@/src/project/projectImport";
import { pageThemes, resolvePageTheme } from "@/src/project/pageThemes";
import { sampleStory } from "@/src/project/sampleProject";
import type { ComicPage, ComicPanel, ComicProject, LetteringPalette, TextElement, TextElementStyle, TextElementType } from "@/src/project/types";

type SaveState = "loading" | "saved" | "saving" | "error";
type PublishState = "idle" | "publishing" | "published" | "error";
const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const sourceUrls = (project: ComicProject) => Object.fromEntries(project.assets.filter((asset) => asset.source).map((asset) => [asset.id, asset.source!])) as Record<string, string>;

function rgba(color: string, opacity: number): string {
  const hex = color.replace("#", "");
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const value = Number.parseInt(hex, 16);
    return `rgba(${value >> 16},${value >> 8 & 255},${value & 255},${opacity})`;
  }
  return `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)`;
}

function hydrateStoredText(element: TextElement, index: number, palettes: LetteringPalette[]): TextElement {
  const defaults = defaultTextElement(element.type, index);
  const hydrated = { ...defaults, ...element, position: element.position ?? defaults.position, style: { ...defaults.style, ...element.style, fontSizeMode: element.style.fontSizeMode } };
  const legacyFontSize = hydrated.style.fontSize === .105 ? .065 : hydrated.style.fontSize === .09 ? .05 : hydrated.style.fontSize;
  const legacyBalloon = (element.type === "speech" || element.type === "thought") && hydrated.style.borderWidth === .012 && ["#ffffff", "#f7f3ff"].includes(hydrated.style.fillColor.toLowerCase());
  return migrateStoredTextElement({ ...hydrated, paletteId: element.paletteId, autoSize: hydrated.autoSize ?? true, style: { ...(legacyBalloon ? defaults.style : hydrated.style), fontSize: legacyFontSize } }, index, palettes);
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      const dimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dimensions;
    } catch {
      // Some browser/format combinations need the ordinary image decoder.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("The image format could not be decoded."));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ComicEditor() {
  const [project, setProject] = useState<ComicProject>(() => normalizeProjectFontSizes(importStoryJson(sampleStory)));
  const [selectedPageId, setSelectedPageId] = useState("page-1");
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [selectedTextElementId, setSelectedTextElementId] = useState<string | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [message, setMessage] = useState("Loading your local workspace…");
  const [isDragging, setIsDragging] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [pageZoom, setPageZoom] = useState(1);
  const [publishState, setPublishState] = useState<PublishState>("idle");
  const [publishNotice, setPublishNotice] = useState("");
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const pointerRef = useRef<{ id: number; x: number; y: number; panelId: string; width: number; height: number } | null>(null);
  const textPointerRef = useRef<{ id: number; panelId: string; textId: string; mode: "move" | "resize" | "leader"; startX: number; startY: number; width: number; height: number; origin: TextElement["position"]; originLeader: { targetX: number; targetY: number } } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const pages = useMemo(() => project.chapters.flatMap((chapter) => chapter.pages), [project]);
  const storyPages = useMemo(() => pages.filter((page) => page.kind !== "cover"), [pages]);
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? pages[0];
  const selectedPanel = selectedPage?.panels.find((panel) => panel.id === selectedPanelId) ?? null;
  const selectedPageTheme = resolvePageTheme(selectedPage?.themeId);
  const selectedTextElement = selectedPanel?.textElements.find((element) => element.id === selectedTextElementId) ?? null;
  const filledPanels = selectedPage?.panels.filter((panel) => panel.image).length ?? 0;
  const selectedPalette = selectedTextElement?.paletteId ? project.letteringPalettes.find((palette) => palette.id === selectedTextElement.paletteId) : undefined;
  const suggestedPalette = selectedTextElement?.speaker ? paletteForSpeaker(project.letteringPalettes, selectedTextElement.speaker) : undefined;
  const selectedColors = selectedTextElement ? resolveLetteringColors(selectedTextElement, project.letteringPalettes) : undefined;
  const selectedLetteringLayout = selectedPanel && selectedTextElement ? letteringLayout(selectedTextElement, selectedPanel.frame.width * project.project.pageSize.width, selectedPanel.frame.height * project.project.pageSize.height) : undefined;
  const selectedWarnings = selectedPanel && selectedTextElement ? letteringWarnings(selectedTextElement, selectedPanel.textElements, selectedColors, selectedLetteringLayout) : [];

  useEffect(() => {
    let live = true;
    loadProject().then(async (stored) => {
      if (!live) return;
      if (stored) {
        const palettes = mergeLetteringPalettes(stored.letteringPalettes);
        const restored = {
          ...stored,
          letteringPalettes: palettes,
          chapters: stored.chapters.map((chapter) => ({ ...chapter, pages: chapter.pages.map((page) => ({ ...page, panels: page.panels.map((panel) => ({
            ...panel,
            textElements: panel.textElements.map((element, index) => hydrateStoredText(element, index, palettes)),
          })) })) })),
        };
        const fittedRestored = autoFitProjectText(normalizeProjectFontSizes(restored));
        setProject(fittedRestored); setSelectedPageId(fittedRestored.chapters[0]?.pages[0]?.id ?? "");
        const blobs = await loadAssetBlobs(stored.assets.map((asset) => asset.id));
        if (!live) return;
        setAssetUrls({ ...sourceUrls(fittedRestored), ...Object.fromEntries(Object.entries(blobs).map(([id, blob]) => [id, URL.createObjectURL(blob)])) });
        setMessage("Restored from this device");
      } else setMessage("Sample project ready");
      setSaveState("saved");
    }).catch(() => { setSaveState("error"); setMessage("Local recovery is unavailable"); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (saveState === "loading") return;
    // The save indicator mirrors this debounced persistence effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaveState("saving");
    const timer = window.setTimeout(() => saveProject({ ...project, updatedAt: new Date().toISOString() }).then(() => setSaveState("saved")).catch(() => setSaveState("error")), 450);
    return () => window.clearTimeout(timer);
  }, [project]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setPageZoom((current) => clampPageZoom(current + PAGE_ZOOM_STEP));
      } else if (event.key === "-") {
        event.preventDefault();
        setPageZoom((current) => clampPageZoom(current - PAGE_ZOOM_STEP));
      } else if (event.key === "0") {
        event.preventDefault();
        setPageZoom(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const label = document.querySelector<HTMLElement>(".canvas-toolbar .eyebrow");
    if (!label || !selectedPage) return;
    if (selectedPage.kind === "cover") {
      label.textContent = "COVER";
      return;
    }
    const storyIndex = storyPages.findIndex((page) => page.id === selectedPage.id);
    label.textContent = `PAGE ${Math.max(1, storyIndex + 1)} / ${storyPages.length}`;
  }, [selectedPage, storyPages]);

  function updatePage(pageId: string, updater: (page: ComicPage) => ComicPage) {
    setProject((current) => ({ ...current, chapters: current.chapters.map((chapter) => ({ ...chapter, pages: chapter.pages.map((page) => page.id === pageId ? updater(page) : page) })) }));
  }

  function updatePanel(panelId: string, updater: (panel: ComicPanel) => ComicPanel) {
    if (!selectedPage) return;
    updatePage(selectedPage.id, (page) => ({ ...page, panels: page.panels.map((panel) => panel.id === panelId ? updater(panel) : panel) }));
  }

  function updateTextElement(panelId: string, textId: string, updater: (element: TextElement) => TextElement) {
    updatePanel(panelId, (panel) => ({ ...panel, textElements: panel.textElements.map((element) => element.id === textId ? updater(element) : element) }));
  }

  function updateLetteringPalette(paletteId: string, patch: Partial<LetteringPalette>) {
    setProject((current) => ({ ...current, letteringPalettes: current.letteringPalettes.map((palette) => palette.id === paletteId ? { ...palette, ...patch, id: palette.id } : palette) }));
  }

  function updateSelectedColor(field: "fillColor" | "fillOpacity" | "textColor" | "accentColor", value: string | number) {
    if (!selectedPanel || !selectedTextElement) return;
    if (selectedPalette) {
      updateLetteringPalette(selectedPalette.id, { [field]: value });
      return;
    }
    const styleField = field === "accentColor" ? "borderColor" : field;
    updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, style: { ...element.style, [styleField]: value } }));
  }

  function updateSelectedTextStyle(patch: Partial<TextElementStyle>, refit = true) {
    if (!selectedPanel || !selectedTextElement) return;
    updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => {
      const updated = { ...element, style: { ...element.style, ...patch, ...(patch.fontSize === undefined ? {} : { fontSizeMode: "custom" as const }) } };
      return refit && element.autoSize !== false ? autoFitTextElement(updated, selectedPanel, project.project.pageSize.width, project.project.pageSize.height) : updated;
    });
  }

  function nudgeSelectedText(dx: number, dy: number) {
    if (!selectedPanel || !selectedTextElement) return;
    updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, position: nudgeTextPosition(element.position, dx, dy, pagePlacementBounds(selectedPanel, element.position)) }));
  }

  function pagePlacementBounds(panel: ComicPanel, position: TextElement["position"]) {
    const minX = -panel.frame.x / panel.frame.width;
    const minY = -panel.frame.y / panel.frame.height;
    return {
      minX,
      minY,
      maxX: Math.max(minX, (1 - panel.frame.x) / panel.frame.width - position.width),
      maxY: Math.max(minY, (1 - panel.frame.y) / panel.frame.height - position.height),
    };
  }

  function setSelectedGeometry(key: "x" | "y" | "width" | "height", percentage: number) {
    if (!selectedPanel || !selectedTextElement || !Number.isFinite(percentage)) return;
    const value = percentage / 100;
    updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => {
      const bounds = pagePlacementBounds(selectedPanel, element.position);
      const minimum = key === "width" ? .12 : key === "height" ? .08 : key === "x" ? bounds.minX : bounds.minY;
      const maximum = key === "x" ? bounds.maxX : key === "y" ? bounds.maxY : key === "width" ? (1 - selectedPanel.frame.x) / selectedPanel.frame.width - element.position.x : (1 - selectedPanel.frame.y) / selectedPanel.frame.height - element.position.y;
      return { ...element, autoSize: key === "width" || key === "height" ? false : element.autoSize, position: { ...element.position, [key]: Math.min(maximum, Math.max(minimum, value)) } };
    });
  }

  function createPaletteForSelectedSpeaker() {
    if (!selectedPanel || !selectedTextElement?.speaker?.trim()) return;
    const palette = createCharacterPalette(selectedTextElement.speaker, project.letteringPalettes);
    setProject((current) => ({
      ...current,
      letteringPalettes: [...current.letteringPalettes, palette],
      chapters: current.chapters.map((chapter) => ({ ...chapter, pages: chapter.pages.map((page) => ({ ...page, panels: page.panels.map((panel) => panel.id === selectedPanel.id ? ({ ...panel, textElements: panel.textElements.map((element) => element.id === selectedTextElement.id ? { ...element, paletteId: palette.id } : element) }) : panel) })) })),
    }));
  }

  function addTextElement(type: TextElementType) {
    if (!selectedPanel) return;
    const id = makeId("text");
    const defaults = defaultTextElement(type, selectedPanel.textElements.length);
    updatePanel(selectedPanel.id, (panel) => {
      const element = applyPageConsistentFontSize({ ...defaults, id, text: type === "narration" ? "Narration" : type === "thought" ? "Thought" : "Speech" }, panel, project.project.pageSize.width, project.project.pageSize.height, true);
      return { ...panel, textElements: [...panel.textElements, autoFitTextElement(element, panel, project.project.pageSize.width, project.project.pageSize.height)] };
    });
    setSelectedTextElementId(id);
    setMessage(`${type[0].toUpperCase()}${type.slice(1)} object added`);
  }

  function addLinkedBubble() {
    if (!selectedPanel || !selectedTextElement || selectedTextElement.type !== "speech") return;
    const groupId = selectedTextElement.bubbleGroupId ?? makeId("bubble-group");
    const group = selectedPanel.textElements.filter((element) => element.id === selectedTextElement.id || element.bubbleGroupId === groupId);
    const tailSource = group.find((element) => element.leader?.enabled) ?? selectedTextElement;
    const id = makeId("text");
    const gap = .035;
    const source = selectedTextElement.position;
    const below = source.y + source.height + gap;
    const y = below + source.height <= .965 ? below : Math.max(.035, source.y - source.height - gap);
    const x = Math.min(1 - source.width - .035, Math.max(.035, source.x + .035));
    const linked = applyPageConsistentFontSize({
      ...selectedTextElement,
      id,
      text: "Second bubble",
      translations: undefined,
      bubbleGroupId: groupId,
      position: { ...source, x, y },
      leader: { ...(tailSource.leader ?? defaultTextElement("speech").leader!), enabled: true },
      autoSize: false,
    }, selectedPanel, project.project.pageSize.width, project.project.pageSize.height);
    updatePanel(selectedPanel.id, (panel) => ({
      ...panel,
      textElements: [
        ...panel.textElements.map((element) => element.id === selectedTextElement.id || element.bubbleGroupId === groupId ? { ...element, bubbleGroupId: groupId, leader: element.leader ? { ...element.leader, enabled: false } : element.leader } : element),
        linked,
      ],
    }));
    setSelectedTextElementId(id);
    setMessage("Linked speech bubble added — edit its text and drag it into place");
  }

  function detachSelectedBubble() {
    if (!selectedPanel || !selectedTextElement?.bubbleGroupId) return;
    const groupId = selectedTextElement.bubbleGroupId;
    updatePanel(selectedPanel.id, (panel) => {
      const remaining = panel.textElements.filter((element) => element.id !== selectedTextElement.id && element.bubbleGroupId === groupId);
      const remainingTailId = remaining.find((element) => element.leader?.enabled)?.id ?? remaining.at(-1)?.id;
      return { ...panel, textElements: panel.textElements.map((element) => {
        if (element.id === selectedTextElement.id) return { ...element, bubbleGroupId: undefined, leader: element.leader ? { ...element.leader, enabled: true } : element.leader };
        if (element.bubbleGroupId !== groupId) return element;
        if (remaining.length === 1) return { ...element, bubbleGroupId: undefined, leader: element.leader ? { ...element.leader, enabled: true } : element.leader };
        return element.id === remainingTailId && element.leader ? { ...element, leader: { ...element.leader, enabled: true } } : element;
      }) };
    });
    setMessage("Bubble detached from its group");
  }

  function removeSelectedTextElement() {
    if (!selectedPanel || !selectedTextElement) return;
    const groupId = selectedTextElement.bubbleGroupId;
    updatePanel(selectedPanel.id, (panel) => {
      const remaining = panel.textElements.filter((element) => element.id !== selectedTextElement.id);
      const group = groupId ? remaining.filter((element) => element.bubbleGroupId === groupId) : [];
      const tailId = group.find((element) => element.leader?.enabled)?.id ?? group.at(-1)?.id;
      return { ...panel, textElements: remaining.map((element) => {
        if (!groupId || element.bubbleGroupId !== groupId) return element;
        return { ...element, bubbleGroupId: group.length === 1 ? undefined : groupId, leader: element.leader ? { ...element.leader, enabled: element.id === tailId } : element.leader };
      }) };
    });
    setSelectedTextElementId(null);
  }

  async function savePageJson() {
    if (!selectedPage || saveState === "loading") return;
    const snapshot = projectJsonSnapshot(project);
    const pageNumber = selectedPage.kind === "cover" ? 1 : Math.max(1, storyPages.findIndex((page) => page.id === selectedPage.id) + 1);
    const persistence = saveProject(snapshot);

    setSaveState("saving");
    try {
      const blob = new Blob([serializeProjectJson(snapshot, snapshot.updatedAt)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = pageJsonFilename(snapshot, selectedPage, pageNumber);
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);

      await persistence;
      setSaveState("saved");
      setMessage(`${selectedPage.title} saved — balloon and tail positions included in JSON`);
    } catch {
      setSaveState("error");
      setMessage("The page JSON could not be saved.");
    }
  }

  async function importFile(file: File) {
    try {
      const imported = autoFitProjectText(normalizeProjectFontSizes(importStoryJson(JSON.parse(await file.text()) as unknown)));
      Object.values(assetUrls).filter((url) => url.startsWith("blob:")).forEach(URL.revokeObjectURL);
      setAssetUrls(sourceUrls(imported)); setProject(imported); setSelectedPageId(imported.chapters[0].pages[0].id); setSelectedPanelId(null); setSelectedTextElementId(null);
      const linkedImages = imported.assets.filter((asset) => asset.source).length;
      setMessage(`Imported ${imported.chapters.length} chapter${imported.chapters.length === 1 ? "" : "s"}${linkedImages ? ` with ${linkedImages} linked image${linkedImages === 1 ? "" : "s"}` : ""}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "The story file could not be imported."); }
  }

  async function addImage(panelId: string, file: File) {
    if (!file.type.startsWith("image/")) { setMessage("Choose a PNG, JPEG, or WebP image."); return; }
    try {
      const dimensions = await readImageDimensions(file); const id = makeId("asset");
      await saveAssetBlob(id, file);
      const url = URL.createObjectURL(file);
      setAssetUrls((current) => ({ ...current, [id]: url }));
      setProject((current) => ({ ...current, assets: [...current.assets, { id, name: file.name, mimeType: file.type, width: dimensions.width, height: dimensions.height }] }));
      updatePanel(panelId, (panel) => ({ ...panel, image: { assetId: id, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, fitMode: "cover" } }));
      setSelectedPanelId(panelId); setMessage(`${file.name} placed in panel`);
    } catch { setMessage("That image could not be opened."); }
  }

  function assignExisting(panelId: string, assetId: string) {
    updatePanel(panelId, (panel) => ({ ...panel, image: { assetId, scale: 1, offsetX: 0, offsetY: 0, rotation: 0, fitMode: "cover" } }));
    setSelectedPanelId(panelId); setMessage("Image assigned — drag to reframe");
  }

  function changeLayout(layoutId: string) {
    if (!selectedPage) return;
    const layout = layoutPresets.find((candidate) => candidate.id === layoutId) ?? presetForCount(selectedPage.panels.length);
    updatePage(selectedPage.id, (page) => ({ ...page, layoutId: layout.id, panels: assignLayout(page.panels, layout) }));
  }

  async function publishComic() {
    if (publishState === "publishing") return;
    const incompletePages = pages.filter((page) => page.panels.some((panel) => !panel.image));
    if (incompletePages.length) {
      setPublishState("error");
      const notice = `Publish stopped: add images to every panel on ${incompletePages.map((page) => page.title).join(", ")}.`;
      setPublishNotice(notice);
      setMessage(notice);
      return;
    }

    setPublishState("publishing");
    setPublishedUrl(null);
    const preparing = `Preparing ${pages.length} page${pages.length === 1 ? "" : "s"} for publication…`;
    setPublishNotice(preparing);
    setMessage(preparing);
    try {
      const form = new FormData();
      const manifestPages: Array<{ id: string; title: string; titleTranslations?: Record<string, string>; kind: "cover" | "story"; file: string; files: { en: string; hu: string } }> = [];
      for (const [index, page] of pages.entries()) {
        const file = `page-${String(index + 1).padStart(3, "0")}.png`;
        const blob = await renderPagePngBlob(project, page, assetUrls);
        form.append("pages", blob, file);
        let hungarianFile = file;
        if (pageHasTranslation(page, "hu")) {
          hungarianFile = `page-${String(index + 1).padStart(3, "0")}-hu.png`;
          form.append("pages", await renderPagePngBlob(project, page, assetUrls, "hu"), hungarianFile);
        }
        manifestPages.push({ id: page.id, title: page.title, titleTranslations: page.titleTranslations, kind: page.kind === "cover" ? "cover" : "story", file: `pages/${file}`, files: { en: `pages/${file}`, hu: `pages/${hungarianFile}` } });
        setPublishNotice(`Rendered page ${index + 1} of ${pages.length}…`);
        setMessage(`Rendered page ${index + 1} of ${pages.length}…`);
      }
      form.append("manifest", JSON.stringify({
        title: project.project.title,
        titleTranslations: project.project.titleTranslations,
        publishedAt: new Date().toISOString(),
        readingDirection: project.project.readingDirection,
        defaultLanguage: "en",
        languages: [{ code: "en", label: "English" }, { code: "hu", label: "Magyar" }],
        pageSize: project.project.pageSize,
        pages: manifestPages,
      }));
      const response = await fetch(process.env.NEXT_PUBLIC_MARKD_PUBLISH_URL ?? "http://127.0.0.1:4319/publish", { method: "POST", body: form });
      setPublishNotice("Uploading to GitHub and waiting for the viewer…");
      const result = await response.json() as { message?: string; url?: string; error?: string; deployed?: boolean };
      if (!response.ok) throw new Error(result.error || "Publishing failed.");
      setPublishState("published");
      setPublishedUrl(result.url ?? null);
      const success = result.deployed ? "Published — the viewer is ready." : result.message || "Uploaded successfully.";
      setPublishNotice(success);
      setMessage(success);
    } catch (error) {
      setPublishState("error");
      const detail = error instanceof Error ? error.message : "Publishing failed.";
      const failure = detail.includes("fetch") ? "The local publisher is not running. Start Markd with the BAT file." : detail;
      setPublishNotice(failure);
      setMessage(failure);
    }
  }

  function beginPan(event: React.PointerEvent<HTMLElement>, panel: ComicPanel) {
    if (isPreview || (event.target as HTMLElement).closest(".lettering-object, .lettering-editor-overlay")) return;
    if (!panel.image) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, panelId: panel.id, width: bounds.width, height: bounds.height };
    event.currentTarget.setPointerCapture(event.pointerId); setIsDragging(panel.id); setSelectedPanelId(panel.id);
  }

  function cropGeometry(panel: ComicPanel, scale = panel.image?.scale ?? 1) {
    const asset = project.assets.find((candidate) => candidate.id === panel.image?.assetId);
    if (!asset || !Number.isFinite(asset.width) || !Number.isFinite(asset.height) || asset.width <= 0 || asset.height <= 0) return null;
    const panelWidth = panel.frame.width * project.project.pageSize.width;
    const panelHeight = panel.frame.height * project.project.pageSize.height;
    return getCropGeometry(asset.width, asset.height, panelWidth, panelHeight, scale, panel.image?.fitMode ?? "cover");
  }

  function imageStyle(panel: ComicPanel): CSSProperties {
    if (!panel.image) return {};
    const geometry = cropGeometry(panel);
    if (!geometry) return { left: "50%", top: "50%", width: "100%", height: "100%", objectFit: panel.image.fitMode, filter: panel.imageTreatment === "memory" ? "sepia(.28) saturate(.62) brightness(1.08) contrast(.92)" : undefined, transform: `translate(-50%, -50%) scale(${panel.image.scale})` };
    const offsetX = clampOffset(panel.image.offsetX, geometry.maxOffsetX);
    const offsetY = clampOffset(panel.image.offsetY, geometry.maxOffsetY);
    return {
      left: `calc(50% + ${offsetX * 100}%)`,
      top: `calc(50% + ${offsetY * 100}%)`,
      width: `${geometry.widthRatio * 100}%`,
      height: `${geometry.heightRatio * 100}%`,
      filter: panel.imageTreatment === "memory" ? "sepia(.28) saturate(.62) brightness(1.08) contrast(.92)" : undefined,
      transform: `translate(-50%, -50%) scale(${panel.image.scale})`,
    };
  }

  function repairAssetDimensions(assetId: string, width: number, height: number) {
    setProject((current) => {
      const asset = current.assets.find((candidate) => candidate.id === assetId);
      if (!asset || (asset.width === width && asset.height === height)) return current;
      return { ...current, assets: current.assets.map((candidate) => candidate.id === assetId ? { ...candidate, width, height } : candidate) };
    });
  }

  function movePan(event: React.PointerEvent<HTMLElement>) {
    const pointer = pointerRef.current; if (!pointer || pointer.id !== event.pointerId) return;
    const dx = (event.clientX - pointer.x) / pointer.width, dy = (event.clientY - pointer.y) / pointer.height;
    pointer.x = event.clientX; pointer.y = event.clientY;
    updatePanel(pointer.panelId, (panel) => {
      if (!panel.image) return panel;
      const geometry = cropGeometry(panel);
      if (!geometry) return panel;
      return { ...panel, image: { ...panel.image, offsetX: clampOffset(panel.image.offsetX + dx, geometry.maxOffsetX), offsetY: clampOffset(panel.image.offsetY + dy, geometry.maxOffsetY) } };
    });
  }

  function setImageScale(panelId: string, scale: number) {
    updatePanel(panelId, (panel) => {
      if (!panel.image) return panel;
      const geometry = cropGeometry(panel, scale);
      if (!geometry) return panel;
      return { ...panel, image: { ...panel.image, scale, offsetX: clampOffset(panel.image.offsetX, geometry.maxOffsetX), offsetY: clampOffset(panel.image.offsetY, geometry.maxOffsetY) } };
    });
  }

  function endPan() { pointerRef.current = null; setIsDragging(null); }

  function beginTextAdjust(event: React.PointerEvent<HTMLElement>, panel: ComicPanel, element: TextElement, mode: "move" | "resize" | "leader") {
    if (isPreview) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.closest(".panel-lettering-layer, .comic-panel")?.getBoundingClientRect();
    if (!bounds) return;
    textPointerRef.current = { id: event.pointerId, panelId: panel.id, textId: element.id, mode, startX: event.clientX, startY: event.clientY, width: bounds.width, height: bounds.height, origin: { ...element.position }, originLeader: { targetX: element.leader?.targetX ?? .72, targetY: element.leader?.targetY ?? .46 } };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedPanelId(panel.id);
    setSelectedTextElementId(element.id);
  }

  function moveTextAdjust(event: React.PointerEvent<HTMLElement>) {
    const pointer = textPointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const panel = selectedPage?.panels.find((candidate) => candidate.id === pointer.panelId);
    if (!panel) return;
    const dx = (event.clientX - pointer.startX) / pointer.width;
    const dy = (event.clientY - pointer.startY) / pointer.height;
    updateTextElement(pointer.panelId, pointer.textId, (element) => {
      if (pointer.mode === "leader") return {
        ...element,
        leader: {
          enabled: true,
          targetX: Math.min(1, Math.max(0, pointer.originLeader.targetX + dx)),
          targetY: Math.min(1, Math.max(0, pointer.originLeader.targetY + dy)),
          attach: "auto",
          endRatio: element.leader?.endRatio ?? .55,
          lineWidth: element.leader?.lineWidth ?? .0022,
        },
      };
      if (pointer.mode === "resize") return {
        ...element,
        autoSize: false,
        position: {
          ...element.position,
          width: Math.min((1 - panel.frame.x) / panel.frame.width - pointer.origin.x, Math.max(.12, pointer.origin.width + dx)),
          height: Math.min((1 - panel.frame.y) / panel.frame.height - pointer.origin.y, Math.max(.08, pointer.origin.height + dy)),
        },
      };
      const bounds = pagePlacementBounds(panel, pointer.origin);
      return {
        ...element,
        position: {
          ...element.position,
          x: Math.min(bounds.maxX, Math.max(bounds.minX, pointer.origin.x + dx)),
          y: Math.min(bounds.maxY, Math.max(bounds.minY, pointer.origin.y + dy)),
        },
      };
    });
  }

  function endTextAdjust() { textPointerRef.current = null; }

  function renderLettering(panel: ComicPanel, element: TextElement) {
    const panelWidth = panel.frame.width * project.project.pageSize.width;
    const panelHeight = panel.frame.height * project.project.pageSize.height;
    const layout = letteringLayout(element, panelWidth, panelHeight);
    const colors = resolveLetteringColors(element, project.letteringPalettes);
    const geometry = leaderGeometry(element);
    const linkedPair = linkedBubblePairs(panel.textElements).find((pair) => pair.to.id === element.id);
    const preset = element.presentationPreset ?? presentationForType(element.type);
    const isClassicInk = preset === "editorial-speech" || preset === "minimal-thought";
    const thoughtMarkers = preset === "minimal-thought" ? thoughtTrailGeometry(element, panelWidth, panelHeight) : [];
    const selected = !isPreview && element.id === selectedTextElementId;
    const objectStyle: CSSProperties & Record<string, string | number> = {
      left: `${element.position.x * 100}%`, top: `${element.position.y * 100}%`, width: `${element.position.width * 100}%`, height: `${element.position.height * 100}%`,
      color: colors.textColor, fontSize: `${element.style.fontSize * 100}cqmin`, fontWeight: letteringFontWeight(element),
      lineHeight: element.style.lineHeight ?? 1.28, letterSpacing: `${element.style.letterSpacing ?? .006}em`,
      paddingTop: `${element.style.paddingY ?? .68}em`, paddingBottom: `${element.style.paddingY ?? .68}em`, paddingRight: `${element.style.paddingX ?? .82}em`, paddingLeft: `${element.style.paddingX ?? .82}em`,
      textAlign: element.style.textAlign, opacity: element.style.opacity, background: "transparent", borderColor: colors.accentColor,
      "--lettering-fill": rgba(colors.fillColor, preset === "editorial-narration" ? 1 : colors.fillOpacity),
      "--lettering-border": colors.accentColor,
    };
    return <Fragment key={element.id}>
      {linkedPair && <svg className="lettering-leader linked-bubble-bridge" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        <line className="bridge-outline" x1={linkedPair.from.position.x + linkedPair.from.position.width / 2} y1={linkedPair.from.position.y + linkedPair.from.position.height / 2} x2={linkedPair.to.position.x + linkedPair.to.position.width / 2} y2={linkedPair.to.position.y + linkedPair.to.position.height / 2} style={{ stroke: colors.accentColor }} />
        <line className="bridge-fill" x1={linkedPair.from.position.x + linkedPair.from.position.width / 2} y1={linkedPair.from.position.y + linkedPair.from.position.height / 2} x2={linkedPair.to.position.x + linkedPair.to.position.width / 2} y2={linkedPair.to.position.y + linkedPair.to.position.height / 2} style={{ stroke: rgba(colors.fillColor, colors.fillOpacity) }} />
      </svg>}
      {geometry && preset === "editorial-speech" && <svg className="lettering-leader classic-ink-tail" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={`${geometry.accentStart.x},${geometry.accentStart.y} ${geometry.end.x},${geometry.end.y} ${geometry.accentEnd.x},${geometry.accentEnd.y}`} style={{ fill: rgba(colors.fillColor, colors.fillOpacity) }} />
        <polyline points={`${geometry.accentStart.x},${geometry.accentStart.y} ${geometry.end.x},${geometry.end.y} ${geometry.accentEnd.x},${geometry.accentEnd.y}`} style={{ fill: "none", stroke: colors.accentColor }} />
      </svg>}
      {thoughtMarkers.length > 0 && <svg className="lettering-leader classic-thought-trail" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {thoughtMarkers.map((marker, index) => <ellipse key={index} cx={marker.center.x} cy={marker.center.y} rx={marker.radius / panelWidth} ry={marker.radius / panelHeight} style={{ fill: rgba(colors.fillColor, colors.fillOpacity), stroke: colors.accentColor }} />)}
      </svg>}
      <div
        className={`lettering-object ${preset}`}
        style={objectStyle}
        tabIndex={isPreview ? -1 : 0}
        aria-label={`${element.type} text: ${element.text}`}
        onPointerDown={(event) => beginTextAdjust(event, panel, element, "move")}
        onPointerMove={moveTextAdjust}
        onPointerUp={endTextAdjust}
        onPointerCancel={endTextAdjust}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          const step = event.shiftKey ? .01 : .0025;
          const delta = event.key === "ArrowLeft" ? [-step, 0] : event.key === "ArrowRight" ? [step, 0] : event.key === "ArrowUp" ? [0, -step] : event.key === "ArrowDown" ? [0, step] : null;
          if (!delta) return;
          event.preventDefault();
          updateTextElement(panel.id, element.id, (current) => ({ ...current, position: nudgeTextPosition(current.position, delta[0], delta[1], pagePlacementBounds(panel, current.position)) }));
        }}
      >
        {isClassicInk && <svg className="lettering-balloon-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={preset === "minimal-thought" ? CLASSIC_THOUGHT_BALLOON_PATH : CLASSIC_SPEECH_BALLOON_PATH} style={{ fill: rgba(colors.fillColor, colors.fillOpacity), stroke: colors.accentColor }} />
        </svg>}
        <span className="lettering-copy">{layout.lines.map((line, index) => <span key={`${line}-${index}`}>{line || "\u00a0"}</span>)}</span>
      </div>
      {selected && <div className="lettering-editor-overlay" style={{ left: `${element.position.x * 100}%`, top: `${element.position.y * 100}%`, width: `${element.position.width * 100}%`, height: `${element.position.height * 100}%` }}>
        <button className="lettering-resize-handle" aria-label="Resize text object" onPointerDown={(event) => beginTextAdjust(event, panel, element, "resize")} onPointerMove={moveTextAdjust} onPointerUp={endTextAdjust} onPointerCancel={endTextAdjust} />
      </div>}
      {selected && element.leader?.enabled && (element.type === "speech" || element.type === "thought") && <button
        className="leader-target-handle"
        aria-label={element.type === "thought" ? "Move thought direction" : "Move speaker point"}
        title={element.type === "thought" ? "Drag toward the thinker" : "Drag toward the speaker’s mouth"}
        style={{ left: `${element.leader.targetX * 100}%`, top: `${element.leader.targetY * 100}%` }}
        onPointerDown={(event) => beginTextAdjust(event, panel, element, "leader")}
        onPointerMove={moveTextAdjust}
        onPointerUp={endTextAdjust}
        onPointerCancel={endTextAdjust}
      />}
    </Fragment>;
  }

  return (
    <main className={`app-shell ${isPreview ? "preview-mode" : ""}`}>
      <header className="topbar">
        <div className="brand"><span className="brand-mark">M</span><div><strong>MARKD</strong><small>COMIC MAKER</small></div></div>
        <div className="project-title"><span>PROJECT</span><strong>{project.project.title}</strong></div>
        <div className="toolbar-actions">
          <span className={`save-state ${saveState}`}>{saveState === "saving" ? "Saving…" : saveState === "error" ? "Save issue" : "Saved locally"}</span>
          <button className="button ghost" onClick={() => importInputRef.current?.click()}>Import JSON</button>
          <button className="button primary" onClick={() => selectedPage && exportPagePng(project, selectedPage, assetUrls).then(() => setMessage("PNG exported")).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Export failed"))}>Export PNG</button>
          <button className={`button publish ${publishState}`} disabled={publishState === "publishing" || saveState === "loading"} onClick={() => void publishComic()}>{publishState === "publishing" ? "Publishing…" : publishState === "published" ? "Published ✓" : publishState === "error" ? "Publish failed" : "Publish"}</button>
          <input ref={importInputRef} hidden type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }} />
        </div>
      </header>
      {publishState !== "idle" && <div className={`publish-notice ${publishState}`} role="status" aria-live="polite"><span>{publishState === "publishing" ? "●" : publishState === "published" ? "✓" : "!"}</span><div><strong>{publishState === "publishing" ? "Publishing comic" : publishState === "published" ? "Publication complete" : "Publication failed"}</strong><p>{publishNotice}</p>{publishedUrl && <a href={publishedUrl} target="_blank" rel="noreferrer">Open published comic ↗</a>}</div>{publishState !== "publishing" && <button type="button" aria-label="Dismiss publish message" onClick={() => setPublishState("idle")}>×</button>}</div>}

      <aside className="sidebar left-sidebar">
        <div className="sidebar-heading"><span>STORY</span><a href="/sample-story.json" download>Sample JSON</a></div>
        <div className="story-tree">
          {project.chapters.map((chapter) => <section key={chapter.id} className="chapter"><h2>{chapter.title}</h2>{chapter.pages.map((page) => <div key={page.id} className="page-group">
            <button className={`page-link ${page.id === selectedPage?.id ? "active" : ""}`} onClick={() => { setSelectedPageId(page.id); setSelectedPanelId(null); setSelectedTextElementId(null); }}><span>{page.kind === "cover" ? "CV" : String(storyPages.findIndex((storyPage) => storyPage.id === page.id) + 1).padStart(2, "0")}</span><div><strong>{page.title}</strong><small>{page.kind === "cover" ? "Comic cover" : `${page.panels.length} panels`}</small></div></button>
            {page.id === selectedPage?.id && <div className="panel-list">{page.panels.map((panel) => <button key={panel.id} className={panel.id === selectedPanelId ? "selected" : ""} onClick={() => { setSelectedPanelId(panel.id); setSelectedTextElementId(null); }}><span>Panel {panel.order}</span><i className={panel.image ? "complete" : "empty"}>{panel.image ? "Ready" : "No image"}</i></button>)}</div>}
          </div>)}</section>)}
        </div>
        <div className="asset-tray"><div className="tray-title"><span>ASSETS</span><small>{project.assets.length} images</small></div>{project.assets.length === 0 ? <p>Images you add to panels will appear here for reuse.</p> : <div className="asset-grid">{project.assets.map((asset) => <button key={asset.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/asset-id", asset.id)} title={`Drag ${asset.name} into a panel`}><img src={assetUrls[asset.id]} alt="" /><span>{asset.name}</span></button>)}</div>}</div>
      </aside>

      <section className="workspace">
        <div className="canvas-toolbar"><div><span className="eyebrow">PAGE {Math.max(1, pages.findIndex((page) => page.id === selectedPage?.id) + 1)} / {pages.length}</span><h1>{selectedPage?.title}</h1></div><div className="canvas-toolbar-actions"><div className="zoom-controls" aria-label="Page zoom"><button type="button" aria-label="Zoom out" title="Zoom out (Ctrl or Command + minus)" onClick={() => setPageZoom((current) => clampPageZoom(current - PAGE_ZOOM_STEP))}>−</button><button type="button" className="zoom-value" aria-label={`Reset zoom, currently ${Math.round(pageZoom * 100)} percent`} title="Reset zoom (Ctrl or Command + 0)" onClick={() => setPageZoom(1)}>{Math.round(pageZoom * 100)}%</button><button type="button" aria-label="Zoom in" title="Zoom in (Ctrl or Command + plus)" onClick={() => setPageZoom((current) => clampPageZoom(current + PAGE_ZOOM_STEP))}>+</button></div><button type="button" className="page-save-button" disabled={saveState === "loading"} title="Save this page and download an importable JSON with balloon and tail positions" onClick={() => void savePageJson()}>Save page JSON</button><button className={`preview-toggle ${isPreview ? "active" : ""}`} onClick={() => setIsPreview((current) => !current)}>{isPreview ? "Return to edit" : "Clean preview"}</button><div className="completion"><span>{filledPanels}/{selectedPage?.panels.length ?? 0} images</span><div><i style={{ width: `${selectedPage ? filledPanels / selectedPage.panels.length * 100 : 0}%` }} /></div></div></div></div>
        <div className="canvas-stage">
          <div className="canvas-viewport">{selectedPage && <div className="comic-page" style={{ aspectRatio: `${project.project.pageSize.width}/${project.project.pageSize.height}`, height: `min(${72 * pageZoom}vh, ${720 * pageZoom}px)`, backgroundColor: selectedPageTheme.paperColor }}>
            {selectedPage.panels.map((panel) => <article key={panel.id} className={`comic-panel ${!isPreview && panel.id === selectedPanelId ? "selected" : ""} ${isDragging === panel.id ? "dragging" : ""}`} style={{ left: `${panel.frame.x * 100}%`, top: `${panel.frame.y * 100}%`, width: `${panel.frame.width * 100}%`, height: `${panel.frame.height * 100}%`, borderColor: selectedPageTheme.panelBorderColor, backgroundColor: selectedPageTheme.emptyPanelColor }} onPointerDown={(event) => beginPan(event, panel)} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const assetId = event.dataTransfer.getData("text/asset-id"); if (assetId) assignExisting(panel.id, assetId); }} onClick={() => { if (!isPreview) { setSelectedPanelId(panel.id); setSelectedTextElementId(null); } }}>
              <div className="panel-visual">{panel.image && assetUrls[panel.image.assetId] ? <img src={assetUrls[panel.image.assetId]} alt="" draggable={false} style={imageStyle(panel)} onLoad={(event) => repairAssetDimensions(panel.image!.assetId, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} onError={() => setMessage("A JSON image source could not be loaded. Check its path or URL.")} /> : <div className="panel-placeholder"><span>{String(panel.order).padStart(2, "0")}</span><p>{panel.description}</p></div>}</div>
              {!isPreview && <b className="panel-number">{panel.order}</b>}
              {!isPreview && <label className="panel-image-action" title={panel.image ? "Choose a replacement image" : "Choose an image"} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>{panel.image ? "Replace image" : "Add image"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(panel.id, file); event.currentTarget.value = ""; }} /></label>}
            </article>)}
            {selectedPage.panels.map((panel) => <div key={`lettering-${panel.id}`} className="panel-lettering-layer" style={{ left: `${panel.frame.x * 100}%`, top: `${panel.frame.y * 100}%`, width: `${panel.frame.width * 100}%`, height: `${panel.frame.height * 100}%` }}>
              {panel.textElements.filter((element) => !element.hidden).map((element) => renderLettering(panel, element))}
            </div>)}
          </div>}</div>
        </div>
        <footer className="statusbar"><span><i />{message}</span><span>Hover a panel to add or replace · Ctrl/⌘ +/− to zoom</span></footer>
      </section>

      <aside className="sidebar right-sidebar">
        <div className="inspector-title"><span>INSPECTOR</span><small>{selectedTextElement ? selectedTextElement.type.toUpperCase() : selectedPanel ? `PANEL ${selectedPanel.order}` : "PAGE"}</small></div>
        {selectedPanel ? <div className="inspector-section">
          <span className="eyebrow">TEXT OBJECTS</span>
          <div className="add-text-row"><button onClick={() => addTextElement("speech")}>+ Speech</button><button onClick={() => addTextElement("thought")}>+ Thought</button><button onClick={() => addTextElement("narration")}>+ Narration</button></div>
          {selectedTextElement && <div className="text-inspector">
            <label>Type<select value={selectedTextElement.type} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => {
              const type = event.target.value as TextElementType;
              const defaults = defaultTextElement(type);
              const changed = { ...element, type, presentationPreset: defaults.presentationPreset, tone: defaults.tone, paletteId: defaults.paletteId, bubbleGroupId: type === "speech" ? element.bubbleGroupId : undefined, style: { ...defaults.style, fontSize: element.style.fontSize }, leader: { ...defaults.leader!, targetX: element.leader?.targetX ?? defaults.leader!.targetX, targetY: element.leader?.targetY ?? defaults.leader!.targetY } };
              return autoFitTextElement(applyPageConsistentFontSize(changed, selectedPanel, project.project.pageSize.width, project.project.pageSize.height, true), selectedPanel, project.project.pageSize.width, project.project.pageSize.height);
            })}><option value="speech">Speech</option><option value="thought">Thought</option><option value="narration">Narration</option><option value="caption">Caption</option><option value="sfx">Sound effect</option></select></label>
            <label>Text<textarea rows={4} value={selectedTextElement.text} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => element.autoSize === false ? ({ ...element, text: event.target.value }) : autoFitTextElement({ ...element, text: event.target.value }, selectedPanel, project.project.pageSize.width, project.project.pageSize.height))} /></label>
            <p className={`lettering-note ${selectedTextElement.text.trim().split(/\s+/).filter(Boolean).length > 25 ? "warning" : ""}`}>{selectedTextElement.text.trim().split(/\s+/).filter(Boolean).length} words · Keep one or two sentences per lettering object.</p>
            <label>Speaker (optional)<input value={selectedTextElement.speaker ?? ""} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, speaker: event.target.value || undefined }))} /></label>
            <span className="control-caption">Character voice</span><div className="palette-picker">{project.letteringPalettes.map((palette) => <button key={palette.id} className={selectedTextElement.paletteId === palette.id ? "active" : ""} onClick={() => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, paletteId: palette.id }))}><i style={{ background: palette.fillColor, color: palette.textColor }}><b style={{ background: palette.accentColor }} /></i><span>{palette.name}</span></button>)}</div>
            {suggestedPalette && suggestedPalette.id !== selectedTextElement.paletteId && <button className="palette-suggestion" onClick={() => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, paletteId: suggestedPalette.id }))}>Use {suggestedPalette.name} for this speaker</button>}
            {selectedTextElement.speaker?.trim() && !suggestedPalette && <button className="palette-suggestion" onClick={createPaletteForSelectedSpeaker}>Create linked palette for {selectedTextElement.speaker.trim()}</button>}
            <label className="range-label"><span>Text size</span><output>{Math.round(selectedLetteringLayout?.fontSize ?? 0)} px</output></label>
            <input className="range" type="range" min=".02" max=".15" step=".0025" value={selectedTextElement.style.fontSize} onChange={(event) => updateSelectedTextStyle({ fontSize: Number(event.target.value) })} />
            <label className="range-label"><span>Text weight</span><output>{selectedTextElement.style.fontWeight}</output></label><input className="range" type="range" min="400" max="700" step="10" value={selectedTextElement.style.fontWeight} onChange={(event) => updateSelectedTextStyle({ fontWeight: Number(event.target.value) })} />
            <label className="range-label"><span>Line height</span><output>{(selectedTextElement.style.lineHeight ?? 1.28).toFixed(2)}</output></label><input className="range" type="range" min=".9" max="1.8" step=".01" value={selectedTextElement.style.lineHeight ?? 1.28} onChange={(event) => updateSelectedTextStyle({ lineHeight: Number(event.target.value) })} />
            <label className="range-label"><span>Letter spacing</span><output>{(selectedTextElement.style.letterSpacing ?? .006).toFixed(3)}</output></label><input className="range" type="range" min="-.03" max=".12" step=".003" value={selectedTextElement.style.letterSpacing ?? .006} onChange={(event) => updateSelectedTextStyle({ letterSpacing: Number(event.target.value) })} />
            <div className="padding-controls"><label>Side padding<input type="number" min=".4" max="2" step=".05" value={selectedTextElement.style.paddingX ?? .82} onChange={(event) => updateSelectedTextStyle({ paddingX: Number(event.target.value) })} /></label><label>Top/bottom<input type="number" min=".3" max="1.5" step=".05" value={selectedTextElement.style.paddingY ?? .68} onChange={(event) => updateSelectedTextStyle({ paddingY: Number(event.target.value) })} /></label></div>
            <span className="control-caption">Alignment</span><div className="alignment-picker">{(["left", "center", "right"] as const).map((alignment) => <button key={alignment} className={selectedTextElement.style.textAlign === alignment ? "active" : ""} onClick={() => updateSelectedTextStyle({ textAlign: alignment }, false)}>{alignment}</button>)}</div>
            <span className="control-caption">Exact placement (%)</span><div className="geometry-controls">{(["x", "y", "width", "height"] as const).map((key) => <label key={key}>{key === "x" || key === "y" ? key.toUpperCase() : key[0].toUpperCase()}<input type="number" min={key === "x" || key === "y" ? "-500" : "8"} max="500" step=".25" value={(selectedTextElement.position[key] * 100).toFixed(2)} onChange={(event) => setSelectedGeometry(key, Number(event.target.value))} /></label>)}</div>
            <div className="nudge-controls"><span>Nudge</span><button aria-label="Nudge up" onClick={() => nudgeSelectedText(0, -.0025)}>↑</button><button aria-label="Nudge left" onClick={() => nudgeSelectedText(-.0025, 0)}>←</button><button aria-label="Nudge down" onClick={() => nudgeSelectedText(0, .0025)}>↓</button><button aria-label="Nudge right" onClick={() => nudgeSelectedText(.0025, 0)}>→</button><small>Arrow keys · Shift for 1%</small></div>
            <div className="fit-actions"><button onClick={() => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => autoFitTextElement({ ...element, autoSize: true }, selectedPanel, project.project.pageSize.width, project.project.pageSize.height))}>Fit text cleanly</button><button onClick={() => { setProject((current) => normalizeProjectFontSizes(current, true)); setMessage("Lettering size normalized across every page"); }}>Normalize every page</button></div>
            {(selectedTextElement.type === "speech" || selectedTextElement.type === "thought") && <>
              {selectedTextElement.type === "speech" && <div className="linked-bubble-actions"><button onClick={addLinkedBubble}>{selectedTextElement.bubbleGroupId ? "+ Add another bubble" : "+ Add linked bubble"}</button>{selectedTextElement.bubbleGroupId && <button onClick={detachSelectedBubble}>Detach bubble</button>}</div>}
              <label className="check-label"><input type="checkbox" checked={selectedTextElement.leader?.enabled ?? false} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, leader: { enabled: event.target.checked, targetX: element.leader?.targetX ?? .72, targetY: element.leader?.targetY ?? .46, attach: "auto", endRatio: element.leader?.endRatio ?? .55, lineWidth: element.leader?.lineWidth ?? .0022 } }))} /> {selectedTextElement.type === "thought" ? "Show thought trail" : "Show speech tail"}</label>
              {selectedTextElement.leader?.enabled && <div className="tail-controls"><p>Drag the gold point toward {selectedTextElement.type === "thought" ? "the thinker’s head" : "the speaker’s mouth"}. The published connection stops before the face.</p>{selectedTextElement.type === "speech" && <><label className="range-label"><span>Tail width</span><output>{Math.round((selectedTextElement.leader.lineWidth ?? .0022) / .0022 * 100)}%</output></label><input className="range" type="range" min=".0012" max=".005" step=".0002" value={selectedTextElement.leader.lineWidth ?? .0022} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, leader: { ...element.leader!, lineWidth: Number(event.target.value) } }))} /><label className="range-label"><span>Tail reach</span><output>{Math.round(selectedTextElement.leader.endRatio * 100)}%</output></label><input className="range" type="range" min=".2" max=".9" step=".01" value={selectedTextElement.leader.endRatio} onChange={(event) => updateTextElement(selectedPanel.id, selectedTextElement.id, (element) => ({ ...element, leader: { ...element.leader!, endRatio: Number(event.target.value) } }))} /></>}</div>}
            </>}
            {selectedWarnings.length > 0 && <div className="lettering-warnings"><strong>Composition check</strong>{selectedWarnings.map((warning) => <span key={warning}>{warning}</span>)}</div>}
            <details className="fine-tune"><summary>Fine tune linked colors</summary>{selectedPalette && <p className="linked-palette-note">Changes update every bubble using <strong>{selectedPalette.name}</strong>.</p>}<div className="color-row"><label>Backdrop<input type="color" value={selectedColors?.fillColor ?? selectedTextElement.style.fillColor} onChange={(event) => updateSelectedColor("fillColor", event.target.value)} /></label><label>Text<input type="color" value={selectedColors?.textColor ?? selectedTextElement.style.textColor} onChange={(event) => updateSelectedColor("textColor", event.target.value)} /></label></div><div className="color-row single"><label>Accent<input type="color" value={selectedColors?.accentColor ?? selectedTextElement.style.borderColor} onChange={(event) => updateSelectedColor("accentColor", event.target.value)} /></label></div><label className="range-label"><span>Backdrop strength</span><output>{Math.round((selectedColors?.fillOpacity ?? selectedTextElement.style.fillOpacity) * 100)}%</output></label><input className="range" type="range" min=".35" max="1" step=".01" value={selectedColors?.fillOpacity ?? selectedTextElement.style.fillOpacity} onChange={(event) => updateSelectedColor("fillOpacity", Number(event.target.value))} /></details>
            <button className="delete-text" onClick={removeSelectedTextElement}>Remove text object</button>
          </div>}
          <div className="inspector-divider" />
          <span className="eyebrow">VISUAL INTENT</span><h3>{selectedPanel.shotType || "Panel"}</h3><p>{selectedPanel.description}</p>
          {selectedPanel.image ? <><div className="crop-callout"><strong>Position image</strong><span>Drag directly inside the cropped panel.</span></div><label className="range-label"><span>Image scale</span><output>{selectedPanel.image.scale.toFixed(2)}×</output></label><input className="range" type="range" min="1" max="3" step="0.05" value={selectedPanel.image.scale} onChange={(event) => setImageScale(selectedPanel.id, Number(event.target.value))} /><button className="text-button" onClick={() => updatePanel(selectedPanel.id, (panel) => panel.image ? ({ ...panel, image: { ...panel.image, scale: 1, offsetX: 0, offsetY: 0 } }) : panel)}>Reset crop</button><label className="replace-button">Replace image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void addImage(selectedPanel.id, file); }} /></label></> : <div className="empty-inspector"><span>+</span><strong>No image assigned</strong><p>Add one directly on the page or drag from Assets.</p></div>}
        </div> : <div className="inspector-section"><span className="eyebrow">PAGE THEME</span><h3>{selectedPageTheme.name}</h3><div className="page-theme-picker">{pageThemes.map((theme) => <button key={theme.id} className={selectedPageTheme.id === theme.id ? "active" : ""} onClick={() => selectedPage && updatePage(selectedPage.id, (page) => ({ ...page, themeId: theme.id }))}><i style={{ background: theme.paperColor, borderColor: theme.panelBorderColor }}><b style={{ background: theme.emptyPanelColor }} /></i><span><strong>{theme.name}</strong><small>{theme.description}</small></span></button>)}</div><div className="inspector-divider" /><span className="eyebrow">LAYOUT</span><h3>{selectedPage?.panels.length ?? 0}-panel page</h3><label className="select-label">Preset<select value={selectedPage?.layoutId} onChange={(event) => changeLayout(event.target.value)}>{layoutPresets.filter((layout) => layout.slots.length === selectedPage?.panels.length).map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}</select></label><div className="layout-miniatures">{layoutPresets.map((layout) => <div key={layout.id} className={layout.id === selectedPage?.layoutId ? "active" : ""} title={layout.name}>{layout.slots.map((slot, index) => <i key={index} style={{ left: `${slot.x * 100}%`, top: `${slot.y * 100}%`, width: `${slot.width * 100}%`, height: `${slot.height * 100}%` }} />)}<span>{layout.slots.length}</span></div>)}</div></div>}
      </aside>
    </main>
  );
}
