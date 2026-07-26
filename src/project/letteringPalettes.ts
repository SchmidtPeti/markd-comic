import type { LetteringPalette, TextElement } from "./types";

export type ResolvedLetteringColors = Pick<LetteringPalette, "fillColor" | "fillOpacity" | "textColor" | "accentColor">;

export const defaultLetteringPalettes: LetteringPalette[] = [
  { id: "neutral", name: "Neutral", fillColor: "#11161a", fillOpacity: .62, textColor: "#f8f6f0", accentColor: "#d2a34b" },
  { id: "lucen", name: "Lucen", fillColor: "#181318", fillOpacity: .64, textColor: "#f4ece3", accentColor: "#944953" },
  { id: "seris", name: "Seris", fillColor: "#0f1417", fillOpacity: .64, textColor: "#f2d7a1", accentColor: "#b86d3f" },
  { id: "narrator", name: "Narrator", fillColor: "#171815", fillOpacity: .58, textColor: "#f4ead8", accentColor: "#d2a34b" },
];

const clonePalette = (palette: LetteringPalette): LetteringPalette => ({ ...palette });

export function mergeLetteringPalettes(value: LetteringPalette[] | undefined): LetteringPalette[] {
  const imported = new Map((value ?? []).map((palette) => [palette.id, clonePalette(palette)]));
  const merged = defaultLetteringPalettes.map((palette) => imported.get(palette.id) ?? clonePalette(palette));
  for (const palette of value ?? []) if (!defaultLetteringPalettes.some((candidate) => candidate.id === palette.id)) merged.push(clonePalette(palette));
  return merged;
}

export function paletteForSpeaker(palettes: LetteringPalette[], speaker: string | undefined): LetteringPalette | undefined {
  const normalized = speaker?.trim().toLocaleLowerCase();
  return normalized ? palettes.find((palette) => palette.name.toLocaleLowerCase() === normalized || palette.id.toLocaleLowerCase() === normalized) : undefined;
}

export function resolveLetteringColors(element: TextElement, palettes: LetteringPalette[]): ResolvedLetteringColors {
  const palette = element.paletteId ? palettes.find((candidate) => candidate.id === element.paletteId) : undefined;
  return palette ? {
    fillColor: palette.fillColor,
    fillOpacity: palette.fillOpacity,
    textColor: palette.textColor,
    accentColor: palette.accentColor,
  } : {
    fillColor: element.style.fillColor,
    fillOpacity: element.style.fillOpacity,
    textColor: element.style.textColor,
    accentColor: element.style.borderColor,
  };
}

export function paletteIdFromName(name: string, palettes: LetteringPalette[]): string {
  const base = name.trim().toLocaleLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "character";
  let id = base;
  let suffix = 2;
  while (palettes.some((palette) => palette.id === id)) { id = `${base}-${suffix}`; suffix += 1; }
  return id;
}

export function createCharacterPalette(name: string, palettes: LetteringPalette[]): LetteringPalette {
  const neutral = palettes.find((palette) => palette.id === "neutral") ?? defaultLetteringPalettes[0];
  return { ...neutral, id: paletteIdFromName(name, palettes), name: name.trim() || "Character" };
}
