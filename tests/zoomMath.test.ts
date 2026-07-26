import { describe, expect, it } from "vitest";
import { clampPageZoom, MAX_PAGE_ZOOM, MIN_PAGE_ZOOM, PAGE_ZOOM_STEP } from "../src/editor/zoomMath";

describe("page zoom", () => {
  it("clamps zoom to the supported range", () => {
    expect(clampPageZoom(0.1)).toBe(MIN_PAGE_ZOOM);
    expect(clampPageZoom(3)).toBe(MAX_PAGE_ZOOM);
  });

  it("keeps repeated zoom steps free of floating-point drift", () => {
    expect(clampPageZoom(1 + PAGE_ZOOM_STEP)).toBe(1.1);
    expect(clampPageZoom(1.1 + PAGE_ZOOM_STEP)).toBe(1.2);
    expect(clampPageZoom(0.7999999999999999)).toBe(0.8);
  });
});
