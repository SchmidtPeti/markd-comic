export type NormalizedRect = { x: number; y: number; width: number; height: number };
export type TextElement = { id: string; type: "speech" | "thought" | "narration" | "caption" | "sfx"; text: string; speaker?: string };
export type ImageTransform = { assetId: string; scale: number; offsetX: number; offsetY: number; rotation: number; fitMode: "cover" | "contain" };
export type ComicPanel = { id: string; order: number; description: string; shotType?: string; frame: NormalizedRect; image?: ImageTransform; textElements: TextElement[] };
export type ComicPage = { id: string; title: string; layoutId: string; panels: ComicPanel[] };
export type ComicChapter = { id: string; title: string; pages: ComicPage[] };
export type ComicAsset = { id: string; name: string; mimeType: string; width: number; height: number };
export type ComicProject = {
  schemaVersion: "1.0";
  project: { id: string; title: string; author: string; readingDirection: "ltr" | "rtl"; pageSize: { width: number; height: number } };
  assets: ComicAsset[];
  chapters: ComicChapter[];
  updatedAt: string;
};
export type LayoutPreset = { id: string; name: string; slots: NormalizedRect[] };
