// The horde's black on a landing, from the sighting through the march: the
// tiles the sim has covered at a tick (packages/sim/src/front.ts) as one dark
// plane on the ground, its edge traced from the tiles and rounded off like the
// ground's masses. The ground past the map's edge is held from the sighting.
// Nothing runs ahead of the edge. Bodies stand along it, from the monster
// sheet and awake, facing the city: standing while the black gathers, walking
// once it marches.

import { type Front, type Landing, MARCH, SIGHTING, takenAt } from "@idlin/sim";
import type { Facing, Family, Pose } from "../lookdev/c-monster.ts";
import { contours, type Grid, PAD, smooth, tileHash } from "./ground.ts";
import { toScreen, type View } from "./project.ts";

export const BLACK = "#2a2723";

/** 1 for each padded tile the black holds at `tick`. */
export function heldAt(landing: Landing, front: Front, grid: Grid, tick: number): Uint8Array {
  const held = new Uint8Array(grid.w * grid.h);
  if (tick < SIGHTING) return held;
  for (let gy = 0; gy < grid.h; gy++) {
    for (let gx = 0; gx < grid.w; gx++) {
      const x = gx - PAD;
      const y = gy - PAD;
      const on = x >= 0 && y >= 0 && x < landing.width && y < landing.height;
      held[gy * grid.w + gx] = on ? (takenAt(front, y * landing.width + x, 0) <= tick ? 1 : 0) : 1;
    }
  }
  return held;
}

/** The black's plane at `tick`, painted over a baked ground. */
export function paintBlack(
  g: CanvasRenderingContext2D,
  v: View,
  grid: Grid,
  held: Uint8Array,
): void {
  const rings = contours(held, grid.w, grid.h).map((r) => smooth(r));
  if (rings.length === 0) return;
  const p = new Path2D();
  for (const ring of rings) {
    ring.forEach(([gx, gy], i) => {
      const [sx, sy] = toScreen(v, gx - PAD, gy - PAD);
      if (i === 0) p.moveTo(sx, sy);
      else p.lineTo(sx, sy);
    });
    p.closePath();
  }
  g.fillStyle = BLACK;
  g.fill(p, "evenodd");
}

/** A body of the horde on the black's edge. */
export interface Body {
  readonly family: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  /** Its ground anchor, in tiles. */
  readonly x: number;
  readonly y: number;
}

const FACING_BY_OCTANT: readonly Facing[] = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];

/** The facing nearest the way from (x, y) toward (tx, ty), in tiles with y south. */
export function facingToward(x: number, y: number, tx: number, ty: number): Facing {
  const a = Math.atan2(ty - y, tx - x);
  const octant = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return FACING_BY_OCTANT[octant] as Facing;
}

/**
 * Bodies along the black's edge at `tick`: on edge tiles inside the map, one in every few,
 * facing the city. They stand while the black gathers and walk from the march, a drawing a
 * tick, the lead foot set by where they stand.
 */
export function bodiesAt(
  landing: Landing,
  grid: Grid,
  held: Uint8Array,
  tick: number,
  spacing = 1,
): Body[] {
  // At most one body to a `spacing`-tile square of the edge, so a zoomed-out map shows the mass, not a wall.
  const best = new Map<number, [number, number, number]>();
  const cx = landing.city.x + landing.city.width / 2;
  const cy = landing.city.y + landing.city.height / 2;
  const marching = tick >= MARCH;
  for (let gy = 1; gy < grid.h - 1; gy++) {
    for (let gx = 1; gx < grid.w - 1; gx++) {
      const i = gy * grid.w + gx;
      if (!held[i]) continue;
      const x = gx - PAD;
      const y = gy - PAD;
      if (x < 0 || y < 0 || x >= landing.width || y >= landing.height) continue;
      const edge = !held[i - 1] || !held[i + 1] || !held[i - grid.w] || !held[i + grid.w];
      if (!edge) continue;
      const h = tileHash(gx, gy, 31);
      const cell = Math.floor(gy / spacing) * 4096 + Math.floor(gx / spacing);
      const had = best.get(cell);
      if (!had || h < had[0]) best.set(cell, [h, gx, gy]);
    }
  }
  const out: Body[] = [];
  for (const [cell, [h, gx, gy]] of best) {
    if (h > 0.42 && tileHash(cell & 4095, cell >> 12, 35) > 0.55) continue;
    const roll = tileHash(gx, gy, 32);
    const family: Family = roll < 0.55 ? "fodder" : roll < 0.88 ? "hunter" : "brute";
    const steps = family === "fodder" ? 2 : 4;
    const pose = (
      marching ? `walk${(tick + gx + gy) % steps}` : family === "fodder" ? "stand" : "stalk"
    ) as Pose;
    const bx = gx - PAD + 0.2 + tileHash(gx, gy, 33) * 0.6;
    const by = gy - PAD + 0.3 + tileHash(gx, gy, 34) * 0.5;
    out.push({ family, pose, facing: facingToward(bx, by, cx, cy), x: bx, y: by });
  }
  return out;
}
