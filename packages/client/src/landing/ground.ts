// A landing's ground, baked once and already projected (plan ground is the
// projection's affine, landing/project.ts), at a tile's scale: the open plane
// with a wash for its biome, each pocket a shade apart, and the masses the
// generator lays. Mass edges are traced by marching squares over a blurred
// mask and pushed by one slow warp, so no staircase of tile edges shows; worn
// paths are drawn as bending lines (`trails`). The map is drawn up to the
// land's edge, which the generator makes ragged (`Landing.outside`), and the
// rim's rock inside it as the ground beside it. Past the edge the rim and the
// woods, water and rock in from it are the country, one value darker
// (`countryOf`, `bakeCountry`): the map's masses run on out of it, with lakes,
// woods and thinned trees, and nothing anyone walks on or reads. Trees, rocks, tufts and a ford's stones
// stand on the map at the figure's scale, baked in with it; the places the sim
// lays are handed back to stand among the figures.

import type { Biome, Landing } from "@idlin/sim";
import { TERRAINS } from "@idlin/sim";
import { type Baked, bakeDrawing, context2d, rng } from "./draw.ts";
import { CITY, castOf, MEADOW, ROCK, SHADOW, SHADOW_ALPHA } from "./palette.ts";
import { type PlaceKind, placeDrawing, SIM_PLACES } from "./places.ts";
import { DEPTH, SHEAR, toScreen, type View } from "./project.ts";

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
  /** The lit edge along a ridge's top. */
  readonly ridgeEdge: string;
  readonly den: string;
  readonly plank: readonly [string, string, string];
}

const MEADOW_WASH: Wash = { ...MEADOW, ridgeEdge: "#e6dccb", plank: CITY.planks };

/**
 * A colour turned `dh` degrees round the hue circle, its saturation times `ks` and its lightness
 * moved by `dl` (0 to 1).
 */
export function turned(hex: string, dh: number, ks: number, dl = 0): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s0 = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (((h * 60 + dh) % 360) + 360) % 360;
  const s = Math.min(1, s0 * ks);
  const lv = Math.max(0, Math.min(1, l + dl));
  const c = (1 - Math.abs(2 * lv - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lv - c / 2;
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  const to = (v: number): string =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r1)}${to(g1)}${to(b1)}`;
}

/**
 * The meadow's ground for another biome (art.md, section 3: the rules stay): its greens turned
 * `dh` degrees and moved `dl` in lightness, as saturated as the meadow's, so each biome reads by
 * its hue and value. Paths, shore, ridges and dens keep the meadow's colours.
 */
function biome(dh: number, dl: number): Wash {
  const t = (c: string): string => turned(c, dh, 1, dl);
  const w = MEADOW_WASH;
  return {
    ...w,
    open: t(w.open),
    pockets: [t(w.pockets[0]), t(w.pockets[1])],
    outside: t(w.outside),
    deep: t(w.deep),
    wood: t(w.wood),
    darkWood: t(w.darkWood),
  };
}

export const WASHES: Readonly<Record<Biome, Wash>> = {
  meadow: MEADOW_WASH,
  pinewood: biome(14, -0.05),
  fen: biome(-12, -0.06),
  crags: biome(-20, 0.04),
  ash_waste: biome(-40, 0.06),
};

/** How long a wood's one shadow is, in tiles: about a tree's height at the landing's camera. */
export const WOOD_SHADOW = 2.5;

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
  // The ground north of the hull that the drawn city stands in front of; the
  // city covers it, and the ground under it is laid as open ground.
  lee: "ground:open",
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

/** Samples a tile of mask is traced at, each way, by `curves`, unless asked for fewer. */
const FINE = 3;
/** Where the blurred mask is cut: a little under half, so a mass two tiles wide keeps its width. */
const CUT = 0.42;

/**
 * The outlines of a mask on a grid `w` by `h` as curves (art.md section 8, "Edges are curves"):
 * the mask blurred twice with a 1-2-1 kernel, which rounds a corner off over about two tiles,
 * sampled FINE times a tile and traced by marching squares where it crosses CUT. Rings are in
 * tile corners, like `contours`, and never follow the tile grid in steps.
 */
export function curves(
  mask: Uint8Array,
  w: number,
  h: number,
  per = FINE,
  warp: Warp | null = null,
): Ring[] {
  // The blur, twice each way.
  let f: Float32Array = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = mask[i] === 1 ? 1 : 0;
  const pass = (src: Float32Array, dx: number, dy: number): Float32Array => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = (xx: number, yy: number): number =>
          xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : (src[yy * w + xx] as number);
        out[y * w + x] = (at(x - dx, y - dy) + 2 * at(x, y) + at(x + dx, y + dy)) / 4;
      }
    return out;
  };
  for (let k = 0; k < 2; k++) f = pass(pass(f, 1, 0), 0, 1);
  // The fine grid: sample (i, j) sits at tile position ((i + 0.5) / per, (j + 0.5) / per), read
  // from the tile centres bilinearly, with a ring of zero round it so every curve closes.
  const fw = w * per + 2;
  const fh = h * per + 2;
  const fine = new Float32Array(fw * fh);
  const tileAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : (f[y * w + x] as number);
  for (let j = 1; j < fh - 1; j++) {
    const v = (j - 1 + 0.5) / per - 0.5;
    const y0 = Math.floor(v);
    const ty = v - y0;
    for (let i = 1; i < fw - 1; i++) {
      const u = (i - 1 + 0.5) / per - 0.5;
      const x0 = Math.floor(u);
      const tx = u - x0;
      const a = tileAt(x0, y0) + (tileAt(x0 + 1, y0) - tileAt(x0, y0)) * tx;
      const b = tileAt(x0, y0 + 1) + (tileAt(x0 + 1, y0 + 1) - tileAt(x0, y0 + 1)) * tx;
      fine[j * fw + i] = a + (b - a) * ty;
    }
  }
  // Marching squares. An edge's key: 2 * (its first sample's index), plus 1 for a vertical edge.
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number): void => {
    const la = adj.get(a);
    if (la) la.push(b);
    else adj.set(a, [b]);
    const lb = adj.get(b);
    if (lb) lb.push(a);
    else adj.set(b, [a]);
  };
  for (let j = 0; j < fh - 1; j++)
    for (let i = 0; i < fw - 1; i++) {
      const tl = (fine[j * fw + i] as number) >= CUT ? 8 : 0;
      const tr = (fine[j * fw + i + 1] as number) >= CUT ? 4 : 0;
      const br = (fine[(j + 1) * fw + i + 1] as number) >= CUT ? 2 : 0;
      const bl = (fine[(j + 1) * fw + i] as number) >= CUT ? 1 : 0;
      const c = tl | tr | br | bl;
      if (c === 0 || c === 15) continue;
      const top = 2 * (j * fw + i);
      const bottom = 2 * ((j + 1) * fw + i);
      const left = 2 * (j * fw + i) + 1;
      const right = 2 * (j * fw + i + 1) + 1;
      const mid =
        ((fine[j * fw + i] as number) +
          (fine[j * fw + i + 1] as number) +
          (fine[(j + 1) * fw + i] as number) +
          (fine[(j + 1) * fw + i + 1] as number)) /
          4 >=
        CUT;
      switch (c) {
        case 1:
        case 14:
          link(left, bottom);
          break;
        case 2:
        case 13:
          link(bottom, right);
          break;
        case 3:
        case 12:
          link(left, right);
          break;
        case 4:
        case 11:
          link(top, right);
          break;
        case 6:
        case 9:
          link(top, bottom);
          break;
        case 7:
        case 8:
          link(left, top);
          break;
        case 5:
          if (mid) {
            link(left, top);
            link(bottom, right);
          } else {
            link(left, bottom);
            link(top, right);
          }
          break;
        case 10:
          if (mid) {
            link(left, bottom);
            link(top, right);
          } else {
            link(left, top);
            link(bottom, right);
          }
          break;
      }
    }
  // Where the field crosses CUT on an edge, in tile corners.
  const point = (key: number): [number, number] => {
    const vertical = key & 1;
    const s = key >> 1;
    const i = s % fw;
    const j = Math.floor(s / fw);
    const a = fine[s] as number;
    const b = fine[vertical ? s + fw : s + 1] as number;
    const t = Math.abs(b - a) < 1e-9 ? 0.5 : (CUT - a) / (b - a);
    const fi = vertical ? i : i + t;
    const fj = vertical ? j + t : j;
    return [(fi - 1 + 0.5) / per, (fj - 1 + 0.5) / per];
  };
  const rings: Ring[] = [];
  const seen = new Set<number>();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const ring: Ring = [];
    let prev = -1;
    let cur = start;
    for (let guard = 0; guard < 4_000_000; guard++) {
      seen.add(cur);
      ring.push(point(cur));
      const next = (adj.get(cur) ?? []).find((n) => n !== prev && !seen.has(n));
      if (next === undefined) break;
      prev = cur;
      cur = next;
    }
    if (ring.length >= 6) rings.push(ring);
  }
  return rings.map((r) =>
    chaikin(
      warp
        ? r.map(([x, y]): [number, number] => {
            const [dx, dy] = warp(x, y);
            return [x + dx, y + dy];
          })
        : r,
    ),
  );
}

/** A smooth push of the plane, in tiles, by position in the same units. */
export type Warp = (x: number, y: number) => readonly [number, number];

/** How far the ground's masses are pushed off the tile grid at most, in tiles, and over how far. */
const WARP = 0.7;
const WARP_PERIOD = 11;

/**
 * The push every mass edge, path and piece of scenery of a landing's ground takes, in landing
 * tiles: slow and under WARP, so a run of tiles along the grid draws as a long bend, and the
 * same everywhere, so a wood's trees stay on its wash and a path in a gap stays in it.
 */
export function warpOf(seed: number): Warp {
  const nx = noise(seed ^ 0x3a7f, WARP_PERIOD);
  const ny = noise(seed ^ 0x3a80, WARP_PERIOD);
  return (x, y) => [(nx(x, y) - 0.5) * 2 * WARP, (ny(x, y) - 0.5) * 2 * WARP];
}

/** A warp in landing tiles read in padded tiles. */
const padded =
  (warp: Warp): Warp =>
  (gx, gy) =>
    warp(gx - PAD, gy - PAD);

/** One round of corner cutting on a closed ring. */
function chaikin(ring: Ring): Ring {
  const out: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i] as [number, number];
    const q = ring[(i + 1) % ring.length] as [number, number];
    out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
    out.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
  }
  return out;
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
  /**
   * Terrain names by padded tile as drawn: the rim's rock as the ground inside it, and "" past
   * the map's border.
   */
  readonly at: readonly string[];
  /** 1 where the ground is drawn as the map: up to the land's edge. */
  readonly inside: Uint8Array;
}

export function gridOf(landing: Landing): Grid {
  const w = landing.width + PAD * 2;
  const h = landing.height + PAD * 2;
  const at: string[] = new Array(w * h).fill("");
  const inside = new Uint8Array(w * h);
  const terrain = (x: number, y: number): string =>
    TERRAINS[landing.tiles[y * landing.width + x] as number] as string;
  for (let y = 0; y < landing.height; y++) {
    for (let x = 0; x < landing.width; x++) {
      const i = (y + PAD) * w + x + PAD;
      // The map is drawn up to the land's edge, which the generator makes ragged: past it are
      // the rim and the woods, water and rock that run in from it, drawn as the country.
      inside[i] = landing.outside[y * landing.width + x] ? 0 : 1;
      let t = terrain(x, y);
      // The rim's rock runs straight along the map's border, so it isn't drawn as rock: it is
      // drawn as the tile just inside it, which is most often the land's edge.
      if (Math.min(x, y, landing.width - 1 - x, landing.height - 1 - y) < RIM && t === "rock") {
        const ix = Math.max(RIM, Math.min(landing.width - 1 - RIM, x));
        const iy = Math.max(RIM, Math.min(landing.height - 1 - RIM, y));
        const inner = terrain(ix, iy);
        t = RIM_KEEPS.has(inner) ? inner : "grass";
      }
      at[i] = t;
    }
  }
  return { w, h, at, inside };
}

/** The sim's rim: the outer rings of the landing, rock but for its gaps. */
const RIM = 2;
/** What the ground inside the rim may carry on across it. */
const RIM_KEEPS = new Set(["grass", "deep_grass", "water", "shore", "tree", "dark_tree", "rock"]);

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
/**
 * The rock builds that sit low (three small stones, the low slab, the boulder); the split
 * boulder and the crag stand tall and pointed.
 */
export const LOW_ROCKS: readonly number[] = [4, 2, 0];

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
      // Three to six rocks at the crest's high points (art.md, section 8), spread along it:
      // the first on the tile with the lowest hash, each next on the tile furthest from those
      // already standing.
      const on = g.filter((i) => inside[i]);
      const want = Math.max(3, Math.min(6, Math.round(on.length / 10)));
      const stood: number[] = [];
      const hashOf = (i: number): number => tileHash(i % w, Math.floor(i / w), 3);
      let first = on[0];
      for (const i of on) if (first === undefined || hashOf(i) < hashOf(first)) first = i;
      if (first !== undefined) stood.push(first);
      while (stood.length < Math.min(want, on.length)) {
        let far = -1;
        let pick = -1;
        for (const i of on) {
          let near = Number.POSITIVE_INFINITY;
          for (const s of stood)
            near = Math.min(
              near,
              Math.hypot((i % w) - (s % w), Math.floor(i / w) - Math.floor(s / w)),
            );
          if (near > far) {
            far = near;
            pick = i;
          }
        }
        if (pick < 0 || far < 2) break;
        stood.push(pick);
      }
      for (const i of stood) {
        const gx = i % w;
        const gy = Math.floor(i / w);
        scenery.push({
          kind: "rock",
          build: Math.floor(tileHash(gx, gy, 4) * 5),
          x: gx - PAD + 0.3 + r() * 0.4,
          y: gy - PAD + 0.3 + r() * 0.4,
        });
      }
    } else {
      // A few boulders, low builds only: the tall ones belong to the ridges' high points.
      g.forEach((i, k) => {
        const gx = i % w;
        const gy = Math.floor(i / w);
        if (k > 0 && tileHash(gx, gy, 6) > 0.4) return;
        scenery.push({
          kind: "rock",
          build: LOW_ROCKS[Math.floor(tileHash(gx, gy, 5) * LOW_ROCKS.length)] as number,
          x: gx - PAD + 0.5,
          y: gy - PAD + 0.62,
        });
      });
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
      } else if (t === "grass" && hsh < 0.004) {
        scenery.push({ kind: "rock", build: LOW_ROCKS[0] as number, x: x + 0.5, y: y + 0.6 });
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
  // Trees, rocks, tufts and stones go with the masses they stand in, pushed by the same warp.
  const bend = warpOf(landing.seed);
  const pushed = scenery.map((s): Standing => {
    const [dx, dy] = bend(s.x, s.y);
    return { ...s, x: s.x + dx, y: s.y + dy };
  });
  return { grid, wash, scenery: pushed, places, ridges };
}

/** A worn path's width, in tiles (art.md section 8: a tile and a half). */
export const TRAIL_WIDE = 1.4;
/**
 * How far a path wanders from the tiles the sim wore, at most, in tiles, and the length of its
 * slower wave. The sim's paths are only worn ground, walked or not, so the drawing may leave them.
 */
const WANDER = 1.3;
const MEANDER = 13;

/**
 * The worn paths as bending lines in padded tiles (art.md section 8, "Paths are worn ground").
 * The sim wears its paths along the walk from the ramp, a tile at a time, so they come out as
 * runs and right angles on the grid. Here each run between two forks is followed through its
 * tiles, cut back to the corners that matter, given a slow wander off its line, and rounded,
 * so a path bends, has no long straight run and never steps along the grid. A cache's square of
 * path is its floor and is drawn round (`floors`), not as path.
 */
export function trails(landing: Landing, grid: Grid): [number, number][][] {
  const { w, h, at } = grid;
  const floor = new Uint8Array(w * h);
  for (const c of landing.caches)
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const gx = c.x + PAD + dx;
        const gy = c.y + PAD + dy;
        if (gx >= 0 && gy >= 0 && gx < w && gy < h) floor[gy * w + gx] = 1;
      }
  const worn = (gx: number, gy: number): boolean =>
    gx >= 0 &&
    gy >= 0 &&
    gx < w &&
    gy < h &&
    at[gy * w + gx] === "path" &&
    !floor[gy * w + gx] &&
    grid.inside[gy * w + gx] === 1;
  const mass = (x: number, y: number): boolean => {
    const gx = Math.floor(x);
    const gy = Math.floor(y);
    return gx >= 0 && gy >= 0 && gx < w && gy < h && MASS_TILES.has(at[gy * w + gx] as string);
  };
  /** Whether a path of its width centred on (x, y) keeps off every mass. */
  const clear = (x: number, y: number): boolean => {
    const r = TRAIL_WIDE / 2;
    return !mass(x, y) && !mass(x + r, y) && !mass(x - r, y) && !mass(x, y + r) && !mass(x, y - r);
  };
  const crosses = (a: readonly [number, number], b: readonly [number, number]): boolean =>
    segmentHits(a, b, (gx, gy) => mass(gx, gy));
  // At most five paths leave the yard (art.md, section 8). A path leaving it is a strand of worn
  // tiles in the band from the strip out to YARD_FORK tiles past it. The five strands that lead
  // to the most worn ground keep their way in; the others are dropped from the band, and what
  // lay beyond each forks off the nearest kept path instead, out past the band.
  const far = yardDistance(landing, grid);
  const dropped = strandsPastFive(worn, far, w, h);
  const on = (gx: number, gy: number): boolean => worn(gx, gy) && !dropped.has(gy * w + gx);
  const ways = (i: number): number[] => {
    const gx = i % w;
    const gy = Math.floor(i / w);
    const out: number[] = [];
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const)
      if (on(gx + dx, gy + dy)) out.push((gy + dy) * w + gx + dx);
    return out;
  };
  // Runs between forks and ends, each a list of tiles.
  const runs: number[][] = [];
  const walked = new Set<string>();
  const key = (a: number, b: number): string => (a < b ? `${a}/${b}` : `${b}/${a}`);
  const stops = (i: number): boolean => ways(i).length !== 2;
  const follow = (from: number, next: number): number[] => {
    const run = [from];
    let prev = from;
    let cur = next;
    walked.add(key(from, next));
    for (let guard = 0; guard < w * h; guard++) {
      run.push(cur);
      if (stops(cur) || cur === from) break;
      const onward = ways(cur).find((n) => n !== prev && !walked.has(key(cur, n)));
      if (onward === undefined) break;
      walked.add(key(cur, onward));
      prev = cur;
      cur = onward;
    }
    return run;
  };
  for (let i = 0; i < w * h; i++) {
    if (!on(i % w, Math.floor(i / w)) || !stops(i)) continue;
    for (const n of ways(i)) if (!walked.has(key(i, n))) runs.push(follow(i, n));
  }
  // Loops with no fork on them.
  for (let i = 0; i < w * h; i++) {
    if (!on(i % w, Math.floor(i / w))) continue;
    for (const n of ways(i)) if (!walked.has(key(i, n))) runs.push(follow(i, n));
  }
  // Each worn tile just past a dropped strand forks off the nearest kept path out past the band,
  // if one is close (a fork is short, under the ten tiles a path may run straight) and the way
  // to it keeps off the masses.
  const past = YARD_EDGE + YARD_FORK;
  const reached = new Uint8Array(w * h);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++)
    if ((far[i] as number) <= YARD_EDGE + 1 && on(i % w, Math.floor(i / w))) {
      reached[i] = 1;
      queue.push(i);
    }
  for (let head = 0; head < queue.length; head++)
    for (const n of ways(queue[head] as number))
      if (!reached[n]) {
        reached[n] = 1;
        queue.push(n);
      }
  const keptOut: number[] = [];
  for (let i = 0; i < w * h; i++) if (reached[i] && (far[i] as number) >= past) keptOut.push(i);
  for (const s of dropped) {
    if ((far[s] as number) !== past) continue;
    for (const n of [s - 1, s + 1, s - w, s + w]) {
      if ((far[n] as number) !== past + 1 || !on(n % w, Math.floor(n / w))) continue;
      let best = -1;
      let d = 9;
      for (const t of keptOut) {
        const e = Math.hypot((t % w) - (n % w), Math.floor(t / w) - Math.floor(n / w));
        if (e >= d || e < 2) continue;
        let ok = true;
        for (let q = 0.5; q < e && ok; q += 0.5) {
          const f = q / e;
          const x = (n % w) + ((t % w) - (n % w)) * f + 0.5;
          const y = Math.floor(n / w) + (Math.floor(t / w) - Math.floor(n / w)) * f + 0.5;
          if (!clear(x, y) || (far[Math.floor(y) * w + Math.floor(x)] as number) < past) ok = false;
        }
        const from: [number, number] = [(n % w) + 0.5, Math.floor(n / w) + 0.5];
        if (ok && crosses(from, [(t % w) + 0.5, Math.floor(t / w) + 0.5])) ok = false;
        if (ok) {
          d = e;
          best = t;
        }
      }
      if (best >= 0) runs.push([best, n]);
    }
  }
  const out: [number, number][][] = [];
  for (const run of runs) {
    const pts: [number, number][] = run.map((i) => [(i % w) + 0.5, Math.floor(i / w) + 0.5]);
    if (pts.length < 2) continue;
    // The corners that matter: a staircase becomes the slope it climbs.
    const kept = simplify(pts, 0.9, crosses);
    // Even steps along it, each pushed off the line by a meander of two waves along its length
    // (their phases by where the run starts), held at the two ends so runs still meet at their
    // forks.
    const even = resample(kept, 1);
    const n = even.length;
    const start = run[0] as number;
    const p1 = tileHash(start % w, Math.floor(start / w), landing.seed ^ 0x7a11) * Math.PI * 2;
    const p2 = tileHash(start % w, Math.floor(start / w), landing.seed ^ 0x7a12) * Math.PI * 2;
    const moved = even.map(([x, y], k): [number, number] => {
      if (k === 0 || k === n - 1) return [x, y];
      const p = even[Math.max(0, k - 1)] as [number, number];
      const q = even[Math.min(n - 1, k + 1)] as [number, number];
      const tx = q[0] - p[0];
      const ty = q[1] - p[1];
      const len = Math.hypot(tx, ty) || 1;
      const hold = Math.min(1, k / 3, (n - 1 - k) / 3);
      const wave =
        Math.sin((k * Math.PI * 2) / MEANDER + p1) * 0.7 +
        Math.sin((k * Math.PI * 2) / (MEANDER * 0.43) + p2) * 0.3;
      // Held back where the wander would take it into a wood, water or a ridge, so a path
      // passes a mass only where the worn tiles do, at a gap; and bent the other way, away from
      // the mass, before it is let run straight beside it.
      const push = wave * WANDER * hold;
      for (const f of [1, -1, 0.5, -0.5, 0.25]) {
        const px = x - (ty / len) * push * f;
        const py = y + (tx / len) * push * f;
        if (clear(px, py)) return [px, py];
      }
      return [x, y];
    });
    // Each point keeps off the masses, but the step between two wandered points can still clip
    // a mass's corner. Such a step goes back to the unwandered line, whose steps lie on the
    // simplified run and keep off; putting a point back can make its other step clip, so repeat.
    for (let again = true; again; ) {
      again = false;
      for (let k = 1; k < n; k++) {
        if (!crosses(moved[k - 1] as [number, number], moved[k] as [number, number])) continue;
        for (const j of [k - 1, k])
          if (moved[j] !== even[j]) {
            moved[j] = even[j] as [number, number];
            again = true;
          }
      }
    }
    // Rounding cuts each corner with a chord; a corner whose chord would cut a mass is kept.
    out.push(roundOpen(roundOpen(roundOpen(moved, crosses), crosses), crosses));
  }
  return out;
}

/** The terrains a path keeps off but at a gap: woods, water and ridges. */
const MASS_TILES = new Set(["tree", "dark_tree", "water", "rock"]);
/** The most paths that leave the yard; the others fork off this many tiles out or more. */
export const MOST_EXITS = 5;
export const YARD_FORK = 8;
/** How far out from the strip a strand of path runs before it counts as leaving the yard. */
const LEAVES = 3;
/** Tiles past the yard a path has to run to count as leaving it: the strip round it. */
export const YARD_EDGE = 2;

/**
 * The paths that leave the yard. Each is a strand: a group of worn tiles, joined four ways, in
 * the band from the strip's edge (YARD_EDGE + 1 steps from the yard) out to YARD_EDGE +
 * YARD_FORK, that reaches the strip's edge and runs `leaves` tiles or more out from it. Ranked by
 * how much worn ground lies past the band through them, then by their own size.
 */
export function yardStrands(
  worn: (gx: number, gy: number) => boolean,
  far: Int32Array,
  w: number,
  h: number,
  leaves = LEAVES,
): { tiles: number[]; beyond: number }[] {
  const lo = YARD_EDGE + 1;
  const hi = YARD_EDGE + YARD_FORK;
  const isWorn = (i: number): boolean => worn(i % w, Math.floor(i / w));
  const next = (i: number): number[] => {
    const x = i % w;
    const out: number[] = [];
    if (x > 0) out.push(i - 1);
    if (x < w - 1) out.push(i + 1);
    if (i >= w) out.push(i - w);
    if (i < w * (h - 1)) out.push(i + w);
    return out;
  };
  const inBand = (i: number): boolean =>
    (far[i] as number) >= lo && (far[i] as number) <= hi && isWorn(i);
  const seen = new Uint8Array(w * h);
  const strands: { tiles: number[]; beyond: number }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !inBand(i)) continue;
    const tiles = [i];
    seen[i] = 1;
    for (let k = 0; k < tiles.length; k++)
      for (const n of next(tiles[k] as number))
        if (!seen[n] && inBand(n)) {
          seen[n] = 1;
          tiles.push(n);
        }
    // It touches the strip and runs out from it; a lane in the strip that only brushes the band
    // is not a path leaving.
    if (!tiles.some((t) => (far[t] as number) === lo)) continue;
    if (!tiles.some((t) => (far[t] as number) >= lo + leaves)) continue;
    // The worn ground past the band that this strand leads to.
    const out = new Set<number>();
    const queue = tiles.filter((t) => (far[t] as number) === hi);
    for (let k = 0; k < queue.length; k++)
      for (const n of next(queue[k] as number))
        if ((far[n] as number) > hi && isWorn(n) && !out.has(n)) {
          out.add(n);
          queue.push(n);
        }
    strands.push({ tiles, beyond: out.size });
  }
  strands.sort(
    (a, b) =>
      b.beyond - a.beyond ||
      b.tiles.length - a.tiles.length ||
      (a.tiles[0] as number) - (b.tiles[0] as number),
  );
  return strands;
}

/**
 * The padded tiles drawn paths cover, at their width: every tile a line crosses and those next
 * to it, so a path that wavers across a tile edge still covers one band of tiles.
 */
export function pathTiles(lines: readonly [number, number][][], w: number, h: number): Set<number> {
  const out = new Set<number>();
  for (const t of lines)
    for (let k = 1; k < t.length; k++) {
      const [ax, ay] = t[k - 1] as [number, number];
      const [bx, by] = t[k] as [number, number];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25));
      for (let q = 0; q <= n; q++) {
        const x = Math.floor(ax + ((bx - ax) * q) / n);
        const y = Math.floor(ay + ((by - ay) * q) / n);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h)
              out.add((y + dy) * w + x + dx);
      }
    }
  return out;
}

/**
 * The worn tiles to leave undrawn so that at most MOST_EXITS paths leave the yard. A drawn path
 * covers the tiles next to its worn ones too (`pathTiles`), so the strands are found on the worn
 * tiles widened by one, as the drawing will be: a strand that would end a tile short of the strip
 * or of LEAVES counts, and two runs two tiles apart are one strand, as their drawings join.
 */
export function strandsPastFive(
  worn: (gx: number, gy: number) => boolean,
  far: Int32Array,
  w: number,
  h: number,
): Set<number> {
  const wide = (gx: number, gy: number): boolean => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (worn(gx + dx, gy + dy)) return true;
    return false;
  };
  return new Set(
    yardStrands(wide, far, w, h)
      .slice(MOST_EXITS)
      .flatMap((s) => s.tiles)
      .filter((t) => worn(t % w, Math.floor(t / w))),
  );
}

/**
 * How far each padded tile is from the yard, the city's district, in steps (4 ways): 0 in it.
 * Tiles nothing walks to are as far as the grid is wide.
 */
export function yardDistance(landing: Landing, grid: Grid): Int32Array {
  const { w, h } = grid;
  const far = new Int32Array(w * h).fill(w + h);
  const c = landing.city;
  const yard = landing.districtAt[(c.y + (c.height >> 1)) * landing.width + c.x + (c.width >> 1)];
  const queue: number[] = [];
  for (let y = 0; y < landing.height; y++)
    for (let x = 0; x < landing.width; x++)
      if (landing.districtAt[y * landing.width + x] === yard) {
        const i = (y + PAD) * w + x + PAD;
        far[i] = 0;
        queue.push(i);
      }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % w;
    const y = Math.floor(i / w);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if ((far[j] as number) <= (far[i] as number) + 1) continue;
      far[j] = (far[i] as number) + 1;
      queue.push(j);
    }
  }
  return far;
}

/** A cache's floor: a round patch of worn ground, in padded tiles (centre and radius). */
export function floors(landing: Landing): [number, number, number][] {
  return landing.caches.map((c) => [c.x + PAD + 0.5, c.y + PAD + 0.5, 2.3]);
}

/**
 * Douglas-Peucker: the points of a line that keep it within `eps` tiles, and keep each straight
 * stretch off anything `blocked` says it may not cross (a path's short cut across a wood's
 * corner).
 */
function simplify(
  pts: readonly [number, number][],
  eps: number,
  blocked: (a: readonly [number, number], b: readonly [number, number]) => boolean,
): [number, number][] {
  if (pts.length <= 2) return [...pts];
  const a = pts[0] as [number, number];
  const b = pts[pts.length - 1] as [number, number];
  let worst = -1;
  let far = 0;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i] as [number, number];
    const d =
      len < 1e-9
        ? Math.hypot(p[0] - a[0], p[1] - a[1])
        : Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / len;
    if (d > far) {
      far = d;
      worst = i;
    }
  }
  const crosses = blocked(a, b);
  if (!crosses && (worst < 0 || far <= eps)) return [a, b];
  // A straight run that crosses with every point on its line is split in the middle.
  if (worst < 0) worst = pts.length >> 1;
  const left = simplify(pts.slice(0, worst + 1), eps, blocked);
  const right = simplify(pts.slice(worst), eps, blocked);
  return [...left.slice(0, -1), ...right];
}

/** A line cut into steps of about `step` tiles. */
function resample(pts: readonly [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [pts[0] as [number, number]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1] as [number, number];
    const q = pts[i] as [number, number];
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 1; k <= n; k++)
      out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  }
  return out;
}

/**
 * One round of corner cutting on an open line, keeping its two ends. A corner whose cut would
 * cross what `blocked` forbids is kept, so a line whose steps keep off stays off.
 */
function roundOpen(
  pts: readonly [number, number][],
  blocked: (a: readonly [number, number], b: readonly [number, number]) => boolean,
): [number, number][] {
  if (pts.length < 3) return [...pts];
  const out: [number, number][] = [pts[0] as [number, number]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i] as [number, number];
    const q = pts[i + 1] as [number, number];
    const near: [number, number] = [p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25];
    if (i > 0 && blocked(out[out.length - 1] as [number, number], near)) out.push(p);
    out.push(near);
    out.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
  }
  out.push(pts[pts.length - 1] as [number, number]);
  return out;
}

/**
 * Whether the straight segment from a to b passes through a tile `hit` says yes to: every tile
 * it enters, walked along the grid, and both side tiles where it passes through a corner.
 */
export function segmentHits(
  a: readonly [number, number],
  b: readonly [number, number],
  hit: (gx: number, gy: number) => boolean,
): boolean {
  let gx = Math.floor(a[0]);
  let gy = Math.floor(a[1]);
  const ex = Math.floor(b[0]);
  const ey = Math.floor(b[1]);
  if (hit(gx, gy)) return true;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const stepX = Math.abs(dx) > 1e-12 ? 1 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const stepY = Math.abs(dy) > 1e-12 ? 1 / Math.abs(dy) : Number.POSITIVE_INFINITY;
  let tx = sx > 0 ? (gx + 1 - a[0]) * stepX : sx < 0 ? (a[0] - gx) * stepX : stepX;
  let ty = sy > 0 ? (gy + 1 - a[1]) * stepY : sy < 0 ? (a[1] - gy) * stepY : stepY;
  for (let guard = Math.abs(ex - gx) + Math.abs(ey - gy) + 2; guard > 0; guard--) {
    if (gx === ex && gy === ey) return false;
    if (Math.abs(tx - ty) < 1e-9) {
      // Through a corner, or near enough that rounding could put a point on either side.
      if (hit(gx + sx, gy) || hit(gx, gy + sy)) return true;
      gx += sx;
      gy += sy;
      tx += stepX;
      ty += stepY;
    } else if (tx < ty) {
      gx += sx;
      tx += stepX;
    } else {
      gy += sy;
      ty += stepY;
    }
    if (hit(gx, gy)) return true;
  }
  return hit(ex, ey);
}

/** The longest stretch of a line that stays within `eps` tiles of straight, in tiles. */
export function longestStraight(pts: readonly [number, number][], eps = 0.25): number {
  let best = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i] as [number, number];
    for (let j = i + 2; j < pts.length; j++) {
      const b = pts[j] as [number, number];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      let ok = true;
      for (let k = i + 1; k < j && ok; k++) {
        const p = pts[k] as [number, number];
        if (Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / (len || 1) > eps) ok = false;
      }
      if (!ok) break;
      best = Math.max(best, len);
    }
  }
  return best;
}

/** A path for rings of padded tile corners, in screen pixels at a view. */
function ringPath(rings: readonly Ring[], v: View, lift = 0, dx = 0, dy = 0): Path2D {
  const p = new Path2D();
  for (const ring of rings) {
    ring.forEach(([gx, gy], i) => {
      const [sx, sy] = toScreen(v, gx - PAD + dx, gy - PAD + dy, lift);
      if (i === 0) p.moveTo(sx, sy);
      else p.lineTo(sx, sy);
    });
    p.closePath();
  }
  return p;
}

/** The outline of every tile `pick` takes, as curves, pushed by `warp` (in padded tiles). */
function outline(grid: Grid, pick: (i: number) => boolean, warp: Warp | null): Ring[] {
  const mask = new Uint8Array(grid.w * grid.h);
  for (let i = 0; i < mask.length; i++) mask[i] = pick(i) ? 1 : 0;
  return curves(mask, grid.w, grid.h, FINE, warp);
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
  /**
   * Leave the ground past the land's edge clear, for the country (`bakeCountry`) to
   * show through from under it.
   */
  readonly clear?: boolean;
}

/** What a baking generator returns, run to its end. */
export function finished<T>(steps: Generator<void, T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** The ground of a landing baked into one bitmap at a view. */
export function bakeGround(landing: Landing, plan: GroundPlan, b: Baking): HTMLCanvasElement {
  return finished(bakingGround(landing, plan, b));
}

/** `bakeGround` a pass at a time: it yields after each slow pass and returns the bitmap. */
export function* bakingGround(
  landing: Landing,
  plan: GroundPlan,
  b: Baking,
): Generator<void, HTMLCanvasElement> {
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
  const bend = warpOf(landing.seed);
  const warp = padded(bend);
  /** The screen point of a landing tile position pushed by the warp. */
  const bent = (x: number, y: number, z = 0): [number, number] => {
    const [dx, dy] = bend(x, y);
    return toScreen(v, x + dx, y + dy, z);
  };
  const edge = outline(grid, (i) => inside[i] === 1, warp);
  fill(edge, wash.open);
  yield;
  // Pockets: each district a shade lighter or darker than the open plane, or neither.
  const districtOf = (i: number): number => {
    const x = (i % w) - PAD;
    const y = Math.floor(i / w) - PAD;
    if (x < 0 || y < 0 || x >= landing.width || y >= landing.height) return -1;
    return landing.districtAt[y * landing.width + x] as number;
  };
  for (const [k, colour] of wash.pockets.entries()) {
    fill(
      outline(
        grid,
        (i) => {
          const d = districtOf(i);
          return inside[i] === 1 && d > 0 && d % 3 === k;
        },
        warp,
      ),
      colour,
    );
    yield;
  }
  const terrain = (names: readonly string[], push: Warp | null = warp): Ring[] =>
    outline(grid, (i) => inside[i] === 1 && names.includes(at[i] as string), push);
  fill(terrain(["deep_grass"]), wash.deep);
  yield;
  // Worn paths and the caches' floors, drawn in plan through the projection's affine so a path
  // is as wide going north as going east.
  g.save();
  g.setTransform(
    v.tile,
    0,
    -SHEAR * v.tile,
    DEPTH * v.tile,
    v.ox - PAD * v.tile * (1 - SHEAR),
    v.oy - PAD * DEPTH * v.tile,
  );
  g.strokeStyle = wash.path;
  g.fillStyle = wash.path;
  g.lineWidth = TRAIL_WIDE;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const line of trails(landing, grid)) {
    g.beginPath();
    line.forEach(([x, y], k) => {
      const [dx, dy] = warp(x, y);
      if (k === 0) g.moveTo(x + dx, y + dy);
      else g.lineTo(x + dx, y + dy);
    });
    g.stroke();
  }
  for (const [x, y, r] of floors(landing)) {
    g.beginPath();
    g.ellipse(x, y, r, r * 0.9, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  yield;
  fill(terrain(["shore", "water", "bridge"]), wash.shore);
  yield;
  const water = terrain(["water", "bridge"]);
  fill(water, wash.water);
  if (water.length > 0) {
    g.strokeStyle = wash.waterEdge;
    g.lineWidth = Math.max(1, v.tile * 0.08);
    g.stroke(ringPath(water, v));
  }
  yield;
  // A den's floor stays where the sim laid it, round the den.
  fill(terrain(["den"], null), wash.den);
  yield;
  // Ridges: the fall on the ground, then the top raised over it, so the fall shows on the
  // side toward the viewer.
  const ridgeSet = new Set(plan.ridges.flat());
  const ridge = outline(grid, (i) => inside[i] === 1 && ridgeSet.has(i), warp);
  yield;
  // Each wood casts one shadow for its mass, and each ridge one for its raised top, east along
  // the ground (art.md, section 4); the trees standing in a wood cast none of their own.
  castMasses(
    g,
    b,
    [
      [terrain(["tree", "dark_tree"]), WOOD_SHADOW],
      [ridge, RIDGE],
    ],
    (rings, dx, dy) => ringPath(rings, v, 0, dx, dy),
  );
  yield;
  fill(terrain(["tree"]), wash.wood);
  yield;
  fill(terrain(["dark_tree"]), wash.darkWood);
  yield;
  fill(ridge, wash.ridgeFall);
  fill(ridge, wash.ridgeTop, RIDGE);
  if (ridge.length > 0) {
    g.strokeStyle = wash.ridgeEdge;
    g.lineWidth = Math.max(1, v.tile * 0.06);
    g.stroke(ringPath(ridge, v, RIDGE));
  }
  yield;
  // Bridges: planks across the water, a tile at a time, with a rail each side.
  for (let i = 0; i < at.length; i++) {
    if (at[i] !== "bridge" || !inside[i]) continue;
    const x = (i % w) - PAD;
    const y = Math.floor(i / w) - PAD;
    const along = at[i - 1] === "bridge" || at[i + 1] === "bridge" ? "x" : "y";
    // Pushed like the water under it.
    const quad = (x0: number, y0: number, x1: number, y1: number, z: number): number[][] => [
      bent(x0, y0, z),
      bent(x1, y0, z),
      bent(x1, y1, z),
      bent(x0, y1, z),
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
      const a = along === "x" ? bent(x + k / 4, y0, 0.08) : bent(x0, y + k / 4, 0.08);
      const c = along === "x" ? bent(x + k / 4, y1, 0.08) : bent(x1, y + k / 4, 0.08);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(c[0], c[1]);
      g.stroke();
    }
    g.strokeStyle = wash.plank[2];
    g.lineWidth = Math.max(1, v.tile * 0.07);
    for (const side of [0, 1]) {
      const a = along === "x" ? bent(x, side ? y1 : y0, 0.3) : bent(side ? x1 : x0, y, 0.3);
      const c = along === "x" ? bent(x + 1, side ? y1 : y0, 0.3) : bent(side ? x1 : x0, y + 1, 0.3);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(c[0], c[1]);
      g.stroke();
    }
  }
  yield;
  // The edge beyond the map, once more over the masses, so they end at it.
  g.save();
  g.fillStyle = wash.outside;
  if (b.clear) g.globalCompositeOperation = "destination-out";
  const all = new Path2D();
  all.rect(0, 0, b.width, b.height);
  all.addPath(ringPath(edge, v));
  g.fill(all, "evenodd");
  g.restore();
  if (!b.bare) standOn(g, v, b, plan.scenery);
  return canvas;
}

/**
 * The shadows masses cast, each set of rings standing `tall` tiles high, laid opaque on a layer
 * of their own and put down once at the shadow's strength, so where two meet the ground darkens
 * once. `path` gives a set's rings moved by (dx, dy) tiles along the ground.
 */
function castMasses(
  g: CanvasRenderingContext2D,
  b: { readonly width: number; readonly height: number },
  masses: readonly (readonly [readonly Ring[], number])[],
  path: (rings: readonly Ring[], dx: number, dy: number) => Path2D,
): void {
  if (masses.every(([rings]) => rings.length === 0)) return;
  const layer = document.createElement("canvas");
  layer.width = b.width;
  layer.height = b.height;
  const l = context2d(layer);
  l.fillStyle = SHADOW;
  for (const [rings, tall] of masses) {
    if (rings.length === 0) continue;
    const [dx, dy] = castOf(0, 0, tall);
    l.fill(path(rings, dx, dy), "evenodd");
  }
  g.save();
  g.globalAlpha = SHADOW_ALPHA;
  g.drawImage(layer, 0, 0);
  g.restore();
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

// ---------------------------------------------------------------------------
// The country past the map's edge (the #753 look pass's ruling): the land
// carries on one value darker, with masses, water and thinned trees, so a
// wide frame is a landscape and never a letterbox. Nothing walkable or
// lettered stands there. Near the edge the map's own masses run on out of it,
// wandering and thinning; further out the masses come from noise.

/** Tiles the country runs past the map's edge, east and west, and north and south. */
export const COUNTRY_X = 40;
export const COUNTRY_Y = 64;
/** What the country is darkened by: one value. */
const COUNTRY_DARK = 0.86;

/** The country's terrain grid: the map's tiles in the middle, padded by COUNTRY_X and COUNTRY_Y. */
export interface Country {
  readonly w: number;
  readonly h: number;
  /** Terrain names by tile, the map's own on the map. */
  readonly at: readonly string[];
  /** Trees standing in the country's woods, thinned, and rocks on its rock, in landing tiles. */
  readonly trees: readonly Standing[];
  /** The rock mass each tile of rock belongs to (`massLift` gives its height); -1 off rock. */
  readonly mass: Int32Array;
}

/** How wide a mass of the country's rock is, about, in tiles. */
const MASS = 7;
/** The most tiles of ground shut inside rock that are filled as rock, so no pit shows in it. */
const HOLE_MOST = 60;
/** How high a mass of the country's rock stands, in tiles: from 0.5 to 1.2, by mass. */
export const massLift = (m: number): number => 0.5 + tileHash(m, 0, 83) * 0.7;

// The rim is drawn as the tile inside it (gridOf), so rock here is the land's edge or a ridge.
const MASSES = new Set(["water", "tree", "dark_tree", "deep_grass", "rock"]);

/** The country round a landing. */
export function countryOf(landing: Landing, grid: Grid): Country {
  const w = landing.width + 2 * COUNTRY_X;
  const h = landing.height + 2 * COUNTRY_Y;
  const at: string[] = new Array(w * h).fill("");
  const seed = landing.seed;
  const warpX = noise(seed ^ 0xc0a1, 9);
  const warpY = noise(seed ^ 0xc0a2, 9);
  const carry = noise(seed ^ 0xc0a3, 5);
  const woods = noise(seed ^ 0xc0a4, 11);
  const lakes = noise(seed ^ 0xc0a5, 14);
  const deep = noise(seed ^ 0xc0a6, 7);
  const pines = noise(seed ^ 0xc0a7, 23);
  // The map's ground as drawn: its rim is already the ground inside it (gridOf).
  const mapAt = (x: number, y: number): string => grid.at[(y + PAD) * grid.w + x + PAD] as string;
  for (let cy = 0; cy < h; cy++)
    for (let cx = 0; cx < w; cx++) {
      const x = cx - COUNTRY_X;
      const y = cy - COUNTRY_Y;
      const i = cy * w + cx;
      if (x >= 0 && y >= 0 && x < landing.width && y < landing.height) {
        at[i] = mapAt(x, y);
        continue;
      }
      const out = Math.max(-x, -y, x - landing.width + 1, y - landing.height + 1, 0);
      // The map's masses run on out of it, wandering, and thin with distance.
      const wx = x + (warpX(cx, cy) - 0.5) * Math.min(out, 10) * 1.6;
      const wy = y + (warpY(cx, cy) - 0.5) * Math.min(out, 10) * 1.6;
      const sx = Math.max(RIM, Math.min(landing.width - 1 - RIM, Math.round(wx)));
      const sy = Math.max(RIM, Math.min(landing.height - 1 - RIM, Math.round(wy)));
      const edge = mapAt(sx, sy);
      let t = "grass";
      if (MASSES.has(edge) && carry(cx, cy) > out / 26) t = edge;
      else if (lakes(cx, cy) > 0.78) t = "water";
      else if (woods(cx, cy) > 0.62) t = pines(cx, cy) > 0.5 ? "dark_tree" : "tree";
      else if (deep(cx, cy) > 0.66) t = "deep_grass";
      at[i] = t;
    }
  // Water gets a shore round it, as on the map.
  const shore = at.map((t, i) => {
    if (t === "water" || t === "") return t;
    const cx = i % w;
    const cy = Math.floor(i / w);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (at[(cy + dy) * w + cx + dx] === "water") return "shore";
    return t;
  });
  // Ground the map doesn't draw, shut inside rock and small, is rock too: a hole would read as
  // a pit in it.
  const drawn = (cx: number, cy: number): boolean => {
    const gx = cx - COUNTRY_X + PAD;
    const gy = cy - COUNTRY_Y + PAD;
    return gx >= 0 && gy >= 0 && gx < grid.w && gy < grid.h && grid.inside[gy * grid.w + gx] === 1;
  };
  const step4 = (i: number): number[] => {
    const cx = i % w;
    const out: number[] = [];
    if (cx > 0) out.push(i - 1);
    if (cx < w - 1) out.push(i + 1);
    if (i >= w) out.push(i - w);
    if (i < w * (h - 1)) out.push(i + w);
    return out;
  };
  const looked = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (looked[i] || shore[i] === "rock") continue;
    const part = [i];
    looked[i] = 1;
    let shut = true;
    for (let k = 0; k < part.length; k++) {
      const j = part[k] as number;
      const cx = j % w;
      const cy = Math.floor(j / w);
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1 || drawn(cx, cy)) shut = false;
      for (const n of step4(j))
        if (!looked[n] && shore[n] !== "rock") {
          looked[n] = 1;
          part.push(n);
        }
    }
    if (shut && part.length <= HOLE_MOST) for (const j of part) shore[j] = "rock";
  }
  // The rock in masses: each tile goes to the nearest of a jittered point every MASS tiles.
  const cells = Math.ceil(w / MASS) + 1;
  const mass = new Int32Array(w * h).fill(-1);
  for (let i = 0; i < w * h; i++) {
    if (shore[i] !== "rock") continue;
    const cx = i % w;
    const cy = Math.floor(i / w);
    const kx = Math.floor(cx / MASS);
    const ky = Math.floor(cy / MASS);
    let best = Number.POSITIVE_INFINITY;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const px = (kx + dx + 0.2 + tileHash(kx + dx, ky + dy, 81) * 0.6) * MASS;
        const py = (ky + dy + 0.2 + tileHash(kx + dx, ky + dy, 82) * 0.6) * MASS;
        const d = (cx - px) ** 2 + (cy - py) ** 2;
        if (d < best) {
          best = d;
          mass[i] = (ky + dy + 1) * cells + kx + dx + 1;
        }
      }
  }
  // How far each tile of rock is from the ground round it, in steps.
  const depth = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++)
    if (shore[i] !== "rock") {
      depth[i] = 0;
      queue.push(i);
    }
  for (let k = 0; k < queue.length; k++) {
    const j = queue[k] as number;
    for (const n of step4(j))
      if (depth[n] === -1) {
        depth[n] = (depth[j] as number) + 1;
        queue.push(n);
      }
  }
  // Trees: thinner than the map's, in clumps, and only past the map's drawn edge.
  const trees: Standing[] = [];
  const clump = noise(seed ^ 0xc0a8, 4);
  for (let cy = 0; cy < h; cy++)
    for (let cx = 0; cx < w; cx++) {
      const t = shore[cy * w + cx];
      if (t !== "tree" && t !== "dark_tree") continue;
      const x = cx - COUNTRY_X;
      const y = cy - COUNTRY_Y;
      const gx = x + PAD;
      const gy = y + PAD;
      if (gx >= 0 && gy >= 0 && gx < grid.w && gy < grid.h && grid.inside[gy * grid.w + gx])
        continue;
      const hsh = tileHash(cx, cy, 71);
      if (hsh > 0.03 + Math.max(0, clump(cx, cy) - 0.55) * 0.5) continue;
      trees.push({
        kind: t,
        build: Math.floor(tileHash(cx, cy, 72) * 5),
        x: x + 0.25 + tileHash(cx, cy, 73) * 0.5,
        y: y + 0.3 + tileHash(cx, cy, 74) * 0.5,
      });
    }
  // Rocks on the rock past the map's drawn edge (art.md, section 8): a crag or a split boulder
  // at each mass's deepest tile, and a low rock in most blocks of four tiles by four, so no top
  // lies bare. Each stands on its mass's top, which is lifted.
  const rocks: { i: number; build: number }[] = [];
  const deepest = new Map<number, number>();
  for (let i = 0; i < w * h; i++) {
    const m = mass[i] as number;
    if (m < 0 || drawn(i % w, Math.floor(i / w)) || (depth[i] as number) < 2) continue;
    const was = deepest.get(m);
    if (was === undefined || (depth[i] as number) > (depth[was] as number)) deepest.set(m, i);
  }
  for (const i of deepest.values())
    rocks.push({ i, build: tileHash(i % w, Math.floor(i / w), 75) < 0.5 ? 1 : 3 });
  for (let by = 0; by < h; by += 4)
    for (let bx = 0; bx < w; bx += 4) {
      let pick = -1;
      for (let cy = by; cy < Math.min(h, by + 4); cy++)
        for (let cx = bx; cx < Math.min(w, bx + 4); cx++) {
          const i = cy * w + cx;
          if ((mass[i] as number) < 0 || drawn(cx, cy) || (depth[i] as number) < 1) continue;
          if (pick < 0 || tileHash(cx, cy, 76) < tileHash(pick % w, Math.floor(pick / w), 76))
            pick = i;
        }
      if (pick < 0 || tileHash(bx, by, 77) > 0.85) continue;
      if (
        [...deepest.values()].some(
          (d) =>
            Math.abs((d % w) - (pick % w)) + Math.abs(Math.floor(d / w) - Math.floor(pick / w)) < 3,
        )
      )
        continue;
      const low = LOW_ROCKS[Math.floor(tileHash(bx, by, 78) * LOW_ROCKS.length)] as number;
      rocks.push({ i: pick, build: low });
    }
  for (const { i, build } of rocks) {
    const cx = i % w;
    const cy = Math.floor(i / w);
    // Up by the mass's height on screen: north by lift / DEPTH, and west to keep its column.
    const up = massLift(mass[i] as number) / DEPTH;
    trees.push({
      kind: "rock",
      build,
      x: cx - COUNTRY_X + 0.3 + tileHash(cx, cy, 79) * 0.4 - SHEAR * up,
      y: cy - COUNTRY_Y + 0.4 + tileHash(cx, cy, 80) * 0.3 - up,
    });
  }
  const bend = warpOf(seed);
  const pushed = trees.map((s): Standing => {
    const [dx, dy] = bend(s.x, s.y);
    return { ...s, x: s.x + dx, y: s.y + dy };
  });
  pushed.sort((a, b) => a.y - b.y || a.x - b.x);
  return { w, h, at: shore, trees: pushed, mass };
}

/** A colour `k` of the way to black. */
export function darken(hex: string, k = COUNTRY_DARK): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const c = (s: number): string =>
    Math.round(((n >> s) & 255) * k)
      .toString(16)
      .padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
}

/**
 * The country baked into one bitmap at a view: the open plane in the ground past the edge's
 * colour, and its masses one value darker than the map's. `b.view` places landing tile (0, 0).
 */
export function bakeCountry(landing: Landing, country: Country, b: Baking): HTMLCanvasElement {
  return finished(bakingCountry(landing, country, b));
}

/** `bakeCountry` a layer at a time: it yields after each layer and returns the bitmap. */
export function* bakingCountry(
  landing: Landing,
  country: Country,
  b: Baking,
): Generator<void, HTMLCanvasElement> {
  const wash = WASHES[landing.biome];
  const canvas = document.createElement("canvas");
  canvas.width = b.width;
  canvas.height = b.height;
  const g = context2d(canvas);
  const v = b.view;
  g.fillStyle = wash.outside;
  g.fillRect(0, 0, b.width, b.height);
  const bend = warpOf(landing.seed);
  const ringsOf = (names: readonly string[]): Ring[] => {
    const mask = new Uint8Array(country.w * country.h);
    for (let i = 0; i < mask.length; i++) mask[i] = names.includes(country.at[i] as string) ? 1 : 0;
    return curves(mask, country.w, country.h, 2, (cx, cy) => bend(cx - COUNTRY_X, cy - COUNTRY_Y));
  };
  const path = (rings: readonly Ring[], dx = 0, dy = 0, lift = 0): Path2D => {
    const p = new Path2D();
    for (const ring of rings) {
      ring.forEach(([cx, cy], i) => {
        const [sx, sy] = toScreen(v, cx - COUNTRY_X + dx, cy - COUNTRY_Y + dy, lift);
        if (i === 0) p.moveTo(sx, sy);
        else p.lineTo(sx, sy);
      });
      p.closePath();
    }
    return p;
  };
  const layer = (rings: readonly Ring[], colour: string): void => {
    if (rings.length === 0) return;
    g.fillStyle = colour;
    g.fill(path(rings), "evenodd");
  };
  layer(ringsOf(["deep_grass"]), darken(wash.deep));
  yield;
  layer(ringsOf(["shore", "water"]), darken(wash.shore));
  yield;
  layer(ringsOf(["water"]), darken(wash.water));
  yield;
  // The country's woods and rock cast their shadows as the map's do, the rock at its masses'
  // middle height.
  const rock = ringsOf(["rock"]);
  castMasses(
    g,
    b,
    [
      [ringsOf(["tree", "dark_tree"]), WOOD_SHADOW],
      [rock, 0.85],
    ],
    path,
  );
  yield;
  layer(ringsOf(["tree"]), darken(wash.wood));
  yield;
  layer(ringsOf(["dark_tree"]), darken(wash.darkWood));
  yield;
  // Rock stands in masses (`Country.mass`), north to south, each raised by its own height: its
  // faces turned west lit, those turned east or south in shade, and the top between, in the
  // rock tones a value darker, with a dark line round the top that parts it from the next.
  const [shade, top, lit] = ROCK.map((c) => darken(c)) as [string, string, string];
  const centres = new Map<number, [number, number, number]>();
  country.mass.forEach((m, i) => {
    if (m < 0) return;
    const c = centres.get(m) ?? [0, 0, 0];
    centres.set(m, [c[0] + (i % country.w), c[1] + Math.floor(i / country.w), c[2] + 1]);
  });
  const order = [...centres.entries()].sort(
    ([a, [, ay, an]], [b, [, by, bn]]) => ay / an - by / bn || a - b,
  );
  const mask = new Uint8Array(country.w * country.h);
  for (const [m] of order) {
    for (let i = 0; i < mask.length; i++) mask[i] = country.mass[i] === m ? 1 : 0;
    const rings = curves(mask, country.w, country.h, 2, (cx, cy) =>
      bend(cx - COUNTRY_X, cy - COUNTRY_Y),
    );
    const lift = massLift(m);
    const at = ([cx, cy]: readonly [number, number], z: number): [number, number] =>
      toScreen(v, cx - COUNTRY_X, cy - COUNTRY_Y, z);
    for (const ring of rings) {
      let area = 0;
      for (let k = 0; k < ring.length; k++) {
        const [ax, ay] = ring[k] as [number, number];
        const [bx, by] = ring[(k + 1) % ring.length] as [number, number];
        area += ax * by - bx * ay;
      }
      // Each face between the ground and the top, by which way it turns: in y-down tiles a ring
      // of positive area runs clockwise, and its outward side is to the left of each step.
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k] as [number, number];
        const b = ring[(k + 1) % ring.length] as [number, number];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (Math.sign(area) * (b[1] - a[1])) / len;
        const ny = (Math.sign(area) * (a[0] - b[0])) / len;
        if (ny < -0.3) continue;
        g.fillStyle = nx < -0.35 ? lit : shade;
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(...at(a, 0));
        g.lineTo(...at(b, 0));
        g.lineTo(...at(b, lift));
        g.lineTo(...at(a, lift));
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    g.fillStyle = top;
    g.fill(path(rings, 0, 0, lift), "evenodd");
    g.strokeStyle = darken(ROCK[0], COUNTRY_DARK * 0.7);
    g.lineWidth = Math.max(1, v.tile * 0.06);
    g.stroke(path(rings, 0, 0, lift));
  }
  return canvas;
}
