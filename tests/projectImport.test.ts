import { describe, expect, it } from "vitest";
import { importStoryJson } from "../src/project/projectImport";

describe("story JSON import", () => {
  it("creates stable defaults and panel frames", () => {
    const project = importStoryJson({ schemaVersion: "1.0", project: { title: "Test" }, chapters: [{ title: "One", pages: [{ panels: [{ description: "A" }, { description: "B" }] }] }] });
    expect(project.project.pageSize).toEqual({ width: 1600, height: 2400 });
    expect(project.chapters[0].pages[0].panels).toHaveLength(2);
    expect(project.chapters[0].pages[0].panels[0].frame.width).toBeGreaterThan(0);
  });

  it("returns a readable error for an unsupported version", () => {
    expect(() => importStoryJson({ schemaVersion: "2.0", chapters: [] })).toThrow("accepts version 1.0");
  });

  it("rejects pages beyond the milestone limit", () => {
    expect(() => importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: Array.from({ length: 7 }, () => ({})) }] }] })).toThrow("supports up to 6");
  });
});
