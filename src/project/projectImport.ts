import { assignLayout, layoutPresets, presetForCount } from "../layouts/layoutPresets";
import type { ComicProject, TextElement } from "./types";

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, fallback = ""): string => typeof value === "string" ? value : fallback;

export function importStoryJson(raw: unknown): ComicProject {
  if (!isObject(raw)) throw new Error("The file must contain a JSON object.");
  if (raw.schemaVersion !== "1.0") throw new Error("Unsupported schemaVersion. This editor accepts version 1.0.");
  if (!Array.isArray(raw.chapters) || raw.chapters.length === 0) throw new Error("Add at least one chapter to the chapters array.");
  const projectData = isObject(raw.project) ? raw.project : {};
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
          const textElements = Array.isArray(panelValue.textElements) ? panelValue.textElements.filter(isObject).map((element, elementIndex): TextElement => ({
            id: text(element.id, `text-${elementIndex + 1}`),
            type: (["speech", "thought", "narration", "caption", "sfx"] as const).includes(element.type as TextElement["type"]) ? element.type as TextElement["type"] : "caption",
            text: text(element.text), speaker: typeof element.speaker === "string" ? element.speaker : undefined,
          })) : [];
          return { id: text(panelValue.id, `page-${pageIndex + 1}-panel-${panelIndex + 1}`), order: typeof panelValue.order === "number" ? panelValue.order : panelIndex + 1, description: text(panelValue.description, "Empty panel"), shotType: typeof panelValue.shotType === "string" ? panelValue.shotType : undefined, textElements };
        });
        return { id: text(pageValue.id, `page-${pageIndex + 1}`), title: text(pageValue.title, `Page ${pageIndex + 1}`), layoutId: layout.id, panels: assignLayout(panels, layout) };
      }),
    };
  });
  const defaultPageSize = isObject(projectData.defaultPageSize) ? projectData.defaultPageSize : {};
  return { schemaVersion: "1.0", project: { id: text(projectData.id, `project-${Date.now()}`), title: text(projectData.title, "Untitled Comic"), author: text(projectData.author), readingDirection: projectData.readingDirection === "rtl" ? "rtl" : "ltr", pageSize: { width: typeof defaultPageSize.width === "number" ? defaultPageSize.width : 1600, height: typeof defaultPageSize.height === "number" ? defaultPageSize.height : 2400 } }, assets: [], chapters, updatedAt: new Date().toISOString() };
}
