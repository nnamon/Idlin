// The raiders' rig alongside the walking city (docs/art.md, section 6, in the
// colours of the art brief on #904): a low train of wagons on solid wheels
// behind a horned head, with a tower on each wagon for each line, built in the
// landing's projection from a plan and heights the way the city is, in flat
// fills of three tones a material, lit from the west.
//
// Plate and hide take the brutes' oxblood and the hounds' slate, the darkest
// step on the near side; bone, horn and rope a pale bone tone; the crates it
// has taken the city's planks. It has no brass, no timber of its own and no
// lamp.
//
// Everything here is in tiles from the hull's north-west corner at the ground,
// with the rig where it runs alongside. The live view moves the whole of it
// east or west as it comes up from astern and drops back.

import type { CitySize } from "@idlin/sim";
import type { Facing as MFacing } from "../lookdev/c-monster.ts";
import { PAD as FOOT_PAD, legsOf, type P3, Pen, type Tones } from "./city.ts";
import { type Drawing, drawing, hull } from "./draw.ts";
import { CITY, castOf, HIDES } from "./palette.ts";
import { SHEAR } from "./project.ts";

type P = readonly [number, number];

// The pen's weights in screen pixels (art.md, section 2), as city.ts has them.
const HEAVY = 5;
const CONTOUR = 3;
const FORM = 1.5;

/** Plate: the brutes' oxblood, the darkest step first. */
const PLATE: Tones = [HIDES.brute[1], HIDES.brute[2], HIDES.brute[3]];
const PLATE_DARK = HIDES.brute[0];
/** Hide: the hounds' slate. */
const HIDE: Tones = [HIDES.hunter[1], HIDES.hunter[2], HIDES.hunter[3]];
const HIDE_DARK = HIDES.hunter[0];
/** Bone, horn and rope: the canvas colour (section 6) and its two neighbours. */
export const BONE: Tones = ["#b3a37f", "#e7dcc0", "#f7f0de"];
const CRATE: Tones = CITY.planks;

/** How far outside the near pads the rig's far wheels run, in tiles (section 6). */
const CLEAR = 2;
/** The bed's width across, its underside and its top. */
export const RIG_WIDE = 3.4;
const BED_Z0 = 0.42;
const BED_Z1 = 0.9;
/** The low rim round a bed, and the wheels' radius. */
const RIM = 0.22;
const WHEEL = 0.5;
/** A tower's head, over the city's rail when it walks. */
export const TOWER_TOP = 5.8;
/** A wagon's length with one tower and with two, the coupling between wagons, the head's length. */
const ONE = 5.2;
const TWO = 7.4;
const COUPLING = 1.3;
const HEAD = 4.4;
/** The most of a line's waiting crew drawn in the knot at its tower's foot. */
const KNOT = 3;

/** The row the rig's far wheels run on, for a city of `size`. */
export function rigNorth(size: CitySize): number {
  const near = legsOf(size).find((l) => l.near)?.foot[1] ?? 12;
  return near + FOOT_PAD + CLEAR;
}

/** One wagon: its ends along the hull, its yaw on its coupling, its build, its towers' x. */
export interface Wagon {
  readonly x0: number;
  readonly x1: number;
  readonly yaw: number;
  readonly build: number;
  readonly towers: readonly number[];
}

/** One line's tower: the line's index in the sim's list, its wagon and its x. */
export interface Tower {
  readonly line: number;
  readonly wagon: number;
  readonly x: number;
}

/** The rig laid out for a raid's lines: wagons west to east, then the head. */
export interface RigPlan {
  readonly north: number;
  readonly wagons: readonly Wagon[];
  readonly towers: readonly Tower[];
  readonly head: readonly [number, number];
}

const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * The rig for lines whose hatches are at `lines` (deck tiles): a wagon under each line, or each
 * two with more than three, set as near under its hatches as the wagons ahead allow, so the
 * lines run up to the deck side by side and never cross.
 */
export function rigPlan(size: CitySize, lines: readonly { x: number; y: number }[]): RigPlan {
  const order = lines.map((l, i) => ({ x: l.x, i })).sort((a, b) => a.x - b.x || a.i - b.i);
  const per = lines.length > 3 ? 2 : 1;
  const wagons: Wagon[] = [];
  const towers: Tower[] = [];
  let east = Number.NEGATIVE_INFINITY;
  for (let j = 0; j * per < order.length; j++) {
    const group = order.slice(j * per, j * per + per);
    const len = group.length > 1 ? TWO : ONE;
    const mid = group.reduce((s, g) => s + g.x, 0) / group.length;
    const x0 = Math.max(mid - len / 2, east + COUPLING);
    const x1 = x0 + len;
    const xs = group.length > 1 ? [x0 + len * 0.27, x0 + len * 0.73] : [x0 + len / 2];
    for (const [k, g] of group.entries())
      towers.push({ line: g.i, wagon: wagons.length, x: xs[k] as number });
    const build = Math.floor(hash(j, 7) * 3);
    wagons.push({ x0, x1, yaw: (hash(j, 11) - 0.5) * 0.08, build, towers: xs });
    east = x1;
  }
  return { north: rigNorth(size), wagons, towers, head: [east + COUPLING, east + COUPLING + HEAD] };
}

/** Where a line leaves its tower's head, with the rig where it runs alongside. */
export function towerHead(plan: RigPlan, line: number): P3 {
  const t = plan.towers.find((q) => q.line === line);
  const w = t ? plan.wagons[t.wagon] : undefined;
  if (!t || !w) return [0, plan.north, TOWER_TOP];
  const [x, y] = yawed(w, plan.north, t.x, plan.north + 0.75);
  return [x, y, TOWER_TOP + 0.12];
}

/** One of a tower's waiting crew: where it stands on the bed, and how it is drawn. */
export interface Waiting {
  readonly at: P3;
  readonly pose: "stand" | "stalk" | "rest-up";
  readonly facing: MFacing;
  readonly build: number;
}

/** The rows across a bed the waiting stand on, in tiles from its north edge. */
const WAIT_ROWS = [1.55, 2.2, 2.85];
/**
 * The least distance across the screen between two of the waiting, in tiles: about a hound's
 * width standing, so each one's outline shows on its own at the raid's frame.
 */
export const KNOT_APART = 1.7;
/** How the waiting stand: alert, crouched to spring, or sitting up. */
const WAIT_POSES = ["stand", "stalk", "rest-up"] as const;

/**
 * The knot of `n` crew waiting at a line's tower, furthest first: at most KNOT, set out evenly
 * across the screen at least KNOT_APART apart, on the part of the bed nearer this tower than any
 * other. The line sets where in that part the knot stands, the row each hound stands on (off the
 * tower's own foot), and its pose, build and facing toward the city, so no two wagons carry the
 * same knot.
 */
export function knotAt(plan: RigPlan, line: number, n: number): Waiting[] {
  const t = plan.towers.find((q) => q.line === line);
  const w = t ? plan.wagons[t.wagon] : undefined;
  if (!t || !w) return [];
  let lo = w.x0 + 0.45 - t.x;
  let hi = w.x1 - 0.45 - t.x;
  for (const o of w.towers) {
    if (o > t.x) hi = Math.min(hi, (o - t.x) / 2 - 0.8);
    if (o < t.x) lo = Math.max(lo, (o - t.x) / 2 + 0.8);
  }
  // Across the screen (x less SHEAR y), the stretch every row reaches.
  const front = WAIT_ROWS.at(-1) as number;
  const back = WAIT_ROWS[0] as number;
  const s0 = lo - SHEAR * back;
  const s1 = hi - SHEAR * front;
  const m = Math.max(0, Math.min(n, KNOT, 1 + Math.floor((s1 - s0) / KNOT_APART)));
  const step = m > 1 ? (s1 - s0) / (m - 1) : 0;
  const start = s0 + (s1 - s0 - step * (m - 1)) * hash(line, 29);
  const out: Waiting[] = [];
  for (let i = 0; i < m; i++) {
    const sx = start + step * i;
    let row = WAIT_ROWS[Math.floor(hash(line, 31 + i) * WAIT_ROWS.length)] as number;
    if (Math.abs(sx + SHEAR * row) < 0.8 && row < 2) row = front;
    const [x, y] = yawed(w, plan.north, t.x + sx + SHEAR * row, plan.north + row);
    const pose = WAIT_POSES[Math.floor(hash(line, 41 + i) * 3)] as Waiting["pose"];
    // Toward the city, the knot's ends turned outward so no two heads meet. Sitting drawings
    // come only in the diagonals.
    const west = m > 1 && i === 0;
    const east = m > 1 && i === m - 1;
    const ways: readonly MFacing[] =
      pose === "rest-up"
        ? west
          ? ["NW"]
          : east
            ? ["NE"]
            : ["NE", "NW"]
        : west
          ? ["NW", "N"]
          : east
            ? ["NE", "N"]
            : ["N", "NE", "N", "NW"];
    out.push({
      at: [x, y, BED_Z1],
      pose,
      facing: ways[Math.floor(hash(line, 51 + i) * ways.length)] as MFacing,
      build: Math.floor(hash(line, 61 + i) * 3),
    });
  }
  return out.sort((a, b) => a.at[1] - b.at[1]);
}

/** A point on wagon `w` turned by its yaw round the bed's middle. */
function yawed(w: Wagon, north: number, x: number, y: number): [number, number] {
  const cx = (w.x0 + w.x1) / 2;
  const cy = north + RIG_WIDE / 2;
  const c = Math.cos(w.yaw);
  const s = Math.sin(w.yaw);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

/** The wheels' centres along one side: x along the hull, y, and the radius. */
export function wheelsOf(plan: RigPlan, near: boolean): [number, number, number][] {
  const out: [number, number, number][] = [];
  const side = near ? plan.north + RIG_WIDE + 0.12 : plan.north - 0.12;
  for (const w of plan.wagons) {
    const xs =
      w.x1 - w.x0 > 6 ? [w.x0 + 0.9, (w.x0 + w.x1) / 2, w.x1 - 0.9] : [w.x0 + 0.9, w.x1 - 0.9];
    for (const x of xs) {
      const [wx, wy] = yawed(w, plan.north, x, side);
      out.push([wx, wy, WHEEL - 0.04 * w.build]);
    }
  }
  const [h0, h1] = plan.head;
  for (const x of [h0 + 0.8, h0 + 2.1, h1 - 1.3]) out.push([x, side, WHEEL + 0.1]);
  return out;
}

// ---------------------------------------------------------------------------
// The drawing

/** A block between four plan corners (north-west, north-east, south-east, south-west). */
function block(pen: Pen, c: readonly P[], z0: number, z1: number, t: Tones, w = FORM): void {
  const [nw, ne, se, sw] = c as [P, P, P, P];
  // The east end in the middle tone, the near side in the darkest, the top lit.
  pen.face(
    [
      [ne[0], ne[1], z0],
      [se[0], se[1], z0],
      [se[0], se[1], z1],
      [ne[0], ne[1], z1],
    ],
    t[1],
    w,
  );
  pen.face(
    [
      [sw[0], sw[1], z0],
      [se[0], se[1], z0],
      [se[0], se[1], z1],
      [sw[0], sw[1], z1],
    ],
    t[0],
    w,
  );
  pen.face(
    [
      [nw[0], nw[1], z1],
      [ne[0], ne[1], z1],
      [se[0], se[1], z1],
      [sw[0], sw[1], z1],
    ],
    t[2],
    w,
  );
}

/** A plan rectangle on wagon `w`, yawed with it. */
function rect(w: Wagon, north: number, x0: number, x1: number, y0: number, y1: number): P[] {
  return [
    yawed(w, north, x0, y0),
    yawed(w, north, x1, y0),
    yawed(w, north, x1, y1),
    yawed(w, north, x0, y1),
  ];
}

/** A solid wheel, upright along the hull: a disc on screen, its rim and its hub. */
function wheel(pen: Pen, [x, y, r]: readonly [number, number, number], near: boolean): void {
  pen.dot([x, y, r], r, near ? HIDE[1] : HIDE_DARK, near ? HEAVY : CONTOUR);
  if (!near) return;
  pen.dot([x, y, r], r * 0.68, HIDE[0], FORM);
  pen.dot([x, y, r], r * 0.2, BONE[1], FORM);
}

/** A tapering horn through `pts`, in bone. */
function horn(pen: Pen, pts: readonly P3[], w0: number, w1: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i] as P3;
    const b = pts[i + 1] as P3;
    const ax: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const n = Math.hypot(ax[0], ax[1]) || 1;
    const s: P3 = [-ax[1] / n, ax[0] / n, 0];
    const k0 = i / (pts.length - 1);
    const k1 = (i + 1) / (pts.length - 1);
    const wa = w0 + (w1 - w0) * k0;
    const wb = w0 + (w1 - w0) * k1;
    pen.prism(a, b, s, wa, wb, wa, wb, BONE, CONTOUR);
  }
}

/** The head: an armoured body with a sloped nose, tusks, and two horns sweeping forward. */
function drawHead(pen: Pen, plan: RigPlan): void {
  const [x0, x1] = plan.head;
  const y0 = plan.north + 0.1;
  const y1 = plan.north + RIG_WIDE - 0.1;
  const z0 = 0.45;
  const top = 1.95;
  const nose = x1 - 1.5;
  const lip = 0.95;
  // The body behind the nose.
  block(
    pen,
    [
      [x0, y0],
      [nose, y0],
      [nose, y1],
      [x0, y1],
    ],
    z0,
    top,
    PLATE,
  );
  // The nose: its top sloping down to the lip, its near side, and its blunt front.
  pen.face(
    [
      [nose, y0, top],
      [x1, y0 + 0.3, lip],
      [x1, y1 - 0.3, lip],
      [nose, y1, top],
    ],
    PLATE[2],
  );
  pen.face(
    [
      [nose, y1, z0],
      [x1, y1 - 0.3, z0],
      [x1, y1 - 0.3, lip],
      [nose, y1, top],
    ],
    PLATE[0],
  );
  pen.face(
    [
      [x1, y0 + 0.3, z0],
      [x1, y1 - 0.3, z0],
      [x1, y1 - 0.3, lip],
      [x1, y0 + 0.3, lip],
    ],
    PLATE[1],
  );
  pen.outline(
    [
      [x0, y0, z0],
      [x0, y1, z0],
      [x0, y1, top],
      [x0, y0, top],
      [nose, y1, top],
      [x1, y1 - 0.3, z0],
      [x1, y0 + 0.3, lip],
      [x1, y1 - 0.3, lip],
    ],
    HEAVY,
  );
  // Plates down its near side, a slot for the eyes, and the patch on its flank.
  for (let x = x0 + 0.9; x < nose - 0.2; x += 0.9)
    pen.line(
      [
        [x, y1, z0 + 0.05],
        [x, y1, top - 0.05],
      ],
      PLATE_DARK,
      FORM,
    );
  pen.face(
    [
      [x0 + 0.5, y1, 0.75],
      [x0 + 1.4, y1, 0.75],
      [x0 + 1.4, y1, 1.35],
      [x0 + 0.5, y1, 1.35],
    ],
    HIDE[1],
  );
  pen.face(
    [
      [nose - 0.55, y1, 1.42],
      [nose + 0.35, y1 - 0.05, 1.3],
      [nose + 0.35, y1 - 0.05, 1.42],
      [nose - 0.55, y1, 1.56],
    ],
    PLATE_DARK,
    0,
  );
  // Tusks under the lip.
  for (let k = 0; k < 4; k++) {
    const y = y0 + 0.6 + k * ((y1 - y0 - 1.2) / 3);
    pen.face(
      [
        [x1 + 0.02, y - 0.14, lip - 0.05],
        [x1 + 0.02, y + 0.14, lip - 0.05],
        [x1 + 0.3, y, 0.42],
      ],
      BONE[1],
      FORM,
    );
  }
  // The horns, from the brow, forward and out, then up.
  for (const side of [-1, 1]) {
    const root: P3 = [nose - 0.5, side < 0 ? y0 + 0.55 : y1 - 0.55, top];
    const pts: P3[] = [];
    for (let i = 0; i <= 6; i++) {
      const s = i / 6;
      pts.push([
        root[0] + 1.5 * s + 0.5 * s * s,
        root[1] + side * 0.9 * Math.sin(s * 1.6),
        root[2] + 1.5 * Math.sin(s * 1.9) - 0.2 * s,
      ]);
    }
    horn(pen, pts, 0.5, 0.08);
  }
}

/** One tower on wagon `w` at `x`: posts, the hide on its city side, its head, and a ladder. */
function drawTower(pen: Pen, w: Wagon, north: number, x: number): void {
  const a = x - 0.62;
  const b = x + 0.62;
  const y0 = north + 0.22;
  const y1 = north + 1.32;
  const top = TOWER_TOP;
  const post = (px: number, py: number): void => {
    const [qx, qy] = yawed(w, north, px, py);
    pen.prism([qx, qy, BED_Z1], [qx, qy, top], [1, 0, 0], 0.18, 0.15, 0.18, 0.15, PLATE, CONTOUR);
  };
  // The back posts, then the hide hung between them, seen from inside through the open face.
  post(a, y0);
  post(b, y0);
  const back = rect(w, north, a, b, y0, y0);
  const [p0, p1] = [back[0] as P, back[1] as P];
  pen.face(
    [
      [p0[0], p0[1], BED_Z1 + 0.5],
      [p1[0], p1[1], BED_Z1 + 0.35],
      [p1[0], p1[1], top - 0.2],
      [p0[0], p0[1], top - 0.2],
    ],
    HIDE[1],
  );
  for (const k of [0.33, 0.66]) {
    const qx = p0[0] + (p1[0] - p0[0]) * k;
    const qy = p0[1] + (p1[1] - p0[1]) * k;
    pen.line(
      [
        [qx, qy, BED_Z1 + 0.45],
        [qx, qy, top - 0.25],
      ],
      HIDE_DARK,
      FORM,
    );
  }
  // The east side hung with hide down to a ragged hem.
  const [e0, e1] = [yawed(w, north, b, y0), yawed(w, north, b, y1)];
  pen.face(
    [
      [e0[0], e0[1], BED_Z1 + 0.6],
      [e1[0], e1[1], BED_Z1 + 1.1],
      [e1[0], e1[1], top - 0.2],
      [e0[0], e0[1], top - 0.2],
    ],
    HIDE[0],
  );
  // The head: a platform over the posts, spikes of bone at its near corners.
  const plat = rect(w, north, a - 0.12, b + 0.12, y0 - 0.12, y1 + 0.12);
  block(pen, plat, top - 0.26, top, PLATE, CONTOUR);
  for (const c of [plat[2] as P, plat[3] as P])
    pen.prism(
      [c[0], c[1], top],
      [c[0], c[1] + 0.05, top + 0.55],
      [1, 0, 0],
      0.16,
      0.02,
      0.16,
      0.02,
      BONE,
      FORM,
    );
  // The near posts, and the ladder up the open face.
  post(a, y1);
  post(b, y1);
  const [l0, l1] = [yawed(w, north, x - 0.3, y1 + 0.02), yawed(w, north, x + 0.3, y1 + 0.02)];
  for (const l of [l0, l1])
    pen.line(
      [
        [l[0], l[1], BED_Z1],
        [l[0], l[1], top - 0.26],
      ],
      BONE[1],
      CONTOUR,
    );
  for (let z = BED_Z1 + 0.4; z < top - 0.4; z += 0.48)
    pen.line(
      [
        [l0[0], l0[1], z],
        [l1[0], l1[1], z],
      ],
      BONE[1],
      FORM * 1.4,
    );
}

/** The crates a bed carries, at its two ends, two rows and stacked by twos. */
function drawCrates(pen: Pen, w: Wagon, north: number, n: number): void {
  const spots: [number, number, number][] = [];
  for (let layer = 0; layer < 2; layer++)
    for (const x of [w.x0 + 0.55, w.x1 - 1.35, w.x0 + 1.35, w.x1 - 0.55])
      spots.push([x, north + 2.3, BED_Z1 + layer * 0.62]);
  for (const [x, y, z] of spots.slice(0, n)) {
    const c = rect(w, north, x - 0.33, x + 0.33, y - 0.3, y + 0.3);
    block(pen, c, z, z + 0.6, CRATE, CONTOUR);
    const s0 = c[3] as P;
    const s1 = c[2] as P;
    pen.line(
      [
        [s0[0], s0[1], z + 0.3],
        [s1[0], s1[1], z + 0.3],
      ],
      CITY.planks[0],
      FORM,
    );
  }
}

/** One wagon: its bed with a rim round it, patched near side, towers and the crates it took. */
function drawWagon(pen: Pen, w: Wagon, north: number, crates: number): void {
  const y0 = north;
  const y1 = north + RIG_WIDE;
  const len = w.x1 - w.x0;
  block(pen, rect(w, north, w.x0, w.x1, y0, y1), BED_Z0, BED_Z1, PLATE, CONTOUR);
  // The far rim, then the towers on the far side, then the crates, then the near rim.
  block(pen, rect(w, north, w.x0, w.x1, y0, y0 + 0.2), BED_Z1, BED_Z1 + RIM, PLATE);
  for (const x of w.towers) drawTower(pen, w, north, x);
  drawCrates(pen, w, north, crates);
  block(pen, rect(w, north, w.x0, w.x1, y1 - 0.2, y1), BED_Z1, BED_Z1 + RIM, PLATE);
  // Patches of hide and seams along the near side.
  const near = rect(w, north, w.x0, w.x1, y1, y1);
  const [s0, s1] = [near[0] as P, near[1] as P];
  const at = (k: number): P => [s0[0] + (s1[0] - s0[0]) * k, s0[1] + (s1[1] - s0[1]) * k];
  for (let k = 0; k < 2 + w.build; k++) {
    const u = 0.1 + hash(w.build * 13 + k, Math.round(w.x0 * 10)) * 0.7;
    const [px0, py0] = at(u);
    const [px1, py1] = at(u + 0.9 / len);
    pen.face(
      [
        [px0, py0, BED_Z0 + 0.08],
        [px1, py1, BED_Z0 + 0.08],
        [px1, py1, BED_Z1 + RIM - 0.06],
        [px0, py0, BED_Z1 + RIM - 0.06],
      ],
      HIDE[0],
      FORM,
    );
  }
  for (let x = 1.1; x < len - 0.3; x += 1.1) {
    const [px, py] = at(x / len);
    pen.line(
      [
        [px, py, BED_Z0 + 0.04],
        [px, py, BED_Z1 + RIM - 0.02],
      ],
      PLATE_DARK,
      FORM,
    );
  }
}

/**
 * The rig as one drawing at `tile` pixels a tile, in pixels from the hull's north-west corner at
 * the ground: the far wheels, then each wagon west to east with the coupling ahead of it, the
 * head, and the near wheels. `crates` is how many the raiders have taken.
 */
export function rigDrawing(plan: RigPlan, tile: number, crates: number): Drawing {
  const pen = new Pen(tile);
  for (const c of wheelsOf(plan, false)) wheel(pen, c, false);
  const per = Math.ceil(crates / Math.max(1, plan.wagons.length));
  let left = crates;
  const mid = plan.north + RIG_WIDE / 2;
  for (const [j, w] of plan.wagons.entries()) {
    drawWagon(pen, w, plan.north, Math.min(left, per, 8));
    left -= Math.min(left, per, 8);
    const next = plan.wagons[j + 1]?.x0 ?? plan.head[0];
    pen.prism(
      [w.x1 - 0.1, mid, 0.66],
      [next + 0.1, mid, 0.66],
      [0, 1, 0],
      0.2,
      0.2,
      0.2,
      0.2,
      BONE,
      CONTOUR,
    );
  }
  drawHead(pen, plan);
  for (const c of wheelsOf(plan, true)) wheel(pen, c, true);
  const key = `rig/${plan.wagons.map((w) => w.x0.toFixed(2)).join(",")}/${crates}@${tile}`;
  return drawing(key, pen.ops);
}

/**
 * The rig's shadows on the ground, as polygons of ground points in tiles: each bed, each tower
 * and the head, each the outline round its foot and its top cast east along the light.
 */
export function rigShadow(plan: RigPlan): number[][] {
  const out: number[][] = [];
  const solid = (pts: readonly P[], z: number, z0 = 0): void => {
    const all: P[] = [];
    for (const [x, y] of pts) all.push(castOf(x, y, z0), castOf(x, y, z));
    out.push(hull(all));
  };
  for (const w of plan.wagons) {
    solid(rect(w, plan.north, w.x0, w.x1, plan.north, plan.north + RIG_WIDE), BED_Z1 + RIM, BED_Z0);
    for (const x of w.towers)
      solid(
        rect(w, plan.north, x - 0.7, x + 0.7, plan.north + 0.1, plan.north + 1.4),
        TOWER_TOP,
        BED_Z1,
      );
  }
  const [h0, h1] = plan.head;
  solid(
    [
      [h0, plan.north],
      [h1, plan.north + 0.4],
      [h1, plan.north + RIG_WIDE - 0.4],
      [h0, plan.north + RIG_WIDE],
    ],
    1.95,
    0.45,
  );
  return out;
}
