// The parked city at a tile's scale, as the round-3 page drew it: the hull
// cut at deck level on the side toward the camera, with the near legs'
// linkages on the bare chassis face; the legs planted on hex foot plates with
// their shadows; the deck in planks with one floor for each district and its
// landmark above the far rail (the stack and its smoke, the crane, the mast
// and its pennant, the wheelhouse), and no furniture; and the ramp down on the
// side the landing gives. It comes in parts, each with its own ground anchor,
// so the renderer can sort them among the figures. Only the smoke and the
// pennant change, a drawing a tick (`beat`).

import { CITIES, type CitySize, type Edge, RAMP_WIDTH } from "@idlin/sim";
import { type Drawing, drawing, ellipse, hull as hullOf, INK, type Op } from "./draw.ts";
import { CITY, castOf } from "./palette.ts";
import { DEPTH, SHEAR } from "./project.ts";

/** How high the deck stands, in tiles. */
export const DECK_Z = 1.34;

// The city's colours (art.md, section 3, The city): blue-green iron in three tones, the belly's
// darker iron for soot and edges, brass, warm planks, the red strake and pennant, and smoke.
const [DARK, IRON, SKY] = CITY.iron;
const [SOOT, BELLY] = CITY.belly;
const LIT = CITY.iron[2];
const CHALK = CITY.brass[1];
const [BRONZE, COPPER, BRASS_LIT] = CITY.brass;
/** The deck's planks: the brief's base, a hair either side of it so the rows read. */
const PLANKS = ["#b9824a", "#b37d47", "#bf874d", "#b07a45", "#bb844b"];
const SEAM = CITY.planks[0];
const SMOKE = CITY.smoke;
const CANVAS = CITY.red;

/** The parts the city is drawn in, back to front. */
export const CITY_PARTS = [
  "far-legs",
  "hull",
  "ramp-far",
  "landmarks",
  "near-legs",
  "ramp",
] as const;
export type CityPart = (typeof CITY_PARTS)[number];

/** A part's drawing and where its ground anchor is, in tiles from the hull's north-west corner. */
export interface Placed {
  readonly part: CityPart;
  readonly drawing: Drawing;
  readonly x: number;
  readonly y: number;
}

type P = readonly [number, number];

/** Collects ops in screen pixels from the hull's north-west corner at the ground. */
class Pen {
  readonly ops: Op[] = [];
  readonly t: number;
  constructor(t: number) {
    this.t = t;
  }
  p(x: number, y: number, z = 0): [number, number] {
    return [(x - SHEAR * y) * this.t, (DEPTH * y - z) * this.t];
  }
  fill(pts: readonly P[], c: string): void {
    this.ops.push({ k: "fill", pts: pts.flat(), c });
  }
  edge(pts: readonly P[], c = SOOT, w = 1, closed = true): void {
    this.ops.push({ k: "line", pts: pts.flat(), c, w, closed });
  }
  poly(pts: readonly P[], c: string, edge: string | null = SOOT): void {
    this.fill(pts, c);
    if (edge) this.edge(pts, edge, this.ink());
  }
  line(pts: readonly P[], c: string, w: number): void {
    this.ops.push({ k: "line", pts: pts.flat(), c, w: Math.max(1, w), closed: false });
  }
  ink(): number {
    return Math.max(1, this.t * 0.03);
  }
  /** A world-space polygon at height z. */
  at(pts: readonly P[], z: number, c: string, edge: string | null = SOOT): void {
    this.poly(
      pts.map(([x, y]) => this.p(x, y, z)),
      c,
      edge,
    );
  }
  plane(
    pts: readonly (readonly [number, number, number])[],
    c: string,
    edge: string | null = SOOT,
  ): void {
    this.poly(
      pts.map(([x, y, z]) => this.p(x, y, z)),
      c,
      edge,
    );
  }
  lit(pts: readonly (readonly [number, number, number])[], c: string, w: number): void {
    this.line(
      pts.map(([x, y, z]) => this.p(x, y, z)),
      c,
      this.t * w,
    );
  }
  disk(at: P, rx: number, ry: number, c: string, edge: string | null = null): void {
    const pts = ellipse(at[0], at[1], rx * this.t, ry * this.t, 14);
    this.ops.push({ k: "fill", pts, c });
    if (edge) this.ops.push({ k: "line", pts, c: edge, w: this.ink(), closed: true });
  }
  /** A strut between two screen points, `w` and `t` tiles wide at its ends. */
  rod(a: P, b: P, w: number, t: number, shiny = SKY): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const n = Math.hypot(dx, dy) || 1;
    const nx = dy / n;
    const ny = -dx / n;
    const pt = (q: P, k: number): P => [q[0] + nx * k * this.t, q[1] + ny * k * this.t];
    this.poly([pt(a, w), pt(b, t), pt(b, -t), pt(a, -w)], DARK);
    this.fill([pt(a, w * 0.86), pt(b, t * 0.85), pt(b, -t * 0.12), pt(a, -w * 0.15)], shiny);
    this.line([pt(a, w * 0.7), pt(b, t * 0.72)], LIT, this.t * 0.024);
  }
  bearing(at: P, r: number, warm = true): void {
    this.disk(at, r, r, warm ? BRONZE : DARK, SOOT);
    this.disk(
      [at[0] - this.t * 0.024, at[1] - this.t * 0.04],
      r * 0.84,
      r * 0.82,
      warm ? COPPER : SKY,
    );
    this.disk(at, r * 0.5, r * 0.51, SOOT);
    this.disk(
      [at[0] - this.t * 0.025, at[1] - this.t * 0.027],
      r * 0.32,
      r * 0.3,
      warm ? BRASS_LIT : SKY,
    );
  }
}

/** The deck's outline: a long hull with chamfered ends, the bow to the east. */
export function floorOf(size: CitySize): P[] {
  const [W, H] = CITIES[size].hull;
  const k = W / 13;
  const base: P[] = [
    [-0.25, 0.95],
    [0.38, 0],
    [12.02, 0],
    [13.27, 1.25],
    [13.35, 3.82],
    [12.65, 5.25],
    [11.67, 6],
    [0.82, 6],
    [-0.36, 4.8],
  ];
  return base.map(([x, y]) => [x * k, (y * H) / 6]);
}

export interface Leg {
  readonly hip: P;
  readonly foot: P;
  readonly near: boolean;
}

/** How far either side of the middle of the hull's long sides the near legs keep clear, for a south ramp. */
export const RAMP_CLEAR = RAMP_WIDTH / 2 + 0.9;

/**
 * The city's legs, in tiles from the hull's north-west corner. A near leg that would
 * stand in the south ramp's run is moved to the side, so the ramp comes down between legs.
 */
export function legsOf(size: CitySize): Leg[] {
  const [W, H] = CITIES[size].hull;
  const [FW, FH] = CITIES[size].feet;
  const mx = (FW - W) / 2;
  const my = (FH - H) / 2;
  const n = size === 1 ? 3 : 4;
  const mid = (W >> 1) + 0.5;
  const out: Leg[] = [];
  for (const near of [false, true]) {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      let hx = 1.08 + t * (W - 2.16);
      let fx = -mx + 0.35 + t * (W + 2 * mx - 0.7) + (i === 1 ? -0.4 : 0);
      if (near && (Math.abs(hx - mid) < RAMP_CLEAR || Math.abs(fx - mid) < RAMP_CLEAR)) {
        const east = hx > mid;
        hx = east ? mid + RAMP_CLEAR : mid - RAMP_CLEAR;
        fx = east ? Math.max(fx, hx + 0.5) : Math.min(fx, hx - 0.5);
      }
      const fy = near ? H + my - 0.9 + (i % 2) * 0.6 : -my + 0.45 - (i % 2) * 0.4;
      out.push({ hip: [hx, near ? H - 0.12 : 0.5], foot: [fx, fy], near });
    }
  }
  return out;
}

const HEX: P[] = [
  [-0.51, -0.37],
  [-0.25, -0.6],
  [0.31, -0.59],
  [0.54, -0.26],
  [0.55, 0.31],
  [0.26, 0.54],
  [-0.43, 0.45],
];

function leg(pen: Pen, l: Leg): void {
  const [hx, hy] = l.hip;
  const [x, y] = l.foot;
  const strutZ = l.near ? 0.59 : 0.8;
  const hip = pen.p(hx, hy, strutZ);
  const knee = pen.p((2 * x + hx) / 3, (hy + y) / 2, 0.62);
  const ankle = pen.p(x, y, 0.17);
  const shoe = HEX.map(([u, v]) => [x + u, y + v] as P);
  pen.at(shoe, 0, SOOT);
  for (let j = 0; j < shoe.length; j++) {
    const a = shoe[j] as P;
    const b = shoe[(j + 1) % shoe.length] as P;
    pen.plane(
      [
        [a[0], a[1], 0],
        [b[0], b[1], 0],
        [b[0], b[1], 0.14],
        [a[0], a[1], 0.14],
      ],
      j < 3 ? IRON : DARK,
    );
  }
  pen.at(shoe, 0.15, l.near ? SKY : IRON);
  for (const j of [-0.32, 0, 0.32])
    pen.lit(
      [
        [x + j, y - 0.38, 0.16],
        [x + j + 0.12, y + 0.35, 0.16],
      ],
      j === 0 ? LIT : DARK,
      0.032,
    );
  // Far legs a tone darker than near ones (art.md, section 7).
  pen.rod(hip, knee, 0.25, 0.2, l.near ? SKY : IRON);
  pen.rod(knee, ankle, 0.21, 0.145, l.near ? IRON : DARK);
  const t = pen.t;
  pen.rod([hip[0], hip[1] + t * 0.23], [knee[0], knee[1] + t * 0.15], 0.075, 0.059, COPPER);
  pen.rod([knee[0], knee[1] + t * 0.15], [ankle[0], ankle[1] + t * 0.045], 0.079, 0.049, SKY);
  pen.bearing(knee, 0.266, l.near);
  pen.bearing(ankle, 0.16, l.near);
  if (l.near) pen.bearing(hip, 0.37);
}

/** The ramp's corners: its top on the deck's rim and its foot two tiles out on the ground. */
export function rampOf(size: CitySize, side: Edge): [number, number, number][] {
  const [W, H] = CITIES[size].hull;
  const half = RAMP_WIDTH / 2;
  const cx = (W >> 1) + 0.5;
  const cy = (H >> 1) + 0.5;
  const z = DECK_Z;
  if (side === "north")
    return [
      [cx - half, -2, 0],
      [cx + half, -2, 0],
      [cx + half, 0, z],
      [cx - half, 0, z],
    ];
  if (side === "south")
    return [
      [cx - half, H, z],
      [cx + half, H, z],
      [cx + half, H + 2, 0],
      [cx - half, H + 2, 0],
    ];
  const edge = floorOf(size).reduce(
    (m, [x]) => (side === "east" ? Math.max(m, x) : Math.min(m, x)),
    side === "east" ? 0 : W,
  );
  const out = side === "east" ? W + 2 : -2;
  return [
    [edge, cy - half, z],
    [out, cy - half, 0],
    [out, cy + half, 0],
    [edge, cy + half, z],
  ];
}

/** The ramp part's ground anchor: the middle of its foot, on the foot's nearest row. */
export function rampAnchor(size: CitySize, side: Edge): [number, number] {
  const foot = rampOf(size, side).filter((c) => c[2] === 0);
  return [foot.reduce((s, c) => s + c[0], 0) / foot.length, Math.max(...foot.map((c) => c[1]))];
}

/** Whether a point, in tiles from the hull's north-west corner, is on the ramp's run. */
export function onRamp(size: CitySize, side: Edge, x: number, y: number): boolean {
  const q = rampOf(size, side);
  const xs = q.map((c) => c[0]);
  const ys = q.map((c) => c[1]);
  return (
    x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys)
  );
}

function ramp(pen: Pen, size: CitySize, side: Edge): void {
  const q = rampOf(size, side);
  if (side === "north") {
    // The far rim's chalk and rivets stop where the ramp leaves the deck: a dark sill across
    // the opening, one plank deep.
    const [x0, , z] = q[3] as [number, number, number];
    const [x1] = q[2] as [number, number, number];
    pen.plane(
      [
        [x0 - 0.06, -0.02, z],
        [x1 + 0.06, -0.02, z],
        [x1 + 0.06, 0.32, z],
        [x0 - 0.06, 0.32, z],
      ],
      DARK,
      null,
    );
  }
  pen.plane(q, IRON);
  const [a, b, c, d] = q as [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  // Cleats across, and a chalk rail down each side.
  const lerp = (
    u: readonly number[],
    v: readonly number[],
    k: number,
  ): [number, number, number] => [
    (u[0] as number) + ((v[0] as number) - (u[0] as number)) * k,
    (u[1] as number) + ((v[1] as number) - (u[1] as number)) * k,
    (u[2] as number) + ((v[2] as number) - (u[2] as number)) * k,
  ];
  // The two long sides: a→d and b→c for north and south, a→b and d→c for east and west.
  const [s0, e0, s1, e1] = side === "north" || side === "south" ? [a, d, b, c] : [a, b, d, c];
  // The far ramp is foreshortened to under half a tile on screen, so it gets fewer, finer
  // cleats than the others to keep them apart.
  const cleats = side === "north" ? 4 : 7;
  for (let j = 0; j < cleats; j++) {
    const k = (j + 0.5) / cleats;
    pen.lit([lerp(s0, e0, k), lerp(s1, e1, k)], LIT, side === "north" ? 0.035 : 0.05);
  }
  pen.lit([s0, e0], CHALK, 0.065);
  pen.lit([s1, e1], CHALK, 0.065);
  if (side === "north")
    // A bronze post either side of the opening, where the rim's chalk ends.
    for (const top of [d, c])
      pen.rod(
        pen.p(top[0], top[1], top[2]),
        pen.p(top[0], top[1], top[2] + 0.42),
        0.05,
        0.04,
        BRONZE,
      );
}

function hull(pen: Pen, size: CitySize): void {
  const [W, H] = CITIES[size].hull;
  const k = W / 13;
  const floor = floorOf(size);
  const z = DECK_Z;
  // The open keel, then the floor over it. The near sides carry one section line at deck height.
  floor.forEach((a, i) => {
    const b = floor[(i + 1) % floor.length] as P;
    pen.plane(
      [
        [a[0], a[1], 0.22],
        [b[0], b[1], 0.22],
        [b[0], b[1], z],
        [a[0], a[1], z],
      ],
      i < 4 ? DARK : IRON,
    );
  });
  const near = [floor[8], floor[7], floor[6], floor[5], floor[4]] as P[];
  const cut = z - 0.11;
  for (let i = 0; i < near.length - 1; i++) {
    const a = near[i] as P;
    const b = near[i + 1] as P;
    pen.plane(
      [
        [a[0], a[1], cut - 0.17],
        [b[0], b[1], cut - 0.17],
        [b[0], b[1], cut],
        [a[0], a[1], cut],
      ],
      CITY.strake,
    );
    pen.lit(
      [
        [a[0], a[1], cut],
        [b[0], b[1], cut],
      ],
      BRASS_LIT,
      0.031,
    );
  }
  // The bare chassis face under the cut: three panels of ribs, the linkage rods and bearings.
  const y = H - 0.02;
  const spans: P[] = [
    [0.87, 4.24],
    [4.36, 8.22],
    [8.34, 11.6],
  ].map(([a, b]) => [(a as number) * k, (b as number) * k]);
  for (const [a, b] of spans) {
    pen.plane(
      [
        [a, y, 0.29],
        [b, y, 0.29],
        [b, y, 1],
        [a, y, 1],
      ],
      BELLY,
      DARK,
    );
    for (let x = a + 0.25; x < b - 0.1; x += 0.48)
      pen.plane(
        [
          [x, y, 0.34],
          [x + 0.075, y, 0.34],
          [x + 0.13, y, 0.95],
          [x + 0.055, y, 0.95],
        ],
        IRON,
        null,
      );
    pen.lit(
      [
        [a, y, 0.36],
        [b, y, 0.36],
      ],
      SKY,
      0.023,
    );
  }
  for (const [a, b] of [
    [1.18, 4.57],
    [4.5, 6.45],
    [6.45, 9.24],
    [9.18, 11.5],
  ].map(([a, b]) => [(a as number) * k, (b as number) * k])) {
    pen.rod(
      pen.p(a as number, H + 0.02, 0.68),
      pen.p(b as number, H + 0.02, 0.78),
      0.099,
      0.08,
      COPPER,
    );
    pen.rod(
      pen.p((a as number) + 0.29, H + 0.03, 0.54),
      pen.p((b as number) - 0.02, H + 0.03, 0.6),
      0.046,
      0.043,
      SKY,
    );
  }
  for (const x of [1.08, 4.36, 6.31, 8.32, 11.52].map((v) => v * k)) {
    pen.plane(
      [
        [x - 0.12, H + 0.04, 0.29],
        [x + 0.19, H + 0.04, 0.29],
        [x + 0.18, H + 0.04, 1.12],
        [x - 0.15, H + 0.04, 1.12],
      ],
      IRON,
    );
    pen.bearing(pen.p(x, H + 0.05, 0.71), 0.18);
  }
  // The deck: planks in rows, clipped to the floor by laying only whole rows inside it.
  pen.at(floor, z, CITY.planks[1]);
  let seed = 791;
  const rand = (): number => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const xsAt = (yy: number): [number, number] => {
    // Where the floor outline crosses a row, so planks stop at the chamfered ends.
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < floor.length; i++) {
      const a = floor[i] as P;
      const b = floor[(i + 1) % floor.length] as P;
      if ((a[1] - yy) * (b[1] - yy) > 0 || a[1] === b[1]) continue;
      const x = a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    return [lo, hi];
  };
  const rows = Math.round(H / 0.4);
  for (let row = 0; row < rows; row++) {
    const y0 = row * 0.4;
    const y1 = y0 + 0.4;
    const [l0, h0] = xsAt(Math.max(0.001, y0));
    const [l1, h1] = xsAt(Math.min(H - 0.001, y1));
    const lo = Math.max(l0, l1) + 0.05;
    const hi = Math.min(h0, h1) - 0.05;
    let x = lo - (row % 3) * 0.53;
    while (x < hi) {
      const w = 1 + 2 * rand();
      const a = Math.max(lo, x);
      const b = Math.min(hi, x + w);
      if (b > a + 0.1) {
        pen.at(
          [
            [a, y0],
            [b, y0],
            [b, y1],
            [a, y1],
          ],
          z,
          PLANKS[Math.floor(rand() * PLANKS.length)] as string,
          null,
        );
        pen.lit(
          [
            [a, y0, z],
            [a, y1, z],
          ],
          SEAM,
          0.012,
        );
      }
      x += w;
    }
    pen.lit(
      [
        [lo, y0, z],
        [hi, y0, z],
      ],
      SEAM,
      0.012,
    );
  }
  // One floor for each district, aft to fore: the works, the hold, the waist and the helm, in
  // warm mid-dark wood round the room wood's base, so every dye reads on them.
  const floors: [number, number, number, number, string][] = [
    [0.4, 1.2, 2.6, 3.6, CITY.roomWood[1]],
    [3.4, 1.0, 2.8, 4.0, "#7e5434"],
    [6.6, 1.1, 2.6, 3.8, "#94623c"],
    [9.6, 1.3, 2.4, 3.4, "#a06a40"],
  ];
  for (const [fx, fy, fw, fd, c] of floors) {
    const x0 = fx * k;
    const x1 = (fx + fw) * k;
    const y0 = (fy * H) / 6;
    const y1 = ((fy + fd) * H) / 6;
    pen.at(
      [
        [x0, y0],
        [x1 - 0.17, y0],
        [x1, y0 + 0.24],
        [x1, y1],
        [x0 + 0.09, y1],
        [x0, y1 - 0.24],
      ],
      z,
      c,
      CITY.roomWood[0],
    );
    for (let kk = 0.38; kk < y1 - y0; kk += 0.38)
      pen.lit(
        [
          [x0 + 0.09, y0 + kk, z],
          [x1 - 0.08, y0 + kk, z],
        ],
        CITY.roomWood[0],
        0.012,
      );
  }
  // The rim: a chalk edge with bronze rivets.
  floor.forEach((a, i) => {
    const b = floor[(i + 1) % floor.length] as P;
    pen.lit(
      [
        [a[0], a[1], z],
        [b[0], b[1], z],
      ],
      CHALK,
      0.085,
    );
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let kk = 0.17; kk < length; kk += 0.43) {
      const r = kk / length;
      pen.disk(
        pen.p(a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r, z - 0.068),
        0.025,
        0.023,
        BRONZE,
      );
    }
  });
}

/** The four landmarks above the far rail, one a district, with the smoke and pennant at `beat`. */
/**
 * The hook at the end of the hold's crane jib, in tiles from the hull's north-west corner and
 * tiles up: where the winch line runs from.
 */
export function craneHook(size: CitySize): [number, number, number] {
  const [W] = CITIES[size].hull;
  return [4.8 * (W / 13) + 1.25, 0.22 + 0.2, DECK_Z + 0.55];
}

function landmarks(pen: Pen, size: CitySize, beat: number): void {
  const [W] = CITIES[size].hull;
  const k = W / 13;
  const z = DECK_Z;
  const y = 0.22;
  // The works' stack, and its smoke.
  const sx = 1.6 * k;
  const box = (
    x: number,
    yy: number,
    w: number,
    d: number,
    z0: number,
    h: number,
    top: string,
    front: string,
    side: string,
  ): void => {
    pen.plane(
      [
        [x + w, yy, z0],
        [x + w, yy + d, z0],
        [x + w, yy + d, z0 + h],
        [x + w, yy, z0 + h],
      ],
      side,
    );
    pen.plane(
      [
        [x, yy + d, z0],
        [x + w, yy + d, z0],
        [x + w, yy + d, z0 + h],
        [x, yy + d, z0 + h],
      ],
      front,
    );
    pen.plane(
      [
        [x, yy, z0 + h],
        [x + w, yy, z0 + h],
        [x + w, yy + d, z0 + h],
        [x, yy + d, z0 + h],
      ],
      top,
    );
  };
  box(sx - 0.3, y, 0.6, 0.5, z, 0.25, SKY, IRON, DARK);
  pen.rod(pen.p(sx, y + 0.25, z + 0.2), pen.p(sx, y + 0.25, z + 2.1), 0.22, 0.2, SKY);
  pen.disk(pen.p(sx, y + 0.25, z + 2.1), 0.2, 0.08, SOOT, SOOT);
  for (let i = 0; i < 3; i++) {
    const step = (beat + i) % 4;
    const [px, py] = pen.p(sx + 0.25 + step * 0.32 + i * 0.1, y + 0.25, z + 2.35 + step * 0.36);
    const r = 0.16 + step * 0.06;
    pen.disk([px, py], r, r * 0.8, SMOKE[i % 3] as string, INK);
  }
  // The hold's crane: a post and a jib.
  const cx = 4.8 * k;
  pen.rod(pen.p(cx, y + 0.2, z), pen.p(cx, y + 0.2, z + 1.7), 0.09, 0.07, SKY);
  pen.rod(pen.p(cx, y + 0.2, z + 1.55), pen.p(cx + 1.3, y + 0.2, z + 1.15), 0.06, 0.04, COPPER);
  const hook = craneHook(size);
  pen.line([pen.p(hook[0], hook[1], z + 1.15), pen.p(...hook)], SOOT, pen.t * 0.02);
  pen.bearing(pen.p(cx, y + 0.2, z + 1.55), 0.1);
  // The waist's mast, and its pennant.
  const mx = 7.9 * k;
  pen.rod(pen.p(mx, y, z), pen.p(mx, y, z + 2.44), 0.085, 0.052, SKY);
  const wave = [0, 0.08, 0, -0.08][beat % 4] as number;
  pen.plane(
    [
      [mx + 0.02, y, z + 2.34],
      [mx + 1.2, y, z + 2.2 + wave],
      [mx + 0.9, y, z + 2.06 + wave * 0.5],
      [mx + 1.2, y, z + 1.94 + wave],
      [mx + 0.02, y, z + 1.98],
    ],
    CANVAS[1] as string,
  );
  pen.lit(
    [
      [mx + 0.05, y, z + 2.31],
      [mx + 1.12, y, z + 2.19 + wave],
    ],
    CANVAS[2] as string,
    0.03,
  );
  // The helm's wheelhouse: a small cabin with a roof.
  const hx = 10.4 * k;
  box(hx, y, 1.1, 0.6, z, 0.75, CITY.planks[2], CITY.planks[1], CITY.planks[0]);
  box(hx - 0.08, y - 0.06, 1.26, 0.72, z + 0.75, 0.1, CANVAS[2], CANVAS[1], CANVAS[0]);
  pen.plane(
    [
      [hx + 0.2, y + 0.6, z + 0.35],
      [hx + 0.9, y + 0.6, z + 0.35],
      [hx + 0.9, y + 0.6, z + 0.6],
      [hx + 0.2, y + 0.6, z + 0.6],
    ],
    "#253645",
  );
}

/**
 * The city's parts at `tile` pixels a tile, with the ramp down on `side` (or up, with
 * `side` null), and the smoke and pennant at `beat`.
 */
export function cityParts(size: CitySize, tile: number, side: Edge | null, beat = 0): Placed[] {
  const [W, H] = CITIES[size].hull;
  const legs = legsOf(size);
  const make = (part: CityPart, ax: number, ay: number, draw: (pen: Pen) => void): Placed => {
    const pen = new Pen(tile);
    draw(pen);
    const [ox, oy] = pen.p(ax, ay);
    const ops = pen.ops.map((op) =>
      op.k === "text"
        ? { ...op, x: op.x - ox, y: op.y - oy }
        : { ...op, pts: op.pts.map((v, i) => v - (i % 2 === 0 ? ox : oy)) },
    );
    return {
      part,
      drawing: drawing(`city${size}/${part}/${side}/${beat}@${tile}`, ops),
      x: ax,
      y: ay,
    };
  };
  const out: Placed[] = [];
  const farFeet = Math.min(...legs.filter((l) => !l.near).map((l) => l.foot[1]));
  const nearFeet = Math.max(...legs.filter((l) => l.near).map((l) => l.foot[1]));
  out.push(
    make("far-legs", W / 2, farFeet, (pen) => {
      for (const l of legs) if (!l.near) leg(pen, l);
    }),
  );
  out.push(make("hull", W / 2, H, (pen) => hull(pen, size)));
  // A ramp on the far side lies behind the deck in this projection; round 3 drew it over the
  // far rim so it shows, and so does this.
  if (side === "north") out.push(make("ramp-far", W / 2, H, (pen) => ramp(pen, size, "north")));
  // The landmarks and a far ramp stand on the deck's rim, so they sort with the hull.
  out.push(make("landmarks", W / 2, H, (pen) => landmarks(pen, size, beat)));
  out.push(
    make("near-legs", W / 2, nearFeet, (pen) => {
      for (const l of legs) if (l.near) leg(pen, l);
    }),
  );
  if (side && side !== "north") {
    const [fx, fy] = rampAnchor(size, side);
    out.push(make("ramp", fx, fy, (pen) => ramp(pen, size, side)));
  }
  return out;
}

type P3 = readonly [number, number, number];

/** The ground under each point along the light, as a convex hull, in tiles. */
const castHull = (pts: readonly P3[]): number[] => hullOf(pts.map(([x, y, z]) => castOf(x, y, z)));

/** The shadow a rod from a to b, `w` tiles thick, casts: the hull of its two ends' squares. */
const castRod = (a: P3, b: P3, w: number): number[] => {
  const h = w / 2;
  const corners = (p: P3): P3[] => [
    [p[0] - h, p[1] - h, p[2]],
    [p[0] + h, p[1] - h, p[2]],
    [p[0] + h, p[1] + h, p[2]],
    [p[0] - h, p[1] + h, p[2]],
  ];
  return castHull([...corners(a), ...corners(b)]);
};

/**
 * The shadow the parked city casts east along the ground (art.md, section 4): convex shapes in
 * tiles from the hull's north-west corner on the ground, for the hull, each leg's two struts
 * and foot, the stack, the crane, the mast and its pennant, and the wheelhouse. Each is drawn
 * flat at the shadow's strength; where two overlap the ground still darkens once.
 */
export function cityShadow(size: CitySize): number[][] {
  const [W] = CITIES[size].hull;
  const k = W / 13;
  const z = DECK_Z;
  const out: number[][] = [];
  const floor = floorOf(size);
  out.push(
    castHull(
      floor.flatMap(([x, y]): P3[] => [
        [x, y, 0.22],
        [x, y, z],
      ]),
    ),
  );
  for (const l of legsOf(size)) {
    const [hx, hy] = l.hip;
    const [x, y] = l.foot;
    const hip: P3 = [hx, hy, l.near ? 0.59 : 0.8];
    const knee: P3 = [(2 * x + hx) / 3, (hy + y) / 2, 0.62];
    const ankle: P3 = [x, y, 0.17];
    out.push(castRod(hip, knee, 0.4), castRod(knee, ankle, 0.32));
    out.push(
      castHull(
        HEX.flatMap(([u, v]): P3[] => [
          [x + u, y + v, 0],
          [x + u, y + v, 0.15],
        ]),
      ),
    );
  }
  const y = 0.22;
  const sx = 1.6 * k;
  out.push(castRod([sx, y + 0.25, z], [sx, y + 0.25, z + 2.1], 0.42));
  const cx = 4.8 * k;
  out.push(castRod([cx, y + 0.2, z], [cx, y + 0.2, z + 1.7], 0.16));
  out.push(castRod([cx, y + 0.2, z + 1.55], [cx + 1.3, y + 0.2, z + 1.15], 0.1));
  const mx = 7.9 * k;
  out.push(castRod([mx, y, z], [mx, y, z + 2.44], 0.14));
  out.push(
    castHull([
      [mx, y, z + 2.34],
      [mx + 1.2, y, z + 2.2],
      [mx + 1.2, y, z + 1.94],
      [mx, y, z + 1.98],
    ]),
  );
  const hx = 10.4 * k;
  out.push(
    castHull(
      [z, z + 0.85].flatMap((zz): P3[] => [
        [hx - 0.08, y - 0.06, zz],
        [hx + 1.18, y - 0.06, zz],
        [hx + 1.18, y + 0.66, zz],
        [hx - 0.08, y + 0.66, zz],
      ]),
    ),
  );
  return out;
}
