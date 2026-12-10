// The citizen's poses (#853), written once in the body's own frame (x right,
// y forward, z up, sole to crown 250 units) and solved to a skeleton. A facing
// turns the solved skeleton about the vertical; nothing is flipped, so the
// right hand is the weapon hand, the bow is in the left, the shield is on the
// left arm and the scabbard on the left hip whichever way the citizen faces.
//
// The body is 3.5 heads tall: short thick legs, a broad chest, big fists and
// boots, and a head that is a little under a third of the figure. What it
// holds and how depends on its weapon family, so a pose that holds a weapon is
// written for each family.

import type { Family, WorkSite } from "@idlin/sim";
import type { BaseStep, CoatStep } from "./look.ts";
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
export const THIGH = 41;
export const SHIN = 36;
export const ANKLE_UP = 12;
export const UPPER_ARM = 34;
export const FOREARM = 30;
/** From the wrist to the middle of the fist. */
export const FIST_OUT = 9;
/** The fist's radius: 4 px across at 40 px. */
export const FIST_R = 13;
/** The boot: the heel and the toe from the ankle, along the foot. */
export const HEEL_BACK = 12;
export const TOE_OUT = 27;
/** The waist (the rib cage's origin) above the hip joints, and the neck above the waist. */
const WAIST_UP = 20;
export const SHOULDER_UP = 50;
export const NECK_UP = 58;
/** The head: the skull's half-width and its height from the neck to the crown (hair aside). */
export const HEAD_HALF = 25;
export const HEAD_UP = 76;
/** A head's height, the measure the weapons are given in: the skull with its hair. */
export const HEAD = 72;

/**
 * Half the distance between the shoulder joints by coat: two head widths in a tunic, 2.2 in the
 * jack, 2.4 in mail and in plate, whose pauldrons then stand past the head on both sides.
 */
export const SHOULDERS: Readonly<Record<CoatStep, number>> = { 0: 48, 1: 53, 2: 58, 3: 58 };

/** Each family's three bases, from the hand's grip to the far end, in units. */
export const WEAPON_LONG: Readonly<Record<Family, readonly [number, number, number]>> = {
  // The blade from the guard to the tip: 1.4, 1.75 and 2.1 heads.
  blade: [100, 126, 152],
  // The haft from the butt to the head's middle.
  maul: [124, 132, 140],
  // From the butt to the spearhead's point: 1.2, 1.35 and 1.5 times the figure.
  spear: [300, 338, 375],
  // The bow from tip to tip: 2, 2.4 and 2.8 heads.
  bow: [144, 172, 200],
};

/** The maul's head across and along the haft, by base. */
export const MAUL_HEAD: readonly [number, number, number] = [50, 62, 70];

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
 * The stance by coat: how far each foot steps out from where a pose puts it, across the hips'
 * heading, and the hips' half-spacing. The legs stand apart by at least a leg's width in every
 * coat, wider as the armour bulks up.
 */
export const STANCE: Readonly<Record<CoatStep, { readonly foot: number; readonly hip: number }>> = {
  0: { foot: 10, hip: 18 },
  1: { foot: 11, hip: 19 },
  2: { foot: 20, hip: 28 },
  3: { foot: 34, hip: 34 },
};
/**
 * Mail and plate: the sole's lift, the waist and the neck above it, the shoulder joint, the arm's
 * two lengths, and how far a held weapon and the free hands move out, forward and up to clear the
 * bigger chest. The neck is low, so the head sits down between the pauldrons: their tops come to
 * the chin at mail and the eye slit at plate.
 */
export const HEAVY = {
  2: {
    sole: 0,
    waist: 24,
    neck: 39,
    shoulderX: 64,
    shoulderZ: 50,
    upper: 38,
    fore: 33,
    dx: 22,
    dy: 22,
    dz: 10,
  },
  3: {
    sole: 8,
    waist: 28,
    neck: 50,
    shoulderX: 70,
    shoulderZ: 56,
    upper: 42,
    fore: 36,
    dx: 30,
    dy: 30,
    dz: 24,
  },
} as const;
/** How much lower the upper hand closes on a two-handed haft in mail and plate. */
const HAFT_DOWN = 8;
/** The build numbers for mail and plate, or null in a tunic or the jack. */
const heavyBuild = (coat: CoatStep) => (coat >= 2 ? HEAVY[coat as 2 | 3] : null);

const hipOf = (pelvis: Basis, side: Side, coat: CoatStep = 0): V =>
  within(pelvis, [(side === "L" ? -1 : 1) * STANCE[coat].hip, 0, 0]);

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
): Skeleton {
  const spec = turnUpper(withView(specOf(drawingFor(pose, family), family, base), facing));
  const p = spec.pelvis ?? {};
  // The feet step out with the hips, across the pelvis's heading. On the walk the hips twist a
  // little every beat, so there they step out across the body's own heading and a planted foot
  // stays put from one drawing to the next.
  const wide = STANCE[coat].foot;
  const hv = heavyBuild(coat);
  const walking = /^(?:walk|carry)-[lr]-/.test(pose);
  const yawX = turned(WORLD, [0, 0, 0], walking ? 0 : (p.yaw ?? 0), 0, 0).x;
  const outFoot = (b: Basis, side: Side): Basis => ({
    ...b,
    o: add(b.o, [
      yawX[0] * (side === "L" ? -1 : 1) * wide,
      yawX[1] * (side === "L" ? -1 : 1) * wide,
      hv?.sole ?? 0,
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
      const hip = hipOf(pelvis, side, coat);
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
    within(pelvis, [0, 0, hv?.waist ?? WAIST_UP]),
    c.yaw ?? 0,
    c.pitch ?? 0,
    c.roll ?? 0,
  );
  const h = spec.head ?? {};
  const head = turned(
    chest,
    within(chest, [0, -1, hv?.neck ?? NECK_UP - 4]),
    h.yaw ?? -((c.yaw ?? 0) + (p.yaw ?? 0)),
    h.pitch ?? -((c.pitch ?? 0) + (p.pitch ?? 0)) * 0.7,
  );

  const legs = (["L", "R"] as const).map((side): Limb => {
    const root = hipOf(pelvis, side, coat);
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

  // In mail and plate what the hands hold moves out, up and away from the bigger chest: forward,
  // or back if it is held behind the body (a weapon by where its far end is). A point on the
  // ground stays on it.
  const moved = (q: V, back = q[1] < 0): V =>
    hv
      ? [
          q[0] + Math.sign(q[0]) * hv.dx,
          q[1] + (back ? -hv.dy : hv.dy),
          q[2] + hv.dz * Math.max(0, Math.min(1, q[2] / 120)),
        ]
      : q;
  const w0 = spec.weapon;
  const w: WeaponSpec =
    w0.kind === "stowed"
      ? w0
      : {
          ...w0,
          at: moved(w0.at, add(w0.at, mul(norm(w0.toward), WEAPON_LONG[family][base]))[1] < 0),
        };
  const fistAt: Partial<Record<Side, V>> = {};
  let weapon: Held;
  if (w.kind === "stowed") {
    weapon = { where: "stowed", at: [0, 0, 0], toward: [0, 0, 1], flat: [0, 1, 0] };
  } else {
    const toward = norm(w.toward);
    const hint = w.flat ?? [0, -1, 0];
    const flat = norm(sub(hint, mul(toward, dotV(hint, toward))));
    weapon = { where: w.kind === "held" ? "hand" : "ground", at: w.at, toward, flat };
    if (w.kind === "held") {
      if (w.R !== undefined) fistAt.R = add(w.at, mul(toward, w.R));
      // On a two-handed haft the upper hand closes lower in mail and plate, so the bigger glove
      // stays clear of the head.
      const low = hv && w.R !== undefined ? HAFT_DOWN : 0;
      if (w.L !== undefined) fistAt.L = add(w.at, mul(toward, w.L - low));
    }
  }
  const grips = spec.tool ? gripsOf(spec.tool) : null;
  for (const side of ["L", "R"] as const) {
    const free = spec.hands[side];
    if (free) fistAt[side] = moved(free.at);
    else if (grips && !fistAt[side]) fistAt[side] = grips[side];
  }

  const apart = hv?.shoulderX ?? SHOULDERS[coat];
  const upperArm = hv?.upper ?? UPPER_ARM;
  const forearm = hv?.fore ?? FOREARM;
  const arms = (["L", "R"] as const).map((side): Limb => {
    const root = within(chest, [
      side === "L" ? -apart : apart,
      -2,
      hv?.shoulderZ ?? SHOULDER_UP - 5,
    ]);
    const fist = fistAt[side] ?? within(pelvis, [side === "L" ? -40 : 40, 4, 4]);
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

const STAND_FEET: PoseSpec["feet"] = {
  L: { at: [-20, 11], yaw: 12 },
  R: { at: [20, -10], yaw: -14 },
};

/** Free hands: the right hanging by the belt, the left the same. */
const HANG_R = { at: [40, 6, 88] as V, elbow: [0.6, -0.4, -1] as V };
const HANG_L = { at: [-40, 6, 88] as V, elbow: [-0.6, -0.4, -1] as V };

/**
 * Where each family's carried weapon sits, in the body's frame (x right, y forward, z up): a
 * point and a direction. For the blade the point is the hilt and the direction the blade's; for
 * the maul the point is the head's middle and the second triple the low hand the haft runs
 * from; for the spear the butt and the shaft; for the bow the grip and the upper limb. `all` is
 * the drawing for every facing that has no view of its own. The views keep each weapon 2 px
 * clear of the head, the crest and (for the maul's head and the bow's limbs) the body at 40 px
 * where `all` would cross them on screen: in a three-quarter view forward and sideways can
 * cancel out, and in a side view sideways becomes depth. In W the bow's top leans back a little
 * so that its lower limb stands 3 px ahead of the leading plate boot at left contact; a bigger
 * boot needs more lean.
 */
type Place = readonly [x: number, y: number, z: number, tx: number, ty: number, tz: number];
const CARRY_PLACES: Readonly<
  Record<Family, { readonly all: Place; readonly views: Partial<Record<Facing, Place>> }>
> = {
  blade: {
    all: [40, 40, 120, 0.4, 0.5, 1],
    views: {
      N: [56, 55, 120, 0.4, 0.5, 1],
      E: [32, 40, 120, 0.4, 0.75, 1],
      SE: [56, 10, 100, 0.6, 0.25, 1],
      W: [56, 80, 95, 0.4, 0.5, 1],
      NW: [64, -20, 105, 0.4, 0.5, 1],
    },
  },
  maul: {
    all: [-100, 50, 200, -10, 30, 100],
    views: {
      N: [-130, 30, 200, -40, 20, 104],
      NE: [-130, -70, 160, 40, -10, 84],
      E: [-85, 80, 200, -10, 30, 100],
      SE: [-100, 50, 215, -10, 30, 100],
      S: [-130, -10, 200, -10, 30, 100],
      SW: [-100, -60, 200, -40, 20, 104],
      W: [-40, 125, 205, 36, 10, 84],
      NW: [-115, 80, 215, -10, 30, 100],
    },
  },
  spear: {
    all: [50, 50, 5, 0, 0, 1],
    views: {
      NE: [40, 50, 5, 0.08, 0, 1],
      E: [40, 75, 5, 0, 0.1, 1],
      SE: [60, 25, 5, 0.16, -0.1, 1],
      S: [50, 50, 5, 0.08, 0, 1],
      SW: [50, 50, 5, 0, 0.1, 1],
      W: [40, 75, 5, 0, 0.1, 1],
      NW: [70, 25, 5, 0.16, -0.1, 1],
    },
  },
  bow: {
    all: [-98, 60, 128, 0, 0.1, 1],
    views: {
      N: [-122, 40, 128, 0, 0.1, 1],
      NE: [-122, -20, 128, 0, 0.1, 1],
      E: [-86, 80, 128, 0, -0.1, 1],
      SE: [-98, 60, 112, 0, 0.1, 1],
      S: [-122, 0, 128, 0, 0.25, 1],
      SW: [-86, -40, 128, 0, 0.1, 1],
      W: [-98, 80, 128, 0, -0.05, 1],
    },
  },
};

/** A family's carried weapon, from its place. */
function placed(family: Family, base: BaseStep, p: Place): WeaponSpec {
  const at: V = [p[0], p[1], p[2]];
  switch (family) {
    case "blade":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [1, -0.4, 0], R: -6 };
    case "maul": {
      const long = WEAPON_LONG.maul[base];
      const toward = norm(sub(at, [p[3], p[4], p[5]]));
      return {
        kind: "held",
        at: sub(at, mul(toward, long)),
        toward,
        flat: [0, 0, 1],
        R: 14,
        L: long * 0.45,
      };
    }
    case "spear":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [1, 0, 0], R: 124 };
    case "bow":
      return { kind: "held", at, toward: norm([p[3], p[4], p[5]]), flat: [0.5, -1, 0], L: 0 };
  }
}

/**
 * Each family's carry, standing, so that in black it names the family (the art brief on #853).
 * The blade points up and forward from a hilt at the chest, with the shield low and forward on
 * the left arm. The maul has both hands on the haft across the body and its head forward of the
 * left shoulder and above it. The spear stands upright in the right hand with its butt by the
 * right boot and its head above the crest. The bow is held out in the left hand, upright, the
 * string toward the archer. The hands' places are given by the weapon.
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
        hands: { L: { at: [-34, 24, 104], elbow: [-1, -0.3, -0.6] } },
        elbows: { R: [1, -0.2, -0.6] },
        shield: [-0.35, 1, 0],
        views: byView,
      };
    case "maul":
      return {
        weapon,
        hands: {},
        elbows: { R: [1, -0.3, -0.6], L: [-0.6, -0.6, -0.8] },
        views: byView,
      };
    case "spear":
      return { weapon, hands: { L: HANG_L }, elbows: { R: [1, -0.4, -0.5] }, views: byView };
    case "bow":
      return { weapon, hands: { R: HANG_R }, elbows: { L: [-1, 0, -0.3] }, views: byView };
  }
}

/**
 * One drawing of the walk. `lead` is the foot stepping forward; `beat` is contact, down,
 * passing or up. The free arm swings against the legs; the weapon is carried as it is standing.
 */
function walkSpec(
  lead: Side,
  beat: number,
  carry: boolean,
  family: Family,
  base: BaseStep,
): PoseSpec {
  const back: Side = lead === "L" ? "R" : "L";
  const x = (side: Side): number => (side === "L" ? -13 : 13);
  const toe = (side: Side): number => (side === "L" ? 6 : -6);
  // Feet move back under the body through the step, as the body moves on over them.
  const pair: [FootSpec, FootSpec] = (
    [
      [
        { at: [x(lead), 26], pitch: 16, pivot: "heel" },
        { at: [x(back), -27], pitch: -24, pivot: "toe" },
      ],
      [{ at: [x(lead), 13] }, { at: [x(back), -19], pitch: -34, pivot: "toe", lift: 6 }],
      [{ at: [x(lead), -2] }, { at: [x(back), 4], pitch: -8, lift: 17 }],
      [
        { at: [x(lead), -2], pitch: -14, pivot: "toe" },
        { at: [x(back), 20], pitch: 6, lift: 8 },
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
  const held = carrySpec(family, base);
  const hands: Partial<Record<Side, { at: V; elbow: V }>> = { ...held.hands };
  // A free hand swings: the left with the spear, the right with the bow.
  if (family === "spear")
    hands.L = {
      at: [-38 + Math.abs(swing) * 2, 6 + swing * 24, 92 + Math.abs(swing) * 6],
      elbow: [-0.5, -1, -0.4],
    };
  if (family === "bow")
    hands.R = {
      at: [38 - Math.abs(swing) * 2, 6 - swing * 24, 92 + Math.abs(swing) * 6],
      elbow: [0.5, -1, -0.4],
    };
  return {
    pelvis: { drop: [2, 6, 0, -1][beat] as number, pitch: 3, yaw: -twist * 0.6 },
    chest: { pitch: 5, yaw: twist },
    feet,
    ...held,
    hands,
    carry,
    trail: [0, -1, -0.3],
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
    [48, -8, 82],
    family === "blade" ? [0.3, -0.7, -0.55] : [0.2, -0.5, 0.8],
  );
  return {
    pelvis: { x: 3, y: -10, z: 76, yaw: 4 },
    chest: { yaw: 18, pitch: -17 },
    head: { yaw: -22, pitch: 24 },
    feet: {
      L: { at: [-15, 32], yaw: 8 },
      R: { at: [18, -22], yaw: -26 },
    },
    ...knocked,
    hands: {
      ...(family === "bow"
        ? { R: { at: [30, 18, 150], elbow: [0.6, 0.2, -1] } }
        : { L: { at: [-10, 18, 150], elbow: [-0.6, 0.2, -1] } }),
    },
    elbows: { R: [0.7, -0.7, -0.4], L: [-0.7, -0.7, -0.4] },
    shield: [-0.6, 0.6, 0.5],
    carry,
    trail: [0, -1, -0.2],
  };
}

function fallSpec(family: Family, carry: boolean): PoseSpec {
  return {
    pelvis: { y: -16, z: 36, pitch: 15 },
    chest: { pitch: 35 },
    head: { pitch: 15 },
    feet: { L: kneelingFoot(-15, -22, 6), R: kneelingFoot(15, -22, -6) },
    hands: {
      L: { at: [-30, 38, 8], elbow: [-1, -0.2, -0.3] },
      R: { at: [32, 24, 18], elbow: [1, -0.4, -0.2] },
    },
    open: ["R"],
    weapon: dropped(family, [40, -6, 5], [0.15, 1, 0]),
    carry,
  };
}

function downSpec(family: Family, carry: boolean): PoseSpec {
  return {
    pelvis: { y: -16, z: 15, pitch: 90 },
    chest: { pitch: -14, roll: 4 },
    head: { pitch: 0 },
    feet: {
      L: { at: [-20, -104], pitch: -90, pivot: "toe", lift: 3 },
      R: { at: [32, -86], yaw: -30, pitch: -90, pivot: "toe", lift: 3, knee: [1, 0.1, 0] },
    },
    hands: {
      L: { at: [-34, 84, 10], elbow: [-1, -0.1, 0.4] },
      R: { at: [54, 96, 6], elbow: [1, 0, -0.2] },
    },
    open: ["R"],
    weapon: dropped(family, [72, 130, 5], [0.25, 0.97, 0]),
    carry,
  };
}

function riseSpec(family: Family, base: BaseStep, carry: boolean): PoseSpec {
  const held = low(family, base, [30, 40, 20], [0, 1, 0.1]);
  return {
    pelvis: { z: 30, pitch: 10 },
    chest: { pitch: 20 },
    head: { pitch: -30 },
    feet: { L: { at: [-18, 36], yaw: 6 }, R: kneelingFoot(15, -78, -8) },
    ...held,
    hands:
      family === "bow"
        ? { R: { at: [36, 38, 8], elbow: [1, -0.3, 0] } }
        : { L: { at: [-36, 40, 8], elbow: [-1, -0.3, 0] } },
    elbows: { R: [1, -0.3, 0], L: [-1, -0.3, 0] },
    carry,
  };
}

const KNEEL = (carry: boolean): PoseSpec => ({
  pelvis: { z: 46, pitch: 15 },
  chest: { pitch: 21 },
  head: { pitch: 20 },
  feet: { L: { at: [-18, 34], yaw: 6 }, R: kneelingFoot(15, -63, -8) },
  hands: {
    L: { at: [-18, 62, 30], elbow: [-1, -0.2, -0.5] },
    R: { at: [18, 62, 30], elbow: [1, -0.2, -0.5] },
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
  L: { at: [-12, 22], yaw: 8 },
  R: { at: [14, -20], yaw: -22 },
};
const SEAM_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 3, pitch: -3 },
  chest: { pitch: -7 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, 0.3, -0.2], L: [-1, 0.5, -0.3] },
  weapon: { kind: "stowed" },
  tool: pick([14, 4, 214], [0.12, -0.75, 0.65], [0, 0.6, 0.8]),
  carry,
});
const SEAM_B = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 13, pitch: 6 },
  chest: { pitch: 31 },
  feet: SEAM_FEET,
  hands: {},
  elbows: { R: [1, -0.4, -0.3], L: [-1, -0.4, -0.3] },
  weapon: { kind: "stowed" },
  tool: pick([6, 72, 76], [0.04, 0.67, -0.74], [0, -0.74, -0.67]),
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
  L: { at: [-14, 14], yaw: 10 },
  R: { at: [14, -13], yaw: -16 },
};
const PILE_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -2, z: 66, pitch: 70 },
  chest: { pitch: 6 },
  head: { pitch: -46 },
  feet: PILE_FEET,
  hands: {
    L: { at: [-18, 58, 26], elbow: [-1, -0.4, 0] },
    R: { at: [18, 58, 26], elbow: [1, -0.4, 0] },
  },
  weapon: { kind: "stowed" },
  views: { N: { upper: -35, pelvis: { y: -2, z: 66, pitch: 46 }, chest: { pitch: 26 } } },
  carry,
});
const PILE_B = (carry: boolean): PoseSpec => ({
  pelvis: { y: -6, drop: 6, pitch: -2 },
  chest: { pitch: -6 },
  feet: PILE_FEET,
  hands: {},
  elbows: { R: [1, -0.6, -0.5], L: [-1, -0.6, -0.5] },
  weapon: { kind: "stowed" },
  tool: plate([40, 36, 100], 0, 20),
  views: {
    E: { tool: plate([2, 34, 98], 45, 15) },
    W: { tool: plate([-2, 34, 98], -45, 15) },
    N: {
      upper: -35,
      tool: { kind: "scrap", at: [14, 34, 112], toward: [0.93, -0.37, 0], up: [0, -0.15, 1] },
    },
  },
  carry,
});
const CHEST_FEET: PoseSpec["feet"] = {
  L: { at: [-11, 21], yaw: 8 },
  R: { at: [13, -20], yaw: -20 },
};
/** The pry bar's tip under the lid, the same point in both drawings. */
const LID: V = [5, 82, 56];
const HEAVE: V = [0, Math.cos(rad(12)), -Math.sin(rad(12))];
const CHEST_A = (carry: boolean): PoseSpec => ({
  pelvis: { y: -5, drop: 5 },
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
  pelvis: { y: -25, z: 66, pitch: 6 },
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
            at: [34, 10, 88],
            toward: [0.1, 0.1, -1],
            flat: [1, 0, 0],
          } as WeaponSpec,
          hands: { R: { at: [34, 10, 88] as V, elbow: [0.6, -0.4, -1] as V } },
        }
      : low(family, base, [36, 10, 88], down);
  return {
    pelvis: { y: -3, drop: 24, pitch: 6 },
    chest: { pitch: 30 },
    head: { pitch: -15 },
    feet: {
      L: { at: [-14, 28], yaw: 8 },
      R: { at: [15, -14], yaw: -18 },
    },
    ...held,
    hands: { ...held.hands, L: { at: [-24, 58, 34], elbow: [-0.6, -0.6, -0.4] } },
    elbows: { R: [0.6, -0.4, -1] },
    carry,
  };
}

/** The guard after any blow: the family's carry from a wider stance. */
function guardSpec(family: Family, base: BaseStep): PoseSpec {
  return {
    pelvis: { drop: 7, yaw: -6 },
    chest: { yaw: -4, pitch: 4 },
    feet: { L: { at: [-26, 18], yaw: 14 }, R: { at: [26, -16], yaw: -22 } },
    ...carrySpec(family, base),
  };
}

/** The lunge's feet, shared by every family's contact. */
const LUNGE_FEET: PoseSpec["feet"] = {
  L: { at: [-14, 36], yaw: 6 },
  R: { at: [18, -32], yaw: -34 },
};
/** The coil's feet: the weight back on the right. */
const COIL_FEET: PoseSpec["feet"] = {
  L: { at: [-15, 26], yaw: 10 },
  R: { at: [17, -22], yaw: -30 },
};

/** A family's blow drawings. */
function blowSpec(pose: Pose, family: Family, base: BaseStep): PoseSpec {
  const long = WEAPON_LONG[family][base];
  switch (family) {
    case "blade":
      switch (pose) {
        // The forehand: drawn back over the right shoulder, spine back, the shield forward.
        case "coil":
          return {
            pelvis: { x: 3, y: -7, drop: 5, yaw: -8 },
            chest: { yaw: -30, pitch: -14 },
            head: { yaw: 36, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [40, -10, 196],
              toward: [0.3, -0.55, 0.78],
              flat: [1, 0, 0.3],
              R: -6,
            },
            hands: { L: { at: [-30, 34, 128], elbow: [-1, -0.2, -0.5] } },
            elbows: { R: [1, -0.3, -0.3] },
            shield: [-0.2, 1, 0.1],
            trail: [0, -1, -0.2],
          };
        // At full reach: the blade level ahead in the right hand, the shield back by the hip.
        case "contact":
          return {
            pelvis: { x: -2, y: 6, drop: 2, yaw: 8 },
            chest: { yaw: 22, pitch: 16 },
            head: { yaw: -26, pitch: -14 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [20, 78, 124],
              toward: [-0.32, 0.92, -0.2],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-36, 6, 104], elbow: [-1, -0.3, -0.5] } },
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
            pelvis: { y: 2, drop: 6, yaw: 10 },
            chest: { yaw: 34, pitch: 12 },
            head: { yaw: -34, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [-10, 54, 96],
              toward: [-0.8, 0.3, -0.5],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, -4, 110], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [0.6, -0.6, -0.6] },
            shield: [-0.9, 0.2, 0],
            trail: [-0.2, -1, -0.1],
          };
        // The backhand: drawn back across the body over the left shoulder.
        case "back-coil":
          return {
            pelvis: { x: -2, y: -6, drop: 5, yaw: 8 },
            chest: { yaw: 30, pitch: -12 },
            head: { yaw: -36, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [-24, 10, 186],
              toward: [-0.5, -0.45, 0.74],
              flat: [1, 0, 0.3],
              R: -6,
            },
            hands: { L: { at: [-40, 14, 112], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [0.4, 0.3, -0.8] },
            shield: [-0.6, 0.8, 0],
            trail: [0, -1, -0.2],
          };
        case "back-contact":
          return {
            pelvis: { x: 2, y: 6, drop: 2, yaw: -8 },
            chest: { yaw: -22, pitch: 16 },
            head: { yaw: 26, pitch: -14 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [14, 80, 130],
              toward: [0.36, 0.9, -0.2],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, 0, 104], elbow: [-1, -0.3, -0.5] } },
            elbows: { R: [1, -0.2, -0.6] },
            shield: [-0.9, 0.3, 0],
            trail: [0, -1, -0.1],
            views: { N: { upper: -35 }, S: { upper: -25 } },
          };
        case "back-follow":
          return {
            pelvis: { y: 2, drop: 6, yaw: -10 },
            chest: { yaw: -34, pitch: 12 },
            head: { yaw: 34, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [52, 46, 100],
              toward: [0.82, 0.25, -0.5],
              flat: [0, 0, 1],
              R: -6,
            },
            hands: { L: { at: [-38, -4, 110], elbow: [-1, -0.3, -0.5] } },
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
            pelvis: { x: 3, y: -8, drop: 6, yaw: -10 },
            chest: { yaw: -28, pitch: -14 },
            head: { yaw: 34, pitch: 2 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [24, 16, 108],
              toward: [0.35, -0.65, 0.67],
              flat: [0, 0, 1],
              R: 14,
              L: 40,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.5], L: [-0.4, 0.6, -0.8] },
            trail: [0, -1, -0.2],
          };
        // Raised over the head in front, the spine upright, both hands high.
        case "top":
          return {
            pelvis: { y: -4, drop: 4 },
            chest: { pitch: -4 },
            head: { pitch: 6 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [12, 26, 168],
              toward: [0.05, -0.35, 0.94],
              flat: [0, 1, 0],
              R: 12,
              L: 34,
            },
            hands: {},
            elbows: { R: [1, 0.2, -0.3], L: [-1, 0.2, -0.3] },
            trail: [0, -1, -0.3],
          };
        // Down at full reach, the head on the ground ahead, both hands low on the haft.
        case "contact":
          return {
            pelvis: { x: -2, y: 8, drop: 14, yaw: 4 },
            chest: { yaw: 6, pitch: 30 },
            head: { yaw: -8, pitch: -26 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [6, 40, 98],
              toward: [-0.04, 0.88, -0.48],
              flat: [0, 0, 1],
              R: 12,
              L: 36,
            },
            hands: {},
            elbows: { R: [1, -0.3, -0.5], L: [-1, -0.3, -0.5] },
            trail: [0, -1, 0],
            views: { N: { upper: -35 }, S: { upper: 25 } },
          };
        // Carried through, the head swung low past the left boot.
        case "follow":
          return {
            pelvis: { y: 4, drop: 10, yaw: 10 },
            chest: { yaw: 26, pitch: 22 },
            head: { yaw: -26, pitch: -16 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [18, 30, 92],
              toward: [-0.75, 0.45, -0.4],
              flat: [0, 0, 1],
              R: 10,
              L: 32,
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
            pelvis: { x: 3, y: -8, drop: 6, yaw: -12 },
            chest: { yaw: -26, pitch: -10 },
            head: { yaw: 30 },
            feet: COIL_FEET,
            weapon: {
              kind: "held",
              at: [34, -70, 112],
              toward: [-0.12, 0.98, 0.14],
              flat: [0, 0, 1],
              R: 86,
              L: 140,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.4], L: [-1, -0.2, -0.6] },
            trail: [0, -1, -0.2],
          };
        // The thrust: the shaft level at full reach, both hands on it.
        case "contact":
          return {
            pelvis: { x: -2, y: 8, drop: 4, yaw: 6 },
            chest: { yaw: 14, pitch: 14 },
            head: { yaw: -16, pitch: -12 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [16, -60, 116],
              toward: [-0.06, 1, -0.02],
              flat: [0, 0, 1],
              R: 104,
              L: 150,
            },
            hands: {},
            elbows: { R: [1, -0.2, -0.6], L: [-1, -0.2, -0.6] },
            trail: [0, -1, 0],
            views: { N: { upper: -40 }, S: { upper: 30 } },
          };
        // Drawn back after the thrust, the point dropping.
        case "follow":
          return {
            pelvis: { y: 2, drop: 6, yaw: 4 },
            chest: { yaw: 6, pitch: 8 },
            head: { yaw: -6, pitch: -6 },
            feet: LUNGE_FEET,
            weapon: {
              kind: "held",
              at: [28, -54, 128],
              toward: [-0.1, 0.97, -0.2],
              flat: [0, 0, 1],
              R: 92,
              L: 138,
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
            pelvis: { y: -2, drop: 4, yaw: -40 },
            chest: { yaw: -40, pitch: -2 },
            head: { yaw: 80, pitch: 0 },
            feet: { L: { at: [-12, 22], yaw: 0 }, R: { at: [18, -16], yaw: -60 } },
            weapon: {
              kind: "held",
              at: [-62, 54, 150],
              toward: [-0.05, 0.15, 1],
              flat: [0.7, -0.7, 0],
              L: 0,
            },
            hands: { R: { at: [6, -2, 162], elbow: [1, -0.5, 0.1] } },
            elbows: { L: [-1, 0, -0.2] },
            drawn: true,
            trail: [0, -1, -0.2],
            views: { N: { upper: -30 }, S: { upper: 30 } },
          };
        // The loose: the string back at rest, the right hand flung back open.
        case "loose":
          return {
            pelvis: { y: -2, drop: 4, yaw: -40 },
            chest: { yaw: -40, pitch: -2 },
            head: { yaw: 80, pitch: 0 },
            feet: { L: { at: [-12, 22], yaw: 0 }, R: { at: [18, -16], yaw: -60 } },
            weapon: {
              kind: "held",
              at: [-62, 54, 150],
              toward: [-0.05, 0.15, 1],
              flat: [0.7, -0.7, 0],
              L: 0,
            },
            hands: { R: { at: [26, -38, 158], elbow: [1, -0.3, -0.4] } },
            elbows: { L: [-1, 0, -0.2] },
            open: ["R"],
            trail: [0, -1, -0.2],
            views: { N: { upper: -30 }, S: { upper: 30 } },
          };
      }
      break;
  }
  void long;
  return { ...STAND_BASE, ...carrySpec(family, base) };
}

const STAND_BASE: PoseSpec = {
  pelvis: { drop: 2, yaw: -4 },
  chest: { yaw: 4 },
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
