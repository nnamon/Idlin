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
import { type Drawing, drawing, INK, inkOf, type Op, part, solidOps, unitPx } from "./draw.ts";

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
  // No shadow here: the renderer casts one from the marker's own bitmap, under every figure.
  const ops: Op[] = solidOps(parts, k, inkOf(px));
  if (plate) {
    const size = nameSize(px);
    const cx = ((plate.x0 + plate.x1) / 2) * k;
    const cy = -((plate.z0 + plate.z1) / 2) * k;
    ops.push({ k: "text", s: name, x: cx, y: cy, size, c: INK });
  }
  return drawing(`marker/${kind}/${name}@${px}`, ops);
}

// ---------------------------------------------------------------------------
// The markers as the 3D landing has them (#1001): the same drops and sizes, as lit objects.

/** How far a marker leans on the tick it is planted, in radians. */
export const LEAN = 0.35;
/** Ticks of dust at a marker's foot from the tick it is planted or taken. */
export const DUST_TICKS = 2;

/** Where the unique's plate is on its pole, in citizen heights: its left edge and its top. */
export const PLATE_AT = { x: 6 / TALL, top: MARKER_TALL.unique - 20 / TALL } as const;

/** The unique's plate across and up, in citizen heights, for a citizen `px` tall: as `markerDrawing`. */
export function plateOf(name: string, px: number): [number, number] {
  const k = unitPx(px);
  const size = nameSize(px);
  return [Math.max(160, (name.length * size * 0.56 + size) / k) / TALL, (size * 1.5) / k / TALL];
}

/** A drop as the markers need it: `World["drops"]` has these and more. */
export interface Fallen {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly tick: number;
  readonly kind: string;
  readonly bundle?: unknown;
}

/** A marked drop that left the ground, and the tick it went. */
export interface Taken {
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

/** Whether a drop has a marker on the landing: rare, unique, Add and Acid, never a bundle's. */
export const isMarked = (d: Fallen): boolean =>
  !d.bundle && (MARKED as readonly string[]).includes(d.kind);

/**
 * The marked drops of the last tick's ground (`before`) picked up on `tick` (the ids in
 * `picked`, the tick's pickups), added to the ones in `taken` still raising dust. A drop that
 * leaves the ground any other way raises none.
 */
export function takenSince(
  before: readonly Fallen[],
  picked: readonly number[],
  tick: number,
  taken: readonly Taken[],
): Taken[] {
  const out = taken.filter((t) => t.at <= tick && tick - t.at < DUST_TICKS);
  if (!picked.length) return out;
  const ids = new Set(picked);
  for (const d of before) if (isMarked(d) && ids.has(d.id)) out.push({ x: d.x, y: d.y, at: tick });
  return out;
}

/** One marker on the tick: its kind, its lean, and whether dust is up at its foot. */
export interface Planted {
  readonly drop: Fallen;
  readonly kind: Marked;
  /** Radians off upright, positive toward the east: only on the tick it falls. */
  readonly lean: number;
  /** Ticks since it fell while that is under DUST_TICKS, else null. */
  readonly dust: number | null;
}

/**
 * The markers standing on `tick`: each marked drop, leaning on the tick it fell (east or west by
 * its id) and upright from the next, with dust over those two ticks. A drop is gone on the tick
 * it is taken, so it is simply not among `drops`.
 */
export function plantedAt(drops: readonly Fallen[], tick: number): Planted[] {
  const out: Planted[] = [];
  for (const d of drops) {
    if (!isMarked(d)) continue;
    const age = tick - d.tick;
    out.push({
      drop: d,
      kind: d.kind as Marked,
      lean: age === 0 ? (d.id % 2 === 0 ? LEAN : -LEAN) : 0,
      dust: age >= 0 && age < DUST_TICKS ? age : null,
    });
  }
  return out;
}

/** The unique's name alone, centred on its anchor, for lettering over the 3D plate. */
export function nameDrawing(name: string, px: number): Drawing {
  const size = nameSize(px);
  return drawing(`marker-name/${name}@${size}`, [{ k: "text", s: name, x: 0, y: 0, size, c: INK }]);
}
