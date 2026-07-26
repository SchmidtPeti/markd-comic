import { describe, expect, it } from "vitest";
import { autoArrangePanelText, autoFitTextElement } from "../src/editor/textLayout";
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
});
