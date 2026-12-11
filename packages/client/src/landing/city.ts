// The parked city on the live landing (docs/art.md, section 7; the art brief
// on #841, from mockup a on #834): a walking machine city on spider legs,
// built in the landing's cabinet projection from its plan and heights, in
// flat fills of three tones a material.
//
// - The hull is the sim's footprint, 26 by 8 tiles (30 by 8), its belly 1.5
//   above the ground and its deck at 4. The near face is cut away between
//   the end legs to show a row of rooms, each 4 tiles wide or more, with a
//   wall a tile thick between them and its fixtures against the back wall.
// - The far half of the deck carries the houses, stacked two and three high
//   to 7.5, the lantern tower and the engine house's three stacks in the two
//   tall columns the sim's lee was cut for, to 14, and the crane at the prow.
//   The near half is open planking.
// - The legs are the sim's count, thighs two tiles thick with a piston and a
//   brass knee lamp, on hex foot pads; far legs a tone darker.
// - The ramp comes down from the deck's rim on the side the landing gives.
//
// The parts are drawn in CITY_PARTS order, all of them before anything that
// stands on or round the city, so no figure is ever under the city
// (art.md, section 4). Only the smoke and the flag (`citySky`) change with
// the beat, and the dust (`cityDust`) on the ticks after the legs plant.
//
// Until #842 gives citizens posts on the open deck, the sim stands them on
// all eight deck rows, and the far ones are where the houses are. `deckAt`
// draws the eight rows over the open deck, rows 3 to 8, keeping x and the
// order of the rows, and blends that away down an east or west ramp.

import { CITIES, type CitySize, cityOf, type Edge, RAMP_WIDTH } from "@idlin/sim";
import { type Drawing, drawing, ellipse, hull as hullOf, type Op } from "./draw.ts";
import { CITY, castOf } from "./palette.ts";
import { DEPTH, SHEAR } from "./project.ts";

type P = readonly [number, number];
export type P3 = readonly [number, number, number];
export type Tones = readonly [string, string, string];

/** The belly's height when parked, and the deck's, in tiles. */
export const BELLY_Z = 1.5;
export const DECK_Z = 4;
/** The rooms' floor, a slab over the belly, and the deck's underside over them. */
const FLOOR_Z = 1.68;
const CEIL_Z = 3.74;
/** How deep a room is, from the near face to its back wall. */
const ROOM_DEEP = 2.6;
/** The first row of the open deck: the houses stand north of it. */
export const OPEN_ROW = 3;
/** The houses' and the crane's highest point, and the tower's and the stacks'. */
export const HOUSES_TOP = 7.5;
export const TALL_TOP = 14;
/** The ticks after the legs plant that dust is drawn on, in its three drawings. */
export const DUST_TICKS = 30;

// The pen's weights in screen pixels (art.md, section 2).
const HEAVY = 5;
const CONTOUR = 3;
const FORM = 1.5;
const HAIR = 0.75;

const LINE = CITY.line;
const IRON = CITY.iron;
const BELLY = CITY.belly;
const BRASS = CITY.brass;
const PLANK = CITY.planks;
const ROOM = CITY.roomWood;
const DARK_IRON = CITY.darkIron;
const STEEL = CITY.steel;
const WINDOW = CITY.window;
const STRAKE: Tones = ["#933a20", CITY.strake, "#e0744c"];
const SOOT = BELLY[0];

/** A colour a step darker: the far legs are a tone darker than the near (art.md, section 7). */
export function darker(hex: string, k = 0.72): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const c = (s: number): string =>
    Math.round(((n >> s) & 255) * k)
      .toString(16)
      .padStart(2, "0");
  return `#${c(16)}${c(8)}${c(0)}`;
}
const far = (t: Tones): Tones => [darker(t[0]), darker(t[1]), darker(t[2])];

// ---------------------------------------------------------------------------
// Vectors

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: P3): P3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const lerp3 = (a: P3, b: P3, k: number): P3 => add(a, sub(b, a), k);

/** Toward the viewer: a face whose outward normal points this way at all is seen. */
const VIEW: P3 = [SHEAR, 1, DEPTH];
/** The key light, from the west, a little south, and above (art.md, section 3). */
const LIGHT: P3 = unit([-0.62, 0.3, 0.72]);

/** The tone a face takes by its normal: lit toward the light, shade turned away, else base. */
function toneOf(n: P3, t: Tones): string {
  const b = dot(unit(n), LIGHT);
  return b > 0.45 ? t[2] : b > -0.05 ? t[1] : t[0];
}
const seen = (n: P3): boolean => dot(n, VIEW) > 1e-6;

// ---------------------------------------------------------------------------
// The pen

/** Collects ops in screen pixels from the hull's north-west corner at the ground. */
export class Pen {
  readonly ops: Op[] = [];
  readonly t: number;
  /** Detail drawn only at this many pixels a tile or more: what drops out as the camera widens. */
  readonly detail: boolean;
  readonly fine: boolean;
  constructor(t: number) {
    this.t = t;
    this.detail = t >= 14;
    this.fine = t >= 22;
  }
  p(x: number, y: number, z = 0): [number, number] {
    return [(x - SHEAR * y) * this.t, (DEPTH * y - z) * this.t];
  }
  pp(q: P3): [number, number] {
    return this.p(q[0], q[1], q[2]);
  }
  flat(list: readonly P3[]): number[] {
    const out: number[] = [];
    for (const q of list) out.push(...this.pp(q));
    return out;
  }
  /** A filled polygon, with an ink edge `w` px wide (0 for none). */
  face(list: readonly P3[], c: string, w = FORM): void {
    const pts = this.flat(list);
    this.ops.push({ k: "fill", pts, c });
    if (w > 0 && (this.detail || w >= CONTOUR))
      this.ops.push({ k: "line", pts, c: LINE, w, closed: true });
  }
  /** A filled polygon in screen pixels. */
  fill(pts: readonly number[], c: string): void {
    this.ops.push({ k: "fill", pts: [...pts], c });
  }
  /** A stroke through world points. */
  line(list: readonly P3[], c: string, w: number, closed = false): void {
    this.ops.push({ k: "line", pts: this.flat(list), c, w, closed });
  }
  /** One ink line round the outside of world points: the silhouette of a convex solid. */
  outline(list: readonly P3[], w: number): void {
    const pts = hullOf(list.map((q) => this.pp(q)));
    if (pts.length >= 6) this.ops.push({ k: "line", pts, c: LINE, w, closed: true });
  }
  /** A disc on screen, `r` tiles across its radius, with an optional ink ring. */
  dot(q: P3, r: number, c: string, ring = 0): void {
    const [x, y] = this.pp(q);
    const pts = ellipse(x, y, r * this.t, r * this.t, r * this.t > 6 ? 18 : 10);
    this.ops.push({ k: "fill", pts, c });
    if (ring > 0) this.ops.push({ k: "line", pts, c: LINE, w: ring, closed: true });
  }

  /** A box from (x0, y0, z0) to (x1, y1, z1): its east face, south face and top, by the light. */
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    t: Tones,
    w = FORM,
    top = true,
  ): void {
    this.face(
      [
        [x1, y1, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x1, y1, z1],
      ],
      t[0],
      w,
    );
    this.face(
      [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      t[1],
      w,
    );
    if (top)
      this.face(
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        t[2],
        w,
      );
  }

  /**
   * A beam from `a` to `b`, `w` tiles across along `s` and `d` deep along the third axis, each
   * tapering from its value at `a` to its value at `b`: the faces that are seen, shaded by the
   * light, and one ink line round its outside.
   */
  prism(
    a: P3,
    b: P3,
    s: P3,
    wa: number,
    wb: number,
    da: number,
    db: number,
    t: Tones,
    sil = HEAVY,
  ): P3[] {
    const axis = unit(sub(b, a));
    const n = unit(cross(axis, s));
    const corner = (q: P3, w: number, d: number, i: number, j: number): P3 =>
      add(add(q, s, (i * w) / 2), n, (j * d) / 2);
    const ring = (q: P3, w: number, d: number): P3[] => [
      corner(q, w, d, 1, 1),
      corner(q, w, d, 1, -1),
      corner(q, w, d, -1, -1),
      corner(q, w, d, -1, 1),
    ];
    const ra = ring(a, wa, da);
    const rb = ring(b, wb, db);
    // The four long faces: +s (corners 0, 1), -n (1, 2), -s (2, 3), +n (3, 0).
    const normals: P3[] = [s, [-n[0], -n[1], -n[2]], [-s[0], -s[1], -s[2]], n];
    for (let k = 0; k < 4; k++) {
      const nk = normals[k] as P3;
      if (!seen(nk)) continue;
      const i = k;
      const j = (k + 1) % 4;
      this.face([ra[i] as P3, ra[j] as P3, rb[j] as P3, rb[i] as P3], toneOf(nk, t), FORM);
    }
    // The end caps, where one shows past a joint.
    if (seen([-axis[0], -axis[1], -axis[2]])) this.face(ra, toneOf(axis, t), FORM);
    if (seen(axis)) this.face(rb, toneOf(axis, t), FORM);
    const all = [...ra, ...rb];
    this.outline(all, sil);
    return all;
  }

  /** The points round a vertical cylinder's rim at height z, the seen half from west to east. */
  private arc(cx: number, cy: number, r: number, z: number, a0: number, a1: number): P3[] {
    const out: P3[] = [];
    const n = Math.max(4, Math.round(((a1 - a0) / Math.PI) * 14));
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]);
    }
    return out;
  }

  /**
   * A vertical cylinder from z0 to z1: the seen half in three bands, lit to the west, base, and
   * shade to the east, its top in `cap` if given, and an ink line round it `sil` px wide.
   */
  cyl(
    cx: number,
    cy: number,
    r: number,
    z0: number,
    z1: number,
    t: Tones,
    cap: string | null = t[2],
    sil = CONTOUR,
  ): void {
    // The seen half faces (SHEAR, 1) in plan; a third of it each way from the middle.
    const mid = Math.atan2(1, SHEAR);
    const bands: [number, number, string][] = [
      [mid - Math.PI / 2, mid - Math.PI / 6, t[0]],
      [mid - Math.PI / 6, mid + Math.PI / 6, t[1]],
      [mid + Math.PI / 6, mid + Math.PI / 2, t[2]],
    ];
    for (const [a0, a1, c] of bands) {
      const lo = this.arc(cx, cy, r, z0, a0, a1);
      const hi = this.arc(cx, cy, r, z1, a0, a1).reverse();
      this.face([...lo, ...hi], c, 0);
    }
    const lo = this.arc(cx, cy, r, z0, mid - Math.PI / 2, mid + Math.PI / 2);
    const top = this.arc(cx, cy, r, z1, 0, Math.PI * 2);
    if (cap) this.face(top, cap, 0);
    if (this.detail && sil < CONTOUR) this.line(top, LINE, FORM, true);
    this.outline([...lo, ...top], sil);
  }

  /** A ring band round a cylinder: a short wider cylinder. */
  band(cx: number, cy: number, r: number, z: number, h: number, t: Tones): void {
    this.cyl(cx, cy, r, z, z + h, t, t[2], FORM);
  }

  /** A flat hexagonal pad at `at`, `r` across its corners and `h` high, its sole `z0` up. */
  hex(at: P, r: number, h: number, t: Tones, z0 = 0): P3[] {
    const lo: P3[] = [];
    const hi: P3[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6 + 0.25;
      lo.push([at[0] + r * Math.cos(a), at[1] + r * Math.sin(a) * 0.95, z0]);
      hi.push([at[0] + r * Math.cos(a), at[1] + r * Math.sin(a) * 0.95, z0 + h]);
    }
    for (let k = 0; k < 6; k++) {
      const a = lo[k] as P3;
      const b = lo[(k + 1) % 6] as P3;
      const n: P3 = [(a[1] + b[1]) / 2 - at[1], -((a[0] + b[0]) / 2 - at[0]), 0];
      const out: P3 = [-n[1], n[0], 0];
      if (!seen(out)) continue;
      this.face([a, b, hi[(k + 1) % 6] as P3, hi[k] as P3], toneOf(out, t), FORM);
    }
    this.face(hi, t[2], FORM);
    this.outline([...lo, ...hi], HEAVY);
    return hi;
  }
}

// ---------------------------------------------------------------------------
// The plan

/** The deck's outline at z = 4: chamfered at the stern, cut back hard on the prow's far side. */
export function planOf(size: CitySize): P[] {
  const [W, H] = CITIES[size].hull;
  return [
    [0.3, 0],
    [W - 2, 0],
    [W, OPEN_ROW],
    [W, H - 0.3],
    [W - 0.3, H],
    [0.3, H],
    [0, H - 0.3],
    [0, 0.3],
  ];
}

/** The belly's outline at z = 1.5: the bow raked back under the deck. */
export function bellyOf(size: CitySize): P[] {
  const [W, H] = CITIES[size].hull;
  return [
    [0.3, 0],
    [W - 2.6, 0],
    [W - 0.6, OPEN_ROW],
    [W - 0.6, H - 0.3],
    [W - 0.9, H],
    [0.3, H],
    [0, H - 0.3],
    [0, 0.3],
  ];
}

export type RoomKind = "engine" | "forge" | "vault" | "stores" | "chart";

/** A room of the cutaway: its west and east walls' inner faces, and what it is. */
export interface Room {
  readonly x0: number;
  readonly x1: number;
  readonly kind: RoomKind;
}

/**
 * The cutaway's rooms, stern to prow, between the end legs: each 4 tiles wide or more with a
 * wall a tile thick between it and the next.
 */
const ROOMS: Readonly<Record<CitySize, readonly Room[]>> = {
  1: [
    { x0: 1, x1: 5, kind: "engine" },
    { x0: 6, x1: 10, kind: "forge" },
    { x0: 11, x1: 15, kind: "vault" },
    { x0: 16, x1: 20, kind: "stores" },
    { x0: 21, x1: 25, kind: "chart" },
  ],
  2: [
    { x0: 1, x1: 5.5, kind: "engine" },
    { x0: 6.5, x1: 10.5, kind: "forge" },
    { x0: 11.5, x1: 18.5, kind: "vault" },
    { x0: 19.5, x1: 24, kind: "stores" },
    { x0: 25, x1: 29, kind: "chart" },
  ],
};
export const roomsOf = (size: CitySize): readonly Room[] => ROOMS[size];

/** The middle of each wall between two rooms. */
export const wallsOf = (size: CitySize): number[] => {
  const rooms = ROOMS[size];
  return rooms.slice(1).map((r, i) => ((rooms[i] as Room).x1 + r.x0) / 2);
};

/** The walls a middle near leg runs up, clear of a south ramp's run. */
const LEG_WALLS: Readonly<Record<CitySize, readonly number[]>> = { 1: [10.5], 2: [11, 19] };

/** The lantern tower's middle in plan, and its radius: in the sim's second tall column. */
export function towerOf(size: CitySize): { x: number; y: number; r: number } {
  const [a, w] = CITIES[size].tall[1] as readonly [number, number];
  return { x: a + w / 2, y: 1.5, r: 1.2 };
}

/** The three stacks in the sim's first tall column: middle, radius and top. */
export function stacksOf(size: CitySize): { x: number; y: number; r: number; top: number }[] {
  const [a] = CITIES[size].tall[0] as readonly [number, number];
  return [
    { x: a + 0.7, y: 1.0, r: 0.48, top: 12.8 },
    { x: a + 1.5, y: 1.55, r: 0.48, top: TALL_TOP },
    { x: a + 2.3, y: 2.1, r: 0.48, top: 13.4 },
  ];
}

/** The engine house the stacks rise from, at the stern. */
export const engineHouse = (size: CitySize): Block => {
  const [a, w] = CITIES[size].tall[0] as readonly [number, number];
  return { x0: a + 0.3, x1: a + w + 1.4, y0: 0.2, y1: 2.95, z1: 6.25, kind: "engine" };
};

/** The crane at the prow: its post's middle, the jib's tip and the hook. */
export function craneOf(size: CitySize): { post: P3; tip: P3; hook: P3 } {
  const [W] = CITIES[size].hull;
  return {
    post: [W - 2.5, 1.7, DECK_Z + 1.0],
    tip: [W - 0.35, 1.7, 7.35],
    hook: [W - 0.35, 1.7, 6.1],
  };
}

/**
 * The hook at the end of the crane's jib, in tiles from the hull's north-west corner and tiles
 * up: where the winch line runs from.
 */
export function craneHook(size: CitySize): [number, number, number] {
  const h = craneOf(size).hook;
  return [h[0], h[1], h[2]];
}

// ---------------------------------------------------------------------------
// Houses

interface Block {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  /** The top of its walls; a house's roof stands above it. */
  readonly z1: number;
  readonly kind: "engine" | "tower" | "crane" | "house";
}

export type RoofKind = "gable" | "ridge" | "hip" | "flat";

/** A house on the far half of the deck: its storeys from the deck up, and its roof. */
export interface House {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  /** Each storey's box, from the deck up, each set back on the one under it. */
  readonly storeys: readonly {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
  }[];
  readonly wall: number;
  readonly roof: number;
  readonly roofKind: RoofKind;
  /** How high its roof rises over its top storey. */
  readonly rise: number;
  /** Whether it stands on the front row, facing the open deck. */
  readonly front: boolean;
}

/** The rows of houses on the far half: north and south edges, storeys over the ground floor, and the ground floor's height. */
const HOUSE_ROWS: readonly (readonly [number, number, number, number, number])[] = [
  [0.12, 1.1, 1, 2, 1.2],
  [1.1, 2.06, 1, 1, 1.15],
  [2.06, 2.95, 0, 1, 1.35],
];

const houseCache = new Map<CitySize, House[]>();

/** The houses, laid out once a size from a fixed seed so every landing draws the same city. */
export function housesOf(size: CitySize): House[] {
  const kept = houseCache.get(size);
  if (kept) return kept;
  const [W] = CITIES[size].hull;
  const tower = towerOf(size);
  const eng = engineHouse(size);
  let seed = 834 + size * 97;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const runs: [number, number][] = [
    [eng.x1 + 0.2, tower.x - tower.r - 0.3],
    [tower.x + tower.r + 0.3, W - 3.9],
  ];
  const out: House[] = [];
  for (const [ri, [yn, ys, least, most, ground]] of HOUSE_ROWS.entries()) {
    for (const [r0, r1] of runs) {
      let x = r0 + rnd() * 0.25;
      while (x < r1 - 1.0) {
        let w = 1.3 + rnd() * 1.1;
        if (x + w > r1) w = r1 - x;
        if (w < 1.0) break;
        const x0 = x;
        const x1 = x + w;
        const y0 = yn + rnd() * 0.08;
        const y1 = ys - rnd() * 0.1;
        // Taller toward the tower, so the skyline rises to it.
        const near = 1 - Math.min(1, Math.abs((x0 + x1) / 2 - tower.x) / (W / 2));
        const ups = Math.min(most, least + Math.floor(rnd() * (most - least + 1) + near * 0.6));
        const storeys: House["storeys"][number][] = [];
        let z = DECK_Z;
        let bx0 = x0;
        let bx1 = x1;
        let by0 = y0;
        let by1 = y1;
        for (let k = 0; k <= ups; k++) {
          const h = k === 0 ? ground : 0.85;
          storeys.push({ x0: bx0, x1: bx1, y0: by0, y1: by1, z0: z, z1: z + h });
          z += h;
          bx0 += 0.08 + rnd() * 0.18;
          bx1 -= 0.08 + rnd() * 0.18;
          by0 += 0.05;
          by1 -= 0.14 + rnd() * 0.08;
        }
        const pick = rnd();
        const roofKind: RoofKind =
          pick < 0.42 ? "gable" : pick < 0.66 ? "hip" : pick < 0.86 ? "ridge" : "flat";
        const rise = Math.min(
          HOUSES_TOP - z,
          roofKind === "flat" ? 0.14 : roofKind === "ridge" ? 0.45 : 0.6,
        );
        out.push({
          x0,
          x1,
          y0,
          y1,
          storeys,
          wall: Math.floor(rnd() * 3),
          roof: Math.floor(rnd() * 3),
          roofKind,
          rise,
          front: ri === HOUSE_ROWS.length - 1,
        });
        x = x1 + 0.08 + rnd() * 0.12;
      }
    }
  }
  houseCache.set(size, out);
  return out;
}

function drawHouse(pen: Pen, h: House): void {
  const wall = CITY.walls[h.wall] as Tones;
  const roof = CITY.roofs[h.roof] as Tones;
  const corners: P3[] = [];
  for (const [k, s] of h.storeys.entries()) {
    pen.box(s.x0, s.x1, s.y0, s.y1, s.z0, s.z1, wall, FORM, true);
    corners.push(
      [s.x0, s.y1, s.z0],
      [s.x1, s.y1, s.z0],
      [s.x1, s.y0, s.z0],
      [s.x0, s.y1, s.z1],
      [s.x1, s.y1, s.z1],
      [s.x1, s.y0, s.z1],
      [s.x0, s.y0, s.z1],
    );
    if (!pen.detail) continue;
    // Windows on the south face, dark by day, and a door on the front row's ground floor.
    const wide = s.x1 - s.x0;
    const n = Math.max(1, Math.floor(wide / 0.62));
    const zw = s.z0 + (s.z1 - s.z0) * 0.38;
    for (let i = 0; i < n; i++) {
      const cx = s.x0 + ((i + 0.5) * wide) / n;
      const door = h.front && k === 0 && i === Math.floor(n / 2);
      const [w2, z0, z1] = door ? [0.17, s.z0, s.z0 + 0.66] : [0.12, zw, zw + 0.32];
      pen.face(
        [
          [cx - w2, s.y1, z0],
          [cx + w2, s.y1, z0],
          [cx + w2, s.y1, z1],
          [cx - w2, s.y1, z1],
        ],
        door ? ROOM[0] : WINDOW,
        HAIR,
      );
    }
    if (s.y1 - s.y0 > 0.6) {
      const cy = (s.y0 + s.y1) / 2;
      pen.face(
        [
          [s.x1, cy + 0.11, zw],
          [s.x1, cy - 0.11, zw],
          [s.x1, cy - 0.11, zw + 0.3],
          [s.x1, cy + 0.11, zw + 0.3],
        ],
        WINDOW,
        HAIR,
      );
    }
  }
  const top = h.storeys[h.storeys.length - 1] as House["storeys"][number];
  const { x0, x1, y0, y1, z1 } = top;
  const z2 = z1 + h.rise;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  const o = 0.07;
  if (h.roofKind === "gable") {
    // Ridge running north to south: the gable end faces the deck.
    pen.face(
      [
        [x0 - o, y1 + o, z1],
        [xm, y1 + o, z2],
        [xm, y0, z2],
        [x0 - o, y0, z1],
      ],
      roof[2],
    );
    pen.face(
      [
        [xm, y1 + o, z2],
        [x1 + o, y1 + o, z1],
        [x1 + o, y0, z1],
        [xm, y0, z2],
      ],
      roof[0],
    );
    pen.face(
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [xm, y1, z2 - 0.05],
      ],
      wall[1],
    );
    corners.push([x0 - o, y1 + o, z1], [x1 + o, y1 + o, z1], [xm, y1 + o, z2], [xm, y0, z2]);
  } else if (h.roofKind === "ridge") {
    // Ridge running east to west: the south slope faces the deck.
    pen.face(
      [
        [x1, y1, z1],
        [x1, y0, z1],
        [x1, ym, z2],
      ],
      wall[0],
    );
    pen.face(
      [
        [x0 - o, y1 + o, z1],
        [x1 + o, y1 + o, z1],
        [x1 + o, ym, z2],
        [x0 - o, ym, z2],
      ],
      roof[1],
    );
    corners.push([x0 - o, y1 + o, z1], [x1 + o, y1 + o, z1], [x1 + o, ym, z2], [x0 - o, ym, z2]);
  } else if (h.roofKind === "hip") {
    const apex: P3 = [xm, ym, z2];
    const c: P3[] = [
      [x0 - o, y0 - o, z1],
      [x1 + o, y0 - o, z1],
      [x1 + o, y1 + o, z1],
      [x0 - o, y1 + o, z1],
    ];
    // West (lit), south (base), east (shade); the north slope is turned away.
    pen.face([c[3] as P3, c[0] as P3, apex], roof[2]);
    pen.face([c[2] as P3, c[3] as P3, apex], roof[1]);
    pen.face([c[1] as P3, c[2] as P3, apex], roof[0]);
    corners.push(...c, apex);
  } else {
    pen.box(x0 - o, x1 + o, y0 - o, y1 + o, z1, z2, roof, FORM);
    corners.push([x0 - o, y1 + o, z2], [x1 + o, y0 - o, z2], [x0 - o, y0 - o, z2]);
  }
  // A chimney on some, inside the houses' height.
  if (pen.detail && h.roofKind !== "flat" && (h.wall + h.roof) % 2 === 0 && x1 - x0 > 1.2) {
    const cx = x0 + (x1 - x0) * 0.72;
    const ztop = Math.min(HOUSES_TOP, z2 + 0.18);
    pen.box(
      cx - 0.1,
      cx + 0.1,
      ym - 0.1,
      ym + 0.1,
      z1 + h.rise * 0.4,
      ztop,
      CITY.walls[1] as Tones,
    );
  }
  pen.outline(corners, CONTOUR);
}

// ---------------------------------------------------------------------------
// The legs

export interface Leg {
  readonly hip: P3;
  readonly knee: P3;
  readonly ankle: P3;
  /** Where the foot pad stands on the ground. */
  readonly foot: P;
  /** How high the pad's sole is off the ground: 0 planted, more for a leg in the air. */
  readonly lift?: number;
  readonly near: boolean;
  /** A middle leg, which lies in the north to south plane through a room's wall. */
  readonly middle: boolean;
  /** How wide the thigh is across its plane, and how deep in it. */
  readonly wide: number;
}

/** The foot pad's radius across its corners. */
export const PAD = 1.0;

/**
 * The city's legs, in tiles from the hull's north-west corner: the sim's count, half near and
 * half far. The end legs mount past the two ends of the cutaway and splay out to the corners
 * of the ground the feet stand on; each middle leg lies in the north to south plane through a
 * wall between two rooms. Far legs mirror the near ones north to south.
 */
export function legsOf(size: CitySize): Leg[] {
  const [W, H] = CITIES[size].hull;
  const [FW, FH] = CITIES[size].feet;
  const outX = (FW - W) / 2;
  const outY = (FH - H) / 2;
  const near: Omit<Leg, "near">[] = [];
  const end = (hx: number, fx: number): Omit<Leg, "near"> => {
    const hip: P3 = [hx, H - 0.6, 2.35];
    const foot: P = [fx, H + outY - 1.1];
    const kx = hx + (fx - hx) * 0.55;
    const ky = hip[1] + (foot[1] - hip[1]) * 0.55;
    return {
      hip,
      knee: [kx, ky, 6.2],
      ankle: [fx + (hx - fx) * 0.06, foot[1] - 0.25, 1.15],
      foot,
      middle: false,
      wide: 1.0,
    };
  };
  near.push(end(0.15, -outX + 1.1));
  // A middle leg leans east as it comes south by as much as the projection carries it west, so
  // on screen it stands straight over its wall and covers as little of the rooms as it can.
  for (const x of LEG_WALLS[size])
    near.push({
      hip: [x, H + 0.05, 2.45],
      knee: [x + SHEAR * 2.35, H + 2.4, 6.2],
      ankle: [x + SHEAR * (outY - 1.35), H + outY - 1.3, 1.15],
      foot: [x + SHEAR * (outY - 1.15), H + outY - 1.1],
      middle: true,
      wide: 0.7,
    });
  near.push(end(W - 0.25, W + outX - 1.1));
  const mirror = (q: P3): P3 => [q[0], H - q[1], q[2]];
  const out: Leg[] = [];
  for (const l of near)
    out.push({
      ...l,
      hip: mirror(l.hip),
      knee: mirror(l.knee),
      ankle: mirror(l.ankle),
      foot: [l.foot[0], H - l.foot[1]],
      near: false,
    });
  for (const l of near) out.push({ ...l, near: true });
  if (out.length !== cityOf(size).legs)
    throw new Error(`city ${size} draws ${out.length} legs, the sim has ${cityOf(size).legs}`);
  return out;
}

/**
 * Leg `l` walking: its pad `dx` tiles east of its parked mark and `z` up, its hip `rise` tiles
 * higher with the hull. The ankle keeps its place over the pad, and the knee is placed from the
 * foot: the thigh and shin keep their parked lengths, and the knee bends the way it does parked,
 * in the plane through the hip and the ankle.
 */
export function walkingLeg(l: Leg, dx: number, z: number, rise: number): Leg {
  const hip: P3 = [l.hip[0], l.hip[1], l.hip[2] + rise];
  const foot: P = [l.foot[0] + dx, l.foot[1]];
  const ankle: P3 = [l.ankle[0] + dx, l.ankle[1], l.ankle[2] + z];
  const thigh = Math.hypot(...sub(l.knee, l.hip));
  const shin = Math.hypot(...sub(l.ankle, l.knee));
  const reach = sub(ankle, hip);
  const d = Math.min(thigh + shin - 1e-3, Math.max(1e-3, Math.hypot(...reach)));
  const u = unit(reach);
  // The parked knee's bend, off the parked line from hip to ankle, kept square to the new line.
  const u0 = unit(sub(l.ankle, l.hip));
  const k0 = sub(l.knee, l.hip);
  const off0 = sub(k0, add([0, 0, 0], u0, dot(k0, u0)));
  const bend = unit(sub(off0, add([0, 0, 0], u, dot(off0, u))));
  const a = (thigh * thigh - shin * shin + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, thigh * thigh - a * a));
  const knee = add(add(hip, u, a), bend, h);
  return { ...l, hip, knee, ankle, foot, lift: z };
}

/** A leg's drawing at `tile` pixels a tile, in pixels from the hull's north-west corner at the ground. */
export function legOps(tile: number, l: Leg): Op[] {
  const pen = new Pen(tile);
  drawLeg(pen, l);
  return pen.ops;
}

/** The across and deep axes of a leg's thigh and shin: across its plane, and in it. */
function legAxes(l: Leg): { s: P3 } {
  const h: P3 = [l.foot[0] - l.hip[0], l.foot[1] - l.hip[1], 0];
  let s = unit([h[1], -h[0], 0]);
  if (!seen(s)) s = [-s[0], -s[1], 0];
  return { s };
}

function drawLeg(pen: Pen, l: Leg): void {
  const t: Tones = l.near ? IRON : far(IRON);
  const dark: Tones = l.near ? BELLY : far(BELLY);
  const brass: Tones = l.near ? BRASS : far(BRASS);
  const { s } = legAxes(l);
  // The foot pad, then the post up to the ankle.
  const lift = l.lift ?? 0;
  const top = pen.hex(l.foot, PAD, 0.3, dark, lift);
  if (pen.fine)
    for (const q of top.filter((_, i) => i % 2 === 0))
      pen.dot(lerp3(q, [l.foot[0], l.foot[1], lift + 0.3], 0.25), 0.06, brass[1]);
  pen.prism([l.foot[0], l.foot[1], lift + 0.28], l.ankle, s, 0.55, 0.55, 0.55, 0.55, dark);
  // The shin, with an armour plate down its front.
  const shin = pen.prism(l.knee, l.ankle, s, l.middle ? 0.62 : 0.8, 0.6, 1.15, 0.8, t);
  void shin;
  if (pen.detail) {
    const axis = unit(sub(l.ankle, l.knee));
    const n = unit(cross(axis, s));
    const face = seen(n) ? n : ([-n[0], -n[1], -n[2]] as P3);
    const a = add(lerp3(l.knee, l.ankle, 0.18), face, 0.5);
    const b = add(lerp3(l.knee, l.ankle, 0.62), face, 0.4);
    pen.prism(a, b, s, 0.4, 0.34, 0.12, 0.1, [t[1], t[2], t[2]], FORM);
  }
  pen.dot(l.ankle, 0.34, dark[1], FORM);
  // The thigh: two tiles deep in its plane at the hip (a middle leg's a little less, to keep
  // it off the rooms either side), with plate seams across it.
  const wide = l.wide;
  const [da, db] = l.middle ? [1.7, 1.3] : [2.0, 1.45];
  pen.prism(l.hip, l.knee, s, wide, wide * 0.9, da, db, t);
  if (pen.detail) {
    const axis = unit(sub(l.knee, l.hip));
    const n = unit(cross(axis, s));
    for (const k of [0.3, 0.55, 0.8]) {
      const c = lerp3(l.hip, l.knee, k);
      const d = (da + (db - da) * k) / 2;
      const w = (wide + (wide * 0.9 - wide) * k) / 2;
      const ends: P3[] = [add(add(c, n, d), s, w), add(add(c, n, -d), s, w)];
      if (seen(s)) pen.line(ends, LINE, FORM);
      if (pen.fine) for (const e of ends) pen.dot(lerp3(e, c, 0.2), 0.05, brass[2]);
    }
  }
  // The piston along the thigh's seen side, from a lug under the hip to the knee.
  {
    const axis = unit(sub(l.knee, l.hip));
    const n = unit(cross(axis, s));
    const low = dot(n, [0, 0, 1]) < 0 ? n : ([-n[0], -n[1], -n[2]] as P3);
    const side = add([0, 0, 0], s, wide / 2 + 0.18);
    const a = add(add(add(l.hip, low, 1.05), side), [0, 0, -0.35]);
    const b = add(add(lerp3(l.hip, l.knee, 0.82), low, 0.8), side);
    const m = lerp3(a, b, 0.5);
    pen.prism(a, m, s, 0.36, 0.36, 0.36, 0.36, dark, FORM);
    pen.prism(m, b, s, 0.2, 0.2, 0.2, 0.2, l.near ? STEEL : far(STEEL), FORM);
  }
  // The knee: a joint with a brass hub, and the knee lamp on top of it.
  pen.dot(l.knee, 0.72, t[1], HEAVY);
  pen.dot(add(l.knee, [-0.08, 0, 0.08]), 0.36, brass[1], FORM);
  if (pen.detail) pen.dot(add(l.knee, [-0.12, 0, 0.14]), 0.13, brass[2]);
  const lamp = add(l.knee, [0, 0, 0.92]);
  pen.box(
    lamp[0] - 0.22,
    lamp[0] + 0.22,
    lamp[1] - 0.18,
    lamp[1] + 0.18,
    lamp[2] - 0.3,
    lamp[2] + 0.14,
    brass,
    FORM,
  );
  pen.face(
    [
      [lamp[0] - 0.15, lamp[1] + 0.18, lamp[2] - 0.22],
      [lamp[0] + 0.15, lamp[1] + 0.18, lamp[2] - 0.22],
      [lamp[0] + 0.15, lamp[1] + 0.18, lamp[2] + 0.06],
      [lamp[0] - 0.15, lamp[1] + 0.18, lamp[2] + 0.06],
    ],
    WINDOW,
    HAIR,
  );
  // The hip's bearing where a leg meets the hull.
  if (l.near) {
    pen.dot(l.hip, 0.55, t[0], CONTOUR);
    pen.dot(add(l.hip, [-0.06, 0, 0.06]), 0.28, brass[1]);
  }
}

// ---------------------------------------------------------------------------
// The hull and its rooms

function drawRoom(pen: Pen, size: CitySize, room: Room): void {
  const [, H] = CITIES[size].hull;
  const yb = H - ROOM_DEEP;
  const { x0, x1, kind } = room;
  // Floor, the west wall's face, the back wall: warm mid-dark wood so dyes read on them.
  pen.face(
    [
      [x0, yb, FLOOR_Z],
      [x1, yb, FLOOR_Z],
      [x1, H, FLOOR_Z],
      [x0, H, FLOOR_Z],
    ],
    ROOM[1],
    0,
  );
  if (pen.detail)
    for (let y = yb + 0.5; y < H; y += 0.5)
      pen.line(
        [
          [x0, y, FLOOR_Z],
          [x1, y, FLOOR_Z],
        ],
        ROOM[0],
        HAIR,
      );
  pen.face(
    [
      [x0, H, FLOOR_Z],
      [x0, yb, FLOOR_Z],
      [x0, yb, CEIL_Z],
      [x0, H, CEIL_Z],
    ],
    ROOM[0],
    0,
  );
  pen.face(
    [
      [x0, yb, FLOOR_Z],
      [x1, yb, FLOOR_Z],
      [x1, yb, CEIL_Z],
      [x0, yb, CEIL_Z],
    ],
    ROOM[0],
    0,
  );
  if (pen.detail)
    for (let x = x0 + 0.55; x < x1; x += 0.55)
      pen.line(
        [
          [x, yb, FLOOR_Z],
          [x, yb, CEIL_Z],
        ],
        darker(ROOM[0], 0.8),
        HAIR,
      );
  // The fixtures against the back wall, the front two tiles of floor left clear.
  const f = yb + 0.02;
  const z = FLOOR_Z;
  const m = (x0 + x1) / 2;
  const stair = (west: boolean): void => {
    for (let k = 0; k < 6; k++) {
      const i = west ? k : 5 - k;
      const sx = west ? x0 + 0.05 + i * 0.26 : x1 - 0.05 - (i + 1) * 0.26;
      const h = (6 - i) * 0.33;
      pen.box(sx, sx + 0.26, f, f + 0.9, z, z + h, PLANK, HAIR);
    }
  };
  switch (kind) {
    case "engine": {
      stair(true);
      pen.cyl(x0 + 2.35, f + 0.45, 0.42, z, z + 1.2, DARK_IRON, DARK_IRON[2], FORM);
      pen.band(x0 + 2.35, f + 0.45, 0.46, z + 0.85, 0.12, BRASS);
      pen.box(x1 - 1.35, x1 - 0.2, f, f + 0.65, z, z + 1.15, CITY.walls[1] as Tones, FORM);
      pen.face(
        [
          [x1 - 1.05, f + 0.65, z + 0.18],
          [x1 - 0.5, f + 0.65, z + 0.18],
          [x1 - 0.5, f + 0.65, z + 0.62],
          [x1 - 1.05, f + 0.65, z + 0.62],
        ],
        CITY.coals[1],
        FORM,
      );
      pen.face(
        [
          [x1 - 0.98, f + 0.66, z + 0.18],
          [x1 - 0.57, f + 0.66, z + 0.18],
          [x1 - 0.57, f + 0.66, z + 0.36],
          [x1 - 0.98, f + 0.66, z + 0.36],
        ],
        CITY.coals[2],
        0,
      );
      break;
    }
    case "forge": {
      pen.box(x0 + 0.3, x0 + 1.5, f, f + 0.7, z, z + 0.75, CITY.walls[1] as Tones, FORM);
      pen.face(
        [
          [x0 + 0.42, f + 0.12, z + 0.75],
          [x0 + 1.38, f + 0.12, z + 0.75],
          [x0 + 1.38, f + 0.6, z + 0.75],
          [x0 + 0.42, f + 0.6, z + 0.75],
        ],
        CITY.coals[1],
        HAIR,
      );
      pen.box(m - 0.1, m + 0.1, f + 0.9, f + 1.1, z, z + 0.45, ROOM, HAIR);
      pen.box(m - 0.35, m + 0.35, f + 0.85, f + 1.15, z + 0.45, z + 0.62, DARK_IRON, FORM);
      pen.face(
        [
          [x1 - 1.6, f + 0.2, z + 0.4],
          [x1 - 0.5, f + 0.2, z + 0.62],
          [x1 - 0.5, f + 0.2, z + 0.2],
        ],
        ROOM[2],
        FORM,
      );
      if (pen.detail)
        for (let k = 0; k < 4; k++)
          pen.line(
            [
              [x1 - 1.7 + k * 0.32, f, z + 1.25],
              [x1 - 1.7 + k * 0.32, f, z + 0.85],
            ],
            STEEL[0],
            FORM,
          );
      break;
    }
    case "vault": {
      const heaps = Math.max(2, Math.floor((x1 - x0) / 1.4));
      for (let k = 0; k < heaps; k++) {
        const cx = x0 + 0.8 + (k * (x1 - x0 - 1.8)) / Math.max(1, heaps - 1);
        const r = 0.55 + (k % 2) * 0.12;
        const pts: P3[] = [];
        for (let i = 0; i <= 10; i++) {
          const a = (Math.PI * i) / 10;
          pts.push([cx + r * Math.cos(a), f + 0.35, z + r * 0.8 * Math.sin(a)]);
        }
        pen.face(pts, CITY.gold[1], FORM);
        pen.face(
          pts.slice(4, 11).map((q) => [q[0] - 0.05, q[1] + 0.01, z + (q[2] - z) * 0.92] as P3),
          CITY.gold[2],
          0,
        );
      }
      pen.box(m - 0.45, m + 0.45, f + 0.75, f + 1.25, z, z + 0.48, ROOM, FORM);
      pen.line(
        [
          [m - 0.45, f + 1.25, z + 0.3],
          [m + 0.45, f + 1.25, z + 0.3],
        ],
        BRASS[1],
        FORM,
      );
      break;
    }
    case "stores": {
      for (let k = 0; k < 3; k++)
        pen.box(
          x0 + 0.25 + k * 0.6,
          x0 + 0.8 + k * 0.6,
          f,
          f + 0.6,
          z,
          z + 0.5 + (k % 2) * 0.35,
          PLANK,
          FORM,
        );
      pen.cyl(x0 + 2.4, f + 0.5, 0.28, z, z + 0.62, ROOM, ROOM[2], FORM);
      pen.box(x1 - 1.3, x1 - 0.25, f, f + 0.65, z, z + 0.6, DARK_IRON, FORM);
      pen.cyl(x1 - 0.78, f + 0.32, 0.26, z + 0.6, z + 0.86, IRON, IRON[2], FORM);
      break;
    }
    case "chart": {
      pen.face(
        [
          [x0 + 0.5, f, z + 0.7],
          [x0 + 1.9, f, z + 0.7],
          [x0 + 1.9, f, z + 1.55],
          [x0 + 0.5, f, z + 1.55],
        ],
        "#e9d7a8",
        FORM,
      );
      if (pen.detail)
        pen.line(
          [
            [x0 + 0.65, f, z + 0.9],
            [x0 + 1.1, f, z + 1.3],
            [x0 + 1.5, f, z + 1.05],
            [x0 + 1.75, f, z + 1.4],
          ],
          ROOM[0],
          FORM,
        );
      pen.box(x0 + 0.6, x0 + 1.8, f + 0.7, f + 1.2, z + 0.5, z + 0.62, ROOM, FORM);
      for (let k = 0; k < 3; k++) {
        const x = x0 + 2.3 + k * 0.32;
        pen.line(
          [
            [x, f + 0.05, z + 0.05],
            [x, f + 0.05, z + 1.5],
          ],
          STEEL[1],
          FORM,
        );
      }
      stair(false);
      break;
    }
  }
}

function drawHull(pen: Pen, size: CitySize, side: Edge | null): void {
  const [W, H] = CITIES[size].hull;
  const plan = planOf(size);
  const belly = bellyOf(size);
  const rooms = ROOMS[size];
  const cut0 = (rooms[0] as Room).x0;
  const cut1 = (rooms[rooms.length - 1] as Room).x1;
  // The rooms, seen through the cut.
  for (const room of rooms) drawRoom(pen, size, room);
  // The near face: plate at the two ends, the walls between rooms, the floor's sill and the
  // deck's slab with the red strake.
  const face = (xa: number, xb: number, za: number, zb: number, c: string, w = FORM): void =>
    pen.face(
      [
        [xa, H, za],
        [xb, H, za],
        [xb, H, zb],
        [xa, H, zb],
      ],
      c,
      w,
    );
  face(0.3, cut0, BELLY_Z, DECK_Z, IRON[1]);
  // The prow end slants back with the bow's rake.
  pen.face(
    [
      [cut1, H, BELLY_Z],
      [W - 0.9, H, BELLY_Z],
      [W - 0.3, H, DECK_Z],
      [cut1, H, DECK_Z],
    ],
    IRON[1],
  );
  for (let i = 1; i < rooms.length; i++)
    face((rooms[i - 1] as Room).x1, (rooms[i] as Room).x0, BELLY_Z, CEIL_Z, IRON[1]);
  face(cut0, cut1, BELLY_Z, FLOOR_Z, BELLY[1]);
  // The other seen sides: the stern's south-west corner (lit), the bow's south-east corner and
  // its raked east face (shade).
  pen.face(
    [
      [0, H - 0.3, BELLY_Z],
      [0.3, H, BELLY_Z],
      [0.3, H, DECK_Z],
      [0, H - 0.3, DECK_Z],
    ],
    IRON[2],
  );
  pen.face(
    [
      [W - 0.9, H, BELLY_Z],
      [W - 0.6, H - 0.3, BELLY_Z],
      [W, H - 0.3, DECK_Z],
      [W - 0.3, H, DECK_Z],
    ],
    IRON[0],
  );
  pen.face(
    [
      [W - 0.6, H - 0.3, BELLY_Z],
      [W - 0.6, OPEN_ROW, BELLY_Z],
      [W, OPEN_ROW, DECK_Z],
      [W, H - 0.3, DECK_Z],
    ],
    IRON[0],
  );
  // Plate seams and rivets on the plated faces.
  if (pen.detail) {
    for (const x of [0.3, cut1 + 0.5]) {
      pen.line(
        [
          [x + 0.1, H, BELLY_Z + 0.9],
          [x + (x < 1 ? cut0 - 0.4 : 0.4), H, BELLY_Z + 0.9],
        ],
        IRON[0],
        HAIR,
      );
    }
    for (let y = OPEN_ROW + 1; y < H - 0.3; y += 1.1)
      pen.line(
        [
          [W - 0.6, y, BELLY_Z],
          [W, y, DECK_Z],
        ],
        darker(IRON[0], 0.8),
        HAIR,
      );
    // Portholes down the bow, shut by day.
    for (let k = 0; k < 3; k++) {
      const y = OPEN_ROW + 1.0 + k * 1.3;
      pen.dot([W - 0.25, y, 2.9], 0.2, BRASS[1], FORM);
      pen.dot([W - 0.25, y, 2.9], 0.12, WINDOW);
    }
  }
  if (pen.fine)
    for (let x = 0.5; x < W - 0.4; x += 0.42) {
      if (x > cut0 && x < cut1) continue;
      pen.dot([x, H, BELLY_Z + 0.12], 0.035, BRASS[1]);
    }
  // The strake under the deck's rim, all along the seen sides.
  const strakeZ = DECK_Z - 0.26;
  const rim: [P, P, string][] = [
    [[0, H - 0.3], [0.3, H], STRAKE[2]],
    [[0.3, H], [W - 0.3, H], STRAKE[1]],
    [[W - 0.3, H], [W, H - 0.3], STRAKE[0]],
    [[W, H - 0.3], [W, OPEN_ROW], STRAKE[0]],
  ];
  for (const [a, b, c] of rim)
    pen.face(
      [
        [a[0], a[1], strakeZ],
        [b[0], b[1], strakeZ],
        [b[0], b[1], DECK_Z],
        [a[0], a[1], DECK_Z],
      ],
      c,
    );
  if (pen.detail)
    pen.line(
      [
        [cut0, H, CEIL_Z - 0.02],
        [cut1, H, CEIL_Z - 0.02],
      ],
      BRASS[1],
      FORM,
    );
  // The deck: planks running east to west, their seams, and the two hatches.
  const top = plan.map(([x, y]): P3 => [x, y, DECK_Z]);
  pen.face(top, PLANK[1], 0);
  if (pen.detail) {
    let seed = 791 + size;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const span = (y: number): [number, number] => {
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < plan.length; i++) {
        const a = plan[i] as P;
        const b = plan[(i + 1) % plan.length] as P;
        if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
        const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      return [lo, hi];
    };
    for (let y = OPEN_ROW + 0.5; y < H - 0.05; y += 0.5) {
      const [lo, hi] = span(y);
      pen.line(
        [
          [lo, y, DECK_Z],
          [hi, y, DECK_Z],
        ],
        PLANK[0],
        HAIR,
      );
      for (let x = lo + rnd() * 2.2; x < hi - 0.4; x += 1.6 + rnd() * 1.8)
        pen.line(
          [
            [x, y - 0.5, DECK_Z],
            [x, y, DECK_Z],
          ],
          PLANK[0],
          HAIR,
        );
    }
  }
  // The sim's hatches, where the deck's rows put them on the open deck.
  for (const hx of cityOf(size).hatches) {
    const [x, y] = deckAt(size, null, hx.x + 0.5, hx.y + 0.5);
    pen.face(
      [
        [x - 0.45, y - 0.32, DECK_Z],
        [x + 0.45, y - 0.32, DECK_Z],
        [x + 0.45, y + 0.32, DECK_Z],
        [x - 0.45, y + 0.32, DECK_Z],
      ],
      ROOM[0],
      FORM,
    );
    if (pen.detail)
      pen.line(
        [
          [x - 0.45, y, DECK_Z],
          [x + 0.45, y, DECK_Z],
        ],
        BRASS[0],
        HAIR,
      );
  }
  // The rim's brass edge.
  pen.line(top, BRASS[0], FORM, true);
  // A low rail round the open deck, with a gap where the ramp leaves it.
  const gap = rampGap(size, side);
  const railZ = DECK_Z + 0.32;
  const runs: [P, P][] = [
    [
      [0.06, OPEN_ROW],
      [0.06, H - 0.36],
    ],
    [
      [0.36, H - 0.04],
      [W - 0.36, H - 0.04],
    ],
    [
      [W - 0.06, H - 0.36],
      [W - 0.06, OPEN_ROW],
    ],
  ];
  for (const [a, b] of runs) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len / 0.9));
    let open: P3 | null = null;
    for (let k = 0; k <= steps; k++) {
      const q: P3 = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps, 0];
      const inGap = gap?.(q[0], q[1]);
      if (inGap) {
        open = null;
        continue;
      }
      pen.line(
        [
          [q[0], q[1], DECK_Z],
          [q[0], q[1], railZ],
        ],
        BRASS[0],
        FORM,
      );
      if (open) pen.line([open, [q[0], q[1], railZ]], BRASS[1], FORM + 0.5);
      open = [q[0], q[1], railZ];
    }
  }
  // One heavy line round the hull.
  pen.outline(
    [...plan.map(([x, y]): P3 => [x, y, DECK_Z]), ...belly.map(([x, y]): P3 => [x, y, BELLY_Z])],
    HEAVY,
  );
}

/** Where the ramp leaves the rail: a test on deck points, or null with no ramp. */
function rampGap(size: CitySize, side: Edge | null): ((x: number, y: number) => boolean) | null {
  if (!side || side === "north") return null;
  const q = rampOf(size, side);
  const xs = q.map((c) => c[0]);
  const ys = q.filter((c) => c[2] > 0).map((c) => c[1]);
  if (side === "south") {
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    return (x, y) => y > CITIES[size].hull[1] - 0.5 && x > x0 - 0.1 && x < x1 + 0.1;
  }
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const [W] = CITIES[size].hull;
  return (x, y) => (side === "east" ? x > W - 0.5 : x < 0.5) && y > y0 - 0.1 && y < y1 + 0.1;
}

// ---------------------------------------------------------------------------
// What stands on the far half

function drawTop(pen: Pen, size: CitySize): void {
  const [W, H] = CITIES[size].hull;
  const items: { y: number; x: number; draw: () => void }[] = [];
  for (const h of housesOf(size)) items.push({ y: h.y1, x: h.x0, draw: () => drawHouse(pen, h) });
  // The engine house and its three stacks.
  const eng = engineHouse(size);
  items.push({
    y: eng.y1,
    x: eng.x0,
    draw: () => {
      pen.box(eng.x0, eng.x1, eng.y0, eng.y1, DECK_Z, eng.z1, DARK_IRON, FORM);
      pen.box(
        eng.x0 - 0.08,
        eng.x1 + 0.08,
        eng.y0 - 0.08,
        eng.y1 + 0.08,
        eng.z1,
        eng.z1 + 0.2,
        CITY.roofs[0] as Tones,
        FORM,
      );
      // Its furnace door, shut by day, and a pipe down its front.
      const dx = eng.x0 + 0.5;
      pen.face(
        [
          [dx, eng.y1, DECK_Z],
          [dx + 1.1, eng.y1, DECK_Z],
          [dx + 1.1, eng.y1, DECK_Z + 1.3],
          [dx, eng.y1, DECK_Z + 1.3],
        ],
        DARK_IRON[0],
        FORM,
      );
      pen.line(
        [
          [dx, eng.y1, DECK_Z + 1.3],
          [dx + 1.1, eng.y1, DECK_Z + 1.3],
          [dx + 1.1, eng.y1, DECK_Z],
        ],
        BRASS[1],
        FORM,
      );
      if (pen.detail)
        for (let k = 0; k < 3; k++)
          pen.dot([dx + 0.25 + k * 0.3, eng.y1, DECK_Z + 1.05], 0.06, BRASS[2]);
      pen.cyl(eng.x1 - 0.55, eng.y1 + 0.02, 0.14, DECK_Z, eng.z1 - 0.2, BRASS, BRASS[2], FORM);
      pen.outline(
        [
          [eng.x0, eng.y1, DECK_Z],
          [eng.x1, eng.y1, DECK_Z],
          [eng.x1, eng.y0, DECK_Z],
          [eng.x0 - 0.08, eng.y1 + 0.08, eng.z1 + 0.2],
          [eng.x1 + 0.08, eng.y1 + 0.08, eng.z1 + 0.2],
          [eng.x1 + 0.08, eng.y0 - 0.08, eng.z1 + 0.2],
          [eng.x0 - 0.08, eng.y0 - 0.08, eng.z1 + 0.2],
        ],
        CONTOUR,
      );
      for (const st of stacksOf(size)) {
        pen.cyl(st.x, st.y, st.r, eng.z1, st.top - 0.3, DARK_IRON, null);
        for (let z = eng.z1 + 1.4; z < st.top - 0.8; z += 1.9)
          pen.band(st.x, st.y, st.r + 0.05, z, 0.14, BRASS);
        pen.cyl(st.x, st.y, st.r + 0.1, st.top - 0.3, st.top, BRASS, SOOT);
      }
    },
  });
  // The lantern tower: by day its lantern is dark glass under a gold cap.
  const tw = towerOf(size);
  items.push({
    y: tw.y + tw.r,
    x: tw.x - tw.r,
    draw: () => {
      const wall = CITY.walls[0] as Tones;
      pen.cyl(tw.x, tw.y, tw.r, DECK_Z, 11.4, wall, wall[2]);
      pen.face(
        [
          [tw.x - 0.25, tw.y + tw.r - 0.02, DECK_Z],
          [tw.x + 0.25, tw.y + tw.r - 0.02, DECK_Z],
          [tw.x + 0.25, tw.y + tw.r - 0.02, DECK_Z + 0.8],
          [tw.x - 0.25, tw.y + tw.r - 0.02, DECK_Z + 0.8],
        ],
        ROOM[0],
        FORM,
      );
      for (const z of [7.4, 9.5]) pen.band(tw.x, tw.y, tw.r + 0.08, z, 0.18, IRON);
      if (pen.detail)
        for (const z of [5.6, 8.2, 10.2])
          for (const k of [-0.5, 0, 0.5]) {
            const a = Math.atan2(1, SHEAR) + k;
            const x = tw.x + tw.r * Math.cos(a);
            const y = tw.y + tw.r * Math.sin(a);
            pen.face(
              [
                [x - 0.1, y, z],
                [x + 0.1, y, z],
                [x + 0.1, y, z + 0.42],
                [x - 0.1, y, z + 0.42],
              ],
              WINDOW,
              HAIR,
            );
          }
      pen.cyl(tw.x, tw.y, tw.r + 0.28, 11.4, 11.62, IRON, IRON[2], FORM);
      if (pen.detail)
        for (let k = -3; k <= 3; k++) {
          const a = Math.atan2(1, SHEAR) + k * 0.42;
          const x = tw.x + (tw.r + 0.24) * Math.cos(a);
          const y = tw.y + (tw.r + 0.24) * Math.sin(a);
          pen.line(
            [
              [x, y, 11.62],
              [x, y, 11.95],
            ],
            IRON[0],
            FORM,
          );
        }
      pen.cyl(tw.x, tw.y, 0.95, 11.62, 12.8, [WINDOW, WINDOW, "#33495b"], null, CONTOUR);
      if (pen.detail)
        for (const k of [-1.1, -0.4, 0.3, 1.0]) {
          const a = Math.atan2(1, SHEAR) + k;
          const x = tw.x + 0.95 * Math.cos(a);
          const y = tw.y + 0.95 * Math.sin(a);
          pen.line(
            [
              [x, y, 11.62],
              [x, y, 12.8],
            ],
            BRASS[1],
            FORM,
          );
        }
      // The cap: a dome of three bands, and the flagpole to 14.
      const rings = [1.08, 0.86, 0.55, 0.2];
      for (let i = 0; i < rings.length - 1; i++)
        pen.cyl(
          tw.x,
          tw.y,
          rings[i] as number,
          12.8 + i * 0.2,
          12.8 + (i + 1) * 0.2,
          BRASS,
          BRASS[2],
          i === 0 ? CONTOUR : FORM,
        );
      pen.line(
        [
          [tw.x, tw.y, 13.4],
          [tw.x, tw.y, TALL_TOP],
        ],
        LINE,
        CONTOUR,
      );
    },
  });
  // The crane at the prow, its jib under the houses' height.
  const cr = craneOf(size);
  items.push({
    y: 2.6,
    x: W - 3.6,
    draw: () => {
      const [px, py] = cr.post;
      pen.box(
        px - 0.9,
        px + 0.9,
        py - 0.8,
        py + 0.8,
        DECK_Z,
        DECK_Z + 0.55,
        CITY.walls[2] as Tones,
        CONTOUR,
      );
      pen.cyl(px, py, 0.3, DECK_Z + 0.55, cr.tip[2] - 0.1, BRASS, BRASS[2]);
      const s: P3 = [0, 1, 0];
      pen.prism([px, py, cr.tip[2] - 0.55], cr.tip, s, 0.34, 0.2, 0.42, 0.24, BRASS, CONTOUR);
      if (pen.detail)
        for (let k = 1; k < 7; k++) {
          const q = lerp3([px, py, cr.tip[2] - 0.55], cr.tip, k / 7);
          pen.line([add(q, [-0.12, 0.2, -0.16]), add(q, [0.14, 0.2, 0.14])], LINE, HAIR);
        }
      pen.line([cr.tip, add(cr.hook, [0, 0, 0.12])], LINE, FORM);
      pen.dot(cr.hook, 0.12, IRON[2], FORM);
      pen.box(
        px - 0.55,
        px + 0.25,
        py - 0.45,
        py + 0.45,
        DECK_Z + 0.55,
        DECK_Z + 1.25,
        CITY.walls[0] as Tones,
        FORM,
      );
    },
  });
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const it of items) it.draw();
  // Banners down the fronts of every other house on the front row.
  if (pen.detail) {
    const fronts = housesOf(size).filter((h) => h.front && h.x1 - h.x0 > 1.2);
    fronts.forEach((h, k) => {
      if (k % 2 === 1) return;
      const s0 = h.storeys[0] as House["storeys"][number];
      const c = CITY.roofs[(h.roof + 1 + (k % 2)) % 3] as Tones;
      const x = (s0.x0 + s0.x1) / 2;
      const y = s0.y1 + 0.03;
      const zt = s0.z1 - 0.06;
      pen.face(
        [
          [x - 0.17, y, zt],
          [x + 0.17, y, zt],
          [x + 0.17, y, zt - 0.62],
          [x, y, zt - 0.5],
          [x - 0.17, y, zt - 0.62],
        ],
        c[1],
      );
      pen.line(
        [
          [x - 0.24, y, zt],
          [x + 0.24, y, zt],
        ],
        BRASS[0],
        FORM + 0.5,
      );
      pen.dot([x, y, zt - 0.24], 0.07, BRASS[2]);
    });
  }
  // Lamp strings from the tower's gallery to the rail's two near corners, the lamps unlit by day.
  if (pen.detail) {
    const from: P3[] = [
      [tw.x - 0.9, tw.y + 0.9, 11.5],
      [tw.x + 0.9, tw.y + 0.9, 11.5],
    ];
    const to: P3[] = [
      [0.4, H - 0.05, DECK_Z + 0.35],
      [W - 0.4, H - 0.05, DECK_Z + 0.35],
    ];
    for (let i = 0; i < 2; i++) {
      const a = from[i] as P3;
      const b = to[i] as P3;
      const n = 16;
      const pts: P3[] = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const q = lerp3(a, b, u);
        pts.push([q[0], q[1], q[2] - Math.sin(u * Math.PI) * 1.1]);
      }
      pen.line(pts, LINE, HAIR + 0.25);
      for (let k = 2; k < n; k += 2) pen.dot(pts[k] as P3, 0.08, BRASS[1], HAIR);
    }
  }
}

// ---------------------------------------------------------------------------
// The ramp

/**
 * The ramp's corners, in tiles from the hull's north-west corner: its top on the deck's rim and
 * its foot on the ground two tiles out, over the sim's two ramp tiles. On the east or west the
 * top is where `deckAt` draws the ramp's rows on the open deck. North gives none.
 */
export function rampOf(size: CitySize, side: Edge): [number, number, number][] {
  const [W, H] = CITIES[size].hull;
  const half = RAMP_WIDTH / 2;
  const cx = (W >> 1) + 0.5;
  const cy = (H >> 1) + 0.5;
  if (side === "south")
    return [
      [cx - half, H, DECK_Z],
      [cx + half, H, DECK_Z],
      [cx + half, H + 2, 0],
      [cx - half, H + 2, 0],
    ];
  if (side === "north") return [];
  const edge = side === "east" ? W : 0;
  const out = side === "east" ? W + 2 : -2;
  return [
    [edge, rowOf(size, cy - half), DECK_Z],
    [out, cy - half, 0],
    [out, cy + half, 0],
    [edge, rowOf(size, cy + half), DECK_Z],
  ];
}

function drawRamp(pen: Pen, size: CitySize, side: Edge): void {
  const q = rampOf(size, side) as P3[];
  if (q.length < 4) return;
  const [a, b, c, d] = q as [P3, P3, P3, P3];
  // The two long sides, each from its top on the deck to its foot.
  const [s0, e0, s1, e1] = side === "south" ? [a, d, b, c] : [a, b, d, c];
  // Open treads between two stringers, so what is behind a south ramp shows between them.
  const treads = 9;
  for (let j = 0; j < treads; j++) {
    const k0 = (j + 0.15) / treads;
    const k1 = (j + 0.75) / treads;
    pen.face(
      [lerp3(s0, e0, k0), lerp3(s1, e1, k0), lerp3(s1, e1, k1), lerp3(s0, e0, k1)],
      PLANK[2],
      FORM,
    );
  }
  for (const [s, e] of [
    [s0, e0],
    [s1, e1],
  ] as [P3, P3][]) {
    const lo: P3 = [0, 0, -0.32];
    pen.face([s, e, add(e, lo), add(s, lo)], PLANK[0], FORM);
    // A hand rope on posts.
    const posts = [0.1, 0.5, 0.9].map((k) => lerp3(s, e, k));
    for (const p of posts) pen.line([p, add(p, [0, 0, 0.75])], BRASS[0], FORM);
    pen.line(
      posts.map((p) => add(p, [0, 0, 0.75])),
      BRASS[1],
      FORM,
    );
  }
  pen.outline(
    [
      a,
      b,
      c,
      d,
      add(a, [0, 0, -0.32]),
      add(b, [0, 0, -0.32]),
      add(c, [0, 0, -0.32]),
      add(d, [0, 0, -0.32]),
    ],
    CONTOUR,
  );
}

// ---------------------------------------------------------------------------
// The ground round the feet, the smoke and the flag

function drawCracks(pen: Pen, size: CitySize): void {
  // The ink at 45 per cent (art.md, section 7: cracked ground round a planted foot).
  const ink = `${LINE}73`;
  let seed = 7 + size;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const l of legsOf(size)) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + rnd() * 0.6;
      let r = PAD + 0.05;
      const pts: P3[] = [[l.foot[0] + r * Math.cos(a), l.foot[1] + r * Math.sin(a), 0]];
      const n = 2 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) {
        r += 0.3 + rnd() * 0.35;
        const b = a + (rnd() - 0.5) * 0.7;
        pts.push([l.foot[0] + r * Math.cos(b), l.foot[1] + r * Math.sin(b), 0]);
      }
      pen.line(pts, ink, FORM);
    }
  }
}

/** Which of the dust's three drawings shows `since` ticks after the legs plant, or null for none. */
export function dustStage(since: number): 0 | 1 | 2 | null {
  if (since < 0 || since >= DUST_TICKS) return null;
  return since < 10 ? 0 : since < 20 ? 1 : 2;
}

/** A puff's lobes: across and up from its foot, and their radii, in its width and height. */
const LOBES: readonly (readonly [number, number, number, number])[] = [
  [-0.42, 0.4, 0.4, 0.42],
  [0.02, 0.58, 0.42, 0.58],
  [0.45, 0.36, 0.36, 0.38],
];

/**
 * The dust round the near or the far feet: three low puffs ahead of each pad, each three lobes
 * on the ground with one ink edge round them, shade under, base, and the lit edge on the side
 * the light comes from. Each drawing has them further out, as wide and flatter.
 */
function drawDust(pen: Pen, size: CitySize, stage: 0 | 1 | 2, near: boolean): void {
  for (const l of legsOf(size)) if (l.near === near) dustAt(pen, l.foot, stage);
}

/** The three low puffs ahead of one pad at `foot`, in one of their three drawings. */
function dustAt(pen: Pen, foot: P, stage: 0 | 1 | 2): void {
  const t = CITY.dust;
  const wide = [0.85, 0.85, 0.75][stage] as number;
  const high = [0.42, 0.32, 0.22][stage] as number;
  const out = PAD + 0.1 + stage * 0.45;
  const T = pen.t;
  // Ahead of the pad: to each side of it and in front, on the ground.
  const lobes: [number, number, number, number][] = [];
  for (const a of [0.08, 0.5, 0.92]) {
    const [sx, sy] = pen.p(
      foot[0] + out * Math.cos(a * Math.PI),
      foot[1] + out * Math.sin(a * Math.PI) * 0.8,
      0,
    );
    for (const [x, y, rx, ry] of LOBES)
      lobes.push([sx + x * wide * T, sy - y * high * T, rx * wide * T, ry * high * T]);
  }
  const lay = (dx: number, dy: number, kx: number, ky: number, c: string, grow = 0): void => {
    for (const [x, y, rx, ry] of lobes)
      pen.fill(ellipse(x + dx * rx, y + dy * ry, rx * kx + grow, ry * ky + grow, 16), c);
  };
  if (pen.detail) lay(0, 0, 1, 1, LINE, FORM);
  lay(0, 0, 1, 1, t[0]);
  lay(-0.08, -0.12, 0.9, 0.86, t[2]);
  lay(0.04, 0.02, 0.84, 0.78, t[1]);
}

/**
 * The puffs one footfall lays in transit, round a pad whose middle is the drawing's anchor, in
 * one of their three drawings (the plant's own puffs, `cityDust`, round one foot).
 */
export function padDust(tile: number, stage: 0 | 1 | 2): Drawing {
  const pen = new Pen(tile);
  dustAt(pen, [0, 0], stage);
  return drawing(`pad-dust/${stage}@${tile}`, pen.ops);
}

function drawSky(pen: Pen, size: CitySize, beat: number): void {
  const t = CITY.smoke;
  // The smoke: a column of puffs from each stack, rising and drifting east as it goes, moved up
  // a quarter of a puff each beat. Drawn behind everything (art.md, section 4).
  const stacks = stacksOf(size);
  for (const [i, st] of stacks.entries()) {
    const n = 12;
    for (let k = n - 1; k >= 0; k--) {
      const u = (k + ((beat + i) % 4) / 4) / n;
      const z = st.top + 0.25 + u * 13;
      const x = st.x + 0.15 + u * u * 7 + Math.sin(k * 1.7 + i) * 0.12;
      const r = 0.34 + u * 1.25;
      const [sx, sy] = pen.p(x, st.y, z);
      const R = r * pen.t;
      pen.fill(ellipse(sx, sy, R, R, 16), t[0]);
      pen.fill(ellipse(sx - R * 0.12, sy - R * 0.14, R * 0.8, R * 0.8, 16), t[1]);
      pen.fill(ellipse(sx - R * 0.32, sy - R * 0.36, R * 0.38, R * 0.38, 12), t[2]);
    }
  }
  // The flag on the tower's pole, in two drawings.
  const tw = towerOf(size);
  const wave = beat % 2 === 0 ? 0.08 : -0.08;
  const z0 = TALL_TOP - 0.06;
  const fl: P3[] = [
    [tw.x, tw.y, z0],
    [tw.x + 0.7, tw.y, z0 - 0.04 + wave],
    [tw.x + 1.4, tw.y, z0 - 0.02],
    [tw.x + 1.15, tw.y, z0 - 0.3 + wave * 0.5],
    [tw.x + 1.4, tw.y, z0 - 0.56],
    [tw.x + 0.7, tw.y, z0 - 0.58 + wave],
    [tw.x, tw.y, z0 - 0.55],
  ];
  pen.face(fl, CITY.red[1], CONTOUR);
  pen.face(
    [
      [tw.x, tw.y, z0 - 0.38],
      [tw.x + 0.7, tw.y, z0 - 0.41 + wave],
      [tw.x + 1.25, tw.y, z0 - 0.42 + wave * 0.5],
      [tw.x + 1.4, tw.y, z0 - 0.56],
      [tw.x + 0.7, tw.y, z0 - 0.58 + wave],
      [tw.x, tw.y, z0 - 0.55],
    ],
    CITY.red[0],
    0,
  );
  pen.dot([tw.x + 0.5, tw.y, z0 - 0.28 + wave * 0.6], 0.12, BRASS[2], FORM);
}

// ---------------------------------------------------------------------------
// Parts

/** The parts the city is drawn in, back to front, all before anything that stands. */
export const CITY_PARTS = [
  "sky",
  "ground",
  "far-legs",
  "far-dust",
  "hull",
  "top",
  "ramp",
  "near-legs",
  "dust",
] as const;
export type CityPart = (typeof CITY_PARTS)[number];

/** A part's drawing and where its anchor is, in tiles from the hull's north-west corner. */
export interface Placed {
  readonly part: CityPart;
  readonly drawing: Drawing;
  readonly x: number;
  readonly y: number;
}

function make(
  size: CitySize,
  tile: number,
  part: CityPart,
  key: string,
  draw: (pen: Pen) => void,
): Placed {
  const pen = new Pen(tile);
  draw(pen);
  return { part, drawing: drawing(`city${size}/${part}/${key}@${tile}`, pen.ops), x: 0, y: 0 };
}

/**
 * The city's parts that hold still, at `tile` pixels a tile, with the ramp down on `side` (or
 * up, with `side` null): the cracked ground round the feet, the far legs, the hull and its
 * rooms, what stands on the far half, the ramp and the near legs. The near legs stand nearer
 * than any ramp, so they are drawn over it.
 */
export function cityParts(
  size: CitySize,
  tile: number,
  side: Edge | null,
  parked = true,
): Placed[] {
  const legs = legsOf(size);
  // Walking (`parked` false), the legs are drawn on every frame from the gait (walk.ts) and no
  // ground is cracked.
  const out: Placed[] = parked
    ? [
        make(size, tile, "ground", "", (pen) => drawCracks(pen, size)),
        make(size, tile, "far-legs", "", (pen) => {
          for (const l of legs) if (!l.near) drawLeg(pen, l);
        }),
      ]
    : [];
  out.push(
    make(size, tile, "hull", `${side}`, (pen) => drawHull(pen, size, side)),
    make(size, tile, "top", "", (pen) => drawTop(pen, size)),
  );
  if (side && side !== "north")
    out.push(make(size, tile, "ramp", side, (pen) => drawRamp(pen, size, side)));
  if (parked)
    out.push(
      make(size, tile, "near-legs", "", (pen) => {
        for (const l of legs) if (l.near) drawLeg(pen, l);
      }),
    );
  return out;
}

/** The smoke and the flag at `beat` (0 to 3), drawn first, behind every other part. */
export function citySky(size: CitySize, tile: number, beat: number): Placed {
  return make(size, tile, "sky", `${beat % 4}`, (pen) => drawSky(pen, size, beat % 4));
}

/**
 * The dust round the feet in one of its three drawings: the far feet's, drawn after the far
 * legs and before the hull, and the near feet's, drawn after the near legs.
 */
export function cityDust(size: CitySize, tile: number, stage: 0 | 1 | 2): [Placed, Placed] {
  return [
    make(size, tile, "far-dust", `${stage}`, (pen) => drawDust(pen, size, stage, false)),
    make(size, tile, "dust", `${stage}`, (pen) => drawDust(pen, size, stage, true)),
  ];
}

// ---------------------------------------------------------------------------
// Where figures aboard are drawn, and the camera's points

/** The open-deck row a deck row `y` is drawn on: the eight rows over rows 3 to 8. */
export function rowOf(size: CitySize, y: number): number {
  const [, H] = CITIES[size].hull;
  return OPEN_ROW + ((H - OPEN_ROW) * y) / H;
}

/**
 * Where a figure the sim has at (x, y), in tiles from the hull's north-west corner, is drawn:
 * on the deck, its row drawn on the open deck (`rowOf`) with x as it is; on an east or west
 * ramp that comes down on `side`, blended from the deck's row at the rim to its own at the
 * foot, so a walker stays on the ramp and never jumps; anywhere else, where it is.
 */
export function deckAt(size: CitySize, side: Edge | null, x: number, y: number): [number, number] {
  const [W, H] = CITIES[size].hull;
  if (x >= 0 && x <= W && y >= 0 && y <= H) return [x, rowOf(size, y)];
  if (side === "east" || side === "west") {
    const cy = (H >> 1) + 0.5;
    const half = RAMP_WIDTH / 2;
    const along = side === "east" ? x - W : -x;
    if (along > 0 && along < 2 && Math.abs(y - cy) <= half) {
      const k = 1 - along / 2;
      return [x, y + k * (rowOf(size, y) - y)];
    }
  }
  return [x, y];
}

/**
 * A drawn point, in tiles from the hull's north-west corner, moved onto the ramp down on `side`
 * as `deckAt` draws it: along the ramp from the rim to the foot, then across its width, with
 * the treads' height there. Null for a north ramp, which the sim never lowers.
 */
export function rampAt(
  size: CitySize,
  side: Edge,
  x: number,
  y: number,
): [number, number, number] | null {
  const [W, H] = CITIES[size].hull;
  const half = RAMP_WIDTH / 2;
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
  if (side === "south") {
    const cx = (W >> 1) + 0.5;
    const along = clamp(y - H, 0, 2);
    return [clamp(x, cx - half, cx + half), H + along, DECK_Z * (1 - along / 2)];
  }
  if (side === "north") return null;
  const cy = (H >> 1) + 0.5;
  const along = clamp(side === "east" ? x - W : -x, 0, 2);
  const k = along / 2;
  const lo = rowOf(size, cy - half) + (cy - half - rowOf(size, cy - half)) * k;
  const hi = rowOf(size, cy + half) + (cy + half - rowOf(size, cy + half)) * k;
  return [side === "east" ? W + along : 0 - along, clamp(y, lo, hi), DECK_Z * (1 - k)];
}

/**
 * The points of the city the camera keeps in frame, in tiles from the hull's north-west corner
 * and tiles up: the tower's flagpole top, each stack's top and the outer edge of every foot pad.
 */
export function cityKeeps(size: CitySize): [number, number, number][] {
  const tw = towerOf(size);
  const out: [number, number, number][] = [[tw.x, tw.y, TALL_TOP]];
  for (const st of stacksOf(size)) out.push([st.x, st.y, st.top]);
  for (const l of legsOf(size)) {
    out.push([l.foot[0] - PAD, l.foot[1], 0], [l.foot[0] + PAD, l.foot[1], 0]);
    out.push([l.foot[0], l.foot[1] + (l.near ? PAD : -PAD), 0]);
  }
  return out;
}

/** What the drawn city stands up in, for the test against the lee: each solid's box. */
export function solidsOf(size: CitySize): {
  name: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z1: number;
}[] {
  const out: ReturnType<typeof solidsOf> = [];
  for (const h of housesOf(size)) {
    const top = h.storeys[h.storeys.length - 1] as House["storeys"][number];
    out.push({
      name: "house",
      x0: h.x0 - 0.07,
      x1: h.x1 + 0.07,
      y0: h.y0 - 0.07,
      y1: h.y1 + 0.07,
      z1: top.z1 + h.rise,
    });
  }
  const eng = engineHouse(size);
  out.push({
    name: "engine house",
    x0: eng.x0 - 0.08,
    x1: eng.x1 + 0.08,
    y0: eng.y0 - 0.08,
    y1: eng.y1 + 0.08,
    z1: eng.z1 + 0.2,
  });
  const cr = craneOf(size);
  out.push({
    name: "crane",
    x0: cr.post[0] - 0.9,
    x1: cr.tip[0] + 0.15,
    y0: cr.post[1] - 0.8,
    y1: cr.post[1] + 0.8,
    z1: cr.tip[2] + 0.15,
  });
  const tw = towerOf(size);
  out.push({
    name: "tower",
    x0: tw.x - tw.r - 0.28,
    x1: tw.x + tw.r + 0.28,
    y0: tw.y - tw.r - 0.28,
    y1: tw.y + tw.r + 0.28,
    z1: TALL_TOP,
  });
  for (const st of stacksOf(size))
    out.push({
      name: "stack",
      x0: st.x - st.r - 0.1,
      x1: st.x + st.r + 0.1,
      y0: st.y - st.r - 0.1,
      y1: st.y + st.r + 0.1,
      z1: st.top,
    });
  return out;
}

// ---------------------------------------------------------------------------
// Shadows

/** The ground under each point along the light, as a convex hull, in tiles. */
const castHull = (pts: readonly P3[]): number[] => hullOf(pts.map(([x, y, z]) => castOf(x, y, z)));

const boxCorners = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): P3[] => [
  [x0, y0, z0],
  [x1, y0, z0],
  [x1, y1, z0],
  [x0, y1, z0],
  [x0, y0, z1],
  [x1, y0, z1],
  [x1, y1, z1],
  [x0, y1, z1],
];

/** The shadow a rod from a to b, `w` tiles thick, casts: the hull of its two ends' squares. */
const castRod = (a: P3, b: P3, w: number): number[] => {
  const h = w / 2;
  const sq = (p: P3): P3[] => [
    [p[0] - h, p[1] - h, p[2]],
    [p[0] + h, p[1] - h, p[2]],
    [p[0] + h, p[1] + h, p[2]],
    [p[0] - h, p[1] + h, p[2]],
  ];
  return castHull([...sq(a), ...sq(b)]);
};

/**
 * The shadow the parked city casts east along the ground (art.md, section 4): convex shapes in
 * tiles from the hull's north-west corner on the ground, for the ground under the belly, the
 * hull, each house, the engine house, each stack, the tower, the crane and each leg's thigh,
 * shin and pad. Each is drawn flat at the shadow's strength; where two overlap the ground still
 * darkens once.
 */
export function cityShadow(size: CitySize): number[][] {
  return [...hullShadow(size, 0), ...legsOf(size).flatMap(legShadow)];
}

/**
 * The shadow of the city less its legs, with the hull `rise` tiles higher than parked: the
 * ground under the belly, the hull, each house, the engine house, each stack, the tower and the
 * crane. Walking, the legs' shadows (`legShadow`) are cast from where each leg is on the frame.
 */
export function hullShadow(size: CitySize, rise: number): number[][] {
  const plan = planOf(size);
  const out: number[][] = [];
  const up = (q: P3): P3 => [q[0], q[1], q[2] + rise];
  out.push(plan.flat());
  out.push(
    castHull(
      plan.flatMap(([x, y]): P3[] => [
        [x, y, BELLY_Z + rise],
        [x, y, DECK_Z + rise],
      ]),
    ),
  );
  for (const s of solidsOf(size)) {
    if (s.name === "tower" || s.name === "stack") continue;
    out.push(castHull(boxCorners(s.x0, s.x1, s.y0, s.y1, DECK_Z, s.z1).map(up)));
  }
  const tw = towerOf(size);
  out.push(castRod(up([tw.x, tw.y, DECK_Z]), up([tw.x, tw.y, 13.4]), tw.r * 2));
  out.push(castRod(up([tw.x, tw.y, 13.4]), up([tw.x, tw.y, TALL_TOP]), 0.1));
  for (const st of stacksOf(size))
    out.push(castRod(up([st.x, st.y, DECK_Z]), up([st.x, st.y, st.top]), st.r * 2));
  return out;
}

/** The shadow one leg casts: its thigh, shin, post and pad. */
export function legShadow(l: Leg): number[][] {
  const lift = l.lift ?? 0;
  const pad: P3[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI * 2 * k) / 6 + 0.25;
    pad.push([l.foot[0] + PAD * Math.cos(a), l.foot[1] + PAD * Math.sin(a), lift + 0.3]);
  }
  return [
    castRod(l.hip, l.knee, 1.6),
    castRod(l.knee, l.ankle, 0.9),
    castRod([l.foot[0], l.foot[1], lift], l.ankle, 0.55),
    castHull(pad),
  ];
}
