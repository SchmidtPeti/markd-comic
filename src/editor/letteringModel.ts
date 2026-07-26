import type { LetteringPresentation, LetteringTone, NormalizedRect, TextElement } from "@/src/project/types";
import type { ResolvedLetteringColors } from "@/src/project/letteringPalettes";

export const LETTERING_FONT_FAMILY = '"Source Sans 3 Variable", "Source Sans 3", Arial, sans-serif';
export const LETTERING_LINE_HEIGHT = 1.28;
export const LETTERING_SAFE_MARGIN = .035;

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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function presentationForType(type: TextElement["type"]): LetteringPresentation {
  if (type === "thought") return "minimal-thought";
  if (type === "narration" || type === "caption") return "editorial-narration";
  return "editorial-speech";
}

export function toneForType(type: TextElement["type"]): LetteringTone {
  return type === "narration" || type === "caption" ? "warm" : "dark";
}

export function fontString(element: TextElement, fontSize: number): string {
  const italic = element.presentationPreset === "minimal-thought" || element.type === "thought" ? "italic " : "";
  return `${italic}${element.style.fontWeight} ${fontSize}px ${LETTERING_FONT_FAMILY}`;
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
  const candidates = [
    { edge: "left" as const, point: { x: rect.x, y: clamp(target.y, rect.y + rect.height * .22, rect.y + rect.height * .78) }, distance: Math.abs(target.x - rect.x) },
    { edge: "right" as const, point: { x: rect.x + rect.width, y: clamp(target.y, rect.y + rect.height * .22, rect.y + rect.height * .78) }, distance: Math.abs(target.x - (rect.x + rect.width)) },
    { edge: "top" as const, point: { x: clamp(target.x, rect.x + rect.width * .22, rect.x + rect.width * .78), y: rect.y }, distance: Math.abs(target.y - rect.y) },
    { edge: "bottom" as const, point: { x: clamp(target.x, rect.x + rect.width * .22, rect.x + rect.width * .78), y: rect.y + rect.height }, distance: Math.abs(target.y - (rect.y + rect.height)) },
  ];
  const outsideCandidates = candidates.filter(({ edge }) => edge === "left" ? target.x <= rect.x : edge === "right" ? target.x >= rect.x + rect.width : edge === "top" ? target.y <= rect.y : target.y >= rect.y + rect.height);
  const selected = (outsideCandidates.length ? outsideCandidates : candidates).sort((a, b) => a.distance - b.distance)[0];
  const ratio = clamp(element.leader.endRatio, .2, .9);
  const end = { x: selected.point.x + (target.x - selected.point.x) * ratio, y: selected.point.y + (target.y - selected.point.y) * ratio };
  const accentHalf = selected.edge === "left" || selected.edge === "right" ? rect.height * .13 : rect.width * .08;
  const accentStart = selected.edge === "left" || selected.edge === "right" ? { x: selected.point.x, y: selected.point.y - accentHalf } : { x: selected.point.x - accentHalf, y: selected.point.y };
  const accentEnd = selected.edge === "left" || selected.edge === "right" ? { x: selected.point.x, y: selected.point.y + accentHalf } : { x: selected.point.x + accentHalf, y: selected.point.y };
  return { attach: selected.point, end, target, edge: selected.edge, accentStart, accentEnd };
}

export function thoughtMarkerGeometry(element: TextElement, panelWidth: number, panelHeight: number): { center: Point; radius: number } | null {
  const geometry = leaderGeometry(element);
  if (!geometry) return null;
  const dx = (geometry.target.x - geometry.attach.x) * panelWidth;
  const dy = (geometry.target.y - geometry.attach.y) * panelHeight;
  const length = Math.max(.001, Math.hypot(dx, dy));
  const offset = Math.min(panelWidth, panelHeight) * .025;
  return {
    center: {
      x: geometry.attach.x + dx / length * offset / panelWidth,
      y: geometry.attach.y + dy / length * offset / panelHeight,
    },
    radius: Math.max(2.5, Math.min(panelWidth, panelHeight) * .008),
  };
}

export function rectsOverlap(a: NormalizedRect, b: NormalizedRect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function nudgeTextPosition(position: NormalizedRect, dx: number, dy: number): NormalizedRect {
  return {
    ...position,
    x: clamp(position.x + dx, 0, 1 - position.width),
    y: clamp(position.y + dy, 0, 1 - position.height),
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
  if (rect.x < LETTERING_SAFE_MARGIN || rect.y < LETTERING_SAFE_MARGIN || rect.x + rect.width > 1 - LETTERING_SAFE_MARGIN || rect.y + rect.height > 1 - LETTERING_SAFE_MARGIN) warnings.push("Close to the panel edge");
  if (siblings.some((sibling) => sibling.id !== element.id && !sibling.hidden && rectsOverlap(rect, sibling.position))) warnings.push("Overlaps another text object");
  const words = element.text.trim().split(/\s+/).filter(Boolean).length;
  if (words > 25) warnings.push("More than 25 words");
  if (layout?.overflow) warnings.push("Text no longer fits its box");
  const contrast = colors ? contrastRatio(colors.textColor, colors.fillColor) : null;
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
