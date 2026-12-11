// The ground under the 3D landing: a height field from the landing's tiles and the country round
// them, painted by a ramp per terrain, and the water as a surface over the map's and the
// country's water only. Open ground stays within a few hundredths of a tile of level, so everyone
// stands on it where the 2D frame stands them; the relief is in the rock, the woods, the water's
// fall and the country past the land's edge.

import { isWalkable } from "@idlin/sim";
import * as THREE from "three";
import { COUNTRY_X, COUNTRY_Y, countryOf, PAD } from "../landing/ground.ts";
import type { Stand3 } from "./frame.ts";
import { col, fbm, hash2, LOOK, painted, vnoise } from "./look.ts";

export interface Field {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly height: Float32Array;
  /** How much relief a tile takes, 0 to 1, blurred. */
  readonly rough: Float32Array;
  readonly color: Float32Array;
  readonly terrain: string[];
  /** 0 under the city and round its feet, rising to 1 away from them. */
  readonly flat: Float32Array;
  /** 1 on a path tile, unblurred, so a path keeps an edge. */
  readonly path: Float32Array;
  /** 1 on water, blurred: how far into the water a point is. */
  readonly water: Float32Array;
  /** 1 past the land's edge (the country), unblurred. */
  readonly out: Uint8Array;
  /** 1 where the sim lets a figure stand (on the map, by `isWalkable`). */
  readonly walk: Uint8Array;
}

/** The water's surface, in tiles. */
export const WATER_LEVEL = -0.16;

/** How far the ground's colour is drawn toward grey. */
const GROUND_GREY = 0.3;

/** Each terrain's base height, in tiles. */
const BASE_Z: Record<string, number> = {
  water: -0.6,
  shore: -0.03,
  bank: -0.02,
  rock: 0.35,
  tree: 0.05,
  dark_tree: 0.07,
  den: 0.06,
};

/** Where the relief noise is let loose: off the open ground. */
const ROUGH: Record<string, number> = { rock: 1, tree: 0.6, dark_tree: 0.7, water: 0.5 };
/** Relief past the land's edge, where nobody stands: the country rolls a little. */
const ROUGH_OUT = 0.45;

function colorKey(t: string): string {
  if (t in LOOK.ground) return t;
  if (["deck", "hatch", "ramp", "hull", "lantern", "campfire", "tent"].includes(t)) return "camp";
  return "grass";
}

function blur(a: Float32Array, w: number, h: number, ch: number, r: number): Float32Array {
  const tmp = new Float32Array(a.length);
  const out = new Float32Array(a.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < ch; c++) {
        let s = 0;
        for (let k = -r; k <= r; k++)
          s += a[(y * w + Math.min(w - 1, Math.max(0, x + k))) * ch + c] as number;
        tmp[(y * w + x) * ch + c] = s / n;
      }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < ch; c++) {
        let s = 0;
        for (let k = -r; k <= r; k++)
          s += tmp[(Math.min(h - 1, Math.max(0, y + k)) * w + x) * ch + c] as number;
        out[(y * w + x) * ch + c] = s / n;
      }
  return out;
}

/**
 * The field over the 2D country's extent (`countryOf` in landing/ground.ts): the map in the
 * middle, and past its edge the map's masses running on, the lakes and the woods the 2D frame
 * draws there.
 */
export function fieldOf(stand: Stand3): Field {
  const grid = stand.grid;
  const country = countryOf(stand.landing, grid);
  const x0 = -COUNTRY_X;
  const y0 = -COUNTRY_Y;
  const w = country.w;
  const h = country.h;
  const terrain = [...country.at];
  const height = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const color = new Float32Array(w * h * 3);
  const flat = new Float32Array(w * h);
  const path = new Float32Array(w * h);
  const water = new Float32Array(w * h);
  const out = new Uint8Array(w * h);
  const walk = new Uint8Array(w * h);
  const landing = stand.landing;
  const legs = landing.legs;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const t = terrain[k] as string;
      const tx = i + x0;
      const ty = j + y0;
      const gx = tx + PAD;
      const gy = ty + PAD;
      const inside =
        gx >= 0 && gy >= 0 && gx < grid.w && gy < grid.h && grid.inside[gy * grid.w + gx] === 1;
      out[k] = inside ? 0 : 1;
      walk[k] =
        tx >= 0 &&
        ty >= 0 &&
        tx < landing.width &&
        ty < landing.height &&
        isWalkable(landing, tx, ty)
          ? 1
          : 0;
      path[k] = t === "path" || t === "bridge" ? 1 : 0;
      water[k] = t === "water" ? 1 : 0;
      height[k] = BASE_Z[t] ?? 0;
      rough[k] = Math.max(ROUGH[t] ?? 0.08, inside ? 0 : ROUGH_OUT);
      const [lo, hi] = LOOK.ground[colorKey(t)] as [string, string];
      const c = col(lo).lerp(
        col(hi),
        Math.min(1, Math.max(0, fbm(tx * 0.21, ty * 0.21, 3, 3) * 1.6 - 0.3)),
      );
      // The ground is the frame's mid value and low in saturation, so the dyes stand off it.
      const grey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      c.lerp(new THREE.Color(grey, grey, grey), GROUND_GREY);
      color.set([c.r, c.g, c.b], k * 3);
      // Level ground under the city and its feet.
      const dx = Math.max(legs.x - 1.5 - tx, 0, tx - (legs.x + legs.width + 0.5));
      const dy = Math.max(legs.y - 1.5 - ty, 0, ty - (legs.y + legs.height + 0.5));
      flat[k] = Math.min(1, Math.hypot(dx, dy) / 4);
    }
  return {
    x0,
    y0,
    w,
    h,
    height: blur(blur(height, w, h, 1, 2), w, h, 1, 1),
    rough: blur(rough, w, h, 1, 1),
    color: blur(color, w, h, 3, 1),
    terrain,
    flat: blur(flat, w, h, 1, 2),
    path,
    water: blur(blur(water, w, h, 1, 1), w, h, 1, 1),
    out,
    walk,
  };
}

/** The terrain at a tile point, "" off the field. */
export function terrainAt(f: Field, x: number, y: number): string {
  const i = Math.floor(x) - f.x0;
  const j = Math.floor(y) - f.y0;
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return "";
  return f.terrain[j * f.w + i] as string;
}

export function sample(
  f: Field,
  arr: Float32Array,
  ch: number,
  c: number,
  x: number,
  y: number,
): number {
  const fx = Math.min(f.w - 1.001, Math.max(0, x - f.x0 - 0.5));
  const fy = Math.min(f.h - 1.001, Math.max(0, y - f.y0 - 0.5));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const g = (ii: number, jj: number): number => arr[(jj * f.w + ii) * ch + c] as number;
  return (
    g(i, j) * (1 - u) * (1 - v) +
    g(i + 1, j) * u * (1 - v) +
    g(i, j + 1) * (1 - u) * v +
    g(i + 1, j + 1) * u * v
  );
}

/** The ground's height at a tile point. */
export function groundZ(f: Field, x: number, y: number): number {
  const base = sample(f, f.height, 1, 0, x, y);
  const rough = sample(f, f.rough, 1, 0, x, y);
  // Turned off the tile grid, so the noise lays no straight ridges along it.
  const u = x * 0.8 + y * 0.6;
  const w = -x * 0.6 + y * 0.8;
  const relief =
    (fbm(u * 0.06, w * 0.06, 11, 3) - 0.5) * 0.6 + (fbm(u * 0.4, w * 0.4, 5, 2) - 0.5) * 0.12;
  let z = (base + relief * rough) * sample(f, f.flat, 1, 0, x, y);
  // Away from water the ground keeps above the water's surface, so no puddle shows in a dip.
  const wet = sample(f, f.water, 1, 0, x, y);
  if (wet < 0.02) z = Math.max(z, WATER_LEVEL + 0.06);
  return z;
}

/** A fine speckle over the painted colour, so the ground has grain close up. */
function speckle(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const x2 = c.getContext("2d") as CanvasRenderingContext2D;
  const img = x2.createImageData(s, s);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const n =
        0.55 * vnoise(x / 6, y / 6, 3) + 0.3 * vnoise(x / 2.2, y / 2.2, 5) + 0.15 * hash2(x, y, 9);
      const v = Math.round(255 * (0.84 + n * 0.2));
      img.data.set([v, v, Math.round(v * 0.98), 255], (y * s + x) * 4);
    }
  x2.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const PATH = col("#9e8a62");

export function groundMesh(f: Field): THREE.Mesh {
  const step = 0.4;
  const nx = Math.floor(f.w / step);
  const ny = Math.floor(f.h / step);
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const colr = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
  const c = new THREE.Color();
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = f.x0 + i * step;
      const y = f.y0 + j * step;
      const k = j * (nx + 1) + i;
      const z = groundZ(f, x, y);
      pos.set([x, z, y], k * 3);
      uv.set([x * 0.6, y * 0.6], k * 2);
      // Painted, broken by fine noise so no tile edge shows. No large patches: the mid values
      // stay one group.
      const m = 1 + (fbm(x * 0.9, y * 0.9, 21, 2) - 0.5) * 0.14;
      c.setRGB(
        sample(f, f.color, 3, 0, x, y) * m,
        sample(f, f.color, 3, 1, x, y) * m,
        sample(f, f.color, 3, 2, x, y) * m,
      );
      // Trodden paths: an edge broken by noise, worn earth inside it, paler down the middle.
      const pm = sample(f, f.path, 1, 0, x, y) + (fbm(x * 1.3, y * 1.3, 91, 2) - 0.5) * 0.5;
      const pk = Math.min(1, Math.max(0, (pm - 0.35) / 0.25));
      if (pk > 0) c.lerp(PATH.clone().multiplyScalar(m * (0.94 + pk * 0.08)), pk);
      // Under the water the bed goes darker with depth. The shore band is the water's own
      // (`waterMesh`), so nothing pale washes out over the bank round it.
      const above = z - WATER_LEVEL;
      if (above < 0) c.multiplyScalar(1 - Math.min(1, -above / 0.4) * 0.45);
      colr.set([c.r, c.g, c.b], k * 3);
    }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + nx + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, painted({ map: speckle() }));
  mesh.receiveShadow = true;
  return mesh;
}

const SHALLOW = col(LOOK.waterShallow);
const DEEP = col(LOOK.water);
const GLINT = col(LOOK.waterGlint);
const SHORE = col(LOOK.shoreBand);
/** How deep the water is at the shore band's inner edge, in tiles. */
export const SHORE_DEPTH = 0.035;

/**
 * The painted material for the water: its vertex colour, with the shore band drawn in the
 * fragment wherever the water is shallower than `SHORE_DEPTH`, so the band has a hard edge.
 */
function waterMaterial(): THREE.MeshToonMaterial {
  const m = painted();
  const hazedHook = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    hazedHook.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float depth;\nvarying float vDepth;",
      )
      .replace("#include <color_vertex>", "#include <color_vertex>\nvDepth = depth;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying float vDepth;\nuniform vec3 shoreColour;`,
      )
      .replace(
        "#include <color_fragment>",
        // On dusk ground the band goes most of the way to the water's colour, so it does not
        // ring the pond in light.
        `#include <color_fragment>\nif (vDepth < ${SHORE_DEPTH.toFixed(3)}) diffuseColor.rgb = mix(shoreColour, diffuseColor.rgb, 0.7 * duskAt(vHazeGround));`,
      );
    s.uniforms.shoreColour = { value: SHORE };
  };
  m.customProgramCacheKey = () => "water-shore";
  return m;
}

/** Each point's largest value within `r` points either way, over a w by h grid. */
function maxNear(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const rows = new Float32Array(a.length);
  const out = new Float32Array(a.length);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let m = -1;
      for (let k = Math.max(0, i - r); k <= Math.min(w - 1, i + r); k++)
        m = Math.max(m, a[j * w + k] as number);
      rows[j * w + i] = m;
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let m = -1;
      for (let k = Math.max(0, j - r); k <= Math.min(h - 1, j + r); k++)
        m = Math.max(m, rows[k * w + i] as number);
      out[j * w + i] = m;
    }
  return out;
}

/**
 * The water: a painted surface over the map's and the country's water and its banks only, so a
 * dip in the ground elsewhere never fills. A band of shore runs inside the waterline with a hard
 * edge; past it the water goes from a muted blue to a darker blue toward the middle, with one
 * broken highlight just inside the shore on the side toward the sun (the west).
 */
export function waterMesh(f: Field): THREE.Mesh {
  const step = 0.25;
  const nx = Math.floor(f.w / step);
  const ny = Math.floor(f.h / step);
  const wet = (x: number, y: number): boolean => sample(f, f.water, 1, 0, x, y) > 0.015;
  const pos: number[] = [];
  const colr: number[] = [];
  const depths: number[] = [];
  const at = new Map<number, number>();
  const vertex = (i: number, j: number): number => {
    const key = j * (nx + 1) + i;
    const had = at.get(key);
    if (had !== undefined) return had;
    const x = f.x0 + i * step;
    const y = f.y0 + j * step;
    const depth = WATER_LEVEL - groundZ(f, x, y);
    const c = SHALLOW.clone().lerp(DEEP, Math.min(1, Math.max(0, (depth - 0.04) / 0.3)));
    // The highlight: on a west shore (the water deepening eastward), in a band just inside the
    // shore, broken along its length.
    const east = sample(f, f.water, 1, 0, x + 0.6, y) - sample(f, f.water, 1, 0, x - 0.6, y);
    const west = Math.min(1, Math.max(0, east * 3));
    const band = Math.max(0, 1 - Math.abs(depth - 0.08) / 0.045);
    const broken = Math.min(1, Math.max(0, (fbm(x * 0.7, y * 2.4, 61, 2) - 0.42) / 0.1));
    c.lerp(GLINT, west * band * broken * 0.85);
    const n = pos.length / 3;
    pos.push(x, WATER_LEVEL, y);
    colr.push(c.r, c.g, c.b);
    depths.push(depth);
    keys.push(key);
    grid[key] = depth;
    at.set(key, n);
    return n;
  };
  const keys: number[] = [];
  const grid = new Float32Array((nx + 1) * (ny + 1)).fill(-1);
  const idx: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = f.x0 + (i + 0.5) * step;
      const y = f.y0 + (j + 0.5) * step;
      if (!wet(x, y)) continue;
      const a = vertex(i, j);
      const b = vertex(i + 1, j);
      const c = vertex(i, j + 1);
      const d = vertex(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  // The band is a share of the deepest water within a tile or so, so a shallow stream keeps
  // water down its middle; its width wanders along the shore.
  const most = maxNear(grid, nx + 1, ny + 1, 5);
  const band = depths.map((d, n) => {
    const key = keys[n] as number;
    const x = f.x0 + (key % (nx + 1)) * step;
    const y = f.y0 + Math.floor(key / (nx + 1)) * step;
    const width = Math.min(SHORE_DEPTH, Math.max(0.006, (most[key] as number) * 0.3));
    return (d / width) * SHORE_DEPTH + (fbm(x * 0.45, y * 0.45, 67, 2) - 0.5) * SHORE_DEPTH * 1.6;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
  g.setAttribute("depth", new THREE.BufferAttribute(new Float32Array(band), 1));
  const nor = new Float32Array(pos.length);
  for (let k = 1; k < nor.length; k += 3) nor[k] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, waterMaterial());
  m.receiveShadow = true;
  return m;
}

/**
 * The field levelled to plain grass in a band `half` tiles either side of the line x = `at`,
 * easing back to itself over `ease` more (#953): where two landings' land meets under the city
 * in transit, each is cut along that line, and both are level grass of one colour there, so the
 * cut shows as grass meeting grass. Nothing is laid in the band (`layCountry` lays woods on wood,
 * rock on rock, and boulders and tufts only away from level ground).
 */
export function levelBand(f: Field, at: number, half: number, ease: number): Field {
  const flat = f.flat.slice();
  const water = f.water.slice();
  const path = f.path.slice();
  const color = f.color.slice();
  const terrain = [...f.terrain];
  const walk = f.walk.slice();
  const [lo, hi] = LOOK.ground.grass as [string, string];
  const g = col(lo).lerp(col(hi), 0.5);
  const grey = 0.2126 * g.r + 0.7152 * g.g + 0.0722 * g.b;
  g.lerp(new THREE.Color(grey, grey, grey), GROUND_GREY);
  const gc = [g.r, g.g, g.b];
  for (let i = 0; i < f.w; i++) {
    const d = Math.abs(f.x0 + i + 0.5 - at);
    if (d >= half + ease) continue;
    const u = Math.max(0, Math.min(1, (d - half) / ease));
    const k = u * u * (3 - 2 * u);
    for (let j = 0; j < f.h; j++) {
      const n = j * f.w + i;
      flat[n] = (flat[n] as number) * k;
      water[n] = (water[n] as number) * k;
      path[n] = (path[n] as number) * k;
      for (let c = 0; c < 3; c++)
        color[n * 3 + c] = (color[n * 3 + c] as number) * k + (gc[c] as number) * (1 - k);
      if (d < half + 1) {
        terrain[n] = "grass";
        walk[n] = 1;
      }
    }
  }
  return { ...f, flat, water, path, color, terrain, walk };
}
