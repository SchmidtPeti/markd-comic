export type CropGeometry = {
  widthRatio: number;
  heightRatio: number;
  maxOffsetX: number;
  maxOffsetY: number;
};

export function getCropGeometry(
  imageWidth: number,
  imageHeight: number,
  panelWidth: number,
  panelHeight: number,
  scale: number,
  fitMode: "cover" | "contain" = "cover",
): CropGeometry {
  const fitScale = fitMode === "contain"
    ? Math.min(panelWidth / imageWidth, panelHeight / imageHeight)
    : Math.max(panelWidth / imageWidth, panelHeight / imageHeight);
  const widthRatio = imageWidth * fitScale / panelWidth;
  const heightRatio = imageHeight * fitScale / panelHeight;
  return {
    widthRatio,
    heightRatio,
    maxOffsetX: Math.max(0, (widthRatio * scale - 1) / 2),
    maxOffsetY: Math.max(0, (heightRatio * scale - 1) / 2),
  };
}

export function clampOffset(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}
