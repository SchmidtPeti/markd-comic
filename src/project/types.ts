export type NormalizedRect = { x: number; y: number; width: number; height: number };
export type PageThemeId = "paper" | "charcoal" | "midnight";
export type ComicPageKind = "cover" | "story";
export type TextElementType = "speech" | "thought" | "narration" | "caption" | "sfx";
export type LetteringPresentation = "editorial-speech" | "minimal-thought" | "editorial-narration";
export type LetteringTone = "dark" | "light" | "warm";
export type LetteringPalette = {
  id: string;
  name: string;
  fillColor: string;
  fillOpacity: number;
  textColor: string;
  accentColor: string;
};
export type TextElementStyle = {
  fillColor: string;
  fillOpacity: number;
  textColor: string;
  borderColor: string;
  borderWidth: number;
  fontSize: number;
  fontWeight: number;
  textAlign: "left" | "center" | "right";
  opacity: number;
  lineHeight?: number;
  letterSpacing?: number;
  paddingX?: number;
  paddingY?: number;
};
export type TextLeader = {
  enabled: boolean;
  targetX: number;
  targetY: number;
  attach: "auto";
  endRatio: number;
  lineWidth?: number;
};
export type TextElement = {
  id: string;
  type: TextElementType;
  text: string;
  speaker?: string;
  position: NormalizedRect;
  style: TextElementStyle;
  presentationPreset?: LetteringPresentation;
  tone?: LetteringTone;
  paletteId?: string;
  leader?: TextLeader;
  /** Legacy card-relative endpoint. Kept only so older saved projects can migrate. */
  tail?: { enabled: boolean; targetX: number; targetY: number };
  autoSize?: boolean;
  hidden?: boolean;
};
export type ImageTransform = { assetId: string; scale: number; offsetX: number; offsetY: number; rotation: number; fitMode: "cover" | "contain" };
export type ComicPanel = {
  id: string;
  order: number;
  description: string;
  shotType?: string;
  frame: NormalizedRect;
  image?: ImageTransform;
  textElements: TextElement[];
  borderColor?: string;
  borderWidth?: number;
  imageTreatment?: "memory";
};
export type ComicPage = { id: string; title: string; kind?: ComicPageKind; layoutId: string; themeId?: PageThemeId; panels: ComicPanel[] };
export type ComicChapter = { id: string; title: string; pages: ComicPage[] };
export type ComicAsset = { id: string; name: string; mimeType: string; width: number; height: number; source?: string };
export type ComicProject = {
  schemaVersion: "1.0";
  project: { id: string; title: string; author: string; readingDirection: "ltr" | "rtl"; pageSize: { width: number; height: number } };
  assets: ComicAsset[];
  letteringPalettes: LetteringPalette[];
  chapters: ComicChapter[];
  updatedAt: string;
};
export type LayoutPreset = { id: string; name: string; slots: NormalizedRect[] };
