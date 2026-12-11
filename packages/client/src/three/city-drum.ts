// The Sitter's drum (#983): the iron wall in three courses of plate, the cut through its south
// third with three floors of rooms and the furnace hall, the terrace and its three cut-open houses
// on top of the cut, the dome over the rest, and the ramp: a wall panel dropped on the east or
// west with a gangway out to the sim's ramp, or a gangway from the cut on the south.

import type { CitySize, Edge } from "@idlin/sim";
import * as THREE from "three";
import {
  beam,
  C,
  FIRE,
  GLOW,
  IRON_LIFT,
  type Kit,
  LAMP,
  type Lamp,
  pipe,
  shade,
  sunLift,
  type V,
} from "./city-kit.ts";
import { ladder, M, Part, stud } from "./city-parts.ts";
import { hash2 } from "./look.ts";
import {
  BACK,
  CUT,
  CX,
  CY,
  chordAngle,
  cutAngle,
  DOME_CHORD,
  DOME_R,
  DOOR_TOP,
  domeZ,
  doorOf,
  GANGWAY_Z,
  onRing,
  type P3,
  PANEL,
  PROFILE_Z,
  rampPath,
  rIn,
  rOut,
  SPHERE,
  TAU,
  TOWER,
  VAULT_BACK,
  WALL,
  wallX,
  Z,
} from "./sitter.ts";

// ---------------------------------------------------------------------------
// Surfaces about the drum's axis, clipped to the cut.

/** A surface about the axis through rows of (z, r), each row spanning the angles `span` gives. */
export function revolve(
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
      const [x, y] = onRing(a + ((b - a) * j) / cols, r);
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

/** The profile's rows between two heights, ends included, `dr` out from the outside face. */
export function rowsBetween(z0: number, z1: number, dr = 0): [number, number][] {
  const out: [number, number][] = [[z0, rOut(z0) + dr]];
  for (const z of PROFILE_Z) if (z > z0 + 0.01 && z < z1 - 0.01) out.push([z, rOut(z) + dr]);
  out.push([z1, rOut(z1) + dr]);
  return out;
}

const wallSpan = (_z: number, r: number): [number, number] => [cutAngle(r), TAU - cutAngle(r)];

/** A flat slab filling the drum's inside between two heights at radius r, cut on the chord at y. */
export function slab(k: Kit, z0: number, z1: number, r: number, y = CUT): THREE.BufferGeometry {
  const pts: [number, number, number][] = [];
  const a = chordAngle(r, y);
  const n = 28;
  for (let j = 0; j <= n; j++) {
    const [x, yy] = onRing(a + ((TAU - 2 * a) * j) / n, r);
    pts.push([x, yy, z0], [x, yy, z1]);
  }
  return k.hullOf(pts);
}

/** The part of a slab in front of a chord: between the chords at y0 and y1 (y0 < y1 <= CUT). */
function band(
  k: Kit,
  z0: number,
  z1: number,
  r: number,
  y0: number,
  y1: number,
): THREE.BufferGeometry {
  const pts: [number, number, number][] = [];
  for (const y of [y0, y1]) {
    const half = Math.sqrt(Math.max(0, r * r - (y - CY) * (y - CY)));
    for (const z of [z0, z1]) pts.push([CX - half, y, z], [CX + half, y, z]);
  }
  return k.hullOf(pts);
}

/**
 * A slab between two heights from a row y0 to the cut, bounded by the drum's wall on the west
 * (x0 null) or east (x1 null) and by a straight line at the other x.
 */
function piece(
  k: Kit,
  z0: number,
  z1: number,
  r: number,
  x0: number | null,
  x1: number | null,
  y0: number,
): THREE.BufferGeometry {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const y = y0 + ((CUT - y0) * i) / 8;
    const h = Math.sqrt(Math.max(0, r * r - (y - CY) * (y - CY)));
    const a = x0 ?? CX - h;
    const b = x1 ?? CX + h;
    for (const z of [z0, z1]) pts.push([a, y, z], [b, y, z]);
  }
  return k.hullOf(pts);
}

// ---------------------------------------------------------------------------
// The wall

/** Plates round the wall between two heights, staggered, each a little proud and its own tone. */
function plates(
  k: Kit,
  z0: number,
  z1: number,
  row: number,
  seed: number,
  c: THREE.Color,
  gap: readonly [number, number] | null,
): void {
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
      const w = (1.1 + hash2(i, j, seed) * 0.7) / r;
      const b = Math.min(a1, a + w);
      const s0 = a + 0.012;
      const s1 = b - 0.012;
      if (!(gap && s1 > gap[0] && s0 < gap[1]) && s1 - s0 > 0.02) {
        const g = revolve(
          k,
          rowsBetween(za, zb, 0.025),
          () => [s0, s1],
          Math.max(2, Math.ceil((s1 - s0) * 6)),
        );
        sunLift(shade(k.add(g, c), 0.86 + hash2(i, j, seed + 5) * 0.26), IRON_LIFT);
      }
      a = b;
      j++;
    }
  }
}

/** Rivets in a ring at a height, every `step` tiles. */
function rivets(k: Kit, z: number, step: number, gap: readonly [number, number] | null): void {
  const r = rOut(z) + 0.04;
  const a0 = cutAngle(r) + 0.05;
  for (let a = a0; a < TAU - a0; a += step / r) {
    if (gap && a > gap[0] && a < gap[1]) continue;
    const [x, y] = onRing(a, r);
    k.add(stud(k, x, y, z, 0.045), C.hullDark);
  }
}

/** The courses of the wall: the darkest iron low, the red strake at the waist, patches above. */
const LOW_TOP = 3.4;
const STRAKE: readonly [number, number] = [3.7, 4.35];
const WAIST_TOP = 4.9;

function wall(k: Kit, side: Edge | null): void {
  const door = doorOf(side);
  k.add(slab(k, Z.belly - 0.1, Z.f0 - 0.04, rOut(Z.belly) - 0.02), C.hullDark);
  // A dark base under the plates, with the door's opening cut from it.
  if (door) {
    const lo = rowsBetween(Z.belly, DOOR_TOP);
    k.add(
      revolve(k, lo, (_z, r) => [cutAngle(r), door[0]], 8),
      C.hullDark,
    );
    k.add(
      revolve(k, lo, (_z, r) => [door[1], TAU - cutAngle(r)], 60),
      C.hullDark,
    );
    k.add(revolve(k, rowsBetween(DOOR_TOP, Z.rim), wallSpan, 80), C.hullDark);
  } else k.add(revolve(k, rowsBetween(Z.belly, Z.rim), wallSpan, 80), C.hullDark);
  const low = C.hull.clone().multiplyScalar(0.78);
  const doorGap = door ? ([door[0] - 0.01, door[1] + 0.01] as const) : null;
  plates(k, Z.belly + 0.08, 1.7, 0.8, 1, low, doorGap);
  plates(k, 1.7, LOW_TOP, 0.85, 2, low.clone().multiplyScalar(1.05), doorGap);
  plates(k, LOW_TOP, STRAKE[0], 0.3, 3, C.hull.clone().multiplyScalar(0.92), null);
  // The red-oxide strake round the waist, with brass edges.
  k.add(revolve(k, rowsBetween(STRAKE[0], STRAKE[1], 0.05), wallSpan, 80), C.strake);
  for (const z of STRAKE)
    k.add(
      revolve(
        k,
        [
          [z - 0.04, rOut(z) + 0.07],
          [z + 0.04, rOut(z) + 0.07],
        ],
        wallSpan,
        80,
      ),
      C.brassDark,
    );
  plates(k, STRAKE[1], WAIST_TOP, 0.55, 4, C.hull.clone().multiplyScalar(0.92), null);
  plates(k, WAIST_TOP, Z.rim - 0.1, 0.7, 5, C.hull, null);
  for (const z of [1.7, LOW_TOP]) rivets(k, z, 0.55, doorGap);
  rivets(k, WAIST_TOP, 0.55, null);
  // Patch plates over old damage, above the waist.
  for (const [a, z, w, h] of [
    [1.7, 5.6, 1.1, 0.6],
    [2.45, 7.3, 0.9, 0.55],
    [3.9, 6.2, 1.2, 0.65],
    [4.55, 8.1, 0.85, 0.5],
    [1.25, 7.9, 0.8, 0.45],
    [5.1, 5.4, 0.9, 0.5],
  ] as const) {
    const r = rOut(z + h / 2) + 0.07;
    k.add(
      revolve(
        k,
        [
          [z, r],
          [z + h, r],
        ],
        () => [a, a + w / r],
        3,
      ),
      M.patch,
    );
  }
  // The rim's top and its cap.
  k.add(
    revolve(
      k,
      [
        [Z.rim, rIn(Z.rim)],
        [Z.rim, rOut(Z.rim) + 0.08],
      ],
      wallSpan,
      80,
      false,
    ),
    C.hullDark,
  );
  k.add(
    revolve(
      k,
      [
        [Z.rim - 0.22, rOut(Z.rim) + 0.09],
        [Z.rim + 0.02, rOut(Z.rim) + 0.09],
      ],
      wallSpan,
      80,
    ),
    C.seam,
  );
  // Portholes on the bottom floor, lit from inside.
  for (const a of [1.85, 2.4, 3.9, 4.4, 4.95]) {
    if (door && a > door[0] - 0.12 && a < door[1] + 0.12) continue;
    const r = rOut(2.0);
    const [x, y] = onRing(a, r);
    const [xo, yo] = onRing(a, r + 0.12);
    k.add(pipe(k.P(x, y, 2.0), k.P(xo, yo, 2.0), 0.28, 0.28, 16), C.brassDark);
    const [xg, yg] = onRing(a, r + 0.13);
    k.addGlow(
      pipe(k.P(x, y, 2.0), k.P(xg, yg, 2.0), 0.18, 0.18, 16),
      GLOW.window.clone().multiplyScalar(0.7),
    );
  }
  // The cut faces of the wall where the chord sections it: dark iron with a brass lip.
  for (const sgn of [-1, 1] as const) {
    const pts: [number, number, number][] = [];
    for (const [z] of rowsBetween(Z.belly, Z.rim)) {
      const ro = rOut(z);
      const ri = rIn(z);
      const dy = CUT - CY;
      pts.push(
        [CX + sgn * Math.sqrt(ro * ro - dy * dy), CUT, z],
        [CX + sgn * Math.sqrt(ri * ri - dy * dy), CUT, z],
        [CX + sgn * Math.sqrt(ro * ro - dy * dy), CUT - 0.02, z],
        [CX + sgn * Math.sqrt(ri * ri - dy * dy), CUT - 0.02, z],
      );
    }
    k.add(k.hullOf(pts.filter((p) => p[2] <= 4.01)), C.seam);
    k.add(k.hullOf(pts.filter((p) => p[2] >= 3.99)), C.seam);
    const xo = CX + sgn * Math.sqrt(rOut(4) ** 2 - 16);
    k.add(
      k.block(
        Math.min(xo, xo - sgn * 0.09),
        CUT - 0.01,
        Z.belly,
        Math.max(xo, xo - sgn * 0.09),
        CUT + 0.05,
        Z.rim,
        0.01,
      ),
      C.brassDark,
    );
  }
  // The skids it sits on.
  for (const x of [8.4, 17.6]) {
    k.add(k.block(x - 0.35, -2.6, 0, x + 0.35, CUT - 0.4, Z.belly, 0.06), C.hullDark);
    k.add(k.block(x - 0.42, CUT - 0.7, 0, x + 0.42, CUT - 0.3, Z.belly + 0.12, 0.04), C.brassDark);
  }
}

// ---------------------------------------------------------------------------
// The rooms of the cut

class Room {
  readonly lamps: Lamp[] = [];
  readonly parts: [THREE.BufferGeometry, THREE.Color, number][] = [];
  readonly k: Kit;
  readonly x0: number;
  readonly x1: number;
  readonly yb: number;
  readonly z0: number;
  readonly z1: number;
  constructor(k: Kit, x0: number, x1: number, yb: number, z0: number, z1: number) {
    this.k = k;
    this.x0 = x0;
    this.x1 = x1;
    this.yb = yb;
    this.z0 = z0;
    this.z1 = z1;
  }
  get mx(): number {
    return (this.x0 + this.x1) / 2;
  }
  add(g: THREE.BufferGeometry, c: THREE.Color, tone = 1): void {
    this.parts.push([g, c, tone]);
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
    ch = 0.02,
  ): void {
    this.add(this.k.block(x0, y0, z0, x1, y1, z1, ch), c, tone);
  }
  lamp(x: number, y: number, z: number, color = LAMP, reach = 3.4): void {
    this.lamps.push({ at: this.k.P(x, y, z), color, reach });
  }
  /** A fixture against the back wall: half a tile deep at most, 1.2 high at most. */
  against(a: number, b: number, d: number, h: number, c: THREE.Color, lift = 0): void {
    this.box(
      a,
      this.yb,
      this.z0 + lift,
      b,
      this.yb + Math.min(0.5, d),
      this.z0 + Math.min(1.2, lift + h),
      c,
    );
  }
  done(): void {
    for (const [g, c, t] of this.parts) shade(this.k.add(g, c, this.lamps), t);
  }
}

/** A wall's face: courses of plate, brick, or plaster in a timber frame, on a south face at y. */
type Face = "iron" | "brick" | "plaster";

function faceS(
  r: Room,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  face: Face,
  seed: number,
): void {
  const k = r.k;
  if (face === "plaster") {
    r.add(k.block(x0, y - 0.1, z0, x1, y, z1), M.plaster);
    const n = Math.max(2, Math.round((x1 - x0) / 1.4));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      r.add(k.block(x - 0.07, y, z0, x + 0.07, y + 0.05, z1), M.timber, 0.8);
    }
    r.add(k.block(x0, y, z0 + 1.15, x1, y + 0.05, z0 + 1.27), M.timber, 0.8);
    return;
  }
  const c = face === "iron" ? M.iron : M.brickSoot;
  const rowH = face === "iron" ? 0.62 : 0.21;
  const unit = face === "iron" ? 1.3 : 0.46;
  r.add(k.block(x0, y - 0.1, z0, x1, y, z1), c.clone().multiplyScalar(0.55));
  const rows = Math.max(1, Math.round((z1 - z0) / rowH));
  const rh = (z1 - z0) / rows;
  for (let j = 0; j < rows; j++) {
    let x = x0 - (j % 2 ? unit * 0.5 : 0);
    for (let i = 0; x < x1 - 0.02; i++) {
      const u = unit * (0.8 + hash2(i, j, seed) * 0.4);
      const a = Math.max(x0, x) + 0.02;
      const b = Math.min(x1, x + u) - 0.02;
      if (b - a > 0.05)
        r.add(
          k.block(a, y, z0 + j * rh + 0.02, b, y + 0.03, z0 + (j + 1) * rh - 0.02),
          c,
          0.82 + hash2(i, j, seed + 5) * 0.32,
        );
      x += u;
    }
  }
}

/** A room's floor boards to the cut, its back wall, a skirting and a lamp hung near the front. */
function shell(r: Room, face: Face, seed: number, endW = false, endE = false, floor = true): void {
  const { k, x0, x1, yb, z0, z1 } = r;
  if (floor)
    for (let y = yb, j = 0; y < CUT - 0.02; y += 0.32, j++) {
      const ym = Math.min(CUT, y + 0.31);
      const a = endW ? wallX(ym, z0, -1) + 0.02 : x0;
      const b = endE ? wallX(ym, z0, 1) - 0.02 : x1;
      r.box(a, y + 0.015, z0 - 0.05, b, ym, z0, C.roomFloor, 0.84 + hash2(j, seed, 4) * 0.26, 0);
    }
  const a = endW ? wallX(yb, z0 + 1, -1) : x0;
  const b = endE ? wallX(yb, z0 + 1, 1) : x1;
  faceS(r, a, b, z0, z1, yb, face, seed);
  // Ceiling joists, so the room's top reads as the floor above.
  for (let x = a + 0.35; x < b - 0.1; x += 0.75)
    r.box(x, yb, z1 - 0.15, x + 0.1, CUT - 0.05, z1, C.darkWood, 0.9, 0);
  const lx = r.mx + (hash2(seed, 1, 2) - 0.5) * 1.2;
  const ly = CUT - 1.4;
  const lz = z1 - 0.55;
  r.box(lx - 0.015, ly - 0.015, lz + 0.1, lx + 0.015, ly + 0.015, z1, C.hullDark, 1, 0);
  r.add(k.drum(lx, ly, lz + 0.05, lz + 0.18, 0.06, 0.16, 12), C.brassDark);
  k.addGlow(k.ball(lx, ly, lz, 0.1), GLOW.lamp);
  r.lamp(lx, ly + 0.3, lz - 0.15, LAMP, 4.2);
}

type Kind = "stores" | "vault" | "forge" | "workshop" | "loft" | "chart" | "mess";

/** A room's fixtures, all against its back wall. */
function fill(r: Room, kind: Kind): void {
  const { k, x0, x1, yb, z0 } = r;
  switch (kind) {
    case "stores": {
      let x = x0 + 0.25;
      for (let j = 0; x < x1 - 1.6; j++) {
        const s = 0.34 + hash2(j, 1, 8) * 0.16;
        r.against(x, x + s, s, s, C.plank);
        if (hash2(j, 2, 8) < 0.6)
          r.box(x + 0.04, yb, z0 + s, x + s - 0.05, yb + s - 0.08, z0 + s + 0.26, C.plank, 0.9);
        x += s + 0.06;
      }
      for (let j = 0; j < 3; j++) {
        r.add(k.drum(x1 - 1.3 + j * 0.42, yb + 0.25, z0, z0 + 0.42, 0.18, 0.18, 12), C.darkWood);
        r.add(
          k.drum(x1 - 1.3 + j * 0.42, yb + 0.25, z0 + 0.17, z0 + 0.21, 0.19, 0.19, 12),
          C.hullDark,
        );
      }
      r.lamp(r.mx, yb + 0.6, z0 + 0.9, LAMP, 2.6);
      break;
    }
    case "vault": {
      const w = x1 - x0;
      // Heaps of coin against the back wall, shelves of plate over them, strongboxes, the door.
      for (let j = 0; j < 4; j++)
        r.add(
          k.ball(
            x0 + 0.9 + (j * (w - 1.8)) / 3,
            yb + 0.25,
            z0,
            0.42 + (j % 2) * 0.12,
            1.2,
            0.6,
            0.6,
          ),
          C.gold,
        );
      for (const cx of [x0 + 1.6, x1 - 1.5]) {
        r.box(cx - 0.3, yb + 0.02, z0, cx + 0.3, yb + 0.45, z0 + 0.34, C.darkWood, 1, 0.03);
        for (const x of [cx - 0.22, cx + 0.17])
          r.box(x, yb + 0.01, z0, x + 0.05, yb + 0.46, z0 + 0.35, C.brass, 1, 0);
      }
      r.box(x0 + 0.2, yb, z0 + 0.8, x1 - 0.2, yb + 0.3, z0 + 0.85, C.darkWood, 1, 0);
      for (let x = x0 + 0.3; x < x1 - 0.4; x += 0.22)
        if (hash2(Math.round(x * 9), 1, 6) < 0.7)
          r.box(x, yb + 0.03, z0 + 0.85, x + 0.16, yb + 0.18, z0 + 0.95, C.gold, 0.85, 0);
      const door = new THREE.CylinderGeometry(0.62, 0.62, 0.1, 24);
      door.rotateX(Math.PI / 2);
      const dp = k.P(r.mx, yb + 0.05, z0 + 0.62);
      door.translate(dp.x, dp.y, dp.z);
      r.add(door, C.steel, 0.8);
      r.lamp(r.mx, yb + 1.0, z0 + 1.0, LAMP, 4.2);
      r.lamp(x1 - 1.0, yb + 1.4, z0 + 1.6, LAMP, 3.6);
      break;
    }
    case "forge": {
      r.against(x0 + 0.3, x0 + 1.7, 0.5, 0.55, M.brick);
      k.addGlow(
        k.block(x0 + 0.4, yb + 0.06, z0 + 0.55, x0 + 1.6, yb + 0.42, z0 + 0.57),
        GLOW.coals,
      );
      r.add(
        k.hullOf([
          [x0 + 0.25, yb, z0 + 1.0],
          [x0 + 1.75, yb, z0 + 1.0],
          [x0 + 0.25, yb + 0.5, z0 + 1.0],
          [x0 + 1.75, yb + 0.5, z0 + 1.0],
          [x0 + 0.65, yb, r.z1],
          [x0 + 1.35, yb, r.z1],
          [x0 + 0.65, yb + 0.2, r.z1],
          [x0 + 1.35, yb + 0.2, r.z1],
        ]),
        C.soot,
      );
      r.lamp(x0 + 1.0, yb + 0.9, z0 + 0.7, FIRE, 3.2);
      r.box(x0 + 2.2, yb + 0.1, z0, x0 + 2.45, yb + 0.35, z0 + 0.32, C.darkWood);
      r.box(x0 + 2.0, yb + 0.08, z0 + 0.32, x0 + 2.65, yb + 0.38, z0 + 0.46, C.hullDark, 1, 0.03);
      for (let j = 0; j < 5; j++)
        r.box(
          x0 + 2.9 + j * 0.2,
          yb,
          z0 + 0.6,
          x0 + 2.94 + j * 0.2,
          yb + 0.03,
          z0 + 1.15,
          C.steel,
          1,
          0,
        );
      break;
    }
    case "workshop": {
      r.box(x0 + 0.25, yb, z0 + 0.5, x1 - 0.6, yb + 0.5, z0 + 0.57, C.darkWood);
      for (const x of [x0 + 0.3, x1 - 0.7])
        r.box(x, yb + 0.05, z0, x + 0.05, yb + 0.45, z0 + 0.5, C.darkWood);
      r.box(x0 + 1.4, yb + 0.12, z0 + 0.57, x0 + 1.62, yb + 0.34, z0 + 0.72, C.hullDark);
      for (let j = 0; j < 6; j++)
        r.box(
          x0 + 0.4 + j * 0.18,
          yb,
          z0 + 0.8,
          x0 + 0.43 + j * 0.18,
          yb + 0.03,
          z0 + 1.1,
          C.steel,
          1,
          0,
        );
      const g = new THREE.TorusGeometry(0.26, 0.06, 6, 16);
      const p = k.P(x1 - 1.0, yb + 0.06, z0 + 0.95);
      g.translate(p.x, p.y, p.z);
      r.add(g, C.brass);
      r.add(k.drum(x1 - 0.45, yb + 0.25, z0, z0 + 0.6, 0.2, 0.2, 12), C.hull);
      break;
    }
    case "loft": {
      for (let j = 0; j < 6; j++)
        r.add(
          k.ball(
            x0 + 0.5 + (j % 3) * 0.4,
            yb + 0.25,
            z0 + 0.15 + Math.floor(j / 3) * 0.28,
            0.21,
            1.05,
            0.9,
            0.75,
          ),
          M.canvas,
          0.9 + hash2(j, 1, 3) * 0.2,
        );
      for (let j = 0; j < 3; j++) {
        const g = new THREE.TorusGeometry(0.2, 0.06, 6, 12);
        g.rotateX(Math.PI / 2);
        const p = k.P(x0 + 2.0 + j * 0.45, yb + 0.25, z0 + 0.07 + j * 0.12);
        g.translate(p.x, p.y, p.z);
        r.add(g, C.rope);
      }
      r.box(x0 + 0.2, yb, z0 + 1.15, x1 - 0.3, yb + 0.05, z0 + 1.2, C.darkWood, 1, 0);
      break;
    }
    case "chart": {
      // The helm: a wheel on its post against the back wall, the chart table, a speaking tube.
      r.box(x0 + 0.3, yb + 0.05, z0 + 0.62, x0 + 1.5, yb + 0.5, z0 + 0.68, C.darkWood);
      for (const x of [x0 + 0.35, x0 + 1.4])
        r.box(x, yb + 0.1, z0, x + 0.05, yb + 0.45, z0 + 0.62, C.darkWood);
      r.box(x0 + 0.4, yb + 0.1, z0 + 0.68, x0 + 1.4, yb + 0.45, z0 + 0.69, C.trim, 1, 0);
      const hx = r.mx + 0.3;
      r.box(hx - 0.07, yb + 0.15, z0, hx + 0.07, yb + 0.3, z0 + 0.62, C.darkWood);
      const wheel = new THREE.TorusGeometry(0.4, 0.04, 6, 20);
      const wp = k.P(hx, yb + 0.34, z0 + 0.72);
      wheel.translate(wp.x, wp.y, wp.z);
      r.add(wheel, C.brass);
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 4;
        r.add(
          beam(
            k.P(hx - Math.cos(a) * 0.48, yb + 0.34, z0 + 0.72 - Math.sin(a) * 0.48),
            k.P(hx + Math.cos(a) * 0.48, yb + 0.34, z0 + 0.72 + Math.sin(a) * 0.48),
            new THREE.Vector3(0, 0, 1),
            0.04,
            0.04,
            0.04,
            0.04,
            0.005,
          ),
          C.brassDark,
        );
      }
      r.add(
        pipe(k.P(x1 - 0.5, yb + 0.15, z0), k.P(x1 - 0.5, yb + 0.15, z0 + 1.1), 0.04, 0.04, 8),
        C.brass,
      );
      r.add(k.drum(x1 - 0.5, yb + 0.15, z0 + 1.1, z0 + 1.2, 0.04, 0.1, 10), C.brass);
      break;
    }
    case "mess": {
      // A dresser of jugs, a keg on its cradle, benches folded to the wall.
      r.box(x0 + 0.3, yb, z0, x0 + 1.8, yb + 0.4, z0 + 0.85, M.timber);
      r.box(x0 + 0.3, yb, z0 + 1.1, x0 + 1.8, yb + 0.25, z0 + 1.15, M.timber, 1, 0);
      for (let j = 0; j < 4; j++)
        r.add(
          k.drum(x0 + 0.5 + j * 0.36, yb + 0.12, z0 + 0.85, z0 + 1.07, 0.09, 0.07, 10),
          (C.cloth[j % C.cloth.length] as THREE.Color).clone().multiplyScalar(0.8),
        );
      r.add(k.drum(x0 + 2.6, yb + 0.25, z0 + 0.3, z0 + 0.9, 0.28, 0.28, 14), C.darkWood);
      r.box(x0 + 2.25, yb + 0.05, z0, x0 + 2.95, yb + 0.45, z0 + 0.3, M.timber);
      r.box(x1 - 2.4, yb, z0 + 0.4, x1 - 0.4, yb + 0.35, z0 + 0.47, C.darkWood);
      r.box(x1 - 2.4, yb, z0 + 0.05, x1 - 0.4, yb + 0.12, z0 + 0.4, C.darkWood, 0.9);
      break;
    }
  }
}

/** The partition at x on a floor, from the back wall to two tiles short of the cut. */
function partition(
  k: Kit,
  x: number,
  yb: number,
  z0: number,
  z1: number,
  face: Face,
  lamps: readonly Lamp[],
): void {
  const c = face === "iron" ? M.iron : face === "brick" ? M.brickSoot : M.plaster;
  k.add(k.block(x - 0.15, yb, z0, x + 0.15, CUT - 2, z1), c.clone().multiplyScalar(0.85), lamps);
  const post = face === "iron" ? C.hull : face === "brick" ? M.brick : M.timber;
  k.add(k.block(x - 0.2, CUT - 2.12, z0, x + 0.2, CUT - 1.98, z1, 0.02), post, lamps);
}

/** The furnace hall, two floors high in the middle of the bottom floor, and its catwalk. */
function hall(k: Kit, x0: number, x1: number): void {
  const r = new Room(k, x0, x1, BACK, Z.f0, Z.c1);
  shell(r, "iron", 31);
  const fx = CX - 0.2;
  const yb = BACK;
  // The furnace set into the back wall: its brick face, the round mouth lit, coals under it.
  r.box(fx - 1.3, yb - 0.4, Z.f0, fx + 1.3, yb + 0.3, Z.f0 + 1.2, M.brickSoot, 1, 0.04);
  r.box(fx - 1.38, yb - 0.4, Z.f0 + 1.2, fx + 1.38, yb + 0.34, Z.f0 + 1.32, C.brassDark, 1, 0.02);
  const mouth = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24);
  mouth.rotateX(Math.PI / 2);
  const mp = k.P(fx, yb + 0.32, Z.f0 + 0.62);
  mouth.translate(mp.x, mp.y, mp.z);
  r.add(mouth, C.brass);
  const fire = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 24);
  fire.rotateX(Math.PI / 2);
  fire.translate(mp.x, mp.y, mp.z + 0.02);
  k.addGlow(fire, GLOW.furnace);
  k.addGlow(k.block(fx - 0.9, yb + 0.3, Z.f0 + 0.1, fx + 0.9, yb + 0.33, Z.f0 + 0.24), GLOW.coals);
  for (let j = 0; j < 10; j++)
    r.add(
      k.ball(
        fx + 1.5 + hash2(j, 1, 2) * 0.6,
        yb + 0.1 + hash2(j, 2, 2) * 0.3,
        Z.f0 + 0.05,
        0.1 + hash2(j, 3, 2) * 0.08,
      ),
      C.coal,
    );
  // The flue's plated foot over it, a riveted half-round up the back wall to the ceiling.
  const top = Z.c1;
  r.add(k.drum(fx, yb - 0.5, Z.f0 + 1.32, top, 0.95, 0.85, 24), C.hull, 0.9);
  for (let z = Z.f0 + 1.8; z < top - 0.2; z += 0.7)
    r.add(k.drum(fx, yb - 0.5, z, z + 0.06, 0.97, 0.97, 24), C.seam);
  r.add(k.drum(fx, yb - 0.5, Z.f0 + 2.6, Z.f0 + 2.72, 1.0, 1.0, 24), C.brassDark);
  r.lamp(fx, yb + 1.4, Z.f0 + 0.6, FIRE, 5.2);
  r.lamp(fx, yb + 1.6, Z.f0 + 2.6, FIRE, 3.6);
  // The stair up to the catwalk against the back wall, east of the furnace: steep, with a rail.
  const steps = 10;
  for (let s = 0; s < steps; s++) {
    const sx = x1 - 0.25 - (s + 1) * 0.15;
    const sz = Z.f0 + ((s + 1) * (Z.f1 - Z.f0)) / steps;
    r.box(sx - 0.15, yb, sz - 0.07, sx + 0.02, yb + 0.48, sz, C.plank, 0.85 + (s % 2) * 0.1, 0);
  }
  r.add(
    beam(
      k.P(x1 - 0.25, yb + 0.5, Z.f0),
      k.P(x1 - 1.85, yb + 0.5, Z.f1),
      new THREE.Vector3(0, 1, 0),
      0.05,
      0.18,
      0.05,
      0.18,
      0.01,
    ),
    C.timber,
  );
  r.add(
    pipe(
      k.P(x1 - 0.25, yb + 0.48, Z.f0 + 0.8),
      k.P(x1 - 1.85, yb + 0.48, Z.f1 + 0.8),
      0.025,
      0.025,
      5,
    ),
    C.brassDark,
  );
  r.done();
  // The catwalk across the hall's front at the second floor, two deep, with a rail behind.
  const lamps = r.lamps;
  for (let y = CUT - 2, j = 0; y < CUT - 0.02; y += 0.32, j++)
    shade(
      k.add(k.block(x0, y + 0.015, Z.f1 - 0.06, x1, Math.min(CUT, y + 0.31), Z.f1), C.plank, lamps),
      0.82 + hash2(j, 9, 4) * 0.28,
    );
  for (let x = x0 + 0.3; x < x1; x += 0.9)
    k.add(
      k.block(x - 0.06, CUT - 2, Z.f1 - 0.25, x + 0.06, CUT - 0.05, Z.f1 - 0.06),
      C.darkWood,
      lamps,
    );
  for (let x = x0 + 0.15; x <= x1 - 0.1; x += 0.7)
    k.add(
      k.block(x - 0.03, CUT - 2.04, Z.f1, x + 0.03, CUT - 1.98, Z.f1 + 0.55),
      C.hullDark,
      lamps,
    );
  k.add(k.block(x0, CUT - 2.05, Z.f1 + 0.5, x1, CUT - 1.97, Z.f1 + 0.56), C.brassDark, lamps);
}

/** A room jutting a tile past the cut on brackets: its floor, a rail, its open sides and a roof. */
function jut(
  k: Kit,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  face: Face,
  lamps: readonly Lamp[],
): void {
  const y1 = CUT + 1;
  for (let x = x0, j = 0; x < x1 - 0.02; x += 0.34, j++)
    shade(
      k.add(
        k.block(x + 0.015, CUT - 0.02, z0 - 0.06, Math.min(x1, x + 0.33), y1, z0),
        C.roomFloor,
        lamps,
      ),
      0.84 + hash2(j, 7, 4) * 0.26,
    );
  k.add(k.block(x0 - 0.05, CUT, z0 - 0.24, x1 + 0.05, y1 + 0.05, z0 - 0.06), C.darkWood);
  for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2])
    k.add(
      beam(
        k.P(x, y1 - 0.1, z0 - 0.24),
        k.P(x, CUT + 0.02, z0 - 1.2),
        new THREE.Vector3(1, 0, 0),
        0.12,
        0.14,
        0.1,
        0.12,
        0.02,
      ),
      C.timber,
    );
  for (let x = x0 + 0.08; x <= x1; x += 0.42)
    k.add(k.block(x - 0.025, y1 - 0.06, z0, x + 0.025, y1 - 0.01, z0 + 0.55), C.timber);
  k.add(k.block(x0, y1 - 0.07, z0 + 0.52, x1, y1, z0 + 0.58), C.timber);
  const post = face === "brick" ? M.brick : M.timber;
  for (const x of [x0 + 0.06, x1 - 0.06])
    k.add(k.block(x - 0.06, y1 - 0.12, z0, x + 0.06, y1, z1 - 0.1), post);
  // A pent roof over it, down from the slab's front.
  k.add(
    k.hullOf([
      [x0 - 0.1, CUT, z1 + 0.25],
      [x1 + 0.1, CUT, z1 + 0.25],
      [x0 - 0.1, y1 + 0.2, z1 - 0.12],
      [x1 + 0.1, y1 + 0.2, z1 - 0.12],
      [x0 - 0.1, CUT, z1 + 0.17],
      [x1 + 0.1, CUT, z1 + 0.17],
      [x0 - 0.1, y1 + 0.2, z1 - 0.2],
      [x1 + 0.1, y1 + 0.2, z1 - 0.2],
    ]),
    M.shingle,
  );
}

/** The three floors: walls, rooms and partitions, the slabs and their fronts, ladders, the juts. */
function rooms(k: Kit): void {
  const HW = 10.3;
  const HE = 15.3;
  const floors: {
    z0: number;
    z1: number;
    face: Face;
    walls: number[];
    kinds: (Kind | "hall")[];
  }[] = [
    { z0: Z.f0, z1: Z.c0, face: "iron", walls: [HW, HE], kinds: ["stores", "hall", "vault"] },
    { z0: Z.f1, z1: Z.c1, face: "brick", walls: [HW, HE], kinds: ["forge", "hall", "workshop"] },
    { z0: Z.f2, z1: Z.c2, face: "plaster", walls: [9.2, 14.2], kinds: ["loft", "chart", "mess"] },
  ];
  const lit: Lamp[][] = [];
  for (const [i, f] of floors.entries()) {
    const [wa, wb] = f.walls as [number, number];
    const spans: [number, number][] = [
      [CX - 8, wa],
      [wa, wb],
      [wb, CX + 8],
    ];
    const lamps: Lamp[] = [];
    for (const [j, kind] of f.kinds.entries()) {
      if (kind === "hall") continue;
      const [x0, x1] = spans[j] as [number, number];
      const yb = kind === "vault" ? VAULT_BACK : BACK;
      const r = new Room(
        k,
        Math.max(x0, wallX(yb, f.z0 + 1, -1)),
        Math.min(x1, wallX(yb, f.z0 + 1, 1)),
        yb,
        f.z0,
        f.z1,
      );
      shell(r, f.face, i * 10 + j, j === 0, j === 2);
      fill(r, kind);
      r.done();
      lamps.push(...r.lamps);
    }
    // One light a floor for the figures aboard, in front of its middle.
    k.lights.push(k.P(i === 2 ? CX : CX - 3.5, CUT - 1.0, (f.z0 + f.z1) / 2));
    if (i === 0) hall(k, HW, HE);
    // The inside of the drum's wall round this floor, lit by its rooms.
    k.add(
      revolve(
        k,
        rowsBetween(f.z0, f.z1, -WALL),
        (_z, r) => [cutAngle(r), TAU - cutAngle(r)],
        56,
        false,
      ),
      C.bulkhead.clone().multiplyScalar(1.15),
      lamps,
    );
    // The hall's walls stand two floors high; the third floor's stand over neither.
    if (i === 0)
      for (const x of f.walls)
        partition(k, x, x === HE ? VAULT_BACK : BACK, Z.f0, Z.c1, "iron", lamps);
    if (i === 2) for (const x of f.walls) partition(k, x, BACK, f.z0, f.z1, f.face, lamps);
    lit.push(lamps);
  }
  k.lights.push(k.P(CX - 0.2, CUT - 1.0, Z.f0 + 1.6));
  // The slabs between floors, each with its front on the cut: plated, a strake, studs.
  for (const [i, [z0, z1]] of (
    [
      [Z.c0, Z.f1],
      [Z.c1, Z.f2],
      [Z.c2, Z.f3],
    ] as const
  ).entries()) {
    if (i === 0) {
      // Over the furnace hall only the catwalk's two tiles; the second floor's slab either side.
      const r = rIn(z0) + 0.05;
      k.add(piece(k, z0, z1 - 0.04, r, null, HW, VAULT_BACK - 0.3), C.seam);
      k.add(piece(k, z0, z1 - 0.04, r, HE, null, VAULT_BACK - 0.3), C.seam);
      k.add(band(k, z0, z1 - 0.04, r, CUT - 2, CUT), C.seam);
    } else k.add(slab(k, z0, z1 - 0.04, rIn(z0) + 0.05), C.seam);
    const xl = wallX(CUT, z0, -1) - 0.1;
    const xr = wallX(CUT, z0, 1) + 0.1;
    k.add(
      k.block(xl, CUT - 0.06, z0 - 0.02, xr, CUT + 0.05, z1 - 0.02, 0.015),
      i === 2 ? M.timber : C.hull,
    );
    k.add(k.block(xl, CUT + 0.03, z0 + 0.04, xr, CUT + 0.08, z0 + 0.12, 0.01), C.strake);
    for (let x = xl + 0.3; x < xr; x += 0.6)
      k.add(stud(k, x, CUT + 0.06, (z0 + z1) / 2 + 0.03, 0.035), C.brassDark);
  }
  const xl = wallX(CUT, Z.f0, -1) - 0.1;
  const xr = wallX(CUT, Z.f0, 1) + 0.1;
  k.add(k.block(xl, CUT - 0.05, Z.belly - 0.05, xr, CUT + 0.06, Z.f0, 0.015), C.hull);
  // Ladders between floors, at different columns, against the back walls.
  ladder(k, 7.4, BACK, Z.f1, Z.f2 + 0.3, 0.12, lit[1]);
  ladder(k, 16.6, BACK, Z.f2, Z.f3 + 0.3, 0.12, lit[2]);
  // One room on the second floor and one on the third jut a tile past the cut.
  jut(k, 6.9, 9.3, Z.f1, Z.c1, "brick", lit[1] ?? []);
  jut(k, 16.9, 19.2, Z.f2, Z.c2, "plaster", lit[2] ?? []);
}

// ---------------------------------------------------------------------------
// The terrace on top of the cut, and the dome

/** The terrace's floor at 9.5: open planking two deep along the cut, under the houses behind it. */
function terrace(k: Kit): void {
  const z = Z.f3;
  const lamps: Lamp[] = [
    { at: k.P(8.2, 5.2, 11.2), color: LAMP, reach: 3.2 },
    { at: k.P(11.6, 5.2, 11.2), color: LAMP, reach: 3.0 },
    { at: k.P(18.3, 5.2, 11.2), color: LAMP, reach: 3.0 },
  ];
  // The floor under the houses and the planking in front, out to the rim.
  for (let y = DOME_CHORD, j = 0; y < CUT - 0.02; y += 0.34, j++) {
    const ym = Math.min(CUT, y + 0.33);
    const r = rOut(Z.rim) - 0.05;
    const half = Math.sqrt(Math.max(0, r * r - Math.max(Math.abs(y - CY), Math.abs(ym - CY)) ** 2));
    shade(
      k.add(
        k.block(CX - half, y + 0.015, z - 0.07, CX + half, ym, z),
        j % 2 ? M.bare : C.plank,
        y > 5.9 ? undefined : lamps,
      ),
      0.82 + hash2(j, 13, 4) * 0.28,
    );
  }
  // Joists under the planking's front edge, and the rail along it.
  const rr = rOut(Z.rim) - 0.15;
  const half = Math.sqrt(rr * rr - (CUT - CY) ** 2);
  k.add(k.block(CX - half, CUT - 0.12, z - 0.26, CX + half, CUT + 0.04, z - 0.06), C.darkWood);
  for (let x = CX - half + 0.1; x <= CX + half; x += 0.55)
    k.add(k.block(x - 0.03, CUT - 0.07, z, x + 0.03, CUT - 0.01, z + 0.55), M.timber);
  k.add(
    pipe(
      k.P(CX - half, CUT - 0.04, z + 0.55),
      k.P(CX + half, CUT - 0.04, z + 0.55),
      0.035,
      0.035,
      6,
    ),
    M.timber,
  );
  k.add(
    pipe(k.P(CX - half, CUT - 0.04, z + 0.28), k.P(CX + half, CUT - 0.04, z + 0.28), 0.02, 0.02, 5),
    M.timber,
  );
  // The rail's ends, round the rim to the houses.
  for (const s of [-1, 1] as const) {
    const pts: V[] = [];
    for (let y = CUT; y >= DOME_CHORD - 0.01; y -= 0.9) {
      const h = Math.sqrt(Math.max(0, rr * rr - (y - CY) ** 2));
      const x = CX + s * h;
      k.add(k.block(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + 0.55), M.timber);
      pts.push(k.P(x, y, z + 0.55));
    }
    for (let i = 0; i + 1 < pts.length; i++)
      k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.03, 0.03, 5), M.timber);
  }
  // The three cut-open houses, of different widths, gables to the front, bunks inside.
  const houses: { x0: number; x1: number; wall: THREE.Color; roof: THREE.Color; seed: number }[] = [
    { x0: 6.4, x1: 10.0, wall: M.plaster, roof: M.roofRed, seed: 1 },
    { x0: 10.3, x1: 13.0, wall: M.bare, roof: M.roofTeal, seed: 2 },
    { x0: 17.1, x1: 19.6, wall: M.plasterOld, roof: M.roofGold, seed: 3 },
  ];
  for (const h of houses) openHouse(k, h.x0, h.x1, h.wall, h.roof, h.seed, lamps);
  // The dome's section between the houses and the tower, faced in timber.
  for (const [x0, x1] of [
    [13.0, TOWER.x - TOWER.foot + 0.1],
    [TOWER.x + TOWER.foot - 0.1, 17.1],
    [10.0, 10.3],
  ] as const)
    k.add(
      k.block(
        x0,
        DOME_CHORD - 0.12,
        z,
        x1,
        DOME_CHORD + 0.02,
        Math.min(domeZ(x0, DOME_CHORD), domeZ(x1, DOME_CHORD)) + 0.1,
      ),
      M.timber,
      lamps,
    );
}

/** A house on the terrace with its front cut away: back and side walls, a gable roof, two bunks. */
function openHouse(
  k: Kit,
  x0: number,
  x1: number,
  wall: THREE.Color,
  roof: THREE.Color,
  seed: number,
  lamps: readonly Lamp[],
): void {
  const y0 = DOME_CHORD;
  const y1 = 6.0;
  const z0 = Z.f3;
  const eave = 12.5;
  const ridge = 13.0;
  const xm = (x0 + x1) / 2;
  const p = new Part(k, xm, (y0 + y1) / 2, 0, lamps);
  // Back wall up into the gable, the side walls in section, posts at the front corners.
  p.add(
    k.hullOf([
      [x0, y0, z0],
      [x1, y0, z0],
      [x0, y0, eave],
      [x1, y0, eave],
      [xm, y0, ridge - 0.1],
      [x0, y0 + 0.12, z0],
      [x1, y0 + 0.12, z0],
      [x0, y0 + 0.12, eave],
      [x1, y0 + 0.12, eave],
      [xm, y0 + 0.12, ridge - 0.1],
    ]),
    wall,
    0.92,
  );
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.9)
    p.box(x - 0.06, y0 + 0.12, z0, x + 0.06, y0 + 0.17, eave, M.timber, 0.85, 0);
  p.box(x0, y0 + 0.12, z0 + 1.45, x1, y0 + 0.17, z0 + 1.55, M.timber, 0.85, 0);
  for (const [a, b] of [
    [x0, x0 + 0.14],
    [x1 - 0.14, x1],
  ] as const)
    p.box(a, y0, z0, b, y1, eave, wall, 0.8);
  for (const x of [x0 + 0.07, x1 - 0.07])
    p.box(x - 0.09, y1 - 0.18, z0, x + 0.09, y1, eave, M.timber);
  p.box(x0, y1 - 0.16, eave - 0.18, x1, y1, eave, M.timber);
  // The roof: two slabs from the eaves to the ridge, running back to the dome, the ridge capped.
  const o = 0.16;
  const slabOf = (pts: P3[]): void => {
    p.add(k.hullOf([...pts, ...pts.map(([x, y, z]): P3 => [x, y, z - 0.09])]), roof);
  };
  slabOf([
    [x0 - o, y0 - 0.1, eave - 0.05],
    [x0 - o, y1 + o, eave - 0.05],
    [xm, y0 - 0.1, ridge],
    [xm, y1 + o, ridge],
  ]);
  slabOf([
    [x1 + o, y0 - 0.1, eave - 0.05],
    [x1 + o, y1 + o, eave - 0.05],
    [xm, y0 - 0.1, ridge],
    [xm, y1 + o, ridge],
  ]);
  p.box(
    xm - 0.05,
    y0 - 0.1,
    ridge - 0.03,
    xm + 0.05,
    y1 + o,
    ridge + 0.04,
    roof.clone().multiplyScalar(0.68),
  );
  // The gable's front in section: the rafters' ends and a collar beam.
  p.add(
    beam(
      k.P(x0 + 0.05, y1 - 0.05, eave),
      k.P(xm, y1 - 0.05, ridge - 0.08),
      new THREE.Vector3(0, 0, 1),
      0.12,
      0.12,
      0.1,
      0.1,
      0.02,
    ),
    M.timber,
  );
  p.add(
    beam(
      k.P(x1 - 0.05, y1 - 0.05, eave),
      k.P(xm, y1 - 0.05, ridge - 0.08),
      new THREE.Vector3(0, 0, 1),
      0.12,
      0.12,
      0.1,
      0.1,
      0.02,
    ),
    M.timber,
  );
  // Bunks against the back wall, two high, blankets in the dyes.
  for (let x = x0 + 0.25, j = 0; x + 1.15 < x1 - 0.15; x += 1.35, j++) {
    for (const xx of [x, x + 1.12])
      p.box(xx, y0 + 0.15, z0, xx + 0.06, y0 + 0.65, z0 + 1.35, C.darkWood);
    for (const [b, zb] of [
      [0, z0 + 0.25],
      [1, z0 + 0.9],
    ] as const) {
      p.box(x, y0 + 0.12, zb, x + 1.18, y0 + 0.62, zb + 0.07, C.darkWood);
      p.box(
        x + 0.32,
        y0 + 0.13,
        zb + 0.07,
        x + 1.12,
        y0 + 0.6,
        zb + 0.16,
        C.cloth[(seed + j * 2 + b) % C.cloth.length] as THREE.Color,
      );
      p.box(x + 0.06, y0 + 0.16, zb + 0.07, x + 0.28, y0 + 0.5, zb + 0.18, C.trim, 1.05, 0.03);
    }
  }
  // A lamp hung from the collar, and a window high in the back wall's gable.
  p.box(xm - 0.015, y1 - 0.9, eave - 0.6, xm + 0.015, y1 - 0.87, eave - 0.1, C.hullDark, 1, 0);
  p.glow(k.ball(xm, y1 - 0.88, eave - 0.66, 0.09), GLOW.lamp);
  p.glow(
    k.block(xm - 0.18, y0 + 0.125, eave - 0.2, xm + 0.18, y0 + 0.135, eave + 0.2),
    GLOW.window.clone().multiplyScalar(0.7),
  );
  p.done();
}

/** A spherical shell over the drum (rows of radius from the crown out), clipped to the chord. */
function domeShell(k: Kit, rhos: readonly number[], cols: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const centre = k.P(CX, CY, Z.crown - SPHERE);
  for (const rho of rhos) {
    const a = chordAngle(Math.max(rho, 1e-3), DOME_CHORD);
    for (let j = 0; j <= cols; j++) {
      const [x, y] = onRing(a + ((TAU - 2 * a) * j) / cols, rho);
      const p = k.P(x, y, domeZ(CX + rho, CY));
      pos.push(p.x, p.y, p.z);
      const n = p.clone().sub(centre).normalize();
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
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function dome(k: Kit): void {
  const rhos = [0.5, 1.0, 1.5, 2.1, 2.8, 3.5, 4.2, 4.9, 5.6, 6.3, 6.9, 7.4, DOME_R];
  k.add(domeShell(k, rhos, 56), C.hull.clone().multiplyScalar(0.95));
  for (const rho of [3.2, 5.4, 7.2]) {
    const a = chordAngle(rho, DOME_CHORD);
    const z = domeZ(CX + rho, CY);
    k.add(
      revolve(
        k,
        [
          [z + 0.01, rho - 0.05],
          [z + 0.04, rho + 0.05],
        ],
        () => [a, TAU - a],
        48,
      ),
      C.seam,
    );
  }
  for (let j = 0; j < 14; j++) {
    const a = (j / 14) * TAU + 0.1;
    const pts: V[] = [];
    for (let rho = 1.4; rho <= DOME_R; rho += 0.9) {
      const [x, y] = onRing(a, rho);
      if (y > DOME_CHORD - 0.05) break;
      pts.push(k.P(x, y, domeZ(x, y) + 0.03));
    }
    for (let i = 0; i + 1 < pts.length; i++)
      k.add(pipe(pts[i] as V, pts[i + 1] as V, 0.045, 0.045, 5), C.hullDark);
  }
}

// ---------------------------------------------------------------------------
// The ramp

/** The door's opening on the east or west: its jambs and lintel, a lamp over it. */
function doorway(k: Kit, side: Edge | null): void {
  const door = doorOf(side);
  if (!door) return;
  const [a0, a1] = door;
  for (const a of [a0, a1]) {
    const [x, y] = onRing(a, rOut(1.5) + 0.03);
    const [xi, yi] = onRing(a, rIn(1.5) - 0.02);
    k.add(
      k.hullOf([
        [x, y, Z.f0],
        [xi, yi, Z.f0],
        [x, y, DOOR_TOP],
        [xi, yi, DOOR_TOP],
        [x + 0.1, y, Z.f0],
        [x + 0.1, y, DOOR_TOP],
      ]),
      C.brassDark,
    );
  }
  k.add(
    revolve(
      k,
      [
        [DOOR_TOP - 0.02, rOut(DOOR_TOP) + 0.08],
        [DOOR_TOP + 0.24, rOut(DOOR_TOP) + 0.08],
      ],
      () => [a0 - 0.03, a1 + 0.03],
      6,
    ),
    C.brassDark,
  );
  // On the west the door's north end is behind the stores' back wall: a bulkhead closes it.
  if (side === "west") k.add(k.block(4.4, 2.6, Z.f0, 7.6, BACK - 0.1, Z.c0), C.bulkhead);
  const [lx, ly] = onRing((a0 + a1) / 2, rOut(DOOR_TOP) + 0.22);
  k.add(
    k.block(lx - 0.1, ly - 0.1, DOOR_TOP + 0.28, lx + 0.1, ly + 0.1, DOOR_TOP + 0.58, 0.02),
    C.brass,
  );
  k.addGlow(k.ball(lx, ly, DOOR_TOP + 0.43, 0.08), GLOW.lamp);
}

/** The ramp: the panel dropped from the door and the gangway out to the sim's ramp, or from the cut. */
export function ramp(k: Kit, side: Edge | null, size: CitySize): void {
  if (side === "east" || side === "west") {
    const door = doorOf(side) as readonly [number, number];
    const am = (door[0] + door[1]) / 2;
    const r = rOut(Z.f0) + 0.05;
    const out = new THREE.Vector3(Math.sin(am), 0, Math.cos(am));
    const across = new THREE.Vector3(Math.cos(am), 0, -Math.sin(am));
    const [hx, hy] = onRing(am, r);
    const hinge = k.P(hx, hy, Z.f0 - 0.08);
    const run = Math.sqrt(PANEL * PANEL - (Z.f0 - GANGWAY_Z) ** 2);
    const foot = hinge
      .clone()
      .addScaledVector(out, run)
      .setY(GANGWAY_Z - 0.08);
    const half = ((door[1] - door[0]) * r) / 2;
    // The panel, plated iron underneath, cleats across its face, its chains to the lintel.
    sunLift(
      k.add(beam(hinge, foot, across, half * 2, 0.16, half * 2, 0.16, 0.04), C.hull),
      IRON_LIFT,
    );
    for (let j = 1; j < 8; j++) {
      const p = hinge
        .clone()
        .lerp(foot, j / 8)
        .add(new THREE.Vector3(0, 0.1, 0));
      k.add(
        beam(
          p.clone().addScaledVector(across, -half + 0.1),
          p.clone().addScaledVector(across, half - 0.1),
          out,
          0.07,
          0.05,
          0.07,
          0.05,
          0.01,
        ),
        C.plank,
      );
    }
    for (const s of [-1, 1]) {
      const e = hinge.clone().addScaledVector(across, s * (half - 0.05));
      const top = e
        .clone()
        .add(new THREE.Vector3(0, DOOR_TOP - Z.f0, 0))
        .addScaledVector(out, 0.1);
      k.add(
        pipe(
          top,
          foot
            .clone()
            .addScaledVector(across, s * (half - 0.05))
            .add(new THREE.Vector3(0, 0.1, 0)),
          0.018,
          0.018,
          4,
        ),
        C.hullDark,
      );
    }
    k.add(
      pipe(
        hinge.clone().addScaledVector(across, -half),
        hinge.clone().addScaledVector(across, half),
        0.12,
        0.12,
        10,
      ),
      C.brassDark,
    );
    // The gangway: boards on trestles from the panel's foot to the sim's ramp.
    const path = rampPath(side, size);
    for (let i = 1; i + 1 < path.length; i++) gangway(k, path[i] as P3, path[i + 1] as P3, 3.0);
    return;
  }
  if (side === "south") {
    const x0 = 11.5;
    const x1 = 14.5;
    const n = 8;
    for (let j = 0; j < n; j++) {
      const y = CUT + 0.08 + j * 0.25;
      const z = Z.f0 * (1 - (j + 1) / n) + 0.02;
      shade(
        k.add(k.block(x0, y, z - 0.06, x1, y + 0.23, z + 0.02), C.plank),
        0.85 + (j % 2) * 0.12,
      );
    }
    for (const x of [x0 + 0.05, x1 - 0.05]) {
      k.add(
        beam(
          k.P(x, CUT, Z.f0 - 0.1),
          k.P(x, CUT + 2.1, -0.05),
          new THREE.Vector3(1, 0, 0),
          0.1,
          0.16,
          0.1,
          0.16,
          0.02,
        ),
        C.darkWood,
      );
      k.add(pipe(k.P(x, CUT, Z.f0 + 0.7), k.P(x, CUT + 2.0, 0.6), 0.025, 0.025, 5), M.timber);
    }
  }
}

/** A run of gangway `w` wide between two points: boards across, stringers, trestles, a hand rope. */
function gangway(k: Kit, a: P3, b: P3, w: number): void {
  const A = k.P(...a);
  const B = k.P(...b);
  const along = new THREE.Vector3().subVectors(B, A);
  const len = along.length();
  along.normalize();
  const across = new THREE.Vector3(-along.z, 0, along.x).normalize();
  const n = Math.max(2, Math.round(len / 0.32));
  for (let i = 0; i < n; i++) {
    const c = A.clone().lerp(B, (i + 0.5) / n);
    shade(
      k.add(
        beam(
          c.clone().addScaledVector(across, -w / 2),
          c.clone().addScaledVector(across, w / 2),
          along,
          0.06,
          0.28,
          0.06,
          0.28,
          0.01,
        ),
        C.plank,
      ),
      0.82 + hash2(i, Math.round(a[0]), 5) * 0.28,
    );
  }
  for (const s of [-1, 1]) {
    const o = across.clone().multiplyScalar((s * w) / 2);
    k.add(
      beam(
        A.clone()
          .add(o)
          .add(new THREE.Vector3(0, -0.08, 0)),
        B.clone()
          .add(o)
          .add(new THREE.Vector3(0, -0.08, 0)),
        across,
        0.08,
        0.14,
        0.08,
        0.14,
        0.01,
      ),
      C.darkWood,
    );
    const posts: V[] = [];
    for (let i = 0; i <= 2; i++) {
      const p = A.clone()
        .lerp(B, i / 2)
        .add(o);
      k.add(
        beam(
          p.clone().setY(0),
          p.clone().add(new THREE.Vector3(0, 0.7, 0)),
          along,
          0.07,
          0.07,
          0.06,
          0.06,
          0.01,
        ),
        C.timber,
      );
      posts.push(p.clone().add(new THREE.Vector3(0, 0.68, 0)));
    }
    for (let i = 0; i + 1 < posts.length; i++)
      k.add(pipe(posts[i] as V, posts[i + 1] as V, 0.02, 0.02, 4), C.rope);
  }
}

/** The drum and everything in it: wall, rooms, terrace, dome and door. */
export function buildDrum(k: Kit, side: Edge | null): void {
  wall(k, side);
  doorway(k, side);
  rooms(k);
  terrace(k);
  dome(k);
}
