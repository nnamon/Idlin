// The Sitter's plan (#983, the pick on #976): the walking city as numbers, with no three.js in
// them, so the 2D frame's lettering and the 3D landing put a citizen aboard in the same place.
//
// Tiles are the hull's: x east and y south from the sim's hull's north-west corner, z up, parked.
// The drum is round, centred on the first city's hull's middle (13, 4); the second city, until it
// has a drawing of its own, is the first moved east to its own hull's middle (`shiftOf`).
//
// Parked, the drum sits on skids at belly 0.5. Walking, the body rides at belly 4 on legs that
// keep their thighs' lengths: each shin is a sleeve with a ram sliding in it, so the knee stands
// high and wide when the city sits and the feet come in when it walks.

import { CITIES, type CitySize, type Edge } from "@idlin/sim";
import { DEPTH, SHEAR } from "../landing/project.ts";
import { WALK_RISE } from "../landing/walk.ts";

export type P3 = readonly [number, number, number];

/** The drum's axis, and the chord its cut is made on. */
export const CX = 13;
export const CY = 4;
export const CUT = 8;
export const TAU = Math.PI * 2;

/** Heights, parked: floors (f), ceilings (c), the waist the hips are on, the lamp. */
export const Z = {
  belly: 0.5,
  f0: 0.6,
  c0: 3.25,
  f1: 3.5,
  c1: 6.25,
  f2: 6.5,
  c2: 9.25,
  f3: 9.5,
  rim: 9.5,
  waist: 6,
  crown: 12,
  gallery: 15,
  cap: 18,
  mast: 20,
} as const;

/** How far the body rises from parked to walking: belly 0.5 to 4. */
export const WALK_LIFT = 3.5;

/** The flue tower: where it stands, its radius at the dome and at the top. */
export const TOWER = { x: 15, y: 3, foot: 1.75, top: 1.25 } as const;

/** The rooms' back walls, 2.5 behind the cut; the vault runs deeper, to the ramp's door. */
export const BACK = 5.5;
export const VAULT_BACK = 4.4;
/** The drum wall's thickness. */
export const WALL = 0.35;

/** The drum wall's outside radius by height: drawn in at the skids, half a tile wider at z 4. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0.5, 7.45],
  [0.8, 7.75],
  [1.3, 7.92],
  [2.6, 8.22],
  [4.0, 8.5],
  [5.4, 8.3],
  [6.6, 8.12],
  [8.4, 8.0],
  [9.5, 7.9],
];
export const PROFILE_Z: readonly number[] = PROFILE.map(([z]) => z);

export function rOut(z: number): number {
  const p = PROFILE;
  const first = p[0] as readonly [number, number];
  if (z <= first[0]) return first[1];
  for (let i = 1; i < p.length; i++) {
    const [z1, r1] = p[i] as readonly [number, number];
    const [z0, r0] = p[i - 1] as readonly [number, number];
    if (z <= z1) return r0 + ((z - z0) / (z1 - z0)) * (r1 - r0);
  }
  return (p[p.length - 1] as readonly [number, number])[1];
}
export const rIn = (z: number): number => rOut(z) - WALL;

/** The angle from due south (toward the east) where a circle of radius r meets a chord at y. */
export const chordAngle = (r: number, y: number): number =>
  r > y - CY ? Math.acos(Math.max(-1, Math.min(1, (y - CY) / r))) : 0;
export const cutAngle = (r: number): number => chordAngle(r, CUT);

/** A point at angle a from due south (toward the east), radius r from the axis. */
export const onRing = (a: number, r: number): [number, number] => [
  CX + r * Math.sin(a),
  CY + r * Math.cos(a),
];

/** The inside of the drum's wall at a row y and height z: its x on the west (-1) or east (1). */
export function wallX(y: number, z: number, side: -1 | 1): number {
  const r = rIn(z);
  const dy = y - CY;
  return CX + side * Math.sqrt(Math.max(0, r * r - dy * dy));
}

/** The dome: rim at 9.5, crown at 12, stopping on a chord well short of the cut for the terrace. */
export const DOME_R = 7.9;
export const DOME_CHORD = 3.5;
const DOME_RISE = Z.crown - Z.rim;
export const SPHERE = (DOME_R * DOME_R + DOME_RISE * DOME_RISE) / (2 * DOME_RISE);
export function domeZ(x: number, y: number): number {
  const d = Math.hypot(x - CX, y - CY);
  if (d >= DOME_R) return Z.rim;
  return Z.rim + Math.sqrt(SPHERE * SPHERE - d * d) - (SPHERE - DOME_RISE);
}

/** Tiles east the Sitter stands of the first city's place, for a city of `size`. */
export const shiftOf = (size: CitySize): number => CITIES[size].hull[0] / 2 - CX;

/** The lamp gallery's floor radius round the tower. */
export const GALLERY_R = 2.3;

/**
 * The winch's hook block, parked: the foot of the line that hangs from the sheave on the
 * gallery's east rail, in hull tiles of the Sitter and tiles up.
 */
export const WINCH_HOOK: P3 = [TOWER.x + GALLERY_R + 0.25, TOWER.y, 10.25];

/**
 * Where the winch line pulls a body to: tiles from the north-west corner of the sim's hull for
 * a city of `size`, and tiles up, with the body raised `lift` over parked.
 */
export const winchAt = (size: CitySize, lift: number): P3 => [
  shiftOf(size) + WINCH_HOOK[0],
  WINCH_HOOK[1],
  WINCH_HOOK[2] + lift,
];

/** How high a point stands on screen, in tiles, on the game's bearing. */
export const screenUp = (y: number, z: number): number => z - DEPTH * y;

// ---------------------------------------------------------------------------
// The legs

/** A leg's joints in hull tiles, and the angle from due south its hip stands at. */
export interface SitterLeg {
  readonly hip: P3;
  readonly knee: P3;
  readonly ankle: P3;
  /** Where the pad stands, and how high it is lifted. */
  readonly foot: readonly [number, number];
  readonly lift: number;
  readonly a: number;
  /** On the south half, toward the viewer. */
  readonly near: boolean;
}

const DEG = Math.PI / 180;
/**
 * The six legs, in the walk's order for the first city (`GAITS` in landing/walk.ts reads its legs
 * as two sides of three): the west side back to front, then the east side back to front. Hips
 * are at 150°, 105° and 70° from due south; parked knees 5 out at 8, 11.5 and 12.5 (the back pair
 * a little nearer, so their hubs stay under the lantern's gallery on the bearing).
 */
const LEGS: readonly { a: number; kneeOut: number; kneeZ: number; walkUp: number }[] = [
  { a: TAU - 150 * DEG, kneeOut: 4.2, kneeZ: 8, walkUp: 4 },
  { a: TAU - 105 * DEG, kneeOut: 5, kneeZ: 11.5, walkUp: 4.5 },
  { a: TAU - 70 * DEG, kneeOut: 5, kneeZ: 12.5, walkUp: 4.5 },
  { a: 150 * DEG, kneeOut: 4.2, kneeZ: 8, walkUp: 4 },
  { a: 105 * DEG, kneeOut: 5, kneeZ: 11.5, walkUp: 4.5 },
  { a: 70 * DEG, kneeOut: 5, kneeZ: 12.5, walkUp: 4.5 },
];
export const LEG_COUNT = LEGS.length;

/** The walk's leg each of the Sitter's six follows, for a city of `size`. */
export function walkIndex(size: CitySize): readonly number[] {
  // The second city's eight: far stern, two middles, prow, then the near side the same.
  return size === 1 ? [0, 1, 2, 3, 4, 5] : [0, 1, 3, 4, 5, 7];
}

const WAIST_R = rOut(Z.waist);
const HIP_R = WAIST_R + 0.2;
/** Feet out from the wall: parked and walking. */
const FOOT_OUT = 7;
const FOOT_WALK = 5.5;
/** The ankle's ball over the pad, and the pad's knee hub's radius (for the rule). */
const ANKLE_Z = 1.3;
export const KNEE_HUB = 0.75;

/** A thigh's length, fixed: from the hip to the parked knee. */
function thighOf(l: (typeof LEGS)[number]): number {
  return Math.hypot(l.kneeOut + WAIST_R - HIP_R, l.kneeZ - Z.waist);
}

/** The body's rise over parked for the walk's ride (`rideAt`), keeping the footfall's bob its size. */
export function bodyLift(ride: number): number {
  if (ride <= 0) return ride;
  const band = WALK_RISE - 0.06;
  return ride <= band ? (ride / band) * (WALK_LIFT - 0.06) : WALK_LIFT - 0.06 + (ride - band);
}

/** One foot as the walk has it: `dx` tiles east of its mark, `z` up off the ground. */
export interface Foot {
  readonly dx: number;
  readonly z: number;
}

/**
 * The legs posed: each foot as the walk has it (null for parked), the body risen `lift` over
 * parked. From parked to walking the feet come in from 7 to 5.5 out and each knee goes from its
 * parked height to `walkUp` over its hip, the thigh keeping its length.
 */
export function legsAt(feet: readonly (Foot | null)[] | null, lift: number): SitterLeg[] {
  const s = Math.max(0, Math.min(1, lift / WALK_LIFT));
  return LEGS.map((l, i) => {
    const f = feet?.[i] ?? { dx: 0, z: 0 };
    const ux = Math.sin(l.a);
    const uy = Math.cos(l.a);
    const hip: P3 = [CX + HIP_R * ux, CY + HIP_R * uy, Z.waist + lift];
    const footR = WAIST_R + FOOT_OUT + (FOOT_WALK - FOOT_OUT) * s;
    const foot: [number, number] = [CX + footR * ux + f.dx, CY + footR * uy];
    const ankle: P3 = [foot[0] - ux * 0.2, foot[1] - uy * 0.2, ANKLE_Z + f.z];
    const T = thighOf(l);
    const up0 = l.kneeZ - Z.waist;
    const up = up0 + (l.walkUp - up0) * s;
    const out = Math.sqrt(Math.max(0, T * T - up * up));
    // The knee leans after its foot through the stride, and rises a little with a lifted pad.
    let kx = HIP_R * ux + out * ux + f.dx * 0.35;
    let ky = HIP_R * uy + out * uy;
    let kz = up + f.z * 0.3;
    // Back to the thigh's length from the hip.
    const hx = HIP_R * ux;
    const hy = HIP_R * uy;
    const d = Math.hypot(kx - hx, ky - hy, kz);
    kx = hx + ((kx - hx) * T) / d;
    ky = hy + ((ky - hy) * T) / d;
    kz = (kz * T) / d;
    const knee: P3 = [CX + kx, CY + ky, hip[2] + kz];
    return { hip, knee, ankle, foot, lift: f.z, a: l.a, near: uy > 0 };
  });
}

/** The parked legs. */
export const parkedLegs = (): SitterLeg[] => legsAt(null, 0);

/** How high the lantern's gallery floor stands on screen at its axis, the body risen `lift`. */
export const galleryUp = (lift: number): number => screenUp(TOWER.y, Z.gallery + lift);

/** How high a knee's hub reaches on screen. */
export const kneeTop = (l: SitterLeg): number => screenUp(l.knee[1], l.knee[2]) + KNEE_HUB;

// ---------------------------------------------------------------------------
// Citizens aboard, until the sim gives each one a place of its own (#987)

/** The levels citizens stand on: the three floors and the terrace, bottom first. */
export const LEVELS = [Z.f0, Z.f1, Z.f2, Z.f3] as const;
/** The two rows of each level's front two tiles that citizens stand on. */
export const ROWS = [6.4, 7.4] as const;
/** Clear of the drum's wall at the ends of a row. */
const END = 0.35;

/** The x a level's row runs between, inside the wall at a citizen's middle. */
export function rowSpan(level: number, row: number): [number, number] {
  const z = (LEVELS[level] as number) + 1;
  const y = ROWS[row] as number;
  // The terrace is bounded by its rail on the rim walk.
  const r = level === 3 ? rOut(Z.rim) - 0.25 : rIn(z);
  const dy = y - CY;
  const half = Math.sqrt(Math.max(0, r * r - dy * dy)) - END;
  return [CX - half, CX + half];
}

/** The old deck's rows a level takes: the deck's 8 rows two to a level, north rows the highest. */
export const levelOfRow = (ry: number): number => 3 - Math.max(0, Math.min(3, Math.floor(ry / 2)));

/**
 * Where a citizen the sim stands on the old deck or ramp is drawn on the Sitter, in hull tiles
 * (the Sitter at the first city's place; add `shiftOf` for the second), or null for one not
 * aboard. `x`, `y` are its drawn place in hull tiles and `z` its height off the ground as the
 * old deck had it.
 *
 * On the deck, its row picks a level and one of that level's two rows, and its column a place
 * across the level, half a tile a column: so a floor tile takes at most two deck tiles. On the
 * ramp, it walks the panel and gangway on the east or west, or the gangway from the cut on the
 * south, from the door at the ramp's top to the ground at its foot.
 */
export function aboardSpot(
  size: CitySize,
  side: Edge | null,
  x: number,
  y: number,
  z: number,
): [number, number, number] | null {
  if (z <= 0.01) return null;
  const [W, H] = CITIES[size].hull;
  const sx = shiftOf(size);
  if (x >= 0 && x <= W && y >= 0 && y <= H) {
    const ry = Math.max(0, Math.min(H - 1e-6, y));
    const level = levelOfRow(ry);
    const within = ry - 2 * Math.floor(ry / 2);
    const row = within < 1 ? 0 : 1;
    // Where in its deck row it stands carries over, a quarter tile either way of the row.
    const ya = (ROWS[row] as number) + (within - row - 0.5) * 0.5;
    const [xa, xb] = rowSpan(level, row);
    const k = Math.max(0, Math.min(1, x / W));
    return [sx + xa + (xb - xa) * k, ya, LEVELS[level] as number];
  }
  if (side === "east" || side === "west") {
    const along = side === "east" ? x - W : -x;
    if (along < 0 || along > 2.2) return null;
    const t = Math.max(0, Math.min(1, along / 2));
    const path = rampPath(side, size);
    const [px, py, pz] = pathAt(path, t);
    const across = y - (H >> 1) - 0.5;
    return [sx + px, py + across * 0.8, pz];
  }
  if (side === "south") {
    const along = y - H;
    if (along < 0 || along > 2.2) return null;
    const t = Math.max(0, Math.min(1, along / 2));
    const cx = (W >> 1) + 0.5;
    return [sx + CX + (x - cx), CUT + along, Z.f0 * (1 - t)];
  }
  return null;
}

/**
 * The level, floor or terrace, that a citizen drawn aboard at (x, y), at height `z` parked,
 * stands on (`aboardSpot`), in hull tiles, or null for one off the floors, on the ramp. The
 * height is matched to the nearest level, since in transit the lift it was drawn with can be a
 * fraction of a tick off the frame's.
 */
export function aboardLevel(size: CitySize, x: number, y: number, z: number): number | null {
  let level = 0;
  for (let i = 1; i < LEVELS.length; i++) {
    if (Math.abs((LEVELS[i] as number) - z) < Math.abs((LEVELS[level] as number) - z)) level = i;
  }
  if (Math.abs((LEVELS[level] as number) - z) > 0.5) return null;
  const row = y < ((ROWS[0] as number) + (ROWS[1] as number)) / 2 ? 0 : 1;
  if (Math.abs(y - (ROWS[row] as number)) > 0.3) return null;
  const sx = shiftOf(size);
  const [a, b] = rowSpan(level, row);
  if (x < a + sx - 0.5 || x > b + sx + 0.5) return null;
  return level;
}

/**
 * Across the screen, `x − SHEAR·y` in hull tiles, the span a level's citizens are packed in:
 * where both its rows run inside the walls, so a citizen kept in it at its own row's depth is
 * inside its row. The two rows are a tile apart in depth, so their figures overlap on screen and
 * are drawn apart as one line.
 */
export function levelSpan(size: CitySize, level: number): [number, number] {
  const sx = shiftOf(size);
  const across = [0, 1].map((row) => {
    const [a, b] = rowSpan(level, row);
    const lean = SHEAR * (ROWS[row] as number);
    return [a + sx - lean, b + sx - lean] as const;
  });
  const [r0, r1] = across as [readonly [number, number], readonly [number, number]];
  return [Math.max(r0[0], r1[0]), Math.min(r0[1], r1[1])];
}

/**
 * The citizens of one row drawn apart within it: `xs` where each would stand, in any order, kept
 * at least `gap` apart and inside `span`. Each is pushed east of the one west of it where they
 * are closer than the gap, then the row is pushed back west inside the span. A row too full for
 * the gap shares its length out evenly. Returned in the order given.
 */
export function packRow(
  xs: readonly number[],
  span: readonly [number, number],
  gap: number,
): number[] {
  const n = xs.length;
  if (!n) return [];
  const [a, b] = span;
  const g = n > 1 ? Math.min(gap, (b - a) / (n - 1)) : 0;
  const order = xs.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const at = order.map(([x]) => Math.max(a, Math.min(b, x)));
  // West to east, each at least a gap past the one before; then east to west, back inside.
  for (let i = 1; i < n; i++) at[i] = Math.max(at[i] as number, (at[i - 1] as number) + g);
  at[n - 1] = Math.min(at[n - 1] as number, b);
  for (let i = n - 2; i >= 0; i--) at[i] = Math.min(at[i] as number, (at[i + 1] as number) - g);
  const out = new Array<number>(n);
  for (const [k, [, i]] of order.entries()) out[i] = at[k] as number;
  return out;
}

/** The ramp's door on the east or west: its angles from due south, round the bottom floor's wall. */
export function doorOf(side: Edge | null): readonly [number, number] | null {
  if (side === "east") return [62 * DEG, 89 * DEG];
  if (side === "west") return [TAU - 89 * DEG, TAU - 62 * DEG];
  return null;
}
export const DOOR_TOP = 3.0;

/**
 * The way from the door down the panel and along the gangway to the foot of the sim's ramp, on
 * the east or west, in hull tiles of the first city: points from the door's sill to the ground.
 */
export function rampPath(side: "east" | "west", size: CitySize = 1): P3[] {
  const door = doorOf(side) as readonly [number, number];
  const am = (door[0] + door[1]) / 2;
  const r0 = rOut(Z.f0) + 0.05;
  const [dx, dy] = onRing(am, r0);
  const [fx, fy] = onRing(am, r0 + PANEL);
  const s = side === "east" ? 1 : -1;
  // The sim's ramp: two tiles past the hull's end, over its middle rows.
  const [W, H] = CITIES[size].hull;
  const end = (side === "east" ? W + 2 : -2) - shiftOf(size);
  const ym = H / 2 + 0.5;
  return [
    [dx, dy, Z.f0],
    [fx, fy, GANGWAY_Z],
    [fx + s * 1.2, (fy + ym) / 2, GANGWAY_Z],
    [end - s * 0.4, ym, 0.05],
  ];
}
/** The panel's length out from its hinge, and the gangway's deck height at its foot. */
export const PANEL = DOOR_TOP - Z.f0;
export const GANGWAY_Z = 0.3;

/** The point a share `t` along a path of straight runs, by length. */
export function pathAt(path: readonly P3[], t: number): [number, number, number] {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as P3;
    const b = path[i] as P3;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    lens.push(l);
    total += l;
  }
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < path.length; i++) {
    const l = lens[i - 1] as number;
    const a = path[i - 1] as P3;
    const b = path[i] as P3;
    if (d <= l || i === path.length - 1) {
      const k = l > 0 ? Math.min(1, d / l) : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
    d -= l;
  }
  const last = path[path.length - 1] as P3;
  return [last[0], last[1], last[2]];
}
