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
): CropGeometry {
  const coverScale = Math.max(panelWidth / imageWidth, panelHeight / imageHeight);
  const widthRatio = imageWidth * coverScale / panelWidth;
  const heightRatio = imageHeight * coverScale / panelHeight;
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
