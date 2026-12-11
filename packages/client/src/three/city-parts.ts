// The small builds the Sitter (#983) is pieced from: houses with four kinds of roof, lean-tos,
// open workshops, tanks, stovepipes, stairs, ladders, balconies, awnings and washing. Each is laid
// in hull tiles and turned a few degrees about its own foot, so no two read as stamped.

import * as THREE from "three";
import {
  beam,
  C,
  GLOW,
  IRON_LIFT,
  type Kit,
  type Lamp,
  pipe,
  shade,
  sunLift,
  type V,
} from "./city-kit.ts";
import { col, hash2, smooth } from "./look.ts";
import { domeZ, onRing, type P3, rOut, Z } from "./sitter.ts";

/** The town's materials by age: plate and soot low, brick, plaster and timber, bare timber high. */
export const M = {
  iron: col("#2a4a5a"),
  ironSoot: col("#24343c"),
  brick: col("#8a4a34"),
  brickSoot: col("#6e4232"),
  plaster: col("#e2cea6"),
  plasterOld: col("#cbb58e"),
  timber: col("#8e6640"),
  bare: col("#a47e52"),
  canvas: col("#cfc3a2"),
  roofRed: col("#a63e2a"),
  roofTeal: col("#2a7c74"),
  roofGold: col("#b08029"),
  shingle: col("#6e5a48"),
  patch: col("#8a3a24"),
} as const;

/** A set of solids laid in place, then turned about their own foot. */
export class Part {
  private readonly items: {
    g: THREE.BufferGeometry;
    c: THREE.Color;
    glow: boolean;
    tone: number;
  }[] = [];
  readonly k: Kit;
  private readonly cx: number;
  private readonly cy: number;
  private readonly yaw: number;
  private readonly lamps: readonly Lamp[] | undefined;

  constructor(k: Kit, cx: number, cy: number, yaw: number, lamps?: readonly Lamp[]) {
    this.k = k;
    this.cx = cx;
    this.cy = cy;
    this.yaw = yaw;
    this.lamps = lamps;
  }

  add(g: THREE.BufferGeometry, c: THREE.Color, tone = 1): this {
    this.items.push({ g, c, glow: false, tone });
    return this;
  }

  glow(g: THREE.BufferGeometry, c: THREE.Color): this {
    this.items.push({ g, c, glow: true, tone: 1 });
    return this;
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    c: THREE.Color,
    tone = 1,
    ch = 0.015,
  ): this {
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
      else shade(this.k.add(g, it.c, this.lamps), it.tone);
    }
  }
}

/** A window on a south (local) face: frame, glass or a lit pane, a bar and a sill. */
export function windowS(
  p: Part,
  u: number,
  y: number,
  z: number,
  w: number,
  tall: number,
  lit: boolean,
): void {
  const t = C.trim.clone().multiplyScalar(0.92);
  p.box(u - w - 0.03, y, z - 0.03, u + w + 0.03, y + 0.02, z + tall + 0.03, t, 1, 0);
  if (lit)
    p.glow(
      p.k.block(u - w, y, z, u + w, y + 0.03, z + tall),
      GLOW.window.clone().multiplyScalar(0.85),
    );
  else p.box(u - w, y, z, u + w, y + 0.03, z + tall, C.glass, 1, 0);
  p.box(u - 0.012, y, z, u + 0.012, y + 0.035, z + tall, t, 1, 0);
  p.box(u - w - 0.05, y, z - 0.06, u + w + 0.05, y + 0.07, z - 0.02, t, 1, 0);
}

/** A window on an east or west (local) face. */
export function windowEW(
  p: Part,
  face: 1 | -1,
  v: number,
  x: number,
  z: number,
  w: number,
  tall: number,
  lit: boolean,
): void {
  const t = C.trim.clone().multiplyScalar(0.92);
  const a = Math.min(x, x + face * 0.03);
  const b = Math.max(x, x + face * 0.03);
  p.box(
    Math.min(x, x + face * 0.02),
    v - w - 0.03,
    z - 0.03,
    Math.max(x, x + face * 0.02),
    v + w + 0.03,
    z + tall + 0.03,
    t,
    1,
    0,
  );
  if (lit)
    p.glow(p.k.block(a, v - w, z, b, v + w, z + tall), GLOW.window.clone().multiplyScalar(0.85));
  else p.box(a, v - w, z, b, v + w, z + tall, C.glass, 1, 0);
  p.box(
    Math.min(x, x + face * 0.07),
    v - w - 0.05,
    z - 0.06,
    Math.max(x, x + face * 0.07),
    v + w + 0.05,
    z - 0.02,
    t,
    1,
    0,
  );
}

export type Roof = "gable" | "ridge" | "hip" | "shed";

/** A roof over a box from z1, `rise` high: its slabs, the gable's infill, the ridge cap. */
export function roofOf(
  p: Part,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z1: number,
  rise: number,
  kind: Roof,
  roof: THREE.Color,
  wall: THREE.Color,
  high: "n" | "e" | "w" | "s",
): number {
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
    slabOf([
      [x0 - o, y0 - o, eave],
      [x0 - o, y1 + o, eave],
      [xm, y0 - o, z2],
      [xm, y1 + o, z2],
    ]);
    slabOf([
      [x1 + o, y0 - o, eave],
      [x1 + o, y1 + o, eave],
      [xm, y0 - o, z2],
      [xm, y1 + o, z2],
    ]);
    infill([
      [x0, y0, z1 - 0.01],
      [x1, y0, z1 - 0.01],
      [x0, y1, z1 - 0.01],
      [x1, y1, z1 - 0.01],
      [xm, y0, z2 - 0.08],
      [xm, y1, z2 - 0.08],
    ]);
    p.box(xm - 0.05, y0 - o, z2 - 0.03, xm + 0.05, y1 + o, z2 + 0.04, cap);
  } else if (kind === "ridge") {
    slabOf([
      [x0 - o, y1 + o, eave],
      [x1 + o, y1 + o, eave],
      [x0 - o, ym, z2],
      [x1 + o, ym, z2],
    ]);
    slabOf([
      [x0 - o, y0 - o, eave],
      [x1 + o, y0 - o, eave],
      [x0 - o, ym, z2],
      [x1 + o, ym, z2],
    ]);
    infill([
      [x0, y0, z1 - 0.01],
      [x1, y0, z1 - 0.01],
      [x0, y1, z1 - 0.01],
      [x1, y1, z1 - 0.01],
      [x0, ym, z2 - 0.08],
      [x1, ym, z2 - 0.08],
    ]);
    p.box(x0 - o, ym - 0.05, z2 - 0.03, x1 + o, ym + 0.05, z2 + 0.04, cap);
  } else if (kind === "hip") {
    const alongX = x1 - x0 >= y1 - y0;
    const half = alongX ? (y1 - y0) / 2 + o : (x1 - x0) / 2 + o;
    const r0: P3 = alongX ? [x0 - o + half * 0.9, ym, z2] : [xm, y0 - o + half * 0.9, z2];
    const r1: P3 = alongX ? [x1 + o - half * 0.9, ym, z2] : [xm, y1 + o - half * 0.9, z2];
    p.add(
      k.hullOf([
        [x0 - o, y0 - o, eave],
        [x1 + o, y0 - o, eave],
        [x0 - o, y1 + o, eave],
        [x1 + o, y1 + o, eave],
        [x0 - o, y0 - o, eave - t],
        [x1 + o, y0 - o, eave - t],
        [x0 - o, y1 + o, eave - t],
        [x1 + o, y1 + o, eave - t],
        r0,
        r1,
      ]),
      roof,
    );
    p.add(
      k.block(
        Math.min(r0[0], r1[0]) - 0.05,
        Math.min(r0[1], r1[1]) - 0.05,
        z2 - 0.03,
        Math.max(r0[0], r1[0]) + 0.05,
        Math.max(r0[1], r1[1]) + 0.05,
        z2 + 0.04,
      ),
      cap,
    );
  } else {
    const zs = (x: number, y: number): number => {
      const f =
        high === "n"
          ? (y1 + o - y) / (y1 - y0 + 2 * o)
          : high === "s"
            ? (y - y0 + o) / (y1 - y0 + 2 * o)
            : high === "w"
              ? (x1 + o - x) / (x1 - x0 + 2 * o)
              : (x - x0 + o) / (x1 - x0 + 2 * o);
      return eave + rise * f;
    };
    const pts: P3[] = (
      [
        [x0 - o, y0 - o],
        [x1 + o, y0 - o],
        [x0 - o, y1 + o],
        [x1 + o, y1 + o],
      ] as const
    ).map(([x, y]): P3 => [x, y, zs(x, y)]);
    slabOf(pts);
    infill([
      [x0, y0, z1 - 0.01],
      [x1, y0, z1 - 0.01],
      [x0, y1, z1 - 0.01],
      [x1, y1, z1 - 0.01],
      ...pts.map(
        ([x, y, z]): P3 => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y)), z - 0.1],
      ),
    ]);
  }
  return z2;
}

export interface HouseSpec {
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
  /** Turned about its own middle. */
  yaw?: number;
  chimney?: boolean;
  timber?: boolean;
  /** How far each storey above the first juts out south. */
  jetty?: number;
  /** Struts from under its outer (local south) edge back and down to a wall at local y `wall`. */
  bracket?: { wall: number; drop: number };
  /** Posts from its floor down to the dome. */
  stilts?: boolean;
  /** Posts from its floor down to a height. */
  props?: number;
  high?: "n" | "e" | "w" | "s";
  door?: boolean;
  /** The share of its windows lit. */
  lit?: number;
}

/** A house: its floor, storeys with windows and a door, its roof, and what holds it up. */
export function house(k: Kit, h: HouseSpec, seed: number): void {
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
      for (let x = box.x0 + 0.15; x < box.x1; x += 0.35)
        p.box(x, box.y1 - jetty - 0.05, z - 0.1, x + 0.08, box.y1 + 0.02, z + 0.02, C.timber);
    }
    const wall = (h.walls[s % h.walls.length] as THREE.Color).clone();
    p.box(box.x0, box.y0, z, box.x1, box.y1, z + tall, wall, 0.94 + hash2(seed, s, 31) * 0.12);
    if (h.timber) {
      p.box(
        box.x0 - 0.01,
        box.y1 - 0.02,
        z + tall - 0.07,
        box.x1 + 0.01,
        box.y1 + 0.025,
        z + tall,
        C.timber,
      );
      for (const x of [box.x0, box.x1 - 0.07])
        p.box(x - 0.005, box.y1 - 0.02, z, x + 0.075, box.y1 + 0.025, z + tall, C.timber);
    }
    const wide = box.x1 - box.x0;
    const n = Math.max(1, Math.floor(wide / 0.72));
    const zw = z + tall * 0.36;
    const wt = Math.min(0.42, tall * 0.3);
    for (let j = 0; j < n; j++) {
      const u = box.x0 + ((j + 0.5) * wide) / n;
      const lit = hash2(seed, s * 7 + j, 77) < litShare;
      if (s === 0 && h.door !== false && j === Math.floor(n / 2)) {
        p.box(
          u - 0.2,
          box.y1,
          z,
          u + 0.2,
          box.y1 + 0.025,
          z + Math.min(tall - 0.15, 0.95),
          C.timber,
          1,
          0,
        );
        p.box(
          u - 0.15,
          box.y1 + 0.025,
          z,
          u + 0.15,
          box.y1 + 0.035,
          z + Math.min(tall - 0.2, 0.88),
          C.darkWood,
          1,
          0,
        );
      } else windowS(p, u, box.y1, zw, 0.13, wt, lit);
    }
    if (box.y1 - box.y0 > 0.9) {
      windowEW(p, 1, (box.y0 + box.y1) / 2, box.x1, zw, 0.12, wt, hash2(seed, s, 78) < litShare);
      windowEW(p, -1, (box.y0 + box.y1) / 2, box.x0, zw, 0.12, wt, hash2(seed, s, 79) < litShare);
    }
    z += tall;
  }
  const wallTop = (h.walls[(h.storeys.length - 1) % h.walls.length] as THREE.Color).clone();
  const z2 = roofOf(
    p,
    box.x0,
    box.y0,
    box.x1,
    box.y1,
    z,
    h.rise ?? 0.8,
    h.kind,
    h.roof,
    wallTop,
    h.high ?? "n",
  );
  if (h.chimney) {
    const cx2 = box.x0 + (box.x1 - box.x0) * 0.72;
    const cy2 = (box.y0 + box.y1) / 2 - 0.15;
    const top = z2 + 0.3;
    p.box(cx2 - 0.11, cy2 - 0.11, z, cx2 + 0.11, cy2 + 0.11, top, M.brick, 1, 0.02);
    p.box(cx2 - 0.14, cy2 - 0.14, top - 0.06, cx2 + 0.14, cy2 + 0.14, top, C.soot);
  }
  if (h.bracket) {
    const b = h.bracket;
    const zb = h.z - 0.16;
    const yo = h.y1 - 0.18;
    const xs = h.x1 - h.x0 > 2 ? [h.x0 + 0.25, cx, h.x1 - 0.25] : [h.x0 + 0.25, h.x1 - 0.25];
    for (const x of xs) {
      p.add(
        beam(
          k.P(x, yo, zb),
          k.P(x, b.wall, zb - b.drop),
          new THREE.Vector3(1, 0, 0),
          0.13,
          0.15,
          0.12,
          0.14,
          0.02,
        ),
        C.timber,
      );
      p.box(
        x - 0.07,
        Math.min(b.wall, h.y1) - 0.05,
        zb - 0.14,
        x + 0.07,
        Math.max(b.wall, h.y1) + 0.02,
        zb,
        C.darkWood,
      );
    }
  }
  if (h.props !== undefined) {
    const zb = h.z - 0.16;
    for (const [x, y] of [
      [h.x0 + 0.15, h.y1 - 0.15],
      [h.x1 - 0.15, h.y1 - 0.15],
      [h.x0 + 0.15, h.y0 + 0.15],
      [h.x1 - 0.15, h.y0 + 0.15],
    ] as const)
      if (zb - (h.props as number) > 0.1)
        p.box(x - 0.07, y - 0.07, h.props as number, x + 0.07, y + 0.07, zb, C.timber);
  }
  p.done();
  if (h.stilts) stiltsUnder(k, h.x0, h.y0, h.x1, h.y1, h.z - 0.16, h.yaw ?? 0, cx, cy);
}

/** A point of a footprint turned by `yaw` about (cx, cy), as `Part` turns it. */
export function turned(
  x: number,
  y: number,
  yaw: number,
  cx: number,
  cy: number,
): [number, number] {
  const dx = x - cx;
  const dy = y - cy;
  return [
    cx + dx * Math.cos(yaw) + dy * Math.sin(yaw),
    cy - dx * Math.sin(yaw) + dy * Math.cos(yaw),
  ];
}

/** Posts from a floor down to the dome under it, braced, turned with the floor. */
export function stiltsUnder(
  k: Kit,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  yaw: number,
  cx: number,
  cy: number,
): void {
  const corners: [number, number][] = [
    [x0 + 0.12, y0 + 0.12],
    [x1 - 0.12, y0 + 0.12],
    [x1 - 0.12, y1 - 0.12],
    [x0 + 0.12, y1 - 0.12],
  ];
  const feet: V[] = [];
  for (const [lx, ly] of corners) {
    const [x, y] = turned(lx, ly, yaw, cx, cy);
    const g = domeZ(x, y) - 0.05;
    if (z - g < 0.08) continue;
    k.add(k.block(x - 0.07, y - 0.07, g, x + 0.07, y + 0.07, z, 0.015), C.timber);
    feet.push(k.P(x, y, (g + z) / 2));
  }
  for (let i = 0; i + 1 < feet.length && i < 2; i++) {
    const a = feet[i] as V;
    const b = feet[i + 1] as V;
    if (Math.abs(a.y - b.y) < 0.6)
      k.add(pipe(a.clone().setY(a.y - 0.2), b.clone().setY(b.y + 0.2), 0.03, 0.03, 5), C.timber);
  }
}

/** The highest the dome comes under a footprint turned about its middle. */
export function domeUnder(x0: number, y0: number, x1: number, y1: number, yaw: number): number {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let most: number = Z.rim;
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 4; j++) {
      const [x, y] = turned(x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * j) / 4, yaw, cx, cy);
      most = Math.max(most, domeZ(x, y));
    }
  return most;
}

/** A ladder against a south face at y, rungs out toward the viewer. */
export function ladder(
  k: Kit,
  x: number,
  y: number,
  z0: number,
  z1: number,
  out = 0.12,
  lamps?: readonly Lamp[],
): void {
  for (const dx of [-0.22, 0.22])
    k.add(k.block(x + dx - 0.035, y, z0, x + dx + 0.035, y + out, z1), C.timber, lamps);
  for (let z = z0 + 0.25; z < z1 - 0.05; z += 0.3)
    k.add(k.block(x - 0.22, y + out * 0.3, z, x + 0.22, y + out, z + 0.04), M.bare, lamps);
}

/** A ladder up the outside of the drum at angle a. */
export function ladderOn(k: Kit, a: number, z0: number, z1: number): void {
  const t = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  for (const s of [-0.22, 0.22]) {
    const [x0, y0] = onRing(a, rOut(z0) + 0.15);
    const [x1, y1] = onRing(a, rOut(z1) + 0.15);
    k.add(
      pipe(
        k.P(x0, y0, z0).addScaledVector(t, s),
        k.P(x1, y1, z1).addScaledVector(t, s),
        0.035,
        0.035,
        5,
      ),
      C.timber,
    );
  }
  for (let z = z0 + 0.25; z < z1 - 0.05; z += 0.3) {
    const [x, y] = onRing(a, rOut(z) + 0.15);
    const p = k.P(x, y, z);
    k.add(
      pipe(
        p.clone().addScaledVector(t, -0.22),
        p.clone().addScaledVector(t, 0.22),
        0.025,
        0.025,
        5,
      ),
      M.bare,
    );
  }
}

/** A canvas awning off a south (local) face, in stripes, on two posts. */
export function awning(
  k: Kit,
  x0: number,
  x1: number,
  y: number,
  z: number,
  out: number,
  drop: number,
  cloth: THREE.Color,
  stripe?: THREE.Color,
  yaw = 0,
  posts = true,
): void {
  const p = new Part(k, (x0 + x1) / 2, y, yaw);
  const n = Math.max(2, Math.round((x1 - x0) / 0.5));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = stripe && i % 2 ? stripe : cloth;
    p.add(
      k.hullOf([
        [a, y, z],
        [b, y, z],
        [a, y + out, z - drop],
        [b, y + out, z - drop],
        [a, y, z - 0.04],
        [b, y, z - 0.04],
        [a, y + out, z - drop - 0.04],
        [b, y + out, z - drop - 0.04],
      ]),
      c,
    );
    p.add(
      k.hullOf([
        [a + 0.03, y + out, z - drop],
        [b - 0.03, y + out, z - drop],
        [(a + b) / 2, y + out + 0.01, z - drop - 0.2],
        [a + 0.03, y + out + 0.03, z - drop],
        [b - 0.03, y + out + 0.03, z - drop],
      ]),
      c,
    );
  }
  if (posts)
    for (const x of [x0 + 0.05, x1 - 0.05])
      p.add(
        beam(
          k.P(x, y + out, z - drop),
          k.P(x, y + out - 0.05, z - drop - 1.0),
          new THREE.Vector3(1, 0, 0),
          0.05,
          0.05,
          0.05,
          0.05,
          0.01,
        ),
        C.timber,
      );
  p.done();
}

/** An open-fronted workshop: back wall, posts, a shed roof, a bench and a lamp. */
export function workshop(
  k: Kit,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  h: number,
  seed: number,
  yaw = 0,
): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, yaw);
  p.box(x0 - 0.05, y0 - 0.05, z - 0.14, x1 + 0.05, y1 + 0.05, z, C.darkWood);
  p.box(x0, y0, z, x1, y0 + 0.12, z + h + 0.35, M.bare);
  for (const x of [x0, x1 - 0.12]) p.box(x, y0, z, x + 0.12, y1, z + h, C.timber);
  p.box(x0, y1 - 0.14, z + h - 0.14, x1, y1, z + h, C.timber);
  p.add(
    k.hullOf([
      [x0 - 0.1, y0 - 0.05, z + h + 0.4],
      [x1 + 0.1, y0 - 0.05, z + h + 0.4],
      [x0 - 0.1, y1 + 0.15, z + h - 0.02],
      [x1 + 0.1, y1 + 0.15, z + h - 0.02],
      [x0 - 0.1, y0 - 0.05, z + h + 0.33],
      [x1 + 0.1, y0 - 0.05, z + h + 0.33],
      [x0 - 0.1, y1 + 0.15, z + h - 0.09],
      [x1 + 0.1, y1 + 0.15, z + h - 0.09],
    ]),
    M.shingle,
    0.9 + hash2(seed, 1, 1) * 0.2,
  );
  p.box(x0 + 0.3, y0 + 0.12, z + 0.5, x1 - 0.3, y0 + 0.55, z + 0.57, C.darkWood);
  for (let j = 0; j < 3; j++)
    p.box(
      x0 + 0.4 + j * 0.3,
      y0 + 0.2,
      z + 0.57,
      x0 + 0.6 + j * 0.3,
      y0 + 0.4,
      z + 0.67 + hash2(seed, j, 4) * 0.2,
      j % 2 ? C.steel : C.plank,
    );
  p.glow(k.ball((x0 + x1) / 2, y1 - 0.4, z + h - 0.3, 0.08), GLOW.lamp);
  p.done();
}

/** A tank on a ring of posts down to `ground`: iron with bands, a cone cap and a pipe. */
export function tank(
  k: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  ground: (x: number, y: number) => number,
): void {
  for (let a = 0; a < 5; a++) {
    const t = (a / 5) * Math.PI * 2;
    const px = x + Math.cos(t) * r * 0.8;
    const py = y + Math.sin(t) * r * 0.8;
    k.add(
      k.block(px - 0.06, py - 0.06, ground(px, py) - 0.05, px + 0.06, py + 0.06, z + 0.5),
      C.timber,
    );
  }
  k.add(k.drum(x, y, z + 0.5, z + 0.6, r + 0.05, r + 0.05, 20), C.darkWood);
  sunLift(k.add(k.drum(x, y, z + 0.6, z + 0.6 + h, r, r, 24), C.hull), IRON_LIFT);
  for (let zz = z + 0.9; zz < z + 0.6 + h - 0.1; zz += 0.45)
    k.add(k.drum(x, y, zz, zz + 0.05, r + 0.02, r + 0.02, 24), C.seam);
  k.add(k.drum(x, y, z + 0.6 + h, z + 0.6 + h + r * 0.5, r + 0.05, 0.1, 20), C.hullDark);
  k.add(
    pipe(
      k.P(x - r * 0.7, y + r * 0.7, z + 0.8),
      k.P(x - r * 0.7, y + r * 0.7, ground(x - r * 0.7, y + r * 0.7)),
      0.05,
      0.05,
      6,
    ),
    C.brassDark,
  );
}

export function stovepipe(k: Kit, x: number, y: number, z0: number, z1: number): void {
  k.add(k.drum(x, y, z0, z1, 0.09, 0.08, 10), C.soot);
  k.add(k.drum(x, y, z1, z1 + 0.06, 0.16, 0.16, 10), C.soot);
  k.add(k.drum(x, y, z1 + 0.14, z1 + 0.18, 0.18, 0.04, 10), C.soot);
}

/** A line with washing pegged out along it, sagging. */
export function washing(k: Kit, a: P3, b: P3, seed: number): void {
  k.add(pipe(k.P(...a), k.P(...b), 0.012, 0.012, 4), C.rope);
  const n = 5;
  const along = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const sag = Math.sin(f * Math.PI) * 0.2;
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const z = a[2] + (b[2] - a[2]) * f - sag;
    const w = 0.16 + hash2(seed, i, 2) * 0.12;
    const h = 0.26 + hash2(seed, i, 3) * 0.18;
    const pc = k.P(x, y, z - h / 2);
    k.add(
      beam(
        pc.clone().addScaledVector(along, -w),
        pc.clone().addScaledVector(along, w),
        new THREE.Vector3(0, 1, 0),
        h,
        0.02,
        h,
        0.02,
        0.005,
      ),
      C.cloth[(seed + i) % C.cloth.length] as THREE.Color,
    );
  }
}

/** A balcony on brackets: boards, posts and a rail, with struts back to its wall at `wallY`. */
export function balcony(
  k: Kit,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  seed: number,
  wallY: number,
  yaw = 0,
): void {
  const p = new Part(k, (x0 + x1) / 2, (y0 + y1) / 2, yaw);
  for (let y = y0; y < y1 - 0.05; y += 0.34)
    p.box(
      x0,
      y + 0.02,
      z - 0.06,
      x1,
      Math.min(y1, y + 0.32),
      z,
      M.bare,
      0.85 + hash2(seed, Math.round(y * 9), 3) * 0.25,
      0,
    );
  p.box(x0, y0, z - 0.2, x1, y1, z - 0.06, C.darkWood);
  for (let x = x0 + 0.05; x <= x1; x += 0.45)
    p.box(x - 0.025, y1 - 0.075, z, x + 0.025, y1 - 0.025, z + 0.5, C.timber, 1, 0);
  p.box(x0, y1 - 0.08, z + 0.47, x1, y1, z + 0.53, C.timber, 1, 0);
  for (const x of [x0 + 0.2, x1 - 0.2])
    p.add(
      beam(
        k.P(x, y1 - 0.15, z - 0.2),
        k.P(x, wallY, z - 0.9),
        new THREE.Vector3(1, 0, 0),
        0.1,
        0.1,
        0.1,
        0.1,
        0.02,
      ),
      C.timber,
    );
  p.done();
}

/** A stair of open treads from (x, y0, z0) north and up to (x, y1, z1), with its stringers and rail. */
export function stairN(
  k: Kit,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  ground: (x: number, y: number) => number,
): void {
  const n = Math.max(3, Math.round(Math.abs(z1 - z0) / 0.26));
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / n;
    const z = z0 + ((z1 - z0) * (i + 1)) / n;
    const dy = Math.abs(y1 - y0) / n / 2 + 0.02;
    shade(k.add(k.block(x0, y - dy, z - 0.06, x1, y + dy, z), C.plank), 0.85 + (i % 2) * 0.12);
  }
  for (const x of [x0 - 0.04, x1 + 0.04]) {
    k.add(
      beam(
        k.P(x, y0, z0),
        k.P(x, y1, z1),
        new THREE.Vector3(1, 0, 0),
        0.06,
        0.16,
        0.06,
        0.16,
        0.01,
      ),
      C.timber,
    );
    k.add(pipe(k.P(x, y0, z0 + 0.6), k.P(x, y1, z1 + 0.6), 0.025, 0.025, 5), C.timber);
  }
  const ym = (y0 + y1) / 2;
  const zm = (z0 + z1) / 2;
  for (const x of [x0 - 0.04, x1 + 0.04]) {
    const g = ground(x, ym);
    if (zm - g > 0.3)
      k.add(k.block(x - 0.05, ym - 0.05, g - 0.04, x + 0.05, ym + 0.05, zm - 0.1), C.timber);
  }
}

/** A rivet or a stud: a small smooth ball, cheap. */
export function stud(k: Kit, x: number, y: number, z: number, r: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = k.P(x, y, z);
  g.translate(p.x, p.y, p.z);
  return smooth(g);
}

/** Crates and a barrel or two at a spot, for the clutter of a lived-in deck. */
export function clutter(k: Kit, x: number, y: number, z: number, seed: number): void {
  for (let i = 0; i < 3; i++) {
    const px = x + (i - 1) * 0.42 + (hash2(seed, i, 1) - 0.5) * 0.1;
    if (i % 2) {
      k.add(k.drum(px, y, z, z + 0.42, 0.18, 0.18, 12), C.darkWood);
      k.add(k.drum(px, y, z + 0.1, z + 0.14, 0.195, 0.195, 12), C.hullDark);
    } else {
      const h = 0.18 + hash2(seed, i, 3) * 0.1;
      shade(
        k.add(k.block(px - h, y - h, z, px + h, y + h, z + h * 2, 0.03), C.plank),
        0.95 + hash2(seed, i, 4) * 0.15,
      );
    }
  }
}
