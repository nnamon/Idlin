// Mockup B for #976, the Bearer: throwaway lookdev, not for merging. `?3d&mock=b` builds this
// city in place of `cityOf`. A long iron carriage on the sim's 26 by 8 hull, a four-floor load of
// rooms and houses on its back from the stern to x 15, the open working deck with the winch, the
// head with the helm and chart room, and the lamp held out ahead on a lattice boom. The near
// side is cut open through every floor. Tile x east and y south from the hull's north-west
// corner, z up, as in the rest of the 3D city.

import * as THREE from "three";
import { bellyOf, type Leg, legsOf, planOf, walkingLeg } from "../landing/city.ts";
import { SHEAR } from "../landing/project.ts";
import type { City3 } from "./city.ts";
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
import { fill, type Kind, Room } from "./city-rooms.ts";
import { CitySky, type Stack } from "./city-sky.ts";
import type { Stand3 } from "./frame.ts";
import { col, glowing, hash2 } from "./look.ts";

const params =
  typeof location === "undefined" ? new URLSearchParams() : new URLSearchParams(location.search);
/** Which mockup stands in for the city (`?mock=b`), and the lookdev camera (`?mockview=`). */
export const MOCK = params.get("mock");
export const MOCK_VIEW = params.get("mockview");

type P2 = readonly [number, number];
type P3 = readonly [number, number, number];

const W = 26;
const H = 8;
/** The back wall of every cut room: rooms are 3 deep, the front two tiles clear. */
const YB = 5;
/** Floor tops of the four floors, and the undersides of the slabs over the first three. */
export const FLOORS = [1.75, 4.5, 7.5, 10.5] as const;
const CEIL = [4.2, 7.2, 10.2] as const;
/** The lamp: the boom's foot, its bend and its tip, and the lantern on the tip. */
const BOOM: readonly [P3, P3, P3] = [
  [17, 4, 5.3],
  [19.4, 4, 12.9],
  [27.5, 4, 14.3],
];
const LANTERN = { x: 27.5, y: 4, gallery: 14.55, glass0: 14.75, glass1: 16.15, cap: 17 };
/** Walking, the hull rides a tile higher than parked: belly 2.5. The sim's walk rises 0.4. */
const RIDE_SCALE = 2.5;

const dull = (c: THREE.Color, k = 0.86): THREE.Color => c.clone().multiplyScalar(k);
const M = {
  brick: dull(C.walls[1] as THREE.Color, 0.74),
  plaster: (C.walls[0] as THREE.Color).clone(),
  ochre: (C.walls[2] as THREE.Color).clone(),
  boards: col("#8d6c48"),
  greyBoards: col("#7d7266"),
  canvas: (C.cloth[3] as THREE.Color).clone(),
  roofR: dull(C.roofs[0] as THREE.Color),
  roofT: dull(C.roofs[1] as THREE.Color),
  roofG: dull(C.roofs[2] as THREE.Color),
  tin: col("#6e7a78"),
};

/** Solids that share one room's lamps, baked when the room is done. */
class Lit {
  readonly parts: [THREE.BufferGeometry, THREE.Color, number][] = [];
  readonly lamps: Lamp[] = [];
  readonly k: Kit;
  constructor(k: Kit) {
    this.k = k;
  }
  add(g: THREE.BufferGeometry, c: THREE.Color, t = 1): void {
    this.parts.push([g, c, t]);
  }
  lamp(x: number, y: number, z: number, color = LAMP, reach = 5): void {
    this.lamps.push({ at: this.k.P(x, y, z), color, reach });
  }
  done(): void {
    for (const [g, c, t] of this.parts) shade(this.k.add(g, c, this.lamps), t);
  }
}

// ---------------------------------------------------------------------------
// Small builds

/** Planks along x over a floor, in strakes of mixed length and tone. */
function planks(
  r: Lit,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  c: THREE.Color = C.roomFloor,
  seed = 0,
  w = 0.34,
): void {
  let j = 0;
  for (let y = y0; y < y1 - 0.05; y += w, j++)
    for (let x = x0, i = 0; x < x1 - 0.05; i++) {
      const xe = Math.min(x1, x + 1.3 + hash2(i, j, seed) * 1.9);
      r.add(
        r.k.block(x + 0.015, y + 0.015, z - 0.05, xe - 0.015, Math.min(y1, y + w) - 0.015, z),
        c,
        0.82 + hash2(i, j, seed + 3) * 0.28,
      );
      x = xe;
    }
}

/** Courses of brick, block or plate on a south face at y, over a darker backing. */
function coursesS(
  r: Lit,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  c: THREE.Color,
  row: number,
  unit: number,
  seed: number,
): void {
  r.add(r.k.block(x0, y - 0.1, z0, x1, y, z1), c.clone().multiplyScalar(0.5));
  const rows = Math.max(1, Math.round((z1 - z0) / row));
  const rh = (z1 - z0) / rows;
  for (let j = 0; j < rows; j++) {
    let x = x0 - (j % 2 ? unit * 0.5 : 0);
    for (let i = 0; x < x1 - 0.02; i++) {
      const u = unit * (0.8 + hash2(i, j, seed) * 0.4);
      const a = Math.max(x0, x) + 0.018;
      const b = Math.min(x1, x + u) - 0.018;
      if (b - a > 0.05)
        r.add(
          r.k.block(a, y, z0 + j * rh + 0.018, b, y + 0.03, z0 + (j + 1) * rh - 0.018),
          c,
          0.8 + hash2(i, j, seed + 5) * 0.34,
        );
      x += u;
    }
  }
}

/** The same on an east face at x. */
function coursesE(
  r: Lit,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  x: number,
  c: THREE.Color,
  row: number,
  unit: number,
  seed: number,
): void {
  r.add(r.k.block(x - 0.1, y0, z0, x, y1, z1), c.clone().multiplyScalar(0.5));
  const rows = Math.max(1, Math.round((z1 - z0) / row));
  const rh = (z1 - z0) / rows;
  for (let j = 0; j < rows; j++) {
    let y = y0 - (j % 2 ? unit * 0.5 : 0);
    for (let i = 0; y < y1 - 0.02; i++) {
      const u = unit * (0.8 + hash2(i, j, seed) * 0.4);
      const a = Math.max(y0, y) + 0.018;
      const b = Math.min(y1, y + u) - 0.018;
      if (b - a > 0.05)
        r.add(
          r.k.block(x, a, z0 + j * rh + 0.018, x + 0.03, b, z0 + (j + 1) * rh - 0.018),
          c,
          0.8 + hash2(i, j, seed + 5) * 0.34,
        );
      y += u;
    }
  }
}

/** Upright boards on a south face, each its own tone, their tops under `top(x)`. */
function boardsS(
  r: Lit,
  x0: number,
  x1: number,
  z0: number,
  top: (x: number) => number,
  y: number,
  c: THREE.Color,
  seed: number,
  w = 0.3,
): void {
  for (let x = x0, i = 0; x < x1 - 0.03; x += w, i++) {
    const xe = Math.min(x1, x + w);
    const a = x + 0.012;
    const b = xe - 0.012;
    r.add(
      r.k.hullOf([
        [a, y - 0.06, z0],
        [b, y - 0.06, z0],
        [a, y, z0],
        [b, y, z0],
        [a, y - 0.06, top(a)],
        [b, y - 0.06, top(b)],
        [a, y, top(a)],
        [b, y, top(b)],
      ]),
      c,
      0.8 + hash2(i, 7, seed) * 0.34,
    );
  }
}

/** Upright boards on an east face at x. */
function boardsE(
  r: Lit,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  x: number,
  c: THREE.Color,
  seed: number,
  w = 0.3,
): void {
  for (let y = y0, i = 0; y < y1 - 0.03; y += w, i++)
    r.add(
      r.k.block(x - 0.06, y + 0.012, z0, x, Math.min(y1, y + w) - 0.012, z1),
      c,
      0.8 + hash2(i, 9, seed) * 0.34,
    );
}

/** A window on a south face, centred at x, its sill at z: trim, glass, a bar, lit or dark. */
function windowS(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w = 0.22,
  tall = 0.5,
  lit = false,
): void {
  k.add(k.block(x - w - 0.05, y, z - 0.05, x + w + 0.05, y + 0.03, z + tall + 0.05), C.trim);
  const g = k.block(x - w, y + 0.03, z, x + w, y + 0.04, z + tall);
  if (lit) k.addGlow(g, GLOW.window.clone().multiplyScalar(0.8));
  else k.add(g, C.glass);
  k.add(k.block(x - 0.018, y + 0.04, z, x + 0.018, y + 0.05, z + tall), C.timber);
  k.add(k.block(x - w - 0.08, y, z - 0.09, x + w + 0.08, y + 0.09, z - 0.04), C.timber);
}

/** The same on an east face, centred at y. */
function windowE(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w = 0.24,
  tall = 0.5,
  lit = false,
): void {
  k.add(k.block(x, y - w - 0.05, z - 0.05, x + 0.03, y + w + 0.05, z + tall + 0.05), C.trim);
  const g = k.block(x + 0.03, y - w, z, x + 0.04, y + w, z + tall);
  if (lit) k.addGlow(g, GLOW.window.clone().multiplyScalar(0.8));
  else k.add(g, C.glass);
  k.add(k.block(x + 0.04, y - 0.018, z, x + 0.05, y + 0.018, z + tall), C.timber);
  k.add(k.block(x, y - w - 0.08, z - 0.09, x + 0.09, y + w + 0.08, z - 0.04), C.timber);
}

/** A door on an east face, centred at y. */
function doorE(k: Kit, x: number, y: number, z: number, tall = 1.5): void {
  k.add(k.block(x, y - 0.42, z, x + 0.04, y + 0.42, z + tall + 0.08), C.timber);
  k.add(k.block(x + 0.04, y - 0.34, z, x + 0.06, y + 0.34, z + tall), C.darkWood);
  k.add(k.ball(x + 0.07, y + 0.22, z + tall * 0.5, 0.04), C.brass);
}

/** A beam between hull points. */
function strut(
  k: Kit,
  a: P3,
  b: P3,
  w: number,
  c: THREE.Color,
  s: V = new THREE.Vector3(0, 0, 1),
): THREE.BufferGeometry {
  return k.add(beam(k.P(...a), k.P(...b), s, w, w, w, w, Math.min(0.05, w * 0.2)), c);
}

/** A rope or rod between hull points. */
function line(k: Kit, a: P3, b: P3, r: number, c: THREE.Color): void {
  k.add(pipe(k.P(...a), k.P(...b), r, r, 6), c);
}

/** A rail of posts and a top rail along a line at height z, from a to b. */
function rail(k: Kit, a: P2, b: P2, z: number, h = 0.75, c: THREE.Color = C.timber): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(len / 0.9));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    k.add(k.block(x - 0.035, y - 0.035, z, x + 0.035, y + 0.035, z + h), c);
  }
  line(k, [a[0], a[1], z + h], [b[0], b[1], z + h], 0.045, c);
  line(k, [a[0], a[1], z + h * 0.5], [b[0], b[1], z + h * 0.5], 0.025, c);
}

/** Cloth hung on a line between two points: a few pieces of washing in the dyes. */
function washing(k: Kit, a: P3, b: P3, n: number, seed: number): void {
  line(k, a, b, 0.018, C.rope);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.7) / (n + 0.4);
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const z = a[2] + (b[2] - a[2]) * t - 0.06 * Math.sin(Math.PI * t);
    const w = 0.16 + hash2(i, 1, seed) * 0.14;
    const h = 0.26 + hash2(i, 2, seed) * 0.24;
    const dx = (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dy = (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    k.add(
      k.hullOf([
        [x - dx * w, y - dy * w, z],
        [x + dx * w, y + dy * w, z],
        [x - dx * w + 0.02, y - dy * w + 0.02, z],
        [x - dx * w, y - dy * w, z - h],
        [x + dx * w, y + dy * w, z - h * 0.9],
        [x - dx * w + 0.02, y - dy * w + 0.02, z - h],
      ]),
      dull(C.cloth[Math.floor(hash2(i, 3, seed) * C.cloth.length)] as THREE.Color, 0.9),
    );
  }
}

/** A barrel standing at (x, y, z). */
function barrel(k: Kit, x: number, y: number, z: number, r = 0.22, h = 0.52): void {
  k.add(k.drum(x, y, z, z + h, r * 0.92, r * 0.92, 14), C.darkWood);
  k.add(k.drum(x, y, z + h * 0.18, z + h * 0.26, r, r, 14), C.hullDark);
  k.add(k.drum(x, y, z + h * 0.72, z + h * 0.8, r, r, 14), C.hullDark);
}

/** A crate standing at (x, y, z). */
function crate(k: Kit, x: number, y: number, z: number, s = 0.4, seed = 0): void {
  shade(
    k.add(k.block(x - s / 2, y - s / 2, z, x + s / 2, y + s / 2, z + s, 0.03), C.plank),
    0.9 + hash2(seed, 2, 3) * 0.2,
  );
  k.add(k.block(x - s / 2 - 0.01, y + s / 2 - 0.05, z + s * 0.4, x + s / 2 + 0.01, y + s / 2 + 0.01, z + s * 0.52), C.darkWood);
}

/** A coil of rope lying at (x, y, z). */
function coil(k: Kit, x: number, y: number, z: number, r = 0.22): void {
  const g = new THREE.TorusGeometry(r, r * 0.35, 8, 16);
  g.rotateX(Math.PI / 2);
  const p = k.P(x, y, z + r * 0.35);
  g.translate(p.x, p.y, p.z);
  k.add(g, C.rope);
}

/** A disc facing south at (x, y, z), a round thing seen at its true shape. */
function discS(k: Kit, x: number, y: number, z: number, r: number, d: number, c: THREE.Color): void {
  k.add(pipe(k.P(x, y, z), k.P(x, y + d, z), r, r, 22), c);
}

// ---------------------------------------------------------------------------
// Rooms

/**
 * The fixtures `fill` gives a room of the old city, built at its own size and scaled up by `s`
 * into the room from x0 to x1, so they stand to a citizen as they did in the old rooms.
 */
function fixtures(
  k: Kit,
  room: Lit,
  kind: Kind,
  x0: number,
  x1: number,
  yb: number,
  yf: number,
  z0: number,
  z1: number,
  s: number,
): void {
  const sk = new Kit(0, 0);
  const r = new Room(sk, 0, (x1 - x0) / s, 0, (yf - yb) / s, 0, (z1 - z0) / s);
  fill(r, kind, false);
  const m = new THREE.Matrix4()
    .makeTranslation(k.ox + x0, z0, k.oy + yb)
    .multiply(new THREE.Matrix4().makeScale(s, s, s));
  for (const [g, c, t] of r.parts) room.add(g.applyMatrix4(m), c, t);
  for (const l of r.lamps)
    room.lamps.push({ at: l.at.clone().applyMatrix4(m), color: l.color, reach: l.reach * s });
  for (const g of sk.glow) k.glow.push(g.applyMatrix4(m));
}

type Back = "iron" | "brick" | "plaster" | "boards";

interface RoomSpec {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly back: Back;
  readonly floor: "iron" | "plank";
  readonly kind?: Kind;
  readonly seed: number;
  readonly s?: number;
  readonly yb?: number;
}

/** A cut room: its floor, its back wall, a hanging lamp near the open face, and its fixtures. */
function cutRoom(k: Kit, o: RoomSpec, extra?: (r: Lit) => void): Lit {
  const r = new Lit(k);
  const yb = o.yb ?? YB;
  if (o.kind) fixtures(k, r, o.kind, o.x0 + 0.1, o.x1 - 0.1, yb, H, o.z0, o.z1, o.s ?? 1.6);
  extra?.(r);
  const lx = (o.x0 + o.x1) / 2 + (hash2(o.seed, 1, 4) - 0.5) * 1.2;
  const ly = H - 1.7;
  const lz = o.z1 - 0.75;
  r.add(k.block(lx - 0.02, ly - 0.02, lz + 0.2, lx + 0.02, ly + 0.02, o.z1), C.hullDark);
  r.add(k.drum(lx, ly, lz + 0.1, lz + 0.24, 0.07, 0.19, 14), C.brassDark);
  k.addGlow(k.ball(lx, ly, lz + 0.02, 0.12), GLOW.lamp);
  r.lamp(lx, ly + 0.4, lz - 0.15, LAMP, 5.2);
  if (o.floor === "plank") planks(r, o.x0, o.x1, yb, H, o.z0, C.roomFloor, o.seed);
  else
    for (let x = o.x0, i = 0; x < o.x1 - 0.05; x += 1.1, i++)
      for (let y = yb, j = 0; y < H - 0.05; y += 1.0, j++)
        r.add(
          k.block(x + 0.02, y + 0.02, o.z0 - 0.06, Math.min(o.x1, x + 1.1) - 0.02, Math.min(H, y + 1) - 0.02, o.z0),
          C.bulkhead,
          0.85 + hash2(i, j, o.seed) * 0.25,
        );
  const top = (): number => o.z1;
  switch (o.back) {
    case "iron":
      coursesS(r, o.x0, o.x1, o.z0, o.z1, yb, C.bulkhead, 0.6, 1.3, o.seed);
      break;
    case "brick":
      coursesS(r, o.x0, o.x1, o.z0, o.z1, yb, M.brick, 0.2, 0.46, o.seed);
      break;
    case "plaster": {
      r.add(k.block(o.x0, yb - 0.1, o.z0, o.x1, yb, o.z1), M.plaster);
      const n = Math.max(2, Math.round((o.x1 - o.x0) / 1.5));
      for (let i = 0; i <= n; i++) {
        const x = o.x0 + ((o.x1 - o.x0) * i) / n;
        r.add(k.block(x - 0.07, yb, o.z0, x + 0.07, yb + 0.05, o.z1), C.timber);
      }
      r.add(k.block(o.x0, yb, o.z0 + 1.1, o.x1, yb + 0.05, o.z0 + 1.22), C.timber);
      r.add(k.block(o.x0, yb, o.z0, o.x1, yb + 0.06, o.z0 + 0.14), C.darkWood);
      break;
    }
    case "boards":
      boardsS(r, o.x0, o.x1, o.z0, top, yb, M.boards, o.seed);
      break;
  }
  r.done();
  return r;
}

/** A wall between rooms, or at a floor's end, in section: its face on the cut. */
function partition(
  k: Kit,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  back: Back,
  seed: number,
  y0 = YB,
): void {
  const r = new Lit(k);
  const c =
    back === "iron"
      ? C.bulkhead
      : back === "brick"
        ? M.brick
        : back === "plaster"
          ? M.plaster
          : M.boards;
  r.add(k.block(x0, y0 - 0.1, z0, x1, H - 0.03, z1), c.clone().multiplyScalar(0.8));
  if (back === "brick") coursesS(r, x0, x1, z0, z1, H - 0.03, M.brick, 0.2, 0.46, seed);
  else if (back === "iron") coursesS(r, x0, x1, z0, z1, H - 0.03, C.hull, 0.55, 0.9, seed);
  else if (back === "plaster") {
    r.add(k.block(x0, H - 0.03, z0, x1, H, z1), C.timber);
  } else r.add(k.block(x0, H - 0.03, z0, x1, H, z1), M.boards, 0.9);
  r.done();
}

/** A slab's front on the cut, from x0 to x1 between z0 and z1, with joist ends along it. */
function slabFront(k: Kit, x0: number, x1: number, z0: number, z1: number, c: THREE.Color, seed: number): void {
  k.add(k.block(x0, YB, z0, x1, H, z1), c.clone().multiplyScalar(0.7));
  shade(k.add(k.block(x0, H - 0.02, z0, x1, H + 0.04, z1, 0.02), c), 1);
  for (let x = x0 + 0.35, i = 0; x < x1 - 0.2; x += 0.8, i++)
    shade(
      k.add(k.block(x, H + 0.04, z0 + 0.03, x + 0.16, H + 0.1, z1 - 0.03), c),
      0.75 + hash2(i, 4, seed) * 0.2,
    );
}

// ---------------------------------------------------------------------------
// The carriage

/** A convex outline cut by the half-plane where `side(p)` is not negative. */
function clip(poly: readonly P2[], side: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as P2;
    const b = poly[(i + 1) % poly.length] as P2;
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const seen = (nx: number, ny: number): boolean => nx * SHEAR + ny > 0.01;

/** The iron carriage from the belly at 1.5 to the deck at 4.5, cut open under the load and the head. */
function carriage(k: Kit): void {
  const plan = planOf(1) as P2[];
  const belly = bellyOf(1) as P2[];
  const z0 = 1.5;
  const zc = CEIL[0];
  const solid = (lo: readonly P2[], hi: readonly P2[], a: number, b: number): THREE.BufferGeometry =>
    k.hullOf([...lo.map(([x, y]): P3 => [x, y, a]), ...hi.map(([x, y]): P3 => [x, y, b])]);
  const back = (p: P2): number => YB - p[1];
  const front = (p: P2): number => p[1] - YB;
  k.add(solid(clip(belly, back), clip(plan, back), z0, zc), C.seam);
  // The solid parts of the near side: the stern post, the hold under the working deck, the prow.
  for (const [a, b] of [
    [-1, 0.5],
    [14.5, 21.6],
    [25.2, 30],
  ] as const) {
    const keep = (p: P2): number => Math.min(p[0] - a, b - p[0]);
    k.add(solid(clip(clip(belly, front), keep), clip(clip(plan, front), keep), z0, zc), C.seam);
  }
  // A backing behind the hold's plates, which stand vertical at the hull's south edge.
  k.add(k.block(14.6, YB, z0, 21.5, H - 0.03, zc), C.seam);
  for (const [a, b] of [
    [0.5, 14.5],
    [21.6, 25.2],
  ] as const)
    k.add(k.block(a, YB, z0, b, H, FLOORS[0] - 0.06), C.seam);
  // The deck slab over all of it.
  k.add(solid(plan, plan, zc, FLOORS[1] - 0.05), C.seam);

  // Plate on what shows: the hold's face, the prow, the stern post, the sills under the cuts, the
  // raked bow and the east end.
  const near: P3 = [0, 1, 0];
  plate(k, [[14.5, H, z0], [21.6, H, z0], [21.6, H, zc], [14.5, H, zc]], near, C.hull, 0.56, 1);
  plate(k, [[0.3, H, z0], [0.5, H, z0], [0.5, H, zc], [0.3, H, zc]], near, C.hull, 0.56, 3);
  for (const [a, b] of [
    [0.5, 14.5],
    [21.6, 25.2],
  ] as const)
    plate(k, [[a, H, z0], [b, H, z0], [b, H, FLOORS[0] - 0.06], [a, H, FLOORS[0] - 0.06]], near, C.hull, 0.25, 4 + a);
  for (let i = 0; i < belly.length; i++) {
    const a0 = belly[i] as P2;
    const a1 = belly[(i + 1) % belly.length] as P2;
    const b0 = plan[i] as P2;
    const b1 = plan[(i + 1) % plan.length] as P2;
    if (a0[1] === H && a1[1] === H) continue;
    const nx = a1[1] - a0[1];
    const ny = -(a1[0] - a0[0]);
    if (!seen(nx, ny)) continue;
    const l = Math.hypot(nx, ny);
    plate(
      k,
      [
        [a0[0], a0[1], z0],
        [a1[0], a1[1], z0],
        [b1[0], b1[1], zc],
        [b0[0], b0[1], zc],
      ],
      [nx / l, ny / l, 0],
      C.hull,
      0.56,
      10 + i,
    );
  }
  // The red strake round the deck's rim from the load's end to the prow, and the dark slab front
  // over the load's cut.
  const strakeZ0 = zc;
  const strakeZ1 = FLOORS[1] + 0.05;
  plate(k, [[14.5, H, strakeZ0], [25.7, H, strakeZ0], [25.7, H, strakeZ1], [14.5, H, strakeZ1]], near, C.strake, 0.36, 20);
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i] as P2;
    const b = plan[(i + 1) % plan.length] as P2;
    const nx = b[1] - a[1];
    const ny = -(b[0] - a[0]);
    if (!seen(nx, ny) || (a[1] === H && b[1] === H)) continue;
    const l = Math.hypot(nx, ny);
    plate(k, [[a[0], a[1], strakeZ0], [b[0], b[1], strakeZ0], [b[0], b[1], strakeZ1], [a[0], a[1], strakeZ1]], [nx / l, ny / l, 0], C.strake, 0.36, 21 + i);
  }
  slabFront(k, -1, 14.5, CEIL[0], FLOORS[1], C.hullDark, 30);
  slabFront(k, 21.6, 25.2, CEIL[0], FLOORS[1], C.hullDark, 31);
  // Patch plates in red oxide, riveted over old damage, and the hold's portholes.
  for (const [x0, z, w, h] of [
    [15.1, 1.9, 0.8, 0.55],
    [20.5, 3.25, 0.7, 0.6],
    [16.4, 3.4, 0.5, 0.45],
  ] as const) {
    k.add(k.block(x0, H, z, x0 + w, H + 0.05, z + h, 0.015), C.strake);
    for (const [dx, dz] of [
      [0.08, 0.08],
      [w - 0.08, 0.08],
      [0.08, h - 0.08],
      [w - 0.08, h - 0.08],
    ] as const)
      k.add(k.ball(x0 + dx, H + 0.05, z + dz, 0.03), C.hullDark);
  }
  for (const [x, lit] of [
    [18.4, true],
    [19.6, false],
    [20.8, true],
  ] as const) {
    discS(k, x, H, 2.9, 0.27, 0.06, C.brassDark);
    const g = pipe(k.P(x, H + 0.06, 2.9), k.P(x, H + 0.07, 2.9), 0.19, 0.19, 18);
    if (lit) k.addGlow(g, GLOW.window.clone().multiplyScalar(0.75));
    else k.add(g, C.glass);
  }
  // A keel of heavy plate under the belly, and the end mounts for the hips.
  k.add(k.block(0.6, 2.8, z0 - 0.22, 24.5, 5.2, z0, 0.08), C.hullDark);
  for (const [x0, x1] of [
    [-0.55, 0],
    [W, W + 0.45],
  ] as const)
    for (const y of [2.0, 6.0]) {
      sunLift(k.add(k.block(x0, y - 0.9, 2.1, x1, y + 0.9, 3.9, 0.08), C.hullDark), IRON_LIFT);
    }
  const midHub = (y: number): void => {
    sunLift(k.add(k.block(15.15, y - 0.5, 2.15, 16.45, y + 0.5, 3.85, 0.08), C.hullDark), IRON_LIFT);
  };
  midHub(H + 0.2);
}

// ---------------------------------------------------------------------------
// The load: four floors from the stern to x 15

function furnaceRoom(k: Kit): void {
  const z0 = FLOORS[0];
  const z1 = CEIL[0];
  cutRoom(k, { x0: 0.5, x1: 7.4, z0, z1, back: "iron", floor: "iron", seed: 101 }, (r) => {
    // The furnace, x 3 to 7: a brick firebox banded in iron, its mouth lit behind a grate.
    r.add(k.block(3.0, YB, z0, 7.0, YB + 1.05, 3.55, 0.1), M.brick);
    coursesS(r, 3.0, 7.0, z0, 3.55, YB + 1.05, M.brick.clone().multiplyScalar(0.8), 0.2, 0.46, 77);
    for (const z of [z0 + 0.05, 3.4])
      r.add(k.block(2.95, YB, z, 7.05, YB + 1.12, z + 0.16, 0.03), C.hullDark);
    r.add(k.block(3.9, YB + 1.12, z0 + 0.25, 6.1, YB + 1.16, 3.0, 0.02), C.brassDark);
    k.addGlow(k.block(4.1, YB + 1.16, z0 + 0.32, 5.9, YB + 1.18, 2.85), GLOW.furnace);
    for (let x = 4.2; x < 5.85; x += 0.22)
      r.add(k.block(x, YB + 1.18, z0 + 0.32, x + 0.06, YB + 1.24, 2.85), C.coal);
    r.add(k.block(4.0, YB + 1.12, z0 + 0.26, 6.0, YB + 1.3, z0 + 0.34), C.hullDark);
    r.lamp(5, YB + 2.0, 2.4, FIRE, 6.5);
    r.lamp(5, YB + 1.4, 3.6, FIRE, 4);
    // The boiler on its cradle west of it, banded in brass, with a gauge.
    const g = new THREE.CylinderGeometry(0.6, 0.6, 2.1, 22, 1);
    g.rotateZ(Math.PI / 2);
    const p = k.P(1.75, YB + 0.75, z0 + 1.0);
    g.translate(p.x, p.y, p.z);
    r.add(g.toNonIndexed(), C.hull);
    for (const x of [0.95, 1.75, 2.55]) {
      const b = new THREE.CylinderGeometry(0.63, 0.63, 0.1, 22, 1);
      b.rotateZ(Math.PI / 2);
      const q = k.P(x, YB + 0.75, z0 + 1.0);
      b.translate(q.x, q.y, q.z);
      r.add(b.toNonIndexed(), C.brass);
    }
    for (const x of [1.1, 2.4]) r.add(k.block(x - 0.12, YB + 0.3, z0, x + 0.12, YB + 1.2, z0 + 0.45), C.hullDark);
    discS(k, 2.2, YB + 1.35, z0 + 1.15, 0.16, 0.05, C.brass);
    r.add(pipe(k.P(2.8, YB + 0.75, z0 + 1.3), k.P(3.0, YB + 0.75, z0 + 1.3), 0.12, 0.12, 10), C.brassDark);
    // Coal heaped in the east corner, a shovel and a barrow.
    for (let j = 0; j < 14; j++)
      r.add(
        k.ball(7.0 + hash2(j, 1, 2) * 0.3, YB + 0.2 + hash2(j, 2, 2) * 1.3, z0 + 0.04, 0.12 + hash2(j, 3, 2) * 0.12),
        C.coal,
      );
    r.add(k.block(6.65, YB + 1.5, z0, 6.72, YB + 1.56, z0 + 1.2), C.darkWood);
    r.add(k.block(6.55, YB + 1.45, z0, 6.82, YB + 1.62, z0 + 0.06), C.steel);
    // Pipes along the back wall, and the feed main to the lamp leaving through the east wall.
    r.add(pipe(k.P(6.2, YB + 0.15, 3.55), k.P(6.2, YB + 0.15, z1), 0.16, 0.16, 12), C.brassDark);
    r.add(pipe(k.P(0.6, YB + 0.18, 3.7), k.P(7.4, YB + 0.18, 3.7), 0.12, 0.12, 10), C.brassDark);
  });
}

function vaultRoom(k: Kit): void {
  const z0 = FLOORS[0];
  const z1 = CEIL[0];
  cutRoom(k, { x0: 8.0, x1: 14.5, z0, z1, back: "iron", floor: "iron", kind: "vault", seed: 102, s: 1.55 }, (r) => {
    // The strongroom door on the back wall, round, brass on iron, with its wheel.
    discS(k, 11.2, YB, 2.5, 0.72, 0.1, C.hullDark);
    discS(k, 11.2, YB + 0.1, 2.5, 0.62, 0.05, C.brass);
    discS(k, 11.2, YB + 0.15, 2.5, 0.44, 0.04, C.brassDark);
    const wheel = new THREE.TorusGeometry(0.26, 0.035, 8, 20);
    const p = k.P(11.2, YB + 0.24, 2.5);
    wheel.translate(p.x, p.y, p.z);
    r.add(wheel, C.brass);
    // Two more chests, open, and a ledger desk.
    for (const [x, y] of [
      [9.2, 6.0],
      [13.4, 5.8],
    ] as const) {
      r.add(k.block(x - 0.38, y - 0.25, z0, x + 0.38, y + 0.25, z0 + 0.42, 0.03), C.darkWood);
      r.add(k.block(x - 0.38, y - 0.3, z0 + 0.42, x + 0.38, y - 0.22, z0 + 0.82), C.darkWood);
      r.add(k.ball(x, y, z0 + 0.4, 0.3, 1.2, 0.8, 0.45), C.gold);
      for (const dx of [-0.3, 0.26]) r.add(k.block(x + dx, y - 0.26, z0, x + dx + 0.05, y + 0.26, z0 + 0.43), C.brass);
    }
    r.lamp(11.2, 6.3, 2.0, LAMP, 4.5);
  });
}

/** The second floor, sooty brick: forge, galley, stores. */
function floor2(k: Kit): void {
  const z0 = FLOORS[1];
  const z1 = CEIL[1];
  partition(k, -1, -0.6, z0, z1, "brick", 201);
  cutRoom(k, { x0: -0.6, x1: 4.0, z0, z1, back: "brick", floor: "plank", kind: "forge", seed: 202 });
  partition(k, 4.0, 4.45, z0, z1, "brick", 203);
  cutRoom(k, { x0: 4.45, x1: 9.6, z0, z1, back: "brick", floor: "plank", kind: "galley", seed: 204 });
  partition(k, 9.6, 10.05, z0, z1, "brick", 205);
  cutRoom(k, { x0: 10.05, x1: 14.6, z0, z1, back: "plaster", floor: "plank", kind: "stores", seed: 206 });
  partition(k, 14.6, 15, z0, z1, "brick", 207);
  // The floor's body behind the rooms, brick, and its east face over the working deck.
  k.add(k.block(-1, 0.1, z0, 15, YB - 0.1, CEIL[1] + 0.3), M.brick.clone().multiplyScalar(0.6));
  const e = new Lit(k);
  coursesE(e, 0.1, H, z0, CEIL[1] + 0.3, 15, M.brick, 0.2, 0.46, 208);
  e.done();
  // Patch plates on it, a door to the deck with an awning, windows.
  k.add(k.block(15.03, 4.6, 5.0, 15.08, 5.6, 5.9, 0.015), C.strake);
  k.add(k.block(15.03, 0.6, 6.3, 15.08, 1.3, 7.0, 0.015), C.hull);
  doorE(k, 15.03, 2.45, z0, 1.6);
  windowE(k, 15.03, 6.6, 5.6, 0.26, 0.55, true);
  windowE(k, 15.03, 4.0, 5.7, 0.2, 0.45, false);
  // The awning over the door, canvas on two iron brackets.
  k.add(k.hullOf([
    [15.05, 1.85, 6.55], [15.05, 3.05, 6.55], [15.05, 1.85, 6.6], [15.05, 3.05, 6.6],
    [15.85, 1.8, 6.22], [15.85, 3.1, 6.22], [15.85, 1.8, 6.27], [15.85, 3.1, 6.27],
  ]), dull(C.cloth[0] as THREE.Color, 0.8));
  for (const y of [1.9, 3.0]) strut(k, [15.05, y, 6.0], [15.8, y, 6.24], 0.05, C.hullDark);
}

/** The third floor, plaster and timber: workshop, bunks, armoury. */
function floor3(k: Kit): void {
  const z0 = FLOORS[2];
  const z1 = CEIL[2];
  partition(k, -2, -1.65, z0, z1, "plaster", 301);
  cutRoom(k, { x0: -1.65, x1: 3.3, z0, z1, back: "plaster", floor: "plank", kind: "workshop", seed: 302 });
  partition(k, 3.3, 3.65, z0, z1, "plaster", 303);
  cutRoom(k, { x0: 3.65, x1: 9.1, z0, z1, back: "boards", floor: "plank", kind: "bunks", seed: 304, s: 1.5 });
  partition(k, 9.1, 9.45, z0, z1, "plaster", 305);
  cutRoom(k, { x0: 9.45, x1: 14.25, z0, z1, back: "plaster", floor: "plank", kind: "armoury", seed: 306 });
  partition(k, 14.25, 14.6, z0, z1, "plaster", 307);
  slabFront(k, -2, 15, CEIL[1], FLOORS[2], C.timber, 308);
  // Body, and its east face: plaster in a timber frame, with windows and a door to the balcony.
  k.add(k.block(-2, 0.1, z0, 14.6, YB - 0.1, CEIL[2] + 0.3), M.plaster.clone().multiplyScalar(0.7));
  const x = 14.6;
  k.add(k.block(x - 0.1, 0.1, z0, x, H, CEIL[2] + 0.3), M.plaster);
  for (const y of [0.15, 2.35, 4.6, 6.2, 7.92])
    k.add(k.block(x, y - 0.08, z0, x + 0.05, y + 0.08, CEIL[2] + 0.3), C.timber);
  for (const z of [z0 + 0.05, 9.0, CEIL[2] + 0.2])
    k.add(k.block(x, 0.1, z - 0.06, x + 0.05, H, z + 0.06), C.timber);
  for (const [ya, yb2, za, zb] of [
    [2.35, 4.6, z0 + 0.1, 9.0],
    [6.2, 7.92, 9.0, CEIL[2] + 0.2],
    [4.6, 6.2, 9.0, z0 + 0.1],
  ] as const)
    k.add(beam(k.P(x + 0.025, ya, za), k.P(x + 0.025, yb2, zb), new THREE.Vector3(1, 0, 0), 0.05, 0.12, 0.05, 0.12, 0.02), C.timber);
  doorE(k, x + 0.02, 1.25, z0, 1.5);
  windowE(k, x + 0.02, 3.5, 9.25, 0.26, 0.5, true);
  windowE(k, x + 0.02, 5.4, 8.15, 0.22, 0.55, false);
  windowE(k, x + 0.02, 7.0, 9.3, 0.22, 0.45, true);
  // Under the jut at the stern, F2's body shows its top between x -2 and -1: tar it.
  k.add(k.block(-2, 0.1, CEIL[1] + 0.3, -1, H, FLOORS[2]), C.seam);
}

interface House {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly yf: number;
  readonly wall: number;
  readonly ridge: number;
  readonly roof: THREE.Color;
  readonly walls: THREE.Color;
  readonly kind: Kind;
  readonly seed: number;
  /** The ridge runs north to south with the gable cut, or east to west. */
  readonly ns: boolean;
}

/** One house of the top floor, its near end cut open, its roof in rows of shingle. */
function attic(k: Kit, h: House): void {
  const z0 = FLOORS[3];
  const yb = h.yf - 3;
  const xm = (h.x0 + h.x1) / 2;
  const o = 0.28;
  const t = 0.1;
  const r = new Lit(k);
  fixtures(k, r, h.kind, h.x0 + 0.25, h.x1 - 0.25, yb, h.yf, z0, h.wall, 1.4);
  const lz = h.wall - 0.25;
  k.addGlow(k.ball(xm + 0.4, h.yf - 1.2, lz, 0.11), GLOW.lamp);
  r.add(k.block(xm + 0.38, h.yf - 1.22, lz + 0.1, xm + 0.42, h.yf - 1.18, h.ns ? h.ridge - 0.3 : h.wall + 0.3), C.hullDark);
  r.lamp(xm + 0.4, h.yf - 0.8, lz - 0.2, LAMP, 4.6);
  planks(r, h.x0, h.x1, yb, h.yf, z0 + 0.04, C.roomFloor, h.seed);
  const roofZ = (x: number): number =>
    h.ns ? h.wall + (h.ridge - h.wall) * (1 - Math.abs(x - xm) / (xm - h.x0)) : h.wall;
  // The back wall, boards up to the roof's line, and the side walls in section.
  boardsS(r, h.x0, h.x1, z0, (x) => roofZ(x) - 0.05, yb, h.walls, h.seed);
  r.add(k.block(h.x0, yb, z0, h.x0 + 0.16, h.yf, h.wall), h.walls, 0.8);
  r.add(k.block(h.x1 - 0.16, yb, z0, h.x1, h.yf, h.wall), h.walls, 0.8);
  // The front frame: rafters on the gable's line, a tie beam and a post, all in timber.
  if (h.ns) {
    r.add(beam(k.P(h.x0, h.yf - 0.08, h.wall), k.P(xm, h.yf - 0.08, h.ridge - 0.05), new THREE.Vector3(0, 0, 1), 0.14, 0.14, 0.14, 0.14, 0.03), C.timber);
    r.add(beam(k.P(h.x1, h.yf - 0.08, h.wall), k.P(xm, h.yf - 0.08, h.ridge - 0.05), new THREE.Vector3(0, 0, 1), 0.14, 0.14, 0.14, 0.14, 0.03), C.timber);
    const tz = h.wall + (h.ridge - h.wall) * 0.4;
    const tx = (h.x1 - h.x0) * 0.3;
    r.add(k.block(h.x0 + tx * 0.8, h.yf - 0.16, tz - 0.07, h.x1 - tx * 0.8, h.yf, tz + 0.07), C.timber);
    r.add(k.block(xm - 0.06, h.yf - 0.16, tz, xm + 0.06, h.yf, h.ridge - 0.1), C.timber);
  } else r.add(k.block(h.x0, h.yf - 0.16, h.wall - 0.16, h.x1, h.yf, h.wall), C.timber);
  r.done();
  // The body behind the back wall.
  if (h.ns)
    k.add(k.hullOf([
      [h.x0, h.y0, z0], [h.x1, h.y0, z0], [h.x0, yb - 0.06, z0], [h.x1, yb - 0.06, z0],
      [h.x0, h.y0, h.wall], [h.x1, h.y0, h.wall], [h.x0, yb - 0.06, h.wall], [h.x1, yb - 0.06, h.wall],
      [xm, h.y0, h.ridge - 0.1], [xm, yb - 0.06, h.ridge - 0.1],
    ]), h.walls.clone().multiplyScalar(0.7));
  else k.add(k.block(h.x0, h.y0, z0, h.x1, yb - 0.06, h.wall), h.walls.clone().multiplyScalar(0.7));
  // The east wall's outside, boards, with a window.
  const e = new Lit(k);
  boardsE(e, h.y0, h.yf, z0, h.wall, h.x1 + 0.06, h.walls, h.seed + 1);
  e.done();
  windowE(k, h.x1 + 0.06, (h.y0 + yb) / 2, z0 + 0.55, 0.22, 0.5, hash2(h.seed, 1, 1) < 0.5);
  // The roof, in rows of shingle laid over a deck.
  const slope = (pts: P3[], rows: number, along: (u: number, v: number) => P3): void => {
    const lo = pts.map(([x, y, z]): P3 => [x, y, z - t]);
    k.add(k.hullOf([...pts, ...lo]), h.roof.clone().multiplyScalar(0.65));
    for (let j = 0; j < rows; j++) {
      const v0 = j / rows;
      const v1 = (j + 1.15) / rows;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const u0 = (i + (j % 2) * 0.5) / n;
        const u1 = Math.min(1, (i + 1 + (j % 2) * 0.5) / n);
        if (u1 - u0 < 0.02) continue;
        const q = [along(u0 + 0.004, v0), along(u1 - 0.004, v0), along(u0 + 0.004, Math.min(1, v1)), along(u1 - 0.004, Math.min(1, v1))];
        const up = q.map(([x, y, z]): P3 => [x, y, z + 0.035]);
        shade(k.add(k.hullOf([...q, ...up]), h.roof), 0.82 + hash2(i, j, h.seed + 9) * 0.3);
      }
    }
  };
  const eave = h.wall - 0.04;
  if (h.ns) {
    for (const side of [-1, 1]) {
      const xe = side < 0 ? h.x0 - o : h.x1 + o;
      slope(
        [[xe, h.y0 - o, eave], [xe, h.yf + o, eave], [xm, h.y0 - o, h.ridge], [xm, h.yf + o, h.ridge]],
        Math.max(3, Math.round(Math.hypot(xm - xe, h.ridge - eave) / 0.32)),
        (u, v) => [xe + (xm - xe) * v, h.y0 - o + (h.yf - h.y0 + 2 * o) * u, eave + (h.ridge - eave) * v + 0.005],
      );
    }
    k.add(k.block(xm - 0.08, h.y0 - o, h.ridge - 0.02, xm + 0.08, h.yf + o, h.ridge + 0.1, 0.03), h.roof.clone().multiplyScalar(0.7));
  } else {
    const ym = (h.y0 + yb) / 2;
    for (const [ye, s] of [
      [h.y0 - o, 0],
      [h.yf + o, 1],
    ] as const) {
      slope(
        [[h.x0 - o, ye, eave], [h.x1 + o, ye, eave], [h.x0 - o, ym, h.ridge], [h.x1 + o, ym, h.ridge]],
        Math.max(3, Math.round(Math.hypot(ym - ye, h.ridge - eave) / 0.32)),
        (u, v) => [h.x0 - o + (h.x1 - h.x0 + 2 * o) * u, ye + (ym - ye) * v, eave + (h.ridge - eave) * v + 0.005 + s * 0],
      );
    }
    // Hipped ends.
    for (const xe of [h.x0 - o, h.x1 + o])
      k.add(k.hullOf([[xe, h.y0 - o, eave], [xe, h.yf + o, eave], [xe + (xe < xm ? 1.2 : -1.2), ym, h.ridge], [xe, h.y0 - o, eave - t], [xe, h.yf + o, eave - t]]), h.roof);
    k.add(k.block(h.x0 + 0.9, ym - 0.08, h.ridge - 0.02, h.x1 - 0.9, ym + 0.08, h.ridge + 0.1, 0.03), h.roof.clone().multiplyScalar(0.7));
  }
}

/** The top: three houses of different builds, the terrace with its awning, tank and loft. */
function top(k: Kit): void {
  const houses: House[] = [
    { x0: -3, x1: 1.3, y0: 0.9, yf: 7.65, wall: 12.0, ridge: 13.65, roof: M.roofR, walls: M.boards, kind: "bunks", seed: 401, ns: true },
    { x0: 1.65, x1: 6.35, y0: 0.35, yf: 7.75, wall: 12.3, ridge: 14.0, roof: M.roofT, walls: M.greyBoards, kind: "stores", seed: 402, ns: true },
    { x0: 6.75, x1: 10.85, y0: 0.8, yf: 7.55, wall: 11.9, ridge: 13.35, roof: M.roofG, walls: M.plaster, kind: "bunks", seed: 403, ns: true },
  ];
  for (const h of houses) attic(k, h);
  slabFront(k, -2, 14.6, CEIL[2], FLOORS[3], C.timber.clone().multiplyScalar(1.25), 409);
  // The roof of the third floor where it shows: between the houses and in front of them.
  k.add(k.block(-2, 0.1, CEIL[2] + 0.3, 14.6, H, FLOORS[3] - 0.05), C.seam);
  // F4's jut at the stern: x -3 to -2, its floor carried out on the third floor's beams.
  k.add(k.block(-3, 0.9, CEIL[2] + 0.1, -2, 7.65, FLOORS[3]), C.timber);

  // A brick chimney on the middle house, a tin flue on the stern house, a vane on the third.
  const ch = new Lit(k);
  coursesS(ch, 4.9, 5.55, 12.6, 14.55, 2.6, M.brick, 0.2, 0.32, 410);
  ch.add(k.block(4.9, 1.95, 12.6, 5.55, 2.5, 14.55), M.brick);
  ch.done();
  k.add(k.block(4.84, 1.9, 14.5, 5.61, 2.66, 14.62), C.stone.clone().multiplyScalar(0.7));
  for (const x of [5.07, 5.37]) k.add(k.drum(x, 2.28, 14.62, 14.85, 0.08, 0.07, 10), C.strake);
  k.add(k.drum(-1.55, 3.0, 12.6, 14.25, 0.11, 0.11, 10), M.tin);
  k.add(k.drum(-1.55, 3.0, 14.25, 14.45, 0.08, 0.24, 12), M.tin);
  k.add(pipe(k.P(9.4, 3.0, 13.4), k.P(9.4, 3.0, 14.6), 0.025, 0.02, 6), C.hullDark);
  k.add(k.block(9.4, 2.96, 14.45, 9.85, 3.04, 14.55), C.brassDark);

  // The terrace on the third floor's roof east of the houses.
  const z = FLOORS[3];
  const tr = new Lit(k);
  planks(tr, 10.95, 14.6, 0.1, H, z + 0.02, C.plank, 420, 0.4);
  tr.done();
  rail(k, [14.5, 0.2], [14.5, 7.9], z);
  rail(k, [11.0, 7.9], [14.5, 7.9], z);
  // The awning over its front: striped canvas on four poles.
  for (const [x, y] of [
    [11.2, 7.75],
    [14.35, 7.75],
    [14.35, 4.6],
    [11.2, 4.6],
  ] as const)
    k.add(k.block(x - 0.04, y - 0.04, z, x + 0.04, y + 0.04, y > 7 ? 12.05 : 12.55), C.timber);
  for (let i = 0; i < 6; i++) {
    const x0 = 11.1 + (i * 3.35) / 6;
    const x1 = 11.1 + ((i + 1) * 3.35) / 6;
    k.add(k.hullOf([
      [x0, 4.5, 12.6], [x1, 4.5, 12.6], [x0, 7.95, 12.05], [x1, 7.95, 12.05],
      [x0, 4.5, 12.55], [x1, 4.5, 12.55], [x0, 7.95, 12.0], [x1, 7.95, 12.0],
    ]), i % 2 ? M.canvas : dull(C.cloth[0] as THREE.Color, 0.82));
  }
  // The water tank on its stand, banded, with a pipe down to the floor below.
  for (const [dx, dy] of [
    [-0.55, -0.55],
    [0.55, -0.55],
    [-0.55, 0.55],
    [0.55, 0.55],
  ] as const)
    k.add(k.block(13.35 + dx - 0.06, 1.85 + dy - 0.06, z, 13.35 + dx + 0.06, 1.85 + dy + 0.06, z + 0.55), C.timber);
  k.add(k.drum(13.35, 1.85, z + 0.5, z + 2.2, 0.82, 0.8, 22), M.boards);
  for (const zz of [z + 0.7, z + 1.35, z + 2.0]) k.add(k.drum(13.35, 1.85, zz, zz + 0.06, 0.84, 0.84, 22), C.hullDark);
  k.add(k.drum(13.35, 1.85, z + 2.2, z + 2.6, 0.86, 0.12, 22), M.tin);
  k.add(pipe(k.P(13.9, 2.5, z + 0.6), k.P(13.9, 2.5, z), 0.05, 0.05, 8), C.brassDark);
  // The pigeon loft, boards under a shed roof, with its landing board.
  const lo = new Lit(k);
  boardsS(lo, 11.15, 12.75, z, (x) => 11.9 - (x - 11.15) * 0.05, 2.6, M.greyBoards, 430, 0.26);
  lo.add(k.block(11.15, 0.5, z, 12.75, 2.54, 11.8), M.greyBoards, 0.8);
  boardsE(lo, 0.5, 2.6, z, 11.8, 12.81, M.greyBoards, 431, 0.26);
  lo.done();
  k.add(k.hullOf([
    [11.0, 0.35, 11.75], [12.9, 0.35, 11.75], [11.0, 2.8, 12.05], [12.9, 2.8, 12.05],
    [11.0, 0.35, 11.83], [12.9, 0.35, 11.83], [11.0, 2.8, 12.13], [12.9, 2.8, 12.13],
  ]), M.roofT);
  for (const x of [11.5, 12.2]) k.add(k.block(x - 0.12, 2.6, 11.15, x + 0.12, 2.63, 11.38), C.seam);
  k.add(k.block(11.3, 2.6, 11.08, 12.6, 2.85, 11.12), C.plank);
  // The two posts the lamp's stays come back to, and their backstays to the third house.
  for (const y of STAY_POSTS) {
    k.add(k.drum(14.2, y, z, 12.5, 0.24, 0.2, 14), C.hullDark);
    k.add(k.drum(14.2, y, 11.2, 11.3, 0.27, 0.27, 14), C.brass);
    k.add(k.drum(14.2, y, 12.5, 12.68, 0.28, 0.28, 14), C.brass);
    strut(k, [14.2, y, 11.6], [12.9, y, z], 0.14, C.hullDark);
  }
  barrel(k, 12.0, 6.6, z, 0.2, 0.46);
  crate(k, 11.6, 3.6, z, 0.45, 1);
  crate(k, 12.15, 3.4, z, 0.35, 2);
  coil(k, 13.6, 5.6, z, 0.2);
  washing(k, [11.2, 4.6, 12.3], [13.0, 2.7, 12.5], 4, 440);

  // The stacks from the furnace, up through the stern houses' roofs.
  for (const st of STACKS) {
    sunLift(k.add(k.drum(st.x, st.y, 12.2, st.top - 0.35, st.r, st.r * 0.9, 18), C.hullDark), IRON_LIFT);
    for (let zz = 13.4; zz < st.top - 0.8; zz += 1.1)
      k.add(k.drum(st.x, st.y, zz, zz + 0.1, st.r + 0.03, st.r + 0.03, 18), C.brass);
    k.add(k.drum(st.x, st.y, st.top - 0.4, st.top, st.r * 1.15, st.r * 1.2, 18), C.soot);
  }
  // The mast between the second and third houses, its yard, its top and its shrouds.
  const mx = 6.55;
  const my = 1.8;
  k.add(k.drum(mx, my, 10.5, MAST_TOP, 0.16, 0.08, 12), C.timber);
  k.add(pipe(k.P(mx - 1.1, my, 17.6), k.P(mx + 1.1, my, 17.6), 0.05, 0.05, 8), C.timber);
  k.add(k.drum(mx, my, 16.25, 16.6, 0.42, 0.44, 16), C.darkWood);
  k.add(k.drum(mx, my, 16.2, 16.28, 0.46, 0.46, 16), C.brassDark);
  for (const [x, y, zz] of [
    [3.2, 0.6, 13.6],
    [9.6, 0.9, 13.2],
    [mx - 1.1, my, 17.6],
  ] as const)
    if (zz < 17) line(k, [mx, my, MAST_TOP - 0.3], [x, y, zz], 0.02, C.rope);
}

/** The stern: the jutting floors' brackets, and a hut and a box hung off it. */
function stern(k: Kit): void {
  for (const [xw, zLo, zTop] of [
    [0, 2.7, FLOORS[1] - 0.05],
    [-1, 5.6, FLOORS[2] - 0.05],
    [-2, 8.55, FLOORS[3] - 0.05],
  ] as const)
    for (const y of [0.6, 4.0, 7.55]) {
      strut(k, [xw - 0.05, y, zLo], [xw - 0.98, y, zTop - 0.12], 0.2, C.timber);
      k.add(k.block(xw - 1.05, y - 0.12, zTop - 0.22, xw + 0.2, y + 0.12, zTop), C.timber);
    }
  // A hut under the top floor's jut, on brackets off the third floor's west wall.
  const z0 = 8.15;
  const hut = new Lit(k);
  boardsS(hut, -3.15, -2.0, z0, () => 9.95, 7.1, M.greyBoards, 501, 0.24);
  hut.add(k.block(-3.15, 4.9, z0, -2.0, 7.04, 9.95), M.greyBoards, 0.75);
  hut.done();
  windowS(k, -2.55, 7.1, 8.85, 0.18, 0.4, true);
  for (const y of [5.1, 6.9]) strut(k, [-2.05, y, 7.55], [-3.0, y, z0 - 0.05], 0.14, C.timber);
  k.add(k.block(-3.25, 4.8, z0 - 0.1, -1.95, 7.2, z0), C.timber);
  // A privy box off the second floor's west wall, north side.
  const pv = new Lit(k);
  boardsS(pv, -1.9, -1.05, 5.1, () => 6.6, 2.5, M.boards, 502, 0.21);
  pv.add(k.block(-1.9, 1.0, 5.1, -1.05, 2.44, 6.6), M.boards, 0.75);
  pv.done();
  k.add(k.hullOf([[-2.0, 0.9, 6.55], [-1.0, 0.9, 6.75], [-2.0, 2.6, 6.55], [-1.0, 2.6, 6.75], [-2.0, 0.9, 6.62], [-1.0, 0.9, 6.82], [-2.0, 2.6, 6.62], [-1.0, 2.6, 6.82]]), M.roofR);
  strut(k, [-1.05, 1.7, 4.6], [-1.85, 1.7, 5.05], 0.12, C.timber);
  washing(k, [-3.1, 7.3, 9.9], [-2.0, 7.9, 9.6], 2, 503);
  // A lookout turret at the top's north-west corner, corbelled out on struts off the third floor.
  const [tx, ty] = [-3.55, 1.3];
  for (const y of [0.8, 1.8]) strut(k, [-2.05, y, 8.6], [tx + 0.2, y, 9.35], 0.16, C.timber);
  k.add(k.drum(tx, ty, 8.9, 9.5, 0.12, 0.85, 8), C.timber);
  const tw = new Lit(k);
  tw.add(k.drum(tx, ty, 9.5, 13.0, 0.85, 0.85, 8), M.plaster);
  tw.done();
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * Math.PI * 2 + Math.PI / 8;
    k.add(k.block(tx + Math.cos(t) * 0.86 - 0.05, ty + Math.sin(t) * 0.86 - 0.05, 9.5, tx + Math.cos(t) * 0.86 + 0.05, ty + Math.sin(t) * 0.86 + 0.05, 13.0), C.timber);
  }
  k.add(k.drum(tx, ty, 11.0, 11.12, 0.88, 0.88, 8), C.timber);
  windowS(k, tx, ty + 0.83, 11.6, 0.18, 0.55, true);
  windowS(k, tx - 0.5, ty + 0.62, 10.0, 0.12, 0.45, false);
  k.add(k.drum(tx, ty, 13.0, 14.0, 1.05, 0.05, 8), M.roofR.clone().multiplyScalar(0.9));
  k.add(pipe(k.P(tx, ty, 14.0), k.P(tx, ty, 14.7), 0.025, 0.02, 6), C.hullDark);
}

/** The east face of the load over the working deck: lean-to, stair, balcony, ladder, cables. */
function eastFace(k: Kit): void {
  const z = FLOORS[1];
  // The lean-to against the second floor, on the deck's north side.
  const lt = new Lit(k);
  boardsE(lt, 0.3, 1.95, z, 5.55, 16.65, M.boards, 601, 0.27);
  lt.add(k.block(15.0, 1.9, z, 16.6, 1.96, 5.9), M.boards, 0.85);
  lt.done();
  k.add(k.block(16.66, 0.9, z, 16.69, 1.5, z + 1.0), C.darkWood);
  k.add(k.hullOf([[15.0, 0.15, 6.2], [15.0, 2.1, 6.2], [16.85, 0.15, 5.55], [16.85, 2.1, 5.55], [15.0, 0.15, 6.27], [15.0, 2.1, 6.27], [16.85, 0.15, 5.62], [16.85, 2.1, 5.62]]), M.tin);
  k.add(pipe(k.P(16.3, 0.6, 5.7), k.P(16.3, 0.6, 6.3), 0.06, 0.06, 8), M.tin);
  // The balcony off the third floor, on brackets off the second floor's face.
  const bz = FLOORS[2];
  const bl = new Lit(k);
  planks(bl, 14.6, 16.15, 0.45, 3.15, bz, C.plank, 610, 0.3);
  bl.done();
  k.add(k.block(14.6, 0.45, bz - 0.22, 16.15, 3.15, bz - 0.05), C.timber);
  for (const y of [0.6, 3.0]) strut(k, [15.05, y, 6.25], [16.05, y, bz - 0.2], 0.13, C.timber);
  rail(k, [16.1, 0.5], [16.1, 2.0], bz);
  rail(k, [14.65, 0.5], [16.1, 0.5], bz);
  washing(k, [16.1, 0.5, bz + 0.75], [16.1, 2.0, bz + 0.75], 3, 611);
  // The stair from the deck up the face to the balcony, on its stringers and a post.
  const steps = 9;
  const y0 = 6.05;
  const y1 = 3.15;
  for (let s = 0; s < steps; s++) {
    const ya = y0 - ((y0 - y1) * s) / steps;
    const yb = y0 - ((y0 - y1) * (s + 1)) / steps;
    const zz = z + ((bz - z) * (s + 1)) / steps;
    shade(k.add(k.block(15.08, yb, zz - 0.07, 16.0, ya, zz, 0.015), C.plank), 0.85 + (s % 2) * 0.12);
  }
  for (const x of [15.06, 15.96])
    k.add(beam(k.P(x, y0 + 0.1, z), k.P(x, y1, bz), new THREE.Vector3(1, 0, 0), 0.07, 0.24, 0.07, 0.24, 0.02), C.timber);
  line(k, [16.02, y0, z + 0.85], [16.02, y1, bz + 0.85], 0.03, C.timber);
  for (const t of [0.33, 0.66]) {
    const yy = y0 + (y1 - y0) * t;
    const zz = z + (bz - z) * t;
    k.add(k.block(15.98, yy - 0.03, zz, 16.04, yy + 0.03, zz + 0.85), C.timber);
  }
  k.add(k.block(15.92, 4.55, z, 16.04, 4.67, z + 1.45), C.timber);
  barrel(k, 15.5, 5.3, z, 0.2, 0.45);
  // The ladder from the balcony to the terrace, against the third floor's face.
  for (const y of [0.85, 1.45]) k.add(k.block(14.66, y - 0.03, bz, 14.74, y + 0.03, FLOORS[3] + 0.8), C.timber);
  for (let zz = bz + 0.3; zz < FLOORS[3] + 0.6; zz += 0.32) k.add(k.block(14.66, 0.85, zz, 14.74, 1.45, zz + 0.04), C.timber);
  // The cables from the top of the load down to the rail, on both sides, with their deadeyes.
  for (const y of [0.12, 7.88])
    for (const [x1, z0] of [
      [17.2, FLOORS[1] + 0.1],
      [19.6, FLOORS[1] + 0.1],
    ] as const) {
      line(k, [14.45, y, FLOORS[3] + 0.3], [x1, y, z0 + 0.45], 0.03, C.rope);
      k.add(k.drum(x1, y, z0 + 0.3, z0 + 0.5, 0.08, 0.08, 10), C.darkWood);
    }
}

// ---------------------------------------------------------------------------
// The working deck and the head

function deck(k: Kit, rampSouth: boolean): void {
  const z = FLOORS[1];
  const d = new Lit(k);
  planks(d, 15.0, 21.0, 0.2, H - 0.05, z, C.plank, 701, 0.38);
  d.done();
  // The rail along the south edge, open where the ramp comes down.
  if (rampSouth) {
    rail(k, [15.1, 7.9], [18.2, 7.9], z, 0.6, C.hullDark);
  } else rail(k, [15.1, 7.9], [20.9, 7.9], z, 0.6, C.hullDark);
  rail(k, [16.9, 0.15], [20.9, 0.15], z, 0.6, C.hullDark);
  // The winch, its drum round to the south, between iron cheeks, with its gear and crank.
  const wx = 18.9;
  for (const y of [0.7, 2.6])
    sunLift(k.add(k.hullOf([[17.9, y, z], [19.9, y, z], [18.6, y, 6.55], [19.2, y, 6.55], [17.9, y + 0.2, z], [19.9, y + 0.2, z], [18.6, y + 0.2, 6.55], [19.2, y + 0.2, 6.55]]), C.hullDark), IRON_LIFT);
  k.add(pipe(k.P(wx, 0.9, 5.6), k.P(wx, 2.6, 5.6), 0.62, 0.62, 22), C.hull);
  k.add(pipe(k.P(wx, 1.05, 5.6), k.P(wx, 2.45, 5.6), 0.7, 0.7, 22), C.rope);
  k.add(pipe(k.P(wx, 2.8, 5.6), k.P(wx, 2.9, 5.6), 0.85, 0.85, 26), C.brass);
  k.add(pipe(k.P(wx, 2.9, 5.6), k.P(wx, 3.15, 5.6), 0.16, 0.16, 12), C.hullDark);
  k.add(k.block(wx - 0.05, 3.1, 5.6, wx + 0.05, 3.2, 6.25), C.hullDark);
  k.add(pipe(k.P(wx, 3.2, 6.25), k.P(wx, 3.5, 6.25), 0.05, 0.05, 8), C.darkWood);
  // The boom's foot: two iron cheeks and the brass-capped pin it turns on.
  for (const y of [3.0, 4.75])
    sunLift(k.add(k.hullOf([[16.2, y, z], [17.9, y, z], [16.6, y, 6.0], [17.4, y, 6.0], [16.2, y + 0.25, z], [17.9, y + 0.25, z], [16.6, y + 0.25, 6.0], [17.4, y + 0.25, 6.0]]), C.hullDark), IRON_LIFT);
  k.add(pipe(k.P(17, 2.85, 5.3), k.P(17, 5.15, 5.3), 0.3, 0.3, 18), C.hull);
  for (const y of [2.8, 5.15]) k.add(pipe(k.P(17, y, 5.3), k.P(17, y + 0.06, 5.3), 0.36, 0.36, 18), C.brass);
  // The feed main from the furnace along the deck to the boom.
  k.add(pipe(k.P(15.0, 3.75, 4.85), k.P(16.4, 3.75, 4.85), 0.15, 0.15, 12), C.brassDark);
  for (const x of [15.4, 16.2]) k.add(pipe(k.P(x, 3.75, 4.85), k.P(x + 0.08, 3.75, 4.85), 0.2, 0.2, 12), C.brass);
  // Crates, barrels, rope and a hatch where the citizens don't stand.
  crate(k, 17.3, 0.75, z, 0.5, 3);
  crate(k, 17.35, 1.35, z, 0.4, 4);
  crate(k, 17.3, 1.0, z + 0.5, 0.36, 5);
  barrel(k, 20.4, 0.7, z);
  barrel(k, 20.5, 1.3, z, 0.2, 0.46);
  barrel(k, 20.45, 2.1, z);
  coil(k, 20.3, 3.4, z, 0.26);
  coil(k, 15.9, 7.2, z, 0.2);
  k.add(k.block(19.4, 3.6, z - 0.03, 20.5, 4.6, z + 0.005, 0.02), C.hullDark);
  k.add(k.block(19.48, 3.68, z - 0.02, 20.42, 4.52, z + 0.008), C.darkWood);
  for (const x of [16.3, 20.6]) {
    k.add(k.drum(x, 7.45, z, z + 0.3, 0.13, 0.11, 12), C.hullDark);
    k.add(k.drum(x, 7.45, z + 0.3, z + 0.36, 0.16, 0.16, 12), C.hullDark);
  }
}

function head(k: Kit): void {
  // The chart room in the carriage under the helm.
  cutRoom(k, { x0: 21.6, x1: 25.2, z0: FLOORS[0], z1: CEIL[0], back: "iron", floor: "plank", kind: "chart", seed: 801, s: 1.5 });
  // The wheelhouse on the deck: walls in ochre and timber, the near side open.
  const z0 = FLOORS[1];
  const z1 = 7.3;
  partition(k, 21.0, 21.25, z0, z1, "plaster", 802, 0.4);
  partition(k, 25.55, 25.8, z0, z1, "plaster", 803, 3.1);
  cutRoom(k, { x0: 21.25, x1: 25.55, z0, z1, back: "plaster", floor: "plank", seed: 804 }, (r) => {
    // The wheel on its pedestal, the binnacle and the telegraph.
    r.add(k.block(24.1, 5.9, z0, 24.4, 6.15, z0 + 0.85, 0.03), C.darkWood);
    const wheel = new THREE.TorusGeometry(0.42, 0.045, 8, 24);
    const p = k.P(24.25, 6.2, z0 + 1.2);
    wheel.translate(p.x, p.y, p.z);
    r.add(wheel, C.darkWood);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const q0 = k.P(24.25, 6.2, z0 + 1.2);
      const q1 = k.P(24.25 + Math.cos(a) * 0.55, 6.2, z0 + 1.2 + Math.sin(a) * 0.55);
      r.add(pipe(q0, q1, 0.025, 0.025, 6), C.darkWood);
    }
    r.add(k.ball(24.25, 6.24, z0 + 1.2, 0.07), C.brass);
    r.add(k.drum(22.4, 5.7, z0, z0 + 0.9, 0.12, 0.16, 14), C.brassDark);
    r.add(k.ball(22.4, 5.7, z0 + 1.0, 0.2), C.brass);
    r.add(k.drum(23.2, 5.5, z0, z0 + 1.0, 0.07, 0.09, 10), C.brassDark);
    discS(k, 23.2, 5.45, z0 + 1.1, 0.17, 0.08, C.brass);
    // The chart shelf on the back wall.
    r.add(k.block(21.5, YB, z0 + 1.0, 23.4, YB + 0.3, z0 + 1.06), C.darkWood);
    for (let i = 0; i < 7; i++)
      r.add(k.drum(21.65 + i * 0.25, YB + 0.15, z0 + 1.06, z0 + 1.32, 0.06, 0.06, 8), C.trim, 0.85 + (i % 3) * 0.08);
  });
  // Its body behind the room, following the raked prow, and its east face with the windows.
  k.add(k.hullOf([
    [21.0, 0.4, z0], [23.9, 0.4, z0], [25.8, 3.2, z0], [25.8, YB - 0.1, z0], [21.0, YB - 0.1, z0],
    [21.0, 0.4, z1], [23.9, 0.4, z1], [25.8, 3.2, z1], [25.8, YB - 0.1, z1], [21.0, YB - 0.1, z1],
  ]), M.ochre.clone().multiplyScalar(0.8));
  const e = new Lit(k);
  boardsE(e, 3.2, H, z0, z1, 25.86, M.ochre, 805, 0.32);
  e.done();
  for (const y of [3.9, 5.1, 6.3, 7.4]) windowE(k, 25.87, y, 5.6, 0.36, 0.95, false);
  for (const zz of [z0 + 0.05, 5.4, 6.7, z1 - 0.05])
    k.add(k.block(25.86, 3.2, zz - 0.05, 25.92, H, zz + 0.05), C.timber);
  // Windows on the raked face too.
  const nx = 2.8;
  const ny = -1.9;
  const nl = Math.hypot(nx, ny);
  plate(k, [[23.9, 0.4, z0], [25.8, 3.2, z0], [25.8, 3.2, z1], [23.9, 0.4, z1]], [nx / nl, ny / nl, 0], M.ochre, 0.6, 806);
  // The roof: hipped and low, teal, with a bell, a whistle and a vent on it.
  const rz = z1;
  k.add(k.block(20.8, 0.2, rz, 26.05, H + 0.15, rz + 0.18), C.timber);
  k.add(k.hullOf([
    [20.75, 0.15, rz + 0.18], [24.05, 0.15, rz + 0.18], [26.1, 3.2, rz + 0.18], [26.1, H + 0.25, rz + 0.18], [20.75, H + 0.25, rz + 0.18],
    [21.6, 1.5, rz + 0.75], [24.6, 2.6, rz + 0.75], [24.6, 6.9, rz + 0.75], [21.6, 6.9, rz + 0.75],
  ]), M.roofT);
  k.add(k.block(21.9, 3.2, rz + 0.7, 24.3, 5.4, rz + 0.8), M.roofT.clone().multiplyScalar(0.8));
  // The bell in its frame.
  for (const y of [3.6, 4.6]) k.add(k.block(22.35, y - 0.05, rz + 0.8, 22.45, y + 0.05, rz + 1.9), C.timber);
  k.add(k.block(22.3, 3.5, rz + 1.85, 22.5, 4.7, rz + 1.95), C.timber);
  k.add(k.hullOf([[22.4, 4.1, rz + 1.82], ...Array.from({ length: 10 }, (_, i): P3 => {
    const a = (i / 10) * Math.PI * 2;
    return [22.4 + Math.cos(a) * 0.24, 4.1 + Math.sin(a) * 0.24, rz + 1.3];
  })]), C.brass);
  k.add(pipe(k.P(23.6, 4.4, rz + 0.8), k.P(23.6, 4.4, rz + 1.6), 0.07, 0.07, 10), C.brassDark);
  k.add(k.drum(23.6, 4.4, rz + 1.6, rz + 1.85, 0.07, 0.16, 12), C.brass);
  // The vent cowl, turned to the wind.
  k.add(k.drum(24.0, 3.2, rz + 0.75, rz + 1.3, 0.15, 0.15, 12), M.tin);
  k.add(k.ball(24.0, 3.3, rz + 1.42, 0.24, 1, 1, 1), M.tin);
  k.lights.push(k.P(23.4, YB + 1.3, (z0 + z1) / 2));
}

// ---------------------------------------------------------------------------
// The lamp

function bez(t: number): [number, number] {
  const [a, b, c] = BOOM;
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]];
}

function bezTangent(t: number): [number, number] {
  const [a, b, c] = BOOM;
  const dx = 2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]);
  const dz = 2 * (1 - t) * (b[2] - a[2]) + 2 * t * (c[2] - b[2]);
  const l = Math.hypot(dx, dz);
  return [dx / l, dz / l];
}

/** The boom: a curved lattice of four chords, laced and battened, with the ladder and the feed. */
function boom(k: Kit): void {
  const N = 16;
  const y = LANTERN.y;
  type F = { c: P3[]; p: [number, number]; n: [number, number]; w: number; t: number };
  const frames: F[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 0.97;
    const p = bez(t);
    const [dx, dz] = bezTangent(t);
    const n: [number, number] = [-dz, dx];
    const w = 0.66 - 0.24 * t;
    const c: P3[] = [];
    for (const sy of [-1, 1])
      for (const sn of [-1, 1]) c.push([p[0] + n[0] * w * sn, y + w * sy, p[1] + n[1] * w * sn]);
    frames.push({ c, p, n, w, t });
  }
  const iron = C.hull;
  const sAcross = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < N; i++) {
    const a = frames[i] as F;
    const b = frames[i + 1] as F;
    for (let c = 0; c < 4; c++)
      sunLift(k.add(beam(k.P(...(a.c[c] as P3)), k.P(...(b.c[c] as P3)), sAcross, 0.2, 0.2, 0.17, 0.17, 0.04), iron), IRON_LIFT);
    // Lacing on the two faces that show, near and top, and on the far and under faces too.
    const faces: [number, number][] = [
      [0, 2],
      [1, 3],
      [0, 1],
      [2, 3],
    ];
    for (const [f, [p, q]] of faces.entries()) {
      const [from, to] = (i + f) % 2 ? [p, q] : [q, p];
      k.add(beam(k.P(...(a.c[from] as P3)), k.P(...(b.c[to] as P3)), f < 2 ? new THREE.Vector3(a.n[0], a.n[1], 0) : sAcross, 0.08, 0.08, 0.08, 0.08, 0.02), C.hullDark);
    }
  }
  for (const f of frames) {
    for (const [p, q] of [
      [0, 1],
      [2, 3],
      [0, 2],
      [1, 3],
    ] as const) {
      const pa = f.c[p] as P3;
      const pb = f.c[q] as P3;
      const s = Math.abs(pa[1] - pb[1]) > 0.1 ? new THREE.Vector3(0, 1, 0) : sAcross;
      k.add(beam(k.P(...pa), k.P(...pb), s, 0.1, 0.1, 0.1, 0.1, 0.02), C.hullDark);
    }
  }
  // Brass bands round the chords at every fourth frame.
  for (let i = 2; i < N; i += 4) {
    const f = frames[i] as F;
    for (const c of f.c) k.add(k.ball(c[0], c[1], c[2], 0.15), C.brass);
  }
  // The ladder up its near side, to the lantern's gallery.
  const ly = y + 0.75;
  let prev: [number, number] | null = null;
  let since = 0;
  const steps = 200;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 0.93;
    const p = bez(t);
    const [dx, dz] = bezTangent(t);
    const n: [number, number] = [-dz, dx];
    if (prev) {
      since += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      for (const s of [-0.24, 0.24])
        k.add(
          pipe(k.P(prev[0] + n[0] * s, ly, prev[1] + n[1] * s), k.P(p[0] + n[0] * s, ly, p[1] + n[1] * s), 0.03, 0.03, 5),
          C.hullDark,
        );
      if (since > 0.34) {
        since = 0;
        k.add(pipe(k.P(p[0] - n[0] * 0.24, ly, p[1] - n[1] * 0.24), k.P(p[0] + n[0] * 0.24, ly, p[1] + n[1] * 0.24), 0.025, 0.025, 5), C.brassDark);
      }
    }
    prev = p;
  }
  for (let i = 1; i < N; i += 3) {
    const f = frames[i] as F;
    const c = f.c[3] as P3;
    k.add(beam(k.P(c[0], c[1], c[2]), k.P(f.p[0], ly, f.p[1]), new THREE.Vector3(0, 1, 0), 0.05, 0.05, 0.05, 0.05, 0.01), C.hullDark);
  }
  // The feed main under it, from the deck to the lantern, flanged.
  const under = (t: number): P3 => {
    const p = bez(t);
    const [dx, dz] = bezTangent(t);
    const w = 0.66 - 0.24 * t + 0.28;
    return [p[0] + dz * w, y, p[1] - dx * w];
  };
  let last = under(0);
  k.add(pipe(k.P(16.4, 3.75, 4.85), k.P(last[0], y, last[2]), 0.15, 0.15, 12), C.brassDark);
  for (let i = 1; i <= 40; i++) {
    const p = under((i / 40) * 0.97);
    k.add(pipe(k.P(...last), k.P(...p), 0.14, 0.14, 12), C.brassDark);
    if (i % 5 === 0) k.add(k.ball(p[0], p[1], p[2], 0.2, 1, 1, 1), C.brass);
    last = p;
  }
  // The stays from the tip back to the posts on the load's roof, with turnbuckles.
  for (const sy of STAY_POSTS) {
    const a: P3 = [LANTERN.x - 0.4, y + (sy < 3 ? -0.35 : 0.35), LANTERN.gallery - 0.1];
    const b: P3 = [14.2, sy, 12.55];
    line(k, a, b, 0.05, C.hullDark);
    const m: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    k.add(pipe(k.P(m[0] - 0.3, m[1], m[2]), k.P(m[0] + 0.3, m[1], m[2]), 0.09, 0.09, 10), C.brass);
  }
}

/** The lantern on the boom's tip: a collar, the gallery and rail, the lit glass, the brass cap. */
function lantern(k: Kit): void {
  const { x, y } = LANTERN;
  const tip = bez(0.97);
  k.add(pipe(k.P(tip[0], y, tip[1]), k.P(x, y, LANTERN.gallery - 0.25), 0.5, 0.7, 18), C.hull);
  k.add(k.drum(x, y, LANTERN.gallery - 0.35, LANTERN.gallery - 0.1, 0.75, 1.05, 24), C.hullDark);
  k.add(k.drum(x, y, LANTERN.gallery - 0.1, LANTERN.gallery + 0.05, 1.55, 1.55, 32), C.hullDark);
  for (let a = 0; a < 18; a++) {
    const t = (a / 18) * Math.PI * 2;
    const px = x + Math.cos(t) * 1.45;
    const py = y + Math.sin(t) * 1.45;
    k.add(k.block(px - 0.03, py - 0.03, LANTERN.gallery + 0.05, px + 0.03, py + 0.03, LANTERN.gallery + 0.55), C.hullDark);
  }
  const ring = new THREE.TorusGeometry(1.45, 0.045, 6, 48);
  ring.rotateX(Math.PI / 2);
  const rp = k.P(x, y, LANTERN.gallery + 0.55);
  ring.translate(rp.x, rp.y, rp.z);
  k.add(ring, C.brass);
  // An iron base, eight panes of pale lit glass between heavy iron bars, a peaked iron cap
  // trimmed in brass, a vent and a finial.
  const g0 = LANTERN.glass0;
  const g1 = 16.05;
  k.add(k.drum(x, y, LANTERN.gallery + 0.05, g0, 1.18, 1.1, 8), C.hullDark);
  k.add(k.drum(x, y, g0 - 0.12, g0, 1.2, 1.2, 8), C.brass);
  k.addGlow(k.drum(x, y, g0, g1, 1.02, 1.02, 8), col("#ffd98e").multiplyScalar(1.02));
  k.addGlow(k.ball(x, y, (g0 + g1) / 2, 0.45, 1, 1, 1.3), col("#fff0c8").multiplyScalar(1.05));
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * Math.PI * 2;
    const px = x + Math.cos(t) * 1.04;
    const py = y + Math.sin(t) * 1.04;
    k.add(k.block(px - 0.07, py - 0.07, g0, px + 0.07, py + 0.07, g1), C.hullDark);
  }
  k.add(k.drum(x, y, g0 + 0.62, g0 + 0.68, 1.05, 1.05, 8), C.hullDark);
  k.add(k.drum(x, y, g1, g1 + 0.14, 1.28, 1.28, 8), C.brass);
  k.add(k.drum(x, y, g1 + 0.14, 16.72, 1.32, 0.3, 8), C.hullDark);
  k.add(k.drum(x, y, 16.72, 16.86, 0.34, 0.34, 12), C.brassDark);
  k.add(k.drum(x, y, 16.86, 16.9, 0.42, 0.42, 12), C.hullDark);
  k.add(k.ball(x, y, LANTERN.cap - 0.05, 0.12), C.brass);
  k.add(pipe(k.P(x, y, LANTERN.cap), k.P(x, y, LANTERN.cap + 0.9), 0.03, 0.02, 6), C.hullDark);
  k.add(k.block(x, y - 0.02, LANTERN.cap + 0.6, x + 0.5, y + 0.02, LANTERN.cap + 0.75), C.brassDark);
  k.lights.push(k.P(x, y + 1.7, (LANTERN.glass0 + LANTERN.glass1) / 2));
}

// ---------------------------------------------------------------------------
// The legs

/** Pad radius of the heavy legs. */
const PAD_B = 1.25;
/** Where the lamp's stays come back to on the terrace, north of the awning. */
const STAY_POSTS = [0.7, 4.1] as const;
const MAST_TOP = 19.6;
const STACKS: readonly (Stack & { r: number })[] = [
  { x: 0.2, y: 1.15, top: 15.3, r: 0.3 },
  { x: 1.15, y: 1.75, top: 16.0, r: 0.34 },
  { x: 2.15, y: 1.25, top: 14.9, r: 0.27 },
];

const NEAR: readonly Omit<Leg, "near">[] = [
  { hip: [-0.35, 6.0, 3.0], knee: [-3.1, 9.9, 7.2], ankle: [-2.95, 11.55, 1.45], foot: [-2.95, 11.85], middle: false, wide: 1.6 },
  { hip: [15.8, 7.7, 3.0], knee: [16.6, 10.35, 7.2], ankle: [17.15, 11.55, 1.45], foot: [17.2, 11.85], middle: true, wide: 1.5 },
  { hip: [26.3, 6.0, 3.0], knee: [29.0, 9.9, 7.2], ankle: [28.9, 11.55, 1.45], foot: [28.9, 11.85], middle: false, wide: 1.6 },
];

/** The six legs, in legsOf's order: far stern, middle, prow, then near. */
export function bearerLegs(): Leg[] {
  const mirror = (q: P3): P3 => [q[0], H - q[1], q[2]];
  const out: Leg[] = [];
  for (const l of NEAR)
    out.push({ ...l, hip: mirror(l.hip), knee: mirror(l.knee), ankle: mirror(l.ankle), foot: [l.foot[0], H - l.foot[1]], near: false });
  for (const l of NEAR) out.push({ ...l, near: true });
  return out;
}

interface LegParts {
  readonly thigh: Kit;
  readonly shin: Kit;
  readonly foot: Kit;
  readonly earth: Kit;
}

const EARTH = [col("#433a2c"), col("#5e5240"), col("#6c5e44")] as const;

function across(l: Leg): V {
  const hx = l.foot[0] - l.hip[0];
  const hy = l.foot[1] - l.hip[1];
  let sx = hy;
  let sy = -hx;
  const len = Math.hypot(sx, sy) || 1;
  sx /= len;
  sy /= len;
  if (sx * SHEAR + sy <= 0) {
    sx = -sx;
    sy = -sy;
  }
  return new THREE.Vector3(sx, 0, sy);
}

function xyz(k: Kit, p: V): [number, number, number] {
  return [p.x - k.ox, p.z - k.oy, p.y];
}

/** One heavy leg: the hip's bearing, a deep plated thigh with its ram, the knee, the shin, the pad. */
function heavyLeg(k: Kit, l: Leg, i: number, p: LegParts): void {
  const t = l.near ? 1 : 0.72;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const lift = (into: Kit) => (g: THREE.BufferGeometry, c: THREE.Color) => {
    sunLift(into.add(g, c), IRON_LIFT);
  };
  const plateK = lift(k);
  const plateT = lift(p.thigh);
  const plateS = lift(p.shin);
  const plateF = lift(p.foot);
  const s = across(l);
  const hip = k.P(...l.hip);
  const knee = k.P(...l.knee);
  const ankle = k.P(...l.ankle);
  const foot = k.P(l.foot[0], l.foot[1], 0);

  // The pad: a hex sole with three claws, a drum on it and the post up to the ankle.
  const pad: [number, number, number][] = [];
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * 2 * j) / 6 + 0.25;
    pad.push([l.foot[0] + PAD_B * Math.cos(a), l.foot[1] + PAD_B * Math.sin(a), -0.06]);
    pad.push([l.foot[0] + PAD_B * 0.82 * Math.cos(a), l.foot[1] + PAD_B * 0.82 * Math.sin(a), 0.38]);
  }
  plateF(k.hullOf(pad), dark);
  for (let j = 0; j < 3; j++) {
    const a = (Math.PI * 2 * j) / 3 + (l.near ? 0.5 : -0.5) + 0.25;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    plateF(k.hullOf([
      [l.foot[0] + c * PAD_B * 0.7 - sn * 0.22, l.foot[1] + sn * PAD_B * 0.7 + c * 0.22, 0],
      [l.foot[0] + c * PAD_B * 0.7 + sn * 0.22, l.foot[1] + sn * PAD_B * 0.7 - c * 0.22, 0],
      [l.foot[0] + c * (PAD_B + 0.45), l.foot[1] + sn * (PAD_B + 0.45), 0],
      [l.foot[0] + c * PAD_B * 0.7, l.foot[1] + sn * PAD_B * 0.7, 0.45],
    ]), dark);
  }
  plateF(k.drum(l.foot[0], l.foot[1], 0.38, 0.55, 0.62, 0.52, 18), iron);
  plateF(beam(foot.clone().setY(0.5), ankle, s, 0.72, 0.72, 0.64, 0.64, 0.1), dark);
  plateF(k.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.46), dark);
  // The ground round it, pressed and broken.
  const berm = new THREE.LatheGeometry(
    [
      new THREE.Vector2(PAD_B * 0.95, -0.04),
      new THREE.Vector2(PAD_B + 0.06, 0.08),
      new THREE.Vector2(PAD_B + 0.35, 0.06),
      new THREE.Vector2(PAD_B + 0.85, 0.01),
      new THREE.Vector2(PAD_B + 1.15, -0.01),
    ],
    28,
  );
  berm.translate(foot.x, 0, foot.z);
  p.earth.add(berm, EARTH[0]);
  const n = 12;
  for (let j = 0; j < n; j++) {
    const h = (q: number): number => hash2(i, j, q);
    const a0 = (Math.PI * 2 * (j + h(1) * 0.4)) / n + 0.04;
    const a1 = (Math.PI * 2 * (j + 1)) / n - 0.04;
    const r0 = PAD_B + 0.04;
    const r1 = PAD_B + 0.45 + h(3) * 0.35;
    const up = 0.14 + h(4) * 0.14;
    const at = (a: number, r: number, z: number): P3 => [l.foot[0] + Math.cos(a) * r, l.foot[1] + Math.sin(a) * r, z];
    p.earth.add(
      k.hullOf([at(a0, r0, up), at(a1, r0, up * 0.85), at(a0, r1, 0.03), at(a1, r1, 0.03), at((a0 + a1) / 2, r1 + 0.06, 0.02), at(a0, r0, -0.05), at(a1, r0, -0.05), at((a0 + a1) / 2, r1, -0.05)]),
      EARTH[1 + Math.floor(h(5) * 2)] as THREE.Color,
    );
  }

  // The shin, with an armour plate down its front.
  const sw = 1.05;
  plateS(beam(knee, ankle, s, sw, 1.35, sw * 0.8, 0.95, 0.16), iron);
  const axis = new THREE.Vector3().subVectors(ankle, knee).normalize();
  let face = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (face.z < 0) face = face.negate();
  const pa = knee.clone().lerp(ankle, 0.14).addScaledVector(face, 0.6);
  const pb = knee.clone().lerp(ankle, 0.7).addScaledVector(face, 0.45);
  plateS(beam(pa, pb, s, sw * 0.72, 0.14, sw * 0.6, 0.12, 0.05), iron.clone().multiplyScalar(1.12));
  for (const f of [0.35, 0.6]) {
    const c = knee.clone().lerp(ankle, f);
    plateS(beam(c, c.clone().addScaledVector(axis, 0.07), s, sw + 0.06, 1.3, sw + 0.06, 1.3, 0.16), dark);
  }

  // The thigh, two tiles deep in its plane, with plate seams across it and a ram along it.
  const wide = l.wide;
  const [da, db] = [2.2, 1.6];
  plateT(beam(hip, knee, s, wide, da, wide * 0.88, db, 0.2), iron);
  const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
  for (const f of [0.28, 0.5, 0.72]) {
    const c = hip.clone().lerp(knee, f);
    const w = wide + (wide * 0.88 - wide) * f;
    const d = da + (db - da) * f;
    plateT(beam(c, c.clone().addScaledVector(dir, 0.08), s, w + 0.06, d + 0.06, w + 0.06, d + 0.06, 0.2), dark);
  }
  {
    let low = new THREE.Vector3().crossVectors(dir, s).normalize();
    if (low.y > 0) low = low.negate();
    const side = s.clone().multiplyScalar(wide / 2 + 0.24);
    const a = hip.clone().addScaledVector(low, 1.2).add(side).add(new THREE.Vector3(0, -0.4, 0));
    const b = hip.clone().lerp(knee, 0.84).addScaledVector(low, 0.85).add(side);
    const m = a.clone().lerp(b, 0.5);
    plateT(pipe(a, m, 0.26, 0.26, 16), dark);
    p.thigh.add(pipe(m, b, 0.14, 0.14, 12), C.steel.clone().multiplyScalar(t));
    plateT(k.ball(...xyz(k, a), 0.3), dark);
    p.thigh.add(pipe(m.clone().addScaledVector(dir, -0.05), m.clone().addScaledVector(dir, 0.08), 0.29, 0.29, 16), brass);
  }
  // The knee: a pin across with brass caps, a hub facing the viewer, and a lamp on top.
  const hw = wide / 2 + 0.16;
  plateS(pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), 0.85, 0.85, 26), iron);
  p.shin.add(pipe(knee.clone().addScaledVector(s, hw), knee.clone().addScaledVector(s, hw + 0.1), 0.55, 0.45, 22), brass);
  const [kx, , kz] = l.knee;
  const ky0 = l.knee[1];
  plateS(pipe(k.P(kx, ky0, kz), k.P(kx, ky0 + 1.0, kz), 0.66, 0.66, 26), iron);
  p.shin.add(pipe(k.P(kx, ky0 + 1.0, kz), k.P(kx, ky0 + 1.1, kz), 0.46, 0.42, 22), brass);
  p.shin.add(pipe(k.P(kx, ky0 + 1.1, kz), k.P(kx, ky0 + 1.18, kz), 0.16, 0.13, 14), brass.clone().multiplyScalar(1.25));
  const lamp = knee.clone().add(new THREE.Vector3(0, 1.08, 0));
  const lp = xyz(k, lamp);
  p.shin.add(k.block(lp[0] - 0.26, lp[1] - 0.2, lp[2] - 0.3, lp[0] + 0.26, lp[1] + 0.2, lp[2] + 0.14, 0.04), brass);
  p.shin.addGlow(k.block(lp[0] - 0.17, lp[1] + 0.2, lp[2] - 0.2, lp[0] + 0.17, lp[1] + 0.22, lp[2] + 0.05), GLOW.lamp);
  plateS(k.block(lp[0] - 0.3, lp[1] - 0.24, lp[2] + 0.14, lp[0] + 0.3, lp[1] + 0.24, lp[2] + 0.22, 0.02), dark);
  // The hip's bearing.
  plateK(k.ball(l.hip[0], l.hip[1], l.hip[2], 0.75), dark);
  k.add(pipe(hip.clone().addScaledVector(s, 0.5), hip.clone().addScaledVector(s, 0.85), 0.42, 0.36, 20), brass);
}

// ---------------------------------------------------------------------------
// The ramp

function ramp(k: Kit, side: string): void {
  let top: [P3, P3];
  let foot: [P3, P3];
  const z = FLOORS[1];
  if (side === "south") {
    top = [[18.3, H, z], [20.8, H, z]];
    foot = [[18.3, H + 3.6, 0], [20.8, H + 3.6, 0]];
  } else if (side === "east") {
    top = [[W, 4.6, z], [W, 3.0, z]];
    foot = [[W + 3.4, 4.6, 0], [W + 3.4, 3.0, 0]];
  } else if (side === "west") {
    top = [[0, 2.6, FLOORS[0]], [0, 4.2, FLOORS[0]]];
    foot = [[-2.4, 2.6, 0], [-2.4, 4.2, 0]];
  } else return;
  const [s0, s1] = top.map((p) => k.P(...p)) as [V, V];
  const [e0, e1] = foot.map((p) => k.P(...p)) as [V, V];
  const down = new THREE.Vector3().subVectors(e0, s0).normalize();
  const acr = new THREE.Vector3().subVectors(s1, s0).normalize();
  const lo = new THREE.Vector3(0, -0.14, 0);
  for (const [s, e] of [
    [s0, e0],
    [s1, e1],
  ] as const) {
    k.add(beam(s.clone().add(lo), e.clone().add(lo), acr, 0.16, 0.34, 0.16, 0.34, 0.03), C.darkWood);
    for (const t of [0.08, 0.5, 0.92]) {
      const q = s.clone().lerp(e, t);
      k.add(beam(q, q.clone().add(new THREE.Vector3(0, 0.8, 0)), acr, 0.06, 0.06, 0.05, 0.05, 0.01), C.brassDark);
    }
    k.add(beam(s.clone().lerp(e, 0.08).add(new THREE.Vector3(0, 0.78, 0)), s.clone().lerp(e, 0.92).add(new THREE.Vector3(0, 0.78, 0)), acr, 0.04, 0.04, 0.04, 0.04, 0.01), C.rope);
  }
  const treads = 13;
  for (let j = 0; j < treads; j++) {
    const t = (j + 0.45) / treads;
    const g = beam(s0.clone().lerp(e0, t), s1.clone().lerp(e1, t), down, 0.22, 0.07, 0.22, 0.07, 0.015);
    shade(k.add(g, C.plank), 0.9 + hash2(j, 1, 3) * 0.2);
  }
}

// ---------------------------------------------------------------------------
// The city

function part(k: Kit, pivot: V, solid: THREE.Material, glow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pivot);
  const add = (geoms: readonly THREE.BufferGeometry[], mat: THREE.Material, lit: boolean): void => {
    if (!geoms.length) return;
    const geo = join(geoms);
    geo.translate(-pivot.x, -pivot.y, -pivot.z);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = lit;
    m.receiveShadow = lit;
    g.add(m);
  };
  add(k.solid, solid, true);
  add(k.glow, glow, false);
  return g;
}

const DIR_A = new THREE.Vector3();
const DIR_B = new THREE.Vector3();

/** Mockup B standing in for `cityOf`. */
export function bearerOf(stand: Stand3): City3 {
  const { x: ox, y: oy } = stand.landing.city;
  const k = new Kit(ox, oy);
  const rampKit = new Kit(ox, oy);
  carriage(k);
  furnaceRoom(k);
  vaultRoom(k);
  floor2(k);
  floor3(k);
  top(k);
  stern(k);
  eastFace(k);
  deck(k, stand.landing.rampSide === "south");
  head(k);
  boom(k);
  lantern(k);
  ramp(rampKit, stand.landing.rampSide);
  // The point lights the landing hangs: furnace, vault, galley, bunks, the middle house.
  for (const [x, y, z] of [
    [5, 6.6, 2.8],
    [11.2, 6.6, 2.8],
    [7.0, 6.6, 5.8],
    [6.4, 6.6, 8.8],
    [4.0, 6.4, 11.4],
  ] as const)
    k.lights.push(k.P(x, y, z));
  const legs = bearerLegs();
  const parts: LegParts[] = legs.map(() => ({
    thigh: new Kit(ox, oy),
    shin: new Kit(ox, oy),
    foot: new Kit(ox, oy),
    earth: new Kit(ox, oy),
  }));
  for (const [i, l] of legs.entries()) heavyLeg(k, l, i, parts[i] as LegParts);

  const mat = cityMaterial();
  const glow = glowing();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const solid = new THREE.Mesh(join(k.solid), mat);
  solid.castShadow = true;
  solid.receiveShadow = true;
  body.add(solid);
  body.add(new THREE.Mesh(join(k.glow), glow));
  const rampPart = part(rampKit, new THREE.Vector3(), mat, glow);
  body.add(rampPart);
  const sky = new CitySky(1, k.ox, k.oy, STACKS, [6.55, 1.8, MAST_TOP]);
  sky.group.userData.smoke = true;
  body.add(sky.group);
  const rigs = legs.map((l, i) => {
    const p = parts[i] as LegParts;
    const hip = k.P(...l.hip);
    const knee = k.P(...l.knee);
    const ankle = k.P(...l.ankle);
    const r = {
      thigh: part(p.thigh, hip, mat, glow),
      shin: part(p.shin, knee, mat, glow),
      foot: part(p.foot, ankle, mat, glow),
      hip,
      knee,
      ankle,
    };
    group.add(r.thigh, r.shin, r.foot);
    return r;
  });
  const earth = parts.map((p) => {
    const e = part(p.earth, new THREE.Vector3(), mat, glow);
    group.add(e);
    return e;
  });
  const base = legsOf(1);
  const pose = (walking: readonly Leg[] | null, ride: number): void => {
    const lift = ride * RIDE_SCALE;
    body.position.y = lift;
    for (const [i, r] of rigs.entries()) {
      const w = walking?.[i];
      const b = base[i];
      if (!w || !b) {
        r.thigh.position.copy(r.hip);
        r.shin.position.copy(r.knee);
        r.foot.position.copy(r.ankle);
        r.thigh.quaternion.identity();
        r.shin.quaternion.identity();
        continue;
      }
      const mine = walkingLeg(legs[i] as Leg, w.foot[0] - b.foot[0], w.lift ?? 0, lift);
      const hip = k.P(...mine.hip);
      const knee = k.P(...mine.knee);
      const ankle = k.P(...mine.ankle);
      r.thigh.position.copy(hip);
      r.thigh.quaternion.setFromUnitVectors(
        DIR_A.subVectors(r.knee, r.hip).normalize(),
        DIR_B.subVectors(knee, hip).normalize(),
      );
      r.shin.position.copy(knee);
      r.shin.quaternion.setFromUnitVectors(
        DIR_A.subVectors(r.ankle, r.knee).normalize(),
        DIR_B.subVectors(ankle, knee).normalize(),
      );
      r.foot.position.copy(ankle);
    }
  };
  let tris = 0;
  group.traverse((n) => {
    if (n instanceof THREE.Mesh && !n.parent?.userData.smoke)
      tris += (n.geometry.getAttribute("position") as THREE.BufferAttribute).count / 3;
  });
  group.userData.tris = tris;
  return {
    group,
    lights: k.lights,
    body,
    ramp: rampPart,
    earth,
    update: (tick) => sky.update(tick),
    pose,
  };
}

// ---------------------------------------------------------------------------
// Where citizens stand aboard

/** A floor's open edge for a citizen the sim has on the old deck at hull (x, y). */
export function aboardAt(id: number, x: number, y: number): [number, number, number] {
  if (x >= 15 && x <= 21) return [x, Math.max(5.2, Math.min(7.6, y)), FLOORS[1]];
  if (x > 21) return [Math.min(25.2, Math.max(21.8, x)), 7.0, hash2(id, 2, 9) < 0.5 ? FLOORS[0] : FLOORS[1]];
  const f = Math.floor(hash2(id, 1, 9) * 4);
  const spans: readonly [number, number][] = [
    [0.8, 14.2],
    [-0.3, 14.3],
    [-1.3, 13.9],
    [-2.6, 10.5],
  ];
  const [a, b] = spans[f] as [number, number];
  return [Math.max(a, Math.min(b, x)), 6.7 + hash2(id, 3, 9) * 0.9, FLOORS[f] as number];
}

/** The fifteen places aboard for the transit still, as the brief has them, in hull tiles. */
export const TRANSIT_PLACES: readonly P3[] = [
  // The working deck.
  [17.6, 6.9, FLOORS[1]],
  [18.7, 7.35, FLOORS[1]],
  [19.6, 6.6, FLOORS[1]],
  [20.5, 7.3, FLOORS[1]],
  // The head: the chart room and the helm.
  [22.8, 7.0, FLOORS[0]],
  [23.3, 7.1, FLOORS[1]],
  // Two on each of the load's floors.
  [5.6, 6.9, FLOORS[0]],
  [11.6, 7.2, FLOORS[0]],
  [1.4, 7.0, FLOORS[1]],
  [7.6, 7.2, FLOORS[1]],
  [0.6, 7.1, FLOORS[2]],
  [11.4, 7.0, FLOORS[2]],
  [-1.6, 7.0, FLOORS[3]],
  [8.4, 7.0, FLOORS[3]],
];

/** The boom's ladder: where on it the fifteenth stands, and the rung's height. */
export function ladderPlace(): P3 {
  const t = 0.24;
  const [x, z] = bez(t);
  const [dx, dz] = bezTangent(t);
  return [x + dz * 0.2, LANTERN.y + 0.95, z - dx * 0.2 - 0.25];
}
