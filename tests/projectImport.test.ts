import { describe, expect, it } from "vitest";
import { importStoryJson } from "../src/project/projectImport";

describe("story JSON import", () => {
  it("creates stable defaults and panel frames", () => {
    const project = importStoryJson({ schemaVersion: "1.0", project: { title: "Test" }, chapters: [{ title: "One", pages: [{ panels: [{ description: "A" }, { description: "B" }] }] }] });
    expect(project.project.pageSize).toEqual({ width: 1600, height: 2400 });
    expect(project.chapters[0].pages[0].panels).toHaveLength(2);
    expect(project.chapters[0].pages[0].panels[0].frame.width).toBeGreaterThan(0);
    expect(project.letteringPalettes.map((palette) => palette.id)).toEqual(["neutral", "lucen", "seris", "narrator"]);
  });

  it("returns a readable error for an unsupported version", () => {
    expect(() => importStoryJson({ schemaVersion: "2.0", chapters: [] })).toThrow("accepts version 1.0");
  });

  it("rejects pages beyond the milestone limit", () => {
    expect(() => importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: Array.from({ length: 7 }, () => ({})) }] }] })).toThrow("supports up to 6");
  });

  it("uses the requested split-focus layout", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-4-split-focus", panels: [{}, {}, {}, {}] }] }] });
    const page = project.chapters[0].pages[0];
    expect(page.layoutId).toBe("layout-4-split-focus");
    expect(page.panels[1].frame.width).toBeCloseTo(.41952, 5);
    expect(page.panels[2].frame.width).toBeCloseTo(.49248, 5);
  });

  it("imports the asymmetric five-panel claustrophobic dialogue layout", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-5-claustrophobic-dialogue", panels: [{}, {}, {}, {}, {}] }] }] });
    const page = project.chapters[0].pages[0];
    expect(page.layoutId).toBe("layout-5-claustrophobic-dialogue");
    expect(page.panels[0].frame.width).toBeCloseTo(.93, 5);
    expect(page.panels[1].frame.width).toBeCloseTo(.5472, 5);
    expect(page.panels[2].frame.width).toBeCloseTo(.3648, 5);
    expect(page.panels[3].frame.width).toBeCloseTo(.3648, 5);
    expect(page.panels[4].frame.width).toBeCloseTo(.5472, 5);
  });

  it("imports the Page 04 reveal hierarchy", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-5-page-04-reveal", panels: [{}, {}, {}, {}, {}] }] }] });
    const frames = project.chapters[0].pages[0].panels.map((panel) => panel.frame);
    expect(project.chapters[0].pages[0].layoutId).toBe("layout-5-page-04-reveal");
    expect(frames[1].width / (frames[1].width + frames[2].width)).toBeCloseTo(.6, 5);
    expect(frames[3].height).toBeGreaterThan(frames[0].height);
    expect(frames[4].width).toBeCloseTo(.93, 5);
  });

  it("imports the Page 05 impact hierarchy", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-5-page-05-impact", panels: [{}, {}, {}, {}, {}] }] }] });
    const frames = project.chapters[0].pages[0].panels.map((panel) => panel.frame);
    expect(project.chapters[0].pages[0].layoutId).toBe("layout-5-page-05-impact");
    expect(frames[1].width / (frames[1].width + frames[2].width)).toBeCloseTo(.35, 5);
    expect(frames[3].width / (frames[3].width + frames[4].width)).toBeCloseTo(.6, 5);
    expect(frames[0].height).toBeGreaterThan(frames[1].height);
  });

  it("imports a full-bleed cover as a distinct page kind", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ kind: "cover", layoutId: "layout-cover", panels: [{}] }] }] });
    const page = project.chapters[0].pages[0];
    expect(page.kind).toBe("cover");
    expect(page.layoutId).toBe("layout-cover");
    expect(page.panels[0].frame).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("imports the Page 05 formation layout and conservative crop", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ layoutId: "layout-5-page-05-formation", panels: [{}, {}, { image: { source: "/formation.png", fitMode: "contain" } }, {}, {}] }] }] });
    const page = project.chapters[0].pages[0];
    expect(page.panels[1].frame.width / (page.panels[1].frame.width + page.panels[2].frame.width)).toBeCloseTo(.3, 5);
    expect(page.panels[3].frame.width / (page.panels[3].frame.width + page.panels[4].frame.width)).toBeCloseTo(.7, 5);
    expect(page.panels[2].image?.fitMode).toBe("contain");
  });

  it("imports Page 06 memory treatment and Page 07 hierarchy", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [
      { layoutId: "layout-5-page-06-failed-attack", panels: [{}, {}, {}, { imageTreatment: "memory", borderColor: "#cbd4df", borderWidth: .002 }, {}] },
      { layoutId: "layout-5-page-07-offer", panels: [{}, {}, {}, {}, {}] },
    ] }] });
    const memory = project.chapters[0].pages[0].panels[3];
    const offer = project.chapters[0].pages[1];
    expect(memory).toMatchObject({ imageTreatment: "memory", borderColor: "#cbd4df", borderWidth: .002 });
    expect(offer.panels[0].frame.width / (offer.panels[0].frame.width + offer.panels[1].frame.width)).toBeCloseTo(.7, 5);
    expect(offer.panels[3].frame.height).toBeLessThan(offer.panels[4].frame.height);
  });

  it("imports editable speech, thought, and narration objects", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [
      { id: "speech-1", type: "speech", text: "Hello", speaker: "Lucen", position: { x: .2, y: .1, width: .4, height: .25 }, style: { fontSize: .12, fillColor: "#ffeecc" } },
      { id: "thought-1", type: "thought", text: "Wait…" },
      { id: "narration-1", type: "narration", text: "Later." },
    ] }] }] }] });
    const elements = project.chapters[0].pages[0].panels[0].textElements;
    expect(elements.map((element) => element.type)).toEqual(["speech", "thought", "narration"]);
    expect(elements[0].position.x).toBe(.2);
    expect(elements[0].style.fontSize).toBe(.12);
    expect(elements[0].style.fillColor).toBe("#ffeecc");
    expect(elements[0].presentationPreset).toBe("editorial-speech");
    expect(elements[1].presentationPreset).toBe("minimal-thought");
    expect(elements[1].leader?.enabled).toBe(true);
    expect(elements[1].style.borderWidth).toBe(0);
    expect(elements[1].style.fillOpacity).toBe(.62);
    expect(elements[2].presentationPreset).toBe("editorial-narration");
    expect(elements[2].style.lineHeight).toBe(1.2);
  });

  it("converts legacy card-relative tails into stable panel coordinates", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{ type: "speech", text: "Legacy", position: { x: .1, y: .2, width: .4, height: .25 }, tail: { enabled: true, targetX: 1.25, targetY: 1.4 } }] }] }] }] });
    const element = project.chapters[0].pages[0].panels[0].textElements[0];
    expect(element.leader).toMatchObject({ enabled: true, targetX: .6, targetY: .55, attach: "auto", endRatio: .55 });
    expect(element.tail).toBeUndefined();
  });

  it("imports editable speaker-line thickness and reach", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{ type: "speech", text: "Adjustable", leader: { enabled: true, targetX: .8, targetY: .4, endRatio: .84, lineWidth: .006 } }] }] }] }] });
    expect(project.chapters[0].pages[0].panels[0].textElements[0].leader).toMatchObject({ endRatio: .84, lineWidth: .006 });
  });

  it("imports curated page themes and falls back safely", () => {
    const themed = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ themeId: "midnight", panels: [{}] }, { themeId: "unknown", panels: [{}] }] }] });
    expect(themed.chapters[0].pages.map((page) => page.themeId)).toEqual(["midnight", "paper"]);
  });

  it("loads panel image sources directly from JSON", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [
      { id: "panel-a", image: { source: "/images/panel-a.png", scale: 1.25, offsetX: .1 } },
      { id: "panel-b", image: "data:image/png;base64,example" },
    ] }] }] });
    expect(project.assets).toHaveLength(2);
    expect(project.assets[0].source).toBe("/images/panel-a.png");
    expect(project.chapters[0].pages[0].panels[0].image).toMatchObject({ assetId: "panel-a-image", scale: 1.25, offsetX: .1 });
    expect(project.assets[1].source).toBe("data:image/png;base64,example");
  });
});
