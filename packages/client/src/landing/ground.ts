// A landing's ground, baked once and already projected (plan ground is the
// projection's affine, landing/project.ts), at a tile's scale: the open plane
// with a wash for its biome, each pocket a shade apart, and the masses the
// generator lays. Mass edges are traced from the tiles and rounded off, so no
// staircase of tile edges shows. Past the map's edge the ground carries on one
// value darker with nothing on it, and that edge wanders too. Trees, rocks,
// tufts and a ford's stones stand on it at the figure's scale, baked in with
// it; the places the sim lays are handed back to stand among the figures.

import type { Biome, Landing } from "@idlin/sim";
import { TERRAINS } from "@idlin/sim";
import { type Baked, bakeDrawing, context2d, rng } from "./draw.ts";
import { type PlaceKind, placeDrawing, SIM_PLACES } from "./places.ts";
import { toScreen, type View } from "./project.ts";

/** The colours of one biome's ground. */
export interface Wash {
  readonly open: string;
  /** The open plane a shade lighter and darker, for pockets. */
  readonly pockets: readonly [string, string];
  readonly outside: string;
  readonly path: string;
  readonly deep: string;
  readonly shore: string;
  readonly water: string;
  readonly waterEdge: string;
  readonly wood: string;
  readonly darkWood: string;
  readonly ridgeTop: string;
  readonly ridgeFall: string;
  readonly den: string;
  readonly plank: readonly [string, string, string];
}

export const WASHES: Readonly<Record<Biome, Wash>> = {
  meadow: {
    open: "#c8ad86",
    pockets: ["#ccb28b", "#c2a881"],
    outside: "#b39a76",
    path: "#d3ba93",
    deep: "#ab9e6e",
    shore: "#b9a384",
    water: "#7c8b86",
    waterEdge: "#aeb09c",
    wood: "#9c9564",
    darkWood: "#857f58",
    ridgeTop: "#b19a78",
    ridgeFall: "#8b765d",
    den: "#9b7f5c",
    plank: ["#5e4a37", "#86694b", "#a88a66"],
  },
  pinewood: {
    open: "#bfa983",
    pockets: ["#c4ad88", "#b9a37e"],
    outside: "#aa9573",
    path: "#cbb48e",
    deep: "#a09869",
    shore: "#b2a083",
    water: "#768783",
    waterEdge: "#a8ac98",
    wood: "#8f8b5e",
    darkWood: "#747553",
    ridgeTop: "#a99677",
    ridgeFall: "#84735c",
    den: "#937a59",
    plank: ["#5e4a37", "#86694b", "#a88a66"],
  },
  fen: {
    open: "#bbae8b",
    pockets: ["#c0b390", "#b5a886"],
    outside: "#a69a7a",
    path: "#c8ba95",
    deep: "#9f9a72",
    shore: "#ada486",
    water: "#788985",
    waterEdge: "#a9ae9b",
    wood: "#929063",
    darkWood: "#777956",
    ridgeTop: "#a89b7d",
    ridgeFall: "#857a62",
    den: "#90795a",
    plank: ["#5a4a3a", "#806a50", "#a28b6c"],
  },
  crags: {
    open: "#c4b08f",
    pockets: ["#c9b594", "#beaa8a"],
    outside: "#ae9c7f",
    path: "#d0bd9a",
    deep: "#a99f77",
    shore: "#b6a68a",
    water: "#7a8987",
    waterEdge: "#acb0a0",
    wood: "#989364",
    darkWood: "#7d7b59",
    ridgeTop: "#ada28c",
    ridgeFall: "#857c6c",
    den: "#977f61",
    plank: ["#5e4a37", "#86694b", "#a88a66"],
  },
  ash_waste: {
    open: "#c1b099",
    pockets: ["#c6b59e", "#baa993"],
    outside: "#aa9b86",
    path: "#cdbda6",
    deep: "#a99f84",
    shore: "#b5a78f",
    water: "#7d8a87",
    waterEdge: "#adb0a2",
    wood: "#958c6c",
    darkWood: "#797260",
    ridgeTop: "#aaa08f",
    ridgeFall: "#837a6e",
    den: "#947e65",
    plank: ["#584a3e", "#7d6a56", "#9e8a72"],
  },
};

/**
 * What each terrain is drawn as on the landing: a layer of the baked ground, or a part of the
 * city. Terrains the landing never lays (the camp game's) have none.
 */
export const TERRAIN_DRAWN: Readonly<Partial<Record<(typeof TERRAINS)[number], string>>> = {
  grass: "ground:open",
  path: "ground:path",
  camp: "ground:open",
  shore: "ground:shore",
  deep_grass: "ground:deep",
  den: "ground:den",
  bridge: "ground:bridge",
  tree: "ground:wood",
  dark_tree: "ground:dark-wood",
  water: "ground:water",
  rock: "ground:ridge",
  deck: "city:deck",
  hatch: "city:deck",
  ramp: "city:ramp",
  hull: "city:hull",
};

/** The layers the ground painter draws, in order. */
export const GROUND_LAYERS = [
  "ground:outside",
  "ground:open",
  "ground:pockets",
  "ground:deep",
  "ground:path",
  "ground:shore",
  "ground:water",
  "ground:den",
  "ground:wood",
  "ground:dark-wood",
  "ground:ridge",
  "ground:bridge",
] as const;

/** Tiles round the map that the ground carries on into. */
export const PAD = 8;
/** How high a ridge's top stands over its fall, in tiles. */
export const RIDGE = 0.42;

export type Ring = [number, number][];

/**
 * The outlines of a mask on a grid `w` by `h`: closed rings of tile corners, going clockwise
 * round what is in the mask. Where two tiles touch only at a corner the rings turn right, so
 * they stay apart.
 */
export function contours(mask: Uint8Array, w: number, h: number): Ring[] {
  const on = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const key = (x: number, y: number): number => y * (w + 1) + x;
  const out = new Map<number, [number, number][]>();
  const add = (ax: number, ay: number, bx: number, by: number): void => {
    const k = key(ax, ay);
    const list = out.get(k);
    if (list) list.push([bx, by]);
    else out.set(k, [[bx, by]]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      if (!on(x, y - 1)) add(x, y, x + 1, y);
      if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!on(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  const rings: Ring[] = [];
  for (const [start, firsts] of out) {
    while (firsts.length > 0) {
      const sx = start % (w + 1);
      const sy = Math.floor(start / (w + 1));
      const ring: Ring = [[sx, sy]];
      let [px, py] = [sx, sy];
      let [cx, cy] = firsts.pop() as [number, number];
      let guard = 0;
      while ((cx !== sx || cy !== sy) && guard++ < 1_000_000) {
        ring.push([cx, cy]);
        const next = out.get(key(cx, cy));
        if (!next || next.length === 0) break;
        let pick = 0;
        if (next.length > 1) {
          // Turn right: the cross product of the way in and the way out is positive.
          const dx = cx - px;
          const dy = cy - py;
          const right = next.findIndex(([nx, ny]) => dx * (ny - cy) - dy * (nx - cx) > 0);
          if (right >= 0) pick = right;
        }
        const [nx, ny] = next.splice(pick, 1)[0] as [number, number];
        [px, py] = [cx, cy];
        [cx, cy] = [nx, ny];
      }
      if (ring.length >= 4) rings.push(ring);
    }
  }
  return rings;
}

/**
 * A ring rounded off: first its edges' midpoints, which turn a staircase of tile edges into a
 * straight diagonal, then two rounds of corner cutting.
 */
export function smooth(ring: Ring, rounds = 2): Ring {
  let pts: Ring = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length] as [number, number];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  });
  for (let r = 0; r < rounds; r++) {
    const next: Ring = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i] as [number, number];
      const q = pts[(i + 1) % pts.length] as [number, number];
      next.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
      next.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    pts = next;
  }
  return pts;
}

/** Smooth noise from 0 to 1 over the plane, about `period` tiles across. */
export function noise(seed: number, period: number): (x: number, y: number) => number {
  const lattice = (ix: number, iy: number): number => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y) => {
    const fx = x / period;
    const fy = y / period;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * sx;
    const b = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/** A hash of a tile, 0 to 1. */
export const tileHash = (x: number, y: number, salt: number): number => {
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(salt, 83492791)) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Something standing on the ground at the figure's scale. */
export interface Standing {
  readonly kind: PlaceKind;
  readonly build: number;
  /** Its ground anchor, in tiles (x east, y south). */
  readonly x: number;
  readonly y: number;
}

/** The terrain grid of a landing with PAD round it, and which tiles are on the map at all. */
export interface Grid {
  readonly w: number;
  readonly h: number;
  /** Terrain names by padded tile; "" off the map. */
  readonly at: readonly string[];
  /** 1 where the ground is drawn as the map, after its edge wanders. */
  readonly inside: Uint8Array;
}

export function gridOf(landing: Landing): Grid {
  const w = landing.width + PAD * 2;
  const h = landing.height + PAD * 2;
  const at: string[] = new Array(w * h).fill("");
  const inside = new Uint8Array(w * h);
  const wander = noise(landing.seed ^ 0x5eed, 5);
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const x = gx - PAD;
      const y = gy - PAD;
      const on = x >= 0 && y >= 0 && x < landing.width && y < landing.height;
      if (on) at[gy * w + gx] = TERRAINS[landing.tiles[y * landing.width + x] as number] as string;
      // Signed distance to the map's edge, inside positive, and the edge wandering by it.
      const s = on
        ? Math.min(x, y, landing.width - 1 - x, landing.height - 1 - y) + 0.5
        : -Math.max(-x, -y, x - landing.width + 1, y - landing.height + 1) + 0.5;
      inside[gy * w + gx] = s + (wander(gx, gy) - 0.5) * 4.5 > 0.6 ? 1 : 0;
    }
  }
  return { w, h, at, inside };
}

/** Connected groups of tiles in a mask, four ways, each as tile indices. */
function groups(mask: Uint8Array, w: number, h: number): number[][] {
  const seen = new Uint8Array(mask.length);
  const out: number[][] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const list = [i];
    seen[i] = 1;
    for (let k = 0; k < list.length; k++) {
      const j = list[k] as number;
      const x = j % w;
      const y = Math.floor(j / w);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (mask[n] && !seen[n]) {
          seen[n] = 1;
          list.push(n);
        }
      }
    }
    out.push(list);
  }
  return out;
}

/** A rock group smaller than this is boulders, not a ridge. */
const RIDGE_LEAST = 7;

export interface GroundPlan {
  readonly grid: Grid;
  readonly wash: Wash;
  /** Trees, rocks, tufts and stones, baked with the ground. */
  readonly scenery: readonly Standing[];
  /** The places the sim lays, to stand among the figures. */
  readonly places: readonly Standing[];
  /** Ridges as tile groups, padded indices. */
  readonly ridges: readonly number[][];
}

/** Where every tree, rock, tuft, stone and place goes on a landing. */
export function planGround(landing: Landing): GroundPlan {
  const grid = gridOf(landing);
  const { w, h, at, inside } = grid;
  const wash = WASHES[landing.biome];
  const is = (gx: number, gy: number, t: string): boolean =>
    gx >= 0 && gy >= 0 && gx < w && gy < h && at[gy * w + gx] === t;
  const scenery: Standing[] = [];
  const clump = noise(landing.seed ^ 0x7ee5, 4);
  const r = rng(landing.seed ^ 0x51ce);
  const rockMask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) rockMask[i] = at[i] === "rock" ? 1 : 0;
  const ridges: number[][] = [];
  for (const g of groups(rockMask, w, h)) {
    if (g.length >= RIDGE_LEAST) {
      ridges.push(g);
      // Boulders along the crest: thicker on the outline, a few on top.
      for (const i of g) {
        const gx = i % w;
        const gy = Math.floor(i / w);
        const edge = !is(gx, gy - 1, "rock") || !is(gx, gy + 1, "rock");
        if (!inside[i] || tileHash(gx, gy, 3) > (edge ? 0.22 : 0.05)) continue;
        scenery.push({
          kind: "rock",
          build: Math.floor(tileHash(gx, gy, 4) * 5),
          x: gx - PAD + 0.3 + r() * 0.4,
          y: gy - PAD + 0.3 + r() * 0.4,
        });
      }
    } else {
      for (const i of g) {
        const gx = i % w;
        const gy = Math.floor(i / w);
        scenery.push({
          kind: "rock",
          build: [0, 1, 3][Math.floor(tileHash(gx, gy, 5) * 3)] as number,
          x: gx - PAD + 0.5,
          y: gy - PAD + 0.62,
        });
      }
    }
  }
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const i = gy * w + gx;
      const t = at[i];
      if (!inside[i]) continue;
      const x = gx - PAD;
      const y = gy - PAD;
      const hsh = tileHash(gx, gy, 7);
      if (t === "tree" || t === "dark_tree") {
        // Upright trees in clumps: dense where the clump noise is high, and along the edge.
        const open =
          !is(gx, gy + 1, t) || !is(gx, gy - 1, t) || !is(gx + 1, gy, t) || !is(gx - 1, gy, t);
        const c = clump(gx, gy);
        const chance = (open ? 0.34 : 0.06) + Math.max(0, c - 0.52) * 1.1;
        if (hsh < chance)
          scenery.push({
            kind: t,
            build: Math.floor(tileHash(gx, gy, 8) * 5),
            x: x + 0.25 + tileHash(gx, gy, 9) * 0.5,
            y: y + 0.3 + tileHash(gx, gy, 10) * 0.5,
          });
      } else if (t === "deep_grass") {
        if (hsh < 0.16)
          scenery.push({
            kind: "tuft",
            build: Math.floor(tileHash(gx, gy, 11) * 3),
            x: x + 0.2 + tileHash(gx, gy, 12) * 0.6,
            y: y + 0.3 + tileHash(gx, gy, 13) * 0.6,
          });
      } else if (t === "shore") {
        // A ford: shore laid across water, so water lies on two opposite sides.
        const across =
          (is(gx - 1, gy, "water") && is(gx + 1, gy, "water")) ||
          (is(gx, gy - 1, "water") && is(gx, gy + 1, "water"));
        if (across) {
          for (let k = 0; k < 2; k++)
            scenery.push({
              kind: "stone",
              build: Math.floor(tileHash(gx, gy, 14 + k) * 3),
              x: x + 0.25 + k * 0.45 + (tileHash(gx, gy, 16 + k) - 0.5) * 0.2,
              y: y + 0.3 + k * 0.4 + (tileHash(gx, gy, 18 + k) - 0.5) * 0.2,
            });
        }
      } else if (t === "grass" && hsh < 0.006) {
        scenery.push({ kind: "rock", build: 4, x: x + 0.5, y: y + 0.6 });
      }
    }
  }
  const places: Standing[] = [];
  for (const [list, kind] of Object.entries(SIM_PLACES) as [keyof typeof SIM_PLACES, PlaceKind][]) {
    const laid = landing[list] as readonly { x: number; y: number }[];
    laid.forEach((p, n) => {
      places.push({ kind, build: n + p.x + p.y, x: p.x + 0.5, y: p.y + 0.62 });
    });
  }
  return { grid, wash, scenery, places, ridges };
}

/** A path for rings of padded tile corners, in screen pixels at a view. */
function ringPath(rings: readonly Ring[], v: View, lift = 0): Path2D {
  const p = new Path2D();
  for (const ring of rings) {
    ring.forEach(([gx, gy], i) => {
      const [sx, sy] = toScreen(v, gx - PAD, gy - PAD, lift);
      if (i === 0) p.moveTo(sx, sy);
      else p.lineTo(sx, sy);
    });
    p.closePath();
  }
  return p;
}

/** The rounded outline of every tile `pick` takes. */
function outline(grid: Grid, pick: (i: number) => boolean): Ring[] {
  const mask = new Uint8Array(grid.w * grid.h);
  for (let i = 0; i < mask.length; i++) mask[i] = pick(i) ? 1 : 0;
  return contours(mask, grid.w, grid.h).map((r) => smooth(r));
}

export interface Baking {
  readonly view: View;
  /** The size of the bitmap, in screen pixels from (0, 0). */
  readonly width: number;
  readonly height: number;
  /** The citizen's height that scenery is drawn for. */
  readonly px: number;
  /** Leave the trees, rocks, tufts and stones out. */
  readonly bare?: boolean;
}

/** The ground of a landing baked into one bitmap at a view. */
export function bakeGround(landing: Landing, plan: GroundPlan, b: Baking): HTMLCanvasElement {
  const { grid, wash } = plan;
  const { at, inside, w } = grid;
  const canvas = document.createElement("canvas");
  canvas.width = b.width;
  canvas.height = b.height;
  const g = context2d(canvas);
  const v = b.view;
  const fill = (rings: Ring[], colour: string, lift = 0): void => {
    if (rings.length === 0) return;
    g.fillStyle = colour;
    g.fill(ringPath(rings, v, lift), "evenodd");
  };
  g.fillStyle = wash.outside;
  g.fillRect(0, 0, b.width, b.height);
  fill(
    outline(grid, (i) => inside[i] === 1),
    wash.open,
  );
  // Pockets: each district a shade lighter or darker than the open plane, or neither.
  const districtOf = (i: number): number => {
    const x = (i % w) - PAD;
    const y = Math.floor(i / w) - PAD;
    if (x < 0 || y < 0 || x >= landing.width || y >= landing.height) return -1;
    return landing.districtAt[y * landing.width + x] as number;
  };
  for (const [k, colour] of wash.pockets.entries()) {
    fill(
      outline(grid, (i) => {
        const d = districtOf(i);
        return inside[i] === 1 && d > 0 && d % 3 === k;
      }),
      colour,
    );
  }
  const terrain = (names: readonly string[]): Ring[] =>
    outline(grid, (i) => inside[i] === 1 && names.includes(at[i] as string));
  fill(terrain(["deep_grass"]), wash.deep);
  fill(terrain(["path", "bridge"]), wash.path);
  fill(terrain(["shore", "water", "bridge"]), wash.shore);
  const water = terrain(["water", "bridge"]);
  fill(water, wash.water);
  if (water.length > 0) {
    g.strokeStyle = wash.waterEdge;
    g.lineWidth = Math.max(1, v.tile * 0.08);
    g.stroke(ringPath(water, v));
  }
  fill(terrain(["den"]), wash.den);
  fill(terrain(["tree"]), wash.wood);
  fill(terrain(["dark_tree"]), wash.darkWood);
  // Ridges: the fall on the ground, then the top raised over it, so the fall shows on the
  // side toward the viewer.
  const ridgeSet = new Set(plan.ridges.flat());
  const ridge = outline(grid, (i) => inside[i] === 1 && ridgeSet.has(i));
  fill(ridge, wash.ridgeFall);
  fill(ridge, wash.ridgeTop, RIDGE);
  if (ridge.length > 0) {
    g.strokeStyle = "#d2bd99";
    g.lineWidth = Math.max(1, v.tile * 0.06);
    g.stroke(ringPath(ridge, v, RIDGE));
  }
  // Bridges: planks across the water, a tile at a time, with a rail each side.
  for (let i = 0; i < at.length; i++) {
    if (at[i] !== "bridge" || !inside[i]) continue;
    const x = (i % w) - PAD;
    const y = Math.floor(i / w) - PAD;
    const along = at[i - 1] === "bridge" || at[i + 1] === "bridge" ? "x" : "y";
    const quad = (x0: number, y0: number, x1: number, y1: number, z: number): number[][] => [
      toScreen(v, x0, y0, z),
      toScreen(v, x1, y0, z),
      toScreen(v, x1, y1, z),
      toScreen(v, x0, y1, z),
    ];
    const poly = (pts: number[][], colour: string): void => {
      g.beginPath();
      for (const [k, [px, py]] of pts.entries()) {
        if (k === 0) g.moveTo(px as number, py as number);
        else g.lineTo(px as number, py as number);
      }
      g.closePath();
      g.fillStyle = colour;
      g.fill();
    };
    const [x0, y0, x1, y1] =
      along === "x" ? [x, y + 0.12, x + 1, y + 0.88] : [x + 0.12, y, x + 0.88, y + 1];
    poly(quad(x0, y0, x1, y1, 0.08), wash.plank[1]);
    g.strokeStyle = wash.plank[0];
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      const a = along === "x" ? toScreen(v, x + k / 4, y0, 0.08) : toScreen(v, x0, y + k / 4, 0.08);
      const c = along === "x" ? toScreen(v, x + k / 4, y1, 0.08) : toScreen(v, x1, y + k / 4, 0.08);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(c[0], c[1]);
      g.stroke();
    }
    g.strokeStyle = wash.plank[2];
    g.lineWidth = Math.max(1, v.tile * 0.07);
    for (const side of [0, 1]) {
      const a =
        along === "x" ? toScreen(v, x, side ? y1 : y0, 0.3) : toScreen(v, side ? x1 : x0, y, 0.3);
      const c =
        along === "x"
          ? toScreen(v, x + 1, side ? y1 : y0, 0.3)
          : toScreen(v, side ? x1 : x0, y + 1, 0.3);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(c[0], c[1]);
      g.stroke();
    }
  }
  // The edge beyond the map, once more over the masses, so they end where it wanders.
  g.save();
  g.fillStyle = wash.outside;
  const all = new Path2D();
  all.rect(0, 0, b.width, b.height);
  all.addPath(
    ringPath(
      outline(grid, (i) => inside[i] === 1),
      v,
    ),
  );
  g.fill(all, "evenodd");
  g.restore();
  if (!b.bare) standOn(g, v, b, plan.scenery);
  return canvas;
}

/** Draws standing things into a bitmap, far to near, skipping what falls outside it. */
export function standOn(
  g: CanvasRenderingContext2D,
  v: View,
  b: Baking,
  list: readonly Standing[],
): void {
  const sorted = [...list].sort((a, c) => a.y - c.y || a.x - c.x);
  for (const s of sorted) {
    const [sx, sy] = toScreen(v, s.x, s.y);
    if (sx < -200 || sy < -200 || sx > b.width + 200 || sy > b.height + 300) continue;
    const baked: Baked = bakeDrawing(placeDrawing(s.kind, s.build, b.px));
    g.drawImage(baked.canvas, Math.round(sx) - baked.ax, Math.round(sy) - baked.ay);
  }
}
