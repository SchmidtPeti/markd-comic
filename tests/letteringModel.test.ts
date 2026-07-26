import { describe, expect, it } from "vitest";
import { balancedLines, leaderGeometry, letteringLayout, letteringWarnings, thoughtMarkerGeometry } from "../src/editor/letteringModel";
import { importStoryJson } from "../src/project/projectImport";

function speechElement() {
  const project = importStoryJson({ schemaVersion: "1.0", chapters: [{ pages: [{ panels: [{ textElements: [{
    id: "speech",
    type: "speech",
    text: "Your horse dislikes you.",
    position: { x: .08, y: .1, width: .42, height: .2 },
    leader: { enabled: true, targetX: .8, targetY: .32, attach: "auto", endRatio: .55 },
  }] }] }] }] });
  return project.chapters[0].pages[0].panels[0].textElements[0];
}

describe("floating editorial lettering geometry", () => {
  it("balances short copy without leaving a one-word final line", () => {
    const measure = (value: string) => value.length * 10;
    const lines = balancedLines("Your horse really dislikes you", measure, 190, 3);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.at(-1)?.split(" ").length).toBeGreaterThan(1);
    expect(lines.every((line) => measure(line) <= 190)).toBe(true);
  });

  it("attaches to the nearest edge and stops 55 percent toward the speaker", () => {
    const geometry = leaderGeometry(speechElement());
    expect(geometry?.edge).toBe("bottom");
    expect(geometry?.attach.y).toBeCloseTo(.3);
    expect(geometry?.end.x).toBeGreaterThan(geometry!.attach.x);
    expect(geometry?.end.y).toBeCloseTo(.311);
  });

  it("keeps the speaker target stable when the text object moves or resizes", () => {
    const element = speechElement();
    const moved = { ...element, position: { x: .18, y: .04, width: .3, height: .26 } };
    expect(leaderGeometry(moved)?.target).toEqual(leaderGeometry(element)?.target);
  });

  it("honors an editable tail reach", () => {
    const short = { ...speechElement(), leader: { ...speechElement().leader!, endRatio: .25 } };
    const long = { ...speechElement(), leader: { ...speechElement().leader!, endRatio: .85 } };
    const shortGeometry = leaderGeometry(short)!;
    const longGeometry = leaderGeometry(long)!;
    expect(Math.hypot(longGeometry.end.x - longGeometry.attach.x, longGeometry.end.y - longGeometry.attach.y)).toBeGreaterThan(Math.hypot(shortGeometry.end.x - shortGeometry.attach.x, shortGeometry.end.y - shortGeometry.attach.y));
  });

  it("uses one small thought marker in the direction of the thinker", () => {
    const thought = { ...speechElement(), type: "thought" as const, presentationPreset: "minimal-thought" as const };
    const marker = thoughtMarkerGeometry(thought, 800, 600);
    expect(marker).not.toBeNull();
    const geometry = leaderGeometry(thought)!;
    expect(marker!.center.x).toBeGreaterThan(geometry.attach.x);
    expect(marker!.center.y).toBeGreaterThan(geometry.attach.y);
    expect(marker!.radius).toBeLessThan(7);
  });

  it("warns without moving lettering near unsafe edges", () => {
    const element = { ...speechElement(), position: { x: .01, y: .01, width: .42, height: .2 } };
    expect(letteringWarnings(element, [element])).toContain("Close to the panel edge");
    expect(element.position.x).toBe(.01);
  });

  it("uses per-object line height, letter spacing, and padding in measured layout", () => {
    const element = speechElement();
    const compact = letteringLayout(element, 800, 600);
    const adjusted = letteringLayout({ ...element, style: { ...element.style, lineHeight: 1.6, letterSpacing: .08, paddingX: 1.4, paddingY: 1 } }, 800, 600);
    expect(adjusted.lineHeight).toBeGreaterThan(compact.lineHeight);
    expect(adjusted.paddingX).toBeGreaterThan(compact.paddingX);
    expect(adjusted.contentWidth).toBeGreaterThan(compact.contentWidth);
  });
});
