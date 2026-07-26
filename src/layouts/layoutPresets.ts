import type { LayoutPreset, NormalizedRect } from "../project/types";

const rect = (x: number, y: number, width: number, height: number): NormalizedRect => ({ x, y, width, height });
export const layoutPresets: LayoutPreset[] = [
  { id: "layout-1", name: "Full page", slots: [rect(.035, .035, .93, .93)] },
  { id: "layout-2", name: "Two strips", slots: [rect(.035, .035, .93, .455), rect(.035, .51, .93, .455)] },
  { id: "layout-3", name: "Feature + two", slots: [rect(.035, .035, .93, .56), rect(.035, .615, .456, .35), rect(.509, .615, .456, .35)] },
  { id: "layout-4", name: "Four cinematic", slots: [rect(.035, .035, .93, .355), rect(.035, .408, .456, .245), rect(.509, .408, .456, .245), rect(.035, .672, .93, .293)] },
  {
    id: "layout-4-split-focus",
    name: "Four split focus · 42/35/23",
    slots: [
      rect(.035, .035, .93, .37548),
      rect(.035, .42848, .41952, .3129),
      rect(.47252, .42848, .49248, .3129),
      rect(.035, .75938, .93, .20562),
    ],
  },
  { id: "layout-5", name: "Five beat", slots: [rect(.035, .035, .59, .42), rect(.643, .035, .322, .42), rect(.035, .473, .288, .492), rect(.341, .473, .288, .492), rect(.676, .473, .289, .492)] },
  { id: "layout-6", name: "Six grid", slots: Array.from({ length: 6 }, (_, i) => rect(.035 + (i % 2) * .474, .035 + Math.floor(i / 2) * .316, .456, .298)) },
  {
    id: "layout-6-tiered-dialogue",
    name: "Six tiered dialogue · 29/44/27",
    slots: [
      rect(.035, .035, .93, .25926),
      rect(.035, .31226, .456, .39336),
      rect(.509, .31226, .456, .39336),
      rect(.035, .72362, .3576, .24138),
      rect(.4106, .72362, .2682, .24138),
      rect(.6968, .72362, .2682, .24138),
    ],
  },
];

export function presetForCount(count: number): LayoutPreset {
  const safeCount = Math.min(6, Math.max(1, count));
  return layoutPresets.find((layout) => layout.id === `layout-${safeCount}`) ?? layoutPresets[0];
}

export function assignLayout<T extends object>(items: T[], layout: LayoutPreset): Array<T & { frame: NormalizedRect }> {
  return items.map((item, index) => ({ ...item, frame: layout.slots[index] ?? layout.slots[layout.slots.length - 1] }));
}
