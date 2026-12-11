// Mockup A for #976, the Steps: throwaway lookdev, switched in for cityOf by `?3d&mock=a`.
// A hill town on legs facing the viewer, built up round the lamp. Tiles from the current hull's
// north-west corner, x east, y south, z up, at the parked heights; the walking city is the same
// body lifted a tile.
//
// The carriage (z 1.5 to 4.5) runs x 4 to 22, y -2 to 10, cut open on the south face: forge,
// furnace, vault, stores. Three terraces step up and back with floors at 4.5, 7.5 and 10.5 and
// fronts at y 10, 7 and 4, 18, 14 and 10 wide, flush on the west. Each has three rows of open
// planking with a row of open-fronted rooms behind it under the next one. Houses along the back
// of the top terrace and bracketed off the west and north faces, sheds, a tank and a derrick on
// the east shoulders. The flue comes up at x 12, y 2 to a gallery at 15 and the lantern, cap at 18.

import type { Edge } from "@idlin/sim";
import * as THREE from "three";
import { along } from "./camera.ts";
import { plate } from "./city-hull.ts";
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
import { at3, col, glowing, hash2 } from "./look.ts";

type P3 = readonly [number, number, number];

/** Heights, parked. */
export const Z = {
  belly: 1.5,
  floor0: 1.75,
  ceil0: 4.3,
  t1: 4.5,
  ceil1: 7.3,
  t2: 7.5,
  ceil2: 10.3,
  t3: 10.5,
  gallery: 15,
  cap: 18,
};
const X0 = 4;
const X1 = 22;
const YN = -2;
const YS = 10;
/** The flue's foot and the lantern's axis. */
const FX = 12;
const FY = 2;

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
// Parts: a set of solids laid in place, then turned a few degrees about their own foot.

class Part {
  private readonly items: {
    g: THREE.BufferGeometry;
    c: THREE.Color;
    glow: boolean;
    tone: number;
    lamps?: readonly Lamp[];
    iron: boolean;
  }[] = [];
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
        const out = shade(this.k.add(g, it.c, it.lamps), it.tone);
        if (it.iron) sunLift(out, IRON_LIFT);
      }
    }
  }
}

/** A window on a face: frame, dark glass, a bar and a sill. `face` is the way it looks. */
function windowOn(p: Part, face: "s" | "e" | "w" | "n", u: number, v: number, z: number, w = 0.13, tall = 0.34): void {
  // u along the face, v the face's plane coordinate.
  const t = C.trim.clone().multiplyScalar(0.92);
  if (face === "s" || face === "n") {
    const s = face === "s" ? 1 : -1;
    const y = v;
    p.box(u - w - 0.03, Math.min(y, y + s * 0.02), z - 0.03, u + w + 0.03, Math.max(y, y + s * 0.02), z + tall + 0.03, t, 1, 0);
    p.box(u - w, Math.min(y, y + s * 0.03), z, u + w, Math.max(y, y + s * 0.03), z + tall, C.glass, 1, 0);
    p.box(u - 0.012, Math.min(y, y + s * 0.035), z, u + 0.012, Math.max(y, y + s * 0.035), z + tall, t, 1, 0);
    p.box(u - w - 0.05, Math.min(y, y + s * 0.07), z - 0.06, u + w + 0.05, Math.max(y, y + s * 0.07), z - 0.02, t, 1, 0);
  } else {
    const s = face === "e" ? 1 : -1;
    const x = v;
    p.box(Math.min(x, x + s * 0.02), u - w - 0.03, z - 0.03, Math.max(x, x + s * 0.02), u + w + 0.03, z + tall + 0.03, t, 1, 0);
    p.box(Math.min(x, x + s * 0.03), u - w, z, Math.max(x, x + s * 0.03), u + w, z + tall, C.glass, 1, 0);
    p.box(Math.min(x, x + s * 0.07), u - w - 0.05, z - 0.06, Math.max(x, x + s * 0.07), u + w + 0.05, z - 0.02, t, 1, 0);
  }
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
  yaw?: number;
  chimney?: boolean;
  timber?: boolean;
  /** How far each storey above the first juts out south. */
  jetty?: number;
  /** Carried out past a wall on brackets: which way it juts, the wall's plane and how far down the struts reach. */
  bracket?: { dir: "w" | "e" | "n" | "s"; wall: number; drop: number };
  /** The high side of a shed roof. */
  high?: "n" | "e" | "w" | "s";
  door?: boolean;
}

function roofOf(p: Part, x0: number, y0: number, x1: number, y1: number, z1: number, rise: number, kind: Roof, roof: THREE.Color, wall: THREE.Color, high: "n" | "e" | "w" | "s"): number {
  const k = p.k;
  const o = 0.13;
  const t = 0.09;
  const eave = z1 - 0.03;
  const z2 = z1 + rise;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  const slab = (pts: P3[]): void => {
    p.add(k.hullOf([...pts, ...pts.map(([x, y, z]): P3 => [x, y, z - t])]), roof);
  };
  const infill = (pts: P3[]): void => {
    p.add(k.hullOf(pts), wall, 0.94);
  };
  const cap = roof.clone().multiplyScalar(0.68);
  if (kind === "gable") {
    slab([[x0 - o, y0 - o, eave], [x0 - o, y1 + o, eave], [xm, y0 - o, z2], [xm, y1 + o, z2]]);
    slab([[x1 + o, y0 - o, eave], [x1 + o, y1 + o, eave], [xm, y0 - o, z2], [xm, y1 + o, z2]]);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], [xm, y0, z2 - 0.08], [xm, y1, z2 - 0.08]]);
    p.box(xm - 0.05, y0 - o, z2 - 0.03, xm + 0.05, y1 + o, z2 + 0.04, cap);
    // A barge board along each gable edge.
    if (x1 - x0 > 0.9) windowOn(p, "s", xm, y1, z1 + 0.06, 0.08, Math.max(0.12, rise * 0.38));
  } else if (kind === "ridge") {
    slab([[x0 - o, y1 + o, eave], [x1 + o, y1 + o, eave], [x0 - o, ym, z2], [x1 + o, ym, z2]]);
    slab([[x0 - o, y0 - o, eave], [x1 + o, y0 - o, eave], [x0 - o, ym, z2], [x1 + o, ym, z2]]);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], [x0, ym, z2 - 0.08], [x1, ym, z2 - 0.08]]);
    p.box(x0 - o, ym - 0.05, z2 - 0.03, x1 + o, ym + 0.05, z2 + 0.04, cap);
    if (x1 - x0 > 1.5) {
      // A dormer on the south slope.
      const dx = xm + 0.2;
      const dy = (ym + y1) / 2 + 0.05;
      const dz = eave + rise * 0.3;
      p.box(dx - 0.2, dy - 0.15, dz - 0.12, dx + 0.2, dy + 0.15, dz + 0.26, wall);
      windowOn(p, "s", dx, dy + 0.15, dz - 0.04, 0.08, 0.22);
      p.add(k.hullOf([[dx - 0.27, dy - 0.2, dz + 0.24], [dx + 0.27, dy - 0.2, dz + 0.24], [dx - 0.27, dy + 0.22, dz + 0.24], [dx + 0.27, dy + 0.22, dz + 0.24], [dx, dy - 0.2, dz + 0.44], [dx, dy + 0.22, dz + 0.44]]), roof);
    }
  } else if (kind === "hip") {
    const alongX = x1 - x0 >= y1 - y0;
    const half = alongX ? (y1 - y0) / 2 + o : (x1 - x0) / 2 + o;
    const r0: P3 = alongX ? [x0 - o + half * 0.9, ym, z2] : [xm, y0 - o + half * 0.9, z2];
    const r1: P3 = alongX ? [x1 + o - half * 0.9, ym, z2] : [xm, y1 + o - half * 0.9, z2];
    p.add(k.hullOf([[x0 - o, y0 - o, eave], [x1 + o, y0 - o, eave], [x0 - o, y1 + o, eave], [x1 + o, y1 + o, eave], [x0 - o, y0 - o, eave - t], [x1 + o, y0 - o, eave - t], [x0 - o, y1 + o, eave - t], [x1 + o, y1 + o, eave - t], r0, r1]), roof);
    p.add(k.block(r0[0] - 0.05, r0[1] - 0.05, z2 - 0.03, r1[0] + 0.05, r1[1] + 0.05, z2 + 0.04), cap);
  } else {
    // A shed roof, high on one side.
    const zs = (x: number, y: number): number => {
      const f = high === "n" ? (y1 + o - y) / (y1 - y0 + 2 * o) : high === "s" ? (y - y0 + o) / (y1 - y0 + 2 * o) : high === "w" ? (x1 + o - x) / (x1 - x0 + 2 * o) : (x - x0 + o) / (x1 - x0 + 2 * o);
      return eave + rise * f;
    };
    const pts: P3[] = [[x0 - o, y0 - o, 0], [x1 + o, y0 - o, 0], [x0 - o, y1 + o, 0], [x1 + o, y1 + o, 0]].map(([x, y]) => [x as number, y as number, zs(x as number, y as number)]);
    slab(pts);
    infill([[x0, y0, z1 - 0.01], [x1, y0, z1 - 0.01], [x0, y1, z1 - 0.01], [x1, y1, z1 - 0.01], ...pts.map(([x, y, z]): P3 => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y)), z - 0.1])]);
  }
  return z2;
}

/** A house, standing on its floor or carried on brackets, turned a little. */
function house(k: Kit, h: HouseSpec, seed: number): void {
  const cx = (h.x0 + h.x1) / 2;
  const cy = (h.y0 + h.y1) / 2;
  const p = new Part(k, cx, cy, h.yaw ?? 0);
  const jetty = h.jetty ?? 0;
  // The floor slab.
  p.box(h.x0 - 0.04, h.y0 - 0.04, h.z - 0.16, h.x1 + 0.04, h.y1 + 0.04, h.z, C.darkWood);
  let z = h.z;
  let box = { x0: h.x0, y0: h.y0, x1: h.x1, y1: h.y1 };
  for (const [s, tall] of h.storeys.entries()) {
    if (s > 0 && jetty > 0) {
      box = { ...box, y1: box.y1 + jetty, x0: box.x0 - jetty * 0.5 };
      // The joists the jetty sits on.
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
    // Windows on every face the town can be seen from, and a door on the ground floor.
    const wide = box.x1 - box.x0;
    const n = Math.max(1, Math.floor(wide / 0.72));
    const zw = z + tall * 0.36;
    const wt = Math.min(0.42, tall * 0.3);
    for (let j = 0; j < n; j++) {
      const u = box.x0 + ((j + 0.5) * wide) / n;
      if (s === 0 && h.door !== false && j === Math.floor(n / 2) && !h.bracket) {
        p.box(u - 0.2, box.y1, z, u + 0.2, box.y1 + 0.025, z + Math.min(tall - 0.15, 0.95), C.timber, 1, 0);
        p.box(u - 0.15, box.y1 + 0.025, z, u + 0.15, box.y1 + 0.035, z + Math.min(tall - 0.2, 0.88), C.darkWood, 1, 0);
      } else windowOn(p, "s", u, box.y1, zw, 0.13, wt);
    }
    const deep = box.y1 - box.y0;
    if (deep > 0.9) {
      windowOn(p, "e", (box.y0 + box.y1) / 2, box.x1, zw, 0.12, wt);
      windowOn(p, "w", (box.y0 + box.y1) / 2, box.x0, zw, 0.12, wt);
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
    const b = h.bracket;
    const zb = h.z - 0.16;
    if (b.dir === "w" || b.dir === "e") {
      const xo = b.dir === "w" ? h.x0 + 0.15 : h.x1 - 0.15;
      const ys = h.y1 - h.y0 > 2 ? [h.y0 + 0.25, cy, h.y1 - 0.25] : [h.y0 + 0.25, h.y1 - 0.25];
      for (const y of ys) {
        p.add(beam(k.P(xo, y, zb), k.P(b.wall, y, zb - b.drop), new THREE.Vector3(0, 0, 1), 0.12, 0.14, 0.12, 0.14, 0.02), C.timber);
        p.box(Math.min(xo, b.wall) - 0.05, y - 0.07, zb - 0.14, Math.max(xo, b.wall) + 0.02, y + 0.07, zb, C.darkWood);
      }
    } else {
      const yo = b.dir === "n" ? h.y0 + 0.15 : h.y1 - 0.15;
      const xs = h.x1 - h.x0 > 2 ? [h.x0 + 0.25, cx, h.x1 - 0.25] : [h.x0 + 0.25, h.x1 - 0.25];
      for (const x of xs) {
        p.add(beam(k.P(x, yo, zb), k.P(x, b.wall, zb - b.drop), new THREE.Vector3(1, 0, 0), 0.12, 0.14, 0.12, 0.14, 0.02), C.timber);
        p.box(x - 0.07, Math.min(yo, b.wall) - 0.05, zb - 0.14, x + 0.07, Math.max(yo, b.wall) + 0.02, zb, C.darkWood);
      }
    }
  }
  p.done();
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
  /** A box against the back wall, x from a to b, d deep and h high. */
  against(a: number, b: number, d: number, h: number, c: THREE.Color, lift = 0): void {
    this.box(a, this.yb, this.z0 + lift, b, this.yb + d, this.z0 + lift + h, c);
  }
  done(): void {
    for (const [g, c, t] of this.parts) shade(this.k.add(g, c, this.lamps), t);
    this.k.lights.push(this.k.P(this.mx, this.yf - 1.0, (this.z0 + this.z1) / 2));
  }
}

/** A room's floor boards, back wall and linings, and its hanging lamp near the front. */
function shell(r: Room, back = C.roomWood): void {
  const { k, x0, x1, yb, yf, z0, z1 } = r;
  for (let y = yb, j = 0; y < yf - 0.02; y += 0.32, j++) r.box(x0, y + 0.015, z0 - 0.04, x1, Math.min(yf, y + 0.31), z0, C.roomFloor, 0.84 + hash2(j, Math.round(x0 * 3), 4) * 0.26, 0);
  r.box(x0, yb - 0.08, z0, x1, yb, z1, back, 1, 0);
  for (let x = x0 + 0.45; x < x1 - 0.1; x += 0.45) r.box(x, yb, z0, x + 0.035, yb + 0.014, z1, back, 0.72, 0);
  r.box(x0, yb, z0 + 0.14, x1, yb + 0.025, z0 + 0.19, C.darkWood, 1, 0);
  r.box(x0, yb, z1 - 0.14, x1, yb + 0.03, z1 - 0.08, C.darkWood, 1, 0);
  const lx = r.mx + 0.35;
  const ly = yf - 0.45;
  const lz = z1 - 0.38;
  r.box(lx - 0.012, ly - 0.012, lz + 0.06, lx + 0.012, ly + 0.012, z1, C.hullDark, 1, 0);
  k.addGlow(k.ball(lx, ly, lz, 0.085), GLOW.lamp);
  r.lamp(lx, ly - 0.3, lz - 0.1);
}

type Kind = "forge" | "furnace" | "vault" | "stores" | "bunks" | "galley" | "workshop" | "chart";

function fill(r: Room, kind: Kind): void {
  const { k, x0, x1, yb, yf, z0, z1 } = r;
  switch (kind) {
    case "forge": {
      // Hearth with coals, a hood up to the ceiling, an anvil, a quench tub and tongs.
      r.against(x0 + 0.25, x0 + 1.6, 0.6, 0.5, M.brick);
      k.addGlow(k.block(x0 + 0.35, yb + 0.08, z0 + 0.5, x0 + 1.5, yb + 0.52, z0 + 0.52), GLOW.coals);
      r.add(k.hullOf([[x0 + 0.2, yb, z0 + 1.0], [x0 + 1.65, yb, z0 + 1.0], [x0 + 0.2, yb + 0.66, z0 + 1.0], [x0 + 1.65, yb + 0.66, z0 + 1.0], [x0 + 0.6, yb, z1], [x0 + 1.25, yb, z1], [x0 + 0.6, yb + 0.25, z1], [x0 + 1.25, yb + 0.25, z1]]), C.soot);
      r.lamp(x0 + 0.9, yb + 0.9, z0 + 0.7, FIRE, 3.0);
      const ax = x0 + 2.4;
      r.box(ax - 0.12, yb + 0.9, z0, ax + 0.12, yb + 1.15, z0 + 0.32, C.darkWood);
      r.box(ax - 0.3, yb + 0.9, z0 + 0.32, ax + 0.3, yb + 1.14, z0 + 0.46, C.hullDark, 1, 0.03);
      r.add(k.drum(x0 + 3.5, yb + 0.4, z0, z0 + 0.38, 0.26, 0.28, 16), C.darkWood);
      r.add(k.drum(x0 + 3.5, yb + 0.4, z0 + 0.34, z0 + 0.36, 0.22, 0.22, 16), C.glass);
      for (let j = 0; j < 5; j++) r.box(x0 + 2.0 + j * 0.2, yb, z0 + 0.6, x0 + 2.04 + j * 0.2, yb + 0.03, z0 + 1.15, C.steel, 1, 0);
      r.box(x0 + 1.9, yb, z0 + 1.15, x0 + 3.1, yb + 0.06, z0 + 1.2, C.darkWood, 1, 0);
      break;
    }
    case "furnace": {
      // The furnace set back under the flue: a squat soot-black body, its mouth low and lit.
      const fx0 = x0 + 0.5;
      const fx1 = x1 - 0.5;
      r.box(fx0, yb, z0, fx1, yb + 1.5, z1 - 0.4, C.soot, 1, 0.08);
      r.box(fx0 - 0.08, yb + 1.5, z0, fx1 + 0.08, yb + 1.6, z0 + 0.95, C.brassDark, 1, 0.02);
      k.addGlow(k.block(fx0 + 0.45, yb + 1.6, z0 + 0.12, fx1 - 0.45, yb + 1.62, z0 + 0.78), GLOW.furnace);
      for (let x = fx0 + 0.55; x < fx1 - 0.5; x += 0.22) r.box(x, yb + 1.6, z0 + 0.12, x + 0.05, yb + 1.66, z0 + 0.78, C.coal, 1, 0);
      r.box(fx0, yb + 1.5, z0 + 0.95, fx1, yb + 1.56, z0 + 1.05, C.brass, 1, 0);
      // Coal heaped by its mouth, and the stoker's barrow.
      for (let j = 0; j < 12; j++) r.add(k.ball(fx1 - 0.3 + hash2(j, 1, 2) * 0.6, yb + 1.8 + hash2(j, 2, 2) * 0.7, z0 + 0.05, 0.12 + hash2(j, 3, 2) * 0.1), C.coal);
      r.box(fx0 + 0.1, yb + 2.0, z0 + 0.2, fx0 + 0.8, yb + 2.5, z0 + 0.45, C.darkWood);
      r.lamp(r.mx, yb + 2.4, z0 + 0.5, FIRE, 5.5);
      r.lamp(r.mx, yb + 3.8, z0 + 0.4, FIRE, 4.0);
      break;
    }
    case "vault": {
      // Gold heaped on the floor, chests, bars on a shelf, and the vault's round door swung open.
      const w = x1 - x0;
      for (let j = 0; j < 4; j++) r.add(k.ball(x0 + 0.7 + (j * (w - 1.4)) / 3, yb + 0.6, z0, 0.45 + (j % 2) * 0.14, 1.15, 0.9, 0.55), C.gold);
      for (const cx of [x0 + 1.3, x1 - 1.2]) {
        r.box(cx - 0.34, yb + 0.95, z0, cx + 0.34, yb + 1.35, z0 + 0.34, C.darkWood, 1, 0.03);
        for (const x of [cx - 0.24, cx + 0.19]) r.box(x, yb + 0.94, z0, x + 0.05, yb + 1.36, z0 + 0.35, C.brass, 1, 0);
      }
      r.box(x0 + 0.1, yb, z0 + 0.75, x1 - 0.1, yb + 0.26, z0 + 0.8, C.darkWood, 1, 0);
      for (let x = x0 + 0.2; x < x1 - 0.3; x += 0.22) if (hash2(Math.round(x * 9), 1, 6) < 0.7) r.box(x, yb + 0.03, z0 + 0.8, x + 0.16, yb + 0.16, z0 + 0.9, C.gold, 0.85, 0);
      r.box(x0 + 0.1, yb, z0 + 1.3, x1 - 0.1, yb + 0.26, z0 + 1.35, C.darkWood, 1, 0);
      for (let x = x0 + 0.25; x < x1 - 0.3; x += 0.3) if (hash2(Math.round(x * 7), 3, 6) < 0.6) r.add(k.ball(x, yb + 0.12, z0 + 1.42, 0.08, 1, 1, 0.8), C.gold);
      const door = new THREE.CylinderGeometry(0.95, 0.95, 0.16, 28);
      door.rotateZ(Math.PI / 2);
      door.rotateY(0.5);
      const dp = k.P(x0 + 0.12, yb + 0.95, z0 + 1.05);
      door.translate(dp.x, dp.y, dp.z);
      r.add(door, C.steel, 0.8);
      r.lamp(r.mx, yb + 1.2, z0 + 0.9, LAMP, 3.2);
      break;
    }
    case "stores": {
      // Crates, barrels and sacks, and the stair up to the first terrace.
      let x = x0 + 0.15;
      for (let j = 0; x < x1 - 1.3; j++) {
        const s = 0.34 + hash2(j, 1, 8) * 0.2;
        r.against(x, x + s, s, s, C.plank);
        if (hash2(j, 2, 8) < 0.6) r.box(x + 0.04, yb, z0 + s, x + s - 0.05, yb + s - 0.08, z0 + s + 0.26, C.plank, 0.9);
        x += s + 0.05;
      }
      for (let j = 0; j < 3; j++) {
        r.add(k.drum(x0 + 0.4 + j * 0.45, yb + 0.85, z0, z0 + 0.42, 0.18, 0.18, 14), C.darkWood);
        r.add(k.drum(x0 + 0.4 + j * 0.45, yb + 0.85, z0 + 0.17, z0 + 0.21, 0.19, 0.19, 14), C.hullDark);
      }
      const steps = 7;
      for (let s = 0; s < steps; s++) {
        const sy = yb + 0.1 + s * 0.32;
        r.box(x1 - 1.1, sy, z0, x1 - 0.1, sy + 0.32, z0 + ((steps - s) * (z1 - z0 + 0.2)) / steps, C.plank, 0.85 + (s % 2) * 0.1);
      }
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
      r.against(x0 + 0.2, x0 + 1.3, 0.55, 0.5, C.hullDark);
      k.addGlow(k.block(x0 + 0.4, yb + 0.552, z0 + 0.1, x0 + 1.1, yb + 0.56, z0 + 0.3), GLOW.coals);
      r.add(k.drum(x0 + 0.5, yb + 0.25, z0 + 0.5, z0 + 0.75, 0.15, 0.14, 14), C.brassDark);
      r.add(k.drum(x0 + 0.95, yb + 0.28, z0 + 0.5, z0 + 0.66, 0.13, 0.13, 14), C.steel);
      r.add(k.drum(x0 + 0.75, yb + 0.25, z0 + 0.5, z1, 0.08, 0.08, 10), C.soot);
      r.lamp(x0 + 0.75, yb + 0.9, z0 + 0.4, FIRE, 2.6);
      const tx = x0 + 1.8;
      r.box(tx, yb + 0.1, z0 + 0.48, tx + 1.5, yb + 0.7, z0 + 0.55, C.darkWood);
      for (const x of [tx + 0.05, tx + 1.4]) r.box(x, yb + 0.15, z0, x + 0.05, yb + 0.65, z0 + 0.48, C.darkWood);
      for (let j = 0; j < 3; j++) r.add(k.ball(tx + 0.35 + j * 0.4, yb + 0.4, z0 + 0.55, 0.08, 1, 1, 0.5), C.trim);
      for (let j = 0; j < 4; j++) {
        const g = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14);
        g.rotateX(Math.PI / 2);
        const p = k.P(tx + 0.1 + j * 0.34, yb + 0.02, z0 + 1.2);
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
      const p = k.P(x1 - 0.7, yb + 0.06, z0 + 1.3);
      g.translate(p.x, p.y, p.z);
      r.add(g, C.brass);
      r.lamp(r.mx, yb + 0.8, z0 + 0.8, LAMP, 2.6);
      break;
    }
    case "chart": {
      // The helm: a wheel on its post facing the open front, the chart table and a globe.
      r.box(x0 + 0.3, yb + 0.1, z0 + 0.55, x0 + 2.0, yb + 0.75, z0 + 0.62, C.darkWood);
      for (const x of [x0 + 0.35, x0 + 1.9]) r.box(x, yb + 0.15, z0, x + 0.05, yb + 0.7, z0 + 0.55, C.darkWood);
      r.box(x0 + 0.45, yb + 0.15, z0 + 0.62, x0 + 1.85, yb + 0.7, z0 + 0.63, C.trim, 1, 0);
      r.box(x0 + 0.4, yb, z0 + 0.9, x0 + 1.95, yb + 0.012, z0 + 1.5, C.trim, 0.95, 0);
      r.add(k.ball(x0 + 2.6, yb + 0.35, z0 + 0.7, 0.18), C.cloth[1] as THREE.Color);
      r.box(x0 + 2.57, yb + 0.32, z0, x0 + 2.63, yb + 0.38, z0 + 0.55, C.brassDark);
      const hx = x1 - 1.2;
      const hy = yb + 1.05;
      r.box(hx - 0.07, hy - 0.07, z0, hx + 0.07, hy + 0.07, z0 + 0.95, C.darkWood);
      const wheel = new THREE.TorusGeometry(0.4, 0.04, 8, 24);
      const wp = k.P(hx, hy + 0.08, z0 + 1.0);
      wheel.translate(wp.x, wp.y, wp.z);
      r.add(wheel, C.brass);
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 4;
        r.add(beam(k.P(hx - Math.cos(a) * 0.5, hy + 0.08, z0 + 1.0 - Math.sin(a) * 0.5), k.P(hx + Math.cos(a) * 0.5, hy + 0.08, z0 + 1.0 + Math.sin(a) * 0.5), new THREE.Vector3(0, 0, 1), 0.04, 0.04, 0.04, 0.04, 0.005), C.brassDark);
      }
      r.lamp(r.mx, yb + 1.0, z0 + 1.0, LAMP, 3.0);
      break;
    }
  }
  void yf;
}

// ---------------------------------------------------------------------------
// The carriage, terraces and the core of the pile.

/** Planks in strakes of varied tone over a rectangle at z, running east to west. */
function planks(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, seed: number, c = C.plank): void {
  for (let y = y0 + 0.03; y < y1 - 0.1; y += 0.42)
    for (let x = x0 + 0.02; x < x1 - 0.05; ) {
      const xe = Math.min(x1 - 0.02, x + 1.4 + hash2(Math.round(x * 10), Math.round(y * 10), seed) * 2.2);
      const t = 0.82 + hash2(Math.round(x * 7), Math.round(y * 7), seed + 3) * 0.3;
      shade(k.add(k.block(x + 0.02, y + 0.03, z - 0.04, xe - 0.02, Math.min(y1, y + 0.39), z), c), t);
      x = xe;
    }
}

/** A rail along a terrace's front edge, posts and a rail, in iron low and timber high. */
function rail(k: Kit, x0: number, x1: number, y: number, z: number, wood: boolean): void {
  const c = wood ? C.timber : C.hullDark;
  for (let x = x0 + 0.15; x < x1 - 0.05; x += 1.0) k.add(k.block(x - 0.035, y - 0.1, z, x + 0.035, y - 0.03, z + 0.55), c);
  k.add(k.block(x0 + 0.1, y - 0.11, z + 0.52, x1 - 0.1, y - 0.03, z + 0.59), wood ? C.timber : C.brass);
  k.add(k.block(x0 + 0.1, y - 0.1, z + 0.26, x1 - 0.1, y - 0.04, z + 0.3), c);
}

/** Plated iron over a face given by its corners (bottom west, bottom east, top east, top west as seen). */
function plated(k: Kit, q: readonly P3[], out: P3, c = C.hull, row = 0.55, seed = 0): void {
  plate(k, q, out, c, row, seed);
}

/** Brick (staggered short plates) over a face. */
function bricked(k: Kit, q: readonly P3[], out: P3, c: THREE.Color, seed: number): void {
  plate(k, q, out, c, 0.32, seed);
}

/** Red-oxide patch plates riveted over the iron. */
function patches(k: Kit, list: readonly [number, number, number, number, number][]): void {
  for (const [x, y, z, w, h] of list) {
    k.add(k.block(x, y, z, x + w, y + 0.04, z + h, 0.01), M.patch);
    for (const [px, pz] of [[x + 0.08, z + 0.08], [x + w - 0.08, z + 0.08], [x + 0.08, z + h - 0.08], [x + w - 0.08, z + h - 0.08]] as const) k.add(k.ball(px, y + 0.045, pz, 0.03), C.hullDark);
  }
}

function carriage(k: Kit, ramp: Edge | null): void {
  const { belly, floor0, ceil0, t1 } = Z;
  // The belly: a plated keel a little inside the outline, and the floor slab.
  k.add(k.hullOf([[X0 + 0.5, YN + 0.5, belly - 0.35], [X1 - 0.5, YN + 0.5, belly - 0.35], [X1 - 0.5, YS - 0.5, belly - 0.35], [X0 + 0.5, YS - 0.5, belly - 0.35], [X0, YN, belly + 0.05], [X1, YN, belly + 0.05], [X1, YS, belly + 0.05], [X0, YS, belly + 0.05]]), C.hullDark);
  k.add(k.block(X0, YN, belly, X1, YS, floor0), C.seam);
  // The core behind the rooms, and the furnace's deeper room.
  k.add(k.block(X0, YN, floor0, 10, 7, ceil0), C.seam);
  k.add(k.block(14, YN, floor0, X1, 7, ceil0), C.seam);
  k.add(k.block(10, YN, floor0, 14, 4.5, ceil0), C.seam);
  // The walls between the rooms and at the ends, plated on their faces.
  const walls: [number, number, number][] = [
    [X0, 4.4, 7],
    [9.4, 10, 7],
    [14, 14.4, 7],
    [18.4, 18.8, 7],
    [21.6, X1, 7],
  ];
  for (const [i, [a, b, yb]] of walls.entries()) {
    const door = (ramp === "west" && i === 0) || (ramp === "east" && i === walls.length - 1);
    if (door) {
      k.add(k.block(a, yb, 3.6, b, YS, ceil0), C.bulkhead);
      k.add(k.block(a, yb, floor0, b, 7.2, 3.6), C.bulkhead);
    } else k.add(k.block(a, yb, floor0, b, YS, ceil0), C.bulkhead);
    plated(k, [[a, YS, floor0], [b, YS, floor0], [b, YS, ceil0], [a, YS, ceil0]], [0, 1, 0], C.hull, 0.5, 40 + i);
  }
  // The sill under the cut, and the slab over it with its red strake.
  plated(k, [[X0, YS, belly], [X1, YS, belly], [X1, YS, floor0], [X0, YS, floor0]], [0, 1, 0], C.hull, 0.25, 3);
  k.add(k.block(X0, YN, ceil0, X1, YS, t1 - 0.04), C.seam);
  k.add(k.block(X0 - 0.03, YS - 0.02, ceil0 - 0.02, X1 + 0.03, YS + 0.05, t1 - 0.02), C.strake);
  for (let x = X0 + 0.4; x < X1; x += 0.6) k.add(k.ball(x, YS + 0.06, (ceil0 + t1) / 2 - 0.01, 0.03), C.hullDark);
  // Plate on the ends and the back, and the hip housings on them.
  plated(k, [[X0, YN, belly], [X0, YS, belly], [X0, YS, t1], [X0, YN, t1]], [-1, 0, 0], C.hull, 0.56, 5);
  plated(k, [[X1, YS, belly], [X1, YN, belly], [X1, YN, t1], [X1, YS, t1]], [1, 0, 0], C.hull, 0.56, 6);
  plated(k, [[X1, YN, belly], [X0, YN, belly], [X0, YN, t1], [X1, YN, t1]], [0, -1, 0], C.hull, 0.56, 7);
  patches(k, [
    [X0 + 0.4, YS, belly + 0.02, 0.9, 0.2],
    [16.2, YS, belly + 0.02, 1.2, 0.2],
  ]);
  // A ladder of rungs and a lamp at each front corner.
  for (const x of [X0 + 0.2, X1 - 0.2]) {
    k.add(k.block(x - 0.04, YS - 0.04, t1, x + 0.04, YS + 0.04, t1 + 1.2), C.hullDark);
    k.add(k.block(x - 0.12, YS - 0.12, t1 + 1.2, x + 0.12, YS + 0.12, t1 + 1.48, 0.02), C.brass);
    k.addGlow(k.block(x - 0.08, YS + 0.12, t1 + 1.24, x + 0.08, YS + 0.13, t1 + 1.44), GLOW.lamp);
  }
}

function rooms(k: Kit): void {
  const { floor0, ceil0, t1, ceil1, t2, ceil2 } = Z;
  const bottom: [Kind, number, number, number][] = [
    ["forge", 4.4, 9.4, 7],
    ["furnace", 10, 14, 4.5],
    ["vault", 14.4, 18.4, 6.6],
    ["stores", 18.8, 21.6, 7],
  ];
  for (const [kind, a, b, yb] of bottom) {
    const r = new Room(k, a, b, yb, YS, floor0, ceil0);
    shell(r, kind === "furnace" ? C.bulkhead : C.roomWood);
    fill(r, kind);
    r.done();
  }
  // The second row, under the second terrace: sooty brick walls between plated ends.
  const mid: [Kind, number, number][] = [
    ["bunks", 4.4, 9.6],
    ["galley", 10, 14],
    ["workshop", 14.4, 17.6],
  ];
  for (const [kind, a, b] of mid) {
    const r = new Room(k, a, b, 4, 7, t1, ceil1);
    shell(r);
    fill(r, kind);
    r.done();
  }
  for (const [a, b] of [[X0, 4.4], [9.6, 10], [14, 14.4], [17.6, 18]] as const) {
    k.add(k.block(a, 4, t1, b, 7, ceil1), M.brickSoot);
    bricked(k, [[a, 7, t1], [b, 7, t1], [b, 7, ceil1], [a, 7, ceil1]], [0, 1, 0], M.brickSoot, Math.round(a * 3));
  }
  k.add(k.block(X0, 4, ceil1, 18, 7, t2 - 0.04), C.darkWood);
  k.add(k.block(X0 - 0.02, 6.94, ceil1 - 0.04, 18.02, 7.04, t2 - 0.02), C.timber);
  // The third row, under the top terrace: plaster and timber, the helm, and the flue's bay.
  const r3 = new Room(k, 4.4, 9.6, 1, 4, t2, ceil2);
  shell(r3, C.roomWood);
  fill(r3, "chart");
  r3.done();
  for (const [a, b] of [[X0, 4.4], [9.6, 10], [13.6, 14]] as const) {
    k.add(k.block(a, 1, t2, b, 4, ceil2), M.plasterOld);
    k.add(k.block(a, 3.97, t2, a + 0.08, 4.02, ceil2), C.timber);
    k.add(k.block(b - 0.08, 3.97, t2, b, 4.02, ceil2), C.timber);
  }
  // The flue's bay: plank floor round the flue, a lit hatch and a ladder up its face.
  const bay = new Room(k, 10, 13.6, 0.8, 4, t2, ceil2);
  for (let y = bay.yb, j = 0; y < 3.98; y += 0.32, j++) bay.box(10, y + 0.015, t2 - 0.04, 13.6, Math.min(4, y + 0.31), t2, C.roomFloor, 0.84 + hash2(j, 3, 4) * 0.26, 0);
  bay.box(10, 0.72, t2, 13.6, 0.8, ceil2, C.bulkhead, 1, 0);
  bay.lamp(FX, 3.6, t2 + 0.6, FIRE, 3.2);
  bay.done();
  k.add(k.block(X0, 1, ceil2, 14, 4, Z.t3 - 0.04), C.darkWood);
  k.add(k.block(X0 - 0.02, 3.94, ceil2 - 0.04, 14.02, 4.04, Z.t3 - 0.02), M.bare);
}

/** The core of the pile behind the rooms, and its outside walls by age. */
function core(k: Kit): void {
  const { t1, t2, t3 } = Z;
  // Second level: x 4 to 18, y -2 to 4, sooty brick and plate.
  k.add(k.block(X0, YN, t1, 18, 4, t2), M.brickSoot);
  bricked(k, [[X0, YN, t1], [X0, 4, t1], [X0, 4, t2], [X0, YN, t2]], [-1, 0, 0], M.brickSoot, 11);
  bricked(k, [[X0, 4, t1], [X0, 7, t1], [X0, 7, t2], [X0, 4, t2]], [-1, 0, 0], M.brickSoot, 12);
  bricked(k, [[18, 7, t1], [18, YN, t1], [18, YN, t2], [18, 7, t2]], [1, 0, 0], M.brick, 13);
  bricked(k, [[18, YN, t1], [X0, YN, t1], [X0, YN, t2], [18, YN, t2]], [0, -1, 0], M.brickSoot, 14);
  k.add(k.block(X0, YN, t2 - 0.12, 18, 4, t2 - 0.04), C.darkWood);
  // Third level: x 4 to 14, y -2 to 1, plaster over timber.
  k.add(k.block(X0, YN, t2, 14, 1, t3 - 0.04), M.plaster);
  k.add(k.block(X0 - 0.03, YN - 0.03, t2, X0 + 0.05, 4.03, t2 + 0.14), C.timber);
  for (const y of [-1.2, 0.4, 2.2, 3.9]) k.add(k.block(X0 - 0.03, y, t2, X0 + 0.02, y + 0.1, t3 - 0.04), C.timber);
  for (const y of [-1.5, 0.6]) k.add(k.block(13.98, y, t2, 14.04, y + 0.1, t3 - 0.04), C.timber);
  k.add(k.block(X0 - 0.03, YN - 0.03, t3 - 0.2, 14.03, 4.03, t3 - 0.04), C.timber);
  for (const x of [5.5, 8.2, 11.4]) k.add(k.block(x, YN - 0.03, t2, x + 0.1, YN + 0.02, t3 - 0.04), C.timber);
}

/** The terraces' open planking, their rails, and the shoulders on the east. */
function terraces(k: Kit): void {
  const { t1, t2, t3 } = Z;
  planks(k, X0, 7, X1, YS, t1, 21);
  planks(k, 18, YN, X1, 7, t1, 22);
  planks(k, X0, 4, 18, 7, t2, 23);
  planks(k, 14, YN, 18, 4, t2, 24);
  planks(k, X0, 1, 14, 4, t3, 25, M.bare);
  planks(k, X0, YN, 14, 1, t3, 26, M.bare);
  rail(k, X0, X1, YS, t1, false);
  rail(k, X0, 18, 7, t2, true);
  rail(k, X0, 10.3, 4, t3, true);
  // Rails down the open east edges.
  for (const [x, y0, y1, z] of [[X1, YN, YS, t1], [18, YN, 7, t2], [14, 1, 4, t3]] as const) {
    for (let y = y0 + 0.3; y < y1; y += 1.0) k.add(k.block(x - 0.1, y - 0.035, z, x - 0.03, y + 0.035, z + 0.55), C.timber);
    k.add(k.block(x - 0.11, y0 + 0.1, z + 0.52, x - 0.03, y1 - 0.1, z + 0.59), C.timber);
  }
}

// ---------------------------------------------------------------------------
// The lamp: the flue, the gallery, the lantern.

function lamp(k: Kit): void {
  const { gallery, cap } = Z;
  const top = gallery - 0.5;
  const r = (z: number): number => 1.75 - ((z - Z.floor0) / (top - Z.floor0)) * 0.5;
  sunLift(k.add(k.drum(FX, FY, Z.floor0, top, r(Z.floor0), r(top), 32), C.hull), IRON_LIFT);
  // Plate seams and brass bands up it.
  for (let z = Z.t2 + 0.3; z < top - 0.3; z += 0.62) k.add(k.drum(FX, FY, z, z + 0.035, r(z) + 0.02, r(z) + 0.02, 32), C.seam);
  for (const z of [8.9, 11.4, 13.2]) k.add(k.drum(FX, FY, z, z + 0.16, r(z) + 0.05, r(z + 0.16) + 0.05, 32), C.brass);
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2 + 0.13;
    const z0 = Z.t2;
    k.add(beam(k.P(FX + Math.cos(t) * (r(z0) + 0.02), FY + Math.sin(t) * (r(z0) + 0.02), z0), k.P(FX + Math.cos(t) * (r(top) + 0.02), FY + Math.sin(t) * (r(top) + 0.02), top), new THREE.Vector3(-Math.sin(t), 0, Math.cos(t)), 0.05, 0.03, 0.05, 0.03, 0.01), C.hullDark);
  }
  // A lit hatch on its face in the bay, and one above the top terrace.
  for (const z of [8.3, 11.6]) {
    const fy = FY + r(z);
    k.add(k.block(FX - 0.35, fy - 0.15, z, FX + 0.35, fy + 0.05, z + 0.6, 0.02), C.brassDark);
    k.addGlow(k.block(FX - 0.24, fy + 0.05, z + 0.1, FX + 0.24, fy + 0.07, z + 0.5), GLOW.furnace);
  }
  // A patch plate or two.
  for (const [a, z] of [[1.7, 9.6], [1.2, 12.3]] as const) {
    const px = FX + Math.cos(a) * (r(z) + 0.03);
    const py = FY + Math.sin(a) * (r(z) + 0.03);
    k.add(k.block(px - 0.35, py - 0.04, z, px + 0.35, py + 0.04, z + 0.42, 0.01), M.patch);
  }
  // The head under the gallery: a flared collar with three smoking vents.
  k.add(k.drum(FX, FY, top, top + 0.4, r(top), 1.75, 32), C.soot);
  for (const a of [0.5, 2.6, 4.4]) {
    const vx = FX + Math.cos(a) * 1.6;
    const vy = FY + Math.sin(a) * 1.6;
    k.add(k.drum(vx, vy, top - 0.1, top + 0.35, 0.22, 0.25, 14), C.soot);
  }
  // The gallery: its deck on brackets, its rail, brass on its rim.
  const gr = 2.4;
  k.add(k.drum(FX, FY, gallery - 0.12, gallery, gr, gr, 40), C.towerBand);
  k.add(k.drum(FX, FY, gallery - 0.2, gallery - 0.12, gr - 0.05, gr, 40), C.brassDark);
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * Math.PI * 2 + 0.2;
    k.add(beam(k.P(FX + Math.cos(t) * r(13.6), FY + Math.sin(t) * r(13.6), 13.6), k.P(FX + Math.cos(t) * (gr - 0.2), FY + Math.sin(t) * (gr - 0.2), gallery - 0.15), new THREE.Vector3(-Math.sin(t), 0, Math.cos(t)), 0.1, 0.14, 0.08, 0.12, 0.02), C.hullDark);
  }
  for (let a = 0; a < 20; a++) {
    const t = (a / 20) * Math.PI * 2;
    const px = FX + Math.cos(t) * (gr - 0.08);
    const py = FY + Math.sin(t) * (gr - 0.08);
    k.add(k.block(px - 0.025, py - 0.025, gallery, px + 0.025, py + 0.025, gallery + 0.48), C.hullDark);
  }
  const ring = new THREE.TorusGeometry(gr - 0.08, 0.04, 6, 48);
  ring.rotateX(Math.PI / 2);
  const rp = k.P(FX, FY, gallery + 0.48);
  ring.translate(rp.x, rp.y, rp.z);
  k.add(ring, C.brass);
  // The lantern, three across: a brass foot, the lit glazing behind its bars, the brass cap.
  const lr = 1.5;
  k.add(k.drum(FX, FY, gallery, gallery + 0.35, lr + 0.1, lr, 32), C.brassDark);
  k.addGlow(k.drum(FX, FY, gallery + 0.35, 16.95, lr - 0.08, lr - 0.08, 32), GLOW.lantern);
  k.addGlow(k.ball(FX, FY + 0.3, 16.0, 0.7), new THREE.Color("#ffd27a").multiplyScalar(0.95));
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2;
    const px = FX + Math.cos(t) * (lr - 0.05);
    const py = FY + Math.sin(t) * (lr - 0.05);
    k.add(k.block(px - 0.045, py - 0.045, gallery + 0.35, px + 0.045, py + 0.045, 16.95), C.brassDark);
  }
  k.add(k.drum(FX, FY, 15.95, 16.02, lr - 0.02, lr - 0.02, 32), C.brassDark);
  k.add(k.drum(FX, FY, 16.95, 17.1, lr + 0.12, lr + 0.12, 32), C.brass);
  k.add(k.ball(FX, FY, 17.1, lr + 0.02, 1, 1, 0.55), C.brass);
  k.add(k.drum(FX, FY, cap - 0.25, cap - 0.05, 0.22, 0.16, 16), C.brassDark);
  k.add(k.ball(FX, FY, cap, 0.13), C.brass);
  // The mast over the cap, thinner than a tile, to 19.6, and stays down to the roofs.
  k.add(pipe(k.P(FX, FY, cap), k.P(FX, FY, 19.6), 0.05, 0.03, 8), C.hullDark);
  for (const [x, y, z] of [[6.0, -0.5, 13.2], [15.8, -0.5, 11.5], [9.4, -1.2, 12.9]] as const) k.add(pipe(k.P(FX, FY, 19.2), k.P(x, y, z), 0.015, 0.015, 4), C.rope);
  k.lights.push(k.P(FX, FY + 2.2, 16));
}

// ---------------------------------------------------------------------------
// The town: houses, sheds, a tank, a derrick, stairs, ladders, balconies and awnings.

function ladder(k: Kit, x: number, y: number, z0: number, z1: number, out = 0.12): void {
  for (const dx of [-0.22, 0.22]) k.add(k.block(x + dx - 0.035, y, z0, x + dx + 0.035, y + out, z1), C.timber);
  for (let z = z0 + 0.25; z < z1 - 0.05; z += 0.3) k.add(k.block(x - 0.22, y + out * 0.3, z, x + 0.22, y + out, z + 0.04), M.bare);
}

/** A stair from (x, ya, za) to (x, yb, zb), w wide, stringers and treads. */
function stair(k: Kit, x0: number, x1: number, ya: number, za: number, yb: number, zb: number): void {
  const n = Math.round(Math.abs(zb - za) / 0.3);
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const y0 = ya + (yb - ya) * t0;
    const y1 = ya + (yb - ya) * t1;
    const z = za + (zb - za) * t1;
    shade(k.add(k.block(x0 + 0.05, Math.min(y0, y1), z - 0.06, x1 - 0.05, Math.max(y0, y1), z, 0.01), C.plank), 0.85 + (i % 2) * 0.12);
  }
  const s = new THREE.Vector3(1, 0, 0);
  for (const x of [x0 + 0.04, x1 - 0.04]) {
    k.add(beam(k.P(x, ya, za - 0.1), k.P(x, yb, zb - 0.1), s, 0.08, 0.22, 0.08, 0.22, 0.02), C.timber);
    k.add(beam(k.P(x, ya, za + 0.75), k.P(x, yb, zb + 0.75), s, 0.05, 0.05, 0.05, 0.05, 0.01), C.timber);
    for (const t of [0.15, 0.5, 0.85]) {
      const y = ya + (yb - ya) * t;
      const z = za + (zb - za) * t;
      k.add(k.block(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + 0.75), C.timber);
    }
  }
}

function balcony(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, seed: number, wall: { dir: "s" | "w"; at: number }): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, (hash2(seed, 1, 9) - 0.5) * 0.08);
  for (let y = y0; y < y1 - 0.05; y += 0.34) p.box(x0, y + 0.02, z - 0.06, x1, Math.min(y1, y + 0.32), z, M.bare, 0.85 + hash2(seed, Math.round(y * 9), 3) * 0.25, 0);
  p.box(x0, y0, z - 0.2, x1, y1, z - 0.06, C.darkWood);
  const posts: [number, number][] = [];
  if (wall.dir === "s") for (let x = x0 + 0.05; x <= x1; x += 0.45) posts.push([x, y1 - 0.05]);
  else for (let y = y0 + 0.05; y <= y1; y += 0.45) posts.push([x0 + 0.05, y]);
  for (const [x, y] of posts) p.box(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + 0.5, C.timber, 1, 0);
  if (wall.dir === "s") p.box(x0, y1 - 0.08, z + 0.47, x1, y1, z + 0.53, C.timber, 1, 0);
  else p.box(x0, y0, z + 0.47, x0 + 0.08, y1, z + 0.53, C.timber, 1, 0);
  // Struts back to the wall.
  if (wall.dir === "w") for (const y of [y0 + 0.2, y1 - 0.2]) p.add(beam(k.P(x0 + 0.15, y, z - 0.2), k.P(wall.at, y, z - 1.1), new THREE.Vector3(0, 0, 1), 0.1, 0.1, 0.1, 0.1, 0.02), C.timber);
  else for (const x of [x0 + 0.2, x1 - 0.2]) p.add(beam(k.P(x, y1 - 0.15, z - 0.2), k.P(x, wall.at, z - 1.1), new THREE.Vector3(1, 0, 0), 0.1, 0.1, 0.1, 0.1, 0.02), C.timber);
  p.done();
}

/** A canvas awning on two poles, sloping from a wall out toward the viewer. */
function awning(k: Kit, x0: number, x1: number, y: number, z: number, out: number, drop: number, cloth: THREE.Color, stripe?: THREE.Color): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.5));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = stripe && i % 2 ? stripe : cloth;
    k.add(k.hullOf([[a, y, z], [b, y, z], [a, y + out, z - drop], [b, y + out, z - drop], [a, y, z - 0.04], [b, y, z - 0.04], [a, y + out, z - drop - 0.04], [b, y + out, z - drop - 0.04]]), c);
    // A scalloped valance.
    k.add(k.hullOf([[a + 0.03, y + out, z - drop], [b - 0.03, y + out, z - drop], [(a + b) / 2, y + out + 0.01, z - drop - 0.22], [a + 0.03, y + out + 0.03, z - drop], [b - 0.03, y + out + 0.03, z - drop]]), c);
  }
  for (const x of [x0 + 0.05, x1 - 0.05]) k.add(pipe(k.P(x, y + out, z - drop), k.P(x, y + out - 0.05, z - drop - 1.2), 0.03, 0.03, 6), C.timber);
}

/** An open-fronted workshop: back wall, posts, a shed roof, a bench and a lamp. */
function workshop(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, h: number, seed: number): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, (hash2(seed, 2, 5) - 0.5) * 0.1);
  p.box(x0, y0, z, x1, y0 + 0.12, z + h + 0.4, M.bare ?? M.bare);
  for (const x of [x0, x1 - 0.12]) p.box(x, y0, z, x + 0.12, y1, z + h, C.timber);
  p.box(x0, y1 - 0.12, z, x0 + 0.12, y1, z + h, C.timber);
  p.box(x1 - 0.12, y1 - 0.12, z, x1, y1, z + h, C.timber);
  p.box(x0, y1 - 0.14, z + h - 0.14, x1, y1, z + h, C.timber);
  for (let y = y0; y < y1; y += 0.4) p.box(x0 + 0.02, y, z + h + 0.4 - ((y - y0) / (y1 - y0)) * 0.5, x1 - 0.02, y + 0.38, z + h + 0.46 - ((y - y0) / (y1 - y0)) * 0.5, M.shingle, 0.85 + hash2(seed, Math.round(y * 5), 1) * 0.3, 0);
  p.box(x0 + 0.3, y0 + 0.12, z + 0.55, x1 - 0.3, y0 + 0.6, z + 0.62, C.darkWood);
  for (const x of [x0 + 0.35, x1 - 0.4]) p.box(x, y0 + 0.15, z, x + 0.05, y0 + 0.55, z + 0.55, C.darkWood);
  for (let j = 0; j < 4; j++) p.box(x0 + 0.4 + j * 0.3, y0 + 0.2, z + 0.62, x0 + 0.6 + j * 0.3, y0 + 0.4, z + 0.62 + 0.1 + hash2(seed, j, 4) * 0.2, j % 2 ? C.steel : C.plank);
  p.box(x0 + 0.4, y0 + 0.12, z + 1.05, x1 - 0.4, y0 + 0.16, z + 1.4, C.plank, 0.9);
  p.glow(k.ball((x0 + x1) / 2, y1 - 0.4, z + h - 0.3, 0.08), GLOW.lamp);
  p.done();
}

/** A tank on a ring of posts, iron with bands, a cone cap and its pipe. */
function tank(k: Kit, x: number, y: number, z: number, r: number, h: number): void {
  for (let a = 0; a < 6; a++) {
    const t = (a / 6) * Math.PI * 2;
    k.add(k.block(x + Math.cos(t) * r * 0.8 - 0.06, y + Math.sin(t) * r * 0.8 - 0.06, z, x + Math.cos(t) * r * 0.8 + 0.06, y + Math.sin(t) * r * 0.8 + 0.06, z + 0.6), C.timber);
  }
  k.add(k.drum(x, y, z + 0.6, z + 0.7, r + 0.05, r + 0.05, 24), C.darkWood);
  sunLift(k.add(k.drum(x, y, z + 0.7, z + 0.7 + h, r, r, 28), C.hull), IRON_LIFT);
  for (let zz = z + 1.0; zz < z + 0.7 + h - 0.1; zz += 0.5) k.add(k.drum(x, y, zz, zz + 0.05, r + 0.02, r + 0.02, 28), C.seam);
  k.add(k.drum(x, y, z + 0.7 + h - 0.12, z + 0.7 + h, r + 0.06, r + 0.06, 28), C.brassDark);
  k.add(k.drum(x, y, z + 0.7 + h, z + 0.7 + h + r * 0.55, r + 0.05, 0.1, 24), C.hullDark);
  k.add(pipe(k.P(x - r * 0.7, y + r * 0.7, z + 0.9), k.P(x - r * 0.7, y + r * 0.7, z), 0.06, 0.06, 8), C.brassDark);
}

/** The derrick on the second terrace's shoulder: a tapering lattice with a jib out east. */
function derrick(k: Kit, x: number, y: number, z0: number, z1: number): void {
  const b = 0.65;
  const t = 0.22;
  const legs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (sx: number, sy: number, f: number): V => k.P(x + sx * (b + (t - b) * f), y + sy * (b + (t - b) * f), z0 + (z1 - z0) * f);
  const s = new THREE.Vector3(0, 0, 1);
  for (const [sx, sy] of legs) k.add(beam(at(sx, sy, 0), at(sx, sy, 1), s, 0.09, 0.09, 0.06, 0.06, 0.01), C.crane);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const f0 = i / n;
    const f1 = (i + 1) / n;
    for (let j = 0; j < 4; j++) {
      const [ax, ay] = legs[j] as [number, number];
      const [bx, by] = legs[(j + 1) % 4] as [number, number];
      k.add(beam(at(ax, ay, f1), at(bx, by, f1), new THREE.Vector3(0, 1, 0), 0.05, 0.05, 0.05, 0.05, 0.005), C.crane);
      k.add(beam(at(ax, ay, f0), at(bx, by, f1), s, 0.035, 0.035, 0.035, 0.035, 0.005), C.crane);
    }
  }
  // The head with its sheave, the jib reaching east past the hull, the line and the winch.
  k.add(k.block(x - 0.3, y - 0.3, z1, x + 0.3, y + 0.3, z1 + 0.18), C.hullDark);
  const g = new THREE.TorusGeometry(0.22, 0.05, 8, 16);
  const gp = k.P(x, y + 0.32, z1 + 0.35);
  g.translate(gp.x, gp.y, gp.z);
  k.add(g, C.brass);
  const root = k.P(x + 0.2, y, z1 - 0.8);
  const tip = k.P(X1 + 1.8, y + 0.5, z1 + 0.6);
  const root2 = k.P(x + 0.2, y, z1 - 0.2);
  k.add(beam(root, tip, s, 0.1, 0.12, 0.06, 0.07, 0.01), C.crane);
  k.add(beam(root2, tip, s, 0.08, 0.08, 0.05, 0.05, 0.01), C.crane);
  for (let i = 1; i < 7; i++) k.add(beam(root.clone().lerp(tip, i / 7), root2.clone().lerp(tip, (i + 1) / 7), s, 0.03, 0.03, 0.03, 0.03, 0.005), C.crane);
  k.add(pipe(k.P(x, y, z1 + 0.2), tip, 0.015, 0.015, 4), C.hullDark);
  const hookAt = k.P(X1 + 1.8, y + 0.5, Z.t1 + 1.6);
  k.add(pipe(tip, hookAt, 0.015, 0.015, 4), C.hullDark);
  const hk = new THREE.TorusGeometry(0.1, 0.03, 6, 12, Math.PI * 1.3);
  hk.translate(hookAt.x, hookAt.y - 0.12, hookAt.z);
  k.add(hk, C.hullDark);
  k.add(k.drum(x - 0.2, y + 0.9, z0, z0 + 0.5, 0.35, 0.35, 18), C.hullDark);
  k.add(k.block(x - 0.75, y + 0.6, z0, x + 0.35, y + 1.2, z0 + 0.2), C.darkWood);
}

/** A stovepipe with a cap, from a roof up. */
function stovepipe(k: Kit, x: number, y: number, z0: number, z1: number): void {
  k.add(k.drum(x, y, z0, z1, 0.09, 0.08, 10), C.soot);
  k.add(k.drum(x, y, z1, z1 + 0.06, 0.16, 0.16, 10), C.soot);
  k.add(k.drum(x, y, z1 + 0.14, z1 + 0.18, 0.18, 0.04, 10), C.soot);
}

/** A washing line between two points, with cloths on it. */
function washing(k: Kit, a: P3, b: P3, seed: number): void {
  k.add(pipe(k.P(...a), k.P(...b), 0.012, 0.012, 4), C.rope);
  const n = 5;
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const sag = Math.sin(f * Math.PI) * 0.2;
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const z = a[2] + (b[2] - a[2]) * f - sag;
    const w = 0.18 + hash2(seed, i, 2) * 0.12;
    const h = 0.28 + hash2(seed, i, 3) * 0.2;
    k.add(k.block(x - w, y - 0.01, z - h, x + w, y + 0.01, z), C.cloth[(seed + i) % C.cloth.length] as THREE.Color);
  }
}

function town(k: Kit): void {
  const { t1, t2, t3 } = Z;
  // The top terrace's back row: three houses and a shed behind the flue.
  house(k, { x0: 4.1, y0: YN + 0.1, x1: 6.5, y1: 0.9, z: t3, storeys: [1.25, 1.0], walls: [M.plaster, M.timber], roof: M.roofRed, kind: "gable", rise: 0.65, yaw: 0.05, chimney: true, timber: true, jetty: 0.25 }, 1);
  house(k, { x0: 6.7, y0: YN + 0.3, x1: 8.7, y1: 0.7, z: t3, storeys: [1.7], walls: [M.timber], roof: M.roofTeal, kind: "ridge", rise: 0.9, yaw: -0.06, timber: true }, 2);
  house(k, { x0: 8.85, y0: YN + 0.1, x1: 10.35, y1: 0.4, z: t3, storeys: [1.2, 0.9], walls: [M.plasterOld, M.bare], roof: M.roofGold, kind: "hip", rise: 0.7, yaw: 0.04, chimney: true }, 3);
  house(k, { x0: 10.9, y0: YN + 0.05, x1: 13.7, y1: -0.65, z: t3, storeys: [1.6], walls: [M.bare], roof: M.shingle, kind: "shed", rise: 0.9, high: "n", yaw: -0.03, door: false }, 4);
  // Off the north face, high: a house on brackets.
  house(k, { x0: 5.0, y0: -3.5, x1: 7.6, y1: YN + 0.05, z: 9.0, storeys: [1.5], walls: [M.timber], roof: M.roofRed, kind: "ridge", rise: 0.8, yaw: 0.03, bracket: { dir: "n", wall: YN, drop: 1.3 }, door: false }, 5);
  house(k, { x0: 9.6, y0: -3.4, x1: 12.3, y1: YN + 0.05, z: 5.4, storeys: [1.6], walls: [M.brick], roof: M.shingle, kind: "shed", rise: 0.5, high: "s", yaw: -0.04, bracket: { dir: "n", wall: YN, drop: 1.0 }, door: false }, 6);
  // Off the west face: one hung on the third level, one on the second, stacked like boxes.
  house(k, { x0: 2.3, y0: -1.4, x1: 4.05, y1: 0.9, z: t3, storeys: [1.45], walls: [M.bare], roof: M.roofTeal, kind: "gable", rise: 0.7, yaw: -0.05, timber: true, bracket: { dir: "w", wall: X0, drop: 1.2 }, door: false }, 7);
  house(k, { x0: 2.5, y0: -1.1, x1: 4.05, y1: 1.2, z: 8.1, storeys: [1.6], walls: [M.plasterOld], roof: M.shingle, kind: "shed", rise: 0.4, high: "e", yaw: 0.04, bracket: { dir: "w", wall: X0, drop: 1.4 }, door: false }, 8);
  house(k, { x0: 2.6, y0: 3.4, x1: 4.05, y1: 6.2, z: 5.0, storeys: [1.7], walls: [M.brick], roof: M.roofRed, kind: "shed", rise: 0.55, high: "e", yaw: -0.04, bracket: { dir: "w", wall: X0, drop: 1.3 }, door: false }, 9);
  // The second terrace's shoulder: a house, an open workshop, the derrick.
  house(k, { x0: 14.5, y0: YN + 0.15, x1: 16.8, y1: 0.7, z: t2, storeys: [1.45, 1.0], walls: [M.brick, M.plaster], roof: M.roofRed, kind: "ridge", rise: 0.85, yaw: -0.06, chimney: true, timber: true }, 10);
  workshop(k, 14.4, 1.3, 17.7, 3.85, t2, 1.7, 11);
  // Built later, on posts over the shoulder house's roof and out from the top terrace's east end.
  house(k, { x0: 13.7, y0: -1.75, x1: 15.9, y1: 0.35, z: 11.05, storeys: [1.3], walls: [M.bare], roof: M.roofGold, kind: "gable", rise: 0.6, yaw: 0.06, timber: true, bracket: { dir: "e", wall: 14, drop: 0.5 }, door: false }, 16);
  for (const [x, y] of [[15.75, -1.6], [15.75, 0.2]] as const) k.add(k.block(x - 0.06, y - 0.06, t2 + 2.45, x + 0.06, y + 0.06, 11.0), C.timber);
  // Portholes along the carriage's ends.
  for (const [x, s] of [[X0, -1], [X1, 1]] as const)
    for (const y of [-0.6, 2.4, 5.4]) {
      if (s < 0 && y > 5) continue;
      k.add(pipe(k.P(x, y, 3.0), k.P(x + s * 0.08, y, 3.0), 0.32, 0.32, 18), C.brassDark);
      k.add(pipe(k.P(x, y, 3.0), k.P(x + s * 0.1, y, 3.0), 0.22, 0.22, 18), C.glass);
    }
  // Barred windows in the second level's west brick.
  for (const y of [-1.5, 1.8]) {
    k.add(k.block(X0 - 0.04, y, 5.6, X0, y + 0.6, 6.4), C.glass);
    k.add(k.block(X0 - 0.06, y - 0.06, 5.54, X0, y + 0.66, 5.6), M.plasterOld);
    for (const yy of [y + 0.15, y + 0.3, y + 0.45]) k.add(k.block(X0 - 0.07, yy - 0.015, 5.6, X0 - 0.04, yy + 0.015, 6.4), C.hullDark);
  }
  // The first terrace's shoulder: a two-material house, a lean-to, a tank, the stair up.
  house(k, { x0: 18.5, y0: YN + 0.1, x1: 21.6, y1: 1.4, z: t1, storeys: [1.5, 1.2], walls: [M.brickSoot, M.timber], roof: M.roofTeal, kind: "gable", rise: 0.85, yaw: 0.05, chimney: true, timber: true, jetty: 0.3 }, 12);
  house(k, { x0: 18.05, y0: 4.1, x1: 19.5, y1: 6.5, z: t1, storeys: [1.9], walls: [M.timber], roof: M.roofGold, kind: "shed", rise: 0.6, high: "w", yaw: 0.0 }, 13);
  tank(k, 21.0, 4.6, t1, 0.75, 1.3);
  stair(k, 19.7, 20.5, 6.9, t1, 2.9, t2);
  k.add(k.block(18, 2.1, t2 - 0.12, 20.5, 2.95, t2, 0.01), C.plank);
  for (const [x, y] of [[20.4, 2.2], [20.4, 2.85]] as const) k.add(k.block(x - 0.05, y - 0.05, t1, x + 0.05, y + 0.05, t2), C.timber);
  // Ladders between the terraces, on the walls between rooms.
  ladder(k, 9.8, 7.0, t1, t2 + 0.5);
  ladder(k, 9.8, 4.0, t2, t3 + 0.5);
  ladder(k, 13.8, 4.0, t2, t3 + 0.5);
  // Balconies: off the west end of the top terrace, and off the top house's upper floor.
  balcony(k, 2.7, 1.25, 4.0, 3.9, t3, 14, { dir: "w", at: X0 });
  balcony(k, 4.4, 1.15, 6.1, 1.75, t3 + 1.25, 15, { dir: "s", at: 0.9 });
  // Awnings over the shoulder's lean-to and the workshop.
  awning(k, 18.1, 19.5, 6.5, t1 + 1.75, 0.8, 0.35, M.canvas, M.roofRed);
  awning(k, 14.5, 17.6, 3.85, t2 + 1.65, 0.7, 0.3, M.canvas, M.roofTeal);
  // Stovepipes, the washing, crates and barrels.
  stovepipe(k, 7.4, -0.3, t3 + 2.2, t3 + 2.9);
  stovepipe(k, 13.1, -1.3, t3 + 1.9, t3 + 2.6);
  stovepipe(k, 3.4, 0.0, t3 + 1.7, t3 + 2.4);
  stovepipe(k, 19.0, 5.3, t1 + 2.2, t1 + 2.9);
  washing(k, [6.6, 0.95, t3 + 1.45], [8.9, 0.6, t3 + 1.3], 3);
  washing(k, [18.1, 1.6, t1 + 2.6], [21.5, 2.2, t1 + 1.9], 6);
  for (const [i, [x, y, z]] of ([[21.1, 6.2, t1], [21.5, 6.5, t1], [20.8, 6.6, t1], [17.2, 0.9, t2], [16.9, 1.15, t2], [13.3, -0.5, t3]] as const).entries()) {
    if (i % 2) {
      k.add(k.drum(x, y, z, z + 0.46, 0.2, 0.2, 14), C.darkWood);
      k.add(k.drum(x, y, z + 0.1, z + 0.14, 0.215, 0.215, 14), C.hullDark);
    } else {
      const h = 0.2 + hash2(i, 3, 1) * 0.1;
      shade(k.add(k.block(x - h, y - h, z, x + h, y + h, z + h * 2, 0.03), C.plank), 1.05);
    }
  }
  // A pennant pole on the workshop roof and on the top house.
  for (const [x, y, z, c] of [[17.5, 3.6, t2 + 2.4, M.roofTeal], [4.4, -1.6, t3 + 3.1, M.roofRed]] as const) {
    k.add(pipe(k.P(x, y, z), k.P(x, y, z + 1.6), 0.03, 0.025, 6), C.timber);
    k.add(k.hullOf([[x, y, z + 1.55], [x, y, z + 1.15], [x + 0.9, y + 0.05, z + 1.38], [x, y + 0.02, z + 1.55], [x, y + 0.02, z + 1.15]]), c);
  }
}

/** The ramp, three wide, from the bottom floor to the ground on the sim's side. */
function rampOn(k: Kit, side: Edge | null): void {
  const top = rampEnds(side);
  if (!top) return;
  const [a0, a1, b0, b1] = top;
  const s0 = k.P(...a0);
  const s1 = k.P(...a1);
  const e0 = k.P(...b0);
  const e1 = k.P(...b1);
  const down = new THREE.Vector3().subVectors(e0, s0).normalize();
  const across = new THREE.Vector3().subVectors(s1, s0).normalize();
  const lo = new THREE.Vector3(0, -0.12, 0);
  for (const [s, e] of [[s0, e0], [s1, e1]] as const) {
    k.add(beam(s.clone().add(lo), e.clone().add(lo), across, 0.14, 0.3, 0.14, 0.3, 0.03), C.darkWood);
    for (const t of [0.1, 0.5, 0.9]) {
      const p = s.clone().lerp(e, t);
      k.add(beam(p, p.clone().add(new THREE.Vector3(0, 0.75, 0)), across, 0.06, 0.06, 0.05, 0.05, 0.01), C.brassDark);
    }
    k.add(beam(s.clone().lerp(e, 0.1).add(new THREE.Vector3(0, 0.72, 0)), s.clone().lerp(e, 0.9).add(new THREE.Vector3(0, 0.72, 0)), across, 0.04, 0.04, 0.04, 0.04, 0.01), C.rope);
  }
  const treads = 8;
  for (let j = 0; j < treads; j++) {
    const t = (j + 0.45) / treads;
    shade(k.add(beam(s0.clone().lerp(e0, t), s1.clone().lerp(e1, t), down, 0.24, 0.06, 0.24, 0.06, 0.015), C.plank), 0.9 + hash2(j, 1, 3) * 0.2);
  }
}

/** The ramp's top two corners on the bottom floor and its two feet, or null on the north. */
function rampEnds(side: Edge | null): [P3, P3, P3, P3] | null {
  const z = Z.floor0;
  if (side === "south") return [[11.5, YS, z], [14.5, YS, z], [11.5, YS + 2.8, 0], [14.5, YS + 2.8, 0]];
  if (side === "east") return [[X1, 7.0, z], [X1, 10.0, z], [X1 + 2.8, 7.0, 0], [X1 + 2.8, 10.0, 0]];
  if (side === "west") return [[X0, 7.0, z], [X0, 10.0, z], [X0 - 2.8, 7.0, 0], [X0 - 2.8, 10.0, 0]];
  return null;
}

// ---------------------------------------------------------------------------
// The legs.

interface MLeg {
  hip: P3;
  knee: P3;
  ankle: P3;
  foot: readonly [number, number];
  lift: number;
  /** The way the hip's housing faces out of the body. */
  out: readonly [number, number];
  near: boolean;
}

/** The six legs: two on each end and two on the north. `dz` lifts the body; `stride` walks. */
export function legsOf(dz: number, stride: boolean): MLeg[] {
  const base: [P3, [number, number], [number, number], boolean, number, number][] = [
    // hip, foot, out, near, step (tiles east in the stride), lift in the stride
    [[X0, 7.2, 3], [-0.6, 12.8], [-1, 0], true, -0.9, 0],
    [[X0, 0.6, 3], [-1.2, -3.6], [-1, 0], false, 1.2, 1.3],
    [[X1, 7.2, 3], [26.6, 12.8], [1, 0], true, 1.3, 1.4],
    [[X1, 0.6, 3], [27.2, -3.6], [1, 0], false, -0.8, 0],
    [[8.6, YN, 3], [7.0, -6.2], [0, -1], false, 0.7, 0],
    [[17.4, YN, 3], [19.0, -6.2], [0, -1], false, -0.6, 0],
  ];
  return base.map(([hip0, foot0, out, near, step, lift0]) => {
    const hip: P3 = [hip0[0], hip0[1], hip0[2] + dz];
    const foot: [number, number] = stride ? [foot0[0] + step, foot0[1]] : [foot0[0], foot0[1]];
    const lift = stride ? lift0 : 0;
    const hx = foot[0] - hip[0];
    const hy = foot[1] - hip[1];
    const len = Math.hypot(hx, hy);
    const ux = hx / len;
    const uy = hy / len;
    const kneeOut = 3.1;
    const knee: P3 = [hip[0] + ux * kneeOut, hip[1] + uy * kneeOut, 8 + dz * 0.7 + lift * 0.5];
    const ankle: P3 = [foot[0] - ux * 0.25, foot[1] - uy * 0.25, 1.3 + lift];
    return { hip, knee, ankle, foot, lift, out, near };
  });
}

function hub(k: Kit, at: P3, y0: number, out: number, r: number, iron: THREE.Color, brass: THREE.Color): void {
  const [x, , z] = at;
  const y1 = y0 + out;
  sunLift(k.add(pipe(k.P(x, y0, z), k.P(x, y1, z), r, r, 24), iron), IRON_LIFT);
  k.add(pipe(k.P(x, y1, z), k.P(x, y1 + 0.08, z), r * 0.68, r * 0.6, 22), brass);
  k.add(pipe(k.P(x, y1 + 0.08, z), k.P(x, y1 + 0.15, z), r * 0.24, r * 0.2, 14), brass.clone().multiplyScalar(1.25));
}

const EARTH = [col("#433a2c"), col("#5e5240"), col("#6c5e44")] as const;
const PAD = 1.25;

function leg(k: Kit, l: MLeg, i: number, earth: boolean): void {
  const t = l.near ? 1 : 0.8;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const plateIt = (g: THREE.BufferGeometry, c: THREE.Color): void => {
    sunLift(k.add(g, c), IRON_LIFT);
  };
  // Across the leg's plane, turned to the viewer.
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
  // The pad, the post up to the ankle.
  const pad: [number, number, number][] = [];
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * 2 * j) / 6 + 0.25;
    pad.push([l.foot[0] + PAD * Math.cos(a), l.foot[1] + PAD * Math.sin(a), z0 - (z0 > 0 ? 0 : 0.06)]);
    pad.push([l.foot[0] + PAD * 0.82 * Math.cos(a), l.foot[1] + PAD * 0.82 * Math.sin(a), z0 + 0.38]);
  }
  plateIt(k.hullOf(pad), dark);
  plateIt(k.drum(l.foot[0], l.foot[1], z0 + 0.38, z0 + 0.5, 0.55, 0.46, 18), iron);
  plateIt(beam(foot.clone().setY(z0 + 0.48), ankle, s, 0.6, 0.6, 0.55, 0.55, 0.08), dark);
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
  // The shin, with its armour plate down the front, and the ankle.
  const sw = 0.95;
  plateIt(beam(knee, ankle, s, sw, 1.15, sw * 0.82, 0.8, 0.14), iron);
  const axis = new THREE.Vector3().subVectors(ankle, knee).normalize();
  let face = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (face.z < 0) face = face.negate();
  const pa = knee.clone().lerp(ankle, 0.14).addScaledVector(face, 0.5);
  const pb = knee.clone().lerp(ankle, 0.62).addScaledVector(face, 0.4);
  plateIt(beam(pa, pb, s, sw * 0.72, 0.14, sw * 0.6, 0.12, 0.04), iron.clone().multiplyScalar(1.12));
  plateIt(k.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.38), dark);
  // The thigh, deep in its plane, two tiles thick, with seams across it.
  const wide = 2.0;
  const [da, db] = [2.2, 1.5];
  plateIt(beam(hip, knee, s, wide, da, wide * 0.85, db, 0.2), iron);
  const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
  for (const f of [0.28, 0.52, 0.76]) {
    const c = hip.clone().lerp(knee, f);
    const w = wide + (wide * 0.85 - wide) * f;
    const d = da + (db - da) * f;
    plateIt(beam(c, c.clone().addScaledVector(dir, 0.07), s, w + 0.05, d + 0.05, w + 0.05, d + 0.05, 0.2), dark);
  }
  // The piston under the thigh.
  {
    let low = new THREE.Vector3().crossVectors(dir, s).normalize();
    if (low.y > 0) low = low.negate();
    const side = s.clone().multiplyScalar(wide / 2 + 0.18);
    const a = hip.clone().addScaledVector(low, 1.1).add(side).add(new THREE.Vector3(0, -0.4, 0));
    const b = hip.clone().lerp(knee, 0.82).addScaledVector(low, 0.75).add(side);
    const m = a.clone().lerp(b, 0.5);
    plateIt(pipe(a, m, 0.22, 0.22, 14), dark);
    k.add(pipe(m, b, 0.12, 0.12, 12), C.steel.clone().multiplyScalar(t));
    plateIt(k.ball(a.x - k.ox, a.z - k.oy, a.y, 0.26), dark);
  }
  // The knee: a pin across with brass caps, a hub to the viewer, and the knee lamp.
  const hw = wide / 2 + 0.15;
  plateIt(pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), 0.78, 0.78, 28), iron);
  k.add(pipe(knee.clone().addScaledVector(s, hw), knee.clone().addScaledVector(s, hw + 0.1), 0.48, 0.4, 22), brass);
  hub(k, l.knee, l.knee[1], 0.95, 0.62, iron, brass);
  const lp: P3 = [l.knee[0], l.knee[1], l.knee[2] + 1.0];
  k.add(k.block(lp[0] - 0.24, lp[1] - 0.2, lp[2] - 0.3, lp[0] + 0.24, lp[1] + 0.2, lp[2] + 0.14, 0.03), brass);
  k.addGlow(k.block(lp[0] - 0.16, lp[1] + 0.2, lp[2] - 0.2, lp[0] + 0.16, lp[1] + 0.215, lp[2] + 0.05), GLOW.lamp);
  plateIt(k.block(lp[0] - 0.27, lp[1] - 0.23, lp[2] + 0.14, lp[0] + 0.27, lp[1] + 0.23, lp[2] + 0.21, 0.02), dark);
  // The hip: a housing on the body's side, the bearing and its brass cap.
  const [ox, oy] = l.out;
  const h0 = k.P(l.hip[0] - ox * 0.2, l.hip[1] - oy * 0.2, l.hip[2]);
  const h1 = k.P(l.hip[0] + ox * 0.55, l.hip[1] + oy * 0.55, l.hip[2]);
  plateIt(pipe(h0, h1, 1.15, 1.05, 28), dark);
  k.add(pipe(h1, h1.clone().add(new THREE.Vector3(ox * 0.1, 0, oy * 0.1)), 0.7, 0.62, 24), brass);
  plateIt(k.ball(l.hip[0], l.hip[1], l.hip[2], 0.85), dark);
}

// ---------------------------------------------------------------------------
// Smoke from the vents under the gallery and the chimneys.

interface Vent {
  x: number;
  y: number;
  z: number;
  big: number;
}

const VENTS: Vent[] = [
  { x: FX + Math.cos(0.5) * 1.6, y: FY + Math.sin(0.5) * 1.6, z: Z.gallery - 0.15, big: 0.8 },
  { x: FX + Math.cos(2.6) * 1.6, y: FY + Math.sin(2.6) * 1.6, z: Z.gallery - 0.15, big: 0.8 },
  { x: FX + Math.cos(4.4) * 1.6, y: FY + Math.sin(4.4) * 1.6, z: Z.gallery - 0.15, big: 0.8 },
  { x: 7.4, y: -0.3, z: Z.t3 + 3.1, big: 0.45 },
  { x: 19.0, y: 5.3, z: Z.t1 + 3.1, big: 0.45 },
];
const PUFFS = 14;
const LIFE = 128;

class Smoke {
  readonly mesh: THREE.Mesh;
  private readonly ox: number;
  private readonly oy: number;
  private readonly dz: () => number;
  constructor(ox: number, oy: number, dz: () => number) {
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
    const dz = this.dz();
    for (const [si, v] of VENTS.entries())
      for (let j = 0; j < PUFFS; j++) {
        const seed = hash2(si, j, 976);
        const a = (((tick / LIFE + j / PUFFS + si * 0.37) % 1) + 1) % 1;
        const drift = Math.sin(seed * 6.3 + a * 4) * 0.22 * a;
        const p = at3(this.ox + v.x + a * a * 4.5 + a * 1.2 + drift, this.oy + v.y - a * 2.2, v.z + dz + 0.1 + a * 6.5 * v.big + Math.sin(seed * 9 + a * 3) * 0.12);
        const fadeIn = Math.min(1, a / 0.05);
        const fadeOut = 1 - Math.max(0, (a - 0.5) / 0.5) ** 1.5;
        out.push({ x: p.x, y: p.y, z: p.z, size: (0.3 + a * 1.4) * v.big * (0.85 + seed * 0.3) * 1.2, age: a, alpha: 0.9 * fadeIn * fadeOut, seed });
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
  readonly lights: readonly THREE.Vector3[];
  update(tick: number): void;
  /** Where a citizen the sim stands aboard the old deck is drawn on this city. */
  place?(c: Citizen3): [number, number, number] | null;
  /** The parked body's and legs' meshes, for the numbers. */
  readonly meshes: THREE.Mesh[];
  /** Hull-tile vertices of the lantern and of the rest, for the rows north they cover. */
  readonly stats: { triangles: number; pileRows: number; lanternRows: number; thinRows: number };
}

export interface MockOptions {
  /** Body lifted to walking height with the legs mid-stride. */
  readonly walking?: boolean;
  readonly ramp?: Edge | null;
  /** The old hull's size, to map citizens from its deck. */
  readonly hull?: readonly [number, number];
}

/** The Steps, standing with its hull's north-west corner at (ox, oy). */
export function mockCityA(ox: number, oy: number, opts: MockOptions = {}): MockCity {
  const walking = opts.walking ?? false;
  const dz = walking ? 1 : 0;
  const body = new Kit(ox, oy);
  carriage(body, walking ? null : (opts.ramp ?? "south"));
  rooms(body);
  core(body);
  terraces(body);
  town(body);
  const lantern0 = body.solid.length;
  const glow0 = body.glow.length;
  lamp(body);
  const lantern1 = body.solid.length;
  const glow1 = body.glow.length;
  derrick(body, 17.25, -1.2, Z.t2, 14.3);
  const derrick1 = body.solid.length;
  if (!walking) rampOn(body, opts.ramp ?? "south");
  const legs = new Kit(ox, oy);
  for (const [i, l] of legsOf(dz, walking).entries()) leg(legs, l, i, true);

  // The numbers: triangles, and the rows north of the hull each part covers on the bearing.
  const DEPTH = Math.sin((69 * Math.PI) / 180) / 2;
  const rows = (geoms: readonly THREE.BufferGeometry[], keep: (z: number) => boolean): number => {
    let most = Number.NEGATIVE_INFINITY;
    for (const g of geoms) {
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const z = p.getY(i) - dz;
        if (!keep(z)) continue;
        const y = p.getZ(i) - oy;
        most = Math.max(most, z / DEPTH - y);
      }
    }
    return most;
  };
  const lanternGeoms = [...body.solid.slice(lantern0, lantern1), ...body.glow.slice(glow0, glow1)];
  const restGeoms = [...body.solid.slice(0, lantern0), ...body.solid.slice(derrick1)];
  const pileRows = rows(restGeoms, (z) => z <= 14.05);
  const thinRows = rows([...body.solid, ...lanternGeoms], () => true);
  const lanternRows = rows(lanternGeoms, (z) => z <= Z.cap + 0.01);

  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = dz;
  const solid = new THREE.Mesh(join(body.solid), cityMaterial());
  solid.castShadow = true;
  solid.receiveShadow = true;
  const glow = new THREE.Mesh(join(body.glow), glowing());
  bodyGroup.add(solid, glow);
  const legSolid = new THREE.Mesh(join(legs.solid), cityMaterial());
  legSolid.castShadow = true;
  legSolid.receiveShadow = true;
  const legGlow = new THREE.Mesh(join(legs.glow), glowing());
  group.add(bodyGroup, legSolid, legGlow);
  meshes.push(solid, glow, legSolid, legGlow);
  const smoke = new Smoke(ox, oy, () => dz);
  group.add(smoke.mesh);
  smoke.update(0);
  let triangles = 0;
  for (const m of meshes) triangles += (m.geometry.getAttribute("position") as THREE.BufferAttribute).count / 3;
  const lights = [...body.lights.map((p) => p.clone().add(new THREE.Vector3(0, dz, 0))), ...legs.lights];

  const [HW, HH] = opts.hull ?? [26, 8];
  const ramp = rampEnds(opts.ramp ?? "south");
  const place = (c: Citizen3): [number, number, number] | null => {
    if (c.z <= 0.01) return null;
    const rx = c.x - ox;
    const ry = c.y - oy;
    const onDeck = rx >= -0.2 && rx <= HW + 0.2 && ry >= -0.2 && ry <= HH + 0.2;
    const jitter = (hash2(c.id, 7, 3) - 0.5) * 1.6;
    if (!onDeck || c.z < 3.9) {
      // On the old ramp or in an old room.
      if (onDeck && c.z > 1 && c.z < 3.6) {
        const x = 4.6 + (Math.max(0, Math.min(HW, rx)) / HW) * 16.6;
        return [ox + x, oy + 8.4 + (hash2(c.id, 2, 5) * 1.3), Z.floor0];
      }
      if (ramp) {
        const t = Math.max(0, Math.min(1, 1 - c.z / 4));
        const [a0, a1, b0, b1] = ramp;
        const m = 0.5 + jitter * 0.15;
        const top = [a0[0] + (a1[0] - a0[0]) * m, a0[1] + (a1[1] - a0[1]) * m];
        const bot = [b0[0] + (b1[0] - b0[0]) * m, b0[1] + (b1[1] - b0[1]) * m];
        return [ox + (top[0] as number) + ((bot[0] as number) - (top[0] as number)) * t, oy + (top[1] as number) + ((bot[1] as number) - (top[1] as number)) * t, Z.floor0 * (1 - t)];
      }
      return null;
    }
    const x = 4.6 + (Math.max(0, Math.min(HW, rx)) / HW) * 16.8;
    const y = 7.4 + (Math.max(0, Math.min(1, (ry - 3) / (HH - 3))) * 2.3);
    return [ox + x, oy + y, Z.t1];
  };

  return {
    group,
    lights,
    meshes,
    update: (tick) => smoke.update(tick),
    place,
    stats: { triangles, pileRows, lanternRows, thinRows },
  };
}

/** Where the 15 aboard stand in the transit still, in hull tiles at the parked heights: the brief's places. */
export const TRANSIT_POSTS: readonly [number, number, number][] = [
  // Five on the first terrace.
  [5.6, 8.6, Z.t1],
  [8.3, 9.3, Z.t1],
  [11.6, 8.4, Z.t1],
  [15.2, 9.2, Z.t1],
  [19.6, 8.3, Z.t1],
  // Three on the second.
  [6.0, 5.6, Z.t2],
  [11.0, 6.2, Z.t2],
  [15.8, 5.4, Z.t2],
  // Two on the third.
  [5.6, 2.6, Z.t3],
  [8.4, 3.2, Z.t3],
  // Three on the bottom floor, at the forge and the vault.
  [6.6, 8.6, Z.floor0],
  [15.3, 8.9, Z.floor0],
  [17.3, 8.3, Z.floor0],
  // One on the stair, one on the gallery.
  [20.1, 4.9, Z.t1 + ((6.9 - 4.9) / 4) * 3],
  [FX - 0.4, FY + 2.05, Z.gallery],
];
