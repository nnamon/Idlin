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
import { hash, lerp, noise1, rng, spline } from "./geom.ts";
import {
  type Crossing,
  cragRow,
  EARTH,
  type Landing,
  type LiveWater,
  type Pocket,
  woodRow,
} from "./land.ts";
import type { Sizes } from "./landing.ts";
import { MID_SIZES } from "./landing.ts";
import { type RidgeInk, ridgeInk } from "./ridge.ts";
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
const GRASS = T_OF("grass");
const DEEP_GRASS = T_OF("deep_grass");
const PATH = T_OF("path");
const BRIDGE = T_OF("bridge");

/** What the drawing adds to a landing: its camera, and the sim's landing it came from. */
export interface SiteLanding extends Landing {
  water: LiveWater;
  ridges: RidgeInk[];
  /** Sizes on this landing at its own camera. */
  sizes: Sizes;
  /** The ramp's foot, in tiles from the map's corner. */
  ramp: readonly [number, number];
}

const made = new WeakMap<SimLanding, SiteLanding>();

/** The landing drawn from the simulation's: the same object for the same landing. */
export function siteLanding(sim: SimLanding): SiteLanding {
  const steps = siteLandingSteps(sim);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** `siteLanding` a part at a time, for a page that makes it ahead: it yields between parts. */
export function* siteLandingSteps(sim: SimLanding): Generator<void, SiteLanding> {
  let L = made.get(sim);
  if (!L) {
    L = yield* build(sim);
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

function* build(sim: SimLanding): Generator<void, SiteLanding> {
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

  const water = waterOf(sim, terrain);
  const patches: Landing["patches"] = [];
  yield;

  // ---- Woods and crags along the runs of tree and rock tiles; lone ones stand on their own.
  const masses: Mass[] = [];
  const ridges: RidgeInk[] = [];
  const rowRidge = (x0: number, x1: number, y: number, seed: number): void => {
    const crest: number[] = [];
    const spans = Math.ceil((x1 - x0) / 2);
    for (let i = 0; i <= spans; i++) {
      const x = lerp(x0, x1, i / spans);
      crest.push(x, y + (noise1(x * 0.31, seed) - 0.5) * 0.8);
    }
    ridges.push(ridgeInk(crest, y < rows / 2 ? 1 : -1, T, seed));
  };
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
          if (crag) rowRidge(x0 + 0.2, x1 + 0.8, y + 0.5, sim.seed + seed);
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
      if (crag) {
        const penSeed = sim.seed + seed + 1;
        if (column.length === 1) rowRidge(s.x0 + 0.2, s.x1 + 0.8, s.y + 0.5, penSeed);
        else {
          const crest = column.flatMap(({ x0, x1, y }) => [
            (x0 + x1 + 1) / 2 + (noise1(y * 0.31, penSeed) - 0.5) * 0.8,
            y + 0.5,
          ]);
          ridges.push(ridgeInk(crest, (s.x0 + s.x1) / 2 < cols / 2 ? -1 : 1, T, penSeed));
        }
      }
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
  yield;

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
    pocket({
      x: c.x + 0.5,
      // Set the rise just behind someone kneeling beside the lid.
      y: c.y + 0.35,
      kind: "chest",
      level: c.level,
      build: k % 3,
      workSite: sim.piles.length + sim.seams.length + k,
    });
  for (const [k, s] of sim.seams.entries())
    pocket({
      x: s.x + 0.85,
      y: s.y + 0.7,
      kind: "seam",
      level: 0,
      build: 0,
      workSite: sim.piles.length + k,
    });
  for (const [k, p] of sim.piles.entries())
    pocket({
      x: p.x + 0.5,
      y: p.y + 0.6,
      kind: "scrap",
      level: 0,
      build: k % 3,
      workSite: k,
      heaps: [[p.x + 0.85, p.y + 0.7]],
    });
  for (const s of sim.shrines) things.push([s.x + 0.5, s.y + 0.7, 8, 1.3]);
  for (const w of sim.wrecks) things.push([w.x + 0.5, w.y + 0.7, 11, 2.6]);

  // The ground tints in broad shallow washes. The stronger tints belong to places.
  for (let i = 0; i < 6; i++)
    patches.push({
      x: lerp(2, cols - 2, random()),
      y: lerp(2, rows - 2, random()),
      r: rows * lerp(0.12, 0.26, random()),
      rgb: groundWash,
      alpha: 0.2,
      seed: i * 7 + 1,
    });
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
  yield;
  const clumps = grassOf(sim, terrain, masses, water, T);
  yield;
  const paths = pathsOf(sim, cols, rows, terrain);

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
    river: [],
    left: [],
    right: [],
    fords: [],
    water,
    ridges,
    paths,
    clumps,
    // The crag bases still give the grass its clearings. Only woods stand above the ground ink.
    masses: masses.filter((m) => m.kind !== "crag"),
    things,
    pockets,
    sizes: sizesFor(citizenAt(T)),
    ramp: [sim.ramp.x + 0.5, sim.ramp.y + 0.5],
  };
}

/** A size class as the corners name it. */
export const sizeLabel = (size: SimLanding["size"]): Landing["size"] =>
  size === "small" ? "Small" : size === "medium" ? "Medium" : "Large";

/** The lowest and highest level of the landing's districts. */
function levelsOf(sim: SimLanding): readonly [number, number] {
  const levels = sim.districts.map((d) => d.level);
  return [Math.min(...levels), Math.max(...levels)];
}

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

type Tile = [number, number];
type TerrainAt = (x: number, y: number) => number;

const openGround = (k: number): boolean =>
  k !== -1 && k !== TREE && k !== DARK_TREE && k !== ROCK && k !== WATER;

function waterOf(sim: SimLanding, terrain: TerrainAt): LiveWater {
  const { width: cols, height: rows } = sim;
  const crossings: Crossing[] = [];
  const crossingTiles = new Set<number>();
  const fordTiles = new Set<number>();
  const fords: Tile[][] = [];
  for (const pass of sim.passages) {
    if (pass.kind !== "ford" && pass.kind !== "bridge") continue;
    const kind = pass.kind;
    const wet = pass.tiles.filter(({ x, y }) => {
      const tile = terrain(x, y);
      // Path tiles laid later still belong to the ford.
      return kind === "ford" ? tile === SHORE || tile === PATH : tile === BRIDGE;
    });
    for (const { x, y } of wet) crossingTiles.add(y * cols + x);
    if (kind === "ford") {
      for (const { x, y } of wet) fordTiles.add(y * cols + x);
      fords.push(wet.map(({ x, y }) => [x, y]));
    }
    const crossing = crossingOf(sim, pass, kind, wet, terrain);
    if (crossing) crossings.push(crossing);
  }
  const wet = (x: number, y: number): boolean =>
    terrain(x, y) === WATER ||
    (x >= 0 && x < cols && y >= 0 && y < rows && crossingTiles.has(y * cols + x));
  const groups = components(cols, rows, wet);
  const river = groups.reduce<Tile[]>(
    (a, b) => (a.length < b.length && b.some(([x, y]) => crossingTiles.has(y * cols + x)) ? b : a),
    [],
  );
  const bodies: LiveWater["bodies"] = [];
  const shorePoints = new Map<number, Tile>();
  for (const group of groups) {
    const [x, y] = group[Math.floor(group.length / 2)] as Tile;
    for (const { corners, tiles, island } of shorelines(group, cols, wet)) {
      const bank: number[] = [];
      for (let i = 0; i < corners.length; i++) {
        const point = smoothShore(corners, i);
        const [cx, cy] = corners[i] as Tile;
        shorePoints.set(cy * (cols + 1) + cx, point);
        bank.push(...point);
      }
      bodies.push({
        bank,
        // Fords open the banks. Bridges cover the ink where the deck passes over.
        gaps: tiles.map((i) => fordTiles.has(i)),
        island,
        x: x + 0.5,
        y: y + 0.5,
      });
    }
  }
  const shallows = fords.flatMap((ford) => {
    const set = new Set(ford.map(([x, y]) => y * cols + x));
    const isFord = (x: number, y: number): boolean =>
      x >= 0 && x < cols && y >= 0 && y < rows && set.has(y * cols + x);
    return shorelines(ford, cols, isFord).map(({ corners }) =>
      corners.flatMap(([x, y]) => shorePoints.get(y * (cols + 1) + x) ?? [x, y]),
    );
  });
  return { bodies, shallows, flow: flowOf(river, cols, rows, wet, terrain, sim.seed), crossings };
}

/** Walk the exposed edges clockwise, keeping water on the right, including round islands. */
function shorelines(group: Tile[], cols: number, wet: (x: number, y: number) => boolean) {
  const cornersOfTile: Tile[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const along: Tile[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const key = (x: number, y: number, dir: number): number => (y * (cols + 1) + x) * 4 + dir;
  const edges = new Map<number, [number, number, number, number]>();
  for (const [x, y] of group)
    STEPS.forEach(([dx, dy], dir) => {
      if (wet(x + dx, y + dy)) return;
      const [u, v] = cornersOfTile[dir] as Tile;
      edges.set(key(x + u, y + v, dir), [x + u, y + v, dir, y * cols + x]);
    });
  const outlines: { corners: Tile[]; tiles: number[]; island: boolean }[] = [];
  for (const first of edges.keys()) {
    const corners: Tile[] = [];
    const tiles: number[] = [];
    let cursor = first;
    let area = 0;
    while (edges.has(cursor)) {
      const [x, y, dir, tile] = edges.get(cursor) as [number, number, number, number];
      edges.delete(cursor);
      corners.push([x, y]);
      tiles.push(tile);
      const [dx, dy] = along[dir] as Tile;
      const nx = x + dx;
      const ny = y + dy;
      area += x * ny - nx * y;
      // A right turn at a corner where two wet tiles only touch diagonally.
      const next = [1, 0, 3].map((turn) => key(nx, ny, (dir + turn) % 4));
      const nextKey = next.find((k) => k === first || edges.has(k));
      if (nextKey === undefined) break;
      cursor = nextKey;
    }
    outlines.push({ corners, tiles, island: area < 0 });
  }
  return outlines.sort((a, b) => Number(a.island) - Number(b.island));
}

/** Soften each bank on its own, within half a tile of the traced edge. */
function smoothShore(points: Tile[], i: number): Tile {
  const weights = [0.04, 0.22, 0.48, 0.22, 0.04];
  const p: Tile = [0, 0];
  for (const [k, weight] of weights.entries()) {
    const [x, y] = points[(i + k - 2 + points.length) % points.length] as Tile;
    p[0] += x * weight;
    p[1] += y * weight;
  }
  return p;
}

function crossingOf(
  sim: SimLanding,
  pass: SimLanding["passages"][number],
  kind: Crossing["kind"],
  tiles: readonly { x: number; y: number }[],
  terrain: TerrainAt,
): Crossing | undefined {
  const gate = (x: number, y: number): boolean => tiles.some((t) => t.x === x && t.y === y);
  const district = (x: number, y: number): number =>
    openGround(terrain(x, y)) ? (sim.districtAt[y * sim.width + x] as number) : -1;
  let best: Omit<Crossing, "kind"> | undefined;
  let bestScore = -Infinity;
  for (const { x, y } of tiles)
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ] as const) {
      if (gate(x - dx, y - dy)) continue;
      let u = x + dx;
      let v = y + dy;
      while (gate(u, v)) {
        u += dx;
        v += dy;
      }
      const a = district(x - dx, y - dy);
      const b = district(u, v);
      if (!((a === pass.a && b === pass.b) || (a === pass.b && b === pass.a))) continue;
      const x0 = x + 0.5 - dx / 2;
      const y0 = y + 0.5 - dy / 2;
      const x1 = u + 0.5 - dx / 2;
      const y1 = v + 0.5 - dy / 2;
      const path = Number(terrain(x - dx, y - dy) === PATH) + Number(terrain(u, v) === PATH);
      const score =
        path * 2 - Math.hypot((x0 + x1) / 2 - pass.x - 0.5, (y0 + y1) / 2 - pass.y - 0.5);
      if (score <= bestScore) continue;
      bestScore = score;
      const approach = (cx: number, cy: number, ax: number, ay: number, side: number): number[] => {
        const points: Tile[] = [
          [cx, cy],
          [cx + ax * 0.5, cy + ay * 0.5],
        ];
        for (let step = 0; step < 3; step++) {
          const [px, py] = points[points.length - 1] as Tile;
          const next = STEPS.map(([dx, dy]): Tile => [px + dx, py + dy]).find(
            ([x, y]) =>
              terrain(Math.floor(x), Math.floor(y)) === PATH &&
              district(Math.floor(x), Math.floor(y)) === side &&
              !points.some(([a, b]) => a === x && b === y),
          );
          if (!next) break;
          points.push(next);
        }
        if (points.length === 2) {
          const reach =
            district(Math.floor(cx + 1.5 * ax), Math.floor(cy + 1.5 * ay)) === side ? 1.65 : 0.85;
          points.push([cx + ax * reach, cy + ay * reach]);
        }
        const left: Tile[] = [];
        const right: Tile[] = [];
        for (const [i, [x, y]] of points.entries()) {
          const [a, b] = points[Math.max(0, i - 1)] as Tile;
          const [c, d] = points[Math.min(i + 1, points.length - 1)] as Tile;
          const width = (i === points.length - 1 ? 0.03 : 0.42) / Math.hypot(c - a, d - b);
          left.push([x + (d - b) * width, y - (c - a) * width]);
          right.push([x - (d - b) * width, y + (c - a) * width]);
        }
        return [...left, ...right.reverse()].flat();
      };
      best = {
        span: [x0, y0, x1, y1],
        approaches: [approach(x0, y0, -dx, -dy, a), approach(x1, y1, dx, dy, b)],
        seed: Math.floor(hash(sim.seed, sim.width, pass.id) * 0x7fffffff),
      };
    }
  if (!best) return;
  if (kind === "ford") return { ...best, kind };

  // The span follows the path approaches. The deck covers the full rectangular gate,
  // with a short overhang onto each bank.
  const horizontal = best.span[0] !== best.span[2];
  const xOverhang = horizontal ? 0.16 : 0;
  const yOverhang = horizontal ? 0 : 0.16;
  const left = Math.min(...tiles.map(({ x }) => x)) - xOverhang;
  const right = Math.max(...tiles.map(({ x }) => x)) + 1 + xOverhang;
  const top = Math.min(...tiles.map(({ y }) => y)) - yOverhang;
  const bottom = Math.max(...tiles.map(({ y }) => y)) + 1 + yOverhang;
  const deck: Extract<Crossing, { kind: "bridge" }>["deck"] = horizontal
    ? [left, top, right, top, right, bottom, left, bottom]
    : [right, top, right, bottom, left, bottom, left, top];
  return { ...best, kind, deck };
}

/** A few unequal groups that follow the channel's direction. Ponds have no flow. */
function flowOf(
  river: Tile[],
  cols: number,
  rows: number,
  wet: (x: number, y: number) => boolean,
  terrain: TerrainAt,
  seed: number,
): number[][] {
  const start = river[0];
  if (!start || river.length < 30) return [];
  const from = walk(cols, rows, [start], wet);
  const end = river.reduce(([ax, ay], [bx, by]) =>
    (from[by * cols + bx] as number) > (from[ay * cols + ax] as number) ? [bx, by] : [ax, ay],
  );
  const distance = walk(cols, rows, [end], wet);
  const sections: Tile[][] = [];
  for (const [x, y] of river) {
    const step = distance[y * cols + x] as number;
    const section = sections[step] ?? [];
    section.push([x + 0.5, y + 0.5]);
    sections[step] = section;
  }
  const centres = sections.map((tiles) => {
    const [x, y] = tiles.reduce(([ax, ay], [bx, by]) => [ax + bx, ay + by]);
    return [x / tiles.length, y / tiles.length] as Tile;
  });
  const flow: number[][] = [];
  for (let i = 4; i < centres.length - 4; i += 4 + Math.floor(hash(seed, i) * 7)) {
    const [x, y] = centres[i] as Tile;
    const [ax, ay] = centres[i - 2] as Tile;
    const [bx, by] = centres[i + 2] as Tile;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const dx = (bx - ax) / len;
    const dy = (by - ay) / len;
    const count = 2 + Math.floor(hash(seed, i, 1) * 3);
    const group: number[][] = [];
    for (let j = 0; j < count; j++) {
      const u = (hash(seed, i, 2 + j) - 0.5) * 1.2;
      const v = (j - (count - 1) / 2) * 0.31;
      const half = 0.2 + hash(seed, i, 6 + j) * 0.32;
      const cx = x + dx * u - dy * v;
      const cy = y + dy * u + dx * v;
      const stroke = [
        cx - dx * half,
        cy - dy * half,
        cx - dy * 0.08,
        cy + dx * 0.08,
        cx + dx * half,
        cy + dy * half,
      ];
      if (
        [0, 2, 4].every(
          (k) =>
            terrain(Math.floor(stroke[k] as number), Math.floor(stroke[k + 1] as number)) === WATER,
        )
      )
        group.push(stroke);
    }
    if (group.length >= 2) flow.push(...group);
  }
  return flow;
}

function grassOf(
  sim: SimLanding,
  terrain: TerrainAt,
  masses: Mass[],
  water: LiveWater,
  tilePx: number,
): Landing["clumps"] {
  const clear: Tile[] = [];
  for (const { bank, gaps } of water.bodies)
    gaps.forEach((gap, i) => {
      if (gap !== gaps[(i + gaps.length - 1) % gaps.length])
        clear.push([bank[i * 2] as number, bank[i * 2 + 1] as number]);
    });
  for (const m of masses)
    if (m.kind === "crag")
      clear.push(
        [m.base[0] as number, m.base[1] as number],
        [m.base[m.base.length - 2] as number, m.base[m.base.length - 1] as number],
      );
  const disturbed = [...sim.piles, ...sim.wrecks, ...sim.seams];
  const candidates: Landing["clumps"] = [];
  for (let y = 2; y < sim.height - 2; y++)
    for (let x = 2; x < sim.width - 2; x++) {
      const k = terrain(x, y);
      if (k !== GRASS && k !== DEEP_GRASS && k !== SHORE) continue;
      const seed = Math.floor(hash(x, y, sim.seed) * 0x7fffffff);
      const bank = STEPS.some(([dx, dy]) => terrain(x + dx, y + dy) === WATER);
      const foot = terrain(x, y - 1) === ROCK && y > 2;
      const site = disturbed.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= 2);
      const density = noise1(x * 0.17 + y * 0.51, sim.seed) * 0.28;
      if ((!bank && !foot && !site) || hash(seed) > density + (bank ? 0.39 : 0.23)) continue;
      const cx = x + 0.28 + hash(seed, 1) * 0.44;
      const cy = y + 0.56 + hash(seed, 2) * 0.28;
      if (clear.some(([a, b]) => Math.hypot(a - cx, b - cy) < 1.25)) continue;
      candidates.push({ x: cx, y: cy, kind: 0, seed, ink: 0.25 + hash(seed, 3) * 0.1 });
    }
  // Even at the edge of a quiet stretch, no 100 px square should catch two clumps.
  // Visit the candidates in seed order so this does not pick a row of marks along a bank.
  const clumps: Landing["clumps"] = [];
  for (const c of candidates.sort((a, b) => a.seed - b.seed))
    if (!clumps.some(({ x, y }) => Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) * tilePx < 100))
      clumps.push(c);
  return clumps;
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
  const open = (x: number, y: number): boolean => openGround(terrain(x, y));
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
