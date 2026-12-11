// Mockup C for #976, the Sitter: throwaway lookdev, switched in for cityOf by `?3d&mock=c` (or
// VITE_MOCK=c at build time). A round iron drum with a town built over it, sitting on skids
// between six folded legs, its south third cut away on a chord at y 8 to show three floors and
// the attic under the dome. Tiles from the current hull's north-west corner, x east, y south,
// z up, at the parked heights. Walking, the body rides 4.5 higher on straightened legs.
//
// The drum is 16 across, centred on the old hull's centre (13, 4), its wall from z 0.5 to 9.5 and
// a little wider at the waist. A gallery runs round it at 6.5 on the east, north and west with
// houses bracketed off it, and a shallow dome over it to 12 carries the town, roofs to 13.5. The
// lamp is a stout mast at the crown with flues round it, a gallery at 14 and the lantern, cap
// at 17. Hips on a ring at the waist, none within 50° of due south.

import type { Edge } from "@idlin/sim";
import * as THREE from "three";
import { along } from "./camera.ts";
import {
  beam,
  C,
  cityMaterial,
  FIRE,
  GLOW,
  IRON_LIFT,
  join,
  Kit,
  LAMP,
  type Lamp,
  pipe,
  shade,
  sunLift,
  type V,
} from "./city-kit.ts";
import { FRAGMENT, SMOKE_LIGHT, VERTEX } from "./city-sky.ts";
import type { Citizen3 } from "./frame.ts";
import { at3, col, glowing, hash2, smooth } from "./look.ts";

type P3 = readonly [number, number, number];

/** The drum's axis, and the chord the cut is made on. */
const CX = 13;
const CY = 4;
const CUT = 8;
const TAU = Math.PI * 2;

/** Heights, parked. */
export const Z = {
  belly: 0.5,
  f0: 0.6,
  c0: 3.25,
  f1: 3.55,
  c1: 6.2,
  f2: 6.5,
  c2: 9.15,
  f3: 9.4,
  rim: 9.5,
  waist: 6,
  gallery: 6.5,
  crown: 12,
  lampGallery: 14,
  cap: 17,
};
/** How far the body rides up on its legs to walk: belly 0.5 to 5. */
export const WALK_DZ = 4.5;
/** The rooms' back wall, three tiles in from the cut. */
const BACK = 5;
const VAULT_BACK = 4.4;
const WALL = 0.35;

/** The drum wall's outside radius by height: drawn in at the skids, widest at the waist. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0.5, 7.3],
  [0.75, 7.62],
  [1.15, 7.86],
  [1.6, 7.96],
  [3.3, 8.02],
  [4.9, 8.08],
  [5.35, 8.3],
  [6.75, 8.3],
  [7.1, 8.12],
  [8.6, 7.92],
  [9.2, 7.8],
  [9.5, 7.7],
];

function rOut(z: number): number {
  const p = PROFILE;
  if (z <= (p[0] as readonly [number, number])[0]) return (p[0] as readonly [number, number])[1];
  for (let i = 1; i < p.length; i++) {
    const [z1, r1] = p[i] as readonly [number, number];
    const [z0, r0] = p[i - 1] as readonly [number, number];
    if (z <= z1) return r0 + ((z - z0) / (z1 - z0)) * (r1 - r0);
  }
  return (p[p.length - 1] as readonly [number, number])[1];
}
const rIn = (z: number): number => rOut(z) - WALL;

/** The angle from due south (toward the east) where a circle of radius r meets the cut. */
const cutAngle = (r: number): number => (r > CUT - CY ? Math.acos((CUT - CY) / r) : 0);

/** A point on the drum at angle a from due south (toward the east), radius r, height z. */
const onRing = (a: number, r: number): [number, number] => [CX + r * Math.sin(a), CY + r * Math.cos(a)];

/** The dome: rim at 9.5 on radius 7.7, crown at 12. */
const DOME_R = 7.7;
const DOME_RISE = Z.crown - Z.rim;
const SPHERE = (DOME_R * DOME_R + DOME_RISE * DOME_RISE) / (2 * DOME_RISE);
function domeZ(x: number, y: number): number {
  const d = Math.hypot(x - CX, y - CY);
  if (d >= DOME_R) return Z.rim;
  return Z.rim + Math.sqrt(SPHERE * SPHERE - d * d) - (SPHERE - DOME_RISE);
}

/** The town's materials by age: plate and soot low, plaster and timber in the middle, bare timber high. */
const M = {
  brick: col("#8e4a32"),
  brickSoot: col("#5e3a2c"),
  plaster: col("#d8c49c"),
  plasterOld: col("#bfa982"),
  timber: col("#8e6640"),
  bare: col("#a07a4e"),
  canvas: col("#cfc3a2"),
  roofRed: col("#a83e2c"),
  roofTeal: col("#2e8478"),
  roofGold: col("#b88a2e"),
  shingle: col("#6e5a48"),
  patch: col("#8a3a24"),
};

// ---------------------------------------------------------------------------
// Surfaces of revolution about the drum's axis, clipped to the cut.

/**
 * A surface about the axis through rows of (z, r), z rising, each row spanning the angles `span`
 * gives it. `out` faces away from the axis. Smooth all round.
 */
function revolve(
  k: Kit,
  rows: readonly (readonly [number, number])[],
  span: (z: number, r: number) => readonly [number, number],
  cols: number,
  out = true,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [z, r] of rows) {
    const [a, b] = span(z, r);
    for (let j = 0; j <= cols; j++) {
      const f = a + ((b - a) * j) / cols;
      const [x, y] = onRing(f, r);
      const p = k.P(x, y, z);
      pos.push(p.x, p.y, p.z);
    }
  }
  const w = cols + 1;
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * w + j;
      const b = a + 1;
      const c = a + w;
      const d = c + 1;
      if (out) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The profile's rows between two heights, with the ends added. */
function rowsBetween(z0: number, z1: number, dr = 0): [number, number][] {
  const out: [number, number][] = [[z0, rOut(z0) + dr]];
  for (const [z] of PROFILE) if (z > z0 + 0.01 && z < z1 - 0.01) out.push([z, rOut(z) + dr]);
  out.push([z1, rOut(z1) + dr]);
  return out;
}

/** The angles of the wall at a radius, cut on the chord. */
const wallSpan = (_z: number, r: number): [number, number] => [cutAngle(r), TAU - cutAngle(r)];

/**
 * A spherical shell over the drum (rows of horizontal radius from the crown out), clipped to the
 * cut, normals from the sphere's centre. `drop` lowers it (the attic's ceiling), `up` faces it up.
 */
function domeShell(k: Kit, rhos: readonly number[], cols: number, drop: number, up: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const centre = k.P(CX, CY, Z.crown - SPHERE - drop);
  for (const rho of rhos) {
    const a = cutAngle(rho);
    for (let j = 0; j <= cols; j++) {
      const f = a + ((TAU - 2 * a) * j) / cols;
      const [x, y] = onRing(f, rho);
      const p = k.P(x, y, domeZ(CX + rho, CY) - drop);
      pos.push(p.x, p.y, p.z);
      const n = p.clone().sub(centre).normalize();
      if (!up) n.negate();
      nor.push(n.x, n.y, n.z);
    }
  }
  const w = cols + 1;
  for (let i = 0; i < rhos.length - 1; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * w + j;
      const b = a + 1;
      const c = a + w;
      const d = c + 1;
      if (up) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** A flat slab filling the drum's inside between two heights, cut on the chord. */
function slab(k: Kit, z0: number, z1: number, r: number): THREE.BufferGeometry {
  const pts: [number, number, number][] = [];
  const a = cutAngle(r);
  const n = 36;
  for (let j = 0; j <= n; j++) {
    const f = a + ((TAU - 2 * a) * j) / n;
    const [x, y] = onRing(f, r);
    pts.push([x, y, z0], [x, y, z1]);
  }
  return k.hullOf(pts);
}

/** The inside wall's x at a y, on the west (-1) or east (1). */
function wallX(y: number, z: number, side: -1 | 1): number {
  const r = rIn(z);
  const dy = y - CY;
  return CX + side * Math.sqrt(Math.max(0, r * r - dy * dy));
}

// ---------------------------------------------------------------------------
// Parts: a set of solids laid in place, then turned about their own foot.

class Part {
  private readonly items: { g: THREE.BufferGeometry; c: THREE.Color; glow: boolean; tone: number; iron: boolean }[] = [];
  readonly k: Kit;
  private readonly cx: number;
  private readonly cy: number;
  private readonly yaw: number;

  constructor(k: Kit, cx: number, cy: number, yaw: number) {
    this.k = k;
    this.cx = cx;
    this.cy = cy;
    this.yaw = yaw;
  }

  add(g: THREE.BufferGeometry, c: THREE.Color, tone = 1, iron = false): this {
    this.items.push({ g, c, glow: false, tone, iron });
    return this;
  }

  glow(g: THREE.BufferGeometry, c: THREE.Color): this {
    this.items.push({ g, c, glow: true, tone: 1, iron: false });
    return this;
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, tone = 1, ch = 0.015): this {
    return this.add(this.k.block(x0, y0, z0, x1, y1, z1, ch), c, tone);
  }

  done(): void {
    const p = this.k.P(this.cx, this.cy, 0);
    for (const it of this.items) {
      const g = it.g;
      if (this.yaw !== 0) {
        g.translate(-p.x, 0, -p.z);
        g.rotateY(this.yaw);
        g.translate(p.x, 0, p.z);
      }
      if (it.glow) this.k.addGlow(g, it.c);
      else {
        const out = shade(this.k.add(g, it.c), it.tone);
        if (it.iron) sunLift(out, IRON_LIFT);
      }
    }
  }
}

/** A window on a south (local) face: frame, glass or a lit pane, a bar and a sill. */
function windowS(p: Part, u: number, y: number, z: number, w: number, tall: number, lit: boolean): void {
  const t = C.trim.clone().multiplyScalar(0.92);
  p.box(u - w - 0.03, y, z - 0.03, u + w + 0.03, y + 0.02, z + tall + 0.03, t, 1, 0);
  if (lit) p.glow(p.k.block(u - w, y, z, u + w, y + 0.03, z + tall), GLOW.window.clone().multiplyScalar(0.85));
  else p.box(u - w, y, z, u + w, y + 0.03, z + tall, C.glass, 1, 0);
  p.box(u - 0.012, y, z, u + 0.012, y + 0.035, z + tall, t, 1, 0);
  p.box(u - w - 0.05, y, z - 0.06, u + w + 0.05, y + 0.07, z - 0.02, t, 1, 0);
}

/** A window on an east or west (local) face. */
function windowEW(p: Part, face: 1 | -1, v: number, x: number, z: number, w: number, tall: number, lit: boolean): void {
  const t = C.trim.clone().multiplyScalar(0.92);
  const a = Math.min(x, x + face * 0.03);
  const b = Math.max(x, x + face * 0.03);
  p.box(Math.min(x, x + face * 0.02), v - w - 0.03, z - 0.03, Math.max(x, x + face * 0.02), v + w + 0.03, z + tall + 0.03, t, 1, 0);
  if (lit) p.glow(p.k.block(a, v - w, z, b, v + w, z + tall), GLOW.window.clone().multiplyScalar(0.85));
  else p.box(a, v - w, z, b, v + w, z + tall, C.glass, 1, 0);
  p.box(Math.min(x, x + face * 0.07), v - w - 0.05, z - 0.06, Math.max(x, x + face * 0.07), v + w + 0.05, z - 0.02, t, 1, 0);
}

type Roof = "gable" | "ridge" | "hip" | "shed";

interface HouseSpec {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The floor it stands on. */
  z: number;
  storeys: readonly number[];
  walls: readonly THREE.Color[];
  roof: THREE.Color;
  kind: Roof;
  rise?: number;
  /** Turned about its own middle; for a house off the drum, its angle round the drum and a few degrees. */
  yaw?: number;
  chimney?: boolean;
  timber?: boolean;
  /** How far each storey above the first juts out south. */
  jetty?: number;
  /** Struts back from its south (local) edge... no: from its outer edge to a wall `wall` (local y), `drop` down. */
  bracket?: { wall: number; drop: number };
  /** Posts from its floor down to the dome. */
  stilts?: boolean;
  high?: "n" | "e" | "w" | "s";
  door?: boolean;
  /** Which windows are lit, by a seed's share (0 none, 1 all). */
  lit?: number;
}

function roofOf(p: Part, x0: number, y0: number, x1: number, y1: number, z1: number, rise: number, kind: Roof, roof: THREE.Color, wall: THREE.Color, high: "n" | "e" | "w" | "s"): number {
  const k = p.k;
  const o = 0.14;
  const t = 0.09;
  const eave = z1 - 0.03;
  const z2 = z1 + rise;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  const slabOf = (pts: P3[]): void => {
    p.add(k.hullOf([...pts, ...pts.map(([x, y, z]): P3 => [x, y, z - t])]), roof);
  };
  const infill = (pts: P3[]): void => {
    p.add(k.hullOf(pts), wall, 0.94);
  };
  const cap = roof.clone().multiplyScalar(0.68);
  if (kind === "gable") {
    slabOf([[x0 - o, y0 - o, eave], [x0 - o, y1 + o, eave], [xm, y0 - o, z2], [xm, y1 + o, z2]]);
    slabOf([[x1 + o, y0 - o, eave], [x1 + o, y1 + o, eave], [xm, y0 - o, z2], [xm, y1 + o, z2]]);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], [xm, y0, z2 - 0.08], [xm, y1, z2 - 0.08]]);
    p.box(xm - 0.05, y0 - o, z2 - 0.03, xm + 0.05, y1 + o, z2 + 0.04, cap);
    if (x1 - x0 > 0.9) windowS(p, xm, y1, z1 + 0.06, 0.08, Math.max(0.12, rise * 0.38), false);
  } else if (kind === "ridge") {
    slabOf([[x0 - o, y1 + o, eave], [x1 + o, y1 + o, eave], [x0 - o, ym, z2], [x1 + o, ym, z2]]);
    slabOf([[x0 - o, y0 - o, eave], [x1 + o, y0 - o, eave], [x0 - o, ym, z2], [x1 + o, ym, z2]]);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], [x0, ym, z2 - 0.08], [x1, ym, z2 - 0.08]]);
    p.box(x0 - o, ym - 0.05, z2 - 0.03, x1 + o, ym + 0.05, z2 + 0.04, cap);
    if (x1 - x0 > 1.5) {
      const dx = xm + 0.2;
      const dy = (ym + y1) / 2 + 0.05;
      const dz = eave + rise * 0.3;
      p.box(dx - 0.2, dy - 0.15, dz - 0.12, dx + 0.2, dy + 0.15, dz + 0.26, wall);
      windowS(p, dx, dy + 0.15, dz - 0.04, 0.08, 0.22, true);
      p.add(k.hullOf([[dx - 0.27, dy - 0.2, dz + 0.24], [dx + 0.27, dy - 0.2, dz + 0.24], [dx - 0.27, dy + 0.22, dz + 0.24], [dx + 0.27, dy + 0.22, dz + 0.24], [dx, dy - 0.2, dz + 0.44], [dx, dy + 0.22, dz + 0.44]]), roof);
    }
  } else if (kind === "hip") {
    const alongX = x1 - x0 >= y1 - y0;
    const half = alongX ? (y1 - y0) / 2 + o : (x1 - x0) / 2 + o;
    const r0: P3 = alongX ? [x0 - o + half * 0.9, ym, z2] : [xm, y0 - o + half * 0.9, z2];
    const r1: P3 = alongX ? [x1 + o - half * 0.9, ym, z2] : [xm, y1 + o - half * 0.9, z2];
    p.add(k.hullOf([[x0 - o, y0 - o, eave], [x1 + o, y0 - o, eave], [x0 - o, y1 + o, eave], [x1 + o, y1 + o, eave], [x0 - o, y0 - o, eave - t], [x1 + o, y0 - o, eave - t], [x0 - o, y1 + o, eave - t], [x1 + o, y1 + o, eave - t], r0, r1]), roof);
    p.add(k.block(Math.min(r0[0], r1[0]) - 0.05, Math.min(r0[1], r1[1]) - 0.05, z2 - 0.03, Math.max(r0[0], r1[0]) + 0.05, Math.max(r0[1], r1[1]) + 0.05, z2 + 0.04), cap);
  } else {
    const zs = (x: number, y: number): number => {
      const f = high === "n" ? (y1 + o - y) / (y1 - y0 + 2 * o) : high === "s" ? (y - y0 + o) / (y1 - y0 + 2 * o) : high === "w" ? (x1 + o - x) / (x1 - x0 + 2 * o) : (x - x0 + o) / (x1 - x0 + 2 * o);
      return eave + rise * f;
    };
    const pts: P3[] = ([[x0 - o, y0 - o], [x1 + o, y0 - o], [x0 - o, y1 + o], [x1 + o, y1 + o]] as const).map(([x, y]): P3 => [x, y, zs(x, y)]);
    slabOf(pts);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], ...pts.map(([x, y, z]): P3 => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y)), z - 0.1])]);
  }
  return z2;
}

/** A house, standing on its floor, on stilts to the dome, or carried on brackets, turned a little. */
function house(k: Kit, h: HouseSpec, seed: number): void {
  const cx = (h.x0 + h.x1) / 2;
  const cy = (h.y0 + h.y1) / 2;
  const p = new Part(k, cx, cy, h.yaw ?? 0);
  const jetty = h.jetty ?? 0;
  const litShare = h.lit ?? 0.35;
  p.box(h.x0 - 0.05, h.y0 - 0.05, h.z - 0.16, h.x1 + 0.05, h.y1 + 0.05, h.z, C.darkWood);
  let z = h.z;
  let box = { x0: h.x0, y0: h.y0, x1: h.x1, y1: h.y1 };
  for (const [s, tall] of h.storeys.entries()) {
    if (s > 0 && jetty > 0) {
      box = { ...box, y1: box.y1 + jetty };
      for (let x = box.x0 + 0.15; x < box.x1; x += 0.35) p.box(x, box.y1 - jetty - 0.05, z - 0.1, x + 0.08, box.y1 + 0.02, z + 0.02, C.timber);
    }
    const wall = (h.walls[s % h.walls.length] as THREE.Color).clone();
    p.box(box.x0, box.y0, z, box.x1, box.y1, z + tall, wall, 0.94 + hash2(seed, s, 31) * 0.12);
    if (h.timber) {
      p.box(box.x0 - 0.01, box.y1 - 0.02, z + tall - 0.07, box.x1 + 0.01, box.y1 + 0.025, z + tall, C.timber);
      for (const x of [box.x0, box.x1 - 0.07]) p.box(x - 0.005, box.y1 - 0.02, z, x + 0.075, box.y1 + 0.025, z + tall, C.timber);
      if (box.x1 - box.x0 > 1.6) {
        const xm = (box.x0 + box.x1) / 2;
        p.add(k.hullOf([[box.x0 + 0.1, box.y1, z + 0.1], [box.x0 + 0.18, box.y1, z + 0.1], [xm - 0.05, box.y1, z + tall - 0.1], [xm + 0.03, box.y1, z + tall - 0.1], [box.x0 + 0.1, box.y1 + 0.025, z + 0.1], [xm - 0.05, box.y1 + 0.025, z + tall - 0.1]]), C.timber);
      }
    }
    const wide = box.x1 - box.x0;
    const n = Math.max(1, Math.floor(wide / 0.72));
    const zw = z + tall * 0.36;
    const wt = Math.min(0.42, tall * 0.3);
    for (let j = 0; j < n; j++) {
      const u = box.x0 + ((j + 0.5) * wide) / n;
      const lit = hash2(seed, s * 7 + j, 77) < litShare;
      if (s === 0 && h.door !== false && j === Math.floor(n / 2)) {
        p.box(u - 0.2, box.y1, z, u + 0.2, box.y1 + 0.025, z + Math.min(tall - 0.15, 0.95), C.timber, 1, 0);
        p.box(u - 0.15, box.y1 + 0.025, z, u + 0.15, box.y1 + 0.035, z + Math.min(tall - 0.2, 0.88), C.darkWood, 1, 0);
      } else windowS(p, u, box.y1, zw, 0.13, wt, lit);
    }
    const deep = box.y1 - box.y0;
    if (deep > 0.9) {
      windowEW(p, 1, (box.y0 + box.y1) / 2, box.x1, zw, 0.12, wt, hash2(seed, s, 78) < litShare);
      windowEW(p, -1, (box.y0 + box.y1) / 2, box.x0, zw, 0.12, wt, hash2(seed, s, 79) < litShare);
    }
    if (s === 0) p.box(box.x0 - 0.02, box.y0 - 0.02, z, box.x1 + 0.02, box.y1 + 0.03, z + 0.1, C.timber);
    z += tall;
  }
  const wallTop = (h.walls[(h.storeys.length - 1) % h.walls.length] as THREE.Color).clone();
  const z2 = roofOf(p, box.x0, box.y0, box.x1, box.y1, z, h.rise ?? 0.8, h.kind, h.roof, wallTop, h.high ?? "n");
  if (h.chimney) {
    const cx2 = box.x0 + (box.x1 - box.x0) * 0.72;
    const cy2 = (box.y0 + box.y1) / 2 - 0.15;
    const top = z2 + 0.35;
    p.box(cx2 - 0.11, cy2 - 0.11, z, cx2 + 0.11, cy2 + 0.11, top, M.brick, 1, 0.02);
    p.box(cx2 - 0.14, cy2 - 0.14, top - 0.06, cx2 + 0.14, cy2 + 0.14, top, C.soot);
  }
  if (h.bracket) {
    // Struts from under its outer edge back and down to the wall it hangs off.
    const b = h.bracket;
    const zb = h.z - 0.16;
    const yo = h.y1 - 0.18;
    const xs = h.x1 - h.x0 > 2 ? [h.x0 + 0.25, cx, h.x1 - 0.25] : [h.x0 + 0.25, h.x1 - 0.25];
    for (const x of xs) {
      p.add(beam(k.P(x, yo, zb), k.P(x, b.wall, zb - b.drop), new THREE.Vector3(1, 0, 0), 0.13, 0.15, 0.12, 0.14, 0.02), C.timber);
      p.box(x - 0.07, b.wall - 0.05, zb - 0.14, x + 0.07, h.y1 + 0.02, zb, C.darkWood);
    }
  }
  p.done();
  if (h.stilts) stiltsUnder(k, h.x0, h.y0, h.x1, h.y1, h.z - 0.16, h.yaw ?? 0, cx, cy);
}

/** Posts from a floor down to the dome under it, with a brace between each pair, turned with the floor. */
function stiltsUnder(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, yaw: number, cx: number, cy: number): void {
  const turn = (x: number, y: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    // rotateY(yaw) in three's (x, z) = sim (x, y).
    return [cx + dx * Math.cos(yaw) + dy * Math.sin(yaw), cy - dx * Math.sin(yaw) + dy * Math.cos(yaw)];
  };
  const corners: [number, number][] = [
    [x0 + 0.12, y0 + 0.12],
    [x1 - 0.12, y0 + 0.12],
    [x1 - 0.12, y1 - 0.12],
    [x0 + 0.12, y1 - 0.12],
  ];
  if (x1 - x0 > 2.2) corners.push([(x0 + x1) / 2, y1 - 0.12], [(x0 + x1) / 2, y0 + 0.12]);
  const feet: V[] = [];
  for (const [lx, ly] of corners) {
    const [x, y] = turn(lx, ly);
    const g = domeZ(x, y) - 0.05;
    if (z - g < 0.08) continue;
    k.add(k.block(x - 0.07, y - 0.07, g, x + 0.07, y + 0.07, z, 0.015), C.timber);
    k.add(k.block(x - 0.12, y - 0.12, g - 0.04, x + 0.12, y + 0.12, g + 0.08, 0.01), C.darkWood);
    feet.push(k.P(x, y, (g + z) / 2));
  }
  for (let i = 0; i + 1 < feet.length && i < 3; i++) {
    const a = feet[i] as V;
    const b = feet[i + 1] as V;
    k.add(pipe(a.clone().setY(a.y - 0.3), b.clone().setY(b.y + 0.3), 0.03, 0.03, 5), C.timber);
  }
}

// ---------------------------------------------------------------------------
// The rooms of the cut.

class Room {
  readonly lamps: Lamp[] = [];
  readonly parts: [THREE.BufferGeometry, THREE.Color, number][] = [];
  readonly k: Kit;
  readonly x0: number;
  readonly x1: number;
  readonly yb: number;
  readonly yf: number;
  readonly z0: number;
  readonly z1: number;
  constructor(k: Kit, x0: number, x1: number, yb: number, yf: number, z0: number, z1: number) {
    this.k = k;
    this.x0 = x0;
    this.x1 = x1;
    this.yb = yb;
    this.yf = yf;
    this.z0 = z0;
    this.z1 = z1;
  }
  get mx(): number {
    return (this.x0 + this.x1) / 2;
  }
  add(g: THREE.BufferGeometry, c: THREE.Color, tone = 1): void {
    this.parts.push([g, c, tone]);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, tone = 1, ch = 0.02): void {
    this.add(this.k.block(x0, y0, z0, x1, y1, z1, ch), c, tone);
  }
  lamp(x: number, y: number, z: number, color = LAMP, reach = 3.4): void {
    this.lamps.push({ at: this.k.P(x, y, z), color, reach });
  }
  against(a: number, b: number, d: number, h: number, c: THREE.Color, lift = 0): void {
    this.box(a, this.yb, this.z0 + lift, b, this.yb + d, this.z0 + lift + h, c);
  }
  done(light = true): void {
    for (const [g, c, t] of this.parts) shade(this.k.add(g, c, this.lamps), t);
    if (light) this.k.lights.push(this.k.P(this.mx, this.yf - 1.0, (this.z0 + this.z1) / 2));
  }
}

/** A room's floor boards (clipped to the drum's wall), back wall, linings and hanging lamp. */
function shell(r: Room, back = C.roomWood, wallLeft = false, wallRight = false): void {
  const { k, x0, x1, yb, yf, z0, z1 } = r;
  for (let y = yb, j = 0; y < yf - 0.02; y += 0.32, j++) {
    const ym = Math.min(yf, y + 0.31);
    const a = wallLeft ? wallX(ym, z0, -1) + 0.02 : x0;
    const b = wallRight ? wallX(ym, z0, 1) - 0.02 : x1;
    r.box(a, y + 0.015, z0 - 0.04, b, ym, z0, C.roomFloor, 0.84 + hash2(j, Math.round(x0 * 3), 4) * 0.26, 0);
  }
  const a = wallLeft ? wallX(yb, z0, -1) : x0;
  const b = wallRight ? wallX(yb, z0, 1) : x1;
  r.box(a, yb - 0.1, z0, b, yb, z1, back, 1, 0);
  for (let x = a + 0.45; x < b - 0.1; x += 0.45) r.box(x, yb, z0, x + 0.035, yb + 0.014, z1, back, 0.72, 0);
  r.box(a, yb, z0 + 0.14, b, yb + 0.025, z0 + 0.19, C.darkWood, 1, 0);
  r.box(a, yb, z1 - 0.14, b, yb + 0.03, z1 - 0.08, C.darkWood, 1, 0);
  // Ceiling joists, so the room's top reads as the floor above.
  for (let x = a + 0.3; x < b - 0.1; x += 0.7) r.box(x, yb, z1 - 0.16, x + 0.1, yf - 0.05, z1, C.darkWood, 0.9, 0);
  const lx = r.mx + 0.35;
  const ly = yf - 0.55;
  const lz = z1 - 0.42;
  r.box(lx - 0.012, ly - 0.012, lz + 0.06, lx + 0.012, ly + 0.012, z1, C.hullDark, 1, 0);
  k.addGlow(k.ball(lx, ly, lz, 0.09), GLOW.lamp);
  r.lamp(lx, ly - 0.3, lz - 0.1);
}

type Kind = "forge" | "furnace" | "vault" | "stores" | "bunks" | "galley" | "workshop" | "chart" | "mess" | "loft";

/** The flue up the drum's core, showing as a riveted half-round on a middle room's back wall. */
function flueFace(r: Room): void {
  const { k, yb, z0, z1 } = r;
  r.add(k.drum(CX, yb - 0.3, z0, z1, 1.05, 1.05, 28), C.hull, 0.9);
  for (let z = z0 + 0.5; z < z1; z += 0.7) r.add(k.drum(CX, yb - 0.3, z, z + 0.05, 1.08, 1.08, 28), C.seam);
  r.add(k.drum(CX, yb - 0.3, z0 + 1.4, z0 + 1.55, 1.1, 1.1, 28), C.brassDark);
}

function fill(r: Room, kind: Kind): void {
  const { k, x0, x1, yb, z0, z1 } = r;
  switch (kind) {
    case "forge": {
      r.against(x0 + 0.25, x0 + 1.6, 0.6, 0.5, M.brick);
      k.addGlow(k.block(x0 + 0.35, yb + 0.08, z0 + 0.5, x0 + 1.5, yb + 0.52, z0 + 0.52), GLOW.coals);
      r.add(k.hullOf([[x0 + 0.2, yb, z0 + 1.0], [x0 + 1.65, yb, z0 + 1.0], [x0 + 0.2, yb + 0.66, z0 + 1.0], [x0 + 1.65, yb + 0.66, z0 + 1.0], [x0 + 0.6, yb, z1], [x0 + 1.25, yb, z1], [x0 + 0.6, yb + 0.25, z1], [x0 + 1.25, yb + 0.25, z1]]), C.soot);
      r.lamp(x0 + 0.9, yb + 0.9, z0 + 0.7, FIRE, 3.0);
      const ax = x0 + 2.4;
      r.box(ax - 0.12, yb + 0.9, z0, ax + 0.12, yb + 1.15, z0 + 0.32, C.darkWood);
      r.box(ax - 0.3, yb + 0.9, z0 + 0.32, ax + 0.3, yb + 1.14, z0 + 0.46, C.hullDark, 1, 0.03);
      r.add(k.drum(x0 + 3.4, yb + 0.4, z0, z0 + 0.38, 0.26, 0.28, 16), C.darkWood);
      r.add(k.drum(x0 + 3.4, yb + 0.4, z0 + 0.34, z0 + 0.36, 0.22, 0.22, 16), C.glass);
      for (let j = 0; j < 5; j++) r.box(x0 + 2.0 + j * 0.2, yb, z0 + 0.6, x0 + 2.04 + j * 0.2, yb + 0.03, z0 + 1.15, C.steel, 1, 0);
      r.box(x0 + 1.9, yb, z0 + 1.15, x0 + 3.1, yb + 0.06, z0 + 1.2, C.darkWood, 1, 0);
      break;
    }
    case "furnace": {
      // The furnace against the flue: a brick firebox with its round door open on the fire, the
      // iron boiler over it going up into the dark, coal heaped by it and the stoker's barrow.
      const fx = CX;
      const fy = yb + 0.95;
      r.box(fx - 1.45, yb, z0, fx + 1.45, fy, z0 + 1.7, M.brickSoot, 1, 0.04);
      r.box(fx - 1.55, yb, z0 + 1.7, fx + 1.55, fy + 0.08, z0 + 1.86, C.brassDark, 1, 0.02);
      r.add(k.drum(fx, yb + 0.1, z0 + 1.86, z1, 1.0, 0.9, 28), C.soot);
      for (const z of [z0 + 2.1, z0 + 2.4]) r.add(k.drum(fx, yb + 0.1, z, z + 0.06, 1.02, 1.0, 28), C.brassDark);
      // The fire door, a round mouth, and the door swung open beside it.
      const mouth = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24);
      mouth.rotateX(Math.PI / 2);
      const mp = k.P(fx, fy + 0.02, z0 + 0.78);
      mouth.translate(mp.x, mp.y, mp.z);
      r.add(mouth.clone(), C.brass);
      const fire = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 24);
      fire.rotateX(Math.PI / 2);
      fire.translate(mp.x, mp.y, mp.z + 0.02);
      k.addGlow(fire, GLOW.furnace);
      const door = new THREE.CylinderGeometry(0.46, 0.46, 0.08, 24);
      door.rotateX(Math.PI / 2);
      door.rotateY(-1.1);
      const dp = k.P(fx - 0.95, fy + 0.35, z0 + 0.78);
      door.translate(dp.x, dp.y, dp.z);
      r.add(door, C.hullDark);
      k.addGlow(k.block(fx - 1.1, fy, z0 + 0.15, fx + 1.1, fy + 0.02, z0 + 0.3), GLOW.coals);
      for (let j = 0; j < 14; j++) r.add(k.ball(fx + 1.2 + hash2(j, 1, 2) * 0.7, yb + 1.1 + hash2(j, 2, 2) * 0.6, z0 + 0.05, 0.11 + hash2(j, 3, 2) * 0.1), C.coal);
      r.box(fx - 2.0, yb + 1.2, z0 + 0.2, fx - 1.35, yb + 1.7, z0 + 0.45, C.darkWood);
      for (let j = 0; j < 4; j++) r.add(k.ball(fx - 1.85 + j * 0.15, yb + 1.45, z0 + 0.5, 0.1), C.coal);
      r.add(pipe(k.P(fx - 1.3, yb + 0.6, z0 + 2.4), k.P(x0 + 0.2, yb + 0.6, z0 + 2.4), 0.12, 0.12, 10), C.brassDark);
      r.lamp(fx, fy + 1.0, z0 + 0.7, FIRE, 5.0);
      r.lamp(fx, fy + 2.4, z0 + 0.5, FIRE, 3.6);
      break;
    }
    case "vault": {
      const w = x1 - x0;
      for (let j = 0; j < 4; j++) r.add(k.ball(x0 + 0.8 + (j * (w - 1.6)) / 3, yb + 0.6, z0, 0.45 + (j % 2) * 0.14, 1.15, 0.9, 0.55), C.gold);
      for (const cx of [x0 + 1.3, x1 - 1.3]) {
        r.box(cx - 0.34, yb + 0.95, z0, cx + 0.34, yb + 1.35, z0 + 0.34, C.darkWood, 1, 0.03);
        for (const x of [cx - 0.24, cx + 0.19]) r.box(x, yb + 0.94, z0, x + 0.05, yb + 1.36, z0 + 0.35, C.brass, 1, 0);
      }
      r.box(x0 + 0.2, yb, z0 + 0.75, x1 - 0.2, yb + 0.26, z0 + 0.8, C.darkWood, 1, 0);
      for (let x = x0 + 0.3; x < x1 - 0.4; x += 0.22) if (hash2(Math.round(x * 9), 1, 6) < 0.7) r.box(x, yb + 0.03, z0 + 0.8, x + 0.16, yb + 0.16, z0 + 0.9, C.gold, 0.85, 0);
      r.box(x0 + 0.2, yb, z0 + 1.3, x1 - 0.2, yb + 0.26, z0 + 1.35, C.darkWood, 1, 0);
      for (let x = x0 + 0.35; x < x1 - 0.4; x += 0.3) if (hash2(Math.round(x * 7), 3, 6) < 0.6) r.add(k.ball(x, yb + 0.12, z0 + 1.42, 0.08, 1, 1, 0.8), C.gold);
      const door = new THREE.CylinderGeometry(0.95, 0.95, 0.16, 28);
      door.rotateZ(Math.PI / 2);
      door.rotateY(0.5);
      const dp = k.P(x0 + 0.2, yb + 0.95, z0 + 1.05);
      door.translate(dp.x, dp.y, dp.z);
      r.add(door, C.steel, 0.8);
      r.lamp(r.mx, yb + 1.2, z0 + 0.9, LAMP, 3.2);
      break;
    }
    case "stores": {
      let x = x0 + 0.2;
      for (let j = 0; x < x0 + 1.5; j++) {
        const s = 0.34 + hash2(j, 1, 8) * 0.2;
        r.against(x, x + s, s, s, C.plank);
        if (hash2(j, 2, 8) < 0.6) r.box(x + 0.04, yb, z0 + s, x + s - 0.05, yb + s - 0.08, z0 + s + 0.26, C.plank, 0.9);
        x += s + 0.05;
      }
      for (let j = 0; j < 3; j++) {
        r.add(k.drum(x0 + 0.6 + j * 0.45, yb + 0.95, z0, z0 + 0.42, 0.18, 0.18, 14), C.darkWood);
        r.add(k.drum(x0 + 0.6 + j * 0.45, yb + 0.95, z0 + 0.17, z0 + 0.21, 0.19, 0.19, 14), C.hullDark);
      }
      for (let j = 0; j < 3; j++) r.add(k.ball(x0 + 1.9 + j * 0.34, yb + 0.95, z0 + 0.12, 0.2, 1.1, 0.9, 0.75), M.canvas);
      // The stair up to the floor above, along the back wall, rising east.
      const steps = 9;
      for (let s = 0; s < steps; s++) {
        const sx = x1 - 3.0 + s * 0.32;
        r.box(sx, yb, z0, sx + 0.32, yb + 0.8, z0 + ((s + 1) * (z1 - z0 + 0.3)) / steps, C.plank, 0.85 + (s % 2) * 0.1);
      }
      r.add(beam(k.P(x1 - 3.0, yb + 0.82, z0 + 0.7), k.P(x1 - 0.1, yb + 0.82, z1 + 0.9), new THREE.Vector3(0, 0, 1), 0.05, 0.05, 0.05, 0.05, 0.01), C.timber);
      r.lamp(r.mx, yb + 1.0, z0 + 0.9, LAMP, 2.6);
      break;
    }
    case "loft": {
      // Sacks and rope, a hoist beam out over the cut, and nets drying.
      for (let j = 0; j < 6; j++) r.add(k.ball(x0 + 0.5 + (j % 3) * 0.4, yb + 0.35 + Math.floor(j / 3) * 0.35, z0 + 0.15 + Math.floor(j / 3) * 0.25, 0.22, 1.05, 0.9, 0.75), M.canvas, 0.9 + hash2(j, 1, 3) * 0.2);
      for (let j = 0; j < 3; j++) {
        const g = new THREE.TorusGeometry(0.22, 0.07, 6, 14);
        g.rotateX(Math.PI / 2);
        const p = k.P(x0 + 2.0 + j * 0.5, yb + 0.4, z0 + 0.07 + j * 0.12);
        g.translate(p.x, p.y, p.z);
        r.add(g, C.rope);
      }
      r.box(x0 + 0.2, yb, z0 + 1.5, x1 - 0.3, yb + 0.05, z0 + 1.55, C.darkWood, 1, 0);
      for (let x = x0 + 0.3; x < x1 - 0.5; x += 0.25) r.box(x, yb + 0.02, z0 + 0.8 + hash2(Math.round(x * 5), 1, 1) * 0.3, x + 0.2, yb + 0.04, z0 + 1.5, C.rope, 0.8);
      r.lamp(r.mx, yb + 1.0, z0 + 1.0, LAMP, 2.8);
      break;
    }
    case "bunks": {
      for (let x = x0 + 0.15, j = 0; x + 1.15 < x1 - 0.1; x += 1.3, j++) {
        for (const x2 of [x, x + 1.15]) r.box(x2, yb + 0.02, z0, x2 + 0.05, yb + 0.6, z0 + 1.3, C.darkWood);
        for (const [b, zb] of [[0, z0 + 0.22], [1, z0 + 0.85]] as const) {
          r.box(x, yb, zb, x + 1.2, yb + 0.58, zb + 0.07, C.darkWood);
          r.box(x + 0.05, yb + 0.02, zb + 0.07, x + 1.15, yb + 0.56, zb + 0.14, C.trim);
          r.box(x + 0.35, yb + 0.01, zb + 0.12, x + 1.13, yb + 0.57, zb + 0.2, C.cloth[(j * 2 + b) % C.cloth.length] as THREE.Color);
          r.box(x + 0.08, yb + 0.06, zb + 0.13, x + 0.3, yb + 0.4, zb + 0.23, C.trim, 1.05, 0.03);
        }
      }
      break;
    }
    case "galley": {
      flueFace(r);
      r.against(x0 + 0.15, x0 + 1.2, 0.55, 0.5, C.hullDark);
      k.addGlow(k.block(x0 + 0.3, yb + 0.552, z0 + 0.1, x0 + 1.05, yb + 0.56, z0 + 0.3), GLOW.coals);
      r.add(k.drum(x0 + 0.55, yb + 0.25, z0 + 0.5, z0 + 0.75, 0.15, 0.14, 14), C.brassDark);
      r.add(k.drum(x0 + 1.0, yb + 0.28, z0 + 0.5, z0 + 0.66, 0.13, 0.13, 14), C.steel);
      r.add(pipe(k.P(x0 + 0.8, yb + 0.3, z0 + 0.5), k.P(x0 + 0.8, yb + 0.3, z0 + 1.6), 0.07, 0.07, 10), C.soot);
      r.add(pipe(k.P(x0 + 0.8, yb + 0.3, z0 + 1.6), k.P(CX - 1.0, yb + 0.1, z0 + 1.9), 0.07, 0.07, 10), C.soot);
      r.lamp(x0 + 0.8, yb + 0.9, z0 + 0.4, FIRE, 2.6);
      const tx = x1 - 1.2;
      r.box(tx, yb + 0.1, z0 + 0.48, tx + 1.05, yb + 0.7, z0 + 0.55, C.darkWood);
      for (const x of [tx + 0.05, tx + 0.95]) r.box(x, yb + 0.15, z0, x + 0.05, yb + 0.65, z0 + 0.48, C.darkWood);
      for (let j = 0; j < 2; j++) r.add(k.ball(tx + 0.3 + j * 0.45, yb + 0.4, z0 + 0.55, 0.08, 1, 1, 0.5), C.trim);
      for (let j = 0; j < 3; j++) {
        const g = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14);
        g.rotateX(Math.PI / 2);
        const p = k.P(tx + 0.15 + j * 0.34, yb + 0.02, z0 + 1.2);
        g.translate(p.x, p.y, p.z);
        r.add(g, C.brassDark);
      }
      break;
    }
    case "workshop": {
      r.box(x0 + 0.2, yb, z0 + 0.48, x1 - 0.6, yb + 0.55, z0 + 0.55, C.darkWood);
      for (const x of [x0 + 0.25, x1 - 0.7]) r.box(x, yb + 0.05, z0, x + 0.05, yb + 0.5, z0 + 0.48, C.darkWood);
      r.box(x0 + 1.4, yb + 0.15, z0 + 0.55, x0 + 1.62, yb + 0.38, z0 + 0.7, C.hullDark);
      for (let j = 0; j < 6; j++) r.box(x0 + 0.35 + j * 0.18, yb, z0 + 0.8, x0 + 0.38 + j * 0.18, yb + 0.03, z0 + 1.1, C.steel, 1, 0);
      const g = new THREE.TorusGeometry(0.28, 0.06, 8, 18);
      const p = k.P(x1 - 0.8, yb + 0.06, z0 + 1.3);
      g.translate(p.x, p.y, p.z);
      r.add(g, C.brass);
      r.add(k.drum(x1 - 0.5, yb + 0.9, z0, z0 + 0.6, 0.2, 0.2, 14), C.hull);
      r.lamp(r.mx, yb + 0.8, z0 + 0.8, LAMP, 2.6);
      break;
    }
    case "chart": {
      flueFace(r);
      r.box(x1 - 1.25, yb + 0.1, z0 + 0.55, x1 - 0.15, yb + 0.75, z0 + 0.62, C.darkWood);
      for (const x of [x1 - 1.2, x1 - 0.25]) r.box(x, yb + 0.15, z0, x + 0.05, yb + 0.7, z0 + 0.55, C.darkWood);
      r.box(x1 - 1.15, yb + 0.15, z0 + 0.62, x1 - 0.25, yb + 0.7, z0 + 0.63, C.trim, 1, 0);
      r.add(k.ball(x0 + 0.55, yb + 0.35, z0 + 0.7, 0.18), C.cloth[1] as THREE.Color);
      r.box(x0 + 0.52, yb + 0.32, z0, x0 + 0.58, yb + 0.38, z0 + 0.55, C.brassDark);
      // The helm, a wheel on its post facing the open front.
      const hx = r.mx + 0.2;
      const hy = yb + 0.95;
      r.box(hx - 0.07, hy - 0.07, z0, hx + 0.07, hy + 0.07, z0 + 0.95, C.darkWood);
      const wheel = new THREE.TorusGeometry(0.4, 0.04, 8, 24);
      const wp = k.P(hx, hy + 0.08, z0 + 1.0);
      wheel.translate(wp.x, wp.y, wp.z);
      r.add(wheel, C.brass);
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 4;
        r.add(beam(k.P(hx - Math.cos(a) * 0.5, hy + 0.08, z0 + 1.0 - Math.sin(a) * 0.5), k.P(hx + Math.cos(a) * 0.5, hy + 0.08, z0 + 1.0 + Math.sin(a) * 0.5), new THREE.Vector3(0, 0, 1), 0.04, 0.04, 0.04, 0.04, 0.005), C.brassDark);
      }
      // A speaking tube down from the helm.
      r.add(pipe(k.P(hx + 0.4, hy - 0.4, z0), k.P(hx + 0.4, hy - 0.4, z0 + 1.2), 0.04, 0.04, 8), C.brass);
      r.add(k.drum(hx + 0.4, hy - 0.4, z0 + 1.2, z0 + 1.32, 0.04, 0.1, 10), C.brass);
      r.lamp(r.mx, yb + 1.0, z0 + 1.0, LAMP, 3.0);
      break;
    }
    case "mess": {
      // A long table and benches, a dresser of jugs against the back, a keg on its cradle.
      const tx0 = x0 + 0.5;
      const tx1 = x1 - 0.6;
      r.box(tx0, yb + 0.6, z0 + 0.5, tx1, yb + 1.1, z0 + 0.57, C.darkWood);
      for (const x of [tx0 + 0.1, tx1 - 0.15]) r.box(x, yb + 0.65, z0, x + 0.06, yb + 1.05, z0 + 0.5, C.darkWood);
      for (const y of [yb + 0.35, yb + 1.3]) r.box(tx0, y, z0 + 0.28, tx1, y + 0.18, z0 + 0.33, C.timber);
      for (let j = 0; j < 5; j++) r.add(k.drum(tx0 + 0.3 + j * 0.55, yb + 0.85, z0 + 0.57, z0 + 0.72, 0.06, 0.055, 10), j % 2 ? C.trim : C.brassDark);
      r.box(x0 + 0.2, yb, z0, x0 + 1.6, yb + 0.35, z0 + 0.9, C.timber);
      r.box(x0 + 0.2, yb, z0 + 1.25, x0 + 1.6, yb + 0.25, z0 + 1.3, C.timber, 1, 0);
      for (let j = 0; j < 4; j++) r.add(k.drum(x0 + 0.4 + j * 0.33, yb + 0.12, z0 + 1.3, z0 + 1.52, 0.09, 0.07, 10), (C.cloth[j % C.cloth.length] as THREE.Color).clone().multiplyScalar(0.8));
      r.add(k.drum(x1 - 0.55, yb + 0.4, z0 + 0.3, z0 + 0.95, 0.3, 0.3, 16), C.darkWood);
      r.box(x1 - 0.9, yb + 0.15, z0, x1 - 0.2, yb + 0.65, z0 + 0.3, C.timber);
      r.lamp(r.mx, yb + 1.0, z0 + 1.0, LAMP, 3.0);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// The drum: its wall, floors, rooms, dome and the attic.

/** Plates round the wall, staggered, each a little proud of it and its own tone. */
function platesOn(k: Kit, z0: number, z1: number, row: number, seed: number, gap?: readonly [number, number], c = C.hull): void {
  const rows = Math.max(1, Math.round((z1 - z0) / row));
  for (let i = 0; i < rows; i++) {
    const za = z0 + ((z1 - z0) * i) / rows + 0.02;
    const zb = z0 + ((z1 - z0) * (i + 1)) / rows - 0.02;
    const r = rOut((za + zb) / 2) + 0.025;
    const a0 = cutAngle(r) + 0.01;
    const a1 = TAU - cutAngle(r) - 0.01;
    let a = a0 + (i % 2 ? 0.07 : 0);
    let j = 0;
    while (a < a1 - 0.02) {
      const w = (1.0 + hash2(i, j, seed) * 0.7) / r;
      const b = Math.min(a1, a + w);
      const s0 = a + 0.012;
      const s1 = b - 0.012;
      if (!(gap && s1 > gap[0] && s0 < gap[1]) && s1 - s0 > 0.02) {
        const g = revolve(k, rowsBetween(za, zb, 0.025), () => [s0, s1], Math.max(2, Math.ceil((s1 - s0) * 9)));
        const out = shade(k.add(g, c), 0.86 + hash2(i, j, seed + 5) * 0.26);
        sunLift(out, IRON_LIFT);
      }
      a = b;
      j++;
    }
  }
}

/** Rivets in a ring at a height, every `step` tiles, on the outside. */
function rivets(k: Kit, z: number, step: number, gap?: readonly [number, number]): void {
  const r = rOut(z) + 0.04;
  const a0 = cutAngle(r) + 0.05;
  for (let a = a0; a < TAU - a0; a += step / r) {
    if (gap && a > gap[0] && a < gap[1]) continue;
    const [x, y] = onRing(a, r);
    k.add(stud(k, x, y, z, 0.04), C.hullDark);
  }
}

/** The ramp's door, an arc of the bottom floor's wall, by the sim's side. */
function doorOf(side: Edge | null): readonly [number, number] | null {
  const half = 2 / 8;
  if (side === "east") return [1.32 - half, 1.32 + half];
  if (side === "west") return [TAU - 1.32 - half, TAU - 1.32 + half];
  if (side === "north") return [Math.PI - half, Math.PI + half];
  return null;
}
const DOOR_TOP = 3.0;

function drum(k: Kit, side: Edge | null): void {
  const door = doorOf(side);
  // The bottom: a shallow iron belly inside the skirt, and the bottom floor's slab.
  k.add(slab(k, Z.belly - 0.1, Z.f0 - 0.04, rOut(Z.belly) - 0.02), C.hullDark);
  // The outside wall: a dark base under the plates.
  const span = (z: number, r: number): [number, number] => wallSpan(z, r);
  if (door) {
    const lo = rowsBetween(Z.belly, DOOR_TOP);
    k.add(revolve(k, lo, (z, r) => [cutAngle(r), door[0]], 40), C.hullDark);
    k.add(revolve(k, lo, (z, r) => [door[1], TAU - cutAngle(r)], 80), C.hullDark);
    k.add(revolve(k, rowsBetween(DOOR_TOP, Z.rim), span, 120), C.hullDark);
  } else k.add(revolve(k, rowsBetween(Z.belly, Z.rim), span, 120), C.hullDark);
  // Plates by courses: heavy low courses, a waist belt where the hips are, lighter plate above.
  platesOn(k, Z.belly + 0.08, 1.6, 0.75, 1, door ?? undefined, C.hull.clone().multiplyScalar(0.85));
  platesOn(k, 1.6, DOOR_TOP, 0.7, 2, door ?? undefined);
  platesOn(k, DOOR_TOP, 5.3, 0.6, 5);
  // The rim's top, between the wall's faces.
  k.add(revolve(k, [[Z.rim, rIn(Z.rim)], [Z.rim, rOut(Z.rim)]], span, 120, false), C.hullDark);
  platesOn(k, 5.35, 6.75, 0.7, 3, undefined, C.hull.clone().multiplyScalar(0.92));
  platesOn(k, 6.8, 9.45, 0.66, 4);
  // The waist belt's brass edges and the course seams' rivets.
  for (const z of [5.33, 6.77]) k.add(revolve(k, [[z - 0.05, rOut(z) + 0.06], [z + 0.05, rOut(z) + 0.06]], span, 120), C.brassDark);
  for (const z of [1.6, 3.3, 8.2]) rivets(k, z, 0.5, z < DOOR_TOP ? (door ?? undefined) : undefined);
  // The red-oxide strake round the rim, and patch plates over old damage.
  k.add(revolve(k, [[9.12, rOut(9.12) + 0.05], [9.48, rOut(9.48) + 0.05]], span, 120), C.strake);
  for (const [a, z, w, h] of [[1.75, 2.0, 1.1, 0.7], [2.5, 7.4, 0.9, 0.55], [4.3, 3.7, 1.2, 0.6], [4.9, 8.1, 0.8, 0.5], [1.2, 4.1, 0.7, 0.45]] as const) {
    const r = rOut(z + h / 2) + 0.06;
    const g = revolve(k, [[z, r], [z + h, r]], () => [a, a + w / r], 4);
    k.add(g, M.patch);
  }
  // Portholes on the bottom floor's wall, lit from inside.
  for (const a of [1.85, 2.3, 3.9, 4.45, 5.05]) {
    if (door && a > door[0] - 0.1 && a < door[1] + 0.1) continue;
    const r = rOut(2.0);
    const [x, y] = onRing(a, r);
    const [xo, yo] = onRing(a, r + 0.12);
    k.add(pipe(k.P(x, y, 2.0), k.P(xo, yo, 2.0), 0.3, 0.3, 18), C.brassDark);
    const [xg, yg] = onRing(a, r + 0.13);
    k.addGlow(pipe(k.P(x, y, 2.0), k.P(xg, yg, 2.0), 0.2, 0.2, 18), GLOW.window.clone().multiplyScalar(0.7));
  }
  // The inside wall, floor by floor (lit by that floor's rooms), and the slabs.
  // (The inside bands are laid by `rooms`, which knows the lamps.)
  // The cut faces of the wall: where the chord sections it, dark iron with a brass lip.
  for (const sgn of [-1, 1] as const) {
    const pts: [number, number, number][] = [];
    for (const [z] of rowsBetween(Z.belly, Z.rim)) {
      const ro = rOut(z);
      const ri = rIn(z);
      const xo = CX + sgn * Math.sqrt(ro * ro - 16);
      const xi = CX + sgn * Math.sqrt(ri * ri - 16);
      pts.push([xo, CUT, z], [xi, CUT, z], [xo, CUT - 0.02, z], [xi, CUT - 0.02, z]);
    }
    // Two convex pieces, below and above the waist, so the section follows the wall's bulge.
    const lo = pts.filter((p) => p[2] <= 5.36);
    const hi = pts.filter((p) => p[2] >= 5.34);
    k.add(k.hullOf(lo), C.seam);
    k.add(k.hullOf(hi), C.seam);
    const ro = rOut(3);
    const xo = CX + sgn * Math.sqrt(ro * ro - 16);
    k.add(k.block(Math.min(xo, xo - sgn * 0.08), CUT - 0.01, Z.belly, Math.max(xo, xo - sgn * 0.08), CUT + 0.04, Z.rim, 0.01), C.brassDark);
  }
  // Skids under it, parked on them.
  for (const x of [8.2, 17.8]) {
    k.add(k.block(x - 0.35, -2.4, 0, x + 0.35, CUT - 0.3, Z.belly, 0.06), C.hullDark);
    k.add(k.block(x - 0.4, CUT - 0.6, 0, x + 0.4, CUT - 0.2, Z.belly + 0.1, 0.04), C.brassDark);
  }
}

/** The floors: their slabs, their fronts on the cut, and the rooms behind. */
function rooms(k: Kit): void {
  const floors: { z0: number; z1: number; kinds: [Kind, Kind, Kind] }[] = [
    { z0: Z.f0, z1: Z.c0, kinds: ["stores", "furnace", "vault"] },
    { z0: Z.f1, z1: Z.c1, kinds: ["forge", "galley", "workshop"] },
    { z0: Z.f2, z1: Z.c2, kinds: ["loft", "chart", "mess"] },
  ];
  const XA = 10.35;
  const XB = 10.65;
  const XC = 15.35;
  const XD = 15.65;
  for (const [i, f] of floors.entries()) {
    const west = new Room(k, 6.0, XA, BACK, CUT, f.z0, f.z1);
    const mid = new Room(k, XB, XC, BACK, CUT, f.z0, f.z1);
    // The bottom floor's east room, the vault, runs a little deeper, to the ramp's door.
    const east = new Room(k, XD, 20.0, i === 0 ? VAULT_BACK : BACK, CUT, f.z0, f.z1);
    shell(west, i === 0 ? C.bulkhead : i === 1 ? M.brickSoot : C.roomWood, true, false);
    shell(mid, i === 0 ? C.bulkhead : C.roomWood);
    shell(east, i === 2 ? M.plasterOld : C.roomWood, false, true);
    fill(west, f.kinds[0]);
    fill(mid, f.kinds[1]);
    fill(east, f.kinds[2]);
    // The inside of the drum's wall round this floor, lit by its rooms.
    const lamps = [...west.lamps, ...mid.lamps, ...east.lamps];
    const wallRows = rowsBetween(f.z0, f.z1, -WALL);
    k.add(revolve(k, wallRows, (z, r) => [cutAngle(r), TAU - cutAngle(r)], 90, false), C.bulkhead, lamps);
    // The partitions: iron low, brick in the middle, timber high, each with a post on the cut.
    const pc = i === 0 ? C.bulkhead : i === 1 ? M.brickSoot : M.timber;
    for (const [a, b] of [[XA, XB], [XC, XD]] as const) {
      k.add(k.block(a, i === 0 && a === XC ? VAULT_BACK : BACK, f.z0, b, CUT, f.z1), pc, lamps);
      k.add(k.block(a - 0.06, CUT - 0.18, f.z0, b + 0.06, CUT + 0.03, f.z1, 0.02), i === 0 ? C.hull : i === 1 ? M.brick : C.timber);
    }
    west.done();
    mid.done();
    east.done();
  }
  // The slabs between the floors, each with its front on the cut: plated, a strake, rivets.
  for (const [z0, z1] of [[Z.c0, Z.f1], [Z.c1, Z.f2], [Z.c2, Z.f3]] as const) {
    k.add(slab(k, z0, z1 - 0.04, rIn(z0) + 0.05), C.seam);
    const xl = wallX(CUT, z0, -1) - 0.1;
    const xr = wallX(CUT, z0, 1) + 0.1;
    k.add(k.block(xl, CUT - 0.06, z0 - 0.02, xr, CUT + 0.05, z1 - 0.02, 0.015), z0 > 8 ? C.timber : C.hull);
    k.add(k.block(xl, CUT + 0.03, z0 + 0.04, xr, CUT + 0.08, z0 + 0.12, 0.01), C.strake);
    for (let x = xl + 0.3; x < xr; x += 0.55) k.add(stud(k, x, CUT + 0.06, (z0 + z1) / 2 + 0.03, 0.035), C.brassDark);
  }
  // The bottom floor's sill on the cut.
  const xl = wallX(CUT, 0.6, -1) - 0.1;
  const xr = wallX(CUT, 0.6, 1) + 0.1;
  k.add(k.block(xl, CUT - 0.05, Z.belly - 0.05, xr, CUT + 0.06, Z.f0, 0.015), C.hull);
  // Ladders up the posts on the cut between the floors.
  for (const [x, z0, z1] of [[XA - 0.35, Z.f0, Z.f1 + 0.4], [XD + 0.3, Z.f1, Z.f2 + 0.4], [XC - 0.3, Z.f2, Z.f3 + 0.4]] as const) ladder(k, x, CUT - 0.55, z0, z1, 0.1);
}

/** The dome over the drum, the attic under it, its cut arch, and its bunks. */
function dome(k: Kit): void {
  const rhos = [0, 0.7, 1.4, 2.1, 2.8, 3.5, 3.9, 4.1, 4.4, 4.8, 5.3, 5.8, 6.3, 6.8, 7.2, 7.5, 7.7];
  // The outside, iron, with ribs and rings; the town stands on it.
  k.add(domeShell(k, rhos, 72, 0, true), C.hull.clone().multiplyScalar(0.95));
  for (const rho of [3.0, 5.2, 7.0]) {
    const a = cutAngle(rho + 0.05);
    k.add(revolve(k, [[domeZ(CX + rho, CY) + 0.01, rho - 0.05], [domeZ(CX + rho, CY) + 0.04, rho + 0.05]], () => [a, TAU - a], 64), C.seam);
  }
  for (let j = 0; j < 16; j++) {
    const a = (j / 16) * TAU + 0.1;
    const pts: V[] = [];
    for (let rho = 1.4; rho <= 7.7; rho += 0.7) {
      const [x, y] = onRing(a, rho);
      if (y > CUT - 0.05) break;
      pts.push(k.P(x, y, domeZ(x, y) + 0.03));
    }
    for (let i = 0; i + 1 < pts.length; i++) k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.045, 0.045, 6), C.hullDark);
  }
  // The attic: its floor, the dome's underside lined with boards, and rafters following it.
  const atticLamps: Lamp[] = [
    { at: k.P(10.6, 6.6, 10.4), color: LAMP, reach: 3.6 },
    { at: k.P(15.4, 6.6, 10.4), color: LAMP, reach: 3.6 },
  ];
  const floor = shade(k.add(slab(k, Z.c2 + 0.02, Z.f3, rIn(Z.c2) + 0.1), C.roomFloor, atticLamps), 1);
  void floor;
  for (let y = 4.0, j = 0; y < CUT - 0.05; y += 0.32, j++) {
    const xa = wallX(y + 0.15, Z.f3, -1) + 0.05;
    const xb = wallX(y + 0.15, Z.f3, 1) - 0.05;
    shade(k.add(k.block(xa, y + 0.015, Z.f3 - 0.03, xb, Math.min(CUT, y + 0.31), Z.f3 + 0.01), C.roomFloor, atticLamps), 0.84 + hash2(j, 3, 4) * 0.26);
  }
  k.add(domeShell(k, rhos.map((r) => r * 0.97), 72, 0.3, false), C.roomWood, atticLamps);
  for (let x = 6.8; x < 19.5; x += 1.1) {
    const pts: V[] = [];
    for (let y = -3; y <= CUT - 0.1; y += 0.8) {
      const yy = Math.min(y, CUT - 0.1);
      if (Math.hypot(x - CX, yy - CY) > DOME_R * 0.95) continue;
      pts.push(k.P(x, yy, domeZ(x, yy) - 0.33));
    }
    for (let i = 0; i + 1 < pts.length; i++) k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.045, 0.045, 6), C.darkWood, atticLamps);
  }
  // The arch on the cut: the dome's section, timber-faced.
  const xs: number[] = [];
  for (let x = CX - 6.6; x <= CX + 6.6 + 1e-6; x += 0.3) xs.push(x);
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i] as number;
    const b = xs[i + 1] as number;
    const za = domeZ(a, CUT);
    const zb = domeZ(b, CUT);
    k.add(k.hullOf([[a, CUT - 0.05, za + 0.03], [b, CUT - 0.05, zb + 0.03], [a, CUT - 0.05, za - 0.24], [b, CUT - 0.05, zb - 0.24], [a, CUT + 0.04, za + 0.03], [b, CUT + 0.04, zb + 0.03], [a, CUT + 0.04, za - 0.24], [b, CUT + 0.04, zb - 0.24]]), C.timber);
  }
  // The flue's column up through the attic into the mast.
  k.add(k.drum(CX, CY, Z.f3, Z.crown + 0.2, 1.05, 1.05, 28), C.hull, atticLamps);
  for (let z = Z.f3 + 0.4; z < Z.crown; z += 0.6) k.add(k.drum(CX, CY, z, z + 0.05, 1.08, 1.08, 28), C.seam);
  // Bunks under the slope at the back, and hammocks slung across.
  const az = Z.f3;
  for (const [x0, w] of [[7.0, 2.0], [9.3, 2.1], [15.0, 2.1], [17.3, 1.9]] as const) {
    const yb = 3.6;
    shade(k.add(k.block(x0, yb, az, x0 + w, yb + 0.9, az + 0.28), C.darkWood, atticLamps), 1);
    k.add(k.block(x0 + 0.05, yb + 0.05, az + 0.28, x0 + w - 0.05, yb + 0.85, az + 0.36), C.trim, atticLamps);
    k.add(k.block(x0 + 0.5, yb + 0.06, az + 0.33, x0 + w - 0.1, yb + 0.84, az + 0.42), C.cloth[Math.round(x0) % C.cloth.length] as THREE.Color, atticLamps);
    k.add(k.block(x0 + 0.1, yb + 0.2, az + 0.36, x0 + 0.4, yb + 0.7, az + 0.48, 0.03), C.trim, atticLamps);
  }
  for (const [x, y] of [[8.4, 5.4], [17.4, 5.2]] as const) {
    const pts: V[] = [];
    for (let t = 0; t <= 1.001; t += 0.25) pts.push(k.P(x - 1.0 + 2.0 * t, y, az + 1.3 - Math.sin(t * Math.PI) * 0.45));
    for (let i = 0; i + 1 < pts.length; i++) k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.11, 0.11, 8), C.cloth[(i + Math.round(x)) % C.cloth.length] as THREE.Color, atticLamps);
  }
  for (const [x, y] of [[10.6, 6.9], [15.4, 6.9]] as const) {
    const z = domeZ(x, y) - 0.33;
    k.add(k.block(x - 0.012, y - 0.012, z - 0.4, x + 0.012, y + 0.012, z), C.hullDark);
    k.addGlow(k.ball(x, y, z - 0.45, 0.09), GLOW.lamp);
  }
  k.lights.push(k.P(CX, 6.8, 10.3));
}

// ---------------------------------------------------------------------------
// The galleries round the outside: the waist gallery at 6.5 and the rim walk at 9.5.

/** Leg hips, by angle from due south toward the east. */
const LEG_ANGLES = [1.3, 1.96, 2.62, TAU - 1.3, TAU - 1.96, TAU - 2.62];
const BACK_KNEE = 10.5;

/** A rivet or a stud: a small smooth ball, cheap. */
function stud(k: Kit, x: number, y: number, z: number, r: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = k.P(x, y, z);
  g.translate(p.x, p.y, p.z);
  return smooth(g);
}

/** An arc of decking round the drum between two angles at a height, boards running radially. */
function deckArc(k: Kit, a0: number, a1: number, z: number, r0: number, r1: number, seed: number, c = C.plank): void {
  const n = Math.max(3, Math.round(((a1 - a0) * r1) / 0.36));
  for (let i = 0; i < n; i++) {
    const fa = a0 + ((a1 - a0) * i) / n + 0.004;
    const fb = a0 + ((a1 - a0) * (i + 1)) / n - 0.004;
    const pts: [number, number, number][] = [];
    for (const [f, r] of [[fa, r0], [fb, r0], [fa, r1], [fb, r1]] as const) {
      const [x, y] = onRing(f, r);
      pts.push([x, y, z], [x, y, z - 0.07]);
    }
    shade(k.add(k.hullOf(pts), c), 0.82 + hash2(i, seed, 13) * 0.3);
  }
  // Joists under it out to the edge, struts down to the wall.
  for (let f = a0 + 0.06; f < a1; f += 0.32) {
    const [xa, ya] = onRing(f, r0 - 0.1);
    const [xb, yb] = onRing(f, r1 - 0.05);
    k.add(beam(k.P(xa, ya, z - 0.13), k.P(xb, yb, z - 0.13), new THREE.Vector3(0, 1, 0), 0.1, 0.12, 0.1, 0.12, 0.02), C.darkWood);
    const [xw, yw] = onRing(f, rOut(z - 1.2));
    k.add(beam(k.P(xb, yb, z - 0.18), k.P(xw, yw, z - 1.2), new THREE.Vector3(0, 1, 0), 0.08, 0.1, 0.08, 0.1, 0.02), C.timber);
  }
}

/** A rail round the outer edge of an arc. */
function railArc(k: Kit, a0: number, a1: number, z: number, r: number, c = C.timber, top = C.timber): void {
  const pts: V[] = [];
  const mid: V[] = [];
  for (let f = a0; f <= a1 + 1e-6; f += Math.min(0.9 / r, (a1 - a0) / 2)) {
    const [x, y] = onRing(f, r);
    k.add(k.block(x - 0.035, y - 0.035, z, x + 0.035, y + 0.035, z + 0.55), c);
    pts.push(k.P(x, y, z + 0.55));
    mid.push(k.P(x, y, z + 0.28));
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.03, 0.03, 5), top);
    k.add(pipe(mid[i] as V, mid[i + 1] as V, 0.02, 0.02, 5), c);
  }
}

function galleries(k: Kit): void {
  // The waist gallery, between the legs' roots: on the east, north and west.
  const gz = Z.gallery;
  const r0 = rOut(gz) - 0.05;
  const r1 = r0 + 1.45;
  const gap = 0.17;
  const [L0, L1, L2] = LEG_ANGLES as [number, number, number];
  const runs: [number, number][] = [
    [L0 + gap, L1 - gap],
    [L1 + gap, L2 - gap],
    [L2 + gap, TAU - L2 - gap],
    [TAU - L2 + gap, TAU - L1 - gap],
    [TAU - L1 + gap, TAU - L0 - gap],
  ];
  for (const [i, [a, b]] of runs.entries()) {
    deckArc(k, a, b, gz, r0, r1, i);
    railArc(k, a, b, gz, r1 - 0.06);
    // A short iron step down at each end, past the leg's root, and a lamp on a bracket.
    for (const [f, s] of [[a, -1], [b, 1]] as const) {
      const [x, y] = onRing(f + s * 0.02, r1 - 0.06);
      k.add(k.block(x - 0.05, y - 0.05, gz, x + 0.05, y + 0.05, gz + 1.0), C.timber);
    }
    const lf = (a + b) / 2 + 0.08;
    const [lx, ly] = onRing(lf, rOut(gz + 1.6) + 0.05);
    const [lx2, ly2] = onRing(lf, rOut(gz + 1.6) + 0.35);
    k.add(pipe(k.P(lx, ly, gz + 1.7), k.P(lx2, ly2, gz + 1.7), 0.03, 0.03, 6), C.hullDark);
    k.add(k.block(lx2 - 0.1, ly2 - 0.1, gz + 1.35, lx2 + 0.1, ly2 + 0.1, gz + 1.65, 0.02), C.brass);
    k.addGlow(k.ball(lx2, ly2, gz + 1.5, 0.08), GLOW.lamp);
  }
  // The rim walk at 9.5, round the dome's foot, overhanging the wall a little.
  const rz = Z.rim + 0.08;
  const runs2: [number, number][] = [
    [1.25, 2.45],
    [2.62, 3.66],
    [3.83, TAU - 1.25],
  ];
  for (const [i, [a, b]] of runs2.entries()) {
    deckArc(k, a, b, rz, DOME_R - 0.6, rOut(Z.rim) + 0.75, 20 + i, M.bare);
    railArc(k, a, b, rz, rOut(Z.rim) + 0.68, M.timber, M.bare);
  }
  // The rim walk's ends on the cut, a rail across.
  for (const s of [-1, 1] as const) {
    const a = s > 0 ? 1.25 : TAU - 1.25;
    const [x, y] = onRing(a, rOut(Z.rim) + 0.5);
    k.add(k.block(x - 0.05, y - 0.05, rz, x + 0.05, y + 0.05, rz + 0.9), M.timber);
  }
}

// ---------------------------------------------------------------------------
// The town: houses, sheds, tanks, a hoist, stairs, ladders, balconies, awnings, washing.

function ladder(k: Kit, x: number, y: number, z0: number, z1: number, out = 0.12): void {
  for (const dx of [-0.22, 0.22]) k.add(k.block(x + dx - 0.035, y, z0, x + dx + 0.035, y + out, z1), C.timber);
  for (let z = z0 + 0.25; z < z1 - 0.05; z += 0.3) k.add(k.block(x - 0.22, y + out * 0.3, z, x + 0.22, y + out, z + 0.04), M.bare);
}

/** A ladder up the outside of the drum at an angle, from z0 to z1. */
function ladderOn(k: Kit, a: number, z0: number, z1: number): void {
  const t = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  for (const s of [-0.22, 0.22]) {
    const [x0, y0] = onRing(a, rOut(z0) + 0.15);
    const [x1, y1] = onRing(a, rOut(z1) + 0.15);
    const p0 = k.P(x0, y0, z0).addScaledVector(t, s);
    const p1 = k.P(x1, y1, z1).addScaledVector(t, s);
    k.add(pipe(p0, p1, 0.035, 0.035, 5), C.timber);
  }
  for (let z = z0 + 0.25; z < z1 - 0.05; z += 0.3) {
    const [x, y] = onRing(a, rOut(z) + 0.15);
    const p = k.P(x, y, z);
    k.add(pipe(p.clone().addScaledVector(t, -0.22), p.clone().addScaledVector(t, 0.22), 0.025, 0.025, 5), M.bare);
  }
}

/** A stair climbing round the outside of the drum from (a0, z0) to (a1, z1). */
function stairRound(k: Kit, a0: number, z0: number, a1: number, z1: number): void {
  const n = Math.round(Math.abs(z1 - z0) / 0.28);
  for (let i = 0; i < n; i++) {
    const f = a0 + ((a1 - a0) * (i + 0.5)) / n;
    const z = z0 + ((z1 - z0) * (i + 1)) / n;
    const r = rOut(z) + 0.02;
    const fa = f - 0.5 * Math.abs((a1 - a0) / n);
    const fb = f + 0.5 * Math.abs((a1 - a0) / n);
    const pts: [number, number, number][] = [];
    for (const [ff, rr] of [[Math.min(fa, fb), r], [Math.max(fa, fb), r], [Math.min(fa, fb), r + 0.9], [Math.max(fa, fb), r + 0.9]] as const) {
      const [x, y] = onRing(ff, rr);
      pts.push([x, y, z], [x, y, z - 0.07]);
    }
    shade(k.add(k.hullOf(pts), C.plank), 0.85 + (i % 2) * 0.12);
    if (i % 3 === 0) {
      const [xw, yw] = onRing(f, rOut(z - 0.9));
      const [xo, yo] = onRing(f, r + 0.8);
      k.add(beam(k.P(xo, yo, z - 0.1), k.P(xw, yw, z - 0.9), new THREE.Vector3(0, 1, 0), 0.07, 0.09, 0.07, 0.09, 0.02), C.timber);
    }
  }
  // The outer stringer and handrail.
  const pts: V[] = [];
  for (let i = 0; i <= n; i += 2) {
    const f = a0 + ((a1 - a0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    const [x, y] = onRing(f, rOut(z) + 0.88);
    k.add(k.block(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + 0.7), C.timber);
    pts.push(k.P(x, y, z + 0.7));
  }
  for (let i = 0; i + 1 < pts.length; i++) k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.03, 0.03, 5), C.timber);
}

function awning(k: Kit, x0: number, x1: number, y: number, z: number, out: number, drop: number, cloth: THREE.Color, stripe?: THREE.Color, yaw = 0): void {
  const p = new Part(k, (x0 + x1) / 2, y, yaw);
  const n = Math.max(2, Math.round((x1 - x0) / 0.5));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = stripe && i % 2 ? stripe : cloth;
    p.add(k.hullOf([[a, y, z], [b, y, z], [a, y + out, z - drop], [b, y + out, z - drop], [a, y, z - 0.04], [b, y, z - 0.04], [a, y + out, z - drop - 0.04], [b, y + out, z - drop - 0.04]]), c);
    p.add(k.hullOf([[a + 0.03, y + out, z - drop], [b - 0.03, y + out, z - drop], [(a + b) / 2, y + out + 0.01, z - drop - 0.22], [a + 0.03, y + out + 0.03, z - drop], [b - 0.03, y + out + 0.03, z - drop]]), c);
  }
  for (const x of [x0 + 0.05, x1 - 0.05]) p.add(beam(k.P(x, y + out, z - drop), k.P(x, y + out - 0.05, z - drop - 1.1), new THREE.Vector3(1, 0, 0), 0.05, 0.05, 0.05, 0.05, 0.01), C.timber);
  p.done();
}

/** An open-fronted workshop: back wall, posts, a shed roof, a bench and a lamp. */
function workshop(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, h: number, seed: number, yaw = 0): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, yaw);
  p.box(x0 - 0.05, y0 - 0.05, z - 0.14, x1 + 0.05, y1 + 0.05, z, C.darkWood);
  p.box(x0, y0, z, x1, y0 + 0.12, z + h + 0.4, M.bare);
  for (const x of [x0, x1 - 0.12]) p.box(x, y0, z, x + 0.12, y1, z + h, C.timber);
  p.box(x0, y1 - 0.12, z, x0 + 0.12, y1, z + h, C.timber);
  p.box(x1 - 0.12, y1 - 0.12, z, x1, y1, z + h, C.timber);
  p.box(x0, y1 - 0.14, z + h - 0.14, x1, y1, z + h, C.timber);
  for (let y = y0; y < y1 + 0.2; y += 0.4) p.box(x0 - 0.08, y, z + h + 0.4 - ((y - y0) / (y1 - y0)) * 0.5, x1 + 0.08, y + 0.38, z + h + 0.46 - ((y - y0) / (y1 - y0)) * 0.5, M.shingle, 0.85 + hash2(seed, Math.round(y * 5), 1) * 0.3, 0);
  p.box(x0 + 0.3, y0 + 0.12, z + 0.55, x1 - 0.3, y0 + 0.6, z + 0.62, C.darkWood);
  for (const x of [x0 + 0.35, x1 - 0.4]) p.box(x, y0 + 0.15, z, x + 0.05, y0 + 0.55, z + 0.55, C.darkWood);
  for (let j = 0; j < 4; j++) p.box(x0 + 0.4 + j * 0.3, y0 + 0.2, z + 0.62, x0 + 0.6 + j * 0.3, y0 + 0.4, z + 0.62 + 0.1 + hash2(seed, j, 4) * 0.2, j % 2 ? C.steel : C.plank);
  p.box(x0 + 0.4, y0 + 0.12, z + 1.05, x1 - 0.4, y0 + 0.16, z + 1.4, C.plank, 0.9);
  p.glow(k.ball((x0 + x1) / 2, y1 - 0.4, z + h - 0.3, 0.08), GLOW.lamp);
  p.done();
}

/** A tank on a ring of posts, iron with bands, a cone cap and its pipe. */
function tank(k: Kit, x: number, y: number, z: number, r: number, h: number, ground?: (x: number, y: number) => number): void {
  for (let a = 0; a < 6; a++) {
    const t = (a / 6) * Math.PI * 2;
    const px = x + Math.cos(t) * r * 0.8;
    const py = y + Math.sin(t) * r * 0.8;
    const g = ground ? ground(px, py) - 0.05 : z;
    k.add(k.block(px - 0.06, py - 0.06, g, px + 0.06, py + 0.06, z + 0.6), C.timber);
  }
  k.add(k.drum(x, y, z + 0.6, z + 0.7, r + 0.05, r + 0.05, 24), C.darkWood);
  sunLift(k.add(k.drum(x, y, z + 0.7, z + 0.7 + h, r, r, 28), C.hull), IRON_LIFT);
  for (let zz = z + 1.0; zz < z + 0.7 + h - 0.1; zz += 0.5) k.add(k.drum(x, y, zz, zz + 0.05, r + 0.02, r + 0.02, 28), C.seam);
  k.add(k.drum(x, y, z + 0.7 + h - 0.12, z + 0.7 + h, r + 0.06, r + 0.06, 28), C.brassDark);
  k.add(k.drum(x, y, z + 0.7 + h, z + 0.7 + h + r * 0.55, r + 0.05, 0.1, 24), C.hullDark);
  k.add(pipe(k.P(x - r * 0.7, y + r * 0.7, z + 0.9), k.P(x - r * 0.7, y + r * 0.7, z), 0.06, 0.06, 8), C.brassDark);
}

function stovepipe(k: Kit, x: number, y: number, z0: number, z1: number): void {
  k.add(k.drum(x, y, z0, z1, 0.09, 0.08, 10), C.soot);
  k.add(k.drum(x, y, z1, z1 + 0.06, 0.16, 0.16, 10), C.soot);
  k.add(k.drum(x, y, z1 + 0.14, z1 + 0.18, 0.18, 0.04, 10), C.soot);
}

function washing(k: Kit, a: P3, b: P3, seed: number): void {
  k.add(pipe(k.P(...a), k.P(...b), 0.012, 0.012, 4), C.rope);
  const n = 5;
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const sag = Math.sin(f * Math.PI) * 0.2;
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const z = a[2] + (b[2] - a[2]) * f - sag;
    const w = 0.16 + hash2(seed, i, 2) * 0.12;
    const h = 0.28 + hash2(seed, i, 3) * 0.2;
    const along = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
    const pc = k.P(x, y, z - h / 2);
    const across = new THREE.Vector3(0, 1, 0);
    k.add(beam(pc.clone().addScaledVector(along, -w), pc.clone().addScaledVector(along, w), across, h, 0.02, h, 0.02, 0.005), C.cloth[(seed + i) % C.cloth.length] as THREE.Color);
  }
}

/** A balcony on brackets, its boards, posts and rail, and struts back to its wall. */
function balcony(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, seed: number, wallY: number, yaw = 0): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, yaw);
  for (let y = y0; y < y1 - 0.05; y += 0.34) p.box(x0, y + 0.02, z - 0.06, x1, Math.min(y1, y + 0.32), z, M.bare, 0.85 + hash2(seed, Math.round(y * 9), 3) * 0.25, 0);
  p.box(x0, y0, z - 0.2, x1, y1, z - 0.06, C.darkWood);
  for (let x = x0 + 0.05; x <= x1; x += 0.45) p.box(x - 0.025, y1 - 0.075, z, x + 0.025, y1 - 0.025, z + 0.5, C.timber, 1, 0);
  p.box(x0, y1 - 0.08, z + 0.47, x1, y1, z + 0.53, C.timber, 1, 0);
  for (const x of [x0 + 0.2, x1 - 0.2]) p.add(beam(k.P(x, y1 - 0.15, z - 0.2), k.P(x, wallY, z - 1.0), new THREE.Vector3(1, 0, 0), 0.1, 0.1, 0.1, 0.1, 0.02), C.timber);
  p.done();
}

/** Where a house off the drum at angle a stands: its middle, and its local box w across, d deep. */
function offDrum(a: number, rc: number, w: number, d: number): { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number } {
  const [cx, cy] = onRing(a, rc);
  return { x0: cx - w / 2, y0: cy - d / 2, x1: cx + w / 2, y1: cy + d / 2, cx, cy };
}

/** The highest the dome comes under a footprint (turned about its middle), for a floor to clear it. */
function domeUnder(x0: number, y0: number, x1: number, y1: number, yaw: number): number {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let most = Z.rim;
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 4; j++) {
      const dx = x0 + ((x1 - x0) * i) / 4 - cx;
      const dy = y0 + ((y1 - y0) * j) / 4 - cy;
      const x = cx + dx * Math.cos(yaw) + dy * Math.sin(yaw);
      const y = cy - dx * Math.sin(yaw) + dy * Math.cos(yaw);
      most = Math.max(most, domeZ(x, y));
    }
  return most;
}

/** The roofs on the dome stop at this height. */
const ROOFS = 13.5;

/** A house on the dome: its floor raised clear of the dome, its storeys cut to keep the roof under 13.5. */
function onDome(h: HouseSpec): HouseSpec {
  const z = Math.max(h.z, domeUnder(h.x0, h.y0, h.x1, h.y1, h.yaw ?? 0) + 0.14);
  const rise = h.rise ?? 0.8;
  const storeys = [...h.storeys];
  const room = (): number => ROOFS - z - rise - (h.chimney ? 0 : 0);
  while (storeys.length > 1 && storeys.reduce((a, b) => a + b, 0) > room()) storeys.pop();
  if ((storeys[0] as number) > room()) storeys[0] = Math.max(0.95, room());
  return { ...h, z, storeys, stilts: true };
}

function town(k: Kit): void {
  const gz = Z.gallery;
  const r1 = rOut(gz) + 1.4;
  const rimZ = Z.rim + 0.08;
  // Off the waist gallery, built out on brackets past its edge: east, north and west, each in a
  // gap between the legs' roots.
  const gallery: { a: number; w: number; d: number; spec: Partial<HouseSpec> }[] = [
    { a: 1.63, w: 2.3, d: 2.2, spec: { storeys: [1.45], walls: [M.brick], roof: M.roofRed, kind: "gable", rise: 0.75, chimney: true } },
    { a: 2.29, w: 2.4, d: 2.0, spec: { storeys: [1.3, 0.95], walls: [M.plasterOld, M.timber], roof: M.roofTeal, kind: "ridge", rise: 0.8, timber: true, jetty: 0.25 } },
    { a: 3.0, w: 2.2, d: 1.9, spec: { storeys: [1.5], walls: [M.timber], roof: M.shingle, kind: "shed", rise: 0.5, high: "n" } },
    { a: 3.27, w: 2.2, d: 2.1, spec: { storeys: [1.35], walls: [M.plaster], roof: M.roofGold, kind: "hip", rise: 0.7 } },
    { a: TAU - 2.29, w: 2.4, d: 2.3, spec: { storeys: [1.5, 1.0], walls: [M.brickSoot, M.plaster], roof: M.roofRed, kind: "gable", rise: 0.8, timber: true, chimney: true } },
    { a: TAU - 1.63, w: 2.0, d: 2.0, spec: { storeys: [1.6], walls: [M.timber], roof: M.roofTeal, kind: "shed", rise: 0.55, high: "s" } },
  ];
  for (const [i, g] of gallery.entries()) {
    const rc = r1 - 0.15 + g.d / 2;
    const b = offDrum(g.a, rc, g.w, g.d);
    const yaw = g.a + (hash2(i, 4, 7) - 0.5) * 0.12;
    house(k, { ...b, z: gz, storeys: [1.4], walls: [M.timber], roof: M.roofRed, kind: "gable", door: false, ...g.spec, yaw, bracket: { wall: b.cy - (rc - rOut(gz - 1.6)), drop: 1.6 } } as HouseSpec, 30 + i);
  }
  // Sheds against the drum on the gallery itself.
  for (const [i, [a, w, c]] of ([[1.72, 1.3, M.bare], [TAU - 1.72, 1.4, M.timber], [3.04, 1.3, M.brick]] as const).entries()) {
    const rc = rOut(gz) + 0.5;
    const b = offDrum(a, rc, w, 0.8);
    house(k, { ...b, z: gz, storeys: [1.25], walls: [c], roof: M.shingle, kind: "shed", rise: 0.45, high: "n", yaw: a + (hash2(i, 9, 2) - 0.5) * 0.1, door: true } as HouseSpec, 40 + i);
  }
  // On the rim walk, jutting out over the gallery houses on brackets: upper parts over lower.
  const rim: { a: number; w: number; d: number; spec: Partial<HouseSpec> }[] = [
    { a: 1.6, w: 2.2, d: 2.1, spec: { storeys: [1.3], walls: [M.bare], roof: M.roofGold, kind: "gable", rise: 0.7, timber: true } },
    { a: TAU - 1.66, w: 2.4, d: 2.2, spec: { storeys: [1.25], walls: [M.plaster], roof: M.roofRed, kind: "ridge", rise: 0.75, timber: true, chimney: true } },
    { a: 2.95, w: 2.4, d: 1.8, spec: { storeys: [1.4], walls: [M.timber], roof: M.roofTeal, kind: "gable", rise: 0.7 } },
  ];
  for (const [i, g] of rim.entries()) {
    const rc = rOut(Z.rim) + g.d / 2 - 0.2;
    const b = offDrum(g.a, rc, g.w, g.d);
    house(k, { ...b, z: rimZ, door: false, ...g.spec, yaw: g.a + (hash2(i, 5, 8) - 0.5) * 0.12, bracket: { wall: b.cy - (rc - rOut(Z.rim - 1.4)), drop: 1.4 } } as HouseSpec, 50 + i);
  }
  // The town on the dome: houses on stilted floors, tallest at the back so they show over the rim.
  const dome: HouseSpec[] = [
    // Back row, out by the rim where the dome is low.
    { x0: 6.0, y0: -0.9, x1: 8.4, y1: 1.2, z: 9.9, storeys: [1.35, 1.05], walls: [M.plaster, M.timber], roof: M.roofRed, kind: "gable", rise: 0.75, yaw: 0.45, chimney: true, timber: true, jetty: 0.2 },
    { x0: 8.9, y0: -3.6, x1: 11.3, y1: -1.6, z: 9.9, storeys: [1.5, 0.95], walls: [M.brick, M.bare], roof: M.roofTeal, kind: "ridge", rise: 0.8, yaw: 0.2, timber: true },
    { x0: 14.6, y0: -3.6, x1: 16.9, y1: -1.6, z: 9.9, storeys: [1.4, 1.0], walls: [M.plasterOld, M.timber], roof: M.roofGold, kind: "hip", rise: 0.75, yaw: -0.18, chimney: true },
    { x0: 17.6, y0: -0.7, x1: 19.8, y1: 1.4, z: 9.9, storeys: [1.55, 0.9], walls: [M.timber, M.bare], roof: M.roofRed, kind: "gable", rise: 0.7, yaw: -0.5, timber: true },
    { x0: 11.9, y0: -3.6, x1: 14.0, y1: -2.3, z: 9.9, storeys: [1.6], walls: [M.bare], roof: M.shingle, kind: "shed", rise: 0.65, high: "n", yaw: 0.02, door: false },
    // The shoulders, east and west.
    { x0: 5.4, y0: 2.0, x1: 7.2, y1: 4.1, z: 9.9, storeys: [1.45, 0.9], walls: [M.timber, M.bare], roof: M.roofGold, kind: "shed", rise: 0.6, high: "w", yaw: 0.06 },
    { x0: 18.7, y0: 2.3, x1: 20.4, y1: 4.5, z: 9.9, storeys: [1.3, 0.9], walls: [M.brickSoot, M.plaster], roof: M.roofTeal, kind: "gable", rise: 0.65, yaw: -0.05, chimney: true },
    // The front, over the attic, low.
    { x0: 7.3, y0: 5.0, x1: 9.5, y1: 6.7, z: 9.9, storeys: [1.15], walls: [M.plaster], roof: M.roofRed, kind: "ridge", rise: 0.6, yaw: 0.05, lit: 0.6 },
    { x0: 16.3, y0: 4.7, x1: 18.4, y1: 6.4, z: 9.9, storeys: [1.15], walls: [M.timber], roof: M.roofGold, kind: "gable", rise: 0.55, yaw: -0.07, lit: 0.6, timber: true },
  ];
  const placed = dome.map(onDome);
  for (const [i, h] of placed.entries()) house(k, h, 60 + i);
  // An open workshop on the dome's front, west of the mast.
  {
    const wz = domeUnder(10.0, 5.7, 11.9, 7.3, 0.04) + 0.14;
    const wh = Math.min(1.2, ROOFS - 0.46 - wz);
    workshop(k, 10.0, 5.7, 11.9, 7.3, wz, wh, 71, 0.04);
    stiltsUnder(k, 10.0, 5.7, 11.9, 7.3, wz - 0.14, 0.04, 10.95, 6.5);
    awning(k, 10.1, 11.8, 7.3, wz + wh - 0.08, 0.5, 0.22, M.canvas, M.roofTeal, 0.04);
  }
  // A water tank on the east of the dome, and one on the gallery's north.
  tank(k, 16.4, 0.9, domeUnder(15.7, 0.2, 17.1, 1.6, 0) + 0.05, 0.68, 0.95, domeZ);
  {
    const [x, y] = onRing(3.24, rOut(gz) + 0.75);
    tank(k, x, y, gz, 0.5, 0.95);
  }
  // The hoist on the west shoulder: a short jib out past the wall, its winch drum and line.
  {
    const bx = 6.3;
    const by = 5.4;
    const bz = domeZ(bx, by);
    k.add(k.block(bx - 0.5, by - 0.5, bz - 0.1, bx + 0.5, by + 0.5, bz + 0.25), C.darkWood);
    sunLift(k.add(k.drum(bx, by, bz + 0.25, bz + 1.6, 0.18, 0.15, 12), C.hull), IRON_LIFT);
    k.add(k.drum(bx + 0.3, by, bz + 0.25, bz + 0.7, 0.3, 0.3, 16), C.hullDark);
    const tip = k.P(2.9, 6.3, bz + 2.0);
    const root = k.P(bx, by, bz + 1.3);
    k.add(beam(root, tip, new THREE.Vector3(0, 1, 0), 0.14, 0.18, 0.08, 0.1, 0.02), C.crane);
    k.add(pipe(k.P(bx, by, bz + 1.6), tip, 0.02, 0.02, 4), C.hullDark);
    const hookAt = k.P(2.9, 6.3, gz + 0.9);
    k.add(pipe(tip, hookAt, 0.015, 0.015, 4), C.hullDark);
    k.add(k.block(2.7, 6.1, gz + 0.4, 3.1, 6.5, gz + 0.8, 0.03), C.plank);
  }
  // Stairs round the outside: the waist gallery up to the rim on the west and the north-east.
  stairRound(k, 3.85, gz, 4.15, Z.rim);
  stairRound(k, 2.15, gz, 2.45, Z.rim);
  // Ladders: up the drum from the skids to the waist gallery, and gallery to rim on the north.
  ladderOn(k, 1.615, Z.belly + 0.2, gz);
  ladderOn(k, TAU - 1.6, Z.belly + 0.2, gz);
  ladderOn(k, 3.38, gz, Z.rim);
  // Balconies off the dome's front houses.
  const fw = placed[7] as HouseSpec;
  const fe = placed[8] as HouseSpec;
  balcony(k, fw.x0 + 0.2, fw.y1, fw.x1 - 0.1, fw.y1 + 0.55, fw.z, 81, fw.y1 - 0.1, 0.05);
  balcony(k, fe.x0 + 0.15, fe.y1, fe.x1 - 0.2, fe.y1 + 0.5, fe.z, 82, fe.y1 - 0.1, -0.07);
  // An awning over the gallery's east shed.
  {
    const [x, y] = onRing(1.72, rOut(gz) + 0.92);
    awning(k, x - 0.65, x + 0.65, y, gz + 1.45, 0.35, 0.22, M.canvas, M.roofRed, 1.72);
  }
  // Washing, crates and barrels, pennants.
  washing(k, [fw.x1 - 0.1, fw.y0 + 0.4, fw.z + 1.0], [10.05, 6.0, 12.6], 3);
  washing(k, [fe.x0 + 0.1, fe.y0 + 0.5, fe.z + 0.95], [14.9, 6.4, 12.7], 6);
  {
    const [xa, ya] = onRing(2.82, rOut(gz + 1.6) + 0.05);
    const [xb, yb] = onRing(3.1, rOut(gz) + 1.35);
    washing(k, [xa, ya, gz + 1.6], [xb, yb, gz + 1.35], 9);
    k.add(k.block(xb - 0.03, yb - 0.03, gz, xb + 0.03, yb + 0.03, gz + 1.4), C.timber);
  }
  for (const [i, [a, dr, z]] of ([[1.61, 1.05, gz], [1.73, 1.05, gz], [TAU - 1.62, 1.05, gz], [3.42, 0.6, gz], [1.4, 0.4, rimZ], [TAU - 1.4, 0.5, rimZ], [2.38, 1.1, gz]] as const).entries()) {
    const [x, y] = onRing(a, rOut(z) + dr);
    if (i % 2) {
      k.add(k.drum(x, y, z, z + 0.46, 0.2, 0.2, 14), C.darkWood);
      k.add(k.drum(x, y, z + 0.1, z + 0.14, 0.215, 0.215, 14), C.hullDark);
    } else {
      const h = 0.2 + hash2(i, 3, 1) * 0.1;
      shade(k.add(k.block(x - h, y - h, z, x + h, y + h, z + h * 2, 0.03), C.plank), 1.05);
    }
  }
  for (const [h, c] of [[placed[0] as HouseSpec, M.roofRed], [placed[3] as HouseSpec, M.roofTeal]] as const) {
    const x = h.x0 + 0.3;
    const y = (h.y0 + h.y1) / 2;
    const z = h.z + h.storeys.reduce((a, b) => a + b, 0) - 0.1;
    k.add(pipe(k.P(x, y, z), k.P(x, y, z + 1.7), 0.03, 0.025, 6), C.timber);
    k.add(k.hullOf([[x, y, z + 1.65], [x, y, z + 1.25], [x + 0.9, y + 0.05, z + 1.48], [x, y + 0.02, z + 1.65], [x, y + 0.02, z + 1.25]]), c);
  }
}

// ---------------------------------------------------------------------------
// The lamp: the mast, its flues, the gallery, the lantern.

const FLUES: readonly (readonly [number, number])[] = [
  [0.7, 15.3],
  [2.3, 14.9],
  [3.9, 15.6],
  [5.0, 15.1],
];

function lamp(k: Kit): void {
  const { lampGallery: lg, cap } = Z;
  const mr = 1.3;
  const top = lg - 0.45;
  sunLift(k.add(k.drum(CX, CY, Z.crown - 0.3, top, mr + 0.2, mr, 32), C.hull), IRON_LIFT);
  k.add(k.drum(CX, CY, Z.crown - 0.35, Z.crown + 0.1, mr + 0.55, mr + 0.3, 32), C.hullDark);
  for (const z of [12.55, 13.15]) k.add(k.drum(CX, CY, z, z + 0.14, mr + 0.06, mr + 0.06, 32), C.brass);
  for (let a = 0; a < 10; a++) {
    const t = (a / 10) * TAU + 0.15;
    k.add(beam(k.P(CX + Math.cos(t) * (mr + 0.18), CY + Math.sin(t) * (mr + 0.18), Z.crown), k.P(CX + Math.cos(t) * (mr + 0.02), CY + Math.sin(t) * (mr + 0.02), top), new THREE.Vector3(-Math.sin(t), 0, Math.cos(t)), 0.06, 0.04, 0.06, 0.04, 0.01), C.hullDark);
  }
  // A lit hatch on its south face.
  k.add(k.block(CX - 0.35, CY + mr - 0.1, 12.2, CX + 0.35, CY + mr + 0.12, 12.85, 0.02), C.brassDark);
  k.addGlow(k.block(CX - 0.24, CY + mr + 0.12, 12.28, CX + 0.24, CY + mr + 0.14, 12.75), GLOW.furnace);
  // The flues round it, from the dome up past the gallery, banded, with soot caps and stays.
  for (const [a, h] of FLUES) {
    const fx = CX + Math.sin(a) * 2.75;
    const fy = CY + Math.cos(a) * 2.75;
    const z0 = domeZ(fx, fy) - 0.1;
    sunLift(k.add(k.drum(fx, fy, z0, h, 0.3, 0.26, 16), C.hullDark), IRON_LIFT);
    k.add(k.drum(fx, fy, z0, z0 + 0.3, 0.45, 0.36, 16), C.hullDark);
    for (let z = z0 + 0.8; z < h - 0.3; z += 0.9) k.add(k.drum(fx, fy, z, z + 0.07, 0.32, 0.31, 16), C.brassDark);
    k.add(k.drum(fx, fy, h, h + 0.12, 0.36, 0.38, 16), C.soot);
    k.add(pipe(k.P(fx, fy, h - 0.6), k.P(CX + Math.sin(a) * (mr + 0.02), CY + Math.cos(a) * (mr + 0.02), h - 1.6), 0.03, 0.03, 5), C.hullDark);
  }
  // The collar under the gallery, flared.
  k.add(k.drum(CX, CY, top, top + 0.35, mr, 1.8, 32), C.soot);
  const gr = 2.25;
  k.add(k.drum(CX, CY, lg - 0.12, lg, gr, gr, 40), C.towerBand);
  k.add(k.drum(CX, CY, lg - 0.2, lg - 0.12, gr - 0.05, gr, 40), C.brassDark);
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * TAU + 0.2;
    k.add(beam(k.P(CX + Math.cos(t) * mr, CY + Math.sin(t) * mr, 12.9), k.P(CX + Math.cos(t) * (gr - 0.2), CY + Math.sin(t) * (gr - 0.2), lg - 0.15), new THREE.Vector3(-Math.sin(t), 0, Math.cos(t)), 0.1, 0.14, 0.08, 0.12, 0.02), C.hullDark);
  }
  for (let a = 0; a < 20; a++) {
    const t = (a / 20) * TAU;
    const px = CX + Math.cos(t) * (gr - 0.08);
    const py = CY + Math.sin(t) * (gr - 0.08);
    k.add(k.block(px - 0.025, py - 0.025, lg, px + 0.025, py + 0.025, lg + 0.48), C.hullDark);
  }
  const ring = new THREE.TorusGeometry(gr - 0.08, 0.04, 6, 48);
  ring.rotateX(Math.PI / 2);
  const rp = k.P(CX, CY, lg + 0.48);
  ring.translate(rp.x, rp.y, rp.z);
  k.add(ring, C.brass);
  // The lantern, three across: brass foot, the lit glazing behind its bars, a brass cap.
  const lr = 1.5;
  const gtop = cap - 1.05;
  k.add(k.drum(CX, CY, lg, lg + 0.35, lr + 0.12, lr, 32), C.brassDark);
  k.addGlow(k.drum(CX, CY, lg + 0.35, gtop, lr - 0.08, lr - 0.08, 32), GLOW.lantern);
  k.addGlow(k.ball(CX, CY + 0.3, (lg + 0.35 + gtop) / 2, 0.7), new THREE.Color("#ffd27a").multiplyScalar(0.95));
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * TAU;
    const px = CX + Math.cos(t) * (lr - 0.05);
    const py = CY + Math.sin(t) * (lr - 0.05);
    k.add(k.block(px - 0.045, py - 0.045, lg + 0.35, px + 0.045, py + 0.045, gtop), C.brassDark);
  }
  k.add(k.drum(CX, CY, (lg + gtop) / 2 + 0.1, (lg + gtop) / 2 + 0.17, lr - 0.02, lr - 0.02, 32), C.brassDark);
  k.add(k.drum(CX, CY, gtop, gtop + 0.15, lr + 0.14, lr + 0.14, 32), C.brass);
  k.add(k.ball(CX, CY, gtop + 0.15, lr + 0.04, 1, 1, 0.5), C.brass);
  k.add(k.drum(CX, CY, cap - 0.2, cap - 0.04, 0.22, 0.16, 16), C.brassDark);
  k.add(k.ball(CX, CY, cap, 0.13), C.brass);
  // The mast over the cap, thinner than a tile, and stays down to the roofs.
  k.add(pipe(k.P(CX, CY, cap), k.P(CX, CY, 19.6), 0.05, 0.03, 8), C.hullDark);
  for (const [x, y, z] of [[7.4, 0.1, 13.6], [18.4, 0.1, 13.4], [10.3, -2.0, 13.3], [15.4, -2.2, 13.7]] as const) k.add(pipe(k.P(CX, CY, 19.2), k.P(x, y, z), 0.015, 0.015, 4), C.rope);
  k.add(k.hullOf([[CX, CY, 19.55], [CX, CY, 19.0], [CX + 1.1, CY + 0.05, 19.3], [CX, CY + 0.02, 19.55], [CX, CY + 0.02, 19.0]]), M.roofRed);
  k.lights.push(k.P(CX, CY + 2.2, 15.3));
}

// ---------------------------------------------------------------------------
// The ramp: a wall panel four wide dropped as a ramp on the sim's side, or a gangway from the cut.

function rampOn(k: Kit, side: Edge | null): void {
  const door = doorOf(side);
  if (door) {
    const [a0, a1] = door;
    const am = (a0 + a1) / 2;
    const r = rOut(Z.f0);
    const len = DOOR_TOP - Z.f0;
    const drop = 0.4;
    const run = Math.sqrt(len * len - (Z.f0 - 0.05) * (Z.f0 - 0.05));
    void drop;
    const out = new THREE.Vector3(Math.sin(am), 0, Math.cos(am));
    const across = new THREE.Vector3(Math.cos(am), 0, -Math.sin(am));
    const [hx, hy] = onRing(am, r + 0.05);
    const hinge = k.P(hx, hy, Z.f0 - 0.08);
    const foot = hinge.clone().addScaledVector(out, run).setY(0.04);
    const half = (a1 - a0) * r * 0.5;
    // The panel: plated iron on its outside (now its underside), cleats across its face.
    sunLift(k.add(beam(hinge, foot, across, half * 2, 0.16, half * 2, 0.16, 0.04), C.hull), IRON_LIFT);
    for (let j = 1; j < 9; j++) {
      const p = hinge.clone().lerp(foot, j / 9).add(new THREE.Vector3(0, 0.1, 0));
      k.add(beam(p.clone().addScaledVector(across, -half + 0.1), p.clone().addScaledVector(across, half - 0.1), out, 0.08, 0.06, 0.08, 0.06, 0.01), C.plank);
    }
    for (const s of [-1, 1]) {
      const e = hinge.clone().addScaledVector(across, s * (half - 0.05));
      k.add(pipe(e, e.clone().add(new THREE.Vector3(0, DOOR_TOP - Z.f0, 0)).addScaledVector(out, 0.1), 0.02, 0.02, 4), C.hullDark);
      k.add(pipe(e.clone().add(new THREE.Vector3(0, DOOR_TOP - Z.f0, 0)).addScaledVector(out, 0.1), e.clone().addScaledVector(out, run).setY(0.6), 0.015, 0.015, 4), C.hullDark);
    }
    k.add(pipe(hinge.clone().addScaledVector(across, -half), hinge.clone().addScaledVector(across, half), 0.12, 0.12, 12), C.brassDark);
    return;
  }
  if (side === "south") {
    // A gangway from the bottom floor's front down to the ground.
    const x0 = 11.4;
    const x1 = 14.6;
    const n = 8;
    for (let j = 0; j < n; j++) {
      const y = CUT + 0.1 + j * 0.32;
      const z = Z.f0 * (1 - (j + 1) / n);
      shade(k.add(k.block(x0, y, z - 0.06, x1, y + 0.3, z + 0.02), C.plank), 0.85 + (j % 2) * 0.12);
    }
    for (const x of [x0 + 0.05, x1 - 0.05]) k.add(beam(k.P(x, CUT, Z.f0 - 0.1), k.P(x, CUT + 2.7, -0.05), new THREE.Vector3(1, 0, 0), 0.1, 0.18, 0.1, 0.18, 0.02), C.darkWood);
  }
}

/** The door's opening: its lit jambs and lintel, and the floor of the passage behind it. */
function doorway(k: Kit, side: Edge | null): void {
  const door = doorOf(side);
  if (!door) return;
  const [a0, a1] = door;
  for (const a of [a0, a1]) {
    const [x, y] = onRing(a, rOut(1.5) + 0.02);
    const [xi, yi] = onRing(a, rIn(1.5) - 0.02);
    k.add(k.hullOf([[x, y, Z.f0], [xi, yi, Z.f0], [x, y, DOOR_TOP], [xi, yi, DOOR_TOP], [x + 0.08, y, Z.f0], [x + 0.08, y, DOOR_TOP]]), C.brassDark);
  }
  const lintel = revolve(k, [[DOOR_TOP - 0.02, rOut(DOOR_TOP) + 0.07], [DOOR_TOP + 0.22, rOut(DOOR_TOP) + 0.07]], () => [a0 - 0.03, a1 + 0.03], 8);
  k.add(lintel, C.brassDark);
  // Behind the vault's back wall, the door's far end is closed by a bulkhead.
  if (side === "east") k.add(k.block(18.6, 2.6, Z.f0, 21.4, VAULT_BACK - 0.1, Z.c0), C.bulkhead);
  if (side === "west") k.add(k.block(4.6, 2.6, Z.f0, 7.4, BACK - 0.1, Z.c0), C.bulkhead);
  const [lx, ly] = onRing((a0 + a1) / 2, rOut(DOOR_TOP) + 0.2);
  k.add(k.block(lx - 0.1, ly - 0.1, DOOR_TOP + 0.25, lx + 0.1, ly + 0.1, DOOR_TOP + 0.55, 0.02), C.brass);
  k.addGlow(k.ball(lx, ly, DOOR_TOP + 0.4, 0.08), GLOW.lamp);
}

// ---------------------------------------------------------------------------
// The legs: six, on a ring at the waist, folded up high when it sits and straightened to walk.

interface MLeg {
  hip: P3;
  knee: P3;
  ankle: P3;
  foot: readonly [number, number];
  lift: number;
  a: number;
  near: boolean;
}

/**
 * The legs: hips on the waist ring (`dz` lifts the body), knees out and up, feet out on the ground.
 * Parked, the knees stand at z 14 five tiles out from the wall and the feet seven. Walking, the
 * thigh swings out (its length kept) so the knee drops to about 12, the shin's ram draws in, and
 * the feet step east and west, two of them in the air.
 */
export function legsOf(walking: boolean): MLeg[] {
  const dz = walking ? WALK_DZ : 0;
  // step (tiles east in the stride), lift in the stride, per leg.
  const stride: readonly [number, number][] = [
    [1.4, 1.5],
    [-0.9, 0],
    [0.8, 0],
    [-1.2, 0],
    [1.1, 0],
    [0.6, 1.3],
  ];
  return LEG_ANGLES.map((a, i) => {
    const rh = rOut(Z.waist) + 0.25;
    const hip: P3 = [CX + rh * Math.sin(a), CY + rh * Math.cos(a), Z.waist + dz];
    const kneeR0 = rOut(Z.waist) + 5;
    // The back pair's knees stand lower: on the bearing a knee to the north rises on screen by
    // half its distance north, and at 14 these two stood over the lantern's head.
    const back = i === 2 || i === 5;
    const kneeZ0 = back ? BACK_KNEE : 14;
    const thigh = Math.hypot(kneeR0 - rh, kneeZ0 - Z.waist);
    let kneeR = kneeR0;
    let kneeZ = kneeZ0;
    let footR = rOut(Z.waist) + 7;
    if (walking) {
      kneeZ = 12.2;
      kneeR = rh + Math.sqrt(thigh * thigh - (kneeZ - hip[2]) * (kneeZ - hip[2]));
      footR = kneeR + 2.2;
    }
    const [st, lf] = stride[i] as [number, number];
    const step = walking ? st : 0;
    const lift = walking ? lf : 0;
    const knee: P3 = [CX + kneeR * Math.sin(a) + step * 0.4, CY + kneeR * Math.cos(a), kneeZ + lift * 0.4];
    const foot: [number, number] = [CX + footR * Math.sin(a) + step, CY + footR * Math.cos(a)];
    const ux = Math.sin(a);
    const uy = Math.cos(a);
    const ankle: P3 = [foot[0] - ux * 0.2, foot[1] - uy * 0.2, 1.3 + lift];
    return { hip, knee, ankle, foot, lift, a, near: Math.cos(a) > 0 };
  });
}

function hub(k: Kit, at: P3, out: number, r: number, iron: THREE.Color, brass: THREE.Color): void {
  const [x, y0, z] = at;
  const y1 = y0 + out;
  sunLift(k.add(pipe(k.P(x, y0, z), k.P(x, y1, z), r, r, 24), iron), IRON_LIFT);
  k.add(pipe(k.P(x, y1, z), k.P(x, y1 + 0.08, z), r * 0.68, r * 0.6, 22), brass);
  k.add(pipe(k.P(x, y1 + 0.08, z), k.P(x, y1 + 0.15, z), r * 0.24, r * 0.2, 14), brass.clone().multiplyScalar(1.25));
}

const EARTH = [col("#433a2c"), col("#5e5240"), col("#6c5e44")] as const;
const PAD = 1.3;

function leg(k: Kit, l: MLeg, i: number, earth: boolean): void {
  const t = l.near ? 1 : 0.84;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const plateIt = (g: THREE.BufferGeometry, c: THREE.Color): void => {
    sunLift(k.add(g, c), IRON_LIFT);
  };
  // Across the leg's plane (round the drum), turned to the viewer.
  let sx = l.foot[1] - l.hip[1];
  let sy = -(l.foot[0] - l.hip[0]);
  const sl = Math.hypot(sx, sy) || 1;
  sx /= sl;
  sy /= sl;
  if (sx * 0.18 + sy <= 0) {
    sx = -sx;
    sy = -sy;
  }
  const s = new THREE.Vector3(sx, 0, sy);
  const hip = k.P(...l.hip);
  const knee = k.P(...l.knee);
  const ankle = k.P(...l.ankle);
  const z0 = l.lift;
  const foot = k.P(l.foot[0], l.foot[1], z0);
  // The pad and the post up to the ankle.
  const pad: [number, number, number][] = [];
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * 2 * j) / 6 + 0.25;
    pad.push([l.foot[0] + PAD * Math.cos(a), l.foot[1] + PAD * Math.sin(a), z0 - (z0 > 0 ? 0 : 0.06)]);
    pad.push([l.foot[0] + PAD * 0.8 * Math.cos(a), l.foot[1] + PAD * 0.8 * Math.sin(a), z0 + 0.4]);
  }
  plateIt(k.hullOf(pad), dark);
  plateIt(k.drum(l.foot[0], l.foot[1], z0 + 0.4, z0 + 0.52, 0.58, 0.48, 18), iron);
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3 + l.a;
    k.add(beam(k.P(l.foot[0] + Math.cos(a) * 0.5, l.foot[1] + Math.sin(a) * 0.5, z0 + 0.45), k.P(l.foot[0] + Math.cos(a) * (PAD + 0.25), l.foot[1] + Math.sin(a) * (PAD + 0.25), z0), new THREE.Vector3(0, 1, 0), 0.22, 0.14, 0.12, 0.1, 0.03), dark);
  }
  plateIt(beam(foot.clone().setY(z0 + 0.5), ankle, s, 0.62, 0.62, 0.56, 0.56, 0.08), dark);
  if (earth && z0 === 0) {
    const berm = new THREE.LatheGeometry([new THREE.Vector2(PAD * 0.95, -0.04), new THREE.Vector2(PAD + 0.07, 0.08), new THREE.Vector2(PAD + 0.3, 0.05), new THREE.Vector2(PAD + 0.8, 0.01), new THREE.Vector2(PAD + 1.05, -0.01)], 28);
    berm.translate(foot.x, 0, foot.z);
    k.add(berm, EARTH[0]);
    const n = 11;
    for (let j = 0; j < n; j++) {
      const h = (q: number): number => hash2(i, j, q);
      const a0 = (Math.PI * 2 * (j + h(1) * 0.4)) / n;
      const a1 = (Math.PI * 2 * (j + 0.85 + h(2) * 0.1)) / n;
      const r0 = PAD + 0.04;
      const r1 = PAD + 0.4 + h(3) * 0.35;
      const up = 0.12 + h(4) * 0.12;
      const at = (a: number, r: number, z: number): [number, number, number] => [l.foot[0] + Math.cos(a) * r, l.foot[1] + Math.sin(a) * r, z];
      k.add(k.hullOf([at(a0, r0, up * 0.85), at(a1, r0, up), at(a0, r1, 0.03), at(a1, r1, 0.03), at(a0, r0, -0.05), at(a1, r0, -0.05), at((a0 + a1) / 2, r1, -0.05)]), EARTH[1 + Math.floor(h(5) * 2)] as THREE.Color);
    }
  }
  // The shin: a plated sleeve from the knee, the ram out of it to the ankle, the ankle ball.
  const sw = 1.05;
  const axis = new THREE.Vector3().subVectors(ankle, knee);
  const shinLen = axis.length();
  axis.normalize();
  const sleeveEnd = knee.clone().addScaledVector(axis, Math.min(7.6, shinLen - 1.2));
  plateIt(beam(knee, sleeveEnd, s, sw, 1.2, sw * 0.86, 0.95, 0.15), iron);
  plateIt(beam(sleeveEnd.clone().addScaledVector(axis, -0.15), sleeveEnd.clone().addScaledVector(axis, 0.25), s, sw * 0.95, 1.05, sw * 0.95, 1.05, 0.06), dark);
  k.add(pipe(sleeveEnd, ankle, 0.3, 0.3, 16), C.steel.clone().multiplyScalar(t * 0.9));
  k.add(pipe(sleeveEnd.clone().addScaledVector(axis, 0.25), sleeveEnd.clone().addScaledVector(axis, 0.4), 0.36, 0.36, 16), brass);
  let face = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (face.z < 0) face = face.negate();
  const pa = knee.clone().lerp(sleeveEnd, 0.12).addScaledVector(face, 0.55);
  const pb = knee.clone().lerp(sleeveEnd, 0.7).addScaledVector(face, 0.45);
  plateIt(beam(pa, pb, s, sw * 0.74, 0.14, sw * 0.6, 0.12, 0.04), iron.clone().multiplyScalar(1.12));
  plateIt(k.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.4), dark);
  // The thigh, deep in its plane, two tiles thick, with seams across it.
  const wide = 2.1;
  const [da, db] = [2.3, 1.6];
  plateIt(beam(hip, knee, s, wide, da, wide * 0.85, db, 0.2), iron);
  const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
  for (const f of [0.26, 0.5, 0.74]) {
    const c = hip.clone().lerp(knee, f);
    const w = wide + (wide * 0.85 - wide) * f;
    const d = da + (db - da) * f;
    plateIt(beam(c, c.clone().addScaledVector(dir, 0.07), s, w + 0.05, d + 0.05, w + 0.05, d + 0.05, 0.2), dark);
  }
  // A patch plate on one thigh in three.
  if (i % 3 === 1) {
    const c = hip.clone().lerp(knee, 0.4);
    let up = new THREE.Vector3().crossVectors(dir, s).normalize();
    if (up.y < 0) up = up.negate();
    k.add(beam(c.clone().addScaledVector(up, da / 2 - 0.05), c.clone().addScaledVector(dir, 1.1).addScaledVector(up, da / 2 - 0.1), s, wide * 0.7, 0.08, wide * 0.7, 0.08, 0.02), M.patch);
  }
  // The piston under the thigh, from the drum's wall to near the knee.
  {
    let low = new THREE.Vector3().crossVectors(dir, s).normalize();
    if (low.y > 0) low = low.negate();
    const side = s.clone().multiplyScalar(wide / 2 + 0.2);
    const out = new THREE.Vector3(Math.sin(l.a), 0, Math.cos(l.a));
    const a = hip.clone().addScaledVector(out, -0.1).add(new THREE.Vector3(0, -1.6, 0)).add(side);
    const b = hip.clone().lerp(knee, 0.7).addScaledVector(low, 0.85).add(side);
    const m = a.clone().lerp(b, 0.55);
    plateIt(pipe(a, m, 0.24, 0.24, 14), dark);
    k.add(pipe(m, b, 0.13, 0.13, 12), C.steel.clone().multiplyScalar(t));
    plateIt(k.ball(a.x - k.ox, a.z - k.oy, a.y, 0.3), dark);
  }
  // The knee: a pin across with brass caps, a hub to the viewer, and the knee lamp.
  const hw = wide / 2 + 0.15;
  plateIt(pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), 0.82, 0.82, 28), iron);
  k.add(pipe(knee.clone().addScaledVector(s, hw), knee.clone().addScaledVector(s, hw + 0.1), 0.5, 0.42, 22), brass);
  hub(k, l.knee, 0.95, 0.64, iron, brass);
  // The knee lamp on the hub's face, kept off the top so the knee stays low in the outline.
  k.addGlow(k.drum(l.knee[0], l.knee[1] + 1.12, l.knee[2] - 0.12, l.knee[2] + 0.12, 0.12, 0.12, 12), GLOW.lamp);
  // The hip: a housing out of the drum's waist belt, the bearing and its brass cap.
  const ox = Math.sin(l.a);
  const oy = Math.cos(l.a);
  const h0 = k.P(l.hip[0] - ox * 0.5, l.hip[1] - oy * 0.5, l.hip[2]);
  const h1 = k.P(l.hip[0] + ox * 0.5, l.hip[1] + oy * 0.5, l.hip[2]);
  plateIt(pipe(h0, h1, 1.2, 1.1, 28), dark);
  k.add(pipe(h1, h1.clone().add(new THREE.Vector3(ox * 0.1, 0, oy * 0.1)), 0.75, 0.66, 24), brass);
  plateIt(k.ball(l.hip[0], l.hip[1], l.hip[2], 0.9), dark);
}

// ---------------------------------------------------------------------------
// Smoke from the flues round the mast and the chimneys.

interface Vent {
  x: number;
  y: number;
  z: number;
  big: number;
}

const VENTS: Vent[] = [
  ...FLUES.map(([a, h]): Vent => ({ x: CX + Math.sin(a) * 2.75, y: CY + Math.cos(a) * 2.75, z: h + 0.15, big: 0.75 })),
];
const PUFFS = 14;
const LIFE = 128;

class Smoke {
  readonly mesh: THREE.Mesh;
  private readonly ox: number;
  private readonly oy: number;
  private readonly dz: number;
  constructor(ox: number, oy: number, dz: number) {
    this.ox = ox;
    this.oy = oy;
    this.dz = dz;
    const n = VENTS.length * PUFFS;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    const corner = new Float32Array(n * 8);
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute("corner", new THREE.BufferAttribute(corner, 2));
    for (const name of ["size", "age", "alpha", "seed"]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 4), 1));
    g.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        lit: { value: new THREE.Color("#b8ac9a") },
        shade: { value: new THREE.Color("#7c7882") },
        soot: { value: new THREE.Color("#4e4844") },
        smokeLight: SMOKE_LIGHT,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  update(tick: number): void {
    const out: { x: number; y: number; z: number; size: number; age: number; alpha: number; seed: number }[] = [];
    for (const [si, v] of VENTS.entries())
      for (let j = 0; j < PUFFS; j++) {
        const seed = hash2(si, j, 976);
        const a = (((tick / LIFE + j / PUFFS + si * 0.37) % 1) + 1) % 1;
        const drift = Math.sin(seed * 6.3 + a * 4) * 0.22 * a;
        const p = at3(this.ox + v.x + a * a * 4.5 + a * 1.2 + drift, this.oy + v.y - a * 2.2, v.z + this.dz + 0.1 + a * 6.0 * v.big + Math.sin(seed * 9 + a * 3) * 0.12);
        const fadeIn = Math.min(1, a / 0.05);
        const fadeOut = 1 - Math.max(0, (a - 0.5) / 0.5) ** 1.5;
        out.push({ x: p.x, y: p.y, z: p.z, size: (0.3 + a * 1.4) * v.big * (0.85 + seed * 0.3) * 1.2, age: a, alpha: 0.85 * fadeIn * fadeOut, seed });
      }
    out.sort((p, q) => along(p.x, p.y, p.z) - along(q.x, q.y, q.z));
    const g = this.mesh.geometry;
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const attr = (n: string): THREE.BufferAttribute => g.getAttribute(n) as THREE.BufferAttribute;
    const [size, age, alpha, seed] = ["size", "age", "alpha", "seed"].map(attr) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    for (const [i, p] of out.entries())
      for (let c = 0; c < 4; c++) {
        const vi = i * 4 + c;
        pos.setXYZ(vi, p.x, p.y, p.z);
        size.setX(vi, p.size);
        age.setX(vi, p.age);
        alpha.setX(vi, p.alpha);
        seed.setX(vi, p.seed);
      }
    for (const a of [pos, size, age, alpha, seed]) a.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------

export interface MockCity {
  readonly group: THREE.Group;
  /** What rides on the legs: the drum and everything on it. */
  readonly body: THREE.Group;
  readonly ramp: THREE.Object3D;
  readonly earth: readonly THREE.Object3D[];
  readonly lights: readonly THREE.Vector3[];
  update(tick: number): void;
  pose(legs: unknown, ride: number): void;
  /** Where a citizen the sim stands aboard the old deck is drawn on this city. */
  place(c: Citizen3): [number, number, number] | null;
  /** The body's and legs' meshes, for the numbers. */
  readonly meshes: THREE.Mesh[];
  readonly stats: { triangles: number; pileRows: number; lanternRows: number; thinRows: number; legRows: number };
}

export interface MockOptions {
  /** Body lifted to walking height with the legs mid-stride. */
  readonly walking?: boolean;
  readonly ramp?: Edge | null;
  /** The old hull's size, to map citizens from its deck. */
  readonly hull?: readonly [number, number];
}

/** The Sitter, standing with the old hull's north-west corner at (ox, oy). */
export function mockCityC(ox: number, oy: number, opts: MockOptions = {}): MockCity {
  const walking = opts.walking ?? false;
  const dz = walking ? WALK_DZ : 0;
  const side = walking ? null : (opts.ramp ?? "east");
  const body = new Kit(ox, oy);
  drum(body, doorOf(side) ? side : null);
  doorway(body, doorOf(side) ? side : null);
  rooms(body);
  dome(body);
  galleries(body);
  town(body);
  const lantern0 = body.solid.length;
  const glow0 = body.glow.length;
  lamp(body);
  const lantern1 = body.solid.length;
  const glow1 = body.glow.length;
  const rampKit = new Kit(ox, oy);
  if (!walking) rampOn(rampKit, side);
  const legs = new Kit(ox, oy);
  for (const [i, l] of legsOf(walking).entries()) leg(legs, l, i, !walking);

  // The numbers: triangles, and the rows north of the old hull each part covers on the bearing.
  const DEPTH = Math.sin((69 * Math.PI) / 180) / 2;
  const rows = (geoms: readonly THREE.BufferGeometry[], keep: (z: number) => boolean): number => {
    let most = Number.NEGATIVE_INFINITY;
    for (const g of geoms) {
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const z = p.getY(i);
        if (!keep(z)) continue;
        const y = p.getZ(i) - oy;
        most = Math.max(most, z / DEPTH - y);
      }
    }
    return most;
  };
  const lanternGeoms = [...body.solid.slice(lantern0, lantern1), ...body.glow.slice(glow0, glow1)];
  const restGeoms = body.solid.slice(0, lantern0);
  const pileRows = rows(restGeoms, (z) => z <= 14.05);
  const legRows = rows(legs.solid, () => true);
  const thinRows = rows([...body.solid, ...body.glow, ...legs.solid], () => true);
  const lanternRows = rows(lanternGeoms, (z) => z <= Z.cap + 0.01);

  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = dz;
  const mat = cityMaterial();
  const glowMat = glowing();
  const solid = new THREE.Mesh(join(body.solid), mat);
  solid.castShadow = true;
  solid.receiveShadow = true;
  const glow = new THREE.Mesh(join(body.glow), glowMat);
  bodyGroup.add(solid, glow);
  const ramp = new THREE.Group();
  if (rampKit.solid.length) {
    const rm = new THREE.Mesh(join(rampKit.solid), mat);
    rm.castShadow = true;
    rm.receiveShadow = true;
    ramp.add(rm);
    meshes.push(rm);
  }
  bodyGroup.add(ramp);
  const legSolid = new THREE.Mesh(join(legs.solid), mat);
  legSolid.castShadow = true;
  legSolid.receiveShadow = true;
  const legGlow = new THREE.Mesh(join(legs.glow), glowMat);
  group.add(bodyGroup, legSolid, legGlow);
  meshes.push(solid, glow, legSolid, legGlow);
  // In the body's group, which carries the ride.
  const smoke = new Smoke(ox, oy, 0);
  bodyGroup.add(smoke.mesh);
  smoke.update(0);
  let triangles = 0;
  for (const m of meshes) triangles += (m.geometry.getAttribute("position") as THREE.BufferAttribute).count / 3;
  // The lights hang in the body group, which the landing lifts with the ride: in body space.
  const lights = [...body.lights];

  const [HW, HH] = opts.hull ?? [26, 8];
  const door = doorOf(side);
  const place = (c: Citizen3): [number, number, number] | null => {
    if (c.z <= 0.01) return null;
    const rx = c.x - ox;
    const ry = c.y - oy;
    const onDeck = rx >= -0.2 && rx <= HW + 0.2 && ry >= -0.2 && ry <= HH + 0.2;
    const jitter = hash2(c.id, 7, 3);
    const x = 6.9 + (Math.max(0, Math.min(HW, rx)) / HW) * 12.2;
    const y = 6.3 + jitter * 1.4;
    if (onDeck && c.z >= 3.9) return [ox + x, oy + y, Z.f1 + dz];
    if (onDeck && c.z > 1) return [ox + x, oy + y, Z.f0 + dz];
    if (door) {
      // On the old ramp: up the dropped panel.
      const am = (door[0] + door[1]) / 2 + (jitter - 0.5) * 0.3;
      const t = Math.max(0, Math.min(1, c.z / 4));
      const [xa, ya] = onRing(am, rOut(Z.f0) + 2.4 * (1 - t));
      return [ox + xa, oy + ya, Z.f0 * t];
    }
    return null;
  };

  return {
    group,
    body: bodyGroup,
    ramp,
    earth: [],
    lights,
    meshes,
    update: (tick) => smoke.update(tick),
    pose: () => {},
    place,
    stats: { triangles, pileRows, lanternRows, thinRows, legRows },
  };
}

/** Where the 15 aboard stand in the transit still, in hull tiles at the parked heights: the brief's places. */
export const TRANSIT_POSTS: readonly [number, number, number][] = [
  // Four on the bottom floor: the stores, by the furnace, two in the vault.
  [8.0, 6.9, Z.f0],
  [11.6, 7.2, Z.f0],
  [16.6, 6.7, Z.f0],
  [18.3, 7.4, Z.f0],
  // Four on the second: forge, galley, two at the workshop.
  [7.6, 7.0, Z.f1],
  [12.6, 6.6, Z.f1],
  [14.4, 7.5, Z.f1],
  [17.6, 7.0, Z.f1],
  // Three on the third: loft, helm, mess.
  [8.8, 7.3, Z.f2],
  [13.1, 6.9, Z.f2],
  [17.0, 7.2, Z.f2],
  // Two in the attic.
  [12.2, 6.7, Z.f3],
  [13.9, 6.9, Z.f3],
  // Two on the waist gallery, east and west, at the south ends of the runs where they show.
  [CX + (rOut(Z.gallery) + 0.75) * Math.sin(1.54), CY + (rOut(Z.gallery) + 0.75) * Math.cos(1.54), Z.gallery],
  [CX + (rOut(Z.gallery) + 0.75) * Math.sin(TAU - 1.54), CY + (rOut(Z.gallery) + 0.75) * Math.cos(TAU - 1.54), Z.gallery],
];
