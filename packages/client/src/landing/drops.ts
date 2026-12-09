// Drop markers on the landing, at the figure's scale, in the C wood and
// canvas tones: a rare is a pole one and a half citizens tall with a
// swallowtail in #d79a1e; a unique a pole two and a half citizens tall with
// its name on a plate; an Add or an Acid a pole one and a half citizens tall
// with a pale or a dark disc. Each is planted on the tick the drop falls and
// goes on the tick it is picked up, so there is one drawing each. Salvage,
// magic and Rerolls aren't drawn on the landing (the art brief on #753).

import { loft, segment, slab } from "../citizen/mesh.ts";
import { TALL } from "../citizen/pose.ts";
import type { V } from "../citizen/vec.ts";
import {
  type Drawing,
  drawing,
  ellipse,
  INK,
  inkOf,
  isSmall,
  type Op,
  part,
  SHADE,
  solidOps,
  unitPx,
} from "./draw.ts";

export const MARKED = ["rare", "unique", "add", "acid"] as const;
export type Marked = (typeof MARKED)[number];

/** Each marker's height in citizens. */
export const MARKER_TALL: Readonly<Record<Marked, number>> = {
  rare: 1.5,
  unique: 2.5,
  add: 1.5,
  acid: 1.5,
};

export const POLE = ["#5e4430", "#8a6543", "#a9845d"] as const;
export const SWALLOWTAIL = ["#a87414", "#d79a1e", "#ebb956"] as const;
export const PALE_DISC = ["#b9b19a", "#ddd4b6", "#efe8d2"] as const;
export const DARK_DISC = ["#1f1b18", "#2f2924", "#4a413a"] as const;
/** The unique's plate: lighter than any ground or dye value, lettered in the ink. */
export const PLATE = ["#cfc6ae", "#ece4cf", "#f6f0e0"] as const;

/** The unique's name in pixels: 18 at a 40 px citizen and 20 from 44 px up, as the #753 brief sets names. */
export const nameSize = (px: number): number => Math.round(Math.min(20, Math.max(18, px * 0.45)));

/** A drop's marker for a citizen `px` tall; a unique carries `name` on its plate. */
export function markerDrawing(kind: Marked, px: number, name = ""): Drawing {
  const k = unitPx(px);
  const top = MARKER_TALL[kind] * TALL;
  const parts = [part("pole", POLE, segment([0, 0, 0], [0, 0, top], 7, 5, 6))];
  const face: V = [0, -1, 0];
  let plate: { x0: number; x1: number; z0: number; z1: number } | null = null;
  if (kind === "rare") {
    const w = 120;
    const h = 74;
    parts.push(
      part(
        "flag",
        SWALLOWTAIL,
        slab(
          [
            [4, 0, top - 4],
            [4 + w, 0, top - 10],
            [4 + w * 0.68, 0, top - 4 - h / 2],
            [4 + w, 0, top - h + 2],
            [4, 0, top - h],
          ],
          face,
          3,
        ),
        { over: ["pole"] },
      ),
    );
  } else if (kind === "unique") {
    const size = nameSize(px);
    const wide = Math.max(160, (name.length * size * 0.56 + size) / k);
    const tall = (size * 1.5) / k;
    plate = { x0: 6, x1: 6 + wide, z0: top - 20 - tall, z1: top - 20 };
    parts.push(
      part(
        "plate",
        PLATE,
        slab(
          [
            [plate.x0, 0, plate.z0],
            [plate.x1, 0, plate.z0],
            [plate.x1, 0, plate.z1],
            [plate.x0, 0, plate.z1],
          ],
          face,
          4,
        ),
        { over: ["pole"] },
      ),
    );
  } else {
    const r = 46;
    parts.push(
      part(
        "disc",
        kind === "add" ? PALE_DISC : DARK_DISC,
        loft(
          { o: [0, -6, top - r - 6], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] },
          [
            [0, r, r],
            [5, r, r],
          ],
          14,
        ),
        { over: ["pole"] },
      ),
    );
  }
  const ops: Op[] = [{ k: "fill", pts: ellipse(2 * k, 1 * k, 16 * k, 6 * k, 10), c: SHADE }];
  ops.push(...solidOps(parts, k, isSmall(px), inkOf(px)));
  if (plate) {
    const size = nameSize(px);
    const cx = ((plate.x0 + plate.x1) / 2) * k;
    const cy = -((plate.z0 + plate.z1) / 2) * k;
    ops.push({ k: "text", s: name, x: cx, y: cy, size, c: INK });
  }
  return drawing(`marker/${kind}/${name}@${px}`, ops);
}
