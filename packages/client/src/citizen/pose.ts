// The citizen's poses, written once in the body's own frame (x right, y
// forward, z up, sole to crown 250 units), and the skeleton each one solves
// to. A facing turns the solved skeleton about the vertical; nothing is
// flipped, so the right hand is the guard hand and the scabbard is on the left
// hip whichever way the citizen faces.

import type { Duty, WorkSite } from "@idlin/sim";
import {
  add,
  type Basis,
  cross,
  dir,
  len,
  mul,
  norm,
  rad,
  reach,
  sub,
  turned,
  type V,
  WORLD,
  at as within,
} from "./vec.ts";

/** The eight facings, in the order the sheet shows them, as world headings (x east, y north). */
export const FACINGS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Facing = (typeof FACINGS)[number];

const HEADING: Readonly<Record<Facing, readonly [number, number]>> = {
  N: [0, 1],
  NE: [Math.SQRT1_2, Math.SQRT1_2],
  E: [1, 0],
  SE: [Math.SQRT1_2, -Math.SQRT1_2],
  S: [0, -1],
  SW: [-Math.SQRT1_2, -Math.SQRT1_2],
  W: [-1, 0],
  NW: [-Math.SQRT1_2, Math.SQRT1_2],
};

/** The body's frame on the ground for a facing. */
export function facingBasis(facing: Facing): Basis {
  const [fx, fy] = HEADING[facing];
  return { o: [0, 0, 0], x: [fy, -fx, 0], y: [fx, fy, 0], z: [0, 0, 1] };
}

/** Poses drawn in all eight facings. */
export const POSES = [
  "stand",
  "walk-l-contact",
  "walk-l-down",
  "walk-l-passing",
  "walk-l-up",
  "walk-r-contact",
  "walk-r-down",
  "walk-r-passing",
  "walk-r-up",
  "windup",
  "contact",
  "recovery",
  "carry-stand",
  "carry-l-contact",
  "carry-l-down",
  "carry-l-passing",
  "carry-l-up",
  "carry-r-contact",
  "carry-r-down",
  "carry-r-passing",
  "carry-r-up",
] as const;
/** Work poses, drawn in E and W only. */
export const WORK_POSES = ["wheel", "traverse", "lever"] as const;
export const WORK_FACINGS = ["E", "W"] as const;

/**
 * A struck citizen, a downed one and the one helping it up (#758), each also with the haul's
 * bundle on the back. `hit` is drawn in all eight facings. The lying drawings are on the
 * diagonals, where a body on the ground is longest on screen, and a lying frame's facing is
 * where its crown points. `kneel`, the aid, is in the four directions a helper can come from.
 */
export const HURT_POSES = [
  "hit",
  "fall",
  "down",
  "rise",
  "kneel",
  "carry-hit",
  "carry-fall",
  "carry-down",
  "carry-rise",
  "carry-kneel",
] as const;
export const DIAGONALS = ["NE", "SE", "SW", "NW"] as const;
export const GRID = ["N", "E", "S", "W"] as const;

/**
 * Gathering and the pickup (#772), each also with the haul's bundle on the back. The sim's one
 * gather action, `work`, is drawn by the kind of site: two drawings a kind, in the four
 * directions a worker can stand from its site. `take` is `pick_up`, in all eight facings.
 */
export const GATHER_POSES = [
  "seam-a",
  "seam-b",
  "pile-a",
  "pile-b",
  "chest-a",
  "chest-b",
  "take",
  "carry-seam-a",
  "carry-seam-b",
  "carry-pile-a",
  "carry-pile-b",
  "carry-chest-a",
  "carry-chest-b",
  "carry-take",
] as const;

/**
 * The other nine deck posts (#771), drawn in E and W like `wheel`, `traverse` and `lever`. A post
 * with a stroke in it has two drawings, `-a` and `-b`, that alternate on the ticks its citizen
 * works it; `hold`, `chart` and `lookout` have one.
 */
export const DUTY_POSES = [
  "engine-a",
  "engine-b",
  "forge-a",
  "forge-b",
  "bellows-a",
  "bellows-b",
  "bench-a",
  "bench-b",
  "crane-a",
  "crane-b",
  "hold",
  "galley-a",
  "galley-b",
  "chart",
  "lookout",
] as const;

export type HurtPose = (typeof HURT_POSES)[number];
export type GatherPose = (typeof GATHER_POSES)[number];
export type DutyPose = (typeof DUTY_POSES)[number];
export type Pose =
  | (typeof POSES)[number]
  | (typeof WORK_POSES)[number]
  | HurtPose
  | GatherPose
  | DutyPose;

/**
 * The drawings of each duty in the sim's `DUTIES`, seat by seat: a gun's two seats are `traverse`
 * and `lever`, and every other post has one seat, with its stroke's drawings in order.
 */
export const DUTY_DRAWINGS: Readonly<Record<Duty, readonly (readonly Pose[])[]>> = {
  aft_gun: [["traverse"], ["lever"]],
  engine: [["engine-a", "engine-b"]],
  forge: [["forge-a", "forge-b"]],
  bellows: [["bellows-a", "bellows-b"]],
  bench: [["bench-a", "bench-b"]],
  crane: [["crane-a", "crane-b"]],
  hold: [["hold"]],
  galley: [["galley-a", "galley-b"]],
  chart: [["chart"]],
  wheel: [["wheel"]],
  fore_gun: [["traverse"], ["lever"]],
  lookout: [["lookout"]],
};

export const isDuty = (pose: string): pose is DutyPose =>
  (DUTY_POSES as readonly string[]).includes(pose);

/** The two drawings of `work` at each kind of site, without the bundle. */
export const SITE_DRAWINGS: Readonly<Record<WorkSite["kind"], readonly [GatherPose, GatherPose]>> =
  {
    seam: ["seam-a", "seam-b"],
    pile: ["pile-a", "pile-b"],
    chest: ["chest-a", "chest-b"],
  };
/** The drawing of `pick_up`, without the bundle. */
export const PICKUP: GatherPose = "take";

export const WALK = POSES.filter((p) => p.startsWith("walk-"));
export const CARRY = POSES.filter((p) => p.startsWith("carry-"));

const isGather = (pose: string): boolean => (GATHER_POSES as readonly string[]).includes(pose);

/** The facings a pose is drawn in. */
export function facingsOf(pose: Pose): readonly Facing[] {
  if ((WORK_POSES as readonly string[]).includes(pose) || isDuty(pose)) return WORK_FACINGS;
  const bare = pose.replace(/^carry-/, "");
  if (bare === "fall" || bare === "down" || bare === "rise") return DIAGONALS;
  if (bare === "kneel") return GRID;
  if (isGather(pose) && bare !== "take") return GRID;
  return FACINGS;
}

/** Every frame the sheet holds, as [pose, facing]. */
export function allFrames(): [Pose, Facing][] {
  const out: [Pose, Facing][] = [];
  for (const pose of [
    ...POSES,
    ...WORK_POSES,
    ...HURT_POSES,
    ...GATHER_POSES,
    ...DUTY_POSES,
  ] as Pose[])
    for (const facing of facingsOf(pose)) out.push([pose, facing]);
  return out;
}

// Measurements, in units of a 250-unit standing figure.
export const TALL = 250;
export const THIGH = 57;
export const SHIN = 47;
export const ANKLE_UP = 13;
export const UPPER_ARM = 46;
export const FOREARM = 40;
/** From the wrist to the middle of the fist. */
export const FIST_OUT = 10;
export const HIP_APART = 13;
export const SHOULDER_APART = 40;
/** Blade from guard to tip, the same in every frame. */
export const BLADE_LONG = 135;
/** Guard to pommel's end: two fists and a pommel. */
export const HILT_LONG = 42;
/** Where the fists sit on the hilt, from the guard. */
const GUARD_FIST = 7;
const POMMEL_FIST = 24;
/** The boot: the heel and the toe from the ankle, along the foot. */
export const HEEL_BACK = 11;
export const TOE_OUT = 25;

/** The waist (the rib cage's origin) above the hip joints, and the neck above the waist. */
const WAIST_UP = 22;
export const SHOULDER_UP = 54;
export const NECK_UP = 62;

type Side = "L" | "R";

interface FootSpec {
  /** Where the foot meets the ground: the ankle's spot for flat, else the heel or the toe. */
  readonly at: readonly [number, number];
  readonly yaw?: number;
  /** Degrees, toe up positive. */
  readonly pitch?: number;
  readonly pivot?: "flat" | "heel" | "toe";
  /** Off the ground, at the pivot. */
  readonly lift?: number;
  /** Which way the knee bends, where the foot's own forward would send it the wrong way. */
  readonly knee?: V;
}

type BladeSpec =
  | { readonly kind: "sheathed" }
  /** In the right hand alone: the guard's place and the blade's direction. */
  | { readonly kind: "right"; readonly guard: V; readonly toward: V; readonly flat?: V }
  /** In both hands, right at the guard and left toward the pommel. */
  | { readonly kind: "both"; readonly guard: V; readonly toward: V; readonly flat?: V }
  /** Dropped: lying flat on the ground, in no hand and out of the scabbard. */
  | { readonly kind: "ground"; readonly guard: V; readonly toward: V };

interface PoseSpec {
  readonly pelvis?: {
    readonly x?: number;
    readonly y?: number;
    /** The hips' height, for a body off its feet; otherwise as high as the planted legs allow. */
    readonly z?: number;
    readonly drop?: number;
    readonly yaw?: number;
    readonly pitch?: number;
    readonly roll?: number;
  };
  readonly chest?: { readonly yaw?: number; readonly pitch?: number; readonly roll?: number };
  /** The head's turn from the chest; by default it undoes the chest's turn, so it looks ahead. */
  readonly head?: { readonly yaw?: number; readonly pitch?: number };
  readonly feet: Readonly<Record<Side, FootSpec>>;
  /** Hands not on the blade: where the fist is and which way the elbow points. */
  readonly hands: Partial<Readonly<Record<Side, { readonly at: V; readonly elbow: V }>>>;
  /** Elbow directions for hands on the blade. */
  readonly elbows?: Partial<Readonly<Record<Side, V>>>;
  readonly blade: BladeSpec;
  readonly carry?: boolean;
  /** Hands held open, flat, rather than as fists. */
  readonly open?: readonly Side[];
  /** A stand-in for the fixture a work pose holds, from one end to the other. */
  readonly bar?: readonly [V, V];
  /** The tool a gather pose works with; hands not given are put on its grips (gripsOf). */
  readonly tool?: Tool;
  /** What the left hand holds while the right holds the tool: the forge's piece on the anvil. */
  readonly piece?: Tool;
  /** A duty drawing's work anchor (Frame.work), the same in both drawings of a pair. */
  readonly anchor?: V;
  /**
   * The right hand, its elbow and the blade's guard are given as in `stand` and keep that place
   * on the chest, so a pose that bends forward carries the shouldered blade or the hand on the
   * strap with it. Not combined with `upper` or `pivot`.
   */
  readonly shouldered?: boolean;
  /**
   * Turns the hips and everything above them, the blade and hands included, by this many
   * degrees over feet that stay put.
   */
  readonly upper?: number;
  /**
   * Turns the whole body, feet included, by `by` degrees about a spot on the ground, after any
   * `upper` turn. The head keeps its turn from the chest.
   */
  readonly pivot?: { readonly by: number; readonly about: readonly [number, number] };
  /** Which way the scabbard runs from the throat, where the pose sets it rather than the belt. */
  readonly scabbard?: V;
  /** Changes to the pose for single facings, where the same body would hide what must read. */
  readonly views?: Partial<Readonly<Record<Facing, Partial<PoseSpec>>>>;
}

/** A foot as solved: its frame at the ankle (sole 13 below), and the side. */
export interface Foot {
  readonly side: Side;
  readonly ankle: V;
  readonly frame: Basis;
}

export interface Limb {
  readonly side: Side;
  readonly root: V;
  readonly joint: V;
  readonly end: V;
}

/** Everything a figure is drawn over, in the body's frame or, after `turn`, the world's. */
export interface Skeleton {
  readonly pelvis: Basis;
  readonly chest: Basis;
  readonly head: Basis;
  readonly legs: readonly [Limb, Limb];
  readonly arms: readonly [Limb, Limb];
  /** The middle of each fist and the forearm's direction into it. */
  readonly fists: readonly [Fist, Fist];
  readonly feet: readonly [Foot, Foot];
  readonly blade: {
    readonly guard: V;
    readonly toward: V;
    readonly flat: V;
    readonly held: boolean;
    /** Lying on the ground, out of the scabbard. */
    readonly loose: boolean;
  };
  /** A hurt pose's scabbard hangs from the belt rather than the tipped hips (scabbardOf). */
  readonly belted: boolean;
  /** Which way the scabbard runs, where the pose sets it. */
  readonly hang: V | null;
  readonly carry: boolean;
  readonly open: readonly Side[];
  readonly bar: readonly [V, V] | null;
  readonly tool: Tool | null;
  readonly piece: Tool | null;
  readonly anchor: V | null;
}

/**
 * A tool in a gather pose. `at` is the butt of the pick's haft, the pry bar's end in the hands,
 * or the middle of the scrap plate; `toward` runs along the haft or bar to the working end, or
 * across the plate from the left hand to the right; `up` is the side the pick's point is on, or
 * the plate's top edge.
 */
export interface Tool {
  readonly kind: "pick" | "bar" | "scrap" | DutyTool;
  readonly at: V;
  readonly toward: V;
  readonly up: V;
}

/** The pick: haft from butt to head, and the head's half-width from the haft to the point. */
export const HAFT_LONG = 85;
export const PICK_HALF = 23;
export const BAR_LONG = 120;
/** The scrap plate: across, and from its bottom edge to its top. */
export const SCRAP_WIDE = 40;
export const SCRAP_TALL = 22;
/** Where the fists sit on the haft or bar, from the butt: left, then right. */
const PICK_GRIP: readonly [number, number] = [10, 34];
const BAR_GRIP: readonly [number, number] = [4, 14];

/** The pick from where the right fist holds it, the haft's direction and a hint for the point. */
function pick(right: V, toward: V, point: V): Tool {
  const u = norm(toward);
  return {
    kind: "pick",
    at: sub(right, mul(u, PICK_GRIP[1])),
    toward: u,
    up: norm(sub(point, mul(u, dotV(point, u)))),
  };
}

/** The pry bar from its end and its direction toward the tip. */
const prybar = (end: V, toward: V): Tool => ({
  kind: "bar",
  at: end,
  toward: norm(toward),
  up: [0, 0, 1],
});

/**
 * The duty posts' tools (#771). `at` is the rod's butt, the hammer's or the ladle's end in the
 * hand, the file's handle end, the piece's middle, or the bundle's base; `toward` runs along it to
 * the working end, or across the piece or the bundle from left to right; `up` is the side the
 * rod's hook bends to, the hammer's striking face, the ladle bowl's open side, or straight up for
 * the bundle.
 */
export type DutyTool = "rod" | "hammer" | "file" | "ladle" | "piece" | "load";

export const ROD_LONG = 190;
export const ROD_HOOK = 14;
export const HAMMER_HAFT = 55;
/** The hammer's head: from face to face, and across. */
export const HAMMER_HEAD = 22;
export const HAMMER_THICK = 12;
export const FILE_LONG = 45;
export const FILE_HANDLE = 13;
export const LADLE_LONG = 70;
export const PIECE_LONG = 40;
/** The bundle standing on the deck: front to back, and its height. */
export const LOAD_DEEP = 28;
export const LOAD_TALL = 65;
/** Where a hand closes on a duty tool, from `at` along `toward`: left, then right. */
const DUTY_GRIP: Readonly<Record<Exclude<DutyTool, "load" | "piece">, readonly [number, number]>> =
  {
    rod: [32, 6],
    hammer: [22, 8],
    file: [14, 6],
    ladle: [16, 6],
  };

/** The hammer's head, where the haft passes through it. */
export const hammerHead = (t: Tool): V => add(t.at, mul(t.toward, HAMMER_HAFT - HAMMER_THICK / 2));

/** Where the left and the right fist hold a tool. */
export function gripsOf(t: Tool): Readonly<Record<Side, V>> {
  if (t.kind === "load") {
    // On the top edge of the face toward the worker, a shoulder's width apart, so from the side
    // the hands leave the bundle's flank in sight.
    const near = mul(norm(cross(t.up, t.toward)), -(LOAD_DEEP / 2 + 6));
    const side = mul(t.toward, 14);
    const up = mul(t.up, LOAD_TALL - 8);
    return { L: add(add(t.at, near), sub(up, side)), R: add(add(t.at, near), add(up, side)) };
  }
  if (t.kind === "piece") {
    // The left hand on the end that hangs off the anvil.
    const end = mul(t.toward, PIECE_LONG / 2 - 5);
    return { L: sub(t.at, end), R: add(t.at, end) };
  }
  if (t.kind in DUTY_GRIP) {
    const [l, r] = DUTY_GRIP[t.kind as keyof typeof DUTY_GRIP];
    return { L: add(t.at, mul(t.toward, l)), R: add(t.at, mul(t.toward, r)) };
  }
  if (t.kind === "scrap") {
    // At its top corners, so the plate hangs below the fists and its face shows under them.
    const half = SCRAP_WIDE / 2 - 5;
    const top = mul(norm(t.up), SCRAP_TALL / 2);
    return {
      L: add(sub(t.at, mul(t.toward, half)), top),
      R: add(add(t.at, mul(t.toward, half)), top),
    };
  }
  const [l, r] = t.kind === "pick" ? PICK_GRIP : BAR_GRIP;
  return { L: add(t.at, mul(t.toward, l)), R: add(t.at, mul(t.toward, r)) };
}

/** The pick's head at the top of the haft. */
export const pickHead = (t: Tool): V => add(t.at, mul(t.toward, HAFT_LONG - 2));

/** The tool's working end: the pick's point or the bar's tip; the plate has none. */
export function toolEnd(t: Tool): V | null {
  if (t.kind === "pick") return add(pickHead(t), mul(t.up, PICK_HALF));
  if (t.kind === "bar") return add(t.at, mul(t.toward, BAR_LONG));
  if (t.kind === "rod") return add(t.at, mul(t.toward, ROD_LONG));
  if (t.kind === "hammer") return add(hammerHead(t), mul(t.up, HAMMER_HEAD / 2));
  if (t.kind === "file") return add(t.at, mul(t.toward, FILE_LONG));
  if (t.kind === "ladle") return add(t.at, mul(t.toward, LADLE_LONG));
  return null;
}

export interface Fist {
  readonly side: Side;
  readonly at: V;
  readonly toward: V;
}

/** The foot's frame for a spec: yaw about the ankle, pitch about the heel or the toe. */
function footFrame(spec: FootSpec): Basis {
  const flat = turned(WORLD, [0, 0, 0], spec.yaw ?? 0);
  const tilted = turned(flat, [0, 0, 0], 0, -(spec.pitch ?? 0));
  const pivot = spec.pivot ?? "flat";
  const lift = spec.lift ?? 0;
  const ground: V = [spec.at[0], spec.at[1], lift];
  // The point of the sole that stays on the ground, in the foot's frame.
  const local: V =
    pivot === "heel"
      ? [0, -HEEL_BACK + 3, -ANKLE_UP]
      : pivot === "toe"
        ? [0, TOE_OUT - 4, -ANKLE_UP]
        : [0, 0, -ANKLE_UP];
  const ankle = sub(ground, dir(tilted, local));
  return { ...tilted, o: ankle };
}

const hipOf = (pelvis: Basis, side: Side): V =>
  within(pelvis, [side === "L" ? -HIP_APART : HIP_APART, 0, 0]);

const turnTool = (t: Tool, P: (v: V) => V, D: (v: V) => V): Tool => ({
  ...t,
  at: P(t.at),
  toward: D(t.toward),
  up: D(t.up),
});

/** Applies a spec's `upper` turn to the hips and everything they carry, leaving the feet. */
function turnUpper(spec: PoseSpec): PoseSpec {
  const deg = spec.upper ?? 0;
  if (deg === 0) return spec;
  const p = spec.pelvis ?? {};
  const [cx, cy] = [p.x ?? 0, p.y ?? 0];
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  const D = (v: V): V => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  const P = (v: V): V => {
    const [x, y] = [v[0] - cx, v[1] - cy];
    return [cx + x * c - y * s, cy + x * s + y * c, v[2]];
  };
  const b = spec.blade;
  const hands: Partial<Record<Side, { at: V; elbow: V }>> = {};
  for (const side of ["L", "R"] as const) {
    const h = spec.hands[side];
    if (h) hands[side] = { at: P(h.at), elbow: D(h.elbow) };
  }
  const elbows: Partial<Record<Side, V>> = {};
  for (const side of ["L", "R"] as const) {
    const e = spec.elbows?.[side];
    if (e) elbows[side] = D(e);
  }
  return {
    ...spec,
    pelvis: { ...p, yaw: (p.yaw ?? 0) + deg },
    hands,
    elbows,
    ...(spec.scabbard ? { scabbard: D(spec.scabbard) } : {}),
    ...(spec.tool ? { tool: turnTool(spec.tool, P, D) } : {}),
    ...(spec.piece ? { piece: turnTool(spec.piece, P, D) } : {}),
    ...(spec.anchor ? { anchor: P(spec.anchor) } : {}),
    blade:
      b.kind === "sheathed"
        ? b
        : b.kind === "ground"
          ? { ...b, guard: P(b.guard), toward: D(b.toward) }
          : {
              ...b,
              guard: P(b.guard),
              toward: D(b.toward),
              ...(b.flat ? { flat: D(b.flat) } : {}),
            },
  };
}

/** Applies a spec's `pivot`: the whole body, feet and all, turned about a spot on the ground. */
function turnWhole(spec: PoseSpec): PoseSpec {
  if (!spec.pivot) return spec;
  const { by, about } = spec.pivot;
  const c = Math.cos(rad(by));
  const s = Math.sin(rad(by));
  const D = (v: V): V => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  const P = (v: V): V => {
    const [x, y] = [v[0] - about[0], v[1] - about[1]];
    return [about[0] + x * c - y * s, about[1] + x * s + y * c, v[2]];
  };
  const p = spec.pelvis ?? {};
  const ch = spec.chest ?? {};
  const [px, py] = P([p.x ?? 0, p.y ?? 0, 0]);
  const foot = (f: FootSpec): FootSpec => {
    const [x, y] = P([f.at[0], f.at[1], 0]);
    return { ...f, at: [x, y], yaw: (f.yaw ?? 0) + by, ...(f.knee ? { knee: D(f.knee) } : {}) };
  };
  const hands: Partial<Record<Side, { at: V; elbow: V }>> = {};
  const elbows: Partial<Record<Side, V>> = {};
  for (const side of ["L", "R"] as const) {
    const h = spec.hands[side];
    if (h) hands[side] = { at: P(h.at), elbow: D(h.elbow) };
    const e = spec.elbows?.[side];
    if (e) elbows[side] = D(e);
  }
  const b = spec.blade;
  return {
    ...spec,
    pelvis: { ...p, x: px, y: py, yaw: (p.yaw ?? 0) + by },
    // The head's default turn faces it along the body's own forward, so it is fixed here first.
    head: { ...spec.head, yaw: spec.head?.yaw ?? -((ch.yaw ?? 0) + (p.yaw ?? 0)) },
    feet: { L: foot(spec.feet.L), R: foot(spec.feet.R) },
    hands,
    elbows,
    ...(spec.scabbard ? { scabbard: D(spec.scabbard) } : {}),
    ...(spec.bar ? { bar: [P(spec.bar[0]), P(spec.bar[1])] as const } : {}),
    ...(spec.tool ? { tool: turnTool(spec.tool, P, D) } : {}),
    ...(spec.piece ? { piece: turnTool(spec.piece, P, D) } : {}),
    ...(spec.anchor ? { anchor: P(spec.anchor) } : {}),
    blade:
      b.kind === "sheathed"
        ? b
        : {
            ...b,
            guard: P(b.guard),
            toward: D(b.toward),
            ...("flat" in b && b.flat ? { flat: D(b.flat) } : {}),
          },
  };
}

/** Solves a pose to joints in the body's frame. */
export function skeletonOf(pose: Pose, facing?: Facing): Skeleton {
  const base = SPECS[pose];
  const spec = turnWhole(turnUpper({ ...base, ...(facing ? base.views?.[facing] : undefined) }));
  const feetFrames = { L: footFrame(spec.feet.L), R: footFrame(spec.feet.R) };
  const p = spec.pelvis ?? {};
  // The pelvis sits as high as the planted legs allow, with the knees a little soft, then drops.
  let z = 116;
  const place = (height: number): Basis =>
    turned(WORLD, [p.x ?? 0, p.y ?? 0, height], p.yaw ?? 0, p.pitch ?? 0, p.roll ?? 0);
  for (let i = 0; i < 4; i++) {
    const pelvis = place(z);
    for (const side of ["L", "R"] as const) {
      const ankle = feetFrames[side].o;
      const hip = hipOf(pelvis, side);
      const across = Math.hypot(hip[0] - ankle[0], hip[1] - ankle[1]);
      const longest = (THIGH + SHIN) * 0.985;
      const highest = ankle[2] + Math.sqrt(Math.max(0, longest * longest - across * across));
      if (hip[2] > highest) z -= hip[2] - highest;
    }
  }
  const pelvis = place(p.z ?? z - (p.drop ?? 0));
  const c = spec.chest ?? {};
  const chest = turned(
    pelvis,
    within(pelvis, [0, 0, WAIST_UP]),
    c.yaw ?? 0,
    c.pitch ?? 0,
    c.roll ?? 0,
  );
  const h = spec.head ?? {};
  const head = turned(
    chest,
    within(chest, [0, -2, NECK_UP - 4]),
    h.yaw ?? -((c.yaw ?? 0) + (p.yaw ?? 0)),
    h.pitch ?? -((c.pitch ?? 0) + (p.pitch ?? 0)) * 0.7,
  );

  const legs = (["L", "R"] as const).map((side): Limb => {
    const root = hipOf(pelvis, side);
    const ankle = feetFrames[side].o;
    // Knees bend forward along the foot, a little outward.
    const knee =
      spec.feet[side].knee ??
      add(feetFrames[side].y, mul(feetFrames[side].x, side === "L" ? -0.15 : 0.15));
    const { joint, end } = reach(root, ankle, THIGH, SHIN, knee);
    return { side, root, joint, end };
  }) as unknown as [Limb, Limb];
  const feet = (["L", "R"] as const).map((side, i): Foot => {
    const frame = feetFrames[side];
    const leg = legs[i] as Limb;
    return { side, ankle: leg.end, frame: { ...frame, o: leg.end } };
  }) as unknown as [Foot, Foot];

  // The blade, and the fists it puts on the hilt.
  // The gather poses bend at the hips as the hurt ones do, so their scabbard hangs from the belt.
  // So do the duty drawings (#771), which bend and crouch to their work.
  const hurt = (HURT_POSES as readonly string[]).includes(pose) || isGather(pose) || isDuty(pose);
  const hang = spec.scabbard ?? null;
  let blade: Skeleton["blade"];
  const fistAt: Partial<Record<Side, V>> = {};
  // A shouldered right side is moved from where `stand` has the chest to where this chest is.
  const fromStand = spec.shouldered ? standChest() : null;
  const onChest = (v: V): V => (fromStand ? within(chest, local(fromStand, v)) : v);
  const onChestDir = (d: V): V => (fromStand ? dir(chest, localDir(fromStand, d)) : d);
  const b0 = spec.blade;
  // The blade's guard goes with the chest; the blade keeps the slant it has in `stand`, so it
  // still stands up over the shoulder when the chest bends forward.
  const b: BladeSpec =
    fromStand && (b0.kind === "right" || b0.kind === "both")
      ? { ...b0, guard: onChest(b0.guard) }
      : b0;
  if (b.kind === "sheathed") {
    blade = {
      ...sheath(pelvis, hurt ? belted(pelvis) : pelvis, hang ?? undefined),
      held: false,
      loose: false,
    };
  } else if (b.kind === "ground") {
    // Flat on the ground: its width runs level across its length.
    const toward = norm(b.toward);
    blade = {
      guard: b.guard,
      toward,
      flat: norm([-toward[1], toward[0], 0]),
      held: false,
      loose: true,
    };
  } else {
    const toward = norm(b.toward);
    const flatHint = b.flat ?? [1, 0, 0];
    const flat = norm(sub(flatHint, mul(toward, dotV(flatHint, toward))));
    blade = { guard: b.guard, toward, flat, held: true, loose: false };
    fistAt.R = sub(b.guard, mul(toward, GUARD_FIST));
    if (b.kind === "both") fistAt.L = sub(b.guard, mul(toward, POMMEL_FIST));
  }
  const grips = spec.tool ? gripsOf(spec.tool) : null;
  const moved = (side: Side): boolean => fromStand !== null && side === "R";
  for (const side of ["L", "R"] as const) {
    const free = spec.hands[side];
    if (free) fistAt[side] = moved(side) ? onChest(free.at) : free.at;
    else if (grips) fistAt[side] = grips[side];
  }

  const arms = (["L", "R"] as const).map((side): Limb => {
    const root = within(chest, [
      side === "L" ? -SHOULDER_APART : SHOULDER_APART,
      -2,
      SHOULDER_UP - 6,
    ]);
    const fist = fistAt[side] ?? within(pelvis, [side === "L" ? -30 : 30, 0, 18]);
    const given = spec.hands[side]?.elbow ?? spec.elbows?.[side];
    const elbow =
      (given && moved(side) ? onChestDir(given) : given) ??
      ([side === "L" ? -0.6 : 0.6, -0.3, -1] as V);
    // The arm reaches for the wrist, which sits behind the fist's middle along the forearm.
    let wrist = fist;
    let solved = reach(root, wrist, UPPER_ARM, FOREARM, elbow);
    for (let i = 0; i < 3; i++) {
      const fore = norm(sub(fist, solved.joint));
      wrist = sub(fist, mul(fore, FIST_OUT));
      solved = reach(root, wrist, UPPER_ARM, FOREARM, elbow);
    }
    return { side, root, joint: solved.joint, end: solved.end };
  }) as unknown as [Limb, Limb];
  const fists = arms.map((arm): Fist => {
    const toward = norm(sub(arm.end, arm.joint));
    return { side: arm.side, at: add(arm.end, mul(toward, FIST_OUT)), toward };
  }) as unknown as [Fist, Fist];

  return {
    pelvis,
    chest,
    head,
    legs,
    arms,
    fists,
    feet,
    blade,
    belted: hurt,
    hang,
    carry: spec.carry ?? false,
    open: spec.open ?? [],
    bar: spec.bar ?? null,
    tool: spec.tool ?? null,
    piece: spec.piece ?? null,
    anchor: spec.anchor ?? null,
  };
}

const dotV = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A point, and a direction, in a frame's own coordinates. */
const local = (b: Basis, p: V): V => localDir(b, sub(p, b.o));
const localDir = (b: Basis, d: V): V => [dotV(d, b.x), dotV(d, b.y), dotV(d, b.z)];

let standChestCache: Basis | null = null;
/** The chest in `stand`, which a shouldered pose's right side is given against. */
function standChest(): Basis {
  standChestCache ??= skeletonOf("stand").chest;
  return standChestCache;
}

/** The scabbard from its throat to the end of its chape. */
export const SHEATH_LONG = BLADE_LONG + 6;
/** How far below level the scabbard hangs, in degrees, when the ground doesn't stop it. */
const SHEATH_DROP = 48;
/** The lowest the scabbard's tip goes: its own radius above the soles. */
const SHEATH_FLOOR = 3;

export interface Scabbard {
  readonly guard: V;
  readonly toward: V;
  readonly flat: V;
}

/**
 * The scabbard at the left hip: its throat and the direction it hangs, in the body's frame. It
 * hangs from `belt` straight back along the left thigh and a little in toward it, never splayed
 * out, so from the front it sits behind the leg; a pose may `set` another way for it to run.
 * Where that would put the tip below the soles, as in a crouch, it lies flatter with the tip on
 * the ground.
 */
export function sheath(pelvis: Basis, belt: Basis = pelvis, set?: V): Scabbard {
  const throat = within(pelvis, [-22, 6, 14]);
  const drop = rad(SHEATH_DROP);
  const from = belt;
  let hang = set ? norm(set) : norm(dir(from, [0.07, -Math.cos(drop), -Math.sin(drop)]));
  if (throat[2] + hang[2] * SHEATH_LONG < SHEATH_FLOOR) {
    const dz = Math.max(-1, (SHEATH_FLOOR - throat[2]) / SHEATH_LONG);
    const level = norm([hang[0], hang[1], 0]);
    const k = Math.sqrt(1 - dz * dz);
    hang = [level[0] * k, level[1] * k, dz];
  }
  // A sheathed blade's guard sits at the throat with the hilt out forward and up; its flat lies
  // against the thigh, so the guard runs fore and aft.
  // Lying on the ground it lies on its flat, so the guard runs level across it.
  const flat =
    pelvis.z[2] < Math.SQRT1_2
      ? norm([-hang[1], hang[0], 0])
      : norm(sub(dir(from, [0, 0, 1]), mul(hang, dotV(dir(from, [0, 0, 1]), hang))));
  return { guard: throat, toward: hang, flat };
}

/** A skeleton's scabbard, in the skeleton's own frame. */
export const scabbardOf = (s: Skeleton): Scabbard =>
  sheath(s.pelvis, s.belted ? belted(s.pelvis) : s.pelvis, s.hang ?? undefined);

/** The most the scabbard tips forward with the hips in the hurt poses: the crouch's angle. */
const BELT_TIP = 10;

/**
 * The frame the scabbard hangs from in the hurt poses: the pelvis tipped back about its own
 * right axis until it leans forward no more than the crouch does. The scabbard swings from the
 * belt, so in a fall or face down it stays back along the leg rather than swinging up with the
 * hips. Every other pose hangs it from the pelvis itself (skeletonOf).
 */
function belted(pelvis: Basis): Basis {
  const tip = (Math.asin(Math.max(-1, Math.min(1, -pelvis.y[2]))) * 180) / Math.PI;
  if (tip <= BELT_TIP) return pelvis;
  const back = rad(tip - BELT_TIP);
  const [c, s] = [Math.cos(back), Math.sin(back)];
  return {
    ...pelvis,
    y: add(mul(pelvis.y, c), mul(pelvis.z, s)),
    z: sub(mul(pelvis.z, c), mul(pelvis.y, s)),
  };
}

/** A skeleton turned to a facing, every point and axis in world coordinates. */
export function turn(s: Skeleton, facing: Facing): Skeleton {
  const f = facingBasis(facing);
  const P = (v: V): V => within(f, v);
  const D = (v: V): V => dir(f, v);
  const B = (b: Basis): Basis => ({ o: P(b.o), x: D(b.x), y: D(b.y), z: D(b.z) });
  const L = (l: Limb): Limb => ({ ...l, root: P(l.root), joint: P(l.joint), end: P(l.end) });
  return {
    pelvis: B(s.pelvis),
    chest: B(s.chest),
    head: B(s.head),
    legs: [L(s.legs[0]), L(s.legs[1])],
    arms: [L(s.arms[0]), L(s.arms[1])],
    fists: [
      { ...s.fists[0], at: P(s.fists[0].at), toward: D(s.fists[0].toward) },
      { ...s.fists[1], at: P(s.fists[1].at), toward: D(s.fists[1].toward) },
    ],
    feet: [
      { ...s.feet[0], ankle: P(s.feet[0].ankle), frame: B(s.feet[0].frame) },
      { ...s.feet[1], ankle: P(s.feet[1].ankle), frame: B(s.feet[1].frame) },
    ],
    blade: {
      ...s.blade,
      guard: P(s.blade.guard),
      toward: D(s.blade.toward),
      flat: D(s.blade.flat),
    },
    belted: s.belted,
    hang: s.hang ? D(s.hang) : null,
    carry: s.carry,
    open: s.open,
    bar: s.bar ? [P(s.bar[0]), P(s.bar[1])] : null,
    tool: s.tool ? turnTool(s.tool, P, D) : null,
    piece: s.piece ? turnTool(s.piece, P, D) : null,
    anchor: s.anchor ? P(s.anchor) : null,
  };
}

/** The blade's tip, from where its guard is. */
export const bladeTip = (s: Skeleton): V => add(s.blade.guard, mul(s.blade.toward, BLADE_LONG));

/** The distance between two points, for tests. */
export const apart = (a: V, b: V): number => len(sub(a, b));

// The poses. Hands that hold nothing sit at the belt or swing; the right
// hand carries the blade on the right shoulder unless it is striking.

/** The blade shouldered: in the right hand, point up, resting back on the right pauldron. */
const SHOULDERED: BladeSpec = {
  kind: "right",
  guard: [27, 22, 152],
  toward: [0.4, -0.42, 0.8],
  flat: [1, 0, 0],
};
const SHOULDER_ELBOW: V = [0.7, 0.2, -1];
const BELT_HAND = { at: [-27, 12, 134] as V, elbow: [-1, -0.6, -0.2] as V };
/** The right hand on the bundle's strap at the right shoulder. */
const STRAP_HAND = { at: [22, 17, 180] as V, elbow: [0.5, 0.2, -1] as V };

/**
 * One drawing of the walk. `lead` is the foot stepping forward; `beat` is contact, down,
 * passing or up. The left arm swings against the legs; the right shoulders the blade or holds
 * the strap.
 */
function walkSpec(lead: Side, beat: number, carry: boolean): PoseSpec {
  const back: Side = lead === "L" ? "R" : "L";
  const x = (side: Side): number => (side === "L" ? -11 : 11);
  const toe = (side: Side): number => (side === "L" ? 6 : -6);
  // Feet move back under the body through the step, as the body moves on over them.
  const pair: [FootSpec, FootSpec] = (
    [
      [
        { at: [x(lead), 30], pitch: 16, pivot: "heel" },
        { at: [x(back), -32], pitch: -24, pivot: "toe" },
      ],
      [{ at: [x(lead), 15] }, { at: [x(back), -22], pitch: -34, pivot: "toe", lift: 7 }],
      [{ at: [x(lead), -2] }, { at: [x(back), 4], pitch: -8, lift: 20 }],
      [
        { at: [x(lead), -2], pitch: -14, pivot: "toe" },
        { at: [x(back), 24], pitch: 6, lift: 9 },
      ],
    ] as const
  )[beat] as [FootSpec, FootSpec];
  const leadFoot: FootSpec = { ...pair[0], yaw: toe(lead) };
  const backFoot: FootSpec = { ...pair[1], yaw: toe(back) };
  const feet: Record<Side, FootSpec> =
    lead === "L" ? { L: leadFoot, R: backFoot } : { L: backFoot, R: leadFoot };
  // The left arm is back when the left foot leads, forward when the right does.
  const swing = [lead === "L" ? -1 : 1, lead === "L" ? -0.6 : 0.6, 0, lead === "L" ? 0.5 : -0.5][
    beat
  ] as number;
  const left = {
    at: [-30 + Math.abs(swing) * 2, 6 + swing * 30, 102 + Math.abs(swing) * 8] as V,
    elbow: [-0.5, -1, -0.4] as V,
  };
  const twist = lead === "L" ? 6 : -6;
  return {
    pelvis: { drop: [2, 7, 0, -1][beat] as number, pitch: 3, yaw: -twist * 0.6 },
    chest: { pitch: 6, yaw: twist },
    feet: feet as Record<Side, FootSpec>,
    hands: carry ? { L: left, R: STRAP_HAND } : { L: left },
    elbows: { R: SHOULDER_ELBOW },
    blade: carry ? { kind: "sheathed" } : SHOULDERED,
    carry,
  };
}

const STAND: PoseSpec = {
  pelvis: { drop: 3, yaw: -4 },
  chest: { yaw: 4 },
  feet: {
    L: { at: [-21, 13], yaw: 12 },
    R: { at: [21, -12], yaw: -14 },
  },
  hands: { L: BELT_HAND },
  elbows: { R: SHOULDER_ELBOW },
  blade: SHOULDERED,
};

/**
 * The lunge's upper body for the views from behind and to the right. The left shoulder comes
 * forward, the hilt is held higher and nearer, the right elbow drops below it so the right
 * forearm climbs to the guard, and the left elbow comes out past the back and over the right
 * arm to the pommel, as in profile. Held level at shoulder height, the right arm covered the
 * left arm and fist.
 */
const LEFT_SHOULDER_IN: Partial<PoseSpec> = {
  pelvis: { x: -2, y: 8, drop: 2, yaw: -18 },
  chest: { yaw: -28, pitch: 6 },
  head: { yaw: 44, pitch: -6 },
  elbows: { R: [0.4, -0.1, -1], L: [0.2, 1, -0.3] },
  blade: { kind: "both", guard: [28, 66, 148], toward: [0, 0.96, -0.27], flat: [0.45, 0, 0.9] },
};

/**
 * The foot of a knee on the ground, toes tucked under and heel up: (x, y) is where the toes
 * touch, about 52 behind the knee.
 */
const kneelingFoot = (x: number, y: number, yaw = 0): FootSpec => ({
  at: [x, y],
  yaw,
  pitch: -75,
  pivot: "toe",
  lift: 4,
});

/**
 * Struck from ahead: the weight rocked back onto the bent right leg over a planted left foot,
 * the chest thrown back and turned so the left shoulder goes back, the chin down. The right hand
 * keeps the blade, knocked off the shoulder to hang low and behind; the left arm comes up across
 * the chest.
 */
const HIT: PoseSpec = {
  pelvis: { x: 3, y: -12, z: 100, yaw: 4 },
  chest: { yaw: 18, pitch: -17 },
  head: { yaw: -22, pitch: 24 },
  feet: {
    L: { at: [-16, 40], yaw: 8 },
    R: { at: [20, -26], yaw: -26 },
  },
  hands: { L: { at: [-8, 20, 176], elbow: [-0.6, 0.2, -1] } },
  elbows: { R: [0.7, -0.7, -0.4] },
  blade: { kind: "right", guard: [58, -10, 100], toward: [0.32, -0.74, -0.6], flat: [0, 0, 1] },
  views: {
    // From behind, a scabbard hanging straight back runs down the screen past the boots like a
    // staff, so it lies back across toward the trailing right leg instead.
    N: { scabbard: [0.55, -0.45, -0.7] },
  },
};

/** On both knees, sat back toward the heels and pitched forward, the left fist on the ground. */
const FALL: PoseSpec = {
  pelvis: { y: -20, z: 48, pitch: 15 },
  chest: { pitch: 35 },
  head: { pitch: 15 },
  feet: {
    L: kneelingFoot(-16, -28, 6),
    R: kneelingFoot(16, -28, -6),
  },
  hands: {
    L: { at: [-34, 45, 10], elbow: [-1, -0.2, -0.3] },
    R: { at: [36, 28, 22], elbow: [1, -0.4, -0.2] },
  },
  open: ["R"],
  blade: { kind: "ground", guard: [42, -10, 5.5], toward: [0.15, 1, -0.026] },
};

/**
 * Face down, the crown along the facing and the belt over the ground anchor. The left leg lies
 * straight back, the right is bent out at the knee, and both sets of toes are dug in. The left
 * forearm lies by the helm and the right arm is flung out ahead with the hand open, short of the
 * dropped blade.
 */
const DOWN: PoseSpec = {
  pelvis: { y: -20, z: 17, pitch: 90 },
  chest: { pitch: -14, roll: 4 },
  head: { pitch: 0 },
  feet: {
    L: { at: [-22, -137], pitch: -90, pivot: "toe", lift: 4 },
    R: { at: [36, -112], yaw: -30, pitch: -90, pivot: "toe", lift: 4, knee: [1, 0.1, 0] },
  },
  hands: {
    L: { at: [-38, 102, 12], elbow: [-1, -0.1, 0.4] },
    R: { at: [62, 122, 7], elbow: [1, 0, -0.2] },
  },
  open: ["R"],
  blade: { kind: "ground", guard: [78, 182, 5], toward: [0.25, 0.97, -0.02] },
};

/**
 * Getting up: the left foot flat ahead, the right knee down, the weight on the left fist by the
 * left boot. The chest is forward and the helm up, looking ahead; the right hand has the blade
 * back, held low along the ground and taking no weight.
 */
const RISE: PoseSpec = {
  pelvis: { z: 38, pitch: 10 },
  chest: { pitch: 20 },
  head: { pitch: -30 },
  feet: {
    L: { at: [-20, 46], yaw: 6 },
    R: kneelingFoot(16, -101, -8),
  },
  hands: { L: { at: [-42, 50, 10], elbow: [-1, -0.3, 0] } },
  elbows: { R: [1, -0.3, 0] },
  blade: { kind: "right", guard: [32, 50, 22], toward: [0, 1, -0.12], flat: [0, 0, 1] },
};

/**
 * The aid: the right knee down, the left foot flat ahead, the chest forward and the helm tipped
 * down at the hands, both fists forward and down, a shoulder's width apart, on the fallen
 * citizen's back.
 */
const KNEEL: PoseSpec = {
  pelvis: { z: 60, pitch: 15 },
  chest: { pitch: 21 },
  head: { pitch: 20 },
  feet: {
    L: { at: [-20, 42], yaw: 6 },
    R: kneelingFoot(16, -81, -8),
  },
  hands: {
    L: { at: [-20, 78, 38], elbow: [-1, -0.2, -0.5] },
    R: { at: [20, 78, 38], elbow: [1, -0.2, -0.5] },
  },
  blade: { kind: "sheathed" },
  views: {
    // From straight behind the lean runs along the line of sight and the kneeler reads as
    // standing, so the whole kneel turns about the hands, which stay on the body, and the bent
    // back shows. The scabbard crosses behind to lie along the trailing right shin, its tip on
    // the ground behind the toes, rather than standing out past the boots like a staff.
    N: {
      pivot: { by: -35, about: [0, 78] },
      pelvis: { z: 52, pitch: 15 },
      chest: { pitch: 32 },
      // The trailing foot goes back with the lower hips, so the knee rests on the ground.
      feet: { L: { at: [-20, 42], yaw: 6 }, R: kneelingFoot(16, -94, -8) },
      scabbard: [46, -109, -62],
    },
  },
};

/** A hurt pose with the bundle on: the blade in its scabbard and the right hand as given. */
const withBundle = (spec: PoseSpec, right?: { at: V; elbow: V }): PoseSpec => ({
  ...spec,
  hands: right ? { ...spec.hands, R: right } : spec.hands,
  elbows: {},
  blade: { kind: "sheathed" },
  carry: true,
});

// Gathering (#772). In every work drawing the blade is in its scabbard and both hands are on
// the tool, the right one nearer the working end. Seen from behind, a body bent over its work
// hides the tool, so in N everything above the hips turns toward NE and the working end shows
// beside the body; the pick raised over the helm shows without it.

/**
 * From behind, a scabbard hanging straight back runs down the screen past the boots like a
 * staff, so it lies back across toward the trailing right leg, as in `hit`.
 */
const ACROSS_BACK: V = [0.55, -0.45, -0.7];
/** The view from behind for a work drawing whose tool the body covers. */
const FROM_BEHIND: PoseSpec["views"] = { N: { upper: -35, scabbard: ACROSS_BACK } };

/** The seam: the left foot a head and a half ahead, the same in both drawings. */
const SEAM_FEET: PoseSpec["feet"] = {
  L: { at: [-13, 28], yaw: 8 },
  R: { at: [15, -26], yaw: -22 },
};

/** The pick raised: weight back, chest back, both hands on the haft over the right shoulder. */
const SEAM_A: PoseSpec = {
  pelvis: { y: -8, drop: 4, pitch: -3 },
  chest: { pitch: -7 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, 0.3, -0.2], L: [-1, 0.5, -0.3] },
  blade: { kind: "sheathed" },
  tool: pick([16, 4, 254], [0.12, -0.75, 0.65], [0, 0.6, 0.8]),
  views: { N: { scabbard: ACROSS_BACK } },
};

/** The pick struck: folded at the hips over feet that stay put, the rear knee still bent. */
const SEAM_B: PoseSpec = {
  pelvis: { y: -8, drop: 17, pitch: 6 },
  chest: { pitch: 31 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, -0.4, -0.3], L: [-1, -0.4, -0.3] },
  blade: { kind: "sheathed" },
  tool: pick([6, 91, 95], [0.04, 0.67, -0.74], [0, -0.74, -0.67]),
  views: FROM_BEHIND,
};

const SCRAP_ACROSS: V = [Math.cos(rad(22)), -Math.sin(rad(22)), 0];

/**
 * The plate with its middle at `at`, turned `deg` from square so its face turns toward the body's
 * right (positive) or left, and its top edge tipped `tilt` degrees back toward the chest.
 */
function plate(at: V, deg: number, tilt: number): Tool {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))];
  return { kind: "scrap", at, toward: [c, -s, 0], up: [-s * st, -c * st, ct] };
}

const PILE_FEET: PoseSpec["feet"] = {
  L: { at: [-15, 17], yaw: 10 },
  R: { at: [15, -16], yaw: -16 },
};

/**
 * Stooped to the heap (#796): the hips only a little lower than standing and tipped well forward,
 * the chest near level and the helm down over both hands in the heap. From the side the legs and
 * the sloping back make an open wedge over the ground, where the aid's kneel is upright over a
 * shin flat on the ground.
 */
const PILE_A: PoseSpec = {
  pelvis: { y: -2, z: 86, pitch: 75 },
  chest: { pitch: 3 },
  head: { pitch: -46 },
  feet: PILE_FEET,
  hands: {
    L: { at: [-20, 70, 36], elbow: [-1, -0.4, 0] },
    R: { at: [20, 70, 36], elbow: [1, -0.4, 0] },
  },
  blade: { kind: "sheathed" },
  views: {
    // From behind, hips tipped this far showed the cloth's back across most of the figure.
    N: { ...FROM_BEHIND.N, pelvis: { y: -2, z: 86, pitch: 50 }, chest: { pitch: 26 } },
  },
};

/**
 * A bent plate hauled free and held by its top corners before the chest, weight on the rear foot.
 * It is iron like the armour, so at landing size it only reads where it hangs clear of the body:
 * from the front it is held out to the right, and from either side it is turned to face the viewer.
 */
const PILE_B: PoseSpec = {
  pelvis: { y: -8, drop: 8, pitch: -2 },
  chest: { pitch: -6 },
  feet: PILE_FEET,
  hands: {},
  elbows: { R: [1, -0.6, -0.5], L: [-1, -0.6, -0.5] },
  blade: { kind: "sheathed" },
  tool: plate([44, 42, 128], 0, 20),
  views: {
    E: { tool: plate([2, 39, 126], 45, 15) },
    W: { tool: plate([-2, 39, 126], -45, 15) },
    // From behind, held before the chest it was hidden even with the shoulders turned, so it is
    // held out to the right and a little lower.
    N: {
      upper: -35,
      scabbard: ACROSS_BACK,
      tool: { kind: "scrap", at: [14, 41, 142], toward: SCRAP_ACROSS, up: [0, -0.15, 1] },
    },
  },
};

const CHEST_FEET: PoseSpec["feet"] = {
  L: { at: [-12, 26], yaw: 8 },
  R: { at: [14, -25], yaw: -20 },
};
/** The pry bar's tip under the lid, the same point in both drawings. */
const LID: V = [6, 102, 70];

/** The bar set under the lid, standing upright with the weight back, hands on the bar's end. */
const CHEST_A: PoseSpec = {
  pelvis: { y: -6, drop: 6 },
  chest: { pitch: -2 },
  feet: CHEST_FEET,
  hands: {},
  elbows: { R: [1, -0.5, -0.6], L: [-1, -0.5, -0.6] },
  blade: { kind: "sheathed" },
  tool: prybar(sub(LID, mul(norm([0, 0.6, -0.8]), BAR_LONG)), [0, 0.6, -0.8]),
  views: FROM_BEHIND,
};

/** A point on the ground plan turned about (x, y) by `deg`, as `upper` turns it. */
function about(p: V, [x, y]: readonly [number, number], deg: number): V {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  const [dx, dy] = [p[0] - x, p[1] - y];
  return [x + dx * c - dy * s, y + dx * s + dy * c, p[2]];
}

const HEAVE: V = [0, Math.cos(rad(12)), -Math.sin(rad(12))];
const CHEST_B_HIPS: readonly [number, number] = [0, -31];
/**
 * From behind both drawings turn above the hips, and chest-b's hips are further back than
 * chest-a's, so its bar is set where turning it brings the tip to where chest-a's tip went.
 */
const LID_FROM_BEHIND = about(about(LID, [0, -6], -35), CHEST_B_HIPS, 35);

/** The heave: the bar brought down near level about its tip, hips back and down over it. */
const CHEST_B: PoseSpec = {
  pelvis: { y: CHEST_B_HIPS[1], z: 85, pitch: 6 },
  chest: { pitch: 27 },
  feet: CHEST_FEET,
  hands: {},
  elbows: { R: [1, -0.3, 0.1], L: [-1, -0.3, 0.1] },
  blade: { kind: "sheathed" },
  tool: prybar(sub(LID, mul(HEAVE, BAR_LONG)), HEAVE),
  views: {
    N: {
      upper: -35,
      scabbard: ACROSS_BACK,
      tool: prybar(sub(LID_FROM_BEHIND, mul(HEAVE, BAR_LONG)), HEAVE),
    },
  },
};

/**
 * The pickup: a dip from `stand` with the left arm straight down to the drop, the back straight
 * and the helm tipped up to look at it. The right side keeps its place on the chest from `stand`.
 */
const TAKE: PoseSpec = {
  pelvis: { y: -4, drop: 32, pitch: 6 },
  chest: { pitch: 34 },
  head: { pitch: -15 },
  views: {
    // Bent toward the viewer and turned from them, the chest hid the cape's band across it, so
    // the shoulders turn a little toward the viewer over the hips.
    SE: { chest: { yaw: -35, pitch: 34 } },
    N: { scabbard: ACROSS_BACK },
  },
  feet: {
    L: { at: [-15, 36], yaw: 8 },
    R: { at: [16, -18], yaw: -18 },
  },
  hands: { L: { at: [-28, 72, 44], elbow: [-0.6, -0.6, -0.4] } },
  elbows: { R: SHOULDER_ELBOW },
  blade: SHOULDERED,
  shouldered: true,
};

/** A work drawing with the bundle on the back; the hands stay on the tool. */
const loaded = (spec: PoseSpec): PoseSpec => ({ ...spec, carry: true });

// The duty posts (#771). Every drawing is side-on, E or W, with the blade in its scabbard and
// both hands on the work. Both drawings of a pair keep the feet where they are and record the
// same work anchor, so a worker stays put while they alternate.

/** A plain shape standing in for a post's fixture, in the body's frame: #754 draws the real one. */
export type StandIn =
  | { readonly kind: "box"; readonly min: V; readonly max: V }
  | { readonly kind: "ring"; readonly at: V; readonly r: number }
  | { readonly kind: "bar"; readonly from: V; readonly to: V };

const box = (min: V, max: V): StandIn => ({ kind: "box", min, max });
const rail = (from: V, to: V): StandIn => ({ kind: "bar", from, to });

const tool = (kind: DutyTool, at: V, toward: V, up: V = [0, 0, 1]): Tool => ({
  kind,
  at,
  toward: norm(toward),
  up: norm(up),
});
/** A tool placed by where its right-hand grip is. */
function held(kind: Exclude<DutyTool, "load" | "piece">, right: V, toward: V, up?: V): Tool {
  const t = tool(kind, [0, 0, 0], toward, up);
  return { ...t, at: sub(right, mul(t.toward, DUTY_GRIP[kind][1])) };
}

/** Stoking: a split stance, the left foot ahead, the rod level at hip height. */
const ENGINE_FEET: PoseSpec["feet"] = {
  L: { at: [-14, 34], yaw: 8 },
  R: { at: [16, -36], yaw: -22 },
};
const ROD_ALONG: V = [-0.05, 1, 0];
const ROD_A = held("rod", [13, -4, 106], ROD_ALONG, [0, 0, -1]);
/** Driven 60 further in, held lower with the hips in the lunge. */
const ROD_B = held("rod", add(gripsOf(ROD_A).R, [0, 60, -14]), ROD_ALONG, [0, 0, -1]);
const ROD_TIP = toolEnd(ROD_B) as V;

const ENGINE_A: PoseSpec = {
  pelvis: { y: -10, drop: 5 },
  chest: { pitch: 2, yaw: 6 },
  feet: ENGINE_FEET,
  hands: {},
  elbows: { R: [1, -0.8, -0.4], L: [-1, -0.2, -0.8] },
  blade: { kind: "sheathed" },
  tool: ROD_A,
  anchor: ROD_TIP,
};
const ENGINE_B: PoseSpec = {
  pelvis: { y: 14, drop: 20 },
  chest: { pitch: 20, yaw: 4 },
  feet: ENGINE_FEET,
  hands: {},
  elbows: { R: [1, -0.6, -0.6], L: [-1, -0.2, -0.8] },
  blade: { kind: "sheathed" },
  tool: ROD_B,
  anchor: ROD_TIP,
};

/** The anvil: 95 high, its face 50 ahead; the piece's left end hangs off it for the hand. */
const ANVIL_TOP = 95;
const PIECE = tool("piece", [2, 50, ANVIL_TOP + 3], [1, 0, 0]);
const FORGE_FEET: PoseSpec["feet"] = {
  L: { at: [-20, 0], yaw: 8 },
  R: { at: [20, 0], yaw: -8 },
};
const PIECE_HAND = { at: gripsOf(PIECE).L, elbow: [-1, -0.3, -0.6] as V };
/** Down on the piece: the haft near level, the face flat on the piece's top. */
const STRIKE: V = [12, 50, ANVIL_TOP + 6];
const HAMMER_B = ((): Tool => {
  const toward = norm([0, 1, -0.2]);
  const up = norm([0, -0.2, -1]);
  const head = sub(STRIKE, mul(up, HAMMER_HEAD / 2));
  return tool("hammer", sub(head, mul(toward, HAMMER_HAFT - HAMMER_THICK / 2)), toward, up);
})();
/** Raised: the haft back over the shoulder, the face turned forward and up, the fist over the crown. */
const HAMMER_A = held("hammer", [26, 2, 258], [0, -0.45, 0.89], [0, 0.89, 0.45]);

const FORGE_A: PoseSpec = {
  pelvis: { drop: 4 },
  chest: { pitch: 4, yaw: -6 },
  head: { pitch: 18 },
  feet: FORGE_FEET,
  hands: { L: PIECE_HAND },
  elbows: { R: [1, 0.2, -0.4] },
  blade: { kind: "sheathed" },
  tool: HAMMER_A,
  piece: PIECE,
  anchor: STRIKE,
};
const FORGE_B: PoseSpec = {
  pelvis: { drop: 12 },
  chest: { pitch: 15 },
  head: { pitch: 20 },
  feet: FORGE_FEET,
  hands: { L: PIECE_HAND },
  elbows: { R: [1, -0.4, -0.6] },
  blade: { kind: "sheathed" },
  tool: HAMMER_B,
  piece: PIECE,
  anchor: STRIKE,
};

/** The bellows' pole runs level away from the worker; both hands on its end, the left ahead. */
const BELLOWS_FEET: PoseSpec["feet"] = {
  L: { at: [-16, 22], yaw: 8 },
  R: { at: [16, -22], yaw: -18 },
};
const bellowsHands = (y: number, z: number): PoseSpec["hands"] => ({
  L: { at: [0, y + 16, z], elbow: [-1, -0.2, -0.7] },
  R: { at: [2, y, z], elbow: [1, -0.2, -0.7] },
});
const BELLOWS_HIGH: readonly [number, number] = [44, 190];
const BELLOWS_LOW: readonly [number, number] = [72, 86];
const BELLOWS_A: PoseSpec = {
  pelvis: { y: -6, drop: 2 },
  chest: { pitch: -4 },
  head: { pitch: -10 },
  feet: BELLOWS_FEET,
  hands: bellowsHands(...BELLOWS_HIGH),
  blade: { kind: "sheathed" },
  anchor: [1, BELLOWS_HIGH[0] + 8, BELLOWS_HIGH[1]],
};
const BELLOWS_B: PoseSpec = {
  pelvis: { y: 4, drop: 32 },
  chest: { pitch: 25 },
  head: { pitch: -10 },
  feet: BELLOWS_FEET,
  hands: bellowsHands(...BELLOWS_LOW),
  blade: { kind: "sheathed" },
  anchor: BELLOWS_A.anchor as V,
};

/** The bench: its top 105 high, its edge 25 ahead of the leading boot's toes. */
const BENCH_TOP = 105;
const BENCH_FEET: PoseSpec["feet"] = {
  L: { at: [-16, 8], yaw: 8 },
  R: { at: [16, -12], yaw: -16 },
};
const BENCH_EDGE = 8 + TOE_OUT + 25;
/** The left hand flat on the piece, palm down. */
const BENCH_HAND = { at: [-30, 72, BENCH_TOP + 5] as V, elbow: [-1, -0.3, -0.4] as V };
const FILE_ALONG: V = [-0.4, 0.92, 0];
const FILE_A = held("file", [18, 28, BENCH_TOP + 8], FILE_ALONG);
const FILE_B = held("file", add(gripsOf(FILE_A).R, mul(norm(FILE_ALONG), 45)), FILE_ALONG);
const benchSpec = (file: Tool, elbow: V): PoseSpec => ({
  pelvis: { y: -4, drop: 8 },
  chest: { pitch: 20 },
  head: { pitch: 26 },
  feet: BENCH_FEET,
  hands: { L: BENCH_HAND },
  elbows: { R: elbow },
  open: ["L"],
  blade: { kind: "sheathed" },
  tool: file,
  anchor: [BENCH_HAND.at[0], BENCH_HAND.at[1], BENCH_TOP],
});

/** The crank: the axle 120 high and 50 ahead, a throw of 28, the handle across the body. */
const AXLE: V = [20, 50, 120];
const THROW = 28;
const CRANE_FEET: PoseSpec["feet"] = {
  L: { at: [-16, 18], yaw: 8 },
  R: { at: [16, -18], yaw: -18 },
};
const crankHands = (z: number): PoseSpec["hands"] => ({
  L: { at: [-9, AXLE[1], z], elbow: [-1, -0.3, -0.6] },
  R: { at: [8, AXLE[1], z], elbow: [1, -0.3, -0.6] },
});
const CRANE_A: PoseSpec = {
  pelvis: { drop: 3 },
  chest: { pitch: 2 },
  feet: CRANE_FEET,
  hands: crankHands(AXLE[2] + THROW),
  blade: { kind: "sheathed" },
  anchor: AXLE,
};
const CRANE_B: PoseSpec = {
  pelvis: { y: -2, drop: 13 },
  chest: { pitch: 20 },
  feet: CRANE_FEET,
  hands: crankHands(AXLE[2] - THROW),
  blade: { kind: "sheathed" },
  anchor: AXLE,
};

/**
 * The load stands on the deck 45 ahead. The hips sit back behind the heels, so the knees stay
 * short of it and it shows beside them from the side; the hands take it by its near top edge.
 */
const LOAD = tool("load", [0, 45, 0], [1, 0, 0]);
const HOLD: PoseSpec = {
  pelvis: { y: -44, z: 65, pitch: 12 },
  chest: { pitch: 13 },
  head: { pitch: -25 },
  feet: {
    L: { at: [-24, -28], yaw: 20, knee: [-0.4, 1, 0] },
    R: { at: [24, -34], yaw: -20, knee: [0.4, 1, 0] },
  },
  hands: {},
  elbows: { L: [-1, -0.2, 0], R: [1, -0.2, 0] },
  blade: { kind: "sheathed" },
  tool: LOAD,
  anchor: LOAD.at,
};

/** The pot: its rim 110 high, its middle 45 ahead. */
export const POT_RIM = 110;
const POT: V = [6, 45, POT_RIM];
const POT_R = 24;
const LADLE_DOWN: V = [0, 0.06, -1];
const GALLEY_FEET: PoseSpec["feet"] = {
  L: { at: [-16, 10], yaw: 8 },
  R: { at: [16, -10], yaw: -16 },
};
const GALLEY_A: PoseSpec = {
  pelvis: { drop: 3 },
  chest: { pitch: 2 },
  feet: GALLEY_FEET,
  hands: { L: BELT_HAND },
  elbows: { R: [0.5, -0.8, -1] },
  blade: { kind: "sheathed" },
  tool: held("ladle", [10, POT[1] - POT_R + 6, 150], LADLE_DOWN, [0, 1, 0]),
  anchor: POT,
};
const GALLEY_B: PoseSpec = {
  pelvis: { drop: 5 },
  chest: { pitch: 10 },
  feet: GALLEY_FEET,
  hands: { L: BELT_HAND },
  elbows: { R: [1, -0.3, -0.7] },
  blade: { kind: "sheathed" },
  tool: held("ladle", [8, POT[1] + POT_R - 6, 146], LADLE_DOWN, [0, -1, 0]),
  anchor: POT,
};

/** The chart table, 105 high: the left arm straight onto it, the right fist further out. */
export const CHART_TOP = 105;
const CHART_FIST: V = [12, 96, CHART_TOP + 10];
/** The shoulders turn to bring the right one forward, so the right hand reaches past the left. */
const CHART: PoseSpec = {
  pelvis: { y: 0, drop: 2 },
  chest: { pitch: 30, yaw: 15 },
  head: { pitch: 20 },
  feet: {
    L: { at: [-16, 6], yaw: 8 },
    R: { at: [16, -16], yaw: -16 },
  },
  hands: {
    L: { at: [-30, 76, CHART_TOP + 5], elbow: [-1, -0.2, -0.2] },
    R: { at: CHART_FIST, elbow: [1, -0.3, -0.5] },
  },
  open: ["L"],
  blade: { kind: "sheathed" },
  anchor: CHART_FIST,
};

/** In the nest: the left hand on a rim 115 high and 35 ahead, the right shading the eyes. */
const RIM: V = [-24, 35, 115];
const LOOKOUT: PoseSpec = {
  pelvis: { drop: 0 },
  chest: { pitch: -2 },
  head: { pitch: 0 },
  feet: {
    L: { at: [-20, 2], yaw: 10 },
    R: { at: [20, -2], yaw: -10 },
  },
  hands: {
    L: { at: RIM, elbow: [-1, -0.4, -0.6] },
    R: { at: [8, 30, 232], elbow: [1, 0, 0.1] },
  },
  open: ["R"],
  blade: { kind: "sheathed" },
  anchor: [RIM[0], RIM[1], RIM[2] - 4],
};

/** Each duty drawing's stand-ins, for the sheet; the gun seats and the wheel have their bar. */
export const STAND_INS: Readonly<Record<DutyPose, readonly StandIn[]>> = {
  "engine-a": [box([-40, ROD_TIP[1] - 18, 40], [40, ROD_TIP[1] + 40, 170])],
  "engine-b": [box([-40, ROD_TIP[1] - 18, 40], [40, ROD_TIP[1] + 40, 170])],
  "forge-a": [box([-5, 30, 0], [40, 70, ANVIL_TOP])],
  "forge-b": [box([-5, 30, 0], [40, 70, ANVIL_TOP])],
  "bellows-a": [rail([1, BELLOWS_HIGH[0] - 8, BELLOWS_HIGH[1]], [1, 170, BELLOWS_HIGH[1]])],
  "bellows-b": [rail([1, BELLOWS_LOW[0] - 8, BELLOWS_LOW[1]], [1, 170, BELLOWS_LOW[1]])],
  "bench-a": [box([-70, BENCH_EDGE, 0], [50, BENCH_EDGE + 60, BENCH_TOP])],
  "bench-b": [box([-70, BENCH_EDGE, 0], [50, BENCH_EDGE + 60, BENCH_TOP])],
  "crane-a": [
    rail(AXLE, add(AXLE, [0, 0, THROW])),
    rail(add(AXLE, [0, 0, THROW]), add(AXLE, [-32, 0, THROW])),
    rail(AXLE, add(AXLE, [30, 0, 0])),
  ],
  "crane-b": [
    rail(AXLE, add(AXLE, [0, 0, -THROW])),
    rail(add(AXLE, [0, 0, -THROW]), add(AXLE, [-32, 0, -THROW])),
    rail(AXLE, add(AXLE, [30, 0, 0])),
  ],
  hold: [],
  "galley-a": [{ kind: "ring", at: POT, r: POT_R }],
  "galley-b": [{ kind: "ring", at: POT, r: POT_R }],
  chart: [box([-70, 50, 0], [60, 150, CHART_TOP])],
  lookout: [rail([-60, RIM[1], RIM[2]], [30, RIM[1], RIM[2]])],
};

const SPECS: Readonly<Record<Pose, PoseSpec>> = {
  "engine-a": ENGINE_A,
  "engine-b": ENGINE_B,
  "forge-a": FORGE_A,
  "forge-b": FORGE_B,
  "bellows-a": BELLOWS_A,
  "bellows-b": BELLOWS_B,
  "bench-a": benchSpec(FILE_A, [1, -0.6, -0.5]),
  "bench-b": benchSpec(FILE_B, [1, -0.3, -0.5]),
  "crane-a": CRANE_A,
  "crane-b": CRANE_B,
  hold: HOLD,
  "galley-a": GALLEY_A,
  "galley-b": GALLEY_B,
  chart: CHART,
  lookout: LOOKOUT,
  "seam-a": SEAM_A,
  "seam-b": SEAM_B,
  "pile-a": PILE_A,
  "pile-b": PILE_B,
  "chest-a": CHEST_A,
  "chest-b": CHEST_B,
  take: TAKE,
  "carry-seam-a": loaded(SEAM_A),
  "carry-seam-b": loaded(SEAM_B),
  "carry-pile-a": loaded(PILE_A),
  "carry-pile-b": loaded(PILE_B),
  "carry-chest-a": loaded(CHEST_A),
  "carry-chest-b": loaded(CHEST_B),
  "carry-take": {
    ...TAKE,
    hands: { ...TAKE.hands, R: STRAP_HAND },
    elbows: {},
    blade: { kind: "sheathed" },
    carry: true,
  },
  hit: HIT,
  fall: FALL,
  down: DOWN,
  rise: RISE,
  kneel: KNEEL,
  // The right hand comes off the strap, open, thrown out to the right.
  "carry-hit": {
    ...withBundle(HIT, { at: [86, -4, 130], elbow: [0.3, -0.5, -1] }),
    open: ["R"],
  },
  "carry-fall": withBundle(FALL),
  "carry-down": withBundle(DOWN),
  // Both fists on the ground.
  "carry-rise": withBundle(RISE, { at: [36, 46, 10], elbow: [1, -0.3, 0] }),
  "carry-kneel": withBundle(KNEEL),
  stand: STAND,
  "walk-l-contact": walkSpec("L", 0, false),
  "walk-l-down": walkSpec("L", 1, false),
  "walk-l-passing": walkSpec("L", 2, false),
  "walk-l-up": walkSpec("L", 3, false),
  "walk-r-contact": walkSpec("R", 0, false),
  "walk-r-down": walkSpec("R", 1, false),
  "walk-r-passing": walkSpec("R", 2, false),
  "walk-r-up": walkSpec("R", 3, false),
  // Weight on the rear right foot, both hands drawn back over the right shoulder, the shoulders
  // turned 30° from the target over hips that stay put, the helm on the target.
  windup: {
    pelvis: { x: 4, y: -9, drop: 6, yaw: -8 },
    chest: { yaw: -30, pitch: -4 },
    head: { yaw: 36, pitch: 2 },
    feet: {
      L: { at: [-17, 34], yaw: 10 },
      R: { at: [19, -28], yaw: -30 },
    },
    hands: {},
    elbows: { R: [1, -0.4, -0.5], L: [-0.2, 0.5, -1] },
    blade: { kind: "both", guard: [22, -6, 214], toward: [0.22, -0.62, 0.62], flat: [1, 0, 0.3] },
    views: {
      // From behind and to the left the left arm would go straight from its pauldron behind the
      // chest, so the elbow lifts out to the side and the upper arm shows leaving the shoulder.
      NW: { elbows: { R: [1, -0.4, -0.5], L: [-1, 0.2, 0.15] } },
      // From behind and to the right both elbows fell on one spot and the hands behind the helm,
      // so the hands sit further over the right shoulder, the right elbow out to the side and the
      // left one forward under it.
      NE: {
        elbows: { R: [1, -0.2, -0.4], L: [0.3, 1, -0.6] },
        blade: {
          kind: "both",
          guard: [34, -8, 212],
          toward: [0.22, -0.62, 0.62],
          flat: [1, 0, 0.3],
        },
      },
    },
  },
  // The lunge: left knee bent over a flat boot, right leg straight and pushing, the blade in one
  // line from the fists to the tip, chest forward at most 25° with the head up.
  contact: {
    pelvis: { x: -2, y: 8, drop: 2, yaw: 8 },
    chest: { yaw: 10, pitch: 18 },
    head: { yaw: -18, pitch: -16 },
    feet: {
      L: { at: [-15, 46], yaw: 6 },
      R: { at: [20, -42], yaw: -34 },
    },
    hands: {},
    elbows: { R: [1, -0.2, -0.6], L: [-1, -0.2, -0.6] },
    blade: {
      kind: "both",
      guard: [6, 104, 130],
      toward: [-0.06, 0.96, -0.27],
      flat: [0.45, 0, 0.9],
    },
    // Seen from behind, a body square to the target hides the far arm behind its back, so in
    // the rear views the shoulders turn until the chest is close to side-on to the viewer and
    // both arms show in front of it, as they do in profile.
    views: {
      N: { ...LEFT_SHOULDER_IN, upper: -35 },
      NE: LEFT_SHOULDER_IN,
      // The head turns back as far as it may, so the face stays out of sight from behind.
      NW: { upper: 35, head: { yaw: -44, pitch: -16 } },
      // Head on, the blade points at the viewer and the arms cover the chest.
      S: { upper: 25 },
    },
  },
  // Weight back between wide feet, the blade low across the body, point to the ground ahead.
  recovery: {
    pelvis: { y: -2, drop: 10, yaw: -6 },
    chest: { yaw: -6, pitch: 4 },
    feet: {
      L: { at: [-30, 24], yaw: 14 },
      R: { at: [30, -22], yaw: -22 },
    },
    hands: {},
    elbows: { R: [0.8, -0.2, -1], L: [-0.6, -0.2, -1] },
    blade: {
      kind: "both",
      guard: [6, 34, 98],
      toward: [-0.42, 0.55, -0.72],
      flat: [0.6, 0.5, 0.6],
    },
    views: {
      // From behind and to the right the blade would point away and both hands sit behind the
      // body, so everything above the hips turns to bring the hands round to the near side.
      NE: { upper: -34, head: { yaw: 44 }, elbows: { R: [0.8, -0.2, -1], L: [0, 1, -0.8] } },
    },
  },
  "carry-stand": {
    ...STAND,
    hands: { L: BELT_HAND, R: STRAP_HAND },
    elbows: {},
    blade: { kind: "sheathed" },
    carry: true,
  },
  "carry-l-contact": walkSpec("L", 0, true),
  "carry-l-down": walkSpec("L", 1, true),
  "carry-l-passing": walkSpec("L", 2, true),
  "carry-l-up": walkSpec("L", 3, true),
  "carry-r-contact": walkSpec("R", 0, true),
  "carry-r-down": walkSpec("R", 1, true),
  "carry-r-passing": walkSpec("R", 2, true),
  "carry-r-up": walkSpec("R", 3, true),
  // Beside a rim at hip height, hands a shoulder's width apart on it, feet split, leaning in.
  wheel: {
    pelvis: { drop: 8, yaw: 4, pitch: 6 },
    chest: { pitch: 16, roll: 6 },
    feet: {
      L: { at: [-20, 24], yaw: 10 },
      R: { at: [24, -26], yaw: -20 },
    },
    hands: {
      L: { at: [-34, 46, 118], elbow: [-1, -0.3, -0.6] },
      R: { at: [32, 46, 106], elbow: [1, -0.3, -0.6] },
    },
    blade: { kind: "sheathed" },
    bar: [
      [-56, 47, 124],
      [56, 47, 98],
    ],
  },
  // Both hands on a grip above shoulder height, a split stance, elbows bent.
  traverse: {
    pelvis: { drop: 4, yaw: 6 },
    chest: { pitch: 4, yaw: -4 },
    head: { pitch: -10 },
    feet: {
      L: { at: [-18, 30], yaw: 10 },
      R: { at: [21, -32], yaw: -24 },
    },
    hands: {
      L: { at: [-7, 40, 212], elbow: [-1, -0.2, -1] },
      R: { at: [8, 40, 200], elbow: [1, -0.2, -1] },
    },
    blade: { kind: "sheathed" },
    bar: [
      [0, 41, 184],
      [0, 41, 232],
    ],
  },
  // A deep crouch, both fists on a lever a fist's width clear of the body.
  lever: {
    pelvis: { drop: 40, y: -6, pitch: 10 },
    chest: { pitch: 30 },
    head: { pitch: -24 },
    feet: {
      L: { at: [-28, 16], yaw: 16 },
      R: { at: [27, -14], yaw: -18 },
    },
    hands: {
      L: { at: [-6, 58, 92], elbow: [-1, -0.3, -0.6] },
      R: { at: [7, 58, 76], elbow: [1, -0.3, -0.6] },
    },
    blade: { kind: "sheathed" },
    bar: [
      [0, 59, 18],
      [0, 59, 112],
    ],
  },
};
