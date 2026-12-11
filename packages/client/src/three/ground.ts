// The ground under the 3D landing: a height field from the landing's tiles, painted by a ramp per
// terrain, and the water as one surface. Open ground stays within a few hundredths of a tile of
// level, so everyone stands on it where the 2D frame stands them; the relief is in the rock, the
// woods, the water's fall and the country past the map's edge.

import * as THREE from "three";
import { PAD } from "../landing/ground.ts";
import type { Stand3 } from "./frame.ts";
import { col, fbm, hash2, hazed, LOOK, painted, vnoise } from "./look.ts";

/** Tiles of country laid round the padded map, so the frame is ground at any zoom. */
export const MARGIN = 30;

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
}

/** How far the ground's colour is drawn toward grey. */
const GROUND_GREY = 0.3;

/** Each terrain's base height, in tiles. */
const BASE_Z: Record<string, number> = {
  water: -0.45,
  shore: -0.03,
  bank: -0.02,
  rock: 0.5,
  tree: 0.05,
  dark_tree: 0.07,
  den: 0.06,
};

/** Where the relief noise is let loose: off the open ground. */
const ROUGH: Record<string, number> = { rock: 1, tree: 0.6, dark_tree: 0.7, water: 0.5, "": 1 };

function colorKey(t: string): string {
  if (t in LOOK.ground) return t;
  if (t === "") return "country";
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

export function fieldOf(stand: Stand3): Field {
  const grid = stand.grid;
  const x0 = -PAD - MARGIN;
  const y0 = -PAD - MARGIN;
  const w = grid.w + MARGIN * 2;
  const h = grid.h + MARGIN * 2;
  const terrain: string[] = new Array(w * h).fill("");
  for (let gy = 0; gy < grid.h; gy++)
    for (let gx = 0; gx < grid.w; gx++)
      terrain[(gy + MARGIN) * w + gx + MARGIN] = grid.at[gy * grid.w + gx] as string;
  const height = new Float32Array(w * h);
  const rough = new Float32Array(w * h);
  const color = new Float32Array(w * h * 3);
  const flat = new Float32Array(w * h);
  const path = new Float32Array(w * h);
  const legs = stand.landing.legs;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const t = terrain[k] as string;
      const tx = i + x0;
      const ty = j + y0;
      path[k] = t === "path" || t === "bridge" ? 1 : 0;
      height[k] = BASE_Z[t] ?? 0;
      rough[k] = ROUGH[t] ?? 0.08;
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
  };
}

function sample(f: Field, arr: Float32Array, ch: number, c: number, x: number, y: number): number {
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
  return (base + relief * rough) * sample(f, f.flat, 1, 0, x, y);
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

export function groundMesh(f: Field): THREE.Mesh {
  const step = 0.5;
  const nx = Math.floor(f.w / step);
  const ny = Math.floor(f.h / step);
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const colr = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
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
      let r = sample(f, f.color, 3, 0, x, y) * m;
      let g = sample(f, f.color, 3, 1, x, y) * m;
      let b = sample(f, f.color, 3, 2, x, y) * m;
      // Trodden paths: an edge broken by noise, worn earth inside it.
      const pm = sample(f, f.path, 1, 0, x, y) + (fbm(x * 1.3, y * 1.3, 91, 2) - 0.5) * 0.5;
      const pk = Math.min(1, Math.max(0, (pm - 0.35) / 0.25));
      if (pk > 0) {
        const pc = col("#9e8a62").multiplyScalar(m);
        r += (pc.r - r) * pk;
        g += (pc.g - g) * pk;
        b += (pc.b - b) * pk;
      }
      // Low ground goes darker toward the water.
      if (z < -0.12) {
        const d = Math.min(1, (-0.12 - z) / 0.35);
        r *= 1 - d * 0.35;
        g *= 1 - d * 0.25;
        b *= 1 - d * 0.15;
      }
      colr.set([r, g, b], k * 3);
    }
  const idx: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const c = a + nx + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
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

/** The water's surface, in tiles. */
export const WATER_Z = -0.16;

/** The water: one glossy surface a little under level, showing where the ground falls below it. */
export function waterMesh(f: Field): THREE.Mesh {
  const g = new THREE.PlaneGeometry(f.w, f.h, 1, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(f.x0 + f.w / 2, WATER_Z, f.y0 + f.h / 2);
  const mat = hazed(
    new THREE.MeshStandardMaterial({
      color: LOOK.water,
      roughness: 0.12,
      metalness: 0,
      transparent: true,
      opacity: 0.85,
      envMapIntensity: 1.2,
    }),
  );
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}
