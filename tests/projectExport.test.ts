import { describe, expect, it } from "vitest";
import { pageJsonFilename, serializeProjectJson } from "../src/project/projectExport";
import { importStoryJson } from "../src/project/projectImport";

describe("project JSON snapshots", () => {
  it("preserves exact balloon and tail placement for re-import", () => {
    const project = importStoryJson({ schemaVersion: "1.0", project: { title: "Markd" }, chapters: [{ pages: [{ id: "page-1", title: "Northern Road", panels: [{ textElements: [{
      id: "speech-1",
      type: "speech",
      text: "Your horse dislikes you.",
      position: { x: .045, y: .055, width: .44, height: .24 },
      leader: { enabled: true, targetX: .58375, targetY: .2675, attach: "auto", endRatio: .61, lineWidth: .0034 },
    }] }] }] }] });
    const saved = JSON.parse(serializeProjectJson(project, "2026-08-17T18:00:00.000Z"));
    const element = saved.chapters[0].pages[0].panels[0].textElements[0];
    expect(element.position).toEqual({ x: .045, y: .055, width: .44, height: .24 });
    expect(element.leader).toEqual({ enabled: true, targetX: .58375, targetY: .2675, attach: "auto", endRatio: .61, lineWidth: .0034 });
    expect(saved.updatedAt).toBe("2026-08-17T18:00:00.000Z");
  });

  it("creates a page-specific filename for the importable project snapshot", () => {
    const project = importStoryJson({ schemaVersion: "1.0", project: { title: "Markd: The Northern Road" }, chapters: [{ pages: [{ id: "page-1", title: "Page 1", panels: [{}] }] }] });
    expect(pageJsonFilename(project, project.chapters[0].pages[0], 1)).toBe("markd-the-northern-road-page-01.json");
  });
});
