import { autoSizeForText, LETTERING_SAFE_MARGIN } from "./letteringModel";
import type { ComicPanel, ComicProject, TextElement } from "../project/types";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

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
      x: clamp(element.position.x, 0, 1 - width),
      y: clamp(element.position.y, 0, 1 - height),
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
