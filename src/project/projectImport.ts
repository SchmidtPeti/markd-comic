import { assignLayout, layoutPresets, presetForCount } from "../layouts/layoutPresets";
import { presentationForType, toneForType } from "../editor/letteringModel";
import { defaultLetteringPalettes, mergeLetteringPalettes } from "./letteringPalettes";
import type { ComicAsset, ComicProject, ImageTransform, LetteringPalette, LetteringPresentation, LetteringTone, PageThemeId, TextElement, TextElementType, TextLeader } from "./types";

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback = ""): string => typeof value === "string" ? value : fallback;
const localizedStrings = (value: unknown): Record<string, string> | undefined => {
  if (!isObject(value)) return undefined;
  const entries = Object.entries(value).filter((entry): entry is [string, string] => /^[a-z]{2}(?:-[A-Z]{2})?$/.test(entry[0]) && typeof entry[1] === "string" && entry[1].trim().length > 0);
  return entries.length ? Object.fromEntries(entries) : undefined;
};
const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const types: TextElementType[] = ["speech", "thought", "narration", "caption", "sfx"];
const presentations: LetteringPresentation[] = ["editorial-speech", "minimal-thought", "editorial-narration"];
const tones: LetteringTone[] = ["dark", "light", "warm"];
const pageThemeIds: PageThemeId[] = ["paper", "charcoal", "midnight"];
const imageSource = (value: JsonObject): string | undefined => {
  const source = value.source ?? value.src ?? value.url ?? value.dataUrl;
  return typeof source === "string" && source.trim() ? source.trim() : undefined;
};

function parseLetteringPalettes(value: unknown): LetteringPalette[] {
  if (!Array.isArray(value)) return mergeLetteringPalettes(undefined);
  const neutral = defaultLetteringPalettes[0];
  const parsed = value.filter(isObject).map((palette, index) => ({
    id: text(palette.id, `palette-${index + 1}`),
    name: text(palette.name, `Palette ${index + 1}`),
    fillColor: text(palette.fillColor, neutral.fillColor),
    fillOpacity: number(palette.fillOpacity, neutral.fillOpacity, .2, 1),
    textColor: text(palette.textColor, neutral.textColor),
    accentColor: text(palette.accentColor, neutral.accentColor),
  }));
  return mergeLetteringPalettes(parsed);
}

function parseImageTransform(value: unknown, panelId: string, assets: ComicAsset[]): ImageTransform | undefined {
  if (typeof value === "string") value = { source: value };
  if (!isObject(value)) return undefined;
  let assetId = text(value.assetId);
  const source = imageSource(value);
  if (!assetId && source) assetId = text(value.id, `${panelId}-image`);
  if (!assetId) return undefined;
  if (source && !assets.some((asset) => asset.id === assetId)) assets.push({
    id: assetId,
    name: text(value.name, source.split(/[\\/]/).pop() || `${panelId}-image`),
    mimeType: text(value.mimeType, "image/*"),
    width: number(value.width, 1, 1, 100000),
    height: number(value.height, 1, 1, 100000),
    source,
  });
  return {
    assetId,
    scale: number(value.scale, 1, 1, 5),
    offsetX: number(value.offsetX, 0, -2, 2),
    offsetY: number(value.offsetY, 0, -2, 2),
    rotation: number(value.rotation, 0, -360, 360),
    fitMode: value.fitMode === "contain" ? "contain" : "cover",
  };
}

export function defaultTextElement(type: TextElementType, index = 0): Omit<TextElement, "id" | "text"> {
  const isNarration = type === "narration" || type === "caption";
  return {
    type,
    presentationPreset: presentationForType(type),
    tone: toneForType(type),
    paletteId: isNarration ? "narrator" : "neutral",
    position: { x: .06, y: Math.min(.72, .06 + index * .14), width: isNarration ? .58 : .48, height: isNarration ? .14 : .2 },
    style: {
      fillColor: isNarration ? "#e7ca91" : "#f3ead8",
      fillOpacity: 1,
      textColor: isNarration ? "#21180e" : "#171713",
      borderColor: isNarration ? "#755022" : "#171713",
      borderWidth: 0,
      fontSize: isNarration ? .055 : .07,
      fontSizeMode: "page-consistent",
      fontWeight: 700,
      textAlign: isNarration ? "left" : "center",
      opacity: 1,
      lineHeight: 1.2,
      letterSpacing: .004,
      paddingX: isNarration ? .72 : type === "thought" ? 1.05 : .64,
      paddingY: isNarration ? .42 : .5,
    },
    leader: { enabled: type === "speech" || type === "thought", targetX: .72, targetY: .46, attach: "auto", endRatio: .55, lineWidth: .0022 },
    autoSize: true,
  };
}

function legacyLeader(position: TextElement["position"], tail: TextElement["tail"], fallback: TextLeader): TextLeader {
  if (!tail) return fallback;
  return {
    enabled: tail.enabled,
    targetX: number(position.x + tail.targetX * position.width, fallback.targetX, 0, 1),
    targetY: number(position.y + tail.targetY * position.height, fallback.targetY, 0, 1),
    attach: "auto",
    endRatio: .55,
    lineWidth: fallback.lineWidth,
  };
}

export function migrateStoredTextElement(element: TextElement, index = 0, palettes: LetteringPalette[] = defaultLetteringPalettes): TextElement {
  const defaults = defaultTextElement(element.type, index);
  return {
    ...element,
    presentationPreset: presentations.includes(element.presentationPreset as LetteringPresentation) ? element.presentationPreset : defaults.presentationPreset,
    tone: tones.includes(element.tone as LetteringTone) ? element.tone : defaults.tone,
    paletteId: element.paletteId && palettes.some((palette) => palette.id === element.paletteId) ? element.paletteId : undefined,
    leader: element.leader ? { ...defaults.leader!, ...element.leader, attach: "auto" } : legacyLeader(element.position, element.tail, defaults.leader!),
    tail: undefined,
  };
}

function parseTextElement(element: JsonObject, elementIndex: number): TextElement {
  const type = types.includes(element.type as TextElementType) ? element.type as TextElementType : "caption";
  const defaults = defaultTextElement(type, elementIndex);
  const position = isObject(element.position) ? element.position : {};
  const style = isObject(element.style) ? element.style : {};
  const tail = isObject(element.tail) ? element.tail : {};
  const leader = isObject(element.leader) ? element.leader : {};
  const x = number(position.x, defaults.position.x, -10, 10);
  const y = number(position.y, defaults.position.y, -10, 10);
  const parsedPosition = {
    x,
    y,
    width: number(position.width, defaults.position.width, .12, 10),
    height: number(position.height, defaults.position.height, .08, 10),
  };
  const parsedTail = {
    enabled: typeof tail.enabled === "boolean" ? tail.enabled : defaults.leader!.enabled,
    targetX: number(tail.targetX, .5, -1, 2),
    targetY: number(tail.targetY, 1.28, .96, 2),
  };
  const parsedLeader: TextLeader = Object.keys(leader).length ? {
    enabled: typeof leader.enabled === "boolean" ? leader.enabled : defaults.leader!.enabled,
    targetX: number(leader.targetX, defaults.leader!.targetX, 0, 1),
    targetY: number(leader.targetY, defaults.leader!.targetY, 0, 1),
    attach: "auto",
    endRatio: number(leader.endRatio, .55, .2, .9),
    lineWidth: number(leader.lineWidth, defaults.leader!.lineWidth ?? .0022, .0008, .01),
  } : legacyLeader(parsedPosition, parsedTail, defaults.leader!);
  return {
    id: text(element.id, `text-${elementIndex + 1}`),
    type,
    text: text(element.text),
    translations: localizedStrings(element.translations),
    speaker: typeof element.speaker === "string" ? element.speaker : undefined,
    paletteId: typeof element.paletteId === "string" ? element.paletteId : undefined,
    bubbleGroupId: typeof element.bubbleGroupId === "string" ? element.bubbleGroupId : undefined,
    presentationPreset: presentations.includes(element.presentationPreset as LetteringPresentation) ? element.presentationPreset as LetteringPresentation : defaults.presentationPreset,
    tone: tones.includes(element.tone as LetteringTone) ? element.tone as LetteringTone : defaults.tone,
    position: parsedPosition,
    style: {
      fillColor: text(style.fillColor, defaults.style.fillColor),
      fillOpacity: number(style.fillOpacity, defaults.style.fillOpacity, 0, 1),
      textColor: text(style.textColor, defaults.style.textColor),
      borderColor: text(style.borderColor, defaults.style.borderColor),
      borderWidth: number(style.borderWidth, defaults.style.borderWidth, 0, .04),
      fontSize: number(style.fontSize, defaults.style.fontSize, .02, .25),
      fontSizeMode: style.fontSizeMode === "page-consistent" || style.fontSizeMode === "custom" ? style.fontSizeMode : undefined,
      fontWeight: number(style.fontWeight, defaults.style.fontWeight, 300, 900),
      textAlign: (["left", "center", "right"] as const).includes(style.textAlign as TextElement["style"]["textAlign"]) ? style.textAlign as TextElement["style"]["textAlign"] : defaults.style.textAlign,
      opacity: number(style.opacity, defaults.style.opacity, .1, 1),
      lineHeight: number(style.lineHeight, defaults.style.lineHeight!, .9, 1.8),
      letterSpacing: number(style.letterSpacing, defaults.style.letterSpacing!, -.03, .12),
      paddingX: number(style.paddingX, defaults.style.paddingX!, .4, 2),
      paddingY: number(style.paddingY, defaults.style.paddingY!, .3, 1.5),
    },
    leader: parsedLeader,
    autoSize: element.autoSize !== false,
    hidden: element.hidden === true,
  };
}

export function importStoryJson(raw: unknown): ComicProject {
  if (!isObject(raw)) throw new Error("The file must contain a JSON object.");
  if (raw.schemaVersion !== "1.0") throw new Error("Unsupported schemaVersion. This editor accepts version 1.0.");
  if (!Array.isArray(raw.chapters) || raw.chapters.length === 0) throw new Error("Add at least one chapter to the chapters array.");
  const projectData = isObject(raw.project) ? raw.project : {};
  const letteringPalettes = parseLetteringPalettes(raw.letteringPalettes);
  const assets: ComicAsset[] = Array.isArray(raw.assets) ? raw.assets.filter(isObject).map((asset, index) => ({
    id: text(asset.id, `asset-${index + 1}`),
    name: text(asset.name, `Image ${index + 1}`),
    mimeType: text(asset.mimeType, "image/*"),
    width: number(asset.width, 1, 1, 100000),
    height: number(asset.height, 1, 1, 100000),
    source: imageSource(asset),
  })) : [];
  const chapters = raw.chapters.map((chapterValue, chapterIndex) => {
    if (!isObject(chapterValue)) throw new Error(`Chapter ${chapterIndex + 1} must be an object.`);
    if (!Array.isArray(chapterValue.pages) || chapterValue.pages.length === 0) throw new Error(`Chapter ${chapterIndex + 1} needs at least one page.`);
    return {
      id: text(chapterValue.id, `chapter-${chapterIndex + 1}`), title: text(chapterValue.title, `Chapter ${chapterIndex + 1}`),
      pages: chapterValue.pages.map((pageValue, pageIndex) => {
        if (!isObject(pageValue) || !Array.isArray(pageValue.panels) || pageValue.panels.length === 0) throw new Error(`Page ${pageIndex + 1} needs a panels array.`);
        if (pageValue.panels.length > 6) throw new Error(`Page ${pageIndex + 1} has ${pageValue.panels.length} panels. Milestone 1 supports up to 6 per page.`);
        const requested = layoutPresets.find((layout) => layout.id === pageValue.layoutId);
        const layout = requested?.slots.length === pageValue.panels.length ? requested : presetForCount(pageValue.panels.length);
        const panels = pageValue.panels.map((panelValue, panelIndex) => {
          if (!isObject(panelValue)) throw new Error(`Panel ${panelIndex + 1} on page ${pageIndex + 1} must be an object.`);
          const panelId = text(panelValue.id, `page-${pageIndex + 1}-panel-${panelIndex + 1}`);
          const textElements = Array.isArray(panelValue.textElements) ? panelValue.textElements.filter(isObject).map(parseTextElement) : [];
          const image = parseImageTransform(panelValue.image, panelId, assets);
          return {
            id: panelId,
            order: typeof panelValue.order === "number" ? panelValue.order : panelIndex + 1,
            description: text(panelValue.description, "Empty panel"),
            shotType: typeof panelValue.shotType === "string" ? panelValue.shotType : undefined,
            image,
            textElements,
            borderColor: typeof panelValue.borderColor === "string" ? panelValue.borderColor : undefined,
            borderWidth: typeof panelValue.borderWidth === "number" ? number(panelValue.borderWidth, .004, .001, .02) : undefined,
            imageTreatment: panelValue.imageTreatment === "memory" ? "memory" as const : undefined,
          };
        });
        const kind = pageValue.kind === "cover" || pageValue.type === "cover" || pageValue.isCover === true ? "cover" as const : "story" as const;
        return { id: text(pageValue.id, `page-${pageIndex + 1}`), title: text(pageValue.title, kind === "cover" ? "Cover" : `Page ${pageIndex + 1}`), titleTranslations: localizedStrings(pageValue.titleTranslations), kind, layoutId: layout.id, themeId: pageThemeIds.includes(pageValue.themeId as PageThemeId) ? pageValue.themeId as PageThemeId : "paper", panels: assignLayout(panels, layout) };
      }),
    };
  });
  const defaultPageSize = isObject(projectData.defaultPageSize) ? projectData.defaultPageSize : {};
  return { schemaVersion: "1.0", project: { id: text(projectData.id, `project-${Date.now()}`), title: text(projectData.title, "Untitled Comic"), titleTranslations: localizedStrings(projectData.titleTranslations), author: text(projectData.author), readingDirection: projectData.readingDirection === "rtl" ? "rtl" : "ltr", pageSize: { width: typeof defaultPageSize.width === "number" ? defaultPageSize.width : 1600, height: typeof defaultPageSize.height === "number" ? defaultPageSize.height : 2400 } }, assets, letteringPalettes, chapters, updatedAt: new Date().toISOString() };
}
