// The horde's black on a landing, from the sighting through the march: the
// tiles the sim has covered at a tick (packages/sim/src/front.ts) as one dark
// plane on the ground, its edge traced from the tiles and rounded off like the
// ground's masses. Ground the front never takes out on the landing (woods,
// water, rock, the rim) is crept into from the ground round it (`blackTimes`),
// and the country past the map's edge is held from the sighting, so the black
// closes on every side. Nothing runs ahead of the edge. Bodies stand along it, from the monster
// sheet and awake, facing the city: standing while the black gathers, walking
// once it marches.

import { type Front, type Landing, MARCH, NEVER, SIGHTING, takenAt } from "@idlin/sim";
import type { Facing, Family, Pose } from "../lookdev/c-monster.ts";
import { contours, type Grid, PAD, smooth, tileHash } from "./ground.ts";
import { toScreen, type View } from "./project.ts";

export const BLACK = "#2a2723";

/** Ticks the black takes to creep a tile into ground it never takes. */
const CREEP = 10;

/**
 * When the black is drawn over each tile of a landing. Where the sim's front takes the tile,
 * that tick. Out on the landing it never takes woods, water, rock or the rim, because nothing
 * walks there; those would stand out of the black as islands and a frame round the map, so the
 * black creeps into them from the ground it does take, CREEP ticks a tile. The strip and the
 * yard round the city, which it never takes either, stay open.
 */
const creeps = new WeakMap<Front, Float64Array>();
export function blackTimes(landing: Landing, front: Front): Float64Array {
  const known = creeps.get(front);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const N = W * H;
  const at = new Float64Array(N).fill(Number.POSITIVE_INFINITY);
  const order: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = takenAt(front, i, 0);
    if (Number.isFinite(t)) {
      at[i] = t;
      order.push(i);
    }
  }
  // Dijkstra from every taken tile, by its tick, into the never-taken ground out on the landing.
  order.sort((a, b) => (at[a] as number) - (at[b] as number) || a - b);
  const queue: [number, number][] = order.map((i) => [at[i] as number, i]);
  let head = 0;
  const later: [number, number][] = [];
  let laterHead = 0;
  const next = (): [number, number] | undefined => {
    // Two sorted lists, merged: the taken tiles, and the creep, which only ever goes forward.
    const a = queue[head];
    const b = later[laterHead];
    if (a && (!b || a[0] <= b[0])) {
      head++;
      return a;
    }
    if (b) laterHead++;
    return b;
  };
  for (let item = next(); item; item = next()) {
    const [t, i] = item;
    if (t > (at[i] as number)) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (front.taken[j] !== NEVER || front.out[j] !== 1) continue;
      if (Number.isFinite(takenAt(front, j, 0))) continue;
      const tj = t + CREEP;
      if (tj >= (at[j] as number)) continue;
      at[j] = tj;
      // Kept in order: every creep is the latest so far or ties it.
      let k = later.length;
      while (k > laterHead && (later[k - 1] as [number, number])[0] > tj) k--;
      later.splice(k, 0, [tj, j]);
    }
  }
  creeps.set(front, at);
  return at;
}

/** 1 for each padded tile the black holds at `tick`. */
export function heldAt(landing: Landing, front: Front, grid: Grid, tick: number): Uint8Array {
  const held = new Uint8Array(grid.w * grid.h);
  if (tick < SIGHTING) return held;
  const times = blackTimes(landing, front);
  for (let gy = 0; gy < grid.h; gy++) {
    for (let gx = 0; gx < grid.w; gx++) {
      const i = gy * grid.w + gx;
      // Past the map's drawn edge, the country is held from the sighting. Inside it, a tile takes
      // the black's tick for the nearest tile on the map, so ground the edge reaches out over
      // past the border goes with the border.
      if (!grid.inside[i]) {
        held[i] = 1;
        continue;
      }
      const x = Math.max(0, Math.min(landing.width - 1, gx - PAD));
      const y = Math.max(0, Math.min(landing.height - 1, gy - PAD));
      held[i] = (times[y * landing.width + x] as number) <= tick ? 1 : 0;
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
