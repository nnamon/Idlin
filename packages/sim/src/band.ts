// Where the black gathers along a landing's rim and ways in (docs/slice.md,
// section 1, "The front"): for each tile, how far in from the rim's band the
// black has to gather to hold it, over open ground. front.ts builds the front
// on it, and laying.ts keeps posts off the band the black takes at the
// sighting (`homeWay`). It is apart from front.ts so that laying.ts can read
// it without importing the world.

import { type CitySize, type Landing, RIM, STRIP } from "./landing.ts";
import { openGround } from "./laying.ts";
import { NEIGHBOURS } from "./map.ts";
import { createRng, nextInt } from "./rng.ts";

/** For each tile, how many steps it is from the yard over every tile, as the generator counts the strip. */
export function fromYard(landing: Landing): Int32Array {
  const W = landing.width;
  const H = landing.height;
  const steps = new Int32Array(W * H).fill(-1);
  const queue: number[] = [];
  landing.districtAt.forEach((d, i) => {
    if (d !== 0) return;
    steps[i] = 0;
    queue.push(i);
  });
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (steps[j] !== -1) continue;
      steps[j] = (steps[i] as number) + 1;
      queue.push(j);
    }
  }
  return steps;
}

/** A walk over `open` from `starts`, 4-connected: the steps to each tile (-1 where it does not reach), and the order it reached them. */
export function walk(
  W: number,
  H: number,
  open: (i: number) => boolean,
  starts: readonly number[],
): { dist: Int32Array; order: number[] } {
  const dist = new Int32Array(W * H).fill(-1);
  const order = [...starts];
  for (const s of starts) dist[s] = 0;
  for (let head = 0; head < order.length; head++) {
    const i = order[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (dist[j] !== -1 || !open(j)) continue;
      dist[j] = (dist[i] as number) + 1;
      order.push(j);
    }
  }
  return { dist, order };
}

/** A row of the gather in the units `gatherOf` counts: a tenth of a row each. */
export const ROW = 10;
/** The least and the most a step of the gather costs, in tenths of a row. */
export const STEP_LEAST = 4;
export const STEP_MOST = 20;
/** Tiles between the points of the coarse and the fine line the gather's step costs are laid on. */
const COARSE = 12;
const FINE = 4;
/** How many times dearer a step onto woods, water or rock is than onto open ground. */
export const CLOSED = 2;

/**
 * What a step onto each tile costs the gather, in tenths of a row, from
 * STEP_LEAST to STEP_MOST. Each tile takes the cost of its place along the
 * side of the map it is nearest: a coarse and a fine line of seeded values,
 * blended between their points, two parts to one, so the cost changes along
 * a side and not in from it. Where it is cheap the black runs in further by
 * the march, and the same in every row, so each side's values are spread
 * evenly by rank along it: every side has as many cheap stretches as dear
 * ones, and none gathers much deeper than another at any depth.
 */
export function stepCosts(landing: Landing): Uint8Array {
  const W = landing.width;
  const H = landing.height;
  const rng = createRng(landing.seed ^ 0x6a7e);
  const spread = STEP_MOST - STEP_LEAST + 1;
  // For each side, north, east, south and west, the cost at each place along it.
  const along = [W, H, W, H].map((n) => {
    const line = (k: number): number[] =>
      Array.from({ length: Math.floor(n / k) + 2 }, () => nextInt(rng, 256));
    const coarse = line(COARSE);
    const fine = line(FINE);
    const at = (v: number[], k: number, a: number): number => {
      const l = Math.floor(a / k);
      const f = a - l * k;
      return Math.floor(((v[l] as number) * (k - f) + (v[l + 1] as number) * f) / k);
    };
    const value = Array.from({ length: n }, (_, a) =>
      Math.floor((at(coarse, COARSE, a) * 2 + at(fine, FINE, a)) / 3),
    );
    // Rank each place among the side's: the value's share of the side below it, out of 256.
    const count = new Int32Array(256);
    for (const v of value) count[v] = (count[v] as number) + 1;
    const rank = new Int32Array(256);
    let below = 0;
    for (let v = 0; v < 256; v++) {
      const here = count[v] as number;
      rank[v] = Math.min(255, Math.floor(((2 * below + here) * 128) / n));
      below += here;
    }
    return value.map((v) => STEP_LEAST + Math.floor(((rank[v] as number) * spread) / 256));
  });
  const cost = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // The side the tile is nearest, the first of north, east, south and west on a tie.
      const d = [y, W - 1 - x, H - 1 - y, x];
      const side = d.indexOf(Math.min(...d));
      cost[y * W + x] = (along[side] as number[])[side % 2 === 0 ? x : y] as number;
    }
  return cost;
}

/** How deep the black gathers along the rim by the march: G, by city (docs/slice.md, section 1). */
export const GATHER: Readonly<Record<CitySize, number>> = Object.freeze({ 1: 6, 2: 7 });
/** The most a side's step costs are scaled by in `gatherCosts`, in hundredths, either way. */
const SCALE_LEAST = 60;
const SCALE_MOST = 160;
/** Rounds of `gatherCosts`' scaling, and the spread between sides it stops at, in tenths. */
const ROUNDS = 2;
const EVEN = 12;
/** Rows past the sighting's band where a step of the gather costs a row to NEAR_MOST tenths. */
const NEAR = 3;
const NEAR_MOST = 30;

/** The side of the map a tile is nearest, 0 to 3 for north, east, south and west, the first on a tie. */
function sideOf(W: number, H: number, i: number): number {
  const x = i % W;
  const y = (i - x) / W;
  const d = [y, W - 1 - x, H - 1 - y, x];
  return d.indexOf(Math.min(...d));
}

/**
 * For each tile, how many steps it is in from the land's edge, four ways over every tile: 0 on
 * the rim, gaps and all, and past the land's edge (`Landing.outside`), 1 beside them, and so on.
 */
const inFromEdge = new WeakMap<Landing, Int32Array>();
export function fromEdge(landing: Landing): Int32Array {
  const known = inFromEdge.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const starts: number[] = [];
  for (let i = 0; i < W * H; i++) {
    const x = i % W;
    const y = (i - x) / W;
    if (landing.outside[i] === true || Math.min(x, y, W - 1 - x, H - 1 - y) < RIM) starts.push(i);
  }
  const { dist } = walk(W, H, () => true, starts);
  inFromEdge.set(landing, dist);
  return dist;
}

/**
 * Where the gather starts, and at what cost. Ground on the rim and the row inside it is the band
 * the black takes at the sighting, at 0. Ground beside the land's edge further in is gathered as
 * if stepped onto from the edge, at its own step's cost, so the black's first row runs along the
 * land's edge. It is not part of the band: where the edge leaves a neck of ground a tile or two
 * wide, a band there would shut the ground behind it at the sighting.
 */
function gatherStarts(
  landing: Landing,
  onGround: (i: number) => boolean,
  cost: Uint8Array,
): [number, number][] {
  const W = landing.width;
  const H = landing.height;
  const edge = fromEdge(landing);
  const starts: [number, number][] = [];
  for (let i = 0; i < W * H; i++) {
    if (!onGround(i) || (edge[i] as number) > 1) continue;
    const x = i % W;
    const y = (i - x) / W;
    starts.push([i, Math.min(x, y, W - 1 - x, H - 1 - y) <= RIM ? 0 : (cost[i] as number)]);
  }
  return starts;
}

/**
 * The least cost from `starts`, each at its own cost, to each tile, a step costing the tile
 * stepped onto's `cost`, CLOSED times that onto closed ground; -1 where no step goes. By buckets:
 * a step, or a start, costs at most `most`, so one more bucket than that in a ring holds every
 * cost still to settle.
 */
function leastCost(
  W: number,
  H: number,
  open: readonly boolean[],
  starts: readonly (readonly [number, number])[],
  cost: Uint8Array,
): Int32Array {
  const N = W * H;
  let most = 0;
  for (let i = 0; i < N; i++) most = Math.max(most, (cost[i] as number) * CLOSED);
  const dist = new Int32Array(N).fill(-1);
  const ring: number[][] = Array.from({ length: most + 1 }, () => []);
  let left = 0;
  for (const [i, d] of starts) {
    dist[i] = d;
    (ring[d] as number[]).push(i);
    left++;
  }
  for (let d = 0; left > 0; d++) {
    const slot = d % ring.length;
    const bucket = ring[slot] as number[];
    ring[slot] = [];
    for (const i of bucket) {
      left--;
      if (dist[i] !== d) continue;
      const x = i % W;
      const y = (i - x) / W;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        const nd = d + (cost[j] as number) * (open[j] === true ? 1 : CLOSED);
        const was = dist[j] as number;
        if (was !== -1 && was <= nd) continue;
        dist[j] = nd;
        (ring[nd % ring.length] as number[]).push(j);
        left++;
      }
    }
  }
  return dist;
}

/** The plate's open ground without its posts, and which of it the black can take. */
function gatherGround(landing: Landing): {
  open: readonly boolean[];
  onGround: (i: number) => boolean;
} {
  const ground = openGround(landing);
  const yard = fromYard(landing);
  return {
    open: ground.open,
    onGround: (i) =>
      ground.open[i] === true && (ground.walk[i] as number) >= 0 && (yard[i] as number) > STRIP,
  };
}

/**
 * The step costs the gather walks by: `stepCosts`, with each side's scaled
 * so that the black it holds at the march, per tile of the side's length,
 * is within EVEN of every other side's. Woods, water and rock along one side
 * would otherwise leave it less to hold. The scale is worked out from the
 * walk itself, in at most ROUNDS rounds, and never takes a cost under
 * STEP_LEAST.
 */
const costsOf = new WeakMap<Landing, Uint8Array>();
export function gatherCosts(landing: Landing): Uint8Array {
  const known = costsOf.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const N = W * H;
  const { open, onGround } = gatherGround(landing);
  // Within NEAR rows of the rim or the land's edge, past the sighting's band, a step costs a row
  // to NEAR_MOST, the same stretches dear as further in, so the black there gathers no faster
  // than a row at a time and the ways along the edge close no sooner for it, while its edge
  // still runs in unevenly from the start.
  const edge = fromEdge(landing);
  const near = new Uint8Array(N);
  for (let i = 0; i < N; i++) near[i] = (edge[i] as number) <= NEAR + 1 ? 1 : 0;
  const floored = (i: number, c: number): number => Math.max(near[i] === 1 ? ROW : STEP_LEAST, c);
  const base = stepCosts(landing).map((c, i) =>
    near[i] === 1
      ? ROW + Math.floor(((c - STEP_LEAST) * (NEAR_MOST - ROW)) / (STEP_MOST - STEP_LEAST))
      : c,
  );
  const reach = ROW * GATHER[landing.citySize] - ROW + 1;
  const scale = [100, 100, 100, 100];
  let cost = base;
  for (let round = 0; round < ROUNDS; round++) {
    const dist = leastCost(W, H, open, gatherStarts(landing, onGround, cost), cost);
    const held = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const d = dist[i] as number;
      if (!onGround(i) || d < 0 || d >= reach) continue;
      const s = sideOf(W, H, i);
      held[s] = (held[s] as number) + 1;
    }
    // Per hundred tiles of the side's length, so that the sides compare as integers.
    const per = held.map((n, s) => Math.floor((n * 100) / (s % 2 === 0 ? W : H)));
    const lo = Math.max(1, Math.min(...per));
    const hi = Math.max(...per);
    if (hi * 10 <= lo * EVEN) break;
    const mean = Math.max(1, Math.floor(per.reduce((a, b) => a + b, 0) / 4));
    for (let s = 0; s < 4; s++)
      scale[s] = Math.max(
        SCALE_LEAST,
        Math.min(SCALE_MOST, Math.floor(((scale[s] as number) * (per[s] as number)) / mean)),
      );
    const next = new Uint8Array(N);
    // The near rows keep their costs, which are already even from side to side by rank, so that
    // the early gather stays as even as the rows were.
    for (let i = 0; i < N; i++)
      next[i] =
        near[i] === 1
          ? (base[i] as number)
          : floored(
              i,
              Math.floor(((base[i] as number) * (scale[sideOf(W, H, i)] as number)) / 100),
            );
    cost = next;
  }
  costsOf.set(landing, cost);
  return cost;
}

/**
 * For each tile, how deep in the black gathers before it holds it, in tenths
 * of a row (ROW to a row); -1 for tiles the black never takes. The rim's
 * ground and the row inside it, which hold the ways in at the gaps, are 0:
 * the black holds them from the sighting. From there, and from the land's
 * edge (`gatherStarts`), the gather walks out, each step costing what
 * `gatherCosts` gives and twice that onto woods, water or rock, so the first
 * step past the band or the edge is ROW or more and the black's edge runs in
 * further on some stretches than on others.
 */
const gathers = new WeakMap<Landing, Int32Array>();
export function gatherOf(landing: Landing): Int32Array {
  const known = gathers.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const N = W * H;
  const { open, onGround } = gatherGround(landing);
  const cost = gatherCosts(landing);
  const dist = leastCost(W, H, open, gatherStarts(landing, onGround, cost), cost);
  const out = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    if (!onGround(i)) continue;
    const d = dist[i] as number;
    // Ground no walk from the band reaches is gathered as deep as anything.
    // A row at a row's cost each is held when the old count of rows would hold it: row r at
    // 10 r + 9.
    out[i] = d < 0 ? 0x7fff : d === 0 ? 0 : d + ROW - 1;
  }
  gathers.set(landing, out);
  return out;
}
