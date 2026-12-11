// Where the country's pieces stand on the 3D landing, and which of their builds each one takes
// (#951): trees filling the woods, rock as outcrops of a large mass and a few smaller ones with
// scree and boulders between, and grass in tufts near the masses, the water and the places.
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

/**
 * One mass of rock: its footprint at the ground, a broken polygon round (x, y) that nothing of
 * the mass reaches past, and how tall it stands. Its beds step in from the footprint on every
 * side but the one its sheer face looks to.
 */
export interface RockBody {
  readonly x: number;
  readonly y: number;
  readonly outline: readonly Pt[];
  readonly tall: number;
  /** The way its sheer face looks, in radians from east toward south. */
  readonly sheer: number;
  readonly seed: number;
  /** The outcrop it belongs to; the outcrop's large mass comes first. */
  readonly outcrop: number;
  readonly main: boolean;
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

export interface Country3 {
  readonly trees: TreeSpot[];
  readonly bodies: RockBody[];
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
/** The tallest a mass of rock stands, in tiles. */
export const ROCK_TALL = 4;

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

/** Each marked tile's distance in from the edge of the marked ground, in steps eight ways. */
function depthIn(f: LayField, tiles: readonly number[], mark: Int32Array, id: number): Int32Array {
  const depth = new Int32Array(tiles.length);
  const at = new Map(tiles.map((k, n) => [k, n]));
  const queue: number[] = [];
  const near = (k: number, fn: (n: number) => void): void => {
    const i = k % f.w;
    const j = Math.floor(k / f.w);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di;
        const jj = j + dj;
        fn(ii < 0 || jj < 0 || ii >= f.w || jj >= f.h ? -1 : jj * f.w + ii);
      }
  };
  tiles.forEach((k, n) => {
    let rim = false;
    // Off the field counts as more of the same ground.
    near(k, (m) => {
      if (m >= 0 && mark[m] !== id) rim = true;
    });
    if (rim) {
      depth[n] = 1;
      queue.push(k);
    }
  });
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q] as number;
    const d = depth[at.get(k) as number] as number;
    near(k, (m) => {
      const n = m < 0 ? undefined : at.get(m);
      if (n !== undefined && depth[n] === 0) {
        depth[n] = d + 1;
        queue.push(m);
      }
    });
  }
  for (let n = 0; n < depth.length; n++) if (depth[n] === 0) depth[n] = 3;
  return depth;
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

/**
 * The rock. Rock tiles nobody can stand on and no place is near are split into outcrops of
 * thirty to sixty tiles. Each outcrop gets one large mass on its deepest ground and one to three
 * smaller ones on what is left, each fitted inside the outcrop's own tiles with ground between,
 * so no mass reaches onto ground a figure stands on or into the next outcrop. The rest of the
 * outcrop is scree and boulders.
 */
function layRock(f: LayField, reserved: Uint8Array): { bodies: RockBody[]; boulders: Boulder[] } {
  const rockOk = (k: number): boolean => f.terrain[k] === "rock" && !f.walk[k] && !reserved[k];
  const stoneOk = (k: number): boolean => !f.walk[k] && !reserved[k];
  const bodies: RockBody[] = [];
  const boulders: Boulder[] = [];
  const mark = new Int32Array(f.w * f.h).fill(-1);
  const used = new Uint8Array(f.w * f.h);
  let outcrop = 0;
  let group = 0;
  const xy = (k: number): Pt => [(k % f.w) + f.x0 + 0.5, Math.floor(k / f.w) + f.y0 + 0.5];
  for (const run of runsOf(f, rockOk))
    for (const tiles of splitRun(f, run, 45, run[0] as number)) {
      const id = outcrop++;
      for (const k of tiles) mark[k] = id;
      const depth = depthIn(f, tiles, mark, id);
      const rnd = rng((tiles[0] as number) * 2654435 + 977);
      const mine: RockBody[] = [];
      const free = (k: number): boolean => mark[k] === id && !used[k];
      const most = tiles.length < 6 ? 1 : 1 + Math.min(3, 1 + Math.floor(rnd() * 3));
      let mainR = 0;
      for (let b = 0; b < most; b++) {
        // The deepest free tile, ties broken by a hash so they don't run in rows.
        let pick = -1;
        let best = -1;
        tiles.forEach((k, n) => {
          if (!free(k)) return;
          const score = (depth[n] as number) + hash2(k, id, 550) * 0.9;
          if (score > best) {
            best = score;
            pick = n;
          }
        });
        if (pick < 0) break;
        const k = tiles[pick] as number;
        const [cx, cy] = xy(k);
        const d = depth[pick] as number;
        const r =
          b === 0
            ? Math.min(3.8, 0.9 + d * 1.05)
            : Math.min(mainR * (0.38 + rnd() * 0.24), 0.8 + d * 0.9);
        const { angle, stretch } = lieOf(f, tiles, cx, cy, r);
        const poly = fitPoly(f, outlineOf(cx, cy, r, stretch, angle, rnd), cx, cy, free, 0.12);
        if (!poly) {
          used[k] = 1;
          continue;
        }
        const wide = across(poly);
        if (b === 0) mainR = wide / 2;
        else if (wide < 0.7) {
          used[k] = 1;
          continue;
        }
        // The large mass at least half as tall as it is wide; the smaller ones vary more.
        const tall = Math.min(
          ROCK_TALL,
          wide * (b === 0 ? 0.5 + rnd() * 0.15 : 0.4 + rnd() * 0.35),
        );
        const body: RockBody = {
          x: cx,
          y: cy,
          outline: poly,
          tall,
          sheer: rnd() * Math.PI * 2,
          seed: k,
          outcrop: id,
          main: b === 0,
        };
        mine.push(body);
        // Its tiles and the ring round them are spent, so the next mass has ground between.
        for (const [px, py] of polySamples(poly, 0.3))
          for (let dj = -1; dj <= 1; dj++)
            for (let di = -1; di <= 1; di++) {
              const i = Math.floor(px) - f.x0 + di;
              const j = Math.floor(py) - f.y0 + dj;
              if (i >= 0 && j >= 0 && i < f.w && j < f.h) used[j * f.w + i] = 1;
            }
      }
      bodies.push(...mine);
      // Scree and boulder groups on the outcrop's ground the masses leave.
      for (const k of tiles) {
        const [x, y] = xy(k);
        if (mine.some((m) => insidePoly(m.outline, x, y))) continue;
        if (hash2(k, id, 527) < 0.16)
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
          if (hash2(k, s, 532) < 0.55)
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
  return { bodies, boulders };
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
  const { bodies, boulders } = layRock(f, reserved);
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
  return { trees: layTrees(f), bodies, boulders, tufts: layTufts(f, places) };
}

/** Whether a tile point is on a path or a bridge (the field's terrain). */
export function onPath(f: LayField, x: number, y: number): boolean {
  const i = Math.floor(x) - f.x0;
  const j = Math.floor(y) - f.y0;
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return false;
  const t = f.terrain[j * f.w + i];
  return t === "path" || t === "bridge";
}
