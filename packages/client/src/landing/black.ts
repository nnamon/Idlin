// The horde's black on a landing, from the sighting through the march: the
// tiles the sim has covered at a tick (packages/sim/src/front.ts). Ground the
// front never takes out on the landing (woods, water, rock, the rim) is crept
// into from the ground round it (`blackTimes`), and the country past the map's
// edge is held from the sighting, so the black closes on every side. The
// lookdev scenes paint it as one dark plane with bodies along its edge
// (`paintBlack`, `bodiesAt`). The live landing draws the held land as the same
// ground at dusk and the black as the horde's bodies on it (`horde`): clumps
// at the front, packs behind them as the black gathers, and a few packs walking
// in from far out, each body following the front toward the city.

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
import { type Facing, type Family, LEADER, type Pose } from "../lookdev/c-monster.ts";
import { COUNTRY_X, COUNTRY_Y, contours, type Grid, PAD, smooth, tileHash } from "./ground.ts";
import { BLACK } from "./palette.ts";
import { DEPTH, SHEAR, toScreen, type View } from "./project.ts";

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
      // Past the map's drawn edge, the land's edge, the country is held from the sighting:
      // the edge's own woods, water and rock, the rim and what lies beyond. Inside it, a tile
      // takes the black's tick.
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

/**
 * Ticks the dusk takes to sweep in over the country at the sighting, from SWEEP_REACH out to the
 * map. The country the widest camera shows lies within about 30 tile widths of the open ground,
 * so the sweep crosses the frame over three seconds or more.
 */
export const SWEEP = 36;
/**
 * How far out from the open ground the sweep starts, in tile widths on screen (a tile's depth
 * on screen is DEPTH of its width); past that the country is dusk from the sighting.
 */
export const SWEEP_REACH = 34;

/**
 * When the live landing draws each tile at dusk, over the map and the country round it:
 * `padX` and `padY` tiles past the map each way, row by row, `w` by `h`.
 */
export interface Dusk {
  readonly w: number;
  readonly h: number;
  readonly padX: number;
  readonly padY: number;
  readonly at: Float64Array;
  /** The tick the sweep passes each tile, by its distance alone, the map's tiles too. */
  readonly sweep: Float64Array;
}

/** Steps to a tile's neighbours that come before it in a row-by-row walk, out to two tiles. */
const BACK: readonly (readonly [number, number])[] = [
  [-1, 0],
  [-2, -1],
  [-1, -1],
  [0, -1],
  [1, -1],
  [2, -1],
  [-1, -2],
  [1, -2],
];

/**
 * The tick each tile turns to dusk on the live landing. A tile of the map turns at the black's
 * own tick (`heldAt`'s). A tile of the country past it turns at the later of that and the
 * sweep's, SIGHTING + SWEEP * (1 - d / SWEEP_REACH), where d is how far the tile is drawn, in
 * tile widths, from ground the black still leaves open at SIGHTING + SWEEP. So at the sighting
 * the dusk comes in over the country from the frame's edge and reaches the map over SWEEP ticks,
 * not in one frame (#892).
 */
const dusks = new WeakMap<Front, Dusk>();
export function duskOf(landing: Landing, front: Front, grid: Grid): Dusk {
  const known = dusks.get(front);
  if (known) return known;
  // The country's bitmap reaches COUNTRY_X past the map's sides along its rows, which run
  // aslant across the tiles' columns by SHEAR.
  const padX = COUNTRY_X + Math.ceil(SHEAR * COUNTRY_Y);
  const padY = COUNTRY_Y;
  const ex = padX - PAD;
  const ey = padY - PAD;
  const w = grid.w + 2 * ex;
  const h = grid.h + 2 * ey;
  const times = blackTimes(landing, front);
  const base = new Float64Array(w * h).fill(SIGHTING);
  for (let gy = 0; gy < grid.h; gy++)
    for (let gx = 0; gx < grid.w; gx++) {
      const i = gy * grid.w + gx;
      if (!grid.inside[i]) continue;
      const x = Math.max(0, Math.min(landing.width - 1, gx - PAD));
      const y = Math.max(0, Math.min(landing.height - 1, gy - PAD));
      base[(gy + ey) * w + gx + ex] = times[y * landing.width + x] as number;
    }
  // How far each tile is drawn from the ground still open when the sweep ends, by a chamfer
  // pass each way over the steps in BACK, each costed at its length on screen.
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++)
    d[i] = (base[i] as number) > SIGHTING + SWEEP ? 0 : Number.POSITIVE_INFINITY;
  const cost = BACK.map(([dx, dy]) => Math.hypot(dx - SHEAR * dy, DEPTH * dy));
  for (let pass = 0; pass < 2; pass++) {
    const s = pass === 0 ? 1 : -1;
    for (let k = 0; k < w * h; k++) {
      const i = pass === 0 ? k : w * h - 1 - k;
      const x = i % w;
      const y = (i - x) / w;
      let best = d[i] as number;
      for (let n = 0; n < BACK.length; n++) {
        const [dx, dy] = BACK[n] as readonly [number, number];
        const nx = x + s * dx;
        const ny = y + s * dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const via = (d[ny * w + nx] as number) + (cost[n] as number);
        if (via < best) best = via;
      }
      d[i] = best;
    }
  }
  const at = new Float64Array(w * h);
  const sweep = new Float64Array(w * h);
  for (let i = 0; i < at.length; i++) {
    const near = 1 - Math.min(d[i] as number, SWEEP_REACH) / SWEEP_REACH;
    sweep[i] = SIGHTING + SWEEP * near;
    // Ground of the map turns when the black takes it, so nothing the sim removes or harms there
    // stands on ground still drawn by day; the sweep runs over the country past it.
    const x = i % w;
    const y = (i - x) / w;
    const gx = x - ex;
    const gy = y - ey;
    if (gx >= 0 && gy >= 0 && gx < grid.w && gy < grid.h && grid.inside[gy * grid.w + gx]) {
      at[i] = base[i] as number;
      continue;
    }
    at[i] = Math.max(base[i] as number, SIGHTING + Math.ceil(SWEEP * near));
  }
  const dusk = { w, h, padX, padY, at, sweep };
  dusks.set(front, dusk);
  return dusk;
}

/** 1 for each tile of `dusk` drawn at dusk at `tick`. */
export function duskMask(dusk: Dusk, tick: number): Uint8Array {
  const out = new Uint8Array(dusk.at.length);
  for (let i = 0; i < out.length; i++) out[i] = (dusk.at[i] as number) <= tick ? 1 : 0;
  return out;
}

/** The index in `dusk` of the tile under (x, y), in tiles of the map, or -1 past it. */
export function duskIndex(dusk: Dusk, x: number, y: number): number {
  const gx = Math.floor(x) + dusk.padX;
  const gy = Math.floor(y) + dusk.padY;
  return gx < 0 || gy < 0 || gx >= dusk.w || gy >= dusk.h ? -1 : gy * dusk.w + gx;
}

/**
 * The tick the sweep passes the tile under (x, y), in tiles of the map, map or country alike,
 * so it runs on without a step across the map's edge; the sighting past the country.
 */
export function sweptAt(dusk: Dusk, x: number, y: number): number {
  const i = duskIndex(dusk, x, y);
  return i < 0 ? SIGHTING : (dusk.sweep[i] as number);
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

/** A body of the horde: one monster, or one swarm of spiders drawn as one bitmap. */
export interface Body {
  readonly family: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  /** Its ground anchor, in tiles. */
  readonly x: number;
  readonly y: number;
  /** The same body from frame to frame. */
  readonly id?: number;
  /** How opaque it is drawn, 1 if not given: bodies fade in and out. */
  readonly alpha?: number;
  /** A hound's build (`BUILDS_OF`), 0 if not given. */
  readonly build?: number;
  /** Set for a swarm: which of the swarm drawings (`bakeSwarm`) it is. */
  readonly swarm?: number;
  /** For a body of `horde`: which kind of group it is in, and that group. */
  readonly kind?: "clump" | "pack" | "walker";
  readonly group?: number;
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
 * The horde's lanes on a landing: RAYS lines out from the city's middle, each sampled every STEP
 * tiles to past the map's corners with the tick the black takes each sample (the tick of the
 * tile under it, as `heldAt` has it). Past the drawn edge the country is held from the sighting;
 * ground the black never takes counts as taken very late. Each lane's front is paced
 * (`bandFront`), and a body of the horde stands on the paced front read at its own angle, so it
 * follows the black's shape and stands on held ground.
 */
export interface Lanes {
  readonly cx: number;
  readonly cy: number;
  /** Each lane's way out from the middle, as a unit vector. */
  readonly ux: Float64Array;
  readonly uy: Float64Array;
  /** How far out each lane's walk in starts at the sighting: up to OUTSIDE tiles past the land's edge. */
  readonly start: Float32Array;
  /** How far out the map's border is on each lane, in tiles: a smooth line round the land's edge. */
  readonly edge: Float32Array;
  /**
   * How much longer the map's border runs than a circle through it, at each lane: 1 where it
   * crosses the lane square on, more where it runs aslant. Groups are spaced along the front by it.
   */
  readonly oblique: Float32Array;
  /** For each lane, the tick the black takes each sample, from the middle outward. */
  readonly t: readonly Float64Array[];
  /**
   * For each lane, the samples that are taken later than every sample further out, from the
   * outside in: the front at a tick is just inside the first of these the black doesn't hold.
   */
  readonly records: readonly Int32Array[];
  /** The paced front on every lane at each whole tick from the sighting (`pacedTo`). */
  readonly paced: Float32Array[];
  /** The landing's gather depth and the front's march, for how far the black has gathered. */
  readonly depth: number;
  readonly march: number;
  /** When each tile is drawn at dusk (`duskOf`): a body fades in once the dusk reaches it. */
  readonly dusk: Dusk;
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

/** Ticks over which the horde's count follows the gather's steps. */
const GATHER_SMOOTH = 20;

/**
 * The gathered share averaged over the last GATHER_SMOOTH ticks of the sim's count, so a group
 * joining as the gather deepens comes in over two seconds rather than at one tick's step.
 */
export function gatherSmoothed(lanes: Lanes, tau: number): number {
  let sum = 0;
  for (let k = 0; k <= GATHER_SMOOTH; k++) {
    const t = tau - k;
    const t0 = Math.floor(t);
    const g0 = gatheredShare(lanes, t0);
    sum += g0 + (gatheredShare(lanes, t0 + 1) - g0) * (t - t0);
  }
  return sum / (GATHER_SMOOTH + 1);
}

/** Lanes, a half degree apart. */
export const LANES = 720;
/** Tiles between samples along a lane. */
const STEP = 0.25;
/** The tick given to ground the black never takes. */
const LATE = 1e7;
/**
 * The horde follows the front at no more than PACE tiles a tick: where a run of tiles is taken at
 * once, or a pocket of open ground inside the black closes, the bodies walk across it instead of
 * jumping. A tick is a tenth of a second, so that is 3 tiles a second.
 */
export const PACE = 0.3;
/**
 * Tiles past the map's drawn edge the front's walk in starts from at the sighting: each lane from
 * its own distance between OUTSIDE_LEAST and OUTSIDE, so the horde comes in on every side as an
 * uneven front over the first three seconds, not in step.
 */
const OUTSIDE_LEAST = 2;
const OUTSIDE = 8;
/**
 * Ticks a group of the horde takes to come in, a body at a time, from when the dusk's sweep
 * reaches the near edge of the ground it stands on.
 */
export const ARRIVE = 20;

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
  // passes through counts, even one it only clips at a corner between two samples.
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
  const reach = Math.hypot(Math.max(cx, W - cx) + PAD, Math.max(cy, H - cy) + PAD) + OUTSIDE + 1;
  const n = Math.ceil(reach / STEP);
  const end = (n - 1) * STEP;
  const ux = new Float64Array(LANES);
  const uy = new Float64Array(LANES);
  const start = new Float32Array(LANES);
  const edge = new Float32Array(LANES);
  const t: Float64Array[] = [];
  const records: Int32Array[] = [];
  for (let j = 0; j < LANES; j++) {
    const a = (j * Math.PI * 2) / LANES;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ux[j] = dx;
    uy[j] = dy;
    const samples = new Float64Array(n);
    // The last sample on the drawn map, at the land's ragged edge: the walk in starts
    // OUTSIDE_LEAST to OUTSIDE tiles past it.
    let leave = 0;
    for (let k = 0; k < n; k++) {
      const x = cx + dx * k * STEP;
      const y = cy + dy * k * STEP;
      samples[k] = at(x, y);
      if (drawn(Math.floor(x), Math.floor(y))) leave = k;
    }
    // A smooth wander round the lanes, so neighbouring lanes start near each other.
    const wander = 0.5 + 0.3 * Math.sin(a * 3 + 1) + 0.2 * Math.sin(a * 7 + 4);
    const outside = OUTSIDE_LEAST + Math.max(0, Math.min(1, wander)) * (OUTSIDE - OUTSIDE_LEAST);
    start[j] = Math.min(end, (leave + 1) * STEP + outside);
    // Where the lane crosses the map's border: a smooth line round the land's edge, which runs
    // in and out of it by up to a dozen tiles. Groups are spaced along this line, so the edge's
    // bays don't read as length.
    edge[j] = Math.min(
      dx > 0 ? (W - cx) / dx : dx < 0 ? -cx / dx : Number.POSITIVE_INFINITY,
      dy > 0 ? (H - cy) / dy : dy < 0 ? -cy / dy : Number.POSITIVE_INFINITY,
    );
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
  // The edge's length a radian, against its distance: the chord across ARC either side.
  const oblique = new Float32Array(LANES);
  const span = Math.round(ARC / ((Math.PI * 2) / LANES));
  for (let j = 0; j < LANES; j++) {
    const i0 = (j - span + LANES) % LANES;
    const i1 = (j + span) % LANES;
    const r0 = edge[i0] as number;
    const r1 = edge[i1] as number;
    const chord = Math.hypot(
      r1 * (ux[i1] as number) - r0 * (ux[i0] as number),
      r1 * (uy[i1] as number) - r0 * (uy[i0] as number),
    );
    oblique[j] = Math.max(1, Math.min(2.5, chord / (2 * ARC) / Math.max(1, edge[j] as number)));
  }
  const lanes = {
    cx,
    cy,
    ux,
    uy,
    start,
    edge,
    oblique,
    t,
    records,
    paced: [],
    depth: GATHER[landing.citySize],
    march: front.march,
    dusk: duskOf(landing, front, grid),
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
 * The paced front on lane `j`, at whole tick `tick` and the tick before: the front held back to
 * PACE tiles a tick, P(t) = max(F(t), P(t - 1) - PACE). From the sighting it walks in at PACE
 * from the lane's `start`, past the map's edge. Null before the sighting. Like the front, it only
 * moves inward.
 */
export function bandFront(lanes: Lanes, j: number, tick: number): [number, number] | null {
  if (tick < SIGHTING) return null;
  const rows = pacedTo(lanes, tick);
  const now = (rows[tick - SIGHTING] as Float32Array)[j] as number;
  const before =
    tick > SIGHTING
      ? ((rows[tick - SIGHTING - 1] as Float32Array)[j] as number)
      : (lanes.start[j] as number);
  return [now, before];
}

/**
 * The paced front of every lane at every whole tick from the sighting to `tick`, worked out
 * forward from the sighting once and kept, so it is the same whatever order ticks are asked in.
 */
function pacedTo(lanes: Lanes, tick: number): Float32Array[] {
  const rows = lanes.paced;
  while (SIGHTING + rows.length <= tick) {
    const t = SIGHTING + rows.length;
    const prev = rows[rows.length - 1];
    if (!prev) {
      rows.push(Float32Array.from(lanes.start));
      continue;
    }
    const row = new Float32Array(LANES);
    for (let j = 0; j < LANES; j++) {
      // Never back out, never in faster than PACE.
      const was = prev[j] as number;
      row[j] = Math.min(was, Math.max(frontOnRay(lanes, j, t) ?? 0, was - PACE));
    }
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// The horde (#897): the black is the horde's bodies on the land, thick at the front and thin
// further out, and the gather is told by how many there are. Bodies are drawn at the figure's
// scale whatever the camera, so the groups are spaced and sized in drawn pixels at the camera of
// the moment (`px`, a tile's width on screen), and only the depths behind the front are in tiles.

/** Clump slots round the city. */
const CLUMPS = 256;
/**
 * How wide a clump is drawn along the front, bodies and all: CLUMP_TILES tiles on screen, never
 * more than CLUMP_PX, so no run of bodies along the front is longer than six tiles.
 */
const CLUMP_TILES = 4.5;
const CLUMP_PX = 180;
/** The least bare edge between two clumps, on screen. */
const GAP_PX = 52;
/**
 * The bare edge, on screen, under which a clump is held out when the next slot of its rank
 * stands nearer than its arc says (at a corner, or as the march rounds the front), and the
 * pixels more of it over which it then comes in.
 */
const CROWD_PX = 36;
const CROWD_RAMP_PX = 36;
/**
 * The bare edge between clumps, in tiles, at the least: BARE[0] at the sighting, BARE[1] once the
 * black has gathered to the march, and from then on. The wider of this and GAP_PX holds.
 */
const BARE = [4.5, 1.5] as const;
/**
 * The most clumps along the whole front at the sighting and by the march (the drawing budget):
 * on a long front the bare edge between them widens to keep to it.
 */
const CLUMPS_MOST = [60, 100] as const;
/** Bodies in a clump, least and most. */
const CLUMP_N = [6, 20] as const;
/** How far back a clump's bodies stand from the front, least and most, in tiles. */
const CLUMP_DEPTH = [0.35, 2.8] as const;
/**
 * On screen, a body's extent and the room it takes in a clump, across the screen and up it: a
 * body is wider than it is tall, so a clump on a side of the ring that runs up the screen is
 * narrower in tiles than one along the top.
 */
const BODY_ACROSS = 56;
const BODY_UP = 30;
const ROOM_ACROSS = 18;
const ROOM_UP = 9;
/**
 * The share of a level a group takes to come in as the ring closes: it comes in only once the
 * arc to its neighbours holds it and its bare edge, so the bare edge is never under its least.
 */
const LEVEL_IN = 0.5;

/** Pack slots round the city. */
const PACKS = 128;
/** The least gap along the front between two packs: PACK_APART tiles, and PACK_APART_PX. */
const PACK_APART = 8;
const PACK_APART_PX = 150;
/** The most packs round the city at the sighting and by the march: the clock. */
const PACKS_MOST = [3, 24] as const;
/**
 * How far behind the clumps' drawn back edge a pack's nearest body stands, on screen: a body's
 * height, so a clump's bodies don't stand over it, and a gap.
 */
const PACK_CLEAR_PX = 40 + 26;
/** How deep the packs' band is, past its near edge: PACK_BAND tiles, or PACK_BAND_PX if more. */
const PACK_BAND = 5;
const PACK_BAND_PX = 80;
/** The most tiles a body of a pack or a walker stands to either side of its leader. */
const PACK_SIDE = 3.5;
/** On screen, how far apart the bodies of a pack or a walker stand, round its leader. */
const PACK_STEP_PX = 24;

/** Rays a walking pack comes in on, one pack to a ray. */
const WALKERS = 10;
/** A walker's walk: WALK_SPAN tiles in, ending WALK_PAST tiles behind the packs' band. */
const WALK_PAST = 3;
const WALK_SPAN = 24;
const WALK_PACE = 0.05;
/**
 * The least distance from the middle a walker is drawn at, so two on neighbouring rays are never
 * in the same 15 by 15 tiles: at 36 degrees apart, 15 by 15 needs 15 * sqrt(2) / (2 sin 18°).
 */
const WALK_NEAR = 36;
/**
 * The tiles over which a walker fades out as it comes within WALK_NEAR. It closes on the middle
 * at its own pace and the front's, up to 0.35 tiles a tick, so over 10 tiles a pack of five
 * fades a body by about an eighth a quarter tick.
 */
const WALK_FADE = 10;

/**
 * How fast one body of a group fades against the group's own share: at 2 a body takes half of a
 * body's share to come in, and only one body of a group is part faded at a time. A clump of a
 * dozen leaving as the front closes at full pace then fades a body by about a sixth a quarter
 * tick.
 */
const FADE_SHARP = 2;
/** Below this, a fading body isn't drawn, so its eyes never show without the body. */
const FADE_LEAST = 0.08;

/** A body's drawn width on screen, by what it is: the swarm drawings are about a hound wide. */
export const DRAWN_PX = { swarm: 52, fodder: 24, hunter: 46, brute: 56, elite: 60 } as const;
export const drawnWidth = (b: { family: Family; swarm?: number }): number =>
  b.swarm !== undefined ? DRAWN_PX.swarm : DRAWN_PX[b.family];

/** Radians either side over which the map edge's slant is measured (`oblique`). */
const ARC = (4 * Math.PI) / 180;

/** How far either side of the way to the city a body may look: under half an octant. */
const LOOK = 0.38;

/** Tiles a body stands at least behind the paced front, so it is on held ground. */
const LEAD = 0.3;

/**
 * The way the front runs at angle `a`, as a unit vector in tiles: the map's border there
 * (`Lanes.edge`), across TANGENT_SPAN lanes either side, so it turns round a corner over ten
 * degrees. The front closes in roughly parallel to the border, and the border holds still, so
 * groups spaced by it don't shift as the front's own corners come and go.
 */
const TANGENT_SPAN = 10;
export function frontTangent(lanes: Lanes, a: number): [number, number] {
  const da = (Math.PI * 2) / LANES;
  const at = (b: number): [number, number] => {
    const u = ((((b % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / da) % LANES;
    const j0 = Math.floor(u);
    const k = u - j0;
    const r = (lanes.edge[j0] as number) * (1 - k) + (lanes.edge[(j0 + 1) % LANES] as number) * k;
    return [Math.cos(b) * r, Math.sin(b) * r];
  };
  const [x0, y0] = at(a - TANGENT_SPAN * da);
  const [x1, y1] = at(a + TANGENT_SPAN * da);
  const n = Math.hypot(x1 - x0, y1 - y0) || 1;
  return [(x1 - x0) / n, (y1 - y0) / n];
}

/** Trailing zero bits of a slot, the most for slot 0: how long it stays as the ring closes. */
const rank = (j: number): number => (j === 0 ? 30 : Math.log2(j & -j));

/** A member of a group: what it is and where it stands in the group. */
export interface Member {
  readonly family: Family;
  readonly build: number;
  readonly swarm?: number;
  /** Along the front, from -1 to 1 across the group, and back from the front, 0 to 1. */
  readonly side: number;
  readonly back: number;
  readonly hash: number;
}

/** The bodies in a group: a brute or a hound leader to lead a pack, hounds, and swarms. */
function members(seed: number, count: number, lead: boolean): Member[] {
  const out: Member[] = [];
  const h = (k: number): number => tileHash(seed, k, 97);
  let left = count;
  const put = (family: Family, build: number, swarm?: number): void => {
    const k = out.length;
    out.push({
      family,
      build,
      side: (h(10 + k) - 0.5) * 2,
      // Bodies stand thicker toward the front of their group.
      back: h(40 + k) ** 1.4,
      hash: h(70 + k),
      ...(swarm === undefined ? {} : { swarm }),
    });
  };
  if (lead) {
    if (h(1) < 0.4) put("brute", 0);
    else put("hunter", LEADER);
    left--;
  } else if (h(1) < 0.12 && left >= 8) {
    put("brute", 0);
    left--;
  }
  // A pack is about six spiders to three hounds; a clump at the front is mostly spiders, with a
  // hound or two. The spiders go in swarms of four to six, one drawing each.
  let hounds = lead
    ? Math.max(1, Math.round(left * (0.28 + h(2) * 0.12)))
    : 1 + (left >= 12 ? 1 : 0) + (h(2) < 0.3 ? 1 : 0);
  let spiders = left - hounds;
  while (spiders >= 4) {
    const size = spiders >= 10 ? 4 + Math.floor(h(20 + out.length) * 3) : Math.min(6, spiders);
    const variant = size - 4 + 3 * Math.floor(h(30 + out.length) * 2);
    put("fodder", 0, variant);
    spiders -= size;
  }
  hounds += spiders;
  // The hounds of a group take the three builds in turn, so no two beside each other match.
  const first = Math.floor(h(3) * 3);
  for (let i = 0; i < hounds; i++) put("hunter", (first + i) % 3);
  return out;
}

/** How many spiders a swarm drawing holds (`bakeSwarm`): 4, 5 or 6 by its variant. */
export const swarmSize = (variant: number): number => 4 + (variant % 3);

/** The bodies a member counts for: a swarm's spiders, or one. */
const bodiesIn = (m: { swarm?: number }): number =>
  m.swarm === undefined ? 1 : swarmSize(m.swarm);

const clumpCache: Member[][] = [];
/** The members of clump slot `c`, the middle ones first. */
export function clumpOf(c: number): readonly Member[] {
  const hit = clumpCache[c];
  if (hit) return hit;
  const n = CLUMP_N[0] + Math.floor(tileHash(c, 1, 91) * (CLUMP_N[1] - CLUMP_N[0] + 1));
  const out = members(c * 7 + 1, n, false).sort(
    (p, q) => Math.abs(p.side) - Math.abs(q.side) || p.hash - q.hash,
  );
  clumpCache[c] = out;
  return out;
}
const packCache: Member[][] = [];
/** The members of pack slot `p`, its leader first. */
export function packOf(p: number): readonly Member[] {
  const hit = packCache[p];
  if (hit) return hit;
  const n = 3 + Math.floor(tileHash(p, 1, 92) * 6);
  const out = members(p * 7 + 3, n, true);
  packCache[p] = out;
  return out;
}
const walkerCache: Member[][] = [];
function walkerOf(w: number): Member[] {
  const hit = walkerCache[w];
  if (hit) return hit;
  const n = 3 + Math.floor(tileHash(w, 1, 93) * 2);
  const out = members(w * 7 + 5, n, true);
  walkerCache[w] = out;
  return out;
}

/** The poses a body holds while the front stands still, one picked by its hash. */
const HOLDING: Readonly<Record<Family, readonly Pose[]>> = {
  fodder: ["stand", "walk0", "walk1"],
  hunter: ["stalk", "stand", "walk1", "stalk", "walk3"],
  brute: ["stalk", "stand", "walk0"],
  elite: ["stalk", "stand"],
};

/**
 * The horde at tick `tau`, as the sim's front and gather have it, drawn at `px` pixels a tile
 * (art.md, section 3, The horde). Every body stands on the paced front read at its own angle plus
 * its depth, so it walks no faster than PACE and follows the front's shape. Three kinds of group,
 * each slot's members fixed by its hash:
 *
 * - clumps of 6 to 20 bodies, 0 to 3 tiles back, at most CLUMP_TILES wide on screen with at least
 *   GAP_PX of bare edge between them, or BARE tiles if that is wider, which narrows from BARE[0]
 *   at the sighting to BARE[1] by the march; as the ring closes they drop out by rank, a leaving
 *   clump losing its edge bodies first, and a clump holds only as many bodies as it has room for;
 * - packs of 3 to 8 round a brute or a hound leader, behind the clumps' drawn back edge, more of
 *   them the further the black has gathered: the clock;
 * - walking packs further out, one to a ray, always walking in.
 *
 * Every body faces the city, give or take less than half an octant.
 */
export function horde(lanes: Lanes, tau: number, px = 14): Body[] {
  const out: Body[] = [];
  if (tau < SIGHTING) return out;
  const { cx, cy } = lanes;
  const t0 = Math.floor(tau);
  const f = tau - t0;
  const rows = pacedTo(lanes, t0 + 1);
  const at = rows[t0 - SIGHTING] as Float32Array;
  const next = rows[t0 + 1 - SIGHTING] as Float32Array;
  const before = t0 > SIGHTING ? (rows[t0 - 1 - SIGHTING] as Float32Array) : lanes.start;
  const g = gatherSmoothed(lanes, tau);
  const da = (Math.PI * 2) / LANES;
  const TAU = Math.PI * 2;
  // The paced front at angle `a`, between the lanes either side, blended between ticks; and
  // whether it moved over the tick.
  const read = (rowsAt: Float32Array, a: number): number => {
    const u = ((((a % TAU) + TAU) % TAU) / da) % LANES;
    const j0 = Math.floor(u);
    const j1 = (j0 + 1) % LANES;
    const k = u - j0;
    return (rowsAt[j0] as number) * (1 - k) + (rowsAt[j1] as number) * k;
  };
  const frontAt = (a: number): { r: number; moving: boolean } => {
    const now = read(at, a);
    const then = read(next, a);
    return { r: now + (then - now) * f, moving: then < now - 1e-4 || now < read(before, a) - 1e-4 };
  };
  // The front smoothed over two lanes either side, for where a body stands: a body that slides
  // along the front as the ring closes then never steps between two lanes' different depths.
  const smoothAt = (a: number): number => {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += frontAt(a + k * da).r * (3 - Math.abs(k));
    return sum / 9;
  };
  const arc = (a: number, out: number): number =>
    Math.max(1, (frontAt(a).r + out) * read(lanes.oblique, a));
  // Pixels on screen a tile along the front, and back from it, at angle `a`.
  const onScreen = (dx: number, dy: number): number => px * Math.hypot(dx - SHEAR * dy, DEPTH * dy);
  const along = (a: number): number => {
    const [tx, ty] = frontTangent(lanes, a);
    return Math.max(1, onScreen(tx, ty));
  };
  const across = (a: number): number => Math.max(1, onScreen(Math.cos(a), Math.sin(a)));
  // Of a screen extent `x` across and `y` up, the part along the way (dx, dy) in tiles.
  const extent = (dx: number, dy: number, x: number, y: number): number => {
    const sx = dx - SHEAR * dy;
    const sy = DEPTH * dy;
    const n = Math.hypot(sx, sy) || 1;
    return (x * Math.abs(sx) + y * Math.abs(sy)) / n;
  };
  // How far a group of rank `r` is shown at `level`.
  const showing = (r: number, level: number): number =>
    Math.max(0, Math.min(1, (r - level) / LEVEL_IN));

  const place = (
    m: Member,
    a: number,
    side: number,
    back: number,
    alpha: number,
    kind: NonNullable<Body["kind"]>,
    group: number,
    id: number,
    walking: boolean | null,
  ): void => {
    if (alpha < FADE_LEAST) return;
    // Its angle is its group's, turned by how far along the front it stands at the front's
    // distance there.
    const ab = a + side / Math.max(4, smoothAt(a) + LEAD + back);
    const fr = frontAt(ab);
    // Never nearer than the front itself where the smoothing rounds a bulge off.
    const rr = Math.max(smoothAt(ab) + LEAD + back, fr.r + LEAD);
    const x = cx + Math.cos(ab) * rr;
    const y = cy + Math.sin(ab) * rr;
    // Its group comes in behind the dusk's sweep (`arrived`).
    const shown = alpha;
    const moving = walking ?? fr.moving;
    const steps = m.family === "fodder" ? 2 : 4;
    let pose: Pose;
    if (moving) pose = `walk${Math.floor(rr / 0.35 + m.hash * steps) % steps}` as Pose;
    else {
      const holding = HOLDING[m.family];
      pose = holding[Math.floor(m.hash * 997) % holding.length] as Pose;
    }
    // It looks toward the city, give or take less than half an octant by its own hash.
    const look = Math.atan2(cy - y, cx - x) + (tileHash(id, 7, 95) - 0.5) * 2 * LOOK;
    out.push({
      family: m.family,
      pose,
      facing: facingToward(0, 0, Math.cos(look), Math.sin(look)),
      x,
      y,
      id,
      alpha: shown,
      build: m.build,
      ...(m.swarm === undefined ? {} : { swarm: m.swarm }),
      kind,
      group,
    });
  };
  // Of a group's `n` bodies, how opaque the `k`th is when `count` of them are shown.
  const fade = (count: number, k: number): number =>
    Math.max(0, Math.min(1, (count - k) * FADE_SHARP));

  // The front's whole length `out` tiles behind it, measured as `arc` measures it.
  const length = (out: number): number => {
    let sum = 0;
    for (let j = 0; j < LANES; j++) {
      const r = (at[j] as number) + ((next[j] as number) - (at[j] as number)) * f;
      sum += (r + out) * (lanes.oblique[j] as number);
    }
    return sum * da;
  };

  // How far a group at angle `a`, `back` tiles behind the front, has come in behind the dusk's
  // sweep: 0 until the sweep reaches the group's near edge, 1 ARRIVE ticks later. A group's count
  // is scaled by it, so its bodies join one at a time, not as a ring of half-faded bodies.
  const arrived = (a: number, back: number): number => {
    const r = Math.max(smoothAt(a), frontAt(a).r) + LEAD + Math.max(0, back);
    const t = sweptAt(lanes.dusk, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    return Math.max(0, Math.min(1, (tau - t) / ARRIVE));
  };

  // Clumps: shown while the arc to the next slot of their rank holds a clump and its bare edge,
  // both as drawn.
  const least = BARE[0] + (BARE[1] - BARE[0]) * g;
  const most = CLUMPS_MOST[0] + (CLUMPS_MOST[1] - CLUMPS_MOST[0]) * g;
  const fewest = length(1.5) / most;
  const dc = TAU / CLUMPS;
  // A clump's drawn width at angle `b`, in pixels. Where the ring runs aslant on screen, one
  // body can be wider than CLUMP_TILES: a clump is then that body and the few that fit behind it.
  const wideAt = (b: number): number => {
    const [tx, ty] = frontTangent(lanes, b);
    const body = extent(tx, ty, BODY_ACROSS, BODY_UP);
    return Math.min(Math.max(CLUMP_TILES * along(b), body * 1.15), Math.max(CLUMP_PX, body));
  };
  // The tiles along the front a clump at `b` and its bare edge take.
  const takes = (b: number): number => {
    const sb = along(b);
    return (wideAt(b) + Math.max(GAP_PX, least * sb)) / sb;
  };
  // Clump slot `n`'s angle, for any whole `n`, round the ring.
  const slotAngle = (n: number): number =>
    (n + (tileHash(((n % CLUMPS) + CLUMPS) % CLUMPS, 3, 91) - 0.5) * 0.3) * dc;
  // Where the middle of a clump at angle `b` stands on screen, in pixels.
  const middleOf = (b: number): [number, number] => {
    const r = frontAt(b).r + 1.5;
    const x = Math.cos(b) * r;
    const y = Math.sin(b) * r;
    return [(x - SHEAR * y) * px, DEPTH * y * px];
  };
  // How wide and how tall on screen a clump `width` pixels along the front at angle `b` is,
  // its bodies at least a body's box.
  const boxOf = (b: number, width: number): [number, number] => {
    const [tx, ty] = frontTangent(lanes, b);
    const sx = tx - SHEAR * ty;
    const sy = DEPTH * ty;
    const n = Math.hypot(sx, sy) || 1;
    return [
      Math.max(BODY_ACROSS, (width * Math.abs(sx)) / n),
      Math.max(BODY_UP, (width * Math.abs(sy)) / n),
    ];
  };
  for (let c = 0; c < CLUMPS; c++) {
    const a = slotAngle(c);
    const sa = along(a);
    const ta = frontTangent(lanes, a);
    const ra = [Math.cos(a), Math.sin(a)] as const;
    const body = extent(ta[0], ta[1], BODY_ACROSS, BODY_UP);
    const wide = wideAt(a);
    // Near a corner its neighbours can be wider than it is: the spacing holds the widest of
    // the three. They are looked for 1.6 times its room away, since the black gathering in
    // from the bays of the land's edge makes sharp corners in the front.
    const own = takes(a);
    const reach = (own / Math.max(1, frontAt(a).r + 1.5)) * 1.6;
    const spacing = Math.max(own, takes(a - reach), takes(a + reach), fewest);
    // The arc is measured where the clump stands, along the map's edge. Near a corner of the
    // edge, or where the march has rounded the front well inside it, the next slot of its rank
    // can stand nearer on screen than that arc says. Then it is held out while the bare edge
    // between the two clumps' boxes on screen is under CROWD_PX, and comes in over the next
    // CROWD_RAMP_PX of it.
    const step = Math.min(2 ** rank(c), CLUMPS / 4);
    const [x0, y0] = middleOf(a);
    const [ex0, ey0] = boxOf(a, wide);
    let room = Number.POSITIVE_INFINITY;
    for (const nb of [c - step, c + step]) {
      const b = slotAngle(nb);
      const [x1, y1] = middleOf(b);
      const [ex1, ey1] = boxOf(b, wideAt(b));
      const bare = Math.max(
        Math.abs(x1 - x0) - (ex0 + ex1) / 2,
        Math.abs(y1 - y0) - (ey0 + ey1) / 2,
      );
      room = Math.min(room, (bare - CROWD_PX) / CROWD_RAMP_PX);
    }
    const level = Math.log2(spacing / (arc(a, 1.5) * dc));
    const shown = Math.min(showing(rank(c), level), Math.max(0, Math.min(1, room)));
    if (shown <= 0) continue;
    const list = clumpOf(c);
    // The bodies' feet spread over the clump's width less a body's, and over its depth, and it
    // holds as many as that has room for, the middle ones.
    // On screen a step back from the front is not square to it, so the clump's depth lengthens
    // it along the front too: the width left after one body goes first to depth, up to 60%,
    // then to spreading the bodies along.
    const tsx = ta[0] - SHEAR * ta[1];
    const tsy = DEPTH * ta[1];
    const rsx = ra[0] - SHEAR * ra[1];
    const rsy = DEPTH * ra[1];
    const slant = Math.abs(tsx * rsx + tsy * rsy) / (Math.hypot(tsx, tsy) * Math.hypot(rsx, rsy));
    const left = wide - body;
    const deep = Math.min(
      (CLUMP_DEPTH[1] - CLUMP_DEPTH[0]) * across(a),
      (left * 0.6) / Math.max(slant, 0.05),
    );
    const spread = Math.max(0, left - deep * slant);
    const roomF = Math.max(
      2,
      (spread / extent(ta[0], ta[1], ROOM_ACROSS, ROOM_UP) + 1) *
        (deep / extent(ra[0], ra[1], ROOM_ACROSS, ROOM_UP) + 1),
    );
    const n = Math.min(list.length, Math.ceil(roomF));
    const count = shown * arrived(a, CLUMP_DEPTH[0]) * Math.min(list.length, roomF);
    for (let k = 0; k < n; k++) {
      const m = list[k] as Member;
      const side = (m.side * spread) / 2 / sa;
      const back = CLUMP_DEPTH[0] + (m.back * deep) / across(a);
      place(m, a, side, back, fade(count, k), "clump", c, c * 32 + k, null);
    }
  }

  // Packs and walkers stand round their leader on a spiral, so none is another at an offset.
  const round = (k: number, hash: number, a: number): { side: number; back: number } => {
    if (k === 0) return { side: 0, back: 0 };
    const turn = k * 2.39996 + (hash - 0.5) * 2.2;
    const reach =
      PACK_STEP_PX * Math.sqrt(k) * (0.7 + tileHash(k, Math.floor(hash * 1e6), 96) * 0.7);
    return {
      // Where a tile is small on screen, the spread is held to PACK_SIDE tiles, so a pack's
      // edge bodies don't swing round as the ring closes.
      side: Math.max(-PACK_SIDE, Math.min(PACK_SIDE, (Math.cos(turn) * reach * 1.3) / along(a))),
      back: (Math.sin(turn) * reach * 0.6) / across(a),
    };
  };
  // Where the packs' band begins at angle `a`, in tiles behind the front: behind the clumps as
  // drawn, and never nearer than 3 tiles.
  const bandFrom = (a: number): number => Math.max(3, CLUMP_DEPTH[1] + PACK_CLEAR_PX / across(a));
  const bandDeep = (a: number): number => Math.max(PACK_BAND, PACK_BAND_PX / across(a));

  // Packs: the clock. Spaced round the city by how far the black has gathered, so there are
  // PACKS_MOST[0] at the sighting and up to PACKS_MOST[1] by the march, never nearer than
  // PACK_APART.
  const dp = TAU / PACKS;
  const packsOut = PACKS_MOST[0] + (PACKS_MOST[1] - PACKS_MOST[0]) * g;
  for (let p = 0; p < PACKS; p++) {
    const a = (p + (tileHash(p, 3, 92) - 0.5) * 0.5) * dp;
    const depth = bandFrom(a) + 1.5 + tileHash(p, 5, 92) * Math.max(0, bandDeep(a) - 3);
    const gap = Math.max(PACK_APART, PACK_APART_PX / along(a), length(depth) / packsOut);
    const level = Math.log2(gap / (arc(a, depth) * dp));
    const shown = showing(rank(p), level);
    if (shown <= 0) continue;
    // Its bodies join one at a time, the leader first.
    const list = packOf(p);
    const count = shown * arrived(a, depth - 1.5) * list.length;
    list.forEach((m, k) => {
      const at2 = round(k, m.hash, a);
      place(m, a, at2.side, depth + at2.back, fade(count, k), "pack", p, 100000 + p * 16 + k, null);
    });
  }

  // Walkers: one pack to a ray, always walking in, coming in far out a body at a time and going
  // a body at a time as it nears the packs.
  const dw = TAU / WALKERS;
  for (let w = 0; w < WALKERS; w++) {
    const a = (w + (tileHash(w, 3, 93) - 0.5) * 0.3) * dw;
    const phase = tileHash(w, 4, 93);
    const walked = ((tau - SIGHTING) * WALK_PACE) / WALK_SPAN;
    const went = (((phase - walked) % 1) + 1) % 1;
    const from = bandFrom(a) + bandDeep(a) + WALK_PAST;
    const depth = from + went * WALK_SPAN;
    const { r } = frontAt(a);
    const ends = Math.min(went * WALK_SPAN, (1 - went) * WALK_SPAN) / 2;
    const near = (r + depth - WALK_NEAR) / WALK_FADE;
    const shown = Math.max(0, Math.min(1, ends, near));
    if (shown <= 0) continue;
    // Each walk in is a pack of its own: the next comes in far out as this one goes.
    const walk = Math.floor(phase - walked);
    const list = walkerOf(w);
    const count = shown * arrived(a, depth - 1.5) * list.length;
    list.forEach((m, k) => {
      const id = 200000 + (walk & 0xffff) * 256 + w * 16 + k;
      const at2 = round(k, m.hash, a);
      place(m, a, at2.side, depth + at2.back, fade(count, k), "walker", w, id, true);
    });
  }
  return out;
}

/** The paced front at angle `a` (radians, y south) and whole tick `tick`, between the lanes. */
export function pacedAt(lanes: Lanes, a: number, tick: number): number {
  const row = pacedTo(lanes, tick)[tick - SIGHTING] as Float32Array;
  const da = (Math.PI * 2) / LANES;
  const u = (((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / da;
  const j0 = Math.floor(u) % LANES;
  const k = u - Math.floor(u);
  return (row[j0] as number) * (1 - k) + (row[(j0 + 1) % LANES] as number) * k;
}

/** The bodies a list of the horde stands for: a swarm counts its spiders. */
export function bodyCount(list: readonly { readonly swarm?: number }[]): number {
  let n = 0;
  for (const b of list) n += bodiesIn(b);
  return n;
}
