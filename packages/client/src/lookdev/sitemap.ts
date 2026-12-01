// The simulation's generated landing (packages/sim/src/landing.ts) as the map
// the renderer draws (land.ts's Landing). The tiles decide what is drawn and
// where: trees and dark trees are woods, rock is crag, water is the river or
// a pond, path tiles are the worn paths the generator laid from the ramp, and
// the dens, caches, piles, seams, shrines and wrecks are the pockets and the
// things on them. The drawing only fits curves through the tiles; it adds
// nothing that is not on the map, except ground marks and washes.
//
// A landing is made once and kept for as long as it is asked for: the
// renderer keeps its drawings by the map object, so the same landing must be
// the same object, and a new map a new one.

import { type landingFor, TERRAINS, type Terrain } from "@idlin/sim";
import { clamp, hash, lerp, noise1, rng, spline } from "./geom.ts";
import { cragRow, EARTH, groundMarks, type Landing, type Pocket, woodRow } from "./land.ts";
import type { Sizes } from "./landing.ts";
import { MID_SIZES } from "./landing.ts";
import { FRAME } from "./stage.ts";
import { type Mass, VALE_COLOURS } from "./vale.ts";

/** A landing as the simulation generates it. */
export type SimLanding = ReturnType<typeof landingFor>;

/** The ground and growth washes of each biome (docs/art.md, section 8). */
const BIOME_WASH: Readonly<Record<SimLanding["biome"], readonly [number, number]>> = {
  meadow: [0xd9dcae, 0xa9c08a],
  pinewood: [0xbccb9f, 0x6f8f78],
  fen: [0xc9cfb4, 0x8e9c74],
  crags: [0xd8cdb8, 0xa39a86],
  ash_waste: [0xd6d0c6, 0x8d8780],
};

/**
 * How tall a crag and a wood stand, in tiles, at the least. The generator walls districts off
 * with lines of single tiles all over the map, so its masses stand lower than the look target's
 * few between pockets, or they would bury the map.
 */
const CRAG = 1.5;
const WOOD = 1.9;

/** Worn ground: the paths, a cache's square and the city's yard. */
const WORN = 0xcfc7a2;

const T_OF = (name: Terrain): number => TERRAINS.indexOf(name);
const TREE = T_OF("tree");
const DARK_TREE = T_OF("dark_tree");
const ROCK = T_OF("rock");
const WATER = T_OF("water");
const SHORE = T_OF("shore");
const DEEP_GRASS = T_OF("deep_grass");
const PATH = T_OF("path");
const BRIDGE = T_OF("bridge");

/** What the drawing adds to a landing: its camera, and the sim's landing it came from. */
export interface SiteLanding extends Landing {
  /** Sizes on this landing at its own camera. */
  sizes: Sizes;
  /** The ramp's foot, in tiles from the map's corner. */
  ramp: readonly [number, number];
}

const made = new WeakMap<SimLanding, SiteLanding>();

/** The landing drawn from the simulation's: the same object for the same landing. */
export function siteLanding(sim: SimLanding): SiteLanding {
  let L = made.get(sim);
  if (!L) {
    L = build(sim);
    made.set(sim, L);
  }
  return L;
}

/**
 * The citizen's height on a landing drawn at `T` px a tile, from the growth table of
 * docs/art.md, section 7: 76 px at 47, 58 at 31 and 46 at 23, straight between them.
 */
export function citizenAt(T: number): number {
  const steps: [number, number][] = [
    [14, 40],
    [17, 42],
    [23, 46],
    [31, 58],
    [47, 76],
  ];
  if (T <= 14) return 40;
  for (let i = 0; i + 1 < steps.length; i++) {
    const [t0, c0] = steps[i] as [number, number];
    const [t1, c1] = steps[i + 1] as [number, number];
    if (T <= t1) return lerp(c0, c1, (T - t0) / (t1 - t0));
  }
  return 76;
}

/** The mid landing's sizes, scaled to a landing whose citizen is `citizen` px tall. */
export function sizesFor(citizen: number): Sizes {
  const k = citizen / MID_SIZES.citizen;
  return {
    citizen,
    mite: MID_SIZES.mite * k,
    hound: MID_SIZES.hound * k,
    brute: MID_SIZES.brute * k,
    elite: MID_SIZES.elite * k,
    stroke: MID_SIZES.stroke * k,
    rare: MID_SIZES.rare * k,
    unique: MID_SIZES.unique * k,
    burst: MID_SIZES.burst * k,
    ring: [MID_SIZES.ring[0] * k, MID_SIZES.ring[1] * k],
    arrow: [MID_SIZES.arrow[0] * k, MID_SIZES.arrow[1] * k],
    wet: MID_SIZES.wet * k,
  };
}

function build(sim: SimLanding): SiteLanding {
  const cols = sim.width;
  const rows = sim.height;
  const tiles = sim.tiles;
  const at = (x: number, y: number): number => y * cols + x;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < cols && y < rows;
  const terrain = (x: number, y: number): number =>
    inside(x, y) ? (tiles[at(x, y)] as number) : -1;
  // The whole landing in frame: 1880 px over its width, or 1040 over its height if that is less.
  const wide = FRAME.x1 - FRAME.x0;
  const high = FRAME.y1 - FRAME.y0;
  const T = Math.min(wide / cols, high / rows);
  const ox = FRAME.x0 + (wide - cols * T) / 2;
  const oy = FRAME.y0 + (high - rows * T) / 2;
  const city = { x: sim.city.x + sim.city.width / 2, y: sim.city.y + sim.city.height / 2 };
  const random = rng(sim.seed * 7919 + 31);
  const [groundWash, growthWash] = BIOME_WASH[sim.biome];

  // ---- Water: the largest body is the river, the rest are ponds.
  const bodies = components(cols, rows, (x, y) => terrain(x, y) === WATER);
  bodies.sort((a, b) => b.length - a.length);
  const riverTiles = bodies[0] ?? [];
  const {
    river: riverLine,
    left,
    right,
  } = riverTiles.length >= 6 ? riverOf(riverTiles, cols, rows, terrain) : NO_RIVER;
  const patches: Landing["patches"] = [];
  const river = new Set(riverTiles.length >= 6 ? riverTiles.map(([x, y]) => at(x, y)) : []);
  for (const [x, y] of blocks(
    cols,
    rows,
    (x, y) => terrain(x, y) === WATER && !river.has(at(x, y)),
  ))
    patches.push({
      x,
      y,
      r: 1.5,
      rgb: VALE_COLOURS.WATER,
      alpha: 0.6,
      seed: Math.round(x * 7 + y),
    });

  // ---- Crossings: stepping stones on each ford and bridge tile.
  const fords: [number, number][] = [];
  for (const p of sim.passages) {
    if (p.kind !== "ford" && p.kind !== "bridge") continue;
    for (const t of p.tiles) {
      const k = terrain(t.x, t.y);
      if (k !== WATER && k !== SHORE && k !== BRIDGE) continue;
      fords.push([t.x + 0.3, t.y + 0.4], [t.x + 0.75, t.y + 0.65]);
    }
  }

  // ---- Woods and crags along the runs of tree and rock tiles; lone ones stand on their own.
  const masses: Mass[] = [];
  const things: Landing["things"] = [];
  const wood = (k: number): boolean => k === TREE || k === DARK_TREE;
  const seamNear = (x: number, y: number): boolean =>
    sim.seams.some((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1);
  let seed = 600;
  for (const crag of [false, true]) {
    // The outermost tiles of the rim are left to the map's unfinished edge; its inner row is drawn.
    const is = (x: number, y: number): boolean =>
      x > 0 &&
      y > 0 &&
      x < cols - 1 &&
      y < rows - 1 &&
      (crag ? terrain(x, y) === ROCK : wood(terrain(x, y)));
    const lone = (x: number, y: number): boolean =>
      !is(x - 1, y) && !is(x + 1, y) && !is(x, y - 1) && !is(x, y + 1);
    // Runs along each row; a run of three or more is a row of its own.
    const short: { x0: number; x1: number; y: number }[] = [];
    for (let y = 0; y < rows; y++) {
      let x = 0;
      while (x < cols) {
        if (!is(x, y) || lone(x, y)) {
          x++;
          continue;
        }
        const x0 = x;
        while (x < cols && is(x, y)) x++;
        const x1 = x - 1;
        if (x1 - x0 + 1 >= 3) {
          seed++;
          const foot = y + 0.85;
          const dark = !crag && terrain(Math.round((x0 + x1) / 2), y) === DARK_TREE;
          masses.push(
            crag
              ? cragRow(x0 + 0.2, x1 + 0.8, foot, CRAG + random() * 0.3, seed)
              : woodRow(
                  x0 + 0.2,
                  x1 + 0.8,
                  foot,
                  WOOD + random() * 0.4,
                  1,
                  seed,
                  dark ? VALE_COLOURS.GROWTH_DEEP : growthWash,
                ),
          );
        } else short.push({ x0, x1, y });
      }
    }
    // Short runs one above the other are a wall running north and south: a short row every 1.7
    // tiles down it.
    const taken = new Set<number>();
    short.forEach((s, i) => {
      if (taken.has(i)) return;
      const column = [s];
      taken.add(i);
      for (let y = s.y + 1; ; y++) {
        const last = column[column.length - 1] as (typeof column)[number];
        const k = short.findIndex(
          (q, j) => !taken.has(j) && q.y === y && q.x0 <= last.x1 + 1 && q.x1 >= last.x0 - 1,
        );
        if (k < 0) break;
        taken.add(k);
        column.push(short[k] as (typeof column)[number]);
      }
      const y0 = (column[0] as (typeof column)[number]).y;
      const y1 = (column[column.length - 1] as (typeof column)[number]).y + 1;
      const pieces = Math.max(1, Math.round((y1 - y0) / 1.7));
      for (let p = 0; p < pieces; p++) {
        const y = lerp(y0, y1, (p + 0.5) / pieces);
        const run = column[
          Math.min(column.length - 1, Math.floor(y - y0))
        ] as (typeof column)[number];
        const mid = (run.x0 + run.x1 + 1) / 2;
        const half = Math.max(1.1, (run.x1 - run.x0 + 1) / 2 + 0.3);
        seed++;
        masses.push(
          crag
            ? cragRow(mid - half, mid + half, y + 0.35, CRAG + random() * 0.3, seed)
            : woodRow(mid - half, mid + half, y + 0.35, WOOD + random() * 0.4, 1, seed, growthWash),
        );
      }
    });
    // A lone tree is a tree in the open; a lone rock a boulder, unless it is a seam's outcrop.
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (!is(x, y) || !lone(x, y)) continue;
        if (crag) {
          if (!seamNear(x, y)) things.push([x + 0.5, y + 0.8, 6, 0.75 + hash(x, y, 3) * 0.2]);
        } else
          things.push([
            x + 0.5,
            y + 0.85,
            Math.floor(hash(x, y, 4) * 5),
            2.0 + hash(x, y, 5) * 0.5,
          ]);
      }
  }
  // Masses are drawn in order of their feet, so a nearer one stands in front.
  masses.sort((a, b) => (a.base[1] as number) - (b.base[1] as number));

  // ---- Places: each den, cache, pile and seam a pocket; shrines and wrecks stand on the ground.
  const pockets: Pocket[] = [];
  const pocket = (p: Omit<Pocket, "n" | "heaps"> & { heaps?: Pocket["heaps"] }): void => {
    pockets.push({ n: pockets.length + 1, heaps: [], ...p });
  };
  for (const [k, d] of sim.dens.entries())
    pocket({
      x: d.x + 0.5,
      y: d.y + 0.6,
      kind: "den",
      level: d.level,
      build: k % 3,
      letter: d.letter,
    });
  for (const [k, c] of sim.caches.entries())
    pocket({ x: c.x + 0.5, y: c.y + 0.6, kind: "chest", level: c.level, build: k % 3 });
  for (const s of sim.seams)
    pocket({ x: s.x + 0.5, y: s.y + 0.7, kind: "seam", level: 0, build: 0 });
  for (const [k, p] of sim.piles.entries())
    pocket({
      x: p.x + 0.5,
      y: p.y + 0.6,
      kind: "scrap",
      level: 0,
      build: k % 3,
      heaps: [[p.x + 0.5, p.y + 0.7]],
    });
  for (const s of sim.shrines) things.push([s.x + 0.5, s.y + 0.7, 8, 1.3]);
  for (const w of sim.wrecks) things.push([w.x + 0.5, w.y + 0.7, 11, 2.6]);

  // ---- Washes: the biome's ground, its growth on deep grass, worn ground, earth round dens.
  for (let i = 0; i < Math.round((cols * rows) / 36); i++)
    patches.push({
      x: lerp(-2, cols + 2, random()),
      y: lerp(-1, rows + 1, random()),
      r: 4 + random() * 4,
      rgb: groundWash,
      alpha: 0.24,
      seed: i * 7 + 1,
    });
  // Deep grass by blocks of three tiles square: one wash for each block that is mostly grass.
  for (const [x, y] of blocks(cols, rows, (x, y) => terrain(x, y) === DEEP_GRASS))
    patches.push({ x, y, r: 1.9, rgb: growthWash, alpha: 0.2, seed: Math.round(x * 11 + y * 3) });
  for (const c of sim.caches)
    patches.push({
      x: c.x + 0.5,
      y: c.y + 0.6,
      r: 2.2,
      rgb: WORN,
      alpha: 0.32,
      seed: c.x * 13 + c.y,
    });
  for (const p of pockets)
    if (p.kind === "den")
      patches.push({ x: p.x, y: p.y + 0.2, r: 2.2, rgb: EARTH, alpha: 0.3, seed: p.n * 17 });
  patches.push({ x: city.x, y: city.y + 0.8, r: 8, rgb: WORN, alpha: 0.4, seed: 909 });

  return {
    size: sizeLabel(sim.size),
    cols,
    rows,
    T,
    ox,
    oy,
    city,
    rampSide: sim.rampSide === "north" ? -1 : 1,
    levels: levelsOf(sim),
    patches,
    river: riverLine,
    left,
    right,
    fords,
    paths: pathsOf(sim, cols, rows, terrain),
    clumps: groundMarks(
      random,
      cols,
      rows,
      riverLine.length > 0 ? riverLine : [-99, -99],
      city,
      Math.round(cols * rows * 1.4),
    ).filter((c) => {
      const k = terrain(Math.floor(c.x), Math.floor(c.y));
      return k !== WATER && k !== TREE && k !== DARK_TREE && k !== ROCK && k !== PATH;
    }),
    masses,
    things,
    pockets,
    sizes: sizesFor(citizenAt(T)),
    ramp: [sim.ramp.x + 0.5, sim.ramp.y + 0.5],
  };
}

/** The middle of each block of three tiles square that `is` picks three or more tiles of. */
function blocks(
  cols: number,
  rows: number,
  is: (x: number, y: number) => boolean,
): [number, number][] {
  const out: [number, number][] = [];
  for (let by = 0; by < rows; by += 3)
    for (let bx = 0; bx < cols; bx += 3) {
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (let y = by; y < Math.min(rows, by + 3); y++)
        for (let x = bx; x < Math.min(cols, bx + 3); x++)
          if (is(x, y)) {
            n++;
            sx += x + 0.5;
            sy += y + 0.5;
          }
      if (n >= 3) out.push([sx / n, sy / n]);
    }
  return out;
}

/** A size class as the corners name it. */
export const sizeLabel = (size: SimLanding["size"]): Landing["size"] =>
  size === "small" ? "Small" : size === "medium" ? "Medium" : "Large";

/** The lowest and highest level of the landing's districts. */
function levelsOf(sim: SimLanding): readonly [number, number] {
  const levels = sim.districts.map((d) => d.level);
  return [Math.min(...levels), Math.max(...levels)];
}

const NO_RIVER = { river: [] as number[], left: [] as number[], right: [] as number[] };

/** The tiles of each 4-connected group `is` picks, in the order they were reached. */
function components(
  cols: number,
  rows: number,
  is: (x: number, y: number) => boolean,
): [number, number][][] {
  const seen = new Uint8Array(cols * rows);
  const out: [number, number][][] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (seen[y * cols + x] || !is(x, y)) continue;
      const group: [number, number][] = [[x, y]];
      seen[y * cols + x] = 1;
      for (let head = 0; head < group.length; head++) {
        const [gx, gy] = group[head] as [number, number];
        for (const [dx, dy] of STEPS) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx] || !is(nx, ny))
            continue;
          seen[ny * cols + nx] = 1;
          group.push([nx, ny]);
        }
      }
      out.push(group);
    }
  return out;
}

const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** Steps from `from` over the tiles `is` picks, by 4-connected walk; -1 where it cannot reach. */
function walk(
  cols: number,
  rows: number,
  from: readonly [number, number][],
  is: (x: number, y: number) => boolean,
): Int32Array {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue: number[] = [];
  for (const [x, y] of from) {
    dist[y * cols + x] = 0;
    queue.push(y * cols + x);
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % cols;
    const y = (i - x) / cols;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (dist[j] !== -1 || !is(nx, ny)) continue;
      dist[j] = (dist[i] as number) + 1;
      queue.push(j);
    }
  }
  return dist;
}

/**
 * The river through the water tiles: its middle walked from one end to the other, one point for
 * each step along it, and its banks as wide as the water there with the shore beside it.
 */
function riverOf(
  water: [number, number][],
  cols: number,
  rows: number,
  terrain: (x: number, y: number) => number,
): typeof NO_RIVER {
  const isWater = (x: number, y: number): boolean => terrain(x, y) === WATER;
  // From any tile to the farthest, and from there to the farthest again: the two ends.
  const far = (dist: Int32Array): [number, number] => {
    let best = 0;
    for (let i = 1; i < dist.length; i++)
      if ((dist[i] as number) > (dist[best] as number)) best = i;
    return [best % cols, Math.floor(best / cols)];
  };
  const a = far(walk(cols, rows, [water[0] as [number, number]], isWater));
  const along = walk(cols, rows, [a], isWater);
  // The water at each step along, averaged: the middle, and how many tiles across it is.
  const sums = new Map<number, { x: number; y: number; n: number }>();
  for (const [x, y] of water) {
    const s = Math.floor((along[y * cols + x] as number) / 2);
    const cell = sums.get(s) ?? { x: 0, y: 0, n: 0 };
    cell.x += x + 0.5;
    cell.y += y + 0.5;
    cell.n++;
    sums.set(s, cell);
  }
  const steps = [...sums.keys()].sort((p, q) => p - q);
  const centre: number[] = [];
  const widths: number[] = [];
  for (const s of steps) {
    const cell = sums.get(s) as { x: number; y: number; n: number };
    centre.push(cell.x / cell.n, cell.y / cell.n);
    widths.push(cell.n / 2);
  }
  // A river that reaches the map's edge runs on past it.
  const n = centre.length / 2;
  if (n >= 2) {
    const reach = (i: number, j: number): void => {
      const x = centre[i * 2] as number;
      const y = centre[i * 2 + 1] as number;
      if (Math.min(x, y, cols - x, rows - y) > 2.5) return;
      const dx = x - (centre[j * 2] as number);
      const dy = y - (centre[j * 2 + 1] as number);
      const l = Math.hypot(dx, dy) || 1;
      centre[i * 2] = x + (dx / l) * 2;
      centre[i * 2 + 1] = y + (dy / l) * 2;
    };
    reach(0, 1);
    reach(n - 1, n - 2);
  }
  const river: number[] = [];
  spline(centre, n, 0.6, false, river);
  const left: number[] = [];
  const right: number[] = [];
  const m = river.length / 2;
  for (let i = 0; i < m; i++) {
    const ia = Math.max(0, i - 1);
    const ib = Math.min(m - 1, i + 1);
    const tx = (river[ib * 2] as number) - (river[ia * 2] as number);
    const ty = (river[ib * 2 + 1] as number) - (river[ia * 2 + 1] as number);
    const tl = Math.hypot(tx, ty) || 1;
    const k = clamp((i / Math.max(1, m - 1)) * (widths.length - 1), 0, widths.length - 1);
    const w0 = widths[Math.floor(k)] as number;
    const w1 = widths[Math.ceil(k)] as number;
    const w =
      clamp(lerp(w0, w1, k - Math.floor(k)), 0.5, 2.6) * 0.5 + 0.3 + 0.12 * noise1(i / 5, 71);
    const x = river[i * 2] as number;
    const y = river[i * 2 + 1] as number;
    left.push(x + (ty / tl) * w, y - (tx / tl) * w);
    right.push(x - (ty / tl) * w, y + (tx / tl) * w);
  }
  return { river, left, right };
}

/**
 * The worn paths as lines: from each den and cache along the path tiles toward the ramp, as the
 * generator laid them (`generateLanding`), one point every two tiles and fitted with a curve.
 */
function pathsOf(
  sim: SimLanding,
  cols: number,
  rows: number,
  terrain: (x: number, y: number) => number,
): number[][] {
  const open = (x: number, y: number): boolean => {
    const k = terrain(x, y);
    return k !== -1 && k !== TREE && k !== DARK_TREE && k !== ROCK && k !== WATER;
  };
  const fromRamp = walk(cols, rows, [[sim.ramp.x, sim.ramp.y]], open);
  const paths: number[][] = [];
  // Where an earlier path already runs: a later one joins it there and stops.
  const worn = new Set<number>();
  for (const place of [...sim.dens, ...sim.caches]) {
    const pts: number[] = [];
    let x = place.x;
    let y = place.y;
    let joined = false;
    for (let n = 0; n < cols * rows; n++) {
      const here = fromRamp[y * cols + x] as number;
      if (here <= 0) break;
      if (worn.has(y * cols + x)) {
        pts.push(x + 0.5, y + 0.5);
        joined = true;
        break;
      }
      worn.add(y * cols + x);
      // A point every three tiles, a little off the tiles' middles, so a straight run of path
      // tiles is drawn as a path walked by feet and not a ruled line.
      if (n % 3 === 0) {
        const wobble = n === 0 ? 0 : 0.4;
        pts.push(
          x + 0.5 + wobble * noise1(n / 4 + place.x, 11),
          y + 0.5 + wobble * noise1(n / 4 + place.y, 12),
        );
      }
      // One step nearer the ramp, by the path tiles where they go.
      let next: [number, number] | null = null;
      for (const [dx, dy] of STEPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (fromRamp[ny * cols + nx] !== here - 1) continue;
        if (!next || terrain(nx, ny) === PATH) next = [nx, ny];
      }
      if (!next) break;
      [x, y] = next;
    }
    if (!joined) pts.push(sim.ramp.x + 0.5, sim.ramp.y + 0.5);
    if (pts.length < 4) continue;
    const out: number[] = [];
    spline(pts, pts.length / 2, 0.5, false, out);
    paths.push(out);
  }
  return paths;
}
