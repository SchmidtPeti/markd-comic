import type { LetteringPresentation, LetteringTone, NormalizedRect, TextElement } from "@/src/project/types";
import type { ResolvedLetteringColors } from "@/src/project/letteringPalettes";

export const LETTERING_FONT_FAMILY = '"Comic Neue", "Trebuchet MS", "Arial Rounded MT Bold", sans-serif';
export const LETTERING_LINE_HEIGHT = 1.28;
export const LETTERING_SAFE_MARGIN = .035;
export const CLASSIC_INK_FILL = "#f3ead8";
export const CLASSIC_INK_STROKE = "#171713";
export const CLASSIC_INK_TEXT = "#171713";
export const CLASSIC_SPEECH_BALLOON_PATH = "M 0 50 C 0 15 23 0 50 0 C 77 0 100 15 100 50 C 100 85 77 100 50 100 C 23 100 0 85 0 50 Z";
export const CLASSIC_THOUGHT_BALLOON_PATH = "M 8 54 C 0 46 4 29 16 27 C 12 15 27 6 38 14 C 45 0 62 2 68 15 C 80 5 96 14 93 29 C 100 33 100 50 93 56 C 100 68 90 82 78 78 C 73 96 56 100 47 87 C 36 100 19 94 18 79 C 5 82 0 67 8 54 Z";

export type Point = { x: number; y: number };
export type TextMeasure = (value: string) => number;
export type LetteringLayout = {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  paddingX: number;
  paddingY: number;
  contentWidth: number;
  contentHeight: number;
  overflow: boolean;
};
export type LeaderGeometry = {
  attach: Point;
  end: Point;
  target: Point;
  edge: "left" | "right" | "top" | "bottom";
  accentStart: Point;
  accentEnd: Point;
};
export type ThoughtMarker = { center: Point; radius: number };
export type LinkedBubblePair = { from: TextElement; to: TextElement };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function presentationForType(type: TextElement["type"]): LetteringPresentation {
  if (type === "thought") return "minimal-thought";
  if (type === "narration" || type === "caption") return "editorial-narration";
  return "editorial-speech";
}

export function toneForType(type: TextElement["type"]): LetteringTone {
  return type === "narration" || type === "caption" ? "warm" : "dark";
}

export function letteringFontWeight(element: TextElement): number {
  return clamp(element.style.fontWeight, 400, 700);
}

export function fontString(element: TextElement, fontSize: number): string {
  const italic = element.presentationPreset === "minimal-thought" || element.type === "thought" ? "italic " : "";
  return `${italic}${letteringFontWeight(element)} ${fontSize}px ${LETTERING_FONT_FAMILY}`;
}

function fallbackMeasure(value: string, fontSize: number): number {
  let units = 0;
  for (const character of value) {
    if (/[ilI1.,'’]/.test(character)) units += .3;
    else if (/[MW@#%]/.test(character)) units += .9;
    else if (/\s/.test(character)) units += .31;
    else units += .54;
  }
  return units * fontSize;
}

export function createTextMeasure(element: TextElement, fontSize: number): TextMeasure {
  const spacing = (element.style.letterSpacing ?? .006) * fontSize;
  if (typeof document === "undefined") return (value) => fallbackMeasure(value, fontSize) + Math.max(0, value.length - 1) * spacing;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return (value) => fallbackMeasure(value, fontSize) + Math.max(0, value.length - 1) * spacing;
  context.font = fontString(element, fontSize);
  return (value) => context.measureText(value).width + Math.max(0, value.length - 1) * spacing;
}

function linePartitions(words: string[], count: number): string[][] {
  if (count <= 1) return [[words.join(" ")]];
  const results: string[][] = [];
  function visit(start: number, lines: string[]) {
    const remainingLines = count - lines.length;
    if (remainingLines === 1) {
      results.push([...lines, words.slice(start).join(" ")]);
      return;
    }
    const finalSplit = words.length - (remainingLines - 1);
    for (let split = start + 1; split <= finalSplit; split += 1) visit(split, [...lines, words.slice(start, split).join(" ")]);
  }
  visit(0, []);
  return results;
}

export function balancedLines(value: string, measure: TextMeasure, maxWidth: number, maxLines = 3): string[] {
  const paragraphs = value.trim().split(/\r?\n/).filter((paragraph) => paragraph.trim());
  if (paragraphs.length > 1) {
    const wrapped = paragraphs.flatMap((paragraph) => balancedLines(paragraph, measure, maxWidth, Math.max(1, maxLines - paragraphs.length + 1)));
    return wrapped.slice(0, Math.max(maxLines, wrapped.length));
  }
  const words = (paragraphs[0] || "Text").split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [words[0] || "Text"];
  let best: { lines: string[]; score: number } | null = null;
  const lineLimit = Math.min(maxLines, words.length);
  for (let count = 1; count <= lineLimit; count += 1) {
    for (const lines of linePartitions(words, count)) {
      const widths = lines.map(measure);
      const widest = Math.max(...widths);
      if (widest > maxWidth) continue;
      const average = widths.reduce((sum, width) => sum + width, 0) / widths.length;
      const imbalance = widths.reduce((sum, width) => sum + Math.abs(width - average), 0) / Math.max(1, average * widths.length);
      const orphanPenalty = count > 1 && lines.at(-1)!.split(" ").length === 1 ? .42 : 0;
      const crowdedPenalty = widest / maxWidth > .94 ? .16 : 0;
      const linePenalty = count * .055;
      const score = imbalance + orphanPenalty + crowdedPenalty + linePenalty;
      if (!best || score < best.score) best = { lines, score };
    }
  }
  if (best) return best.lines;

  const greedy: string[] = [];
  let line = words[0];
  for (const word of words.slice(1)) {
    const candidate = `${line} ${word}`;
    if (measure(candidate) <= maxWidth || greedy.length >= maxLines - 1) line = candidate;
    else { greedy.push(line); line = word; }
  }
  greedy.push(line);
  return greedy;
}

export function letteringLayout(element: TextElement, panelWidth: number, panelHeight: number, boxWidth = element.position.width * panelWidth): LetteringLayout {
  const unit = Math.min(panelWidth, panelHeight);
  const fontSize = clamp(element.style.fontSize * unit, 12, 96);
  const preset = element.presentationPreset ?? presentationForType(element.type);
  const paddingX = fontSize * (element.style.paddingX ?? (preset === "editorial-narration" ? .9 : preset === "minimal-thought" ? 1.05 : .82));
  const paddingY = fontSize * (element.style.paddingY ?? (preset === "editorial-narration" ? .55 : .68));
  const measure = createTextMeasure(element, fontSize);
  const maxWidth = Math.max(fontSize * 3, boxWidth - paddingX * 2);
  const lines = balancedLines(element.text, measure, maxWidth, 3);
  const contentWidth = Math.max(...lines.map(measure), fontSize * 2.4);
  const lineHeight = fontSize * (element.style.lineHeight ?? LETTERING_LINE_HEIGHT);
  const contentHeight = lines.length * lineHeight;
  return {
    lines,
    fontSize,
    lineHeight,
    paddingX,
    paddingY,
    contentWidth,
    contentHeight,
    overflow: contentWidth + paddingX * 2 > boxWidth + .5 || contentHeight + paddingY * 2 > element.position.height * panelHeight + .5 || lines.length > 3,
  };
}

export function autoSizeForText(element: TextElement, panelWidth: number, panelHeight: number): { width: number; height: number; lines: string[] } {
  const unit = Math.min(panelWidth, panelHeight);
  const fontSize = clamp(element.style.fontSize * unit, 12, 96);
  const preset = element.presentationPreset ?? presentationForType(element.type);
  const maxBoxWidth = panelWidth * (preset === "editorial-narration" ? .72 : .68);
  const layout = letteringLayout(element, panelWidth, panelHeight, maxBoxWidth);
  const width = clamp(layout.contentWidth + layout.paddingX * 2, fontSize * 5, maxBoxWidth);
  const height = layout.contentHeight + layout.paddingY * 2;
  return { width, height, lines: layout.lines };
}

export function leaderGeometry(element: TextElement): LeaderGeometry | null {
  if (!element.leader?.enabled) return null;
  const rect = element.position;
  const target = { x: element.leader.targetX, y: element.leader.targetY };
  const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const radiusX = Math.max(.001, rect.width / 2);
  const radiusY = Math.max(.001, rect.height / 2);
  const rawDx = target.x - center.x;
  const rawDy = target.y - center.y;
  const dx = Math.abs(rawDx) + Math.abs(rawDy) < .0001 ? radiusX : rawDx;
  const dy = Math.abs(rawDx) + Math.abs(rawDy) < .0001 ? 0 : rawDy;
  const intersectionScale = 1 / Math.max(.001, Math.hypot(dx / radiusX, dy / radiusY));
  const attach = { x: center.x + dx * intersectionScale, y: center.y + dy * intersectionScale };
  const horizontalDominant = Math.abs(dx / radiusX) >= Math.abs(dy / radiusY);
  const edge: LeaderGeometry["edge"] = horizontalDominant ? dx < 0 ? "left" : "right" : dy < 0 ? "top" : "bottom";
  const ratio = clamp(element.leader.endRatio, .2, .9);
  const end = { x: attach.x + (target.x - attach.x) * ratio, y: attach.y + (target.y - attach.y) * ratio };
  const tailWidthScale = clamp((element.leader.lineWidth ?? .0022) / .0022, .55, 2.25);
  const radialLength = Math.max(.001, Math.hypot(attach.x - center.x, attach.y - center.y));
  const radial = { x: (attach.x - center.x) / radialLength, y: (attach.y - center.y) / radialLength };
  const baseInset = Math.min(rect.width, rect.height) * .045;
  const base = { x: attach.x - radial.x * baseInset, y: attach.y - radial.y * baseInset };
  const ellipseX = (attach.x - center.x) / radiusX;
  const ellipseY = (attach.y - center.y) / radiusY;
  const tangentRaw = { x: -radiusX * ellipseY, y: radiusY * ellipseX };
  const tangentLength = Math.max(.001, Math.hypot(tangentRaw.x, tangentRaw.y));
  const tangent = { x: tangentRaw.x / tangentLength, y: tangentRaw.y / tangentLength };
  const accentHalf = Math.min(rect.width, rect.height) * .16 * tailWidthScale;
  const accentStart = { x: base.x - tangent.x * accentHalf, y: base.y - tangent.y * accentHalf };
  const accentEnd = { x: base.x + tangent.x * accentHalf, y: base.y + tangent.y * accentHalf };
  return { attach, end, target, edge, accentStart, accentEnd };
}

export function thoughtTrailGeometry(element: TextElement, panelWidth: number, panelHeight: number): ThoughtMarker[] {
  const geometry = leaderGeometry(element);
  if (!geometry) return [];
  const unit = Math.min(panelWidth, panelHeight);
  const dx = geometry.end.x - geometry.attach.x;
  const dy = geometry.end.y - geometry.attach.y;
  return [
    { center: { x: geometry.attach.x + dx * .18, y: geometry.attach.y + dy * .18 }, radius: Math.max(3.5, unit * .015) },
    { center: { x: geometry.attach.x + dx * .52, y: geometry.attach.y + dy * .52 }, radius: Math.max(2.5, unit * .0095) },
    { center: { x: geometry.attach.x + dx * .84, y: geometry.attach.y + dy * .84 }, radius: Math.max(1.75, unit * .006) },
  ];
}

export function linkedBubblePairs(elements: TextElement[]): LinkedBubblePair[] {
  const groups = new Map<string, TextElement[]>();
  for (const element of elements) {
    if (!element.bubbleGroupId || element.hidden || (element.type !== "speech" && element.type !== "thought")) continue;
    const group = groups.get(element.bubbleGroupId) ?? [];
    group.push(element);
    groups.set(element.bubbleGroupId, group);
  }
  return [...groups.values()].flatMap((group) => group.slice(1).map((element, index) => ({ from: group[index], to: element })));
}

export function rectsOverlap(a: NormalizedRect, b: NormalizedRect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function nudgeTextPosition(position: NormalizedRect, dx: number, dy: number, bounds?: { minX: number; minY: number; maxX: number; maxY: number }): NormalizedRect {
  return {
    ...position,
    x: clamp(position.x + dx, bounds?.minX ?? 0, bounds?.maxX ?? 1 - position.width),
    y: clamp(position.y + dy, bounds?.minY ?? 0, bounds?.maxY ?? 1 - position.height),
  };
}

function rgb(color: string): [number, number, number] | null {
  const hex = color.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const value = Number.parseInt(hex, 16);
  return [value >> 16, value >> 8 & 255, value & 255];
}

function luminance(color: string): number | null {
  const channels = rgb(color);
  if (!channels) return null;
  const [r, g, b] = channels.map((value) => {
    const channel = value / 255;
    return channel <= .03928 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return r * .2126 + g * .7152 + b * .0722;
}

export function contrastRatio(foreground: string, background: string): number | null {
  const a = luminance(foreground);
  const b = luminance(background);
  return a === null || b === null ? null : (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

export function letteringWarnings(element: TextElement, siblings: TextElement[], colors?: ResolvedLetteringColors, layout?: LetteringLayout): string[] {
  const warnings: string[] = [];
  const rect = element.position;
  if (siblings.some((sibling) => sibling.id !== element.id && !sibling.hidden && !(element.bubbleGroupId && sibling.bubbleGroupId === element.bubbleGroupId) && rectsOverlap(rect, sibling.position))) warnings.push("Overlaps another text object");
  const words = element.text.trim().split(/\s+/).filter(Boolean).length;
  if (words > 25) warnings.push("More than 25 words");
  if (layout?.overflow) warnings.push("Text no longer fits its box");
  const preset = element.presentationPreset ?? presentationForType(element.type);
  const contrast = colors ? contrastRatio(colors.textColor, colors.fillColor) : preset === "editorial-speech" || preset === "minimal-thought" ? contrastRatio(CLASSIC_INK_TEXT, CLASSIC_INK_FILL) : null;
  if (contrast !== null && contrast < 4.5) warnings.push("Text contrast is too low");
  if (element.leader?.enabled) {
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    if (Math.hypot(element.leader.targetX - center.x, element.leader.targetY - center.y) > .62) warnings.push("Speaker line is unusually long");
  }
  return warnings;
}

export function gradientDirection(element: TextElement): "left" | "right" | "top" | "bottom" {
  const geometry = leaderGeometry(element);
  if (!geometry) return "right";
  if (geometry.edge === "left") return "left";
  if (geometry.edge === "right") return "right";
  return geometry.edge;
}

export function editorialBackdropOrigin(element: TextElement): Point {
  const direction = gradientDirection(element);
  if (direction === "left") return { x: .58, y: .5 };
  if (direction === "right") return { x: .42, y: .5 };
  if (direction === "top") return { x: .5, y: .58 };
  return { x: .5, y: .42 };
}
