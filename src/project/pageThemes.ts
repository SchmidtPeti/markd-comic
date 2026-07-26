import type { PageThemeId } from "./types";

export type PageTheme = {
  id: PageThemeId;
  name: string;
  description: string;
  paperColor: string;
  panelBorderColor: string;
  emptyPanelColor: string;
};

export const pageThemes: PageTheme[] = [
  { id: "paper", name: "Paper", description: "Warm traditional gutters", paperColor: "#eee8dc", panelBorderColor: "#181713", emptyPanelColor: "#d9d2c5" },
  { id: "charcoal", name: "Charcoal", description: "Cinematic warm-black gutters", paperColor: "#171816", panelBorderColor: "#666159", emptyPanelColor: "#282924" },
  { id: "midnight", name: "Midnight", description: "Cool blue-black presentation", paperColor: "#0d131a", panelBorderColor: "#526170", emptyPanelColor: "#1d2730" },
];

export function resolvePageTheme(id: PageThemeId | undefined): PageTheme {
  return pageThemes.find((theme) => theme.id === id) ?? pageThemes[0];
}
