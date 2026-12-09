// The horde's black on a landing, from the sighting through the march: the
// tiles the sim has covered at a tick (packages/sim/src/front.ts) as one dark
// plane on the ground, its edge traced from the tiles and rounded off like the
// ground's masses. Ground the front never takes out on the landing (woods,
// water, rock, the rim) is crept into from the ground round it (`blackTimes`),
// and the country past the map's edge is held from the sighting, so the black
// closes on every side. Nothing runs ahead of the edge. Bodies stand along it, from the monster
// sheet in the horde's ink, facing the city: standing while the black gathers,
// walking once it marches. The live landing draws the horde through the whole
// black in clusters (`hordeMarks`): bodies along the edge, a mass of backs
// further in, and eyes deep in it.

import { type Front, type Landing, MARCH, NEVER, SIGHTING, takenAt } from "@idlin/sim";
import type { Facing, Family, Pose } from "../lookdev/c-monster.ts";
import { contours, type Grid, PAD, smooth, tileHash } from "./ground.ts";
import { DEPTH, SHEAR, toScreen, type View } from "./project.ts";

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

/**
 * How deep each padded tile lies in the black, in tiles: 0 on open ground, and for a held tile
 * the distance to the nearest open one (a chamfer pass each way, 1 along a side and 1.4 across
 * a corner).
 */
export function hordeDepth(grid: Grid, held: Uint8Array): Float32Array {
  const { w, h } = grid;
  const far = w + h;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = held[i] ? far : 0;
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= w || y >= h ? far : (d[y * w + x] as number);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!held[i]) continue;
      d[i] = Math.min(
        d[i] as number,
        at(x - 1, y) + 1,
        at(x, y - 1) + 1,
        at(x - 1, y - 1) + 1.4,
        at(x + 1, y - 1) + 1.4,
      );
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!held[i]) continue;
      d[i] = Math.min(
        d[i] as number,
        at(x + 1, y) + 1,
        at(x, y + 1) + 1,
        at(x + 1, y + 1) + 1.4,
        at(x - 1, y + 1) + 1.4,
      );
    }
  return d;
}

/** A cluster of eyes deep in the black: where, how many pairs, and which of the drawings. */
export interface Eyes {
  readonly x: number;
  readonly y: number;
  readonly pairs: number;
  readonly variant: number;
}

/** The horde drawn through the black: bodies in clusters, and eyes where it lies deep. */
export interface Horde {
  readonly bodies: readonly Body[];
  readonly eyes: readonly Eyes[];
}

/** Within this many pixels of the black's edge the horde is whole bodies (art.md, section 3). */
export const EDGE_PX = 60;
/** Out to this many it is a mass of backs and heads; past it, black with eyes. */
export const MASS_PX = 160;
/** About how far apart clusters are, in pixels, so no stretch of black is left empty. */
export const CLUSTER_PX = 100;
/** The share of cluster spots left empty, so clusters have gaps between them. */
const GAPS = 0.2;

/**
 * The horde through the black at `tick`, at `tile` pixels a tile, for landing tiles x0..x1 by
 * y0..y1 (what the frame shows). Clusters stand on a grid of cells in landing tiles, a cell
 * about CLUSTER_PX across, each cluster at its own spot in its cell and some cells left empty,
 * so the clusters are uneven with black between them. Along the edge each is three to seven
 * whole bodies, overlapping, on the black's edge tiles; further in, a mass of three to six, which
 * in the horde's ink shows as backs and heads in paper line; past MASS_PX, a cluster of five to
 * twelve pairs of eyes. Bodies face the city and stand while the black gathers, walking from the
 * march. Nothing is laid on ground the black doesn't hold.
 */
export function hordeMarks(
  landing: Landing,
  grid: Grid,
  held: Uint8Array,
  depth: Float32Array,
  tick: number,
  tile: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Horde {
  const cx = landing.city.x + landing.city.width / 2;
  const cy = landing.city.y + landing.city.height / 2;
  const marching = tick >= MARCH;
  const cell = Math.max(2, Math.round(CLUSTER_PX / tile));
  /** The padded tile under a landing position, clamped to the grid, and how far past it lies. */
  const deepAt = (x: number, y: number): number => {
    const gx = Math.floor(x) + PAD;
    const gy = Math.floor(y) + PAD;
    const kx = Math.max(0, Math.min(grid.w - 1, gx));
    const ky = Math.max(0, Math.min(grid.h - 1, gy));
    const past = Math.hypot(gx - kx, gy - ky);
    if (past > 0) return (depth[ky * grid.w + kx] as number) + past;
    return held[ky * grid.w + kx] ? (depth[ky * grid.w + kx] as number) : 0;
  };
  const body = (x: number, y: number, k: number): Body => {
    const roll = tileHash(Math.floor(x * 7), Math.floor(y * 7), 32 + k);
    const family: Family = roll < 0.5 ? "fodder" : roll < 0.86 ? "hunter" : "brute";
    const steps = family === "fodder" ? 2 : 4;
    const phase = Math.floor(tileHash(Math.floor(x * 5), Math.floor(y * 5), 36) * 4);
    const pose = (
      marching ? `walk${(tick + phase) % steps}` : family === "fodder" ? "stand" : "stalk"
    ) as Pose;
    return { family, pose, facing: facingToward(x, y, cx, cy), x, y };
  };
  const bodies: Body[] = [];
  const eyes: Eyes[] = [];
  /** A cluster of `n` bodies round (x, y), within `r` pixels, only on held ground. */
  const cluster = (x: number, y: number, n: number, r: number, salt: number): void => {
    for (let k = 0; k < n; k++) {
      const a = tileHash(salt, k, 51) * Math.PI * 2;
      const s = r * Math.sqrt(tileHash(salt, k, 52));
      // On screen, then back to the ground: across is true, depth is foreshortened.
      const du = Math.cos(a) * s;
      const dv = Math.sin(a) * s * 0.6;
      const dy = dv / (DEPTH * tile);
      const bx = x + du / tile + SHEAR * dy;
      const by = y + dy;
      if (deepAt(bx, by) <= 0) continue;
      bodies.push(body(bx, by, k));
    }
  };
  // Along the edge: on each cell, the edge tile with the lowest hash, as now, then a cluster
  // round it.
  const best = new Map<number, [number, number, number]>();
  const gx0 = Math.max(1, Math.floor((Math.floor(x0) + PAD) / cell) * cell);
  const gy0 = Math.max(1, Math.floor((Math.floor(y0) + PAD) / cell) * cell);
  const gx1 = Math.min(grid.w - 2, (Math.floor((Math.ceil(x1) + PAD) / cell) + 1) * cell - 1);
  const gy1 = Math.min(grid.h - 2, (Math.floor((Math.ceil(y1) + PAD) / cell) + 1) * cell - 1);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const i = gy * grid.w + gx;
      if (!held[i]) continue;
      const edge = !held[i - 1] || !held[i + 1] || !held[i - grid.w] || !held[i + grid.w];
      if (!edge) continue;
      const h = tileHash(gx, gy, 31);
      const key = Math.floor(gy / cell) * 4096 + Math.floor(gx / cell);
      const had = best.get(key);
      if (!had || h < had[0]) best.set(key, [h, gx, gy]);
    }
  }
  const edgeR = Math.min(EDGE_PX * 0.6, 1.4 * tile + 14);
  for (const [key, [, gx, gy]] of best) {
    if (tileHash(key & 4095, key >> 12, 37 + cell) < GAPS) continue;
    const n = 3 + Math.floor(tileHash(gx, gy, 38) * 5);
    const x = gx - PAD + 0.2 + tileHash(gx, gy, 33) * 0.6;
    const y = gy - PAD + 0.3 + tileHash(gx, gy, 34) * 0.5;
    cluster(x, y, n, edgeR, gy * 4096 + gx);
  }
  // Further in, on every cell of the frame: a mass, or eyes.
  for (let j = Math.floor(y0 / cell) - 1; j <= Math.ceil(y1 / cell); j++) {
    for (let i = Math.floor(x0 / cell) - 1; i <= Math.ceil(x1 / cell); i++) {
      if (tileHash(i, j, 41 + cell) < GAPS) continue;
      const x = (i + 0.15 + 0.7 * tileHash(i, j, 42 + cell)) * cell;
      const y = (j + 0.15 + 0.7 * tileHash(i, j, 43 + cell)) * cell;
      if (x < x0 - cell || x > x1 + cell || y < y0 - cell || y > y1 + cell) continue;
      const deep = deepAt(x, y) * tile;
      if (deep <= EDGE_PX) continue;
      const salt = (j & 0xffff) * 65536 + (i & 0xffff);
      if (deep <= MASS_PX) cluster(x, y, 3 + Math.floor(tileHash(i, j, 44) * 4), 26, salt);
      // Eyes are thick near the edge and thin out deeper in, at most every other cell empty, so
      // no stretch of black is left with nothing in it.
      else if (tileHash(i, j, 47) >= Math.min(0.5, 0.15 + (deep - MASS_PX) / 500))
        eyes.push({
          x,
          y,
          pairs: 5 + Math.floor(tileHash(i, j, 45) * 8),
          variant: Math.floor(tileHash(i, j, 46) * EYE_VARIANTS),
        });
    }
  }
  return { bodies, eyes };
}

/** How many drawings of each size of eye cluster there are. */
export const EYE_VARIANTS = 4;
