// Where figures in a crowd are drawn, apart from where the sim has them to the
// tile (the #824 look pass, items 8, 9 and 12). Pure, so the tests can check
// it.
//
// - Citizens standing aboard spread over the deck from their tiles, so no rank
//   along the rail reads as a parade and no knot hides one figure behind
//   another. The sim can stand dozens on one tile at the ramp's head while the
//   legs plant; they spread out round it across the deck. Every head is kept
//   clear of every other figure in front of it.
// - A fodder pack at rest is drawn as one heap of its bodies, each over its
//   neighbours by a third to a half (art.md section 5, "Fodder is a swarm").
// - Every figure's spot in its tile differs a little by id.

import { tileHash } from "./ground.ts";
import { DEPTH, SHEAR } from "./project.ts";

/** A figure to lay out: its id, and where the sim has it, in tiles. */
export interface Placed {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** The least room between two heads aboard on screen, in pixels: a helm's width and a bit. */
export const HEAD_ROOM = 16;
/** The most room a head is given aboard, when the deck has it to spare. */
export const MOST_ROOM = 44;
/** How hard a figure is pulled back toward its tile each round, and the rounds. */
const PULL = 0.015;
const ROUNDS = 12;

/** A figure's own small offset in its tile, in tiles, by id. */
export function jitterOf(id: number): readonly [number, number] {
  return [(tileHash(id, 7, 901) - 0.5) * 0.4, (tileHash(id, 11, 902) - 0.5) * 0.4];
}

/**
 * Citizens standing aboard, spread over the deck: each starts where it was laid last tick if it
 * hasn't changed tiles (`was`), else on the free spot of an even spread over the deck nearest
 * its tile, then pushed apart until no two heads are closer than the deck's room for each (at
 * least HEAD_ROOM on screen at `tile` pixels a tile), those laid fresh pulled gently toward
 * their tiles, and kept on the deck `box` (x0, y0, x1, y1). Returns where each is drawn, by id.
 */
export function spreadDeck(
  figures: readonly Placed[],
  box: readonly [number, number, number, number],
  tile: number,
  was: ReadonlyMap<number, readonly [number, number]> = new Map(),
): Map<number, [number, number]> {
  const list = [...figures].sort((a, b) => a.id - b.id);
  const n = list.length;
  // The room each head gets: the deck shared out among those on it, between HEAD_ROOM and
  // MOST_ROOM, so a few aboard stand apart with room for their plates and a full deck still
  // shows every head.
  const wide = (box[2] - box[0]) * tile;
  const deep = (box[3] - box[1]) * DEPTH * tile;
  const room = Math.max(
    HEAD_ROOM,
    Math.min(MOST_ROOM, 0.9 * Math.sqrt((wide * deep) / Math.max(1, n) / 0.866)),
  );
  // Spots over the deck, one for each, spread evenly with no rows (the R2 sequence). Each that
  // has no spot from last tick takes the free one nearest its tile, so the crowd keeps the
  // shape the sim gives it as far as the room allows.
  const spots: [number, number][] = [];
  for (let k = 0; k < n; k++)
    spots.push([
      box[0] + (box[2] - box[0]) * ((0.5 + k * 0.7548776662) % 1),
      box[1] + (box[3] - box[1]) * ((0.5 + k * 0.569840291) % 1),
    ]);
  const free = new Set(spots.keys());
  const nearestFree = (x: number, y: number): number => {
    let best = -1;
    let d = Number.POSITIVE_INFINITY;
    for (const k of free) {
      const s = spots[k] as [number, number];
      const e = (s[0] - x) ** 2 + ((s[1] - y) * DEPTH) ** 2;
      if (e < d) {
        d = e;
        best = k;
      }
    }
    return best;
  };
  for (const f of list) {
    const kept = was.get(f.id);
    if (kept) free.delete(nearestFree(kept[0], kept[1]));
  }
  const pts = list.map((f): [number, number] => {
    const kept = was.get(f.id);
    if (kept) return [kept[0], kept[1]];
    const k = nearestFree(f.x, f.y);
    free.delete(k);
    const s = spots[k] as [number, number];
    return [s[0], s[1]];
  });
  const clamp = (p: [number, number]): void => {
    p[0] = Math.max(box[0], Math.min(box[2], p[0]));
    p[1] = Math.max(box[1], Math.min(box[3], p[1]));
  };
  for (const p of pts) clamp(p);
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < n; i++) {
      const p = pts[i] as [number, number];
      for (let j = i + 1; j < n; j++) {
        const q = pts[j] as [number, number];
        const dy = q[1] - p[1];
        const du = (q[0] - p[0] - SHEAR * dy) * tile;
        const dv = DEPTH * dy * tile;
        const d = Math.hypot(du, dv);
        if (d >= room) continue;
        // Apart along the line between them, or sideways if they stand on one point.
        const [ux, uv] = d > 1e-6 ? [du / d, dv / d] : [i % 2 === 0 ? 1 : -1, 0];
        const push = (room - d) / 2;
        const pv = (uv * push) / (DEPTH * tile);
        const pu = (ux * push) / tile + SHEAR * pv;
        p[0] -= pu;
        p[1] -= pv;
        q[0] += pu;
        q[1] += pv;
      }
    }
    // Only those laid fresh this tick are pulled toward their tiles: a pull every tick on those
    // kept from the last would draw the whole crowd back into a knot over the ticks.
    for (let i = 0; i < n; i++) {
      const p = pts[i] as [number, number];
      const f = list[i] as Placed;
      if (!was.has(f.id)) {
        p[0] += (f.x - p[0]) * PULL;
        p[1] += (f.y - p[1]) * PULL;
      }
      clamp(p);
    }
  }
  return new Map(list.map((f, i) => [f.id, pts[i] as [number, number]]));
}

/** Room between two bodies' middles in a heap, as a share of a fodder body's width. */
export const HEAP_STEP = 0.42;
/** A fodder body's width on screen at a 40 px citizen, in pixels. */
export const FODDER_WIDE = 22;

/**
 * A fodder pack at rest drawn as a heap round the middle of where its bodies lie: each body on
 * a sunflower, HEAP_STEP of a body apart, so each overlaps its neighbours by a third to a half.
 * Returns where each is drawn, in tiles, by id.
 */
export function heapOf(bodies: readonly Placed[], tile: number): Map<number, [number, number]> {
  const list = [...bodies].sort((a, b) => a.id - b.id);
  if (list.length === 0) return new Map();
  const cx = list.reduce((s, b) => s + b.x, 0) / list.length;
  const cy = list.reduce((s, b) => s + b.y, 0) / list.length;
  const step = HEAP_STEP * FODDER_WIDE;
  return new Map(
    list.map((b, k): [number, [number, number]] => {
      const r = step * Math.sqrt(k);
      const a = k * 2.39996;
      // On screen, then back to the ground: across is true, depth is foreshortened.
      const du = Math.cos(a) * r;
      const dv = Math.sin(a) * r * 0.7;
      const dy = dv / (DEPTH * tile);
      const dx = du / tile + SHEAR * dy;
      return [b.id, [cx + dx, cy + dy]];
    }),
  );
}
