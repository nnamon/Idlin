// The horde's black on a landing, from the sighting through the march: the
// tiles the sim has covered at a tick (packages/sim/src/front.ts) as one dark
// plane on the ground, its edge traced from the tiles and rounded off like the
// ground's masses. Ground the front never takes out on the landing (woods,
// water, rock, the rim) is crept into from the ground round it (`blackTimes`),
// and the country past the map's edge is held from the sighting, so the black
// closes on every side. Nothing runs ahead of the edge. Bodies stand along it, from the monster
// sheet in the horde's ink, facing the city: standing while the black gathers,
// walking once it marches. The live landing draws the black as a violet haze
// over the land and the horde as a band a few tiles deep behind the front
// (`hordeBand`), each body walking in with the front along its own ray toward
// the city.

import {
  type Front,
  GATHER,
  gathered,
  type Landing,
  MARCH,
  NEVER,
  ROW,
  SIGHTING,
  takenAt,
} from "@idlin/sim";
import type { Facing, Family, Pose } from "../lookdev/c-monster.ts";
import { contours, type Grid, PAD, smooth, tileHash } from "./ground.ts";
import { BLACK } from "./palette.ts";
import { toScreen, type View } from "./project.ts";

export { BLACK };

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
  /** The same body from frame to frame, for those of the band. */
  readonly id?: number;
  /** How opaque it is drawn, 1 if not given: the band fades bodies in and out. */
  readonly alpha?: number;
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
 * The horde's lanes on a landing. The band stands in RAYS rays out from the city's middle, a body
 * to each of ROWS rows, and each body keeps to its own lane: a line out from the middle at its own
 * angle, sampled every STEP tiles to past the map's corners, with the tick the black takes each
 * sample: the tick of the tile under it, as `heldAt` has it, so the band stands on tiles the haze
 * covers. Past the drawn edge the country is held from the sighting; ground the black never takes
 * counts as taken very late. The band's pace (`bandFront`) smooths the front's steps.
 */
export interface Lanes {
  readonly cx: number;
  readonly cy: number;
  /** Each lane's way out from the middle, as a unit vector. */
  readonly ux: Float64Array;
  readonly uy: Float64Array;
  /** How far out each lane's walk in starts at the sighting: up to OUTSIDE tiles past the map's edge. */
  readonly start: Float64Array;
  /** For each lane, the tick the black takes each sample, from the middle outward. */
  readonly t: readonly Float64Array[];
  /**
   * For each lane, the samples that are taken later than every sample further out, from the
   * outside in: the front at a tick is just inside the first of these the black doesn't hold.
   */
  readonly records: readonly Int32Array[];
  /** The band's paced front on every lane at each whole tick from the sighting (`pacedTo`). */
  readonly paced: Float64Array[];
  /** The landing's gather depth and the front's march, for how far the black has gathered. */
  readonly depth: number;
  readonly march: number;
}

/**
 * How far the black has gathered at tick `tau`, from 0 at the sighting to 1 at the march and
 * after, by the sim's own count (`gathered`), which steps a tenth of a row at a time.
 */
export function gatheredShare(lanes: Lanes, tau: number): number {
  const G = lanes.depth;
  if (G <= 1) return 1;
  const now = gathered(G, lanes.march, Math.floor(tau));
  return Math.max(0, Math.min(1, (now - ROW) / (ROW * (G - 1))));
}

/** Rays the band is laid along. */
export const RAYS = 160;
/** Rows of the band once the black has gathered to the march: three at the sighting. */
export const ROWS = 5;
/**
 * Where the band's rows stand behind the front, in tiles: the first row's distance, and the gap
 * between rows at the sighting and once the black has gathered to the march. As it gathers the
 * rows close up behind the first. The first stays far enough back that, less its jitter, a body
 * stays on held ground where the black's edge is ragged.
 */
const LEAD = 0.9;
const GAP = [0.8, 0.55] as const;
/** How far the gather has to come, from 0 at the sighting to 1 at the march, for rows 4 and 5 to show. */
const JOINS = [0.2, 0.55] as const;
/** How much of the gather a joining row takes to fade in. */
const JOINING = 0.25;
/** Lanes, one to each body: lane `j * ROWS + q` is ray j's row q. */
export const LANES = RAYS * ROWS;
/** Tiles between samples along a lane. */
const STEP = 0.25;
/** The least gap along the front between two bodies of a row, in tiles. */
const SPACING = 1;
/** The tick given to ground the black never takes. */
const LATE = 1e7;
/**
 * The band follows the front at no more than PACE tiles a tick: where a run of tiles is taken at
 * once, or a pocket of open ground inside the black closes, the bodies walk across it instead of
 * jumping. A tick is a tenth of a second, so that is 3 tiles a second.
 */
export const PACE = 0.3;
/**
 * Tiles past the map's drawn edge the band starts its walk in from at the sighting: each body
 * from its own distance between OUTSIDE_LEAST and OUTSIDE, so that it comes in on every side as
 * an uneven front over the first three seconds, not in step.
 */
const OUTSIDE_LEAST = 2;
const OUTSIDE = 8;
/** Ticks the band takes to fade in from the sighting. */
const ARRIVE = 10;
/** Tiles of the band's walk over which a ray thinned out as the ring closes fades away. */
const THIN = 1.5;

const lanesOf = new WeakMap<Front, Lanes>();
export function hordeLanes(landing: Landing, front: Front, grid: Grid): Lanes {
  const known = lanesOf.get(front);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const times = blackTimes(landing, front);
  // As `heldAt` reads it: past the drawn edge, held from the sighting; between the map and the
  // drawn edge, the nearest tile on the map.
  const drawn = (x: number, y: number): boolean => {
    const gx = x + PAD;
    const gy = y + PAD;
    return gx >= 0 && gy >= 0 && gx < grid.w && gy < grid.h && grid.inside[gy * grid.w + gx] === 1;
  };
  const tileT = (x: number, y: number): number => {
    if (!drawn(x, y)) return SIGHTING;
    const mx = Math.max(0, Math.min(W - 1, x));
    const my = Math.max(0, Math.min(H - 1, y));
    const t = times[my * W + mx] as number;
    return Number.isFinite(t) ? t : LATE;
  };
  // A sample reads the latest of the tiles within half a step of it, so that every tile the lane
  // passes through counts, even one it only clips at a corner between two samples: where the
  // black's edge is ragged, a body standing there would otherwise be on open ground.
  const E = STEP / 2;
  const at = (x: number, y: number): number =>
    Math.max(
      tileT(Math.floor(x - E), Math.floor(y - E)),
      tileT(Math.floor(x + E), Math.floor(y - E)),
      tileT(Math.floor(x - E), Math.floor(y + E)),
      tileT(Math.floor(x + E), Math.floor(y + E)),
    );
  const cx = landing.city.x + landing.city.width / 2;
  const cy = landing.city.y + landing.city.height / 2;
  // Past the grid's corners, so every lane ends out of the drawn map and OUTSIDE tiles beyond.
  const reach =
    Math.hypot(Math.max(cx, W - cx) + PAD, Math.max(cy, H - cy) + PAD) +
    OUTSIDE +
    LEAD +
    GAP[0] * (ROWS - 1) +
    1;
  const n = Math.ceil(reach / STEP);
  const end = (n - 1) * STEP;
  const ux = new Float64Array(LANES);
  const uy = new Float64Array(LANES);
  const start = new Float64Array(LANES);
  const t: Float64Array[] = [];
  const records: Int32Array[] = [];
  const da = (Math.PI * 2) / RAYS;
  for (let j = 0; j < RAYS; j++)
    for (let q = 0; q < ROWS; q++) {
      const lane = j * ROWS + q;
      // The rows stagger: the middle row half a ray over, and every body a little off its ray.
      const a = (j + (q % 2) * 0.5 + (tileHash(j, q, 61) - 0.5) * 0.4) * da;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      ux[lane] = dx;
      uy[lane] = dy;
      const samples = new Float64Array(n);
      // The last sample on the drawn map: the walk in starts OUTSIDE_LEAST to OUTSIDE tiles past it.
      let leave = 0;
      for (let k = 0; k < n; k++) {
        const x = cx + dx * k * STEP;
        const y = cy + dy * k * STEP;
        samples[k] = at(x, y);
        if (drawn(Math.floor(x), Math.floor(y))) leave = k;
      }
      const outside = OUTSIDE_LEAST + tileHash(j, q, 65) * (OUTSIDE - OUTSIDE_LEAST);
      start[lane] = Math.min(end, (leave + 1) * STEP + outside);
      t.push(samples);
      const rec: number[] = [];
      let most = Number.NEGATIVE_INFINITY;
      for (let k = n - 1; k >= 0; k--)
        if ((samples[k] as number) > most) {
          most = samples[k] as number;
          rec.push(k);
        }
      records.push(Int32Array.from(rec));
    }
  const lanes = {
    cx,
    cy,
    ux,
    uy,
    start,
    t,
    records,
    paced: [],
    depth: GATHER[landing.citySize],
    march: front.march,
  };
  lanesOf.set(front, lanes);
  return lanes;
}

/**
 * Where the front crosses lane `j` at tick `tau` (fractional ticks allowed), in tiles from the
 * middle: the outermost point the black doesn't yet hold, or null if it holds nothing on the lane.
 * It only ever moves inward as `tau` grows.
 */
export function frontOnRay(lanes: Lanes, j: number, tau: number): number | null {
  const t = lanes.t[j] as Float64Array;
  const rec = lanes.records[j] as Int32Array;
  // The records' ticks rise from the outside in: the first above `tau`, by bisection.
  let lo = 0;
  let hi = rec.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((t[rec[mid] as number] as number) > tau) hi = mid;
    else lo = mid + 1;
  }
  if (lo === rec.length) return null;
  const k = rec[lo] as number;
  if (k === t.length - 1) return null;
  const inner = t[k] as number;
  const outer = t[k + 1] as number;
  const f = Math.max(0, Math.min(1, (tau - outer) / (inner - outer)));
  return (k + 1 - f) * STEP;
}

/**
 * The front the band follows on lane `j`, at whole tick `tick` and the tick before: the front
 * held back to PACE tiles a tick, P(t) = max(F(t), P(t - 1) - PACE). From the sighting the band
 * walks in at PACE from the lane's `start`, past the map's edge. Null before the sighting. Like
 * the front, it only moves inward.
 */
export function bandFront(lanes: Lanes, j: number, tick: number): [number, number] | null {
  if (tick < SIGHTING) return null;
  const rows = pacedTo(lanes, tick);
  const now = (rows[tick - SIGHTING] as Float64Array)[j] as number;
  const before =
    tick > SIGHTING
      ? ((rows[tick - SIGHTING - 1] as Float64Array)[j] as number)
      : (lanes.start[j] as number);
  return [now, before];
}

/**
 * The paced front of every lane at every whole tick from the sighting to `tick`, worked out
 * forward from the sighting once and kept, so it is the same whatever order ticks are asked in.
 */
function pacedTo(lanes: Lanes, tick: number): Float64Array[] {
  const rows = lanes.paced;
  while (SIGHTING + rows.length <= tick) {
    const t = SIGHTING + rows.length;
    const prev = rows[rows.length - 1];
    if (!prev) {
      rows.push(Float64Array.from(lanes.start));
      continue;
    }
    const row = new Float64Array(LANES);
    for (let j = 0; j < LANES; j++) {
      // Never back out, never in faster than PACE.
      const was = prev[j] as number;
      row[j] = Math.min(was, Math.max(frontOnRay(lanes, j, t) ?? 0, was - PACE));
    }
    rows.push(row);
  }
  return rows;
}

/** Trailing zero bits of a ray's index, the most for ray 0: how long it stays as the ring closes. */
const rank = (j: number): number => (j === 0 ? 30 : Math.log2(j & -j));

/**
 * The horde at tick `tau`: a band ROWS deep behind the front and nothing deeper in the black.
 * Each body keeps to its own lane, so its place is a smooth function of time, never more than
 * PACE tiles a tick: it walks in from past the map's edge at the sighting, follows the front as
 * it advances and stands while it holds, with the walk's step set by how far it has come. As the
 * ring closes the band thins by ray, so bodies along it stay about SPACING apart; a thinned ray's
 * bodies fade out over THIN tiles of their walk.
 */
export function hordeBand(lanes: Lanes, tau: number): Body[] {
  const out: Body[] = [];
  if (tau < SIGHTING) return out;
  const { cx, cy } = lanes;
  const da = (Math.PI * 2) / RAYS;
  // The paced front at the whole ticks either side, blended.
  const t0 = Math.floor(tau);
  const f = tau - t0;
  const rows = pacedTo(lanes, t0 + 1);
  const at = rows[t0 - SIGHTING] as Float64Array;
  const next = rows[t0 + 1 - SIGHTING] as Float64Array;
  const before = t0 > SIGHTING ? (rows[t0 - 1 - SIGHTING] as Float64Array) : lanes.start;
  const arrive = Math.max(0, Math.min(1, (tau - SIGHTING) / ARRIVE));
  // How far the black has gathered, blended between whole ticks: the rows close up behind the
  // first and rows 4 and 5 fade in behind as it does.
  const g0 = gatheredShare(lanes, t0);
  const g = g0 + (gatheredShare(lanes, t0 + 1) - g0) * f;
  const gap = GAP[0] + (GAP[1] - GAP[0]) * g;
  const shown = [1, 1, 1, ...JOINS.map((s) => Math.max(0, Math.min(1, (g - s) / JOINING)))];
  for (let j = 0; j < RAYS; j++) {
    const thinAt = j === 0 ? Number.NEGATIVE_INFINITY : SPACING / (da * 2 ** rank(j));
    for (let q = 0; q < ROWS; q++) {
      const lane = j * ROWS + q;
      const depth = LEAD + gap * q;
      const now = at[lane] as number;
      const ahead = next[lane] as number;
      const r = now + (ahead - now) * f;
      const alpha = Math.min(
        arrive,
        shown[q] as number,
        Math.max(0, Math.min(1, (r - thinAt) / THIN)),
      );
      if (alpha <= 0) continue;
      const moving = (before[lane] as number) - now > 0.004 || now - ahead > 0.004;
      const rr = r + depth + (tileHash(j, q, 62) - 0.5) * 0.5;
      const x = cx + (lanes.ux[lane] as number) * rr;
      const y = cy + (lanes.uy[lane] as number) * rr;
      const roll = tileHash(j, q, 63);
      const family: Family = roll < 0.5 ? "fodder" : roll < 0.86 ? "hunter" : "brute";
      const steps = family === "fodder" ? 2 : 4;
      const stride = Math.floor(rr / 0.35 + tileHash(j, q, 64) * steps);
      const pose = (
        moving ? `walk${stride % steps}` : family === "fodder" ? "stand" : "stalk"
      ) as Pose;
      out.push({ family, pose, facing: facingToward(x, y, cx, cy), x, y, id: lane, alpha });
    }
  }
  return out;
}
