import { describe, expect, it } from "vitest";
import { assignLayout, presetForCount } from "../src/layouts/layoutPresets";

describe("layout assignment", () => {
  it("assigns one normalized frame to every panel", () => {
    const panels = assignLayout([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], presetForCount(4));
    expect(panels).toHaveLength(4);
    for (const panel of panels) {
      expect(panel.frame.x).toBeGreaterThanOrEqual(0);
      expect(panel.frame.y).toBeGreaterThanOrEqual(0);
      expect(panel.frame.x + panel.frame.width).toBeLessThanOrEqual(1);
      expect(panel.frame.y + panel.frame.height).toBeLessThanOrEqual(1);
    }
  });
});
