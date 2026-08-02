import type { LayoutPreset, NormalizedRect } from "../project/types";

const rect = (x: number, y: number, width: number, height: number): NormalizedRect => ({ x, y, width, height });
export const layoutPresets: LayoutPreset[] = [
  { id: "layout-cover", name: "Full-bleed comic cover", slots: [rect(0, 0, 1, 1)] },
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
  {
    id: "layout-5-claustrophobic-dialogue",
    name: "Five claustrophobic dialogue · full/60–40/40–60",
    slots: [
      rect(.035, .035, .93, .28),
      rect(.035, .333, .5472, .306),
      rect(.6002, .333, .3648, .306),
      rect(.035, .657, .3648, .308),
      rect(.4178, .657, .5472, .308),
    ],
  },
  {
    id: "layout-5-page-04-reveal",
    name: "Page 04 · obstacle / 60–40 / large reveal / action strip",
    slots: [
      rect(.035, .035, .93, .18),
      rect(.035, .233, .5472, .2),
      rect(.6002, .233, .3648, .2),
      rect(.035, .451, .93, .33),
      rect(.035, .799, .93, .166),
    ],
  },
  {
    id: "layout-5-page-05-impact",
    name: "Page 05 · large impact / 35–65 / 60–40",
    slots: [
      rect(.035, .035, .93, .4),
      rect(.035, .453, .3192, .247),
      rect(.3722, .453, .5928, .247),
      rect(.035, .718, .5472, .247),
      rect(.6002, .718, .3648, .247),
    ],
  },
  {
    id: "layout-5-page-05-formation",
    name: "Page 05 · 30/31/39 · 30–70 / 70–30",
    slots: [
      rect(.04, .04, .92, .264),
      rect(.04, .324, .27, .2728),
      rect(.33, .324, .63, .2728),
      rect(.04, .6168, .63, .3432),
      rect(.69, .6168, .27, .3432),
    ],
  },
  {
    id: "layout-5-page-06-failed-attack",
    name: "Page 06 · 30/30/40 · 50–50 / 42–58",
    slots: [
      rect(.04, .04, .92, .264),
      rect(.04, .324, .45, .264),
      rect(.51, .324, .45, .264),
      rect(.04, .608, .378, .352),
      rect(.438, .608, .522, .352),
    ],
  },
  {
    id: "layout-5-page-07-offer",
    name: "Page 07 · 28/27/17/28 · 70–30 opening",
    slots: [
      rect(.04, .04, .63, .2408),
      rect(.69, .04, .27, .2408),
      rect(.04, .3008, .92, .2322),
      rect(.04, .553, .92, .1462),
      rect(.04, .7192, .92, .2408),
    ],
  },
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
