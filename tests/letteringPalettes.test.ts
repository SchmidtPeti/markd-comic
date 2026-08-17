import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, letteringLayout, letteringWarnings, nudgeTextPosition } from "../src/editor/letteringModel";
import { createCharacterPalette, defaultLetteringPalettes, mergeLetteringPalettes, paletteForSpeaker, resolveLetteringColors } from "../src/project/letteringPalettes";
import { importStoryJson } from "../src/project/projectImport";

describe("linked character lettering palettes", () => {
  it("provides Lucen, Seris, Narrator, and Neutral palettes", () => {
    expect(defaultLetteringPalettes.map((palette) => palette.id)).toEqual(["neutral", "lucen", "seris", "narrator"]);
    expect(defaultLetteringPalettes.find((palette) => palette.id === "seris")).toMatchObject({ fillColor: "#dce9e7", fillOpacity: 1, textColor: "#132126", accentColor: "#315d68" });
    expect(defaultLetteringPalettes.find((palette) => palette.id === "lucen")).toMatchObject({ fillColor: "#f2ddc5", fillOpacity: 1, textColor: "#21171a", accentColor: "#7d3440" });
    expect(defaultLetteringPalettes.find((palette) => palette.id === "narrator")).toMatchObject({ fillColor: "#e7ca91", fillOpacity: 1, textColor: "#21180e", accentColor: "#755022" });
    expect(contrastRatio(defaultLetteringPalettes[2].textColor, defaultLetteringPalettes[2].fillColor)).toBeGreaterThan(4.5);
  });

  it("upgrades untouched legacy character colors without replacing custom palettes", () => {
    const palettes = mergeLetteringPalettes([
      { id: "lucen", name: "Lucen", fillColor: "#181318", fillOpacity: .64, textColor: "#f4ece3", accentColor: "#944953" },
      { id: "seris", name: "Seris", fillColor: "#0f1417", fillOpacity: .64, textColor: "#f2d7a1", accentColor: "#b86d3f" },
    ]);
    expect(palettes.find((palette) => palette.id === "lucen")?.fillColor).toBe("#f2ddc5");
    expect(palettes.find((palette) => palette.id === "seris")?.accentColor).toBe("#315d68");
  });

  it("upgrades the translucent character defaults to solid paper", () => {
    const palettes = mergeLetteringPalettes([
      { id: "lucen", name: "Lucen", fillColor: "#f2ddc5", fillOpacity: .88, textColor: "#21171a", accentColor: "#7d3440" },
      { id: "seris", name: "Seris", fillColor: "#dce9e7", fillOpacity: .86, textColor: "#132126", accentColor: "#315d68" },
    ]);
    expect(palettes.find((palette) => palette.id === "lucen")?.fillOpacity).toBe(1);
    expect(palettes.find((palette) => palette.id === "seris")?.fillOpacity).toBe(1);
  });

  it("matches speakers without case sensitivity", () => {
    expect(paletteForSpeaker(defaultLetteringPalettes, "  sErIs ")?.id).toBe("seris");
  });

  it("resolves linked changes across every element using the palette", () => {
    const project = importStoryJson({ schemaVersion: "1.0", letteringPalettes: [{ id: "seris", name: "Seris", fillColor: "#101010", textColor: "#eeeeee", accentColor: "#aa6633", fillOpacity: .8 }], chapters: [{ pages: [{ panels: [{ textElements: [{ id: "a", type: "speech", paletteId: "seris", text: "One" }, { id: "b", type: "speech", paletteId: "seris", text: "Two" }] }] }] }] });
    const elements = project.chapters[0].pages[0].panels[0].textElements;
    const changed = project.letteringPalettes.map((palette) => palette.id === "seris" ? { ...palette, textColor: "#f2d7a1" } : palette);
    expect(elements.map((element) => resolveLetteringColors(element, changed).textColor)).toEqual(["#f2d7a1", "#f2d7a1"]);
  });

  it("creates a unique linked palette for a new speaker", () => {
    const first = createCharacterPalette("Captain Vale", defaultLetteringPalettes);
    const second = createCharacterPalette("Captain Vale", [...defaultLetteringPalettes, first]);
    expect(first).toMatchObject({ id: "captain-vale", name: "Captain Vale" });
    expect(second.id).toBe("captain-vale-2");
  });

  it("keeps legacy element colors when no palette is linked", () => {
    const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{ type: "speech", text: "Legacy", style: { fillColor: "#123456", textColor: "#fedcba" } }] }] }] }] });
    const element = project.chapters[0].pages[0].panels[0].textElements[0];
    expect(element.paletteId).toBeUndefined();
    expect(resolveLetteringColors(element, project.letteringPalettes)).toMatchObject({ fillColor: "#123456", textColor: "#fedcba" });
  });

  it("flags low-contrast palettes where linked colors remain active", () => {
    const project = importStoryJson({ schemaVersion: "1.0", letteringPalettes: [{ id: "muted", name: "Muted", fillColor: "#777777", fillOpacity: .8, textColor: "#888888", accentColor: "#999999" }], chapters: [{ pages: [{ panels: [{ textElements: [{ id: "low", type: "narration", paletteId: "muted", text: "Quiet" }] }] }] }] });
    const panel = project.chapters[0].pages[0].panels[0];
    const element = panel.textElements[0];
    expect(letteringWarnings(element, panel.textElements, resolveLetteringColors(element, project.letteringPalettes))).toContain("Text contrast is too low");
  });
});

describe("Page 1 lettering refit", () => {
  it("preserves the hand-fitted cinematic geometry on import", () => {
    const raw = JSON.parse(readFileSync(new URL("../public/projects/markd-page-1.json", import.meta.url), "utf8")) as unknown;
    const project = importStoryJson(raw);
    const page = project.chapters[0].pages[0];
    expect(page.themeId).toBe("charcoal");
    const elements = page.panels.flatMap((panel) => panel.textElements);
    expect(project.assets.slice(0, 4).map((asset) => asset.source)).toEqual([
      "/projects/markd-page-1-images/panel-1.png",
      "/projects/markd-page-1-images/panel-2.png",
      "/projects/markd-page-1-images/panel-3.png",
      "/projects/markd-page-1-images/panel-4.png",
    ]);
    expect(page.panels.map((panel) => panel.image?.assetId)).toEqual(["page-1-image-1", "page-1-image-2", "page-1-image-3", "page-1-image-4"]);
    expect(elements.map((element) => element.paletteId)).toEqual(["narrator", "seris", "lucen"]);
    expect(elements.every((element) => element.autoSize === false)).toBe(true);
    expect(elements.map((element) => element.text.split("\n").length)).toEqual([2, 2, 1]);
    expect(elements.map((element) => element.style.fontWeight)).toEqual([500, 500, 520]);
    expect(page.panels[2].textElements[0].leader).toMatchObject({ targetX: .58, targetY: .265 });
    expect(page.panels[3].textElements[0].leader).toMatchObject({ targetX: .49, targetY: .3 });
    const seris = page.panels[2].textElements[0];
    const lucen = page.panels[3].textElements[0];
    const renderedSize = (panel: typeof page.panels[number], element: typeof seris) => element.style.fontSize * Math.min(panel.frame.width * 1600, panel.frame.height * 2400);
    expect(renderedSize(page.panels[3], lucen)).toBeGreaterThanOrEqual(renderedSize(page.panels[2], seris));
    const overflowIds: string[] = [];
    for (const panel of page.panels) for (const element of panel.textElements) {
      const layout = letteringLayout(element, panel.frame.width * 1600, panel.frame.height * 2400);
      if (letteringWarnings(element, panel.textElements, resolveLetteringColors(element, project.letteringPalettes), layout).includes("Text no longer fits its box")) overflowIds.push(element.id);
    }
    expect(overflowIds).toEqual([]);
  });

  it("imports Page 2 with the approved tiered layout, images, and dialogue", () => {
    const raw = JSON.parse(readFileSync(new URL("../public/projects/markd-page-1.json", import.meta.url), "utf8")) as unknown;
    const project = importStoryJson(raw);
    const page = project.chapters[0].pages[1];
    expect(page.themeId).toBe("charcoal");
    expect(page.layoutId).toBe("layout-6-tiered-dialogue");
    expect(page.panels.map((panel) => panel.image?.assetId)).toEqual(["page-2-image-1", "page-2-image-2", "page-2-image-3", "page-2-image-4", "page-2-image-5", "page-2-image-6"]);
    expect(page.panels.map((panel) => panel.frame.height)).toEqual([.25926, .39336, .39336, .24138, .24138, .24138]);
    expect(page.panels.flatMap((panel) => panel.textElements).map((element) => [element.speaker, element.paletteId, element.text])).toEqual([
      ["Seris", "seris", "That one has started\nstanding like him."],
      ["Lucen", "lucen", "Like whom?"],
      ["Seris", "seris", "The man\nwhose personality\nhe is\nborrowing."],
      ["Soldier", "soldier", "Silence her."],
    ]);
  });

  it("nudges precisely and clamps at panel edges", () => {
    expect(nudgeTextPosition({ x: .1, y: .2, width: .3, height: .2 }, .0025, -.0025)).toEqual({ x: .10250000000000001, y: .1975, width: .3, height: .2 });
    expect(nudgeTextPosition({ x: .69, y: 0, width: .3, height: .2 }, .05, -.05)).toMatchObject({ x: .7, y: 0 });
    expect(nudgeTextPosition({ x: 0, y: 0, width: .3, height: .2 }, -.2, -.1, { minX: -.5, minY: -.4, maxX: 1.8, maxY: 2 })).toMatchObject({ x: -.2, y: -.1 });
  });

  it("merges imported palettes without losing built-in choices", () => {
    const palettes = mergeLetteringPalettes([{ id: "seris", name: "Seris", fillColor: "#000000", fillOpacity: .9, textColor: "#ffffff", accentColor: "#bb7733" }]);
    expect(palettes).toHaveLength(4);
    expect(palettes.find((palette) => palette.id === "seris")?.fillOpacity).toBe(.9);
  });
});
