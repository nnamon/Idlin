// The landing's camera on the fixed bearing (the art brief on #753): it holds
// the city on its legs and every citizen out, with at least MARGIN pixels of
// ground beyond the outermost, fitting both axes of the frame. While the city
// is landed it only widens, until the sighting: from then the open ground and a
// band of the black round it are kept in frame too, and as the black closes in
// the camera may come in with it, slowly. It moves on ticks, at most STEP of a tile a tick,
// and the frames between two ticks are drawn between the two cameras.

import { DEPTH, SHEAR, type View } from "./project.ts";

export const MARGIN = 120;
/** The closest the landing is drawn, and the widest, in pixels a tile. */
export const MOST_TILE = 32;
export const LEAST_TILE = 10;
/** A citizen's height on the landing, and the room its plate wants beside it. */
export const FIGURE_PX = 40;
const FIGURE_WIDE = 24;
/** How far the camera's middle moves in a tick at most, in tiles, and how much it widens. */
export const STEP = 0.3;
export const WIDEN = 0.99;

/** A point to keep in frame: a tile position (x east, y south) at height z tiles. */
export type Keep = readonly [x: number, y: number, z: number];

/** Where the camera looks: pixels a tile, and the tile position at the frame's middle. */
export interface Aim {
  readonly tile: number;
  readonly x: number;
  readonly y: number;
}

/** The camera that fits `keep` in a frame `w` by `h`, no closer than `most`. */
export function fit(keep: readonly Keep[], w: number, h: number, most = MOST_TILE): Aim {
  let u0 = Number.POSITIVE_INFINITY;
  let u1 = Number.NEGATIVE_INFINITY;
  let v0 = Number.POSITIVE_INFINITY;
  let v1 = Number.NEGATIVE_INFINITY;
  for (const [x, y, z] of keep) {
    const u = x - SHEAR * y;
    const v = DEPTH * y - z;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  if (!Number.isFinite(u0)) return { tile: most, x: 0, y: 0 };
  const room = (span: number, px: number, fixed: number): number =>
    span <= 1e-6 ? most : (px - 2 * MARGIN - fixed) / span;
  const tile = Math.max(
    LEAST_TILE,
    Math.min(most, room(u1 - u0, w, FIGURE_WIDE), room(v1 - v0, h, FIGURE_PX)),
  );
  // The middle of the box, nudged up by half a figure so the heads have the same room as the feet.
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2 - FIGURE_PX / 2 / tile;
  const y = vm / DEPTH;
  return { tile, x: um + SHEAR * y, y };
}

/** How much closer the camera may come in a tick while the black closes in. */
export const CLOSE = 1.005;

/**
 * One tick's move from `from` toward `to`, limited in pace: never closer, unless `closing` (the
 * black closing in from the sighting on), when it comes in at most CLOSE a tick.
 */
export function follow(from: Aim | null, to: Aim, closing = false): Aim {
  if (!from) return to;
  const tile =
    closing && to.tile > from.tile
      ? Math.min(to.tile, from.tile * CLOSE)
      : Math.min(from.tile, Math.max(to.tile, from.tile * WIDEN));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const far = Math.hypot(dx, dy);
  const k = far > STEP ? STEP / far : 1;
  return { tile, x: from.x + dx * k, y: from.y + dy * k };
}

/** The view for an aim in a frame `w` by `h`, between two aims by `f` (0 to 1). */
export function viewOf(a: Aim, b: Aim, f: number, w: number, h: number): View {
  const tile = a.tile + (b.tile - a.tile) * f;
  const x = a.x + (b.x - a.x) * f;
  const y = a.y + (b.y - a.y) * f;
  return { tile, ox: w / 2 - (x - SHEAR * y) * tile, oy: h / 2 - DEPTH * y * tile };
}
