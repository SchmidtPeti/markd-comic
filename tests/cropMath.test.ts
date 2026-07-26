import { describe, expect, it } from "vitest";
import { clampOffset, getCropGeometry } from "../src/editor/cropMath";

describe("crop positioning", () => {
  it("uses cover geometry and only permits movement along overflow", () => {
    const geometry = getCropGeometry(1600, 900, 800, 800, 1);
    expect(geometry.widthRatio).toBeGreaterThan(1);
    expect(geometry.heightRatio).toBe(1);
    expect(geometry.maxOffsetX).toBeGreaterThan(0);
    expect(geometry.maxOffsetY).toBe(0);
  });

  it("clamps the image before an empty edge can enter the panel", () => {
    expect(clampOffset(0.8, 0.25)).toBe(0.25);
    expect(clampOffset(-0.8, 0.25)).toBe(-0.25);
  });
});
