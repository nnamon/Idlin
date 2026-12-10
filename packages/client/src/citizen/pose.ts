// The citizen's poses (#853), written once in the body's own frame (x right,
// y forward, z up, sole to crown 250 units) and solved to a skeleton. A facing
// turns the solved skeleton about the vertical; nothing is flipped, so the
// right hand is the weapon hand, the bow is in the left, the shield is on the
// left arm and the scabbard on the left hip whichever way the citizen faces.
//
// The body is five heads tall (#934): legs half the height, a chest that
// tapers to the belt, and the same build in every coat. What it holds and how
// depends on its weapon family, so a pose that holds a weapon is written for
// each family.

import type { Family, WorkSite } from "@idlin/sim";
import type { BaseStep, CoatStep, HeadStep } from "./look.ts";
import { DEPTH, project, SHEAR, VIEW } from "./mesh.ts";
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

export const FAMILIES = ["blade", "maul", "spear", "bow"] as const satisfies readonly Family[];

/**
 * The blows, by family (art.md, sections 5 and 9). Each family has its own drawings; a name from
 * another family's blow gives the family's own drawing of the same beat (`drawingFor`).
 */
export const BLOWS: Readonly<Record<Family, readonly string[]>> = {
  blade: ["coil", "contact", "follow", "back-coil", "back-contact", "back-follow"],
  maul: ["lift", "top", "contact", "follow"],
  spear: ["coil", "contact", "follow"],
  bow: ["draw", "loose"],
};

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
  "guard",
  "coil",
  "contact",
  "follow",
  "back-coil",
  "back-contact",
  "back-follow",
  "lift",
  "top",
  "draw",
  "loose",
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

export type HurtPose = (typeof HURT_POSES)[number];
export type GatherPose = (typeof GATHER_POSES)[number];
export type Pose = (typeof POSES)[number] | HurtPose | GatherPose;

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
const isHurt = (pose: string): boolean => (HURT_POSES as readonly string[]).includes(pose);
const BLOW_NAMES = new Set(Object.values(BLOWS).flat());
export const isBlow = (pose: string): boolean => BLOW_NAMES.has(pose);

/**
 * The family's own drawing for a blow's beat. The blade's names are the common ones: a maul
 * asked for `coil` lifts, a spear has no backhand, and a bow draws for any wind-up and looses
 * on any contact (art.md, section 5).
 */
export function drawingFor(pose: Pose, family: Family): Pose {
  if (!isBlow(pose)) return pose;
  if (BLOWS[family].includes(pose)) return pose;
  const beat = pose.replace(/^back-/, "");
  switch (family) {
    case "blade":
      return beat === "lift" || beat === "top" || beat === "draw"
        ? "coil"
        : beat === "loose"
          ? "contact"
          : (beat as Pose);
    case "maul":
      return beat === "coil" || beat === "draw" ? "top" : beat === "loose" ? "contact" : "follow";
    case "spear":
      return beat === "lift" || beat === "top" || beat === "draw"
        ? "coil"
        : beat === "loose"
          ? "contact"
          : (beat as Pose);
    case "bow":
      return beat === "contact" || beat === "follow" ? "loose" : "draw";
  }
}

/** The facings a pose is drawn in. */
export function facingsOf(pose: Pose): readonly Facing[] {
  const bare = pose.replace(/^carry-/, "");
  if (bare === "fall" || bare === "down" || bare === "rise") return DIAGONALS;
  if (bare === "kneel") return GRID;
  if (isGather(pose) && bare !== "take") return GRID;
  return FACINGS;
}

/** The poses a family is drawn in: every pose but the other families' blows. */
export function posesOf(family: Family): Pose[] {
  return [...POSES, ...HURT_POSES, ...GATHER_POSES].filter(
    (p) => !isBlow(p) || BLOWS[family].includes(p),
  ) as Pose[];
}

/** Every frame a family's sheet holds, as [pose, facing]. */
export function allFrames(family: Family = "blade"): [Pose, Facing][] {
  const out: [Pose, Facing][] = [];
  for (const pose of posesOf(family))
    for (const facing of facingsOf(pose)) out.push([pose, facing]);
  return out;
}

// Measurements, in units of a 250-unit standing figure: at the landing's 40 px, 6.25 units a pixel.
export const TALL = 250;
/** A pixel at the landing's 40 px, in units. */
export const PX40 = TALL / 40;
/** The legs: the hip joint stands about 125 units up, half the figure. */
export const THIGH = 61;
export const SHIN = 54;
export const ANKLE_UP = 12;
export const UPPER_ARM = 44;
export const FOREARM = 38;
/** From the wrist to the middle of the fist. */
export const FIST_OUT = 8;
/** The fist's radius: 3.5 px across at 40 px. */
export const FIST_R = 11;
/** The boot: the heel and the toe from the ankle, along the foot. */
export const HEEL_BACK = 11;
export const TOE_OUT = 26;
/** The waist (the rib cage's origin) above the hip joints, and the neck above the waist. */
const WAIST_UP = 18;
export const SHOULDER_UP = 42;
export const NECK_UP = 55;
/** The head: the skull's half-width and its height from the neck to the crown (hair aside). */
export const HEAD_HALF = 17;
export const HEAD_UP = 53;
/** A head's height, the measure the figure and its weapons are given in: the skull with its hair. */
export const HEAD = 50;

/**
 * Half the distance between the shoulder joints by coat. With the arm the shoulders are 1.8 heads
 * across in a tunic and the jack, and 2.0 in mail and plate (the art brief on #932).
 */
export const SHOULDERS: Readonly<Record<CoatStep, number>> = { 0: 36, 1: 36, 2: 40.5, 3: 39 };

/** Each family's three bases, from the hand's grip to the far end, in units. */
export const WEAPON_LONG: Readonly<Record<Family, readonly [number, number, number]>> = {
  // The blade from the guard to the tip: 16, 20 and 26 px at 40 px.
  blade: [100, 125, 162],
  // The haft from the butt to the head's middle; grounded, the butt stands at the chest.
  maul: [128, 132, 136],
  // From the butt to the spearhead's point: 1.2, 1.35 and 1.5 times the figure.
  spear: [300, 338, 375],
  // The bow from tip to tip: 26, 30 and 34 px.
  bow: [162, 188, 212],
};

/** The maul's head across (along the swing) and its height and depth, by base: 10 by 7 px to 14 by 9. */
export const MAUL_HEAD: readonly [number, number, number] = [62, 75, 88];
export const MAUL_DEEP: readonly [number, number, number] = [44, 50, 56];
/** The blade's width by base: 4, 5 and 5 px; a blade with a rarity is never under 5 px. */
export const BLADE_WIDE: readonly [number, number, number] = [25, 31, 31];

export type Side = "L" | "R";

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

/**
 * Where the weapon is. `at` is its root: the blade's guard, the maul's and the spear's butt and
 * the middle of the bow's grip. `toward` runs from there to its far end (for the bow, from the
 * grip to the upper tip) and `flat` is the side its face shows (for the bow, toward the string).
 * `R` and `L` are where each hand closes on it, measured from `at` along `toward`.
 */
type WeaponSpec =
  | { readonly kind: "stowed" }
  | { readonly kind: "ground"; readonly at: V; readonly toward: V; readonly flat?: V }
  | {
      readonly kind: "held";
      readonly at: V;
      readonly toward: V;
      readonly flat?: V;
      readonly R?: number;
      readonly L?: number;
      /** Turn the head's long side away from the viewer in every facing: the rested maul. */
      readonly edgeOn?: boolean;
    };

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
  /** Hands not on the weapon: where the fist is and which way the elbow points. */
  readonly hands: Partial<Readonly<Record<Side, { readonly at: V; readonly elbow: V }>>>;
  /** Elbow directions for hands on the weapon. */
  readonly elbows?: Partial<Readonly<Record<Side, V>>>;
  readonly weapon: WeaponSpec;
  /** The way the blade's shield faces, on the left fist. */
  readonly shield?: V;
  /** The bow's string drawn back to the right fist. */
  readonly drawn?: boolean;
  readonly carry?: boolean;
  /** Hands held open, flat, rather than as fists. */
  readonly open?: readonly Side[];
  /** The tool a gather pose works with; hands not given are put on its grips (gripsOf). */
  readonly tool?: Tool;
  /** Which way cloth and a streamer trail, in the body's frame: behind the movement. */
  readonly trail?: V;
  /** Turns the hips and everything above them by this many degrees over feet that stay put. */
  readonly upper?: number;
  /** Changes to the pose for single facings, where the same body would hide what must read. */
  readonly views?: Partial<Readonly<Record<Facing, Partial<PoseSpec>>>>;
}

/** A foot as solved: its frame at the ankle (sole ANKLE_UP below), and the side. */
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

export interface Fist {
  readonly side: Side;
  readonly at: V;
  readonly toward: V;
}

/** The weapon as solved. */
export interface Held {
  readonly where: "hand" | "ground" | "stowed";
  readonly at: V;
  readonly toward: V;
  readonly flat: V;
}

/**
 * A tool in a gather pose. `at` is the butt of the pick's haft, the pry bar's end in the hands,
 * or the middle of the scrap plate; `toward` runs along the haft or bar to the working end, or
 * across the plate from the left hand to the right; `up` is the side the pick's point is on, or
 * the plate's top edge.
 */
export interface Tool {
  readonly kind: "pick" | "bar" | "scrap";
  readonly at: V;
  readonly toward: V;
  readonly up: V;
}

/** Everything a figure is drawn over, in the body's frame or, after `turn`, the world's. */
export interface Skeleton {
  readonly family: Family;
  readonly pelvis: Basis;
  readonly chest: Basis;
  readonly head: Basis;
  readonly legs: readonly [Limb, Limb];
  readonly arms: readonly [Limb, Limb];
  /** The middle of each fist and the forearm's direction into it. */
  readonly fists: readonly [Fist, Fist];
  readonly feet: readonly [Foot, Foot];
  readonly weapon: Held;
  /** Which way the blade's shield faces, when the weapon is in the hand. */
  readonly shield: V;
  readonly drawn: boolean;
  readonly carry: boolean;
  readonly open: readonly Side[];
  readonly tool: Tool | null;
  readonly trail: V;
}

/** The pick: haft from butt to head, and the head's half-width from the haft to the point. */
export const HAFT_LONG = 70;
export const PICK_HALF = 19;
export const BAR_LONG = 98;
/** The scrap plate: across, and from its bottom edge to its top. */
export const SCRAP_WIDE = 34;
export const SCRAP_TALL = 19;
/** Where the fists sit on the haft or bar, from the butt: left, then right. */
const PICK_GRIP: readonly [number, number] = [8, 28];
const BAR_GRIP: readonly [number, number] = [4, 16];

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

/** Where the left and the right fist hold a tool. */
export function gripsOf(t: Tool): Readonly<Record<Side, V>> {
  if (t.kind === "scrap") {
    // At its top corners, so the plate hangs below the fists and its face shows under them.
    const half = SCRAP_WIDE / 2 - 4;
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
  return null;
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

/**
 * The stance: how far each foot steps out from where a pose puts it, across the hips' heading,
 * and the hips' half-spacing. It is the same in every coat, since armour is worn over the one
 * build.
 */
export const STANCE = { foot: 12, hip: 16 } as const;

const hipOf = (pelvis: Basis, side: Side): V =>
  within(pelvis, [(side === "L" ? -1 : 1) * STANCE.hip, 0, 0]);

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
  const hands: Partial<Record<Side, { at: V; elbow: V }>> = {};
  const elbows: Partial<Record<Side, V>> = {};
  for (const side of ["L", "R"] as const) {
    const h = spec.hands[side];
    if (h) hands[side] = { at: P(h.at), elbow: D(h.elbow) };
    const e = spec.elbows?.[side];
    if (e) elbows[side] = D(e);
  }
  const w = spec.weapon;
  return {
    ...spec,
    pelvis: { ...p, yaw: (p.yaw ?? 0) + deg },
    hands,
    elbows,
    ...(spec.shield ? { shield: D(spec.shield) } : {}),
    ...(spec.tool ? { tool: turnTool(spec.tool, P, D) } : {}),
    ...(spec.trail ? { trail: D(spec.trail) } : {}),
    weapon:
      w.kind === "stowed"
        ? w
        : { ...w, at: P(w.at), toward: D(w.toward), ...(w.flat ? { flat: D(w.flat) } : {}) },
  };
}

/** Joins a spec with its view for a facing; the view's weapon replaces the spec's whole. */
function withView(spec: PoseSpec, facing: Facing | undefined): PoseSpec {
  const view = facing ? spec.views?.[facing] : undefined;
  return view ? { ...spec, ...view } : spec;
}

/** Solves a pose to joints in the body's frame, for a family and a coat. */
export function skeletonOf(
  pose: Pose,
  family: Family = "blade",
  facing?: Facing,
  coat: CoatStep = 0,
  base: BaseStep = 0,
  helm: HeadStep = 0,
): Skeleton {
  const spec = turnUpper(withView(specOf(drawingFor(pose, family), family, base), facing));
  const p = spec.pelvis ?? {};
  // The feet step out with the hips, across the pelvis's heading. On the walk the hips twist a
  // little every beat, so there they step out across the body's own heading and a planted foot
  // stays put from one drawing to the next.
  const wide = STANCE.foot;
  // Plate's sabatons stand on thicker soles.
  const sole = coat === 3 ? 5 : 0;
  const walking = /^(?:walk|carry)-[lr]-/.test(pose);
  const yawX = turned(WORLD, [0, 0, 0], walking ? 0 : (p.yaw ?? 0), 0, 0).x;
  const outFoot = (b: Basis, side: Side): Basis => ({
    ...b,
    o: add(b.o, [
      yawX[0] * (side === "L" ? -1 : 1) * wide,
      yawX[1] * (side === "L" ? -1 : 1) * wide,
      sole,
    ]),
  });
  const feetFrames = {
    L: outFoot(footFrame(spec.feet.L), "L"),
    R: outFoot(footFrame(spec.feet.R), "R"),
  };
  // The pelvis sits as high as the planted legs allow, with the knees a little soft, then drops.
  let z = ANKLE_UP + THIGH + SHIN;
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
    within(chest, [0, -1, NECK_UP - 4]),
    h.yaw ?? -((c.yaw ?? 0) + (p.yaw ?? 0)),
    h.pitch ?? -((c.pitch ?? 0) + (p.pitch ?? 0)) * 0.7,
  );

  const legs = (["L", "R"] as const).map((side): Limb => {
    const root = hipOf(pelvis, side);
    const ankle = feetFrames[side].o;
    // Knees bend forward along the foot, a little outward.
    const knee =
      spec.feet[side].knee ??
      add(feetFrames[side].y, mul(feetFrames[side].x, side === "L" ? -0.2 : 0.2));
    const { joint, end } = reach(root, ankle, THIGH, SHIN, knee);
    return { side, root, joint, end };
  }) as unknown as [Limb, Limb];
  const feet = (["L", "R"] as const).map((side, i): Foot => {
    const frame = feetFrames[side];
    const leg = legs[i] as Limb;
    return { side, ankle: leg.end, frame: { ...frame, o: leg.end } };
  }) as unknown as [Foot, Foot];

  const w = spec.weapon;
  const fistAt: Partial<Record<Side, V>> = {};
  let weapon: Held;
  if (w.kind === "stowed") {
    weapon = { where: "stowed", at: [0, 0, 0], toward: [0, 0, 1], flat: [0, 1, 0] };
  } else {
    const toward = norm(w.toward);
    let hint = w.flat ?? [0, -1, 0];
    if (w.kind === "held" && w.edgeOn && facing) {
      // The head's long side along the line of sight, the way that is shortest on screen.
      const f = facingBasis(facing);
      const sight: V = norm([-SHEAR, 1, 0]);
      const along: V = [dotV(sight, f.x), dotV(sight, f.y), 0];
      hint = cross(along, toward);
    }
    const flat = norm(sub(hint, mul(toward, dotV(hint, toward))));
    weapon = { where: w.kind === "held" ? "hand" : "ground", at: w.at, toward, flat };
    if (w.kind === "held") {
      if (w.R !== undefined) fistAt.R = add(w.at, mul(toward, w.R));
      if (w.L !== undefined) fistAt.L = add(w.at, mul(toward, w.L));
    }
  }
  const grips = spec.tool ? gripsOf(spec.tool) : null;
  for (const side of ["L", "R"] as const) {
    const free = spec.hands[side];
    if (free) fistAt[side] = free.at;
    else if (grips && !fistAt[side]) fistAt[side] = grips[side];
  }

  // In a facing, the weapon and the hands on it move across the screen until it clears the head.
  if (facing && weapon.where === "hand" && w.kind === "held") {
    const dx = clearing(
      facing,
      family,
      base,
      coat,
      helm,
      head,
      weapon,
      norm(spec.trail ?? [0, -1, -0.6]),
      chest.o,
      isBlow(pose) ? CLEAR_BLOW : CLEAR,
    );
    if (dx !== 0) {
      const f = facingBasis(facing);
      const shift: V = [dx * f.x[0], dx * f.y[0], 0];
      weapon = { ...weapon, at: add(weapon.at, shift) };
      for (const side of ["L", "R"] as const) {
        const held = side === "R" ? w.R !== undefined : w.L !== undefined;
        const string = spec.drawn === true && side === "R";
        const at = fistAt[side];
        if (at && (held || string)) fistAt[side] = add(at, shift);
      }
    }
  }
  const apart = SHOULDERS[coat];
  const upperArm = UPPER_ARM;
  const forearm = FOREARM;
  const arms = (["L", "R"] as const).map((side): Limb => {
    const root = within(chest, [side === "L" ? -apart : apart, -2, SHOULDER_UP - 5]);
    const fist = fistAt[side] ?? within(pelvis, [side === "L" ? -36 : 36, 4, -26]);
    const elbow =
      spec.hands[side]?.elbow ??
      spec.elbows?.[side] ??
      ([side === "L" ? -0.6 : 0.6, -0.4, -1] as V);
    // The arm reaches for the wrist, which sits behind the fist's middle along the forearm.
    let wrist = fist;
    let solved = reach(root, wrist, upperArm, forearm, elbow);
    for (let i = 0; i < 3; i++) {
      const fore = norm(sub(fist, solved.joint));
      wrist = sub(fist, mul(fore, FIST_OUT));
      solved = reach(root, wrist, upperArm, forearm, elbow);
    }
    return { side, root, joint: solved.joint, end: solved.end };
  }) as unknown as [Limb, Limb];
  const fists = arms.map((arm): Fist => {
    const toward = norm(sub(arm.end, arm.joint));
    return { side: arm.side, at: add(arm.end, mul(toward, FIST_OUT)), toward };
  }) as unknown as [Fist, Fist];

  return {
    family,
    pelvis,
    chest,
    head,
    legs,
    arms,
    fists,
    feet,
    weapon,
    shield: norm(spec.shield ?? [-0.3, 1, 0]),
    drawn: spec.drawn ?? false,
    carry: spec.carry ?? false,
    open: spec.open ?? [],
    tool: spec.tool ?? null,
    trail: norm(spec.trail ?? [0, -1, -0.6]),
  };
}

const dotV = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Which way a spear's pennon flies from a shaft along `toward`: out from the body (`away`, from
 * the chest to the shaft), a little behind the movement, so it never streams back over the head.
 */
export function pennonOut(toward: V, trail: V, away: V): V {
  const flatAway: V = [away[0], away[1], 0];
  const out = len(flatAway) > 1 ? norm(flatAway) : trail;
  const raw = add(mul(out, 0.85), mul(trail, 0.35));
  const t = sub(raw, mul(toward, dotV(raw, toward)));
  return len(t) > 0.2 ? norm(t) : norm(cross(toward, [0, 0, 1]));
}

/**
 * The weapon kept this far clear of the head on screen: 2 px at 40 px, and a little more, since
 * the capsules only roughly follow the drawing. A blow keeps more, as its weapon moves fastest.
 */
const CLEAR = 2.6 * PX40;
const CLEAR_BLOW = 3.2 * PX40;
/** The furthest the weapon is moved across the screen to clear the head. */
const NUDGE_MOST = 70;
/**
 * A sphere of radius 1 is drawn as an ellipse: this is how far its outline reaches from the middle
 * in the screen direction (x, y), between 1 and its most, about 1.12, on a diagonal.
 */
const spread = (x: number, y: number): number =>
  Math.sqrt(x * x * (1 + SHEAR * SHEAR) - 2 * x * y * SHEAR * DEPTH + y * y * (1 + DEPTH * DEPTH));
const STRETCH = Math.sqrt(1 + SHEAR * SHEAR + DEPTH * DEPTH);

type P2 = readonly [number, number];
type Capsule = readonly [a: P2, b: P2, r: number];

/** From the nearest point of segment ab to p, on screen. */
function toSegment(p: P2, a: P2, b: P2): P2 {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return [p[0] - a[0] - dx * t, p[1] - a[1] - dy * t];
}

/**
 * The weapon as capsules in the body's frame: a segment and a radius each, generous enough to
 * hold the drawn part of every grade and fitting.
 */
function capsulesOf(
  family: Family,
  base: BaseStep,
  w: Held,
  trail: V,
  chest: V,
  view: V,
): [V, V, number][] {
  const long = WEAPON_LONG[family][base];
  const end = (k: number): V => add(w.at, mul(w.toward, k));
  switch (family) {
    case "blade": {
      const half = Math.max(BLADE_WIDE[base], 5 * PX40) / 2;
      // The guard lies across the blade as the viewer sees it, as figure.ts draws it.
      const a = cross(w.toward, view);
      const across = len(a) > 0.2 ? norm(a) : norm(w.flat);
      return [
        [end(-26), end(0), 7],
        [add(end(0), mul(across, -half - 3)), add(end(0), mul(across, half + 3)), 4.5],
        [end(0), end(long), half + 0.5],
      ];
    }
    case "maul": {
      const axis = norm(cross(w.toward, w.flat));
      const head = end(long);
      const half = MAUL_HEAD[base] / 2;
      return [
        [w.at, head, 6],
        [add(head, mul(axis, -half)), add(head, mul(axis, half)), MAUL_DEEP[base] / 2 + 2],
      ];
    }
    case "spear": {
      const caps: [V, V, number][] = [
        [w.at, end(long - 50), 6],
        [end(long - 56), end(long), base === 2 ? 22 : 17],
      ];
      if (base >= 1) {
        // The pennon, flying out from the body under the head.
        const out = pennonOut(w.toward, trail, sub(w.at, chest));
        const tie = end(long - 64);
        caps.push([tie, add(sub(tie, mul(w.toward, 20)), mul(out, base === 2 ? 56 : 44)), 12]);
      }
      return caps;
    }
    case "bow": {
      // The limbs bow away from the string and the tips recurve, as figure.ts draws them.
      const half = long / 2;
      const at = (t: number): V => {
        const bend = (1 - t * t) * half * 0.2;
        const recurve = base === 2 ? Math.max(0, Math.abs(t) - 0.8) * half * 0.7 : 0;
        return add(end(t * half), mul(w.flat, recurve - bend));
      };
      const ts = [-1, -0.8, -0.4, 0, 0.4, 0.8, 1];
      return ts.slice(1).map((t, i): [V, V, number] => [at(ts[i] as number), at(t), 11]);
    }
  }
}

/**
 * The head as capsules in its own frame, by what it wears, generous enough to hold every hair cut
 * and crest: a segment and a radius each.
 */
function headCapsules(coat: CoatStep, helm: HeadStep): [V, V, number][] {
  if (helm === 0)
    return [
      [[0, 0, 16], [0, -2, 40], 24],
      // Spikes, a topknot or a mohawk over the crown.
      [[0, 0, 44], [0, -3, 58], 16],
      [[0, -22, 30], [0, -28, -6], 9],
      [[-17, -7, 21], [-19, -7, -14], 7],
      [[17, -7, 21], [19, -7, -14], 7],
    ];
  if (coat === 3)
    return [
      [[0, 0, 6], [0, -1, 50], 22],
      [[0, 8, 54], [0, -14, 98], 12],
      [[0, -14, 98], [0, -36, 64], 10],
    ];
  if (helm === 1) {
    // The crown, and the brim as eight chords round its rim.
    const rim = (k: number): V => {
      const a = (k * Math.PI) / 4;
      return [33 * Math.cos(a), 33 * Math.sin(a) + 1, 27];
    };
    return [
      [[0, 0, 20], [0, -1, 44], 22],
      ...Array.from({ length: 8 }, (_, k): [V, V, number] => [rim(k), rim(k + 1), 3]),
    ];
  }
  // The horned helm, each horn thick at the root and thinning to the tip.
  return [
    [[0, 0, 14], [0, -1, 44], 22],
    ...([1, -1] as const).flatMap((s): [V, V, number][] => [
      [[s * 17, -2, 37], [s * 27, -4, 41], 9.5],
      [[s * 27, -4, 41], [s * 33, -6, 73], 6],
    ]),
  ];
}

/**
 * The gap on screen between two capsules, ab with radius r and cd with radius R, each drawn as a
 * segment widened by its projected sphere: negative where they overlap.
 */
function between(a: P2, b: P2, r: number, c: P2, d: P2, R: number): number {
  const cross2 = (o: P2, p: P2, q: P2): number =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  if (cross2(c, d, a) * cross2(c, d, b) < 0 && cross2(a, b, c) * cross2(a, b, d) < 0)
    return -(r + R) * STRETCH;
  let v: P2 = [0, 0];
  let least = Number.POSITIVE_INFINITY;
  for (const [p, s, t, k] of [
    [a, c, d, 1],
    [b, c, d, 1],
    [c, a, b, -1],
    [d, a, b, -1],
  ] as const) {
    const u = toSegment(p, s, t);
    const l = Math.hypot(u[0], u[1]);
    if (l < least) [least, v] = [l, [u[0] * k, u[1] * k]];
  }
  const k = least > 0 ? spread(v[0] / least, v[1] / least) : STRETCH;
  return least - (r + R) * k;
}

/**
 * How far to move the weapon across the screen, in world units along screen x, so that it stands
 * `clear` of the head in this facing: 0 if it already does.
 */
function clearing(
  facing: Facing,
  family: Family,
  base: BaseStep,
  coat: CoatStep,
  helm: HeadStep,
  head: Basis,
  w: Held,
  trail: V,
  chest: V,
  clear: number,
): number {
  const f = facingBasis(facing);
  const screen = (v: V): [number, number] => project(within(f, v));
  const heads: Capsule[] = headCapsules(coat, helm).map(([a, b, r]) => [
    screen(within(head, a)),
    screen(within(head, b)),
    r,
  ]);
  const view: V = [dotV(VIEW, f.x), dotV(VIEW, f.y), dotV(VIEW, f.z)];
  const caps: Capsule[] = capsulesOf(family, base, w, trail, chest, view).map(([a, b, r]) => [
    screen(a),
    screen(b),
    r,
  ]);
  const gap = (dx: number): number => {
    let least = Number.POSITIVE_INFINITY;
    for (const [c, d, R] of heads)
      for (const [a, b, r] of caps)
        least = Math.min(least, between([a[0] + dx, a[1]], [b[0] + dx, b[1]], r, c, d, R));
    return least;
  };
  if (gap(0) >= clear) return 0;
  // Away from the head on the side the weapon's middle is on, unless the other way is shorter.
  let best = 0;
  let most = gap(0);
  for (let d = 1; d <= NUDGE_MOST; d += 1)
    for (const s of [1, -1]) {
      const g = gap(s * d);
      if (g >= clear) return s * d;
      if (g > most) {
        most = g;
        best = s * d;
      }
    }
  return best;
}

/** A skeleton turned to a facing, every point and axis in world coordinates. */
export function turn(s: Skeleton, facing: Facing): Skeleton {
  const f = facingBasis(facing);
  const P = (v: V): V => within(f, v);
  const D = (v: V): V => dir(f, v);
  const B = (b: Basis): Basis => ({ o: P(b.o), x: D(b.x), y: D(b.y), z: D(b.z) });
  const L = (l: Limb): Limb => ({ ...l, root: P(l.root), joint: P(l.joint), end: P(l.end) });
  return {
    ...s,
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
    weapon: {
      ...s.weapon,
      at: P(s.weapon.at),
      toward: D(s.weapon.toward),
      flat: D(s.weapon.flat),
    },
    shield: D(s.shield),
    tool: s.tool ? turnTool(s.tool, P, D) : null,
    trail: D(s.trail),
  };
}

/** The weapon's far end: the blade's tip, the maul head's middle, the spear's point, the bow's top. */
export function weaponEnd(s: Skeleton, base: BaseStep): V {
  const long = WEAPON_LONG[s.family][base];
  const k = s.family === "bow" ? long / 2 : long;
  return add(s.weapon.at, mul(s.weapon.toward, k));
}

/** The distance between two points, for tests. */
export const apart = (a: V, b: V): number => len(sub(a, b));

// The poses. Every hand on the weapon is given by where it closes on it.

/**
 * The stand: the weight on the right leg, under the body, and the left out ahead with its heel
 * a little off the ground, so its knee eases. With the stance the feet are about 10 px apart.
 */
const STAND_FEET: PoseSpec["feet"] = {
  L: { at: [-25, 20], yaw: 14, pivot: "toe", pitch: -10 },
  R: { at: [21, -8], yaw: -12 },
};

/** Free hands: hanging by the thigh, a little forward. */
const HANG_R = { at: [36, 8, 100] as V, elbow: [0.5, -0.5, -1] as V };
const HANG_L = { at: [-36, 8, 100] as V, elbow: [-0.5, -0.5, -1] as V };

/**
 * Where each family's weapon rests, in the body's frame (x right, y forward, z up): a point and a
 * direction (the art brief on #932). The blade stands upright at the right shoulder, the point is
 * the guard and the direction the blade's. The maul stands on its head by the lead foot with the
 * left hand on the butt: the point is the head's middle and the second triple the butt. The spear
 * stands upright by the right boot: the butt and the shaft. The bow is upright in the left hand:
 * the grip and the upper limb. `all` is the drawing for every facing that has no view of its
 * own. The views keep each weapon 2 px clear of the head and the crest at 40 px where `all` would
 * cross them on screen: in a three-quarter view forward and sideways can cancel out, and in a
 * side view sideways becomes depth.
 */
type Place = readonly [x: number, y: number, z: number, tx: number, ty: number, tz: number];
const CARRY_PLACES: Readonly<
  Record<Family, { readonly all: Place; readonly views: Partial<Record<Facing, Place>> }>
> = {
  blade: {
    all: [40, 14, 150, 0, -0.06, 1],
    views: {},
  },
  maul: {
    all: [-46, 36, 0, -30, 22, 156],
    views: {},
  },
  spear: {
    all: [46, 30, 5, 0, 0, 1],
    views: {},
  },
  bow: {
    all: [-44, 30, 124, 0, 0.08, 1],
    views: {},
  },
};

/** A family's carried weapon, from its place. */
function placed(family: Family, base: BaseStep, p: Place): WeaponSpec {
  const at: V = [p[0], p[1], p[2]];
  switch (family) {
    case "blade":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [1, -0.4, 0], R: -6 };
    case "maul": {
      // The head rests on the ground: its middle stands its own half-height up, and a little
      // more for the tilt of the haft.
      const head: V = [p[0], p[1], MAUL_DEEP[base] / 2 + 6];
      const butt: V = [p[3], p[4], p[5]];
      const toward = norm(sub(head, butt));
      const long = WEAPON_LONG.maul[base];
      return {
        kind: "held",
        at: sub(head, mul(toward, long)),
        toward,
        flat: [1, 0, 0],
        L: 8,
        edgeOn: true,
      };
    }
    case "spear":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [1, 0, 0], R: 132 };
    case "bow":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [0.5, -1, 0], L: 0 };
  }
}

/**
 * Each family's carry, standing, so that in black it names the family. The blade is upright at
 * the right shoulder, the shield on the far arm with its face to the viewer. The maul stands on
 * its head by the lead foot, the left hand on the butt. The spear stands upright in the right
 * hand with its butt by the right boot and its head above the crest. The bow is upright in the
 * left hand, the string toward the archer. The hands' places are given by the weapon.
 */
function carrySpec(
  family: Family,
  base: BaseStep,
): Pick<PoseSpec, "weapon" | "hands" | "elbows" | "shield" | "views"> {
  const { all, views } = CARRY_PLACES[family];
  const weapon = placed(family, base, all);
  const byView = Object.fromEntries(
    Object.entries(views).map(([facing, p]) => [
      facing,
      { weapon: placed(family, base, p as Place) },
    ]),
  ) as NonNullable<PoseSpec["views"]>;
  switch (family) {
    case "blade":
      return {
        weapon,
        hands: { L: { at: [-40, 22, 122], elbow: [-1, -0.3, -0.6] } },
        elbows: { R: [0.8, -0.4, -0.7] },
        shield: [-0.75, 0.66, 0],
        views: byView,
      };
    case "maul":
      return {
        weapon,
        hands: { R: HANG_R },
        elbows: { L: [-0.8, -0.3, -0.7] },
        views: byView,
      };
    case "spear":
      return { weapon, hands: { L: HANG_L }, elbows: { R: [1, -0.4, -0.5] }, views: byView };
    case "bow":
      return { weapon, hands: { R: HANG_R }, elbows: { L: [-1, 0, -0.4] }, views: byView };
  }
}

/**
 * One drawing of the walk. `lead` is the foot stepping forward; `beat` is contact, down,
 * passing or up. The free arm swings against the legs; the weapon is carried as it is standing,
 * but the maul, which stands on its head at rest, is carried low in the left hand.
 */
function walkSpec(
  lead: Side,
  beat: number,
  carry: boolean,
  family: Family,
  base: BaseStep,
): PoseSpec {
  const back: Side = lead === "L" ? "R" : "L";
  const x = (side: Side): number => (side === "L" ? -8 : 8);
  const toe = (side: Side): number => (side === "L" ? 6 : -6);
  // Feet move back under the body through the step, as the body moves on over them.
  const pair: [FootSpec, FootSpec] = (
    [
      [
        { at: [x(lead), 36], pitch: 16, pivot: "heel" },
        { at: [x(back), -36], pitch: -24, pivot: "toe" },
      ],
      [{ at: [x(lead), 18] }, { at: [x(back), -26], pitch: -34, pivot: "toe", lift: 8 }],
      [{ at: [x(lead), -3] }, { at: [x(back), 6], pitch: -8, lift: 22 }],
      [
        { at: [x(lead), -3], pitch: -14, pivot: "toe" },
        { at: [x(back), 27], pitch: 6, lift: 10 },
      ],
    ] as const
  )[beat] as [FootSpec, FootSpec];
  const leadFoot: FootSpec = { ...pair[0], yaw: toe(lead) };
  const backFoot: FootSpec = { ...pair[1], yaw: toe(back) };
  const feet: Record<Side, FootSpec> =
    lead === "L" ? { L: leadFoot, R: backFoot } : { L: backFoot, R: leadFoot };
  const swing = [lead === "L" ? -1 : 1, lead === "L" ? -0.6 : 0.6, 0, lead === "L" ? 0.5 : -0.5][
    beat
  ] as number;
  const twist = lead === "L" ? 6 : -6;
  const held = family === "maul" ? lowMaul(base) : carrySpec(family, base);
  const hands: Partial<Record<Side, { at: V; elbow: V }>> = { ...held.hands };
  // A free hand swings: the left with the spear, the right with the bow and the maul.
  const swingHand = (side: Side): { at: V; elbow: V } => {
    const s = side === "L" ? -1 : 1;
    const k = side === "L" ? swing : -swing;
    return {
      at: [s * (34 - Math.abs(k) * 2), 8 + k * 30, 102 + Math.abs(k) * 8],
      elbow: [s * 0.5, -1, -0.4],
    };
  };
  if (family === "spear") hands.L = swingHand("L");
  if (family === "bow" || family === "maul") hands.R = swingHand("R");
  return {
    pelvis: { drop: [3, 8, 0, -1][beat] as number, pitch: 3, yaw: -twist * 0.6 },
    chest: { pitch: 5, yaw: twist },
    feet,
    ...held,
    hands,
    carry,
    trail: [0, -1, -0.3],
  };
}

/**
 * The maul on the walk: hanging in the left hand by the middle of the haft, the head low and
 * forward outside the left leg with its long side along the stride, the butt up behind the hand.
 * The hand holds the haft a set way above the head, so a longer haft rises further behind it.
 */
function lowMaul(base: BaseStep): Pick<PoseSpec, "weapon" | "hands" | "elbows"> {
  const grip: V = [-38, 14, 106];
  const toward = norm([-0.3, 0.4, -0.87]);
  return {
    weapon: {
      kind: "held",
      at: sub(grip, mul(toward, WEAPON_LONG.maul[base] - 66)),
      toward,
      flat: [1, 0, 0],
      L: WEAPON_LONG.maul[base] - 66,
      edgeOn: true,
    },
    hands: {},
    elbows: { L: [-0.6, -0.5, -0.8] },
  };
}

const kneelingFoot = (x: number, y: number, yaw = 0): FootSpec => ({
  at: [x, y],
  yaw,
  pitch: -75,
  pivot: "toe",
  lift: 3,
});

/** The weapon lying on the ground beside a body, by family. */
function dropped(family: Family, at: V, toward: V): WeaponSpec {
  return { kind: "ground", at, toward: family === "bow" ? toward : toward, flat: [0, 0, 1] };
}

/** The weapon held low in the hand that carries it: the right, or the left for the bow. */
function low(
  family: Family,
  base: BaseStep,
  right: V,
  toward: V,
): Pick<PoseSpec, "weapon" | "hands"> {
  const long = WEAPON_LONG[family][base];
  switch (family) {
    case "blade":
      return {
        weapon: {
          kind: "held",
          at: add(right, mul(norm(toward), 6)),
          toward,
          flat: [0, 0, 1],
          R: -6,
        },
        hands: {},
      };
    case "maul":
      return {
        weapon: {
          kind: "held",
          at: sub(right, mul(norm(toward), long * 0.62)),
          toward,
          flat: [0, 0, 1],
          R: long * 0.62,
        },
        hands: {},
      };
    case "spear":
      return {
        weapon: {
          kind: "held",
          at: sub(right, mul(norm(toward), long * 0.4)),
          toward,
          flat: [1, 0, 0],
          R: long * 0.4,
        },
        hands: {},
      };
    case "bow":
      return {
        weapon: {
          kind: "held",
          at: [-right[0], right[1], right[2]],
          toward: [-toward[0], toward[1], toward[2]],
          flat: [1, 0, 0],
          L: 0,
        },
        hands: {},
      };
  }
}

function hitSpec(family: Family, base: BaseStep, carry: boolean): PoseSpec {
  const knocked = low(
    family,
    base,
    [44, -10, 96],
    family === "blade" ? [0.3, -0.7, -0.55] : [0.2, -0.5, 0.8],
  );
  return {
    pelvis: { x: 3, y: -12, z: 106, yaw: 4 },
    chest: { yaw: 18, pitch: -17 },
    head: { yaw: -22, pitch: 24 },
    feet: {
      L: { at: [-15, 40], yaw: 8 },
      R: { at: [18, -28], yaw: -26 },
    },
    ...knocked,
    hands: {
      ...(family === "bow"
        ? { R: { at: [28, 20, 186], elbow: [0.6, 0.2, -1] } }
        : { L: { at: [-10, 20, 186], elbow: [-0.6, 0.2, -1] } }),
    },
    elbows: { R: [0.7, -0.7, -0.4], L: [-0.7, -0.7, -0.4] },
    shield: [-0.6, 0.6, 0.5],
    carry,
    trail: [0, -1, -0.2],
  };
}

function fallSpec(family: Family, carry: boolean): PoseSpec {
  return {
    pelvis: { y: -20, z: 50, pitch: 15 },
    chest: { pitch: 35 },
    head: { pitch: 15 },
    feet: { L: kneelingFoot(-15, -30, 6), R: kneelingFoot(15, -30, -6) },
    hands: {
      L: { at: [-30, 52, 8], elbow: [-1, -0.2, -0.3] },
      R: { at: [32, 34, 18], elbow: [1, -0.4, -0.2] },
    },
    open: ["R"],
    weapon: dropped(family, [44, -8, 5], [0.15, 1, 0]),
    carry,
  };
}

function downSpec(family: Family, carry: boolean): PoseSpec {
  return {
    pelvis: { y: -20, z: 15, pitch: 90 },
    chest: { pitch: -14, roll: 4 },
    head: { pitch: 0 },
    feet: {
      L: { at: [-18, -142], pitch: -90, pivot: "toe", lift: 3 },
      R: { at: [32, -120], yaw: -30, pitch: -90, pivot: "toe", lift: 3, knee: [1, 0.1, 0] },
    },
    hands: {
      L: { at: [-34, 96, 10], elbow: [-1, -0.1, 0.4] },
      R: { at: [54, 110, 6], elbow: [1, 0, -0.2] },
    },
    open: ["R"],
    weapon: dropped(family, [76, 150, 5], [0.25, 0.97, 0]),
    carry,
  };
}

function riseSpec(family: Family, base: BaseStep, carry: boolean): PoseSpec {
  const held = low(family, base, [30, 48, 22], [0, 1, 0.1]);
  return {
    pelvis: { z: 42, pitch: 10 },
    chest: { pitch: 20 },
    head: { pitch: -30 },
    feet: { L: { at: [-18, 48], yaw: 6 }, R: kneelingFoot(15, -98, -8) },
    ...held,
    hands:
      family === "bow"
        ? { R: { at: [36, 50, 8], elbow: [1, -0.3, 0] } }
        : { L: { at: [-36, 52, 8], elbow: [-1, -0.3, 0] } },
    elbows: { R: [1, -0.3, 0], L: [-1, -0.3, 0] },
    carry,
  };
}

const KNEEL = (carry: boolean): PoseSpec => ({
  pelvis: { z: 64, pitch: 15 },
  chest: { pitch: 21 },
  head: { pitch: 20 },
  feet: { L: { at: [-18, 46], yaw: 6 }, R: kneelingFoot(15, -82, -8) },
  hands: {
    L: { at: [-18, 76, 36], elbow: [-1, -0.2, -0.5] },
    R: { at: [18, 76, 36], elbow: [1, -0.2, -0.5] },
  },
  weapon: { kind: "stowed" },
  carry,
  views: {
    // From straight behind the lean runs along the line of sight, so the kneel turns a little and
    // the bent back shows.
    N: { upper: -30 },
  },
});

/** The view from behind for a work drawing whose tool the body covers. */
const FROM_BEHIND: PoseSpec["views"] = { N: { upper: -35 } };

const SEAM_FEET: PoseSpec["feet"] = {
  L: { at: [-12, 28], yaw: 8 },
  R: { at: [14, -26], yaw: -22 },
};
const SEAM_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 4, pitch: -3 },
  chest: { pitch: -7 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, 0.3, -0.2], L: [-1, 0.5, -0.3] },
  weapon: { kind: "stowed" },
  tool: pick([14, 4, 254], [0.12, -0.75, 0.65], [0, 0.6, 0.8]),
  carry,
});
const SEAM_B = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 16, pitch: 6 },
  chest: { pitch: 31 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, -0.4, -0.3], L: [-1, -0.4, -0.3] },
  weapon: { kind: "stowed" },
  tool: pick([6, 88, 92], [0.04, 0.67, -0.74], [0, -0.74, -0.67]),
  views: FROM_BEHIND,
  carry,
});

/** The plate with its middle at `at`, turned `deg` from square and its top tipped `tilt` back. */
function plate(at: V, deg: number, tilt: number): Tool {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))];
  return { kind: "scrap", at, toward: [c, -s, 0], up: [-s * st, -c * st, ct] };
}
const PILE_FEET: PoseSpec["feet"] = {
  L: { at: [-14, 18], yaw: 10 },
  R: { at: [14, -16], yaw: -16 },
};
const PILE_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -2, z: 92, pitch: 70 },
  chest: { pitch: 6 },
  head: { pitch: -46 },
  feet: PILE_FEET,
  hands: {
    L: { at: [-18, 72, 28], elbow: [-1, -0.4, 0] },
    R: { at: [18, 72, 28], elbow: [1, -0.4, 0] },
  },
  weapon: { kind: "stowed" },
  views: { N: { upper: -35, pelvis: { y: -2, z: 92, pitch: 46 }, chest: { pitch: 26 } } },
  carry,
});
const PILE_B = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 6, pitch: -2 },
  chest: { pitch: -6 },
  feet: PILE_FEET,
  hands: {},
  elbows: { R: [1, -0.6, -0.5], L: [-1, -0.6, -0.5] },
  weapon: { kind: "stowed" },
  tool: plate([36, 40, 114], 0, 20),
  views: {
    E: { tool: plate([2, 40, 112], 45, 15) },
    W: { tool: plate([-2, 40, 112], -45, 15) },
    N: {
      upper: -35,
      tool: { kind: "scrap", at: [14, 40, 128], toward: [0.93, -0.37, 0], up: [0, -0.15, 1] },
    },
  },
  carry,
});
const CHEST_FEET: PoseSpec["feet"] = {
  L: { at: [-11, 27], yaw: 8 },
  R: { at: [13, -26], yaw: -20 },
};
/** The pry bar's tip under the lid, the same point in both drawings. */
const LID: V = [5, 100, 60];
const HEAVE: V = [0, Math.cos(rad(12)), -Math.sin(rad(12))];
const CHEST_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -5, drop: 6 },
  chest: { pitch: -2 },
  feet: CHEST_FEET,
  hands: {},
  elbows: { R: [1, -0.5, -0.6], L: [-1, -0.5, -0.6] },
  weapon: { kind: "stowed" },
  tool: prybar(sub(LID, mul(norm([0, 0.6, -0.8]), BAR_LONG)), [0, 0.6, -0.8]),
  views: FROM_BEHIND,
  carry,
});
const CHEST_B = (carry: boolean): PoseSpec => ({
  pelvis: { y: -32, z: 92, pitch: 6 },
  chest: { pitch: 27 },
  feet: CHEST_FEET,
  hands: {},
  elbows: { R: [1, -0.3, 0.1], L: [-1, -0.3, 0.1] },
  weapon: { kind: "stowed" },
  tool: prybar(sub(LID, mul(HEAVE, BAR_LONG)), HEAVE),
  views: FROM_BEHIND,
  carry,
});

/**
 * The pickup: a dip with the left arm straight down to the drop, the back straight and the head
 * up; the weapon low in the right hand, the blade and the bow hanging point down and the maul
 * and the spear trailing up behind (art.md, section 10, Loot, rule 7).
 */
function takeSpec(family: Family, base: BaseStep, carry: boolean): PoseSpec {
  const down: V = family === "blade" ? [0.1, 0.1, -1] : [0.1, -0.5, 0.86];
  const held =
    family === "bow"
      ? {
          weapon: {
            kind: "held",
            at: [34, 12, 104],
            toward: [0.1, 0.1, -1],
            flat: [1, 0, 0],
          } as WeaponSpec,
          hands: { R: { at: [34, 12, 104] as V, elbow: [0.6, -0.4, -1] as V } },
        }
      : low(family, base, [34, 12, 104], down);
  return {
    pelvis: { y: -4, drop: 30, pitch: 6 },
    chest: { pitch: 30 },
    head: { pitch: -15 },
    feet: {
      L: { at: [-14, 36], yaw: 8 },
      R: { at: [15, -18], yaw: -18 },
    },
    ...held,
    hands: { ...held.hands, L: { at: [-24, 70, 40], elbow: [-0.6, -0.6, -0.4] } },
    elbows: { R: [0.6, -0.4, -1] },
    carry,
  };
}

/** The guard after any blow: the family's weapon up and ready, from a wider stance. */
function guardSpec(family: Family, base: BaseStep): PoseSpec {
  const ready: Pick<PoseSpec, "weapon" | "hands" | "elbows" | "shield"> =
    family === "maul"
      ? {
          // Both hands on the haft, the head held out in front at the chest, ready to swing up.
          weapon: {
            kind: "held",
            at: [22, 8, 96],
            toward: norm([-0.6, 0.6, 0.3]),
            flat: [0, 0, 1],
            R: 12,
            L: 52,
          },
          hands: {},
          elbows: { R: [1, -0.3, -0.6], L: [-0.6, -0.6, -0.8] },
        }
      : carrySpec(family, base);
  return {
    pelvis: { drop: 9, yaw: -6 },
    chest: { yaw: -4, pitch: 4 },
    feet: { L: { at: [-24, 24], yaw: 14 }, R: { at: [24, -20], yaw: -22 } },
    ...ready,
  };
}

/** The lunge's feet, shared by every family's contact. */
const LUNGE_FEET: PoseSpec["feet"] = {
  L: { at: [-14, 46], yaw: 6 },
  R: { at: [18, -40], yaw: -34 },
};
/** The coil's feet: the weight back on the right. */
const COIL_FEET: PoseSpec["feet"] = {
  L: { at: [-15, 32], yaw: 10 },
  R: { at: [17, -28], yaw: -30 },
};

/** A family's blow drawings. */
function blowSpec(pose: Pose, family: Family, base: BaseStep): PoseSpec {
  switch (family) {
    case "blade":
      switch (pose) {
        // The forehand: drawn back over the right shoulder, spine back, the shield forward.
        case "coil":
          return {
            pelvis: { x: 3, y: -8, drop: 6, yaw: -8 },
            chest: { yaw: -30, pitch: -14 },
            head: { yaw: 36, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [44, -12, 226],
              toward: [0.3, -0.55, 0.78],
              flat: [1, 0, 0.3],
              R: -6,
            },
            hands: { L: { at: [-30, 40, 148], elbow: [-1, -0.2, -0.5] } },
            elbows: { R: [1, -0.3, -0.3] },
            shield: [-0.2, 1, 0.1],
            trail: [0, -1, -0.2],
          };
        // At full reach: the blade level ahead in the right hand, the shield back by the hip.
        case "contact":
          return {
            pelvis: { x: -2, y: 8, drop: 3, yaw: 8 },
            chest: { yaw: 22, pitch: 16 },
            head: { yaw: -26, pitch: -14 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [18, 92, 146],
              toward: [-0.32, 0.92, -0.2],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-36, 8, 120], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [1, -0.2, -0.6] },
            shield: [-0.8, 0.5, 0],
            trail: [0, -1, -0.1],
            views: {
              N: { upper: -35 },
              S: { upper: 25 },
            },
          };
        // Carried past the target, low across the body to the left.
        case "follow":
          return {
            pelvis: { y: 2, drop: 8, yaw: 10 },
            chest: { yaw: 34, pitch: 12 },
            head: { yaw: -34, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [-10, 64, 108],
              toward: [-0.8, 0.3, -0.5],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, -4, 128], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [0.6, -0.6, -0.6] },
            shield: [-0.9, 0.2, 0],
            trail: [-0.2, -1, -0.1],
          };
        // The backhand: drawn back across the body over the left shoulder.
        case "back-coil":
          return {
            pelvis: { x: -2, y: -8, drop: 6, yaw: 8 },
            chest: { yaw: 30, pitch: -12 },
            head: { yaw: -36, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [-30, 12, 220],
              toward: [-0.5, -0.45, 0.74],
              flat: [1, 0, 0.3],
              R: -6,
            },
            hands: { L: { at: [-40, 16, 130], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [0.4, 0.3, -0.8] },
            shield: [-0.6, 0.8, 0],
            trail: [0, -1, -0.2],
          };
        case "back-contact":
          return {
            pelvis: { x: 2, y: 8, drop: 3, yaw: -8 },
            chest: { yaw: -22, pitch: 16 },
            head: { yaw: 26, pitch: -14 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [14, 94, 152],
              toward: [0.36, 0.9, -0.2],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, 0, 120], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [1, -0.2, -0.6] },
            shield: [-0.9, 0.3, 0],
            trail: [0, -1, -0.1],
            views: { N: { upper: -35 }, S: { upper: -25 } },
          };
        case "back-follow":
          return {
            pelvis: { y: 2, drop: 8, yaw: -10 },
            chest: { yaw: -34, pitch: 12 },
            head: { yaw: 34, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [52, 54, 114],
              toward: [0.82, 0.25, -0.5],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, -4, 128], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [1, -0.4, -0.6] },
            shield: [-0.9, 0.2, 0],
            trail: [0.2, -1, -0.1],
          };
      }
      break;
    case "maul":
      switch (pose) {
        // Both hands on the haft, swung back and up behind the right shoulder, leaning back.
        case "lift":
          return {
            pelvis: { x: 3, y: -10, drop: 8, yaw: -10 },
            chest: { yaw: -28, pitch: -14 },
            head: { yaw: 34, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [26, 18, 124],
              toward: [0.6, -0.45, 0.66],
              flat: [0, 0, 1],
              R: 14,
              L: 46,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.5], L: [-0.4, 0.6, -0.8] },
            trail: [0, -1, -0.2],
          };
        // Raised over the head in front, the spine upright, both hands high.
        case "top":
          return {
            pelvis: { y: -4, drop: 5 },
            chest: { pitch: -4 },
            head: { pitch: 6 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [12, 34, 190],
              toward: [0.05, -0.35, 0.94],
              flat: [0, 1, 0],
              R: 12,
              L: 38,
            },
            hands: {},
            elbows: { R: [1, 0.2, -0.3], L: [-1, 0.2, -0.3] },
            trail: [0, -1, -0.3],
          };
        // Down at full reach, the head on the ground ahead, both hands low on the haft.
        case "contact":
          return {
            pelvis: { x: -2, y: 10, drop: 18, yaw: 4 },
            chest: { yaw: 6, pitch: 30 },
            head: { yaw: -8, pitch: -26 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [6, 50, 112],
              toward: [-0.04, 0.88, -0.48],
              flat: [0, 0, 1],
              R: 12,
              L: 40,
            },
            hands: {},
            elbows: { R: [1, -0.3, -0.5], L: [-1, -0.3, -0.5] },
            trail: [0, -1, 0],
            views: { N: { upper: -35 }, S: { upper: 25 } },
          };
        // Carried through, the head swung low past the left boot.
        case "follow":
          return {
            pelvis: { y: 4, drop: 12, yaw: 10 },
            chest: { yaw: 26, pitch: 22 },
            head: { yaw: -26, pitch: -16 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [18, 36, 106],
              toward: [-0.75, 0.45, -0.4],
              flat: [0, 0, 1],
              R: 10,
              L: 36,
            },
            hands: {},
            elbows: { R: [0.8, -0.5, -0.5], L: [-1, -0.2, -0.6] },
            trail: [-0.2, -1, -0.1],
          };
      }
      break;
    case "spear":
      switch (pose) {
        // Drawn back for the thrust, both hands on the shaft, the point ahead and up.
        case "coil":
          return {
            pelvis: { x: 3, y: -10, drop: 8, yaw: -12 },
            chest: { yaw: -26, pitch: -10 },
            head: { yaw: 30 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [34, -84, 130],
              toward: [-0.12, 0.98, 0.14],
              flat: [0, 0, 1],
              R: 96,
              L: 154,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.4], L: [-1, -0.2, -0.6] },
            trail: [0, -1, -0.2],
          };
        // The thrust: the shaft level at full reach, both hands on it.
        case "contact":
          return {
            pelvis: { x: -2, y: 10, drop: 5, yaw: 6 },
            chest: { yaw: 14, pitch: 14 },
            head: { yaw: -16, pitch: -12 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [16, -72, 136],
              toward: [-0.06, 1, -0.02],
              flat: [0, 0, 1],
              R: 118,
              L: 172,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.6], L: [-1, -0.2, -0.6] },
            trail: [0, -1, 0],
            views: { N: { upper: -40 }, S: { upper: 30 } },
          };
        // Drawn back after the thrust, the point dropping.
        case "follow":
          return {
            pelvis: { y: 2, drop: 8, yaw: 4 },
            chest: { yaw: 6, pitch: 8 },
            head: { yaw: -6, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [28, -66, 150],
              toward: [-0.1, 0.97, -0.2],
              flat: [0, 0, 1],
              R: 104,
              L: 156,
            },
            hands: {},
            elbows: { R: [1, -0.3, -0.5], L: [-1, -0.2, -0.6] },
            trail: [0, -1, -0.1],
          };
      }
      break;
    case "bow":
      switch (pose) {
        // The draw: the bow out ahead at shoulder height in the left fist, the string drawn back
        // to the right cheek.
        case "draw":
          return {
            pelvis: { y: -2, drop: 5, yaw: -40 },
            chest: { yaw: -40, pitch: -2 },
            head: { yaw: 80, pitch: 0 },
            feet: { L: { at: [-12, 28], yaw: 0 }, R: { at: [18, -20], yaw: -60 } },
            weapon: {
              kind: "held",
              at: [-70, 64, 176],
              toward: [-0.05, 0.15, 1],
              flat: [0.7, -0.7, 0],
              L: 0,
            },
            hands: { R: { at: [6, -2, 190], elbow: [1, -0.5, 0.1] } },
            elbows: { L: [-1, 0, -0.2] },
            drawn: true,
            trail: [0, -1, -0.2],
            views: { N: { upper: -30 }, S: { upper: 30 } },
          };
        // The loose: the string back at rest, the right hand flung back open.
        case "loose":
          return {
            pelvis: { y: -2, drop: 5, yaw: -40 },
            chest: { yaw: -40, pitch: -2 },
            head: { yaw: 80, pitch: 0 },
            feet: { L: { at: [-12, 28], yaw: 0 }, R: { at: [18, -20], yaw: -60 } },
            weapon: {
              kind: "held",
              at: [-70, 64, 176],
              toward: [-0.05, 0.15, 1],
              flat: [0.7, -0.7, 0],
              L: 0,
            },
            hands: { R: { at: [26, -46, 186], elbow: [1, -0.3, -0.4] } },
            elbows: { L: [-1, 0, -0.2] },
            open: ["R"],
            trail: [0, -1, -0.2],
            views: { N: { upper: -30 }, S: { upper: 30 } },
          };
      }
      break;
  }
  return { ...STAND_BASE, ...carrySpec(family, base) };
}

const STAND_BASE: PoseSpec = {
  pelvis: { x: 5, drop: 1, yaw: -4, roll: -3 },
  chest: { yaw: 4, roll: 3 },
  feet: STAND_FEET,
  hands: {},
  weapon: { kind: "stowed" },
};

const bare = (pose: Pose): { name: string; carry: boolean } =>
  pose.startsWith("carry-") ? { name: pose.slice(6), carry: true } : { name: pose, carry: false };

const specCache = new Map<string, PoseSpec>();

/** The spec of a pose for a family. */
function specOf(pose: Pose, family: Family, base: BaseStep): PoseSpec {
  const key = `${pose}/${family}/${base}`;
  const hit = specCache.get(key);
  if (hit) return hit;
  const { name, carry } = bare(pose);
  let spec: PoseSpec;
  const walk = /^(?:walk|carry)-([lr])-(contact|down|passing|up)$/.exec(pose);
  if (walk) {
    spec = walkSpec(
      walk[1] === "l" ? "L" : "R",
      ["contact", "down", "passing", "up"].indexOf(walk[2] as string),
      pose.startsWith("carry-"),
      family,
      base,
    );
  } else if (name === "stand") {
    const held = carrySpec(family, base);
    spec = { ...STAND_BASE, ...held, carry, ...(carry && family !== "maul" ? {} : {}) };
  } else if (name === "guard") spec = guardSpec(family, base);
  else if (isBlow(name)) spec = blowSpec(name as Pose, family, base);
  else if (name === "hit") spec = hitSpec(family, base, carry);
  else if (name === "fall") spec = fallSpec(family, carry);
  else if (name === "down") spec = downSpec(family, carry);
  else if (name === "rise") spec = riseSpec(family, base, carry);
  else if (name === "kneel") spec = KNEEL(carry);
  else if (name === "take") spec = takeSpec(family, base, carry);
  else if (name === "seam-a") spec = SEAM_A(carry);
  else if (name === "seam-b") spec = SEAM_B(carry);
  else if (name === "pile-a") spec = PILE_A(carry);
  else if (name === "pile-b") spec = PILE_B(carry);
  else if (name === "chest-a") spec = CHEST_A(carry);
  else if (name === "chest-b") spec = CHEST_B(carry);
  else spec = { ...STAND_BASE, ...carrySpec(family, base) };
  specCache.set(key, spec);
  return spec;
}

/** Whether a pose bends the body over its work or its wound, so the scabbard hangs from the belt. */
export const bends = (pose: Pose): boolean => isHurt(pose) || isGather(pose);

void cross;
