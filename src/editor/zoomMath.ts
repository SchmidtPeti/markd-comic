export const MIN_PAGE_ZOOM = 0.5;
export const MAX_PAGE_ZOOM = 2;
export const PAGE_ZOOM_STEP = 0.1;

export function clampPageZoom(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Math.min(MAX_PAGE_ZOOM, Math.max(MIN_PAGE_ZOOM, rounded));
}
