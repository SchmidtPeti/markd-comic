import { describe, expect, it } from "vitest";
import { assignLayout, layoutPresets, presetForCount } from "../src/layouts/layoutPresets";

describe("layout assignment", () => {
  it("returns the standard preset for every supported panel count", () => {
    for (let count = 1; count <= 6; count += 1) {
      expect(presetForCount(count).id).toBe(`layout-${count}`);
      expect(presetForCount(count).slots).toHaveLength(count);
    }
  });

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

  it("preserves the Page 1 split-focus proportions", () => {
    const layout = layoutPresets.find((candidate) => candidate.id === "layout-4-split-focus");
    expect(layout).toBeDefined();
    if (!layout) throw new Error("Split-focus layout is missing");
    expect(layout.slots).toHaveLength(4);
    const middleWidth = layout.slots[1].width + layout.slots[2].width;
    const contentHeight = layout.slots[0].height + layout.slots[1].height + layout.slots[3].height;
    expect(layout.slots[1].width / middleWidth).toBeCloseTo(.46, 4);
    expect(layout.slots[2].width / middleWidth).toBeCloseTo(.54, 4);
    expect(layout.slots[0].height / contentHeight).toBeCloseTo(.42, 4);
  });
});
