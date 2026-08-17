import { describe, expect, it } from "vitest";
import { balancedLines, leaderGeometry, letteringFontWeight, letteringLayout, letteringWarnings, LETTERING_FONT_FAMILY, linkedBubblePairs, thoughtTrailGeometry } from "../src/editor/letteringModel";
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
  it("uses the embedded hand-lettered comic face", () => {
    expect(LETTERING_FONT_FAMILY).toContain("Comic Neue");
    expect(letteringFontWeight(speechElement())).toBe(700);
  });

  it("connects grouped bubbles in reading order", () => {
    const first = { ...speechElement(), id: "first", bubbleGroupId: "exchange" };
    const second = { ...speechElement(), id: "second", bubbleGroupId: "exchange" };
    const third = { ...speechElement(), id: "third", bubbleGroupId: "exchange" };
    expect(linkedBubblePairs([first, second, third]).map((pair) => [pair.from.id, pair.to.id])).toEqual([["first", "second"], ["second", "third"]]);
  });

  it("balances short copy without leaving a one-word final line", () => {
    const measure = (value: string) => value.length * 10;
    const lines = balancedLines("Your horse really dislikes you", measure, 190, 3);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.at(-1)?.split(" ").length).toBeGreaterThan(1);
    expect(lines.every((line) => measure(line) <= 190)).toBe(true);
  });

  it("attaches to the visible oval and stops 55 percent toward the speaker", () => {
    const element = speechElement();
    const geometry = leaderGeometry(speechElement());
    const center = { x: element.position.x + element.position.width / 2, y: element.position.y + element.position.height / 2 };
    const radiusX = element.position.width / 2;
    const radiusY = element.position.height / 2;
    const ellipseDistance = ((geometry!.attach.x - center.x) / radiusX) ** 2 + ((geometry!.attach.y - center.y) / radiusY) ** 2;
    expect(geometry?.edge).toBe("right");
    expect(ellipseDistance).toBeCloseTo(1);
    expect(geometry?.end.x).toBeGreaterThan(geometry!.attach.x);
    expect(geometry?.end.x).toBeCloseTo(geometry!.attach.x + (geometry!.target.x - geometry!.attach.x) * .55);
  });

  it("keeps a low-right tail joined to the oval instead of the text-box corner", () => {
    const element = {
      ...speechElement(),
      position: { x: .045, y: .055, width: .44, height: .24 },
      leader: { ...speechElement().leader!, targetX: .58, targetY: .265 },
    };
    const geometry = leaderGeometry(element)!;
    expect(geometry.attach.x).toBeLessThan(element.position.x + element.position.width - .02);
    expect(geometry.attach.y).toBeLessThan(element.position.y + element.position.height - .04);
    expect(geometry.end.x).toBeGreaterThan(geometry.attach.x);
    expect(geometry.end.y).toBeGreaterThan(geometry.attach.y);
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

  it("gives speech a broad wedge base instead of a hairline", () => {
    const geometry = leaderGeometry(speechElement())!;
    const baseWidth = Math.hypot(geometry.accentEnd.x - geometry.accentStart.x, geometry.accentEnd.y - geometry.accentStart.y);
    expect(baseWidth).toBeGreaterThan(.06);
    expect(geometry.end).not.toEqual(geometry.attach);
  });

  it("uses three shrinking thought bubbles in the direction of the thinker", () => {
    const thought = { ...speechElement(), type: "thought" as const, presentationPreset: "minimal-thought" as const };
    const markers = thoughtTrailGeometry(thought, 800, 600);
    expect(markers).toHaveLength(3);
    const geometry = leaderGeometry(thought)!;
    expect(markers.every((marker) => marker.center.x > geometry.attach.x && marker.center.y > geometry.attach.y)).toBe(true);
    expect(markers[0].radius).toBeGreaterThan(markers[1].radius);
    expect(markers[1].radius).toBeGreaterThan(markers[2].radius);
    expect(markers[2].center.x).toBeGreaterThan(markers[0].center.x);
  });

  it("allows lettering near or beyond its source-panel edge", () => {
    const element = { ...speechElement(), position: { x: .01, y: .01, width: .42, height: .2 } };
    expect(letteringWarnings(element, [element])).not.toContain("Close to the panel edge");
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
