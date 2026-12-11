// Where the country's pieces stand on the 3D landing, and which of their builds each one takes
// (#951, #980): trees filling the woods; rock as a low body over each run of rock tiles, with
// pieces of five builds on its high ground and scree and boulders between; and grass in tufts
// near the masses, the water and the places.
// Nothing larger than a path stone stands on ground the sim lets a figure stand on. Pure, so it
// can be tested without a renderer; woods.ts and rock.ts build the pieces.

import { fbm, hash2, rng } from "./look.ts";

/** What the layout reads of the field (ground.ts). */
export interface LayField {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly terrain: readonly string[];
  readonly out: Uint8Array;
  /** 1 where the sim lets a figure stand. */
  readonly walk: Uint8Array;
  /** 0 under the city and round its feet, rising to 1 away from them, blurred. */
  readonly flat: Float32Array;
}

export interface TreeSpot {
  readonly x: number;
  readonly y: number;
  readonly pine: boolean;
  /** Which build of its kind (`TREE_BUILDS` of each). */
  readonly build: number;
  /** About 1; the tree's height and spread go with it. */
  readonly size: number;
  /** Turned about its trunk, in radians. */
  readonly turn: number;
  /** Lean toward east and south, in radians. */
  readonly leanX: number;
  readonly leanY: number;
  /** Its colour's brightness, about 1. */
  readonly tone: number;
}

/** A point in tiles, east and south. */
export type Pt = readonly [number, number];

/** The five builds of a piece of rock (docs/art.md, section 8). */
export const ROCK_BUILDS = ["crag", "tooth", "slab", "pair", "boulder"] as const;
export type RockBuild = (typeof ROCK_BUILDS)[number];

/**
 * One piece of rock standing on an outcrop's body: its footprint, a broken polygon round (x, y)
 * that nothing of the piece reaches past, how tall it stands over the body, and its build.
 */
export interface RockPiece {
  readonly x: number;
  readonly y: number;
  readonly outline: readonly Pt[];
  readonly tall: number;
  readonly build: RockBuild;
  /** The way the build's own feature looks (a crag's low corner, a tooth's point, a slab's low side, a pair's split), radians from east toward south. */
  readonly turn: number;
  /** How far its top leans east and south, as a share of its height. */
  readonly leanX: number;
  readonly leanY: number;
  readonly seed: number;
  /** The outcrop it stands on, and the run of rock (its beds) that outcrop is part of. */
  readonly outcrop: number;
  readonly run: number;
  /** The outcrop's first piece, on its high point. */
  readonly main: boolean;
}

/**
 * The beds of one run of rock: every surface of it, the body and the pieces, is banded on the
 * one plane coordinate `z + (x cos angle + y sin angle) dip`, cut every `step` from `phase`.
 */
export interface Beds {
  readonly angle: number;
  readonly dip: number;
  readonly step: number;
  readonly phase: number;
}

export interface Boulder {
  readonly x: number;
  readonly y: number;
  /** Its radius, in tiles. */
  readonly size: number;
  readonly seed: number;
  /** The group it lies in. */
  readonly group: number;
}

export interface Tuft {
  readonly x: number;
  readonly y: number;
  readonly build: number;
  readonly size: number;
  readonly turn: number;
  readonly tone: number;
}

/**
 * The low bodies the rock pieces stand on, one over each run of rock tiles: per field tile, the
 * run it belongs to (-1 for none) and how far the body rises over the ground at the tile's
 * middle. The lift is zero on the run's edge tiles and `OFF_ROCK` off them; `liftAt` reads it.
 */
export interface RockBodies {
  readonly run: Int32Array;
  readonly lift: Float32Array;
  readonly beds: Beds[];
}

export interface Country3 {
  readonly trees: TreeSpot[];
  readonly pieces: RockPiece[];
  readonly bodies: RockBodies;
  readonly boulders: Boulder[];
  readonly tufts: Tuft[];
}

/** Builds of each kind of tree; a tree never takes the build of a neighbour of its kind. */
export const TREE_BUILDS = 12;
/** Builds of a grass tuft. */
export const TUFT_BUILDS = 6;
/** How near two trees are neighbours, in tiles. */
export const NEIGHBOUR = 1.8;
/** Spacing of the grid trees are jittered from, in tiles. */
const TREE_STEP = 0.8;
/** How far a boulder reaches from its middle, in its sizes (rock.ts's widest build). */
export const BOULDER_REACH = 1.65;
/** Stones up to this size may lie on a path's sides. */
export const PATH_STONE = 0.12;
/** The tallest a piece of rock stands over its body, in tiles. */
export const ROCK_TALL = 3.4;
/** The highest a body of rock rises over the ground, in tiles. */
export const BODY_LIFT = 2.2;
/** A body's lift on ground that is not rock: under the ground. */
export const OFF_ROCK = -0.25;
/** Pieces nearer than their two reaches and this are neighbours, and differ in build. */
export const PIECE_NEAR = 1.5;

const WOOD = new Set(["tree", "dark_tree"]);
const OPEN = new Set(["grass", "deep_grass", "shore", "bank"]);

/**
 * Trees over the woods: on the map, one at nearly every point of the grid on a wood tile, with
 * an occasional clearing and a thinner ring at the wood's edge; past the land's edge, thinner.
 */
function layTrees(f: LayField): TreeSpot[] {
  const out: TreeSpot[] = [];
  const near = new Map<string, TreeSpot[]>();
  const stood = new Uint8Array(f.w * f.h);
  const cell = (x: number, y: number): string =>
    `${Math.floor(x / NEIGHBOUR)},${Math.floor(y / NEIGHBOUR)}`;
  const wood = (i: number, j: number): boolean =>
    i >= 0 && j >= 0 && i < f.w && j < f.h && WOOD.has(f.terrain[j * f.w + i] as string);
  const sidesOf = (i: number, j: number): number =>
    [wood(i + 1, j), wood(i - 1, j), wood(i, j + 1), wood(i, j - 1)].filter(Boolean).length;
  /** A tree at (x, y), hashed by (ci, cj), unless a clearing or the thin edge leaves it out. */
  const tree = (ci: number, cj: number, x: number, y: number): void => {
    const i = Math.floor(x) - f.x0;
    const j = Math.floor(y) - f.y0;
    if (!wood(i, j)) return;
    const t = f.terrain[j * f.w + i] as string;
    const past = f.out[j * f.w + i] === 1;
    const sides = sidesOf(i, j);
    const rim = sides < 4;
    // The clump noise opens a clearing now and then inside a wood, more of them past the
    // land's edge, and the wood's edge is thinner; a wood a tile or two across keeps its trees.
    const clump = fbm(x * 0.16, y * 0.16, 403, 3);
    if (!rim && clump < (past ? 0.36 : 0.3)) return;
    if (rim && sides >= 2 && hash2(ci, cj, 404) < (past ? 0.55 : 0.4)) return;
    if (past && hash2(ci, cj, 405) < 0.2) return;
    const pine = t === "dark_tree" ? hash2(ci, cj, 406) < 0.85 : hash2(ci, cj, 406) < 0.18;
    const size = Math.min(
      1.35,
      Math.max(0.7, 0.8 + hash2(ci, cj, 407) * 0.35 + (clump - 0.5) * 0.5 - (rim ? 0.1 : 0)),
    );
    // A build no tree of its kind near it has taken.
    const by: TreeSpot[] = [];
    const kx = Math.floor(x / NEIGHBOUR);
    const ky = Math.floor(y / NEIGHBOUR);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        for (const s of near.get(`${kx + dx},${ky + dy}`) ?? [])
          if (s.pine === pine && Math.hypot(s.x - x, s.y - y) < NEIGHBOUR) by.push(s);
    let build = Math.floor(hash2(ci, cj, 408) * TREE_BUILDS);
    for (let k = 0; k < TREE_BUILDS && by.some((s) => s.build === build); k++)
      build = (build + 5) % TREE_BUILDS;
    const spot: TreeSpot = {
      x,
      y,
      pine,
      build,
      size,
      turn: hash2(ci, cj, 409) * Math.PI * 2,
      leanX: (hash2(ci, cj, 410) - 0.5) * 0.24,
      leanY: (hash2(ci, cj, 411) - 0.5) * 0.24,
      tone: 0.86 + hash2(ci, cj, 412) * 0.26,
    };
    out.push(spot);
    stood[j * f.w + i] = 1;
    const key = cell(x, y);
    const list = near.get(key);
    if (list) list.push(spot);
    else near.set(key, [spot]);
  };
  const ni = Math.ceil(f.w / TREE_STEP);
  const nj = Math.ceil(f.h / TREE_STEP);
  for (let cj = 0; cj < nj; cj++)
    for (let ci = 0; ci < ni; ci++)
      tree(
        ci,
        cj,
        f.x0 + (ci + 0.1 + hash2(ci, cj, 401) * 0.8) * TREE_STEP,
        f.y0 + (cj + 0.1 + hash2(ci, cj, 402) * 0.8) * TREE_STEP,
      );
  // A strip of wood a tile wide can fall between the grid's points: a tree in each tile missed.
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++)
      if (!stood[j * f.w + i] && wood(i, j) && sidesOf(i, j) <= 1)
        tree(
          ni + i,
          nj + j,
          i + f.x0 + 0.3 + hash2(i, j, 413) * 0.4,
          j + f.y0 + 0.3 + hash2(i, j, 414) * 0.4,
        );
  return out;
}

/** Whether a point is inside a polygon. */
export function insidePoly(poly: readonly Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [ax, ay] = poly[a] as Pt;
    const [bx, by] = poly[b] as Pt;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Points along a polygon's edges `step` apart, and over its inside on a grid `step` apart. */
export function polySamples(poly: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let a = 0; a < poly.length; a++) {
    const [ax, ay] = poly[a] as Pt;
    const [bx, by] = poly[(a + 1) % poly.length] as Pt;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    x0 = Math.min(x0, ax);
    y0 = Math.min(y0, ay);
    x1 = Math.max(x1, ax);
    y1 = Math.max(y1, ay);
  }
  for (let y = y0 + step / 2; y < y1; y += step)
    for (let x = x0 + step / 2; x < x1; x += step) if (insidePoly(poly, x, y)) out.push([x, y]);
  return out;
}

/**
 * Each tile of a run's distance from its middle to the edge of the run, in tiles, by a chamfer
 * of steps 1 and √2 between tile middles: 0.5 on the edge tiles. Off the field counts as more of
 * the same ground. In the run's order.
 */
function distIn(f: LayField, tiles: readonly number[], runOf: Int32Array, id: number): number[] {
  let i0 = f.w;
  let j0 = f.h;
  let i1 = 0;
  let j1 = 0;
  for (const k of tiles) {
    i0 = Math.min(i0, k % f.w);
    i1 = Math.max(i1, k % f.w);
    j0 = Math.min(j0, Math.floor(k / f.w));
    j1 = Math.max(j1, Math.floor(k / f.w));
  }
  // The box round the run, a tile wider: a tile not in the run is 0 from the edge.
  i0--;
  j0--;
  i1++;
  j1++;
  const bw = i1 - i0 + 1;
  const bh = j1 - j0 + 1;
  const d = new Float32Array(bw * bh);
  for (let j = 0; j < bh; j++)
    for (let i = 0; i < bw; i++) {
      const fi = i + i0;
      const fj = j + j0;
      const off = fi < 0 || fj < 0 || fi >= f.w || fj >= f.h;
      d[j * bw + i] = off || runOf[fj * f.w + fi] === id ? 1e6 : 0;
    }
  const R2 = Math.SQRT2;
  const at = (i: number, j: number): number =>
    i < 0 || j < 0 || i >= bw || j >= bh ? 1e6 : (d[j * bw + i] as number);
  for (let j = 0; j < bh; j++)
    for (let i = 0; i < bw; i++) {
      const k = j * bw + i;
      d[k] = Math.min(
        d[k] as number,
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
        at(i - 1, j - 1) + R2,
        at(i + 1, j - 1) + R2,
      );
    }
  for (let j = bh - 1; j >= 0; j--)
    for (let i = bw - 1; i >= 0; i--) {
      const k = j * bw + i;
      d[k] = Math.min(
        d[k] as number,
        at(i + 1, j) + 1,
        at(i, j + 1) + 1,
        at(i + 1, j + 1) + R2,
        at(i - 1, j + 1) + R2,
      );
    }
  return tiles.map((k) =>
    Math.min(40, (d[(Math.floor(k / f.w) - j0) * bw + (k % f.w) - i0] as number) - 0.5),
  );
}

/** The connected runs of marked tiles, four ways. */
function runsOf(f: LayField, ok: (k: number) => boolean): number[][] {
  const seen = new Uint8Array(f.w * f.h);
  const runs: number[][] = [];
  for (let start = 0; start < f.w * f.h; start++) {
    if (seen[start] || !ok(start)) continue;
    const tiles = [start];
    seen[start] = 1;
    for (let q = 0; q < tiles.length; q++) {
      const k = tiles[q] as number;
      const i = k % f.w;
      for (const n of [k - 1, k + 1, k - f.w, k + f.w]) {
        if (n < 0 || n >= seen.length || (n === k - 1 && i === 0) || (n === k + 1 && i === f.w - 1))
          continue;
        if (!seen[n] && ok(n)) {
          seen[n] = 1;
          tiles.push(n);
        }
      }
    }
    runs.push(tiles);
  }
  return runs;
}

/**
 * A run of tiles split into outcrops of about `per` tiles each: seeds picked deep in the run and
 * far from each other, and every tile given to the nearest seed through the run.
 */
function splitRun(f: LayField, tiles: readonly number[], per: number, salt: number): number[][] {
  const k = Math.max(1, Math.round(tiles.length / per));
  if (k === 1) return [[...tiles]];
  const at = new Map(tiles.map((t, n) => [t, n]));
  const step = (t: number, fn: (n: number) => void): void => {
    const i = t % f.w;
    for (const n of [t - 1, t + 1, t - f.w, t + f.w]) {
      if ((n === t - 1 && i === 0) || (n === t + 1 && i === f.w - 1)) continue;
      const m = at.get(n);
      if (m !== undefined) fn(m);
    }
  };
  const dist = new Int32Array(tiles.length).fill(1 << 30);
  const seeds: number[] = [];
  let pick = Math.floor(hash2(tiles[0] as number, salt, 560) * tiles.length);
  for (let s = 0; s < k; s++) {
    seeds.push(pick);
    dist[pick] = 0;
    const queue = [pick];
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q] as number;
      step(tiles[n] as number, (m) => {
        if ((dist[m] as number) > (dist[n] as number) + 1) {
          dist[m] = (dist[n] as number) + 1;
          queue.push(m);
        }
      });
    }
    let far = -1;
    for (let n = 0; n < tiles.length; n++) {
      const score = (dist[n] as number) + hash2(tiles[n] as number, salt, 561) * 0.9;
      if (score > far) {
        far = score;
        pick = n;
      }
    }
  }
  const own = new Int32Array(tiles.length).fill(-1);
  const queue: number[] = [];
  seeds.forEach((n, s) => {
    own[n] = s;
    queue.push(n);
  });
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q] as number;
    step(tiles[n] as number, (m) => {
      if (own[m] === -1) {
        own[m] = own[n] as number;
        queue.push(m);
      }
    });
  }
  const out: number[][] = seeds.map(() => []);
  tiles.forEach((t, n) => {
    out[own[n] as number]?.push(t);
  });
  return out.filter((o) => o.length);
}

/** A broken footprint round (cx, cy): six to nine corners, straight runs between them. */
function outlineOf(
  cx: number,
  cy: number,
  r: number,
  stretch: number,
  angle: number,
  rnd: () => number,
): Pt[] {
  const n = 6 + Math.floor(rnd() * 4);
  const a = r * Math.sqrt(stretch);
  const b = r / Math.sqrt(stretch);
  const notch = rnd() < 0.6 ? Math.floor(rnd() * n) : -1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const t = ((k + (rnd() - 0.5) * 0.7) / n) * Math.PI * 2;
    const rr = (0.8 + rnd() * 0.25) * (k === notch ? 0.66 : 1);
    const ex = Math.cos(t) * a * rr;
    const ey = Math.sin(t) * b * rr;
    out.push([cx + ex * cos - ey * sin, cy + ex * sin + ey * cos]);
  }
  return out;
}

/** A polygon scaled about (cx, cy). */
const scaled = (poly: readonly Pt[], cx: number, cy: number, s: number): Pt[] =>
  poly.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s] as Pt);

/** The widest a polygon is across. */
function across(poly: readonly Pt[]): number {
  let most = 0;
  for (const [ax, ay] of poly)
    for (const [bx, by] of poly) most = Math.max(most, Math.hypot(ax - bx, ay - by));
  return most;
}

/**
 * The polygon scaled about its middle as large as it can be, up to its own size, with every
 * point of it at least `margin` inside tiles `ok` allows; null if not even a small one fits.
 */
function fitPoly(
  f: LayField,
  poly: readonly Pt[],
  cx: number,
  cy: number,
  ok: (k: number) => boolean,
  margin: number,
): Pt[] | null {
  const allowed = (x: number, y: number): boolean => {
    for (const [dx, dy] of [
      [-margin, -margin],
      [margin, -margin],
      [-margin, margin],
      [margin, margin],
    ] as const) {
      const i = Math.floor(x + dx) - f.x0;
      const j = Math.floor(y + dy) - f.y0;
      if (i < 0 || j < 0 || i >= f.w || j >= f.h || !ok(j * f.w + i)) return false;
    }
    return true;
  };
  const fits = (s: number): boolean =>
    polySamples(scaled(poly, cx, cy, s), 0.15).every(([x, y]) => allowed(x, y));
  if (fits(1)) return [...poly];
  let lo = 0.12;
  if (!fits(lo)) return null;
  let hi = 1;
  for (let n = 0; n < 7; n++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return scaled(poly, cx, cy, lo);
}

/** Whether a disc of radius `r` lies on tiles `ok` allows. */
function discFits(
  f: LayField,
  x: number,
  y: number,
  r: number,
  ok: (k: number) => boolean,
): boolean {
  // Every tile the disc reaches into, by the nearest point of the tile to its middle.
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const nx = Math.max(tx, Math.min(tx + 1, x));
      const ny = Math.max(ty, Math.min(ty + 1, y));
      if (Math.hypot(nx - x, ny - y) >= r) continue;
      const i = tx - f.x0;
      const j = ty - f.y0;
      if (i < 0 || j < 0 || i >= f.w || j >= f.h || !ok(j * f.w + i)) return false;
    }
  return true;
}

/**
 * A group of boulders round a point, one large and the rest smaller; a stone that would reach
 * onto ground `ok` refuses is made smaller to fit, or left out.
 */
function boulderGroup(
  f: LayField,
  x: number,
  y: number,
  big: number,
  n: number,
  seed: number,
  group: number,
  ok: (k: number) => boolean,
  into: Boulder[],
): void {
  const put = (bx: number, by: number, size: number, s: number): void => {
    for (const k of [1, 0.7, 0.45]) {
      if (size * k < 0.07) return;
      if (discFits(f, bx, by, size * k * BOULDER_REACH, ok)) {
        into.push({ x: bx, y: by, size: size * k, seed: s, group });
        return;
      }
    }
  };
  put(x, y, big, seed);
  for (let k = 1; k < n; k++) {
    const ang = hash2(seed, k, 501) * Math.PI * 2;
    const size = big * (0.25 + hash2(seed, k, 502) * 0.45);
    const r = big + size * (0.6 + hash2(seed, k, 503) * 0.9);
    put(x + Math.cos(ang) * r, y + Math.sin(ang) * r * 0.8, size, seed * 7 + k);
  }
}

/** The way a run of tiles lies round (cx, cy), and how much longer it is than wide. */
function lieOf(
  f: LayField,
  tiles: readonly number[],
  cx: number,
  cy: number,
  r: number,
): { angle: number; stretch: number } {
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let m = 0;
  for (const k of tiles) {
    const x = (k % f.w) + f.x0 + 0.5;
    const y = Math.floor(k / f.w) + f.y0 + 0.5;
    if (Math.hypot(x - cx, y - cy) > r * 1.6) continue;
    sxx += (x - cx) ** 2;
    syy += (y - cy) ** 2;
    sxy += (x - cx) * (y - cy);
    m++;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const tr = (sxx + syy) / 2;
  const det = Math.sqrt(Math.max(0, ((sxx - syy) / 2) ** 2 + sxy ** 2));
  const stretch = m > 2 ? Math.min(1.8, Math.sqrt((tr + det) / Math.max(0.2, tr - det))) : 1;
  return { angle, stretch };
}

/** Which builds each kind of piece leans to, before a neighbour's build turns it aside. */
const PREFER: Record<"main" | "side" | "small", readonly RockBuild[]> = {
  main: ["crag", "crag", "pair", "tooth"],
  side: ["tooth", "slab", "boulder", "crag"],
  small: ["slab", "boulder", "tooth", "crag", "pair"],
};
/** How tall each build stands, as a share of how wide it is. */
const TALL: Record<RockBuild, readonly [number, number]> = {
  crag: [0.55, 0.8],
  tooth: [1.0, 1.35],
  slab: [0.42, 0.6],
  pair: [0.6, 0.85],
  boulder: [0.32, 0.45],
};
/** Clusters on one outcrop stand at least this far apart, so no top is bare for long. */
const CLUSTER_GAP = 4;

/** How far a polygon reaches from (x, y). */
export function reachOf(poly: readonly Pt[], x: number, y: number): number {
  let r = 0;
  for (const [px, py] of poly) r = Math.max(r, Math.hypot(px - x, py - y));
  return r;
}

/** The cubic B-spline's four weights at `t` between the second and third points. */
function spline(t: number): [number, number, number, number] {
  const s = 1 - t;
  return [
    (s * s * s) / 6,
    (3 * t * t * t - 6 * t * t + 4) / 6,
    (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6,
    (t * t * t) / 6,
  ];
}

/**
 * How far the body of rock rises over the ground at a tile point: a smooth spline through the
 * tiles' lifts, so no tile edge shows in it. Off a tile of rock it stays under the ground.
 */
export function liftAt(
  f: { readonly x0: number; readonly y0: number; readonly w: number; readonly h: number },
  b: RockBodies,
  x: number,
  y: number,
): number {
  const fx = x - f.x0 - 0.5;
  const fy = y - f.y0 - 0.5;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const wu = spline(fx - i);
  const wv = spline(fy - j);
  let s = 0;
  for (let dj = -1; dj <= 2; dj++) {
    const jj = Math.min(f.h - 1, Math.max(0, j + dj));
    for (let di = -1; di <= 2; di++) {
      const ii = Math.min(f.w - 1, Math.max(0, i + di));
      s += (wu[di + 1] as number) * (wv[dj + 1] as number) * (b.lift[jj * f.w + ii] as number);
    }
  }
  const ti = Math.floor(x) - f.x0;
  const tj = Math.floor(y) - f.y0;
  if (ti < 0 || tj < 0 || ti >= f.w || tj >= f.h || (b.run[tj * f.w + ti] as number) < 0)
    return Math.min(s, OFF_ROCK * 0.4);
  return s;
}

/**
 * The rock. Each run of rock tiles nobody can stand on and no place is near gets a low body
 * that rises from its edge, with one set of beds through it. The run is split into outcrops of
 * thirty to sixty tiles. On each outcrop's high point one to three pieces stand touching, and
 * smaller clusters stand on its other high ground, each fitted inside the outcrop's own tiles,
 * so no piece reaches onto ground a figure stands on or into the next outcrop. A piece never
 * takes the build of a piece within reach of it. The rest of the outcrop is scree and boulders.
 */
function layRock(
  f: LayField,
  reserved: Uint8Array,
): { pieces: RockPiece[]; bodies: RockBodies; boulders: Boulder[] } {
  const rockOk = (k: number): boolean => f.terrain[k] === "rock" && !f.walk[k] && !reserved[k];
  const stoneOk = (k: number): boolean => !f.walk[k] && !reserved[k];
  const pieces: RockPiece[] = [];
  const boulders: Boulder[] = [];
  const runOf = new Int32Array(f.w * f.h).fill(-1);
  const lift = new Float32Array(f.w * f.h).fill(OFF_ROCK);
  const beds: Beds[] = [];
  const used = new Uint8Array(f.w * f.h);
  let outcrop = 0;
  let group = 0;
  const xy = (k: number): Pt => [(k % f.w) + f.x0 + 0.5, Math.floor(k / f.w) + f.y0 + 0.5];
  const tileAt = (x: number, y: number): number => {
    const i = Math.floor(x) - f.x0;
    const j = Math.floor(y) - f.y0;
    return i < 0 || j < 0 || i >= f.w || j >= f.h ? -1 : j * f.w + i;
  };
  /** A build no piece near (x, y) has, from `order` first; null if all five are taken near it. */
  const buildFor = (
    order: readonly RockBuild[],
    h: number,
    x: number,
    y: number,
    reach: number,
  ) => {
    const near = new Set<RockBuild>();
    for (const p of pieces)
      if (Math.hypot(p.x - x, p.y - y) < reach + reachOf(p.outline, p.x, p.y) + PIECE_NEAR)
        near.add(p.build);
    const first = order[Math.floor(h * order.length)] as RockBuild;
    const tries = [first, ...order, ...ROCK_BUILDS];
    return tries.find((b) => !near.has(b)) ?? null;
  };
  const runs = runsOf(f, rockOk);
  runs.forEach((run, r) => {
    for (const k of run) runOf[k] = r;
    const depth = distIn(f, run, runOf, r);
    const depthOf = new Map(run.map((k, n) => [k, depth[n] as number]));
    let most = 0.5;
    for (const d of depth) most = Math.max(most, d);
    const rr = rng((run[0] as number) * 2654435 + 311);
    beds.push({
      angle: rr() * Math.PI * 2,
      dip: 0.05 + rr() * 0.1,
      step: 0.55 + rr() * 0.3,
      phase: rr(),
    });
    // The body rises steeply from its edge and then on, more gently, to its deepest ground, in
    // swells rather than one cone.
    const peak = Math.min(BODY_LIFT, 0.3 + 0.6 * (most - 0.5));
    const span = Math.max(0.8, Math.min(1.8, most - 0.5));
    run.forEach((k, n) => {
      const [x, y] = xy(k);
      const d = (depth[n] as number) - 0.5;
      const skirt = 1 - (1 - Math.min(1, Math.max(0, d / span))) ** 2;
      const core = Math.min(1, Math.max(0, d / Math.max(0.8, most - 0.5)));
      const swell = 0.55 + 0.9 * fbm(x * 0.18, y * 0.18, 777, 2);
      lift[k] = peak * (0.6 * skirt + 0.4 * core) * swell;
    });
    for (const tiles of splitRun(f, run, 45, run[0] as number)) {
      const id = outcrop++;
      const rnd = rng((tiles[0] as number) * 2654435 + 977);
      const mine: RockPiece[] = [];
      // A piece may reach over the line to the next outcrop of its run, where nothing stands.
      const free = (k: number): boolean => k >= 0 && runOf[k] === r && !used[k];
      let top = 0;
      for (const k of tiles) top = Math.max(top, lift[k] as number);
      /** One to `n` pieces touching round tile k; how many stood. */
      const cluster = (k: number, n: number, main: boolean): number => {
        const [cx, cy] = xy(k);
        const d = depthOf.get(k) ?? 0.5;
        const r0 = main ? Math.min(2.8, 0.9 + 0.65 * d) : Math.min(1.8, 0.6 + 0.45 * d);
        const a0 = rnd() * Math.PI * 2;
        const stood: RockPiece[] = [];
        /** The s-th spot: the middle, then round the first piece as it stood, touching it. */
        const spotOf = (s: number, turn: number): [number, number, number] => {
          const first = stood[0];
          if (!s || !first) return [cx, cy, r0];
          const reach = reachOf(first.outline, first.x, first.y);
          const rs = reach * (0.45 + rnd() * 0.3);
          const a = a0 + (s * Math.PI * 2) / 3 + turn + (rnd() - 0.5) * 0.6;
          const dd = reach * 0.7 + rs * 0.45;
          return [first.x + Math.cos(a) * dd, first.y + Math.sin(a) * dd, rs];
        };
        /** A piece at the spot, if it fits and a build is left for it. */
        const place = ([sx, sy, sr]: [number, number, number], s: number): void => {
          if (!free(tileAt(sx, sy))) return;
          const { angle, stretch } = lieOf(f, tiles, sx, sy, sr);
          let poly = fitPoly(f, outlineOf(sx, sy, sr, stretch, angle, rnd), sx, sy, free, 0.12);
          if (!poly) return;
          const wide = across(poly);
          if (wide < (s === 0 ? 0.7 : 0.5)) return;
          const kind = main && s === 0 ? "main" : main ? "side" : "small";
          const build = buildFor(PREFER[kind], rnd(), sx, sy, reachOf(poly, sx, sy));
          if (!build) return;
          // A tooth stands on less ground than its outline gives it.
          if (build === "tooth") poly = scaled(poly, sx, sy, 0.7);
          const [lo, hi] = TALL[build];
          const tall = Math.min(
            ROCK_TALL,
            Math.max(0.3, across(poly) * (lo + rnd() * (hi - lo)) * (kind === "main" ? 1.15 : 1)),
          );
          const lean = rnd() * 0.1;
          const la = rnd() * Math.PI * 2;
          const piece: RockPiece = {
            x: sx,
            y: sy,
            outline: poly,
            tall,
            build,
            turn: rnd() * Math.PI * 2,
            leanX: Math.cos(la) * lean,
            leanY: Math.sin(la) * lean,
            seed: tileAt(sx, sy) * 7 + s,
            outcrop: id,
            run: r,
            main: kind === "main",
          };
          stood.push(piece);
          pieces.push(piece);
          mine.push(piece);
        };
        for (let s = 0; s < n; s++) {
          // No companions round a piece that did not stand; a companion tries three ways round.
          if (s > 0 && !stood.length) break;
          let spot = spotOf(s, 0);
          for (let t = 1; t < 3 && s > 0 && !free(tileAt(spot[0], spot[1])); t++)
            spot = spotOf(s, t * 1.3);
          place(spot, s);
        }
        // Their tiles and the ring round them are spent, so the next cluster has ground between.
        for (const p of stood)
          for (const [px, py] of polySamples(p.outline, 0.3))
            for (let dj = -1; dj <= 1; dj++)
              for (let di = -1; di <= 1; di++) {
                const t = tileAt(px + di, py + dj);
                if (t >= 0) used[t] = 1;
              }
        return stood.length;
      };
      /** The free tile on the highest ground clear of the clusters so far, or -1. */
      const highest = (clear: number, low: number): number => {
        let pick = -1;
        let best = -1;
        for (const k of tiles) {
          if (!free(k) || (lift[k] as number) < low) continue;
          const [x, y] = xy(k);
          if (pieces.some((p) => p.run === r && Math.hypot(p.x - x, p.y - y) < clear)) continue;
          // High ground with room round it: the body's lift, and the depth a large piece needs.
          const score =
            (lift[k] as number) * 0.5 +
            Math.min(3, depthOf.get(k) ?? 0) * 0.5 +
            hash2(k, id, 550) * 0.05;
          if (score > best) {
            best = score;
            pick = k;
          }
        }
        return pick;
      };
      // The high point first, then the outcrop's other high ground.
      const first = tiles.length < 8 ? 1 : 1 + Math.floor(rnd() * 3);
      for (let t = 0; t < 6 && !mine.length; t++) {
        const k = highest(0, -1);
        if (k < 0) break;
        if (!cluster(k, first, true)) used[k] = 1;
      }
      for (let t = 0; t < 16; t++) {
        const k = highest(CLUSTER_GAP, top * 0.25);
        if (k < 0) break;
        if (!cluster(k, rnd() < 0.45 ? 2 : 1, false)) used[k] = 1;
      }
      // Scree and boulder groups on the outcrop's ground the pieces leave: most of them on the
      // skirt and round the pieces' feet, few on the open top.
      for (const k of tiles) {
        const [x, y] = xy(k);
        if (mine.some((m) => insidePoly(m.outline, x, y))) continue;
        const foot =
          (lift[k] as number) < top * 0.4 ||
          mine.some((m) => Math.hypot(m.x - x, m.y - y) < reachOf(m.outline, m.x, m.y) + 0.8);
        const thin = foot ? 1 : 0.25;
        if (hash2(k, id, 527) < 0.12 * thin)
          boulderGroup(
            f,
            x + (hash2(k, id, 528) - 0.5) * 0.5,
            y + (hash2(k, id, 529) - 0.5) * 0.5,
            0.22 + hash2(k, id, 530) * 0.2,
            2 + Math.floor(hash2(k, id, 531) * 3),
            k * 5 + 1,
            group++,
            stoneOk,
            boulders,
          );
        for (let s = 0; s < 2; s++)
          if (hash2(k, s, 532) < 0.4 * thin)
            boulderGroup(
              f,
              x + (hash2(k, s, 533) - 0.5) * 0.8,
              y + (hash2(k, s, 534) - 0.5) * 0.8,
              0.07 + hash2(k, s, 535) * 0.07,
              1,
              k * 5 + 2 + s,
              group++,
              stoneOk,
              boulders,
            );
      }
    }
  });
  // A few groups out on the open ground past the land's edge, clear of the city's feet.
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      const k = j * f.w + i;
      if (!f.out[k] || f.terrain[k] !== "grass" || (f.flat[k] as number) < 0.95) continue;
      if (hash2(i, j, 540) > 0.003) continue;
      boulderGroup(
        f,
        i + f.x0 + 0.5,
        j + f.y0 + 0.5,
        0.2 + hash2(i, j, 541) * 0.2,
        2 + Math.floor(hash2(i, j, 542) * 3),
        k,
        group++,
        stoneOk,
        boulders,
      );
    }
  return { pieces, bodies: { run: runOf, lift, beds }, boulders };
}

/**
 * Grass in tufts: within four tiles of a wood, rock, water or a place it gathers; elsewhere it
 * is sparse, and there is none on a path or under the city.
 */
function layTufts(f: LayField, places: readonly { x: number; y: number }[]): Tuft[] {
  const dist = new Int32Array(f.w * f.h).fill(99);
  const queue: number[] = [];
  for (let k = 0; k < f.w * f.h; k++) {
    const t = f.terrain[k] as string;
    if (WOOD.has(t) || t === "rock" || t === "water") {
      dist[k] = 0;
      queue.push(k);
    }
  }
  for (const p of places) {
    const k = (Math.floor(p.y) - f.y0) * f.w + Math.floor(p.x) - f.x0;
    if (k >= 0 && k < dist.length) {
      dist[k] = 0;
      queue.push(k);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q] as number;
    const d = dist[k] as number;
    if (d >= 4) continue;
    const i = k % f.w;
    for (const n of [k - 1, k + 1, k - f.w, k + f.w]) {
      if (n < 0 || n >= dist.length || (n === k - 1 && i === 0) || (n === k + 1 && i === f.w - 1))
        continue;
      if ((dist[n] as number) > d + 1) {
        dist[n] = d + 1;
        queue.push(n);
      }
    }
  }
  const out: Tuft[] = [];
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      const k = j * f.w + i;
      const t = f.terrain[k] as string;
      if (!OPEN.has(t) || (f.flat[k] as number) < 0.9) continue;
      const near = (dist[k] as number) <= 4;
      let chance = near ? 0.3 - (dist[k] as number) * 0.05 : 0.03;
      if (t === "deep_grass") chance += 0.3;
      if (f.out[k]) chance *= 0.5;
      for (let n = 0; n < 2; n++) {
        if (hash2(i, j, 601 + n) > chance) continue;
        out.push({
          x: i + f.x0 + 0.1 + hash2(i, j, 603 + n) * 0.8,
          y: j + f.y0 + 0.1 + hash2(i, j, 605 + n) * 0.8,
          build: Math.floor(hash2(i, j, 607 + n) * TUFT_BUILDS),
          size: 0.7 + hash2(i, j, 609 + n) * 0.6,
          turn: hash2(i, j, 611 + n) * Math.PI * 2,
          tone: 0.85 + hash2(i, j, 613 + n) * 0.3,
        });
      }
    }
  return out;
}

/** Each place's tile and the eight round it, which no rock or stone takes. */
function reservedBy(f: LayField, places: readonly { x: number; y: number }[]): Uint8Array {
  const out = new Uint8Array(f.w * f.h);
  for (const p of places)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const i = Math.floor(p.x) - f.x0 + di;
        const j = Math.floor(p.y) - f.y0 + dj;
        if (i >= 0 && j >= 0 && i < f.w && j < f.h) out[j * f.w + i] = 1;
      }
  return out;
}

/** The country's pieces for a field, the same for the same field. */
export function layCountry(f: LayField, places: readonly { x: number; y: number }[]): Country3 {
  const reserved = reservedBy(f, places);
  const { pieces, bodies, boulders } = layRock(f, reserved);
  // A few small stones along the paths, toward their sides.
  let group = boulders.length ? (boulders[boulders.length - 1] as Boulder).group + 1 : 0;
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      const k = j * f.w + i;
      if (f.terrain[k] !== "path" || reserved[k] || hash2(i, j, 701) > 0.12) continue;
      const side = hash2(i, j, 702) < 0.5 ? 0.12 : 0.88;
      boulders.push({
        x: i + f.x0 + (hash2(i, j, 703) < 0.5 ? side : 0.2 + hash2(i, j, 704) * 0.6),
        y: j + f.y0 + (hash2(i, j, 703) < 0.5 ? 0.2 + hash2(i, j, 704) * 0.6 : side),
        size: 0.06 + hash2(i, j, 705) * (PATH_STONE - 0.06),
        seed: k,
        group: group++,
      });
    }
  return { trees: layTrees(f), pieces, bodies, boulders, tufts: layTufts(f, places) };
}

/** Whether a tile point is on a path or a bridge (the field's terrain). */
export function onPath(f: LayField, x: number, y: number): boolean {
  const i = Math.floor(x) - f.x0;
  const j = Math.floor(y) - f.y0;
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return false;
  const t = f.terrain[j * f.w + i];
  return t === "path" || t === "bridge";
}
