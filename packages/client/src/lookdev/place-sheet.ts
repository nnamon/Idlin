// The model sheets of places, trees and rocks (#552): dens, piles, seams,
// chests, shrines, wrecks, pines and rocks. Foot at the origin, in sheet
// units, a unit a pixel when the sheet is drawn at full size. Each kind has
// its own scale on the landing (LAND, units to a landing pixel). Every build
// of a kind has the same shapes with the same point counts, so they are
// checked like a body's poses. Places don't turn: light comes from the upper
// left, so each one's shade and shadow are on its lower right and a build is
// never drawn mirrored.

import { type Draw, INK } from "./draw.ts";
import {
  checkKind,
  drawPose,
  type Look,
  type Pose,
  path,
  type Shape,
  seedOf,
  shape,
} from "./model.ts";

/** A point on a sheet: x, y and whether it is a sharp corner. */
type Pt = readonly [number, number, (boolean | undefined)?];

const r1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const src = (pts: readonly Pt[]): string =>
  pts.map(([x, y, c]) => `${r1(x)} ${r1(y)}${c ? "!" : ""}`).join(", ");
/** Path data back to points. */
function P(s: string): Pt[] {
  const { pts, corners } = path(s);
  return corners.map((c, i) => [pts[i * 2] as number, pts[i * 2 + 1] as number, c]);
}

/** An ellipse of n points from its top, as points. */
function oval(cx: number, cy: number, rx: number, ry: number, n: number, turn = 0): Pt[] {
  const out: Pt[] = [];
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

/** Points turned by `turn` about the origin, scaled, then moved to (x, y). */
function moved(pts: readonly Pt[], x: number, y: number, turn = 0, k = 1): Pt[] {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return pts.map(([px, py, sharp]) => [
    x + (px * c - py * s) * k,
    y + (px * s + py * c) * k,
    sharp,
  ]);
}

const pose = (shapes: Shape[]): Pose => ({ shapes, anchors: {} });

/** Hard-edged shadow on the ground from x0 to x1 at the foot, falling (dx, dy) to the lower right. */
function shadow(x0: number, x1: number, dx: number, dy: number): Shape {
  return shape(
    "shadow",
    "shadow",
    "shadow",
    src([
      [x0, -2],
      [x1, -3],
      [x1 + dx, dy - 2],
      [x0 + dx, dy],
    ]),
  );
}

/** A small repeatable number in [0, 1) from two integers: the sheet's own dice, fixed per build. */
function dice(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- dens

/** Den sheet units to a pixel on the landing: the widest den is 100 px there. */
export const DEN_LAND = 4;

interface DenSpec {
  readonly w: number;
  readonly h: number;
  /** The top from left foot to right foot, nine points as shares of the half width and height. */
  readonly top: readonly (readonly [number, number])[];
  /** Where the growth starts and ends along the top, as shares of the half width. */
  readonly grow: readonly [number, number];
  /** How deep the growth hangs, as a share of the height, and how far its bumps stand. */
  readonly band: number;
  readonly bump: number;
  /** A bush taller than the rest: which of the ragged edge's peaks, and how much taller. */
  readonly bush: readonly [number, number];
  readonly seed: number;
  /** The mouth's middle, width and height. */
  readonly mouth: readonly [number, number, number];
  /** Three pairs of eyes in the mouth: each pair's left eye as shares of the mouth's half width and height. */
  readonly eyes: readonly (readonly [number, number])[];
  /** The stones at the foot: middle, width and height. */
  readonly stones: readonly (readonly [number, number, number])[];
  /** Two clumps of growth across the foot, so its line is broken: middle, width and height. */
  readonly tufts: readonly (readonly [number, number, number])[];
}

/** How far the den's foot bows toward the viewer at x, so its base is never a ruled line. */
const bow = (w: number, x: number): number => 9 * (1 - ((2 * x) / w) ** 2);

function den(s: DenSpec): Pose {
  const { w, h } = s;
  const P = s.top.map(([fx, fy]) => [fx * w, -fy * h] as const);
  const at = (i: number): readonly [number, number] => P[i] as readonly [number, number];
  // The top as a line, for the growth to follow.
  const along = (x: number): [number, number, number, number] => {
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      if (x <= bx || i + 2 === P.length) {
        const u = Math.max(0, Math.min(1, (x - ax) / (bx - ax)));
        const l = Math.hypot(bx - ax, by - ay) || 1;
        // Outward is up and away from the middle: the left of the way the top runs.
        return [ax + (bx - ax) * u, ay + (by - ay) * u, (by - ay) / l, -(bx - ax) / l];
      }
    }
    return [0, 0, 0, -1];
  };
  const mound: Pt[] = [
    [-w / 2, 0, true],
    ...P.map(([x, y]): Pt => [x, y]),
    [w / 2, 0, true],
    [w * 0.28, bow(w, w * 0.28)],
    [0, bow(w, 0)],
    [-w * 0.28, bow(w, -w * 0.28)],
  ];
  const [s6x, s6y] = at(6);
  const shade: Pt[] = [
    [s6x, s6y, true],
    [...at(7)],
    [...at(8)],
    [w / 2, 0, true],
    [w * 0.2, bow(w, w * 0.2), true],
    [s6x * 0.8, s6y * 0.42],
  ];
  // The growth: a ragged edge of 19 points along the top, the bumps rounded and the dips sharp,
  // then its lower edge back across the mound.
  const [g0, g1] = s.grow;
  const growth: Pt[] = [];
  const N = 19;
  for (let i = 0; i < N; i++) {
    const x = ((g0 + ((g1 - g0) * i) / (N - 1)) * w) / 2;
    const [px, py, nx, ny] = along(x);
    const end = i === 0 || i === N - 1;
    const peak = i % 2 === 0;
    let out = end ? 0 : peak ? s.bump * (0.5 + 0.5 * dice(s.seed, i)) : 3 + 3 * dice(s.seed, i);
    if (peak && i === s.bush[0] * 2) out += s.bump * s.bush[1];
    growth.push([px + nx * out, py + ny * out, end || !peak]);
  }
  const [mx, mw, mh] = s.mouth;
  // The growth's lower edge keeps 4 px of earth above the mouth at landing size.
  for (let i = 1; i <= 6; i++) {
    const x = ((g1 - ((g1 - g0) * i) / 7) * w) / 2;
    const [px, py] = along(x);
    const deep = s.band * h * (0.75 + 0.5 * dice(s.seed + 7, i));
    const clear = Math.abs(x - mx) < mw / 2 + 20 ? -mh - 18 : -h * 0.12;
    growth.push([px, Math.min(py + deep, clear)]);
  }
  // What stands at the foot reaches past the mound's own edge, so the contour runs round it and
  // the foot is never one ruled line: the mouth's black, the stones and the tufts.
  const below = 10;
  const foot = bow(w, mx) + below;
  const mouth: Pt[] = [
    [mx - mw / 2, foot, true],
    [mx - mw / 2, -mh * 0.5],
    [mx - mw * 0.3, -mh * 0.88],
    [mx, -mh],
    [mx + mw * 0.3, -mh * 0.88],
    [mx + mw / 2, -mh * 0.5],
    [mx + mw / 2, foot, true],
  ];
  const shapes: Shape[] = [
    shadow(-w / 2 + 20, w / 2, h * 0.22, h * 0.1),
    shape("mound", "fill", "earth", src(mound)),
    shape("shade", "fill", "earthShade", src(shade)),
    shape("growth", "fill", "growth", src(growth)),
    shape("mouth", "spot", "ink", src(mouth)),
  ];
  s.eyes.forEach(([fx, fy], i) => {
    const ex = mx + (fx * mw) / 2;
    const ey = -fy * mh;
    shapes.push(shape(`eye${i}a`, "fill", "eyes", src(oval(ex, ey, 7, 7, 8))));
    shapes.push(shape(`eye${i}b`, "fill", "eyes", src(oval(ex + 20, ey - 1, 7, 7, 8))));
  });
  s.stones.forEach(([x, sw, sh], i) => {
    const b = bow(w, x);
    const stone: Pt[] = [
      [x - sw / 2, b + below, true],
      [x - sw * 0.48, b - sh * 0.55],
      [x - sw * 0.2, b - sh],
      [x + sw * 0.18, b - sh * 0.92],
      [x + sw * 0.5, b - sh * 0.4],
      [x + sw / 2, b + below, true],
    ];
    shapes.push(
      shape(`stone${i}`, "fill", i === 0 ? "stone" : "stoneShade", src(stone), { line: true }),
    );
  });
  s.tufts.forEach(([x, tw, th], i) => {
    const b = bow(w, x);
    const tuft: Pt[] = [
      [x - tw / 2, b + below, true],
      [x - tw * 0.36, b - th * 0.7],
      [x - tw * 0.12, b - th * 0.45, true],
      [x + tw * 0.08, b - th],
      [x + tw * 0.3, b - th * 0.4, true],
      [x + tw * 0.42, b - th * 0.62],
      [x + tw / 2, b + below, true],
    ];
    shapes.push(shape(`tuft${i}`, "fill", "growth", src(tuft)));
  });
  return pose(shapes);
}

export const DENS: Readonly<Record<string, Pose>> = {
  // Long and low, its crown to the left, shaggy along the top.
  barrow: den({
    w: 400,
    h: 168,
    top: [
      [-0.46, 0.3],
      [-0.4, 0.64],
      [-0.3, 0.88],
      [-0.17, 0.99],
      [-0.03, 1],
      [0.12, 0.95],
      [0.27, 0.8],
      [0.39, 0.54],
      [0.46, 0.24],
    ],
    grow: [-0.86, 0.82],
    band: 0.26,
    bump: 15,
    bush: [3, 0.6],
    seed: 11,
    mouth: [-12, 150, 108],
    eyes: [
      [-0.62, 0.42],
      [-0.08, 0.66],
      [0.22, 0.28],
    ],
    stones: [
      [-140, 64, 40],
      [128, 46, 28],
    ],
    tufts: [
      [-104, 40, 26],
      [168, 34, 22],
    ],
  }),
  // Two humps with a saddle between, taller, in big lumps of growth.
  humps: den({
    w: 360,
    h: 226,
    top: [
      [-0.46, 0.36],
      [-0.38, 0.76],
      [-0.26, 0.97],
      [-0.13, 1],
      [0.01, 0.76],
      [0.13, 0.88],
      [0.26, 0.84],
      [0.37, 0.6],
      [0.46, 0.28],
    ],
    grow: [-0.8, 0.84],
    band: 0.22,
    bump: 17,
    bush: [6, 0.4],
    seed: 23,
    mouth: [20, 136, 124],
    eyes: [
      [-0.6, 0.48],
      [0.02, 0.72],
      [0.04, 0.28],
    ],
    stones: [
      [-124, 52, 48],
      [150, 40, 26],
    ],
    tufts: [
      [-160, 30, 24],
      [106, 40, 22],
    ],
  }),
  // A cliff on the left and a long fall to the right, a stone outcrop on its shoulder and one
  // tall bush.
  cliff: den({
    w: 392,
    h: 196,
    top: [
      [-0.48, 0.52],
      [-0.45, 0.86],
      [-0.38, 1],
      [-0.28, 0.98],
      [-0.15, 0.88],
      [0.02, 0.72],
      [0.2, 0.52],
      [0.36, 0.32],
      [0.47, 0.13],
    ],
    grow: [-0.7, 0.62],
    band: 0.3,
    bump: 12,
    bush: [7, 1.3],
    seed: 37,
    mouth: [-44, 132, 112],
    eyes: [
      [-0.58, 0.36],
      [-0.12, 0.62],
      [0.18, 0.3],
    ],
    stones: [
      [-168, 56, 66],
      [96, 54, 30],
    ],
    tufts: [
      [-128, 36, 24],
      [150, 44, 20],
    ],
  }),
};
checkKind("den", DENS);

// ---------------------------------------------------------------- piles

/** Pile and seam sheet units to a pixel on the landing: a citizen is 160 of them. */
export const PILE_LAND = 4;

interface Bit {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly k: number;
}

interface PileSpec {
  readonly w: number;
  /** The rubble's top, seven heights from left to right. */
  readonly heap: readonly number[];
  readonly plate: Bit;
  readonly pipe: Bit;
  readonly crate: Bit;
  readonly wheel: Bit & { readonly tilt: number };
}

/** A sheet of hull plate bent across the middle, seen edge on: a thick strip with a dogleg. */
const PLATE: readonly Pt[] = [
  [-44, 0, true],
  [-40, -46, true],
  [-8, -88, true],
  [14, -84, true],
  [-16, -44, true],
  [-20, 0, true],
];
const PIPE: readonly Pt[] = [
  [-64, -10, true],
  [52, -10, true],
  [52, 10, true],
  [-64, 10, true],
];
const CRATE: readonly Pt[] = [
  [-30, 0, true],
  [-30, -44, true],
  [30, -44, true],
  [30, 0, true],
];
const CRATE_TOP: readonly Pt[] = [
  [-30, -44, true],
  [-16, -58, true],
  [42, -58, true],
  [30, -44, true],
];

function pile(s: PileSpec): Pose {
  const { w } = s;
  const n = s.heap.length;
  const heap: Pt[] = [[-w / 2, 0, true]];
  s.heap.forEach((hy, i) => {
    heap.push([-w / 2 + (w * (i + 1)) / (n + 1), -hy]);
  });
  heap.push([w / 2, 0, true]);
  const last = s.heap[n - 1] as number;
  // The shade at the heap's right foot, under its last slope, kept low so nothing laid on the
  // heap leaves a strip of it.
  const shade: Pt[] = [
    [w / 2 - w / (n + 1), -last, true],
    [w / 2 - w / (2 * (n + 1)), -last * 0.55],
    [w / 2, 0, true],
    [w * 0.22, 0, true],
    [w * 0.3, -last * 0.6],
  ];
  const { plate: pl, pipe: pp, crate: cr, wheel: wh } = s;
  const pipeEnd = moved([[-64, 0]], pp.x, pp.y, pp.turn, pp.k)[0] as Pt;
  return pose([
    shadow(-w / 2 + 10, w / 2, 30, 13),
    shape("rubble", "fill", "stone", src(heap)),
    shape("shade", "fill", "stoneShade", src(shade)),
    shape("plate", "fill", "rust", src(moved(PLATE, pl.x, pl.y, pl.turn, pl.k)), { line: true }),
    shape("pipe", "fill", "iron", src(moved(PIPE, pp.x, pp.y, pp.turn, pp.k)), { line: true }),
    shape("bore", "spot", "ink", src(oval(pipeEnd[0], pipeEnd[1], 6 * pp.k, 9 * pp.k, 8, pp.turn))),
    shape("crate", "fill", "wood", src(moved(CRATE, cr.x, cr.y, cr.turn, cr.k)), { line: true }),
    shape("crateTop", "fill", "woodLight", src(moved(CRATE_TOP, cr.x, cr.y, cr.turn, cr.k)), {
      line: true,
    }),
    shape(
      "brace",
      "form",
      "ink",
      src(
        moved(
          [
            [-24, -6],
            [24, -38],
          ],
          cr.x,
          cr.y,
          cr.turn,
          cr.k,
        ),
      ),
    ),
    // The rim keeps its width however far the wheel is turned from the eye.
    shape(
      "wheel",
      "fill",
      "ironDark",
      src(oval(wh.x, wh.y, 30 * wh.k * wh.tilt, 30 * wh.k, 14, wh.turn)),
      {
        line: true,
      },
    ),
    shape(
      "wheelFace",
      "fill",
      "wood",
      src(oval(wh.x, wh.y, (30 * wh.tilt - 12) * wh.k, 18 * wh.k, 10, wh.turn)),
    ),
    shape("hub", "spot", "ink", src(oval(wh.x, wh.y, 6 * wh.k, 7 * wh.k, 8, wh.turn))),
  ]);
}

export const PILES: Readonly<Record<string, Pose>> = {
  // A plate stood up at the back, the pipe pointing up out of the left, the wheel on its edge.
  a: pile({
    w: 224,
    heap: [24, 40, 52, 46, 40, 30, 22],
    plate: { x: 0, y: -40, turn: -0.08, k: 1 },
    pipe: { x: -40, y: -56, turn: -0.62, k: 0.9 },
    crate: { x: 52, y: -26, turn: 0.04, k: 0.95 },
    wheel: { x: -64, y: -46, turn: 0, k: 1, tilt: 1 },
  }),
  // Low and long, the pipe lying along the top, the plate tipped flat, the wheel on its edge.
  b: pile({
    w: 224,
    heap: [22, 30, 36, 34, 30, 26, 22],
    plate: { x: -54, y: -48, turn: -1.25, k: 0.85 },
    pipe: { x: 10, y: -44, turn: 0.06, k: 1 },
    crate: { x: -6, y: -30, turn: -0.04, k: 0.9 },
    wheel: { x: 76, y: -48, turn: 0.3, k: 1.05, tilt: 1 },
  }),
  // A peak in the middle: the crate on top, the plate leaning on its left, the pipe out right.
  c: pile({
    w: 210,
    heap: [24, 44, 66, 72, 58, 36, 24],
    plate: { x: -50, y: -40, turn: -0.4, k: 0.9 },
    pipe: { x: 84, y: -30, turn: 0.42, k: 0.8 },
    crate: { x: 6, y: -66, turn: 0.12, k: 0.85 },
    wheel: { x: 52, y: -24, turn: 0, k: 0.85, tilt: 1 },
  }),
  // Heaped to the right with the wheel on the heap, a pipe along its foot.
  d: pile({
    w: 228,
    heap: [24, 26, 34, 46, 58, 54, 30],
    plate: { x: 66, y: -42, turn: 0.22, k: 1.05 },
    pipe: { x: 0, y: -9, turn: Math.PI, k: 0.9 },
    crate: { x: -70, y: 0, turn: -0.06, k: 0.8 },
    wheel: { x: 30, y: -54, turn: -0.2, k: 1.1, tilt: 0.9 },
  }),
  // Two heaps run together: the plate on its side at the left, the pipe stood upright.
  e: pile({
    w: 232,
    heap: [30, 46, 30, 22, 38, 44, 24],
    plate: { x: -38, y: -42, turn: -1.5, k: 0.95 },
    pipe: { x: 26, y: -42, turn: 1.76, k: 0.8 },
    crate: { x: 70, y: -30, turn: 0.08, k: 0.9 },
    wheel: { x: -16, y: -46, turn: 0, k: 0.9, tilt: 1 },
  }),
};
checkKind("pile", PILES);

// ---------------------------------------------------------------- seams

type XY = readonly [number, number];

/**
 * Three shards of ore standing out of a rock: from a base inside the rock up to each peak, the
 * valleys between them 18 units under the lower peak so each spike is 2 px across at landing size
 * just under its point.
 */
function shards(a: XY, b: XY, peaks: readonly [XY, XY, XY]): string {
  const valley = (p: XY, q: XY): Pt => [(p[0] + q[0]) / 2, Math.max(p[1], q[1]) + 18, true];
  const [p, q, r] = peaks;
  return src([
    [a[0], a[1], true],
    [p[0], p[1], true],
    valley(p, q),
    [q[0], q[1], true],
    valley(q, r),
    [r[0], r[1], true],
    [b[0], b[1], true],
  ]);
}

interface SeamSpec {
  /** The outcrop, ten points from its left foot round to its right foot. */
  readonly rock: string;
  /** The shade on its lower right, six points. */
  readonly shade: string;
  /** Shards of ore standing out of its top, and a vein across its face, eight points. */
  readonly shards: string;
  readonly vein: string;
  /** A crack in the shade. */
  readonly crack: string;
}

/** A seam from its sheet, stretched by kx across and ky up, so one outcrop can be made lower or wider. */
function seam(spec: SeamSpec, kx = 1, ky = 1): Pose {
  const k = (p: string): string => src(P(p).map(([x, y, c]): Pt => [x * kx, y * ky, c]));
  const s: SeamSpec = {
    rock: k(spec.rock),
    shade: k(spec.shade),
    shards: k(spec.shards),
    vein: k(spec.vein),
    crack: k(spec.crack),
  };
  const rock = P(s.rock);
  const xs = rock.map(([x]) => x);
  const tall = -Math.min(...[...rock, ...P(s.shards)].map(([, y]) => y));
  return pose([
    shadow(Math.min(...xs) + 8, Math.max(...xs), tall * 0.22, tall * 0.1),
    shape("rock", "fill", "stone", s.rock),
    shape("shade", "fill", "stoneShade", s.shade),
    shape("shards", "fill", "ore", s.shards, { line: true }),
    shape("vein", "fill", "ore", s.vein, { line: true }),
    shape("crack", "form", "ink", s.crack),
  ]);
}

export const SEAMS: Readonly<Record<string, Pose>> = {
  // One slab leaning right, shards out of its crown, drawn at 0.82 of its height.
  slab: seam(
    {
      rock: "-70 2!, -80 -40, -60 -110!, -30 -140!, 10 -150!, 40 -120, 62 -84!, 90 -50, 100 -20, 92 2!",
      shade: "40 -120!, 62 -84!, 90 -50, 100 -20, 92 2!, 20 2!",
      shards: shards(
        [-44, -118],
        [26, -122],
        [
          [-36, -160],
          [2, -186],
          [40, -164],
        ],
      ),
      vein: "-72 -64!, -50 -74, -10 -76, 30 -90!, 52 -88!, 24 -70, -14 -60, -60 -56!",
      crack: "64 -60, 58 -40, 68 -24",
    },
    1,
    0.82,
  ),
  // Two peaks with a cleft, the shards in the cleft.
  twin: seam({
    rock: "-104 2!, -96 -60, -66 -120!, -36 -84!, -6 -96, 24 -134!, 62 -80, 96 -50!, 108 -20, 100 2!",
    shade: "62 -80!, 96 -50!, 108 -20, 100 2!, 30 2!, 40 -50",
    shards: shards(
      [-56, -74],
      [-10, -80],
      [
        [-58, -108],
        [-30, -136],
        [0, -114],
      ],
    ),
    vein: "-86 -30!, -60 -42, -20 -44, 30 -54!, 56 -50!, 20 -34, -24 -28, -72 -22!",
    crack: "70 -40, 76 -24, 68 -12",
  }),
  // A long low ledge stepped down to the right, the shards at its high end.
  ledge: seam({
    rock: "-116 2!, -118 -50, -96 -82!, -40 -92!, -10 -70!, 40 -74, 70 -56!, 104 -40, 118 -16, 112 2!",
    shade: "70 -56!, 104 -40, 118 -16, 112 2!, 40 2!, 50 -30",
    shards: shards(
      [-92, -66],
      [-38, -76],
      [
        [-86, -104],
        [-60, -130],
        [-28, -108],
      ],
    ),
    vein: "-106 -26!, -80 -38, -40 -40, 20 -48!, 40 -42!, 0 -28, -40 -22, -94 -16!",
    crack: "84 -32, 90 -18, 82 -8",
  }),
  // Two blocks, a short one in front of a tall one behind and to the left.
  step: seam({
    rock: "-90 2!, -94 -96, -70 -146!, -30 -150!, -14 -96!, 30 -90!, 58 -70, 86 -36!, 96 -14, 88 2!",
    shade: "58 -70, 86 -36!, 96 -14, 88 2!, 40 2!, 50 -40",
    shards: shards(
      [-6, -80],
      [38, -68],
      [
        [0, -112],
        [24, -140],
        [52, -110],
      ],
    ),
    vein: "-88 -44!, -64 -58, -36 -56, 16 -42!, 30 -32!, -10 -32, -40 -40, -80 -34!",
    crack: "-60 -144, -52 -124, -60 -110",
  }),
  // A boulder split down the middle, the shards in the split, wide and low.
  split: seam(
    {
      rock: "-96 2!, -106 -50, -80 -100, -30 -116, -6 -84!, 14 -118!, 60 -106, 94 -70, 104 -30, 94 2!",
      shade: "60 -106, 94 -70, 104 -30, 94 2!, 30 2!, 44 -60",
      shards: shards(
        [-26, -72],
        [14, -74],
        [
          [-22, -110],
          [2, -146],
          [26, -118],
        ],
      ),
      vein: "-88 -26!, -64 -36, -36 -40, 30 -42!, 48 -36!, 4 -30, -36 -26, -78 -20!",
      crack: "74 -50, 80 -34, 72 -22",
    },
    1.1,
    0.85,
  ),
};
checkKind("seam", SEAMS);

// ---------------------------------------------------------------- the chest

/** Chest sheet units to a pixel on the landing. */
export const CHEST_LAND = 4;

/** The shut lid: its flat edge 96 wide at the box's top, its dome 36 tall. */
const LID: readonly Pt[] = [
  [-48, 0, true],
  [-46, -22],
  [-24, -36],
  [24, -36],
  [46, -22],
  [48, 0, true],
];
/** Open, the lid's flat edge sits 18 above the box's top (-66), with the dark opening below it. */
const OPEN_HINGE = -84;

function chest(lid: readonly Pt[], open: boolean): Pose {
  const rise: Pt[] = [
    [-88, 4, true],
    [-74, -14],
    [-40, -26],
    [10, -28],
    [56, -22],
    [84, -10],
    [92, 4, true],
  ];
  const riseShade: Pt[] = [
    [56, -22],
    [84, -10],
    [92, 4, true],
    [20, 6, true],
    [44, -10],
  ];
  const box: Pt[] = [
    [-44, -16, true],
    [-44, -66, true],
    [44, -66, true],
    [44, -16, true],
  ];
  // Open, a dark band the box's width from its top up to the lid's flat edge.
  const inside: Pt[] = open
    ? [
        [-44, -64, true],
        [-44, OPEN_HINGE, true],
        [44, OPEN_HINGE, true],
        [44, -64, true],
      ]
    : [
        [-36, -66, true],
        [-30, -70, true],
        [30, -70, true],
        [36, -66, true],
      ];
  const band = (x: number): Pt[] => [
    [x - 7, -16, true],
    [x - 7, -66, true],
    [x + 7, -66, true],
    [x + 7, -16, true],
  ];
  const lock: Pt[] = open
    ? [
        [-6, -52, true],
        [6, -52, true],
        [6, -40, true],
        [-6, -40, true],
      ]
    : [
        [-8, -70, true],
        [8, -70, true],
        [8, -54, true],
        [-8, -54, true],
      ];
  return pose([
    shadow(-80, 92, 22, 10),
    shape("rise", "fill", "growth", src(rise)),
    shape("riseShade", "fill", "growthShade", src(riseShade)),
    shape("inside", "spot", "ink", src(inside)),
    shape("box", "fill", "wood", src(box), { line: true }),
    shape("bandL", "fill", "iron", src(band(-26))),
    shape("bandR", "fill", "iron", src(band(26))),
    // Open, the lid shows its inner face, a step darker than its top.
    shape("lid", "fill", open ? "wood" : "woodLight", src(lid), { line: true }),
    shape("lock", "spot", "ink", src(lock)),
  ]);
}

export const CHESTS: Readonly<Record<string, Pose>> = {
  shut: chest(
    LID.map(([x, y, c]): Pt => [x, y - 62, c]),
    false,
  ),
  // Opened: the shut lid stood up on its hinge, flat edge down and dome up, a third taller so
  // its inner face shows, straight above the box with the dark opening between.
  open: chest(
    LID.map(([x, y, c]): Pt => [x, OPEN_HINGE + (y * 4) / 3, c]),
    true,
  ),
};
checkKind("chest", CHESTS);

// ---------------------------------------------------------------- shrines

/** Shrine sheet units to a pixel on the landing. */
export const SHRINE_LAND = 4;

interface ShrineSpec {
  /** The base or steps, six points; the stone, eight; the cap, six; the niche, six. */
  readonly base: readonly Pt[];
  readonly stone: readonly Pt[];
  readonly cap: readonly Pt[];
  readonly niche: readonly Pt[];
  readonly shade: readonly Pt[];
  readonly bowl: readonly Pt[];
}

function shrine(s: ShrineSpec): Pose {
  const xs = s.base.map(([x]) => x);
  const tall = -Math.min(...[...s.cap, ...s.stone].map(([, y]) => y));
  return pose([
    shadow(Math.min(...xs) + 6, Math.max(...xs), tall * 0.22, tall * 0.08),
    shape("base", "fill", "stoneShade", src(s.base), { line: true }),
    shape("stone", "fill", "stone", src(s.stone), { line: true }),
    shape("shade", "fill", "stoneShade", src(s.shade)),
    shape("cap", "fill", "capStone", src(s.cap), { line: true }),
    shape("niche", "spot", "ink", src(s.niche)),
    shape("bowl", "fill", "iron", src(s.bowl), { line: true }),
  ]);
}

export const SHRINES: Readonly<Record<string, Pose>> = {
  // A tall stone with a rounded head on two steps, the niche high in its face.
  stele: shrine({
    base: [
      [-62, 2, true],
      [-62, -14, true],
      [-46, -14, true],
      [-46, -28, true],
      [62, -28, true],
      [62, 2, true],
    ],
    stone: [
      [-36, -26, true],
      [-38, -120],
      [-34, -170],
      [-20, -196],
      [20, -196],
      [34, -170],
      [38, -120],
      [36, -26, true],
    ],
    cap: [
      [-30, -184, true],
      [-22, -206],
      [0, -216],
      [22, -206],
      [30, -184, true],
      [0, -192, true],
    ],
    niche: [
      [-12, -118, true],
      [-12, -146],
      [-6, -156],
      [6, -156],
      [12, -146],
      [12, -118, true],
    ],
    shade: [
      [34, -170, true],
      [38, -120],
      [36, -26, true],
      [16, -26, true],
      [22, -110],
      [24, -160],
    ],
    bowl: [
      [36, -28, true],
      [34, -40],
      [44, -46, true],
      [70, -46, true],
      [78, -40],
      [74, -28, true],
    ],
  }),
  // A little house of stone with a pitched roof, low and wide, the niche its door.
  house: shrine({
    base: [
      [-76, 2, true],
      [-76, -16, true],
      [-60, -20, true],
      [60, -20, true],
      [76, -16, true],
      [76, 2, true],
    ],
    stone: [
      [-52, -18, true],
      [-54, -60],
      [-52, -100, true],
      [-20, -100],
      [20, -100],
      [52, -100, true],
      [54, -60],
      [52, -18, true],
    ],
    cap: [
      [-74, -94, true],
      [-30, -136],
      [0, -162, true],
      [30, -136],
      [74, -94, true],
      [0, -110, true],
    ],
    niche: [
      [-18, -20, true],
      [-18, -58],
      [-10, -72],
      [10, -72],
      [18, -58],
      [18, -20, true],
    ],
    shade: [
      [52, -100, true],
      [54, -60],
      [52, -18, true],
      [30, -18, true],
      [32, -60],
      [34, -100, true],
    ],
    bowl: [
      [-62, -20, true],
      [-66, -30],
      [-58, -36, true],
      [-36, -36, true],
      [-30, -30],
      [-34, -20, true],
    ],
  }),
  // A slim post under a wide flat cap, a lamp's niche under the cap, on one broad step.
  post: shrine({
    base: [
      [-54, 2, true],
      [-56, -20, true],
      [-30, -26, true],
      [30, -26, true],
      [56, -20, true],
      [54, 2, true],
    ],
    stone: [
      [-20, -24, true],
      [-22, -90],
      [-30, -130],
      [-34, -172],
      [34, -172],
      [30, -130],
      [22, -90],
      [20, -24, true],
    ],
    cap: [
      [-72, -170, true],
      [-56, -188],
      [-10, -200, true],
      [10, -200, true],
      [56, -188],
      [72, -170, true],
    ],
    niche: [
      [-16, -116, true],
      [-18, -146, true],
      [18, -146, true],
      [16, -116, true],
      [8, -112, true],
      [-8, -112, true],
    ],
    shade: [
      [30, -130],
      [22, -90],
      [20, -24, true],
      [6, -24, true],
      [8, -90],
      [14, -130],
    ],
    bowl: [
      [24, -26, true],
      [22, -36],
      [30, -42, true],
      [50, -42, true],
      [56, -36],
      [52, -26, true],
    ],
  }),
};
checkKind("shrine", SHRINES);

// ---------------------------------------------------------------- wrecks

/** Wreck sheet units to a pixel on the landing. */
export const WRECK_LAND = 4;

interface WreckSpec {
  /** The hull, ten points, torn where it broke; its shade, six; a plate on it, five. */
  readonly hull: string;
  readonly shade: string;
  readonly plate: string;
  /** A strut, a pipe or a limb, seven points. */
  readonly strut: string;
  /** A wheel, a joint or a drum's end: middle, radius, and how much narrower than tall. */
  readonly wheel: readonly [number, number, number, number];
  /** A dark hole broken into it, six points, and a row of rivets. */
  readonly hole: string;
  readonly rivets: string;
}

function wreck(s: WreckSpec): Pose {
  const all = [...P(s.hull), ...P(s.strut)];
  const xs = all.map(([x]) => x);
  const tall = -Math.min(...all.map(([, y]) => y));
  const [wx, wy, wr, wk] = s.wheel;
  return pose([
    shadow(Math.min(...xs) + 10, Math.max(...xs), tall * 0.24, tall * 0.1),
    shape("strut", "fill", "ironDark", s.strut, { line: true }),
    shape("hull", "fill", "iron", s.hull),
    shape("shade", "fill", "ironShade", s.shade),
    shape("plate", "fill", "rust", s.plate, { line: true }),
    shape("hole", "spot", "ink", s.hole),
    shape("rivets", "form", "ink", s.rivets),
    shape("wheel", "fill", "ironDark", src(oval(wx, wy, wr * wk, wr, 12)), { line: true }),
    shape("hub", "spot", "ink", src(oval(wx, wy, wr * wk * 0.36, wr * 0.36, 8))),
  ]);
}

export const WRECKS: Readonly<Record<string, Pose>> = {
  // A walker's leg fallen on its side: the thigh's housing torn off at the hip, the knee joint,
  // and the shin raised and bent down to its claw.
  leg: wreck({
    hull: "-150 2!, -162 -20!, -148 -30!, -160 -52!, -136 -64!, -40 -94!, -14 -70!, -10 -36!, -30 -4!, -90 4!",
    shade: "-14 -70!, -10 -36!, -30 -4!, -90 4!, -64 -20, -34 -42",
    plate: "-128 -60!, -62 -82!, -52 -56!, -72 -32!, -124 -26!",
    strut: "-34 -72!, 48 -162!, 72 -154!, 146 2!, 122 2!, 50 -124!, -12 -44!",
    wheel: [-22, -62, 30, 1],
    hole: "-150 -14!, -154 -40!, -142 -50!, -126 -40!, -130 -22!, -140 -8!",
    rivets: "-118 -40, -90 -50, -62 -60",
  }),
  // A cabin on its side, the top torn open, a broken window, a bent mast and a wheel against it.
  cabin: wreck({
    hull: "-130 2!, -136 -96!, -108 -106!, -90 -84!, -70 -114!, -44 -96!, -22 -122!, 96 -112!, 104 2!, -10 6!",
    shade: "70 -110!, 96 -112!, 104 2!, 72 4!, 74 -40, 70 -80",
    plate: "-112 -80!, -52 -84!, -50 -18!, -80 -12!, -114 -18!",
    strut: "18 -112!, 40 -152!, 88 -180!, 96 -166!, 70 -152!, 52 -140!, 36 -112!",
    wheel: [118, -36, 36, 0.5],
    hole: "-24 -92!, -30 -60!, -4 -38!, 40 -44!, 50 -80!, 12 -100!",
    rivets: "-120 -10, -40 -12, 50 -12",
  }),
  // A boiler drum on its side, its far end torn open, a flue bent up out of it.
  drum: wreck({
    hull: "-190 2!, -212 -34, -212 -98, -190 -134!, 38 -134!, 60 -110!, 38 -92!, 68 -68!, 42 -46!, 60 2!",
    shade: "-150 -14, -124 2!, 60 2!, 50 -24!, -20 -36, -100 -32",
    plate: "-130 -134!, -90 -134!, -90 2!, -130 2!, -135 -66!",
    strut: "-50 -128!, -58 -180!, 0 -200!, 10 -184!, -14 -176!, -28 -170!, -20 -128!",
    wheel: [-200, -66, 68, 0.36],
    hole: "-8 -128!, 32 -110!, 15 -90!, 40 -68!, 15 -38!, -12 -72!",
    rivets: "-110 -122, -110 -68, -110 -14",
  }),
};
checkKind("wreck", WRECKS);

// ---------------------------------------------------------------- pines

/** The tallest pine is 240 sheet units and 36 px on the landing. */
export const PINE_LAND = 240 / 36;

interface PineSpec {
  /** Its height at landing size, 20 to 36 px. */
  readonly px: number;
  /** Each tier's right tip and left tip as shares of the height, top tier first. */
  readonly right: readonly [number, number, number];
  readonly left: readonly [number, number, number];
  /** How far up each tier's tips are, as shares of the height, top tier first. */
  readonly tips: readonly [number, number, number];
  /** The notches under the top two tiers, as shares of the height from the trunk's line. */
  readonly notch: readonly [number, number];
  /** How far it leans: x moved by this share of how high a point is. */
  readonly lean: number;
  /** The top point moved sideways, as a share of the height. */
  readonly top?: number;
  /** A side whose branches are gone: no tiers, the trunk and two broken stubs showing. */
  readonly bare?: -1 | 1;
}

/** How far a slope bows out between its notch and its tip, as a share of the height. */
const DROOP = 0.035;

/** A pine's sheet: its height on the landing, and how deep each of its notches cuts, in sheet units. */
export type Pine = Pose & {
  readonly px: number;
  readonly tiers: number;
  readonly cuts: readonly number[];
};

function pine(s: PineSpec): Pine {
  const h = s.px * PINE_LAND;
  const shear = (x: number, y: number): number => x - y * s.lean;
  const lean = (pts: Pt[]): Pt[] => pts.map(([x, y, c]) => [shear(x, y), y, c]);
  const top: Pt = [(s.top ?? 0) * h, -h, true];
  const tipY = s.tips.map((t) => -t * h);
  const R = s.right.map((v) => v * h);
  const L = s.left.map((v) => -v * h);
  // A notch is level with the tip of the tier above it, so the cut between tiers opens wide
  // enough to show the ground at landing size.
  const nY = [tipY[0] as number, tipY[1] as number];
  const N = s.notch.map((v) => v * h);
  /** A slope from (ax, ay) down to its tip at (bx, by), bowed out by DROOP unless bare. */
  const mid = (ax: number, ay: number, bx: number, by: number, side: 1 | -1): Pt => {
    if (s.bare === side) return [BARE_EDGE, (ay + by) / 2, true];
    const d = DROOP * h;
    return [(ax + bx) / 2 + side * d, (ay + by) / 2 - d * 0.4];
  };
  // A bare side has no tiers: the crown's edge runs straight down just past the trunk's middle,
  // so the trunk and its broken stubs show.
  const BARE_EDGE = 0.035 * h;
  const tip = (i: number, side: 1 | -1): Pt => [
    s.bare === side ? BARE_EDGE : ((side > 0 ? R[i] : L[i]) as number),
    tipY[i] as number,
    true,
  ];
  const notch = (i: number, side: 1 | -1): Pt => [
    s.bare === side ? BARE_EDGE : side * (N[i] as number),
    nY[i] as number,
    true,
  ];
  const crown: Pt[] = [top];
  // Down the right side, from the top through each tier's tip and the notch under it.
  const mids: Pt[] = [];
  let [ax, ay] = top;
  for (let i = 0; i < 3; i++) {
    const t = tip(i, 1);
    const m = mid(ax, ay, t[0], t[1], 1);
    mids.push(m);
    crown.push(m, t);
    if (i < 2) {
      const n = notch(i, 1);
      crown.push(n);
      [ax, ay] = n;
    }
  }
  const under = (tipY[2] as number) - 0.035 * h;
  const underR: Pt = [s.bare === 1 ? BARE_EDGE : 0.1 * h, under, true];
  crown.push(underR, [s.bare === -1 ? BARE_EDGE : -0.1 * h, under, true]);
  // Up the left side, from the bottom tier's tip.
  const left: Pt[] = [];
  [ax, ay] = top;
  for (let i = 0; i < 3; i++) {
    const t = tip(i, -1);
    const part: Pt[] = [mid(ax, ay, t[0], t[1], -1), t];
    if (i < 2) {
      const n = notch(i, -1);
      part.push(n);
      [ax, ay] = n;
    }
    left.push(...part);
  }
  crown.push(...left.reverse());
  // The trunk, with two broken stubs on its left. Where the crown covers it, it stops under the
  // bottom tier and the stubs lie flat along its edge; on a bare pine it runs up the bare side.
  const bare = s.bare !== undefined;
  const base = (bare ? 0.075 : 0.065) * h;
  const topY = bare ? -0.9 * h : under + 0.02 * h;
  const topW = 0.05 * h;
  const edge = (y: number): number => -(topW + ((base - topW) * (y - topY)) / (3 - topY));
  const stub = (y: number, reach: number, thick: number): Pt[] =>
    bare
      ? [
          [edge(y), y, true],
          [edge(y) - reach, y + reach * 0.5, true],
          [edge(y + thick), y + thick, true],
        ]
      : [
          [edge(topY + 1), topY + 1, true],
          [edge(topY + 2), topY + 2, true],
          [edge(topY + 3), topY + 3, true],
        ];
  const trunk: Pt[] = [
    [-base, 3, true],
    [base, 3, true],
    [topW, topY, true],
    [-topW, topY, true],
    ...stub(-0.66 * h, 0.12 * h, 0.09 * h),
    ...stub(-0.4 * h, 0.15 * h, 0.1 * h),
  ];
  // The shade on each tier's lower right: the slope from its middle down to the tip, part of the
  // underside, and back up inside the tier. The slope and the underside are the crown's own
  // points, so no sliver of the crown's colour is left along the edge.
  const shades: Shape[] = [0, 1, 2].map((i) => {
    const t = tip(i, 1);
    const m = mids[i] as Pt;
    const end = i < 2 ? notch(i, 1) : underR;
    const u: Pt = [t[0] + (end[0] - t[0]) * 0.55, t[1] + (end[1] - t[1]) * 0.55, true];
    const inner: Pt = [Math.min(m[0], u[0]) - 0.04 * h, m[1] + (u[1] - m[1]) * 0.45, true];
    return shape(`shade${i}`, "fill", "pineShade", src(lean([[m[0], m[1], true], t, u, inner])));
  });
  // How far in each notch cuts from the nearer of the tips above and below it, as drawn.
  const cuts: number[] = [];
  for (const side of [1, -1] as const) {
    if (s.bare === side) continue;
    for (let i = 0; i < 2; i++) {
      const n = notch(i, side);
      const nx = shear(n[0], n[1]);
      const a = tip(i, side);
      const b = tip(i + 1, side);
      cuts.push(Math.min(Math.abs(shear(a[0], a[1]) - nx), Math.abs(shear(b[0], b[1]) - nx)));
    }
  }
  return {
    px: s.px,
    tiers: 3,
    cuts,
    shapes: [
      shadow(-0.2 * h, 0.22 * h, h * 0.2, h * 0.08),
      shape("trunk", "fill", "trunk", src(lean(trunk))),
      shape("crown", "fill", "pine", src(lean(crown))),
      ...shades,
    ],
    anchors: {},
  };
}

export const PINES: readonly Pine[] = [
  // Even and full, the tallest.
  pine({
    px: 36,
    right: [0.2, 0.27, 0.33],
    left: [0.19, 0.26, 0.32],
    tips: [0.66, 0.4, 0.13],
    notch: [0.055, 0.1],
    lean: 0,
  }),
  // Broad and low-tiered.
  pine({
    px: 30,
    right: [0.26, 0.34, 0.42],
    left: [0.24, 0.33, 0.4],
    tips: [0.58, 0.36, 0.14],
    notch: [0.07, 0.12],
    lean: 0,
    top: 0.02,
  }),
  // Leaning right, narrow.
  pine({
    px: 28,
    right: [0.19, 0.26, 0.32],
    left: [0.2, 0.27, 0.31],
    tips: [0.64, 0.4, 0.15],
    notch: [0.055, 0.1],
    lean: 0.16,
  }),
  // Narrow and tall for its height, the tiers high up the trunk.
  pine({
    px: 24,
    right: [0.2, 0.25, 0.29],
    left: [0.2, 0.24, 0.29],
    tips: [0.7, 0.46, 0.2],
    notch: [0.055, 0.09],
    lean: 0,
  }),
  // Its left side bare, the trunk and two broken stubs showing.
  pine({
    px: 34,
    right: [0.2, 0.28, 0.33],
    left: [0.12, 0.15, 0.2],
    tips: [0.65, 0.4, 0.13],
    notch: [0.055, 0.1],
    lean: 0.03,
    bare: -1,
  }),
  // Small, squat and lopsided, fuller on the right.
  pine({
    px: 20,
    right: [0.3, 0.38, 0.44],
    left: [0.23, 0.29, 0.35],
    tips: [0.55, 0.34, 0.13],
    notch: [0.07, 0.11],
    lean: 0,
    top: 0.06,
  }),
  // Leaning left, a small top on a wide skirt.
  pine({
    px: 27,
    right: [0.16, 0.26, 0.38],
    left: [0.16, 0.27, 0.41],
    tips: [0.7, 0.46, 0.15],
    notch: [0.04, 0.1],
    lean: -0.2,
  }),
  // Its top broken off to one side, the middle tier the widest.
  pine({
    px: 33,
    right: [0.18, 0.32, 0.33],
    left: [0.15, 0.28, 0.29],
    tips: [0.72, 0.46, 0.13],
    notch: [0.055, 0.1],
    lean: 0.02,
    top: -0.08,
  }),
];
checkKind("pine", Object.fromEntries(PINES.map((p, i) => [`pine${i}`, p])));

// ---------------------------------------------------------------- rocks

/** Rock sheet units to a pixel on the landing: the widest rock is 35 px there. */
export const ROCK_LAND = 6;

function rock(stone: readonly Pt[], shade: readonly Pt[], crack: readonly Pt[]): Pose {
  const xs = stone.map(([x]) => x);
  const tall = -Math.min(...stone.map(([, y]) => y));
  return pose([
    shadow(Math.min(...xs) + 6, Math.max(...xs), tall * 0.24, tall * 0.1),
    shape("stone", "fill", "rock", src(stone)),
    shape("shade", "fill", "rockShade", src(shade)),
    shape("crack", "form", "ink", src(crack)),
  ]);
}

/** Five rocks for a ridge's high points: a boulder, a slab, a crag, a split pair and a tooth. */
export const ROCKS: Readonly<Record<string, Pose>> = {
  boulder: rock(
    [
      [-80, 2, true],
      [-90, -40],
      [-66, -88],
      [-20, -110],
      [30, -104],
      [70, -76],
      [88, -36],
      [80, 2, true],
      [20, 6],
      [-30, 6],
    ],
    [
      [70, -76],
      [88, -36],
      [80, 2, true],
      [20, 6],
      [30, -30],
      [50, -66],
    ],
    [
      [-30, -100],
      [-20, -70],
      [-34, -50],
    ],
  ),
  slab: rock(
    [
      [-100, 2, true],
      [-104, -30],
      [-84, -60, true],
      [-30, -66],
      [40, -70, true],
      [90, -54],
      [106, -24],
      [100, 2, true],
      [30, 4],
      [-40, 4],
    ],
    [
      [90, -54],
      [106, -24],
      [100, 2, true],
      [50, 4],
      [54, -28],
      [70, -50],
    ],
    [
      [-60, -60],
      [-50, -38],
      [-60, -20],
    ],
  ),
  crag: rock(
    [
      [-70, 2, true],
      [-76, -50],
      [-50, -100, true],
      [-14, -140, true],
      [18, -110],
      [44, -96, true],
      [70, -50],
      [76, -14],
      [70, 2, true],
      [0, 6],
    ],
    [
      [18, -110],
      [44, -96, true],
      [70, -50],
      [76, -14],
      [70, 2, true],
      [16, 4, true],
    ],
    [
      [-14, -130],
      [-8, -96],
      [-20, -70],
    ],
  ),
  pair: rock(
    [
      [-96, 2, true],
      [-100, -46],
      [-70, -92],
      [-30, -88],
      [-12, -50, true],
      [10, -70],
      [50, -76],
      [84, -44],
      [92, -10],
      [84, 2, true],
    ],
    [
      [50, -76],
      [84, -44],
      [92, -10],
      [84, 2, true],
      [30, 2, true],
      [40, -40],
    ],
    [
      [-12, -46],
      [-10, -24],
      [-16, -6],
    ],
  ),
  tooth: rock(
    [
      [-56, 2, true],
      [-64, -40],
      [-46, -96],
      [-10, -146, true],
      [20, -130],
      [40, -90],
      [56, -46],
      [62, -10],
      [56, 2, true],
      [0, 6],
    ],
    [
      [20, -130],
      [40, -90],
      [56, -46],
      [62, -10],
      [56, 2, true],
      [10, 4, true],
    ],
    [
      [-24, -110],
      [-16, -80],
      [-26, -60],
    ],
  ),
};
checkKind("rock", ROCKS);

// ---------------------------------------------------------------- drawing

/** The colours places, trees and rocks are laid in: every wash on the ground under 35% saturation. */
export const PLACE_PALETTE: Readonly<Record<string, number>> = {
  earth: 0xc4ab88,
  earthShade: 0xa88f6e,
  growth: 0xa9c08a,
  growthShade: 0x93ab76,
  stone: 0xd3ccbc,
  stoneShade: 0xb3a794,
  capStone: 0xc2b9a6,
  eyes: 0xf1e6cd,
  iron: 0xaaa59c,
  ironShade: 0x8f8a82,
  ironDark: 0x7f796f,
  rust: 0xb9927a,
  wood: 0xa88a68,
  woodLight: 0xc2a884,
  ore: 0x7fa6b0,
  pine: 0x9cb88a,
  pineShade: 0x84a176,
  trunk: 0x8a6c52,
  rock: 0xcfc6b4,
  rockShade: 0xaca08c,
  shadow: 0x4a4038,
  ink: INK,
};

/** Every kind of place, by name, with its builds and its landing scale. */
export const PLACES = {
  den: { builds: DENS, land: DEN_LAND },
  pile: { builds: PILES, land: PILE_LAND },
  seam: { builds: SEAMS, land: PILE_LAND },
  chest: { builds: CHESTS, land: CHEST_LAND },
  shrine: { builds: SHRINES, land: SHRINE_LAND },
  wreck: { builds: WRECKS, land: WRECK_LAND },
} as const;
export type PlaceKind = keyof typeof PLACES;

/** How tall a drawing is in sheet units, from its foot to its highest point. */
export function tallOf(shapes: readonly Shape[]): number {
  let top = 0;
  for (const s of shapes) {
    if (s.role === "shadow") continue;
    for (let i = 1; i < s.pts.length; i += 2) top = Math.min(top, s.pts[i] as number);
  }
  return -top;
}

/** A drawing's left and right in sheet units, shadow left out. */
export function spanOf(shapes: readonly Shape[]): [number, number] {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const s of shapes) {
    if (s.role === "shadow") continue;
    for (let i = 0; i < s.pts.length; i += 2) {
      x0 = Math.min(x0, s.pts[i] as number);
      x1 = Math.max(x1, s.pts[i] as number);
    }
  }
  return [x0, x1];
}

/** How wide a drawing is in sheet units, shadow left out. */
export function wideOf(shapes: readonly Shape[]): number {
  const [x0, x1] = spanOf(shapes);
  return x1 - x0;
}

export interface SheetStyle {
  /** Everything in solid ink: the silhouette test. */
  readonly black?: boolean;
  /** The ink's strength, under 1 for what sits back with the ground. */
  readonly line?: number;
  /** Which one it is, for the pen's seed from 100 px. */
  readonly id?: number;
}

/**
 * One sheet drawing, foot at (x, y) in local units, `perUnit` px to a sheet unit. Under 60 px
 * tall it is laid flat with a 2 px contour; from 100 px with the pen's pressure.
 */
export function drawSheet(
  d: Draw,
  shapes: readonly Shape[],
  name: string,
  x: number,
  y: number,
  perUnit: number,
  style: SheetStyle = {},
): void {
  const tall = tallOf(shapes);
  const look: Look = {
    palette: PLACE_PALETTE,
    ...(style.black ? { black: true } : {}),
    ...(style.line !== undefined ? { line: style.line } : {}),
  };
  drawPose(d, shapes, x, y, tall * perUnit, tall, 1, seedOf(style.id ?? 0, name), look);
}

/** A place, foot at (x, y), at `size` times its landing size, at full ink unless `style` says. */
export function drawPlace(
  d: Draw,
  kind: PlaceKind,
  build: string,
  x: number,
  y: number,
  size = 1,
  style: SheetStyle = {},
): void {
  const { builds, land } = PLACES[kind];
  const p = (builds as Readonly<Record<string, Pose>>)[build];
  if (!p) return;
  drawSheet(d, p.shapes, `${kind}-${build}`, x, y, size / land, style);
}

/** Trees take 40% ink and rocks 45%, with the ground. */
export const TREE_INK = 0.4;
export const ROCK_INK = 0.45;

/**
 * A pine of build 0 to 7, foot at (x, y), `px` tall on screen: the build and height
 * `placeWood` gives. At 40% ink unless `style` says.
 */
export function drawPine(
  d: Draw,
  build: number,
  x: number,
  y: number,
  px: number,
  style: SheetStyle = {},
): void {
  const p = PINES[((build % 8) + 8) % 8] as Pose;
  const tall = tallOf(p.shapes);
  drawSheet(d, p.shapes, `pine${build}`, x, y, px / tall, { line: TREE_INK, ...style });
}

export const ROCK_NAMES = Object.keys(ROCKS);

/** A rock of build 0 to 4 on a ridge's high point, at `size` times its landing size, at 45% ink. */
export function drawRock(
  d: Draw,
  build: number,
  x: number,
  y: number,
  size = 1,
  style: SheetStyle = {},
): void {
  const name = ROCK_NAMES[((build % 5) + 5) % 5] as string;
  const p = ROCKS[name] as Pose;
  drawSheet(d, p.shapes, `rock-${name}`, x, y, size / ROCK_LAND, { line: ROCK_INK, ...style });
}
