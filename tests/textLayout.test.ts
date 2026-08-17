import { describe, expect, it } from "vitest";
import { autoArrangePanelText, autoFitTextElement, normalizeProjectFontSizes } from "../src/editor/textLayout";
import { importStoryJson } from "../src/project/projectImport";

function panelWith(text: string) {
  const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{ type: "speech", text }] }] }] }] });
  return { project, panel: project.chapters[0].pages[0].panels[0] };
}

describe("comic text layout", () => {
  it("fits balloons inside their panel with readable proportions", () => {
    const { project, panel } = panelWith("A short but properly balanced line of comic dialogue.");
    const fitted = autoFitTextElement(panel.textElements[0], panel, project.project.pageSize.width, project.project.pageSize.height);
    expect(fitted.position.width).toBeGreaterThanOrEqual(.12);
    expect(fitted.position.height).toBeGreaterThanOrEqual(.08);
    expect(fitted.position.x + fitted.position.width).toBeLessThanOrEqual(1);
    expect(fitted.position.y + fitted.position.height).toBeLessThanOrEqual(1);
  });

  it("places panel text in reading order with safe margins", () => {
    const { project, panel } = panelWith("First balloon.");
    panel.textElements.push({ ...panel.textElements[0], id: "second", text: "Second balloon." });
    const arranged = autoArrangePanelText(panel, project.project.pageSize.width, project.project.pageSize.height, "ltr");
    expect(arranged.textElements[0].position.x).toBeCloseTo(.035);
    expect(arranged.textElements[1].position.y).toBeGreaterThan(arranged.textElements[0].position.y);
  });

  it("normalizes dialogue to one rendered size across differently shaped panels", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-3", panels: [
      { textElements: [{ type: "speech", text: "Wide", style: { fontSize: .04 } }] },
      { textElements: [{ type: "speech", text: "Narrow", style: { fontSize: .11 } }] },
      {},
    ] }] }] });
    const normalized = normalizeProjectFontSizes(project);
    const { width, height } = normalized.project.pageSize;
    const rendered = normalized.chapters[0].pages[0].panels.slice(0, 2).map((panel) => panel.textElements[0].style.fontSize * Math.min(panel.frame.width * width, panel.frame.height * height));
    expect(rendered[0]).toBeCloseTo(32, 4);
    expect(rendered[1]).toBeCloseTo(32, 4);
    expect(normalized.chapters[0].pages[0].panels[0].textElements[0].style.fontSizeMode).toBe("page-consistent");
    expect(normalized.chapters[0].pages[0].panels[0].textElements[0].style.fontWeight).toBe(700);
  });

  it("preserves a manually customized size unless normalization is forced", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{ type: "speech", text: "Custom", style: { fontSize: .12, fontSizeMode: "custom" } }] }] }] }] });
    expect(normalizeProjectFontSizes(project).chapters[0].pages[0].panels[0].textElements[0].style.fontSize).toBe(.12);
    expect(normalizeProjectFontSizes(project, true).chapters[0].pages[0].panels[0].textElements[0].style.fontSize).not.toBe(.12);
  });
});
