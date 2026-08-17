import { autoSizeForText, LETTERING_SAFE_MARGIN } from "./letteringModel";
import type { ComicPanel, ComicProject, TextElement } from "../project/types";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const PAGE_FONT_RATIO = .02;

export function pageConsistentFontSize(_element: TextElement, panel: ComicPanel, pageWidth: number, pageHeight: number): number {
  const panelUnit = Math.min(panel.frame.width * pageWidth, panel.frame.height * pageHeight);
  return clamp(pageWidth * PAGE_FONT_RATIO / Math.max(1, panelUnit), .02, .15);
}

export function applyPageConsistentFontSize(element: TextElement, panel: ComicPanel, pageWidth: number, pageHeight: number, force = false): TextElement {
  if (!force && element.style.fontSizeMode === "custom") return element;
  return { ...element, style: { ...element.style, fontSize: pageConsistentFontSize(element, panel, pageWidth, pageHeight), fontSizeMode: "page-consistent" } };
}

export function autoFitTextElement(element: TextElement, panel: ComicPanel, pageWidth: number, pageHeight: number): TextElement {
  const panelWidth = panel.frame.width * pageWidth;
  const panelHeight = panel.frame.height * pageHeight;
  const fitted = autoSizeForText(element, panelWidth, panelHeight);
  const width = clamp(fitted.width / panelWidth, .12, .82);
  const height = clamp(fitted.height / panelHeight, .08, .58);
  return {
    ...element,
    autoSize: true,
    position: {
      x: clamp(element.position.x, -panel.frame.x / panel.frame.width, (1 - panel.frame.x) / panel.frame.width - width),
      y: clamp(element.position.y, -panel.frame.y / panel.frame.height, (1 - panel.frame.y) / panel.frame.height - height),
      width,
      height,
    },
  };
}

/** Kept for imported projects and tests. The editor no longer invokes automatic placement. */
export function autoArrangePanelText(panel: ComicPanel, pageWidth: number, pageHeight: number, direction: "ltr" | "rtl"): ComicPanel {
  let cursorY = LETTERING_SAFE_MARGIN;
  const fitted = panel.textElements.map((element) => autoFitTextElement(element, panel, pageWidth, pageHeight));
  return {
    ...panel,
    textElements: fitted.map((element) => {
      const x = direction === "rtl" ? 1 - LETTERING_SAFE_MARGIN - element.position.width : LETTERING_SAFE_MARGIN;
      const y = Math.min(1 - LETTERING_SAFE_MARGIN - element.position.height, cursorY);
      cursorY = y + element.position.height + .025;
      return { ...element, position: { ...element.position, x, y } };
    }),
  };
}

export function autoFitProjectText(project: ComicProject): ComicProject {
  const { width, height } = project.project.pageSize;
  return {
    ...project,
    chapters: project.chapters.map((chapter) => ({
      ...chapter,
      pages: chapter.pages.map((page) => ({
        ...page,
        panels: page.panels.map((panel) => ({
          ...panel,
          textElements: panel.textElements.map((element) => element.autoSize === false ? element : autoFitTextElement(element, panel, width, height)),
        })),
      })),
    })),
  };
}

export function normalizeProjectFontSizes(project: ComicProject, force = false): ComicProject {
  const { width, height } = project.project.pageSize;
  return {
    ...project,
    chapters: project.chapters.map((chapter) => ({
      ...chapter,
      pages: chapter.pages.map((page) => ({
        ...page,
        panels: page.panels.map((panel) => ({
          ...panel,
          textElements: panel.textElements.map((element) => {
            if (element.style.fontSizeMode === "custom" && !force) return element;
            const normalized = applyPageConsistentFontSize(element, panel, width, height, true);
            return { ...normalized, style: { ...normalized.style, fontWeight: 700 } };
          }),
        })),
      })),
    })),
  };
}
