// The monsters in direction C (#752, art brief on the issue): one kind of
// animal in four sizes, one family for each of the sim's ranks. Each family is
// a small posed model in body space, measured as the citizen sheet is, a
// citizen standing 250 units: a torso lofted through rings from rump to chest,
// a neck, a head built from boxes with a square lower jaw on a hinge, legs of
// two tapered parts that bend at a joint and end in a clawed foot, the elite's
// back plates and tail, and a red gill cover standing off each side of the neck.
//
// A pose sets the joints. A facing turns the model about the vertical and the
// round-3 cabinet projection puts it on screen: east-west true, north up and
// right at 69 degrees at half depth, verticals upright. Every surface is a set
// of flat faces, and each face takes one of its part's three hide values from
// how squarely it faces a light at the upper left of the screen, so the planes
// come out hard-edged and the light is right in every facing. Parts and faces
// are drawn far to near along the projection's line of sight. No frame is
// another one flipped.
//
// Frames are built in screen pixels for a scale (the height of a citizen in
// pixels: 40 on the landing, 65 on the deck, 270 close), as a list of filled
// convex polygons with the ground anchor at (0, 0). The live viewer doesn't
// draw from this sheet yet; #753 does that.

import { MEMBERS, RANKS, type Rank } from "@idlin/sim";

// ---------------------------------------------------------------------------
// Families, poses and facings

export const FAMILIES = ["fodder", "hunter", "brute", "elite"] as const;
export type Family = (typeof FAMILIES)[number];

/** Each family's rank in the sim (`RANKS` in packages/sim/src/hit.ts). */
export const RANK_OF: Readonly<Record<Family, Rank>> = {
  fodder: "fodder",
  hunter: "pack",
  brute: "brute",
  elite: "elite",
};

/** The family drawn for a rank. */
export function familyOf(rank: Rank): Family {
  const f = FAMILIES.find((x) => RANK_OF[x] === rank);
  if (!f) throw new Error(`no family for rank ${rank}`);
  return f;
}

export const FACINGS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Facing = (typeof FACINGS)[number];
/** Lying drawings come in the four diagonal facings. */
export const LYING_FACINGS = ["NE", "SE", "SW", "NW"] as const satisfies readonly Facing[];

/** A facing's heading, counter-clockwise from east, in radians. */
export const headingOf = (f: Facing): number => Math.PI / 2 - (FACINGS.indexOf(f) * Math.PI) / 4;

export type AwakePose =
  | "stand"
  | "stalk"
  | "walk0"
  | "walk1"
  | "walk2"
  | "walk3"
  | "windup"
  | "contact"
  | "hit";
export type LyingPose = "rest" | "rest-up" | "rest-low" | "fall" | "dead";
export type Pose = AwakePose | LyingPose;

/** The awake drawings a family has, each in all eight facings. */
export function awakePoses(family: Family): readonly AwakePose[] {
  const walk: AwakePose[] =
    family === "fodder" ? ["walk0", "walk1"] : ["walk0", "walk1", "walk2", "walk3"];
  const stalk: AwakePose[] = family === "hunter" || family === "brute" ? ["stalk"] : [];
  return ["stand", ...stalk, ...walk, "windup", "contact", "hit"];
}

/**
 * The lying drawings, each in the four diagonal facings: three at rest (curled,
 * head up, head laid aside), so ten fodder in a heap need no drawing twice,
 * then the fall and the dead body.
 */
export const LYING_POSES: readonly LyingPose[] = ["rest", "rest-up", "rest-low", "fall", "dead"];
export const REST_POSES: readonly LyingPose[] = ["rest", "rest-up", "rest-low"];

export const isLying = (pose: Pose): pose is LyingPose =>
  (LYING_POSES as readonly string[]).includes(pose);
type WalkPose = "walk0" | "walk1" | "walk2" | "walk3";
/** The awake drawings that aren't walk drawings. */
type StillPose = Exclude<AwakePose, WalkPose>;
const isWalk = (pose: Pose): pose is WalkPose => pose.startsWith("walk");

/** Every (pose, facing) a family has a frame for. */
export function framesOf(family: Family): { pose: Pose; facing: Facing }[] {
  const out: { pose: Pose; facing: Facing }[] = [];
  for (const pose of awakePoses(family)) for (const facing of FACINGS) out.push({ pose, facing });
  for (const pose of LYING_POSES) for (const facing of LYING_FACINGS) out.push({ pose, facing });
  return out;
}

/** The wind-up is held for the rank's ticks (docs/art.md, section 9). */
export const windupTicks = (family: Family): number => RANKS[RANK_OF[family]].windup;

/** The families that make up each kind of pack the sim lays, the leader first. */
export const groupFamilies = (kind: keyof typeof MEMBERS): Family[] =>
  MEMBERS[kind].map((rank) => familyOf(rank));

// ---------------------------------------------------------------------------
// Palette (the brief's limits, from the close elite on the round-3 page)

export const HIDE = {
  darkest: 0x353a33,
  shade: 0x48493c,
  base: 0x595b4a,
  light: 0x8f8566,
  top: 0xb3a581,
} as const;
export const CLAW = 0xc3ac81;
export const TOOTH = 0xe5d0a0;
export const EYE = 0xf1ca83;
export const MOUTH = 0x252829;
export const OUTLINE = 0x242930;
export const GILL = { dark: 0x633a34, mid: 0xa54437, light: 0xd17151, top: 0xe29267 } as const;
export const GILL_REDS: readonly number[] = [GILL.dark, GILL.mid, GILL.light, GILL.top];
export const SHADOW = 0x463a35;
export const SHADOW_ALPHA = 0.63;
/** Every colour a monster frame may use. */
export const PALETTE: readonly number[] = [
  ...Object.values(HIDE),
  CLAW,
  TOOTH,
  EYE,
  MOUTH,
  OUTLINE,
  ...GILL_REDS,
  SHADOW,
];

/** Three hide values a part: shade, base, light. */
type Ramp = readonly [number, number, number];
const TORSO: Ramp = [HIDE.shade, HIDE.base, HIDE.light];
const HEAD: Ramp = [HIDE.shade, HIDE.base, HIDE.light];
const LIMB: Ramp = [HIDE.darkest, HIDE.shade, HIDE.light];
/**
 * A plate is never darker than the back it stands on, and its top strip is lit like any
 * face, lightest only where it faces the light, so seen end-on from behind the tops don't
 * stack into a column of pale squares.
 */
const PLATE: Ramp = [HIDE.base, HIDE.base, HIDE.light];
const PLATE_TOP: Ramp = [HIDE.base, HIDE.light, HIDE.top];

// ---------------------------------------------------------------------------
// Vectors and the projection

type V3 = readonly [number, number, number];
const v = (x: number, y: number, z: number): V3 => [x, y, z];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));

/** North at 69 degrees, at half depth: one unit north is SHEAR right and DEPTH up. */
export const NORTH = (69 * Math.PI) / 180;
export const SHEAR = Math.cos(NORTH) / 2;
export const DEPTH = Math.sin(NORTH) / 2;

/** World (east, north, up) to screen units, y down. */
export const projectUnits = (p: V3): [number, number] => [
  p[0] + SHEAR * p[1],
  -DEPTH * p[1] - p[2],
];
/** The line of sight into the picture: points along it project to one place. */
const INTO = norm(v(-SHEAR, 1, -DEPTH));
/** Towards the viewer, south, a little east and about 25 degrees up. */
const VIEW = mul(INTO, -1);
/** Towards the light: from the upper left of the screen. */
const LIGHT = norm(v(-0.6, 0.25, 0.76));
const depthOf = (p: V3): number => dot(p, INTO);

// ---------------------------------------------------------------------------
// Builds: each family's body in its own space (x forward, y left, z up from
// the ground, standing), in units of a 250-unit citizen.

/** A ring of the torso: its centre (x, 0, z), half height and half width. */
interface Station {
  readonly x: number;
  readonly z: number;
  readonly h: number;
  readonly w: number;
}

interface Box {
  /** Back and front along x. */
  readonly x0: number;
  readonly x1: number;
  /** Half widths at the back and front, at the bottom; the top is narrower by `taper`. */
  readonly w0: number;
  readonly w1: number;
  /** Bottom and top at the back, and at the front. */
  readonly z0: number;
  readonly z1: number;
  readonly fz0: number;
  readonly fz1: number;
  readonly taper: number;
}

interface Limb {
  /** The socket inside the torso, on the left side; the right is its mirror. */
  readonly socket: V3;
  /** Where the foot stands, on the left side. */
  readonly foot: V3;
  readonly upper: number;
  readonly lower: number;
  /** Radii at the socket, the upper part's middle, the joint, the bottom joint, and the foot. */
  readonly r: readonly [number, number, number, number, number];
  readonly paw: number;
  readonly claws: number;
  /** A hind leg's hock height; zero for a foreleg. */
  readonly hock: number;
}

interface Build {
  readonly family: Family;
  /** Top of the back standing, units. */
  readonly back: number;
  readonly stations: readonly Station[];
  /** The neck's half width and height where it meets the head. */
  readonly neck: readonly [number, number];
  readonly skull: Skull;
  /** The jaw's hinge, and the jaw closed as a box in the head's space. */
  readonly hinge: V3;
  readonly jaw: Box;
  readonly teeth: number;
  readonly eye: number;
  readonly fore: Limb;
  readonly hind: Limb;
  /** The gill cover's length and height, which the shut cover is drawn from. */
  readonly gill: readonly [number, number];
  /**
   * The open cover's length and height: long enough to stand out past the shoulders from
   * behind, and the elite's still the largest.
   */
  readonly openGill: readonly [number, number];
  /** Plate heights, shoulder to hip. */
  readonly plates: readonly number[];
  /** Tail radii from root to tip, and its segment length. */
  readonly tail: readonly number[];
  readonly tailSeg: number;
  /** The wrist carried high over a hooked forefoot (the elite). */
  readonly highWrist: boolean;
  /**
   * Knuckle-walking: a forefoot on the ground, or carried as it walks, is a fist turned
   * under, its claws folded back beneath it. The hand opens in a rear, a blow and death.
   */
  readonly knuckles: boolean;
  /** Legs splayed out to the sides, each knee bent up above the back beside it. */
  readonly splay: boolean;
  /** The upper arm drawn as its own outlined part rather than under the body's outline. */
  readonly ownUpperArm: boolean;
  /** The rump's end closed without an outline of its own, so it can't read as a hole. */
  readonly bareRump: boolean;
  /**
   * How deep the torso is lying belly down, as a share of its standing depth: the fodder's
   * body flattens onto the ground when it curls up.
   */
  readonly settle?: number;
}

const S = (x: number, z: number, h: number, w: number): Station => ({ x, z, h, w });
const B = (
  x0: number,
  x1: number,
  w0: number,
  w1: number,
  z0: number,
  z1: number,
  fz0: number,
  fz1: number,
  taper = 0.8,
): Box => ({ x0, x1, w0, w1, z0, z1, fz0, fz1, taper });

/**
 * The head, in the head's space: the back of the skull at (x, z), its length to the
 * snout's tip, its height and half width at the back. The upper head is lofted
 * through rings from the back of the skull, over the brow, down the stop and along
 * the muzzle to the snout, so it narrows and drops towards the nose.
 */
interface Skull {
  readonly x: number;
  readonly z: number;
  readonly len: number;
  readonly ht: number;
  readonly wd: number;
}

/**
 * The rings of the upper head, as fractions: along the length, the centre's
 * height, half height and half width. The third ring is the brow, where the
 * skull is highest; the fourth is the stop, where it drops to the muzzle.
 */
const SKULL_RINGS: readonly (readonly [number, number, number, number])[] = [
  [0.0, 0.0, 0.4, 0.8],
  [0.16, 0.05, 0.5, 1.0],
  [0.4, 0.1, 0.46, 1.0],
  [0.54, -0.01, 0.35, 0.8],
  [0.8, -0.07, 0.27, 0.64],
  [1.0, -0.11, 0.21, 0.52],
];
const BROW_RING = 2;

/** A head from its skull: the jaw hinges under the back of the skull and juts past the snout. */
function headOf(
  x: number,
  z: number,
  len: number,
  ht: number,
  wd: number,
): { skull: Skull; hinge: V3; jaw: Box } {
  const X = (u: number): number => x + len * u;
  const Z = (f: number): number => z + ht * f;
  return {
    skull: { x, z, len, ht, wd },
    hinge: v(X(0.14), 0, Z(-0.4)),
    // Shallow at the hinge, deep and square at the chin, a sixth longer than the snout.
    jaw: B(X(0.06), X(1.17), wd * 0.84, wd * 0.6, Z(-0.6), Z(-0.38), Z(-0.74), Z(-0.33), 0.88),
  };
}

const ELITE: Build = {
  family: "elite",
  back: 250,
  stations: [
    S(-190, 133, 6, 6),
    S(-180, 133, 32, 32),
    S(-164, 134, 46, 46),
    S(-132, 136, 52, 54),
    S(-86, 140, 57, 60),
    S(-36, 150, 66, 66),
    S(14, 166, 77, 72),
    S(58, 170, 76, 74),
    S(102, 158, 60, 62),
    S(130, 150, 44, 46),
  ],
  neck: [31, 32],
  ...headOf(176, 142, 100, 62, 33),
  teeth: 5,
  eye: 8,
  fore: {
    socket: v(80, 56, 168),
    foot: v(104, 82, 0),
    upper: 98,
    lower: 68,
    r: [38, 34, 25, 20, 21],
    paw: 30,
    claws: 3,
    hock: 0,
  },
  hind: {
    socket: v(-118, 46, 128),
    foot: v(-112, 52, 0),
    upper: 68,
    lower: 58,
    r: [40, 30, 19, 15, 16],
    paw: 26,
    claws: 2,
    hock: 38,
  },
  gill: [66, 62],
  openGill: [73, 68],
  plates: [44, 40, 34, 28, 22, 16],
  tail: [24, 16, 9, 3],
  tailSeg: 58,
  highWrist: true,
  knuckles: false,
  splay: false,
  ownUpperArm: false,
  bareRump: false,
};

/**
 * The brute: a wedge, the hump over the shoulders and the back falling steeply to low
 * hips, on long forelimbs that stand on their fists, with short bent hind legs. The
 * head hangs below the shoulders and forward of the fists.
 */
const BRUTE: Build = {
  family: "brute",
  back: 237,
  stations: [
    S(-150, 118, 6, 6),
    S(-142, 118, 28, 34),
    S(-128, 120, 32, 44),
    S(-100, 124, 36, 52),
    S(-70, 130, 42, 58),
    S(-35, 142, 50, 66),
    S(0, 158, 58, 74),
    S(38, 172, 65, 78),
    S(72, 172, 60, 74),
    S(100, 160, 48, 60),
    S(118, 150, 36, 46),
  ],
  neck: [32, 34],
  ...headOf(130, 148, 88, 58, 33),
  teeth: 5,
  eye: 8,
  fore: {
    socket: v(60, 62, 188),
    foot: v(36, 80, 0),
    upper: 72,
    lower: 92,
    r: [40, 36, 22, 27, 27],
    paw: 44,
    claws: 3,
    hock: 0,
  },
  hind: {
    socket: v(-95, 46, 105),
    foot: v(-92, 52, 0),
    upper: 50,
    lower: 44,
    r: [38, 30, 19, 15, 16],
    paw: 26,
    claws: 2,
    hock: 32,
  },
  gill: [52, 48],
  openGill: [71, 65],
  plates: [],
  tail: [],
  tailSeg: 0,
  highWrist: false,
  knuckles: true,
  splay: false,
  ownUpperArm: true,
  bareRump: true,
};

const HUNTER: Build = {
  family: "hunter",
  back: 187,
  stations: [
    S(-156, 125, 10, 10),
    S(-150, 125, 24, 22),
    S(-140, 126, 33, 28),
    S(-106, 127, 40, 33),
    S(-60, 128, 37, 30),
    S(-14, 130, 39, 32),
    S(30, 136, 48, 38),
    S(70, 138, 48, 39),
    S(100, 133, 37, 32),
    S(118, 130, 27, 26),
  ],
  neck: [22, 22],
  ...headOf(144, 118, 80, 46, 23),
  teeth: 4,
  eye: 6,
  fore: {
    socket: v(60, 30, 128),
    foot: v(72, 36, 0),
    upper: 80,
    lower: 56,
    r: [24, 21, 15, 12, 13],
    paw: 22,
    claws: 3,
    hock: 0,
  },
  hind: {
    socket: v(-102, 28, 124),
    foot: v(-106, 32, 0),
    upper: 60,
    lower: 54,
    r: [26, 20, 13, 11, 11],
    paw: 20,
    claws: 2,
    hock: 30,
  },
  gill: [46, 42],
  openGill: [51, 46],
  plates: [],
  tail: [],
  tailSeg: 0,
  highWrist: false,
  knuckles: false,
  splay: false,
  ownUpperArm: false,
  bareRump: false,
};

/**
 * The fodder: a crawler, low and wide, the back highest over the shoulders and falling to
 * the hips, the belly just off the ground. Its legs go out sideways and up to knees that
 * stand over the back, then down to feet well out from the body. A wide flat skull and a
 * jaw a third of its length.
 */
const FODDER: Build = {
  family: "fodder",
  back: 87.5,
  stations: [
    S(-80, 26, 5, 7),
    S(-75, 26, 13, 18),
    S(-64, 27, 18, 25),
    S(-48, 30, 22, 30),
    S(-30, 36, 27, 37),
    S(-12, 46, 34, 45),
    S(2, 54, 33.5, 46),
    S(14, 53, 28, 40),
    S(22, 51, 21, 32),
  ],
  neck: [24, 20],
  ...headOf(28, 46, 58, 30, 26),
  teeth: 4,
  eye: 5,
  fore: {
    socket: v(2, 36, 56),
    foot: v(54, 92, 0),
    upper: 60,
    lower: 92,
    r: [16, 13, 12.5, 7.5, 7.5],
    paw: 15,
    claws: 3,
    hock: 0,
  },
  hind: {
    socket: v(-48, 26, 32),
    foot: v(-104, 70, 0),
    upper: 46,
    lower: 64,
    // The thigh tapers from the hip and the knee stands out as a knob before the shin.
    r: [15, 9.5, 11.5, 7.5, 7.5],
    paw: 14,
    claws: 2,
    hock: 10,
  },
  gill: [27, 25],
  openGill: [48, 43],
  plates: [],
  tail: [],
  tailSeg: 0,
  highWrist: false,
  knuckles: false,
  splay: true,
  ownUpperArm: true,
  bareRump: true,
  settle: 0.7,
};

export const BUILDS: Readonly<Record<Family, Build>> = {
  fodder: FODDER,
  hunter: HUNTER,
  brute: BRUTE,
  elite: ELITE,
};

/** Top of the back standing, in citizens, and the length in citizens (the brief's table). */
export const SIZE: Readonly<Record<Family, { back: number; long: number }>> = {
  fodder: { back: 0.35, long: 0.7 },
  hunter: { back: 0.75, long: 1.3 },
  brute: { back: 0.95, long: 1.5 },
  elite: { back: 1.0, long: 1.6 },
};

/** The top of the back at x along the body, standing. */
function backTop(b: Build, x: number): number {
  const st = b.stations;
  for (let i = 0; i + 1 < st.length; i++) {
    const a = st[i] as Station;
    const c = st[i + 1] as Station;
    if (x >= a.x && x <= c.x) {
      const t = (x - a.x) / (c.x - a.x);
      return a.z + a.h + (c.z + c.h - a.z - a.h) * t;
    }
  }
  return 0;
}

/** Where a station list's back is highest, and the head's top: the drawing's height, units. */
export function standingHeight(family: Family): number {
  const b = BUILDS[family];
  const back = Math.max(...b.stations.map((s) => s.z + s.h));
  if (b.plates.length === 0) return back;
  return platesTop(b);
}

function platesTop(b: Build): number {
  let top = 0;
  for (const p of platePlaces(b)) top = Math.max(top, p.zb + p.h * 0.95);
  return top;
}

function platePlaces(b: Build): { x: number; zb: number; h: number; half: number }[] {
  const n = b.plates.length;
  if (n === 0) return [];
  const x0 = 70;
  const x1 = b.hind.socket[0] - 4;
  const half = ((x0 - x1) / (n - 1)) * 0.62;
  return b.plates.map((h, i) => {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    return { x, zb: backTop(b, x) - 9, h, half };
  });
}

// ---------------------------------------------------------------------------
// Poses

type Gills = "open" | "shut" | "dead";

interface FootSpec {
  /** Forward of the standing spot, units. */
  readonly dx?: number;
  /** Out from the standing spot, units. */
  readonly dy?: number;
  /** Lift off the ground, units. */
  readonly lift?: number;
  /** In the air, relative to the socket in the torso's own frame, instead of on the ground. */
  readonly air?: V3;
  /** Folded on the ground under the body (lying). */
  readonly folded?: boolean;
  /** Which way a foreleg's elbow bends, in the torso's frame, instead of back. */
  readonly elbow?: V3;
  /**
   * Lying out on the ground (a sprawl): where the foot lies, forward of the socket and out
   * to the side, in the body's frame. `out` is towards the side the body turns to the
   * viewer, whichever leg it is, so both hind legs can lie out to one side.
   */
  readonly lie?: { readonly dx: number; readonly out: number };
}

interface PoseSpec {
  /** Torso pitch about the hip, radians, nose up positive. */
  readonly pitch: number;
  /** The torso moved forward and up, units. */
  readonly shift: readonly [number, number];
  /** Neck pitch, radians, up positive; or a target height for the head's centre. */
  readonly neck: number | { readonly headZ: number };
  /** Head pitch relative to the neck, radians. */
  readonly head: number;
  readonly jaw: number;
  /** Head turned to the left about the neck, radians; on a curled body, towards the curl. */
  readonly turn?: number;
  /** The first forefoot is the one on the viewer's side rather than the left. */
  readonly foreNear?: boolean;
  /** The turn goes towards the viewer's side rather than to the left. */
  readonly turnOut?: boolean;
  /** Facing N, how far the open gill covers tip up about their hinges, radians. */
  readonly gillsUp?: number;
  /**
   * Curled: the spine bent round in the ground plane by this many radians from rump to
   * chest, towards the side that faces the viewer, so the head comes round in front.
   */
  readonly curl?: number;
  /** On a curled body, the head turned back to look along the facing. */
  readonly headAlong?: boolean;
  /** The tail's turn at each joint towards the curl, radians, so it wraps round to the nose. */
  readonly tailWrap?: number;
  readonly fore: readonly [FootSpec, FootSpec];
  readonly hind: readonly [FootSpec, FootSpec];
  readonly gills: Gills;
  readonly eye: boolean;
  /** Lying with the belly on the ground. */
  readonly belly?: boolean;
  /** On its side, legs out. */
  readonly side?: boolean;
  /** The tail's lift, radians. */
  readonly tail?: number;
}

const still: FootSpec = {};

const craniumMid = (b: Build): V3 => v(b.skull.x + b.skull.len * 0.3, 0, b.skull.z);

/** Where the head's centre sits when it lies on the forefeet. */
const headRestZ = (b: Build): number => b.skull.z - b.jaw.z0 + b.fore.r[4] * 0.6;
/** Where the head's centre sits with the chin on the ground. */
const chinDownZ = (b: Build): number => b.skull.z - b.jaw.fz0 + 2;
/** How far a resting body curls round, rump to chest, radians. */
const CURL = 3.8;
/**
 * The brute's short body and the fodder's big head leave them long when curled as far as
 * the others, so they curl further to come to two thirds of their standing length.
 */
const curlOf = (b: Build): number =>
  b.family === "brute" ? CURL_BRUTE : b.family === "fodder" ? CURL_FODDER : CURL;
const CURL_BRUTE = 4.9;
const CURL_FODDER = 5.6;
/** How far the head turns off the body's line facing N or S, radians (25 degrees). */
const HEAD_OFF_AXIS = 0.42;
/**
 * How far the head turns towards the viewer facing NE or NW, radians (34 degrees), so it
 * and a gill cover come out from behind the shoulders. Facing N it turns HEAD_OFF_AXIS.
 */
const HEAD_BEHIND = 0.6;
const FROM_BEHIND: readonly Facing[] = ["N", "NE", "NW"];
/**
 * How far behind the back of the skull an open cover hinges, as a share of the skull's length,
 * so a band of neck shows between the cover and the skull. Facing NW the head turns out
 * towards the viewer and the projection's shear slides it back over the cover, so there the
 * cover hinges further back.
 */
const openBack = (facing: Facing): number => (facing === "NW" ? 0.48 : 0.3);
/**
 * The least neck shown between an open cover and the head on screen, units: the brief's 10
 * (11 px close up), with room for the cover's thickness, which the search leaves out.
 */
const NECK_BAND = 12;
/** Below this, the cosine between a cover and the line of sight, the cover is seen edge-on. */
const GILL_SQUARE = 0.5;
/** An open gill cover's thickness, as a share of its height. */
const GILL_THICK = 0.22;

function poseSpec(b: Build, pose: Pose): PoseSpec {
  if (!isLying(pose) && !isWalk(pose)) {
    if (b.family === "brute") return bruteSpec(b, pose);
    if (b.family === "fodder") return fodderSpec(b, pose);
  }
  const big = b.family === "brute" || b.family === "elite";
  const fodder = b.family === "fodder";
  const reach = b.fore.upper + b.fore.lower;
  const hu = b.hind.upper;
  // The brute's long arms and the fodder's splayed legs fold in close at rest, so the curled
  // body comes to two thirds of its standing length.
  const tuck = b.knuckles || b.splay ? 0 : 1;
  switch (pose) {
    case "stand":
      return {
        pitch: 0,
        shift: [0, 0],
        neck: big ? -0.12 : -0.06,
        head: 0.08,
        jaw: 0.16,
        // The hunter stands open, forefeet forward and hind feet back, so ground shows under
        // its belly even at 12 px.
        fore:
          b.family === "hunter"
            ? [{ dx: reach * 0.5, lift: reach * 0.04 }, { dx: reach * 0.3 }]
            : [{ dx: reach * 0.2, lift: reach * 0.04 }, { dx: -reach * 0.05 }],
        hind:
          b.family === "hunter"
            ? [{ dx: -hu * 0.6 }, { dx: -hu * 0.35 }]
            : [{ dx: -hu * 0.12 }, { dx: hu * 0.2 }],
        gills: "open",
        eye: true,
        tail: 0.1,
      };
    case "stalk":
      return {
        pitch: -0.1,
        shift: [-8, -b.back * 0.12],
        neck: -0.45,
        head: 0.32,
        jaw: 0.1,
        fore: [{ dx: reach * 0.4, lift: reach * 0.1 }, { dx: -reach * 0.1 }],
        hind: [{ dx: -hu * 0.25 }, { dx: hu * 0.1 }],
        gills: "open",
        eye: true,
      };
    case "walk0":
    case "walk1":
    case "walk2":
    case "walk3":
      return walkSpec(b, Number(pose.slice(4)));
    case "windup":
      if (big)
        return {
          // Rearing back, away from the target: the weight sunk onto bent hind legs,
          // the spine tipped back past upright so the head is behind the hind feet,
          // the head thrown back with the jaw wide, and both forelimbs raised above the
          // shoulder and bent, reaching out in front with ground between them and the head.
          pitch: 1.72,
          shift: [-10, -36],
          neck: -0.14,
          head: -0.46,
          jaw: 0.72,
          // In the tipped torso's frame (x up the spine, z out of the back): the upper arms
          // drop forward from the chest to elbows bent out below and in front, and the
          // forearms rise to wrists above the shoulder, well out in front of the jaw, the
          // claws hooked towards the target. The far arm is lower and nearer the body.
          fore: [
            { air: v(22, 62, -146), elbow: v(-1, 0.5, -0.6) },
            { air: v(8, 30, -136), elbow: v(-1, 0.4, -0.6) },
          ],
          // One hind foot braced forward under where the chest stood, so the animal
          // rears over its own foothold rather than leaving it.
          hind: [
            { dx: hu * 1.35, dy: 12 },
            { dx: hu * 0.2, dy: 4 },
          ],
          gills: "open",
          eye: true,
          tail: -0.5,
        };
      return {
        // Crouched back on the haunches, the jaw open.
        pitch: 0.2,
        shift: [-hu * 0.55, -b.back * 0.2],
        neck: fodder ? 0.55 : 0.32,
        head: fodder ? -0.1 : -0.24,
        // The fodder's short neck holds its head over the forefeet. Its jaw opens less and
        // the head turns a little away from the viewer, which carries it up the screen, so
        // no paw sits hidden behind the head with its claws showing under the jaw.
        jaw: fodder ? 0.5 : 0.8,
        turn: fodder ? -0.3 : 0,
        turnOut: fodder,
        fore: [{ dx: reach * -0.04 }, { dx: reach * -0.28 }],
        hind: [{ dx: hu * 0.05 }, { dx: -hu * 0.2 }],
        gills: "open",
        eye: true,
      };
    case "contact":
      if (big)
        return {
          // Down forelimbs first, the jaws on the point the forefeet straddle.
          pitch: -0.15,
          shift: [50, -18],
          neck: -0.06,
          head: 0.0,
          jaw: 0.02,
          fore: [
            { dx: reach * 0.95, dy: 34 },
            { dx: reach * 0.9, dy: 26 },
          ],
          hind: [{ dx: hu * 0.5 }, { dx: hu * 0.15 }],
          gills: "open",
          // Lunging away, the head is down behind the shoulders, so the covers tip up.
          gillsUp: 0.8,
          eye: true,
          tail: 0.2,
        };
      return {
        // At full stretch along the facing.
        pitch: fodder ? -0.02 : -0.08,
        shift: [hu * 0.75, fodder ? 0 : -b.back * 0.04],
        neck: fodder ? 0 : -0.12,
        head: 0.06,
        jaw: 0.02,
        fore: [{ dx: reach * 0.75 }, { dx: reach * 0.35, lift: reach * 0.12 }],
        hind: [{ dx: -hu * 0.05 }, { dx: hu * 0.45 }],
        gills: "open",
        eye: true,
      };
    case "hit":
      return {
        // The hips over the planted hind feet, the shoulder and head thrown back, the body
        // sunk a little so the braced forelimb stays bent at the elbow.
        pitch: big ? 0.3 : 0.26,
        shift: [-hu * 0.35, -b.back * (big ? 0.17 : 0.2)],
        neck: 0.34,
        head: -0.42,
        jaw: 0.62,
        // The fodder's head turns to the right, off the forefoot below its jaw.
        turn: fodder ? -0.3 : 0.25,
        // The raised forefoot is the near one. Raised on the far side, facing E or SE, it
        // sits behind the head and only its claws show, under the jaw.
        foreNear: true,
        fore: [
          b.family === "hunter"
            ? // The hunter's paw comes up with the wrist over the elbow, as the brute's and
              // the elite's do, so it doesn't read as a crouch or as two feet together.
              { air: v(30, 26, -46), elbow: v(-0.5, 0.3, -1) }
            : { dx: reach * (fodder ? 0.4 : 0.16), lift: reach * (fodder ? 0.1 : 0.32) },
          { dx: -reach * (fodder ? 0.4 : 0.28) },
        ],
        hind: [{ dx: hu * 0.05 }, { dx: -hu * 0.12 }],
        gills: "open",
        eye: true,
        tail: 0.45,
      };
    case "rest":
      return {
        // Curled: the spine bent round so the head comes back to lie on the forefeet beside
        // the flank, the hind legs tucked under, the tail wrapped round towards the nose.
        // The brute rests with its chest a little up on its folded arms, so a curled brute
        // stands 1.2 times as tall as a curled hunter in any facing.
        pitch: b.knuckles ? 0.12 : 0,
        shift: [0, 0],
        curl: curlOf(b),
        neck: { headZ: headRestZ(b) },
        head: 0.1,
        jaw: 0,
        // The fodder's long head turns further, into the crook of the curl.
        turn: b.splay ? 1.8 : 1.6,
        fore: [
          { folded: true, dx: reach * 0.25 * tuck },
          { folded: true, dx: reach * 0.19 * tuck },
        ],
        hind: [{ folded: true }, { folded: true, dx: -8 }],
        gills: "shut",
        eye: false,
        belly: true,
        tail: -0.3,
        tailWrap: 0.75,
      };
    case "rest-up":
      return {
        // The same curled body with the neck raised and the head along the facing. The brute's
        // head hangs below its hump, so it props its chest up on its folded arms to lift it.
        pitch: b.knuckles ? 0.3 : 0,
        shift: [0, 0],
        curl: curlOf(b),
        neck: { headZ: craniumMid(b)[2] * 1.25 },
        head: 0.02,
        jaw: 0.04,
        headAlong: true,
        fore: [
          { folded: true, dx: reach * 0.48 },
          { folded: true, dx: reach * 0.56 },
        ],
        hind: [{ folded: true }, { folded: true, dx: -8 }],
        gills: "shut",
        eye: true,
        belly: true,
        tail: -0.3,
        tailWrap: 0.75,
      };
    case "rest-low":
      return {
        // Sprawled: belly down at full length, the forelegs out ahead with the chin on the
        // ground between the paws, the hind legs out to one side.
        pitch: 0,
        shift: [0, 0],
        neck: { headZ: chinDownZ(b) },
        head: 0.12,
        jaw: 0,
        // The fodder's splayed legs fold flat against its sides instead, so a heap of them
        // doesn't tangle.
        fore: b.splay
          ? [
              { folded: true, dx: 10 },
              { folded: true, dx: 4 },
            ]
          : [{ lie: { dx: reach * 0.95, out: 0 } }, { lie: { dx: reach * 0.85, out: 0 } }],
        hind: b.splay
          ? [{ folded: true }, { folded: true, dx: -6 }]
          : [
              { lie: { dx: -hu * 0.55, out: (hu + b.hind.lower) * 0.85 } },
              { lie: { dx: -hu * 1.25, out: (hu + b.hind.lower) * 0.45 } },
            ],
        gills: "shut",
        eye: false,
        belly: true,
        tail: -0.3,
      };
    case "fall":
      return {
        // The forelegs buckle and the head drops.
        pitch: -0.5,
        shift: [hu * 0.15, -b.back * 0.12],
        neck: -0.25,
        head: 0.15,
        jaw: 0.4,
        fore: [
          { folded: true, dx: reach * 0.36 },
          { folded: true, dx: reach * 0.2 },
        ],
        hind: [{ dx: hu * 0.3 }, { dx: hu * 0.05 }],
        gills: "shut",
        eye: false,
        tail: -0.2,
      };
    case "dead":
      return {
        // On its side with the legs out and the jaw slack.
        pitch: 0,
        shift: [0, 0],
        neck: -0.1,
        head: 0.12,
        jaw: 0.42,
        fore: [
          { air: v(reach * 0.45, 10, -reach * 0.8) },
          { air: v(reach * 0.2, 2, -reach * 0.88) },
        ],
        hind: [
          { air: v(-hu * 0.9, 10, -(hu + b.hind.lower) * 0.78) },
          { air: v(-hu * 0.4, 2, -(hu + b.hind.lower) * 0.86) },
        ],
        gills: "dead",
        eye: false,
        side: true,
        tail: 0,
      };
  }
}

/**
 * The brute's awake drawings. It stands on its fists, one half a fist ahead of the other;
 * stalks with the elbows bent, the chin near the ground and one fist reaching; rears; slams
 * both fists down either side of the bite; and takes a blow with one hand thrown up.
 */
function bruteSpec(b: Build, pose: StillPose): PoseSpec {
  const hu = b.hind.upper;
  const halfFist = b.fore.paw * 0.5;
  switch (pose) {
    case "stand":
      return {
        pitch: 0,
        shift: [0, 0],
        neck: -0.12,
        head: 0.08,
        jaw: 0.16,
        fore: [{ dx: halfFist * 0.45 }, { dx: -halfFist * 0.55 }],
        hind: [{ dx: -hu * 0.12 }, { dx: hu * 0.2 }],
        gills: "open",
        eye: true,
      };
    case "stalk":
      return {
        pitch: -0.12,
        shift: [-6, -40],
        neck: -0.18,
        head: 0.2,
        jaw: 0.1,
        fore: [{ dx: 46, lift: 16 }, { dx: -14 }],
        hind: [{ dx: -hu * 0.3 }, { dx: hu * 0.1 }],
        gills: "open",
        eye: true,
      };
    case "windup":
      return {
        // Rearing back as the elite does, the elbows kept bent.
        pitch: 1.72,
        shift: [-10, -20],
        neck: -0.14,
        head: -0.46,
        jaw: 0.72,
        // The far hand is lower, so seen side on it falls below the head rather than behind it.
        foreNear: true,
        fore: [
          { air: v(30, 84, -148), elbow: v(-1, 0.5, -0.6) },
          { air: v(-10, 45, -120), elbow: v(-1, 0.2, -0.8) },
        ],
        hind: [
          { dx: hu * 1.6, dy: 12 },
          { dx: hu * 0.3, dy: 4 },
        ],
        gills: "open",
        eye: true,
      };
    case "contact":
      return {
        // Both fists slammed down either side of the bite's line, the head lunging low past them.
        pitch: -0.1,
        shift: [30, 0],
        neck: -0.2,
        head: -0.5,
        jaw: 0.02,
        // The fists land behind the jaws, so side on the head lunges out past the near
        // forearm rather than behind it.
        fore: [
          { dx: 60, dy: 20 },
          { dx: 54, dy: 14 },
        ],
        hind: [{ dx: hu * 0.6 }, { dx: hu * 0.2 }],
        gills: "open",
        gillsUp: 0.8,
        eye: true,
      };
    case "hit":
      return {
        // The shoulder and head thrown back, one hand flung up and out, open.
        pitch: 0.3,
        shift: [-hu * 0.4, -26],
        neck: 0.34,
        head: -0.42,
        jaw: 0.62,
        turn: 0.25,
        foreNear: true,
        fore: [{ air: v(34, 44, -70), elbow: v(-1, 0.6, -0.4) }, { dx: -30 }],
        hind: [{ dx: hu * 0.05 }, { dx: -hu * 0.12 }],
        gills: "open",
        eye: true,
      };
  }
}

/**
 * The fodder's awake drawings: it stands with one forefoot ahead; sits back on its hips with
 * the forelegs straight, chest and head up and the jaw wide; lunges flat; and is thrown up
 * and back with one forefoot off the ground.
 */
function fodderSpec(_b: Build, pose: StillPose): PoseSpec {
  switch (pose) {
    case "stand":
    case "stalk":
      return {
        pitch: 0,
        shift: [0, 0],
        neck: -0.04,
        head: 0.06,
        jaw: 0.2,
        // The right forefoot reaches out ahead of the nose and the left hind foot back past
        // the rump, so side on a leg sticks out at each end of the body.
        fore: [{ dx: 12 }, { dx: 32 }],
        hind: [{ dx: -30 }, { dx: -8 }],
        gills: "open",
        eye: true,
      };
    case "windup":
      return {
        pitch: 0.95,
        shift: [-22, 4],
        neck: 0.2,
        head: -0.45,
        jaw: 0.8,
        fore: [{ dx: -14 }, { dx: 12 }],
        hind: [{ dx: -10 }, { dx: -2 }],
        gills: "open",
        eye: true,
      };
    case "contact":
      return {
        pitch: -0.06,
        shift: [32, -6],
        neck: -0.04,
        head: 0.04,
        jaw: 0.02,
        fore: [{ dx: 44 }, { dx: 26 }],
        hind: [{ dx: 4 }, { dx: 22 }],
        gills: "open",
        eye: true,
      };
    case "hit":
      return {
        pitch: 0.34,
        shift: [-14, 0],
        neck: 0.3,
        head: -0.36,
        jaw: 0.6,
        foreNear: true,
        // The raised forefoot goes up and out to the side, clear of the head.
        // The far one is set back, out from under the head.
        fore: [
          { dx: 30, dy: 36, lift: 26 },
          { dx: -36, dy: 16 },
        ],
        hind: [{ dx: 2 }, { dx: -8 }],
        gills: "open",
        eye: true,
      };
  }
}

/**
 * A walk drawing: four a step (two for fodder). The hunter and the elite walk in lateral
 * sequence; the brute knuckle-walks and the fodder crawls in diagonal pairs. Planted feet
 * move back at the body's speed, so they don't slide.
 */
function walkSpec(b: Build, frame: number): PoseSpec {
  const fodder = b.family === "fodder";
  const pairs = fodder || b.family === "brute";
  const n = fodder ? 2 : 4;
  const stride = fodder ? 34 : (b.fore.upper + b.fore.lower) * 0.42;
  // Each leg's phase offset: left hind, left fore, right hind, right fore.
  const offsets = pairs ? [0, 0.5, 0.5, 0] : [0, 0.25, 0.5, 0.75];
  const swing = fodder ? 0.5 : pairs ? 0.5 : 0.3;
  // The brute's drawings fall a quarter of the swing in, so each shows one pair lifted.
  const phase = b.family === "brute" ? 0.125 : 0;
  const foot = (off: number, scale: number): FootSpec => {
    const p = (frame / n + off + phase) % 1;
    if (p < 1 - swing) {
      const t = p / (1 - swing);
      return { dx: (0.5 - t) * stride * scale };
    }
    const t = (p - (1 - swing)) / swing;
    return { dx: (t - 0.5) * stride * scale, lift: Math.sin(Math.PI * t) * stride * 0.32 };
  };
  const bob = Math.cos((frame / n) * Math.PI * 4) * b.back * 0.012;
  return {
    pitch: 0,
    shift: [0, bob],
    neck: -0.12 + 0.04 * Math.sin((frame / n) * Math.PI * 2),
    head: 0.08,
    jaw: 0.16,
    turn: fodder ? (frame ? 0.18 : -0.18) : 0,
    // The brute's head hangs below its hump, so walking away its covers tip up to show.
    ...(b.family === "brute" ? { gillsUp: 0.5 } : {}),
    fore: [foot(offsets[1] as number, 1), foot(offsets[3] as number, 1)],
    hind: [foot(offsets[0] as number, 0.9), foot(offsets[2] as number, 0.9)],
    gills: "open",
    eye: true,
    tail: 0.1 * Math.sin((frame / n) * Math.PI * 2),
  };
}

// ---------------------------------------------------------------------------
// Posing: torso transform, legs by two-bone reach, the neck and head.

/** A rigid transform: a 3x3 rotation (rows) and a translation. */
interface Xf {
  readonly m: readonly [V3, V3, V3];
  readonly t: V3;
}
const apply = (x: Xf, p: V3): V3 => add(v(dot(x.m[0], p), dot(x.m[1], p), dot(x.m[2], p)), x.t);
const rotOnly = (x: Xf, p: V3): V3 => v(dot(x.m[0], p), dot(x.m[1], p), dot(x.m[2], p));
/** `a` after `b`. */
const compose = (a: Xf, b: Xf): Xf => {
  const col = (j: 0 | 1 | 2): V3 => v(b.m[0][j], b.m[1][j], b.m[2][j]);
  const m: [V3, V3, V3] = [
    v(dot(a.m[0], col(0)), dot(a.m[0], col(1)), dot(a.m[0], col(2))),
    v(dot(a.m[1], col(0)), dot(a.m[1], col(1)), dot(a.m[1], col(2))),
    v(dot(a.m[2], col(0)), dot(a.m[2], col(1)), dot(a.m[2], col(2))),
  ];
  return { m, t: apply(a, b.t) };
};
const ID: Xf = { m: [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)], t: v(0, 0, 0) };
const about = (m: [V3, V3, V3], pivot: V3): Xf => ({
  m,
  t: sub(pivot, v(dot(m[0], pivot), dot(m[1], pivot), dot(m[2], pivot))),
});
/** Rotation about the y axis through `pivot`, nose up positive. */
function pitchAbout(angle: number, pivot: V3): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(c, 0, -s), v(0, 1, 0), v(s, 0, c)], pivot);
}
/** Rotation about the x axis through `pivot`; positive lifts the left side. */
function rollAbout(angle: number, pivot: V3): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(1, 0, 0), v(0, c, -s), v(0, s, c)], pivot);
}
/** Rotation about the vertical through `pivot`; positive turns left. */
function yawAbout(angle: number, pivot: V3): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(c, -s, 0), v(s, c, 0), v(0, 0, 1)], pivot);
}
const translate = (t: V3): Xf => ({ m: ID.m, t });

/** The bending joint of a two-part limb from `a` towards `target`, bent towards `hint`. */
function reach(
  a: V3,
  target: V3,
  l1: number,
  l2: number,
  hint: V3,
  most = 1,
): { joint: V3; end: V3 } {
  const d = sub(target, a);
  const dist = len3(d);
  const dir = norm(d);
  const dd = Math.min((l1 + l2) * most - 0.5, Math.max(Math.abs(l1 - l2) + 1, dist));
  const end = add(a, mul(dir, dd));
  const h0 = sub(hint, mul(dir, dot(hint, dir)));
  const h = norm(len3(h0) < 1e-6 ? v(0, 0, 1) : h0);
  const x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { joint: add(add(a, mul(dir, x)), mul(h, y)), end };
}

/** One limb posed: its chain of points from the socket down to the toe, with radii. */
interface LimbPose {
  readonly side: 1 | -1;
  readonly hind: boolean;
  readonly pts: readonly V3[];
  readonly radii: readonly number[];
  readonly claws: number;
  /** Folded under a lying body. */
  readonly folded: boolean;
  /** A forefoot closed into a fist turned under: from the wrist (pts[3]) down to its knuckles (pts[4]). */
  readonly fist: boolean;
}

interface Posed {
  readonly b: Build;
  readonly spec: PoseSpec;
  readonly torso: Xf;
  /** A point of the body's own frame to where the pose puts it: the torso's move after the curl. */
  readonly body: (p: V3) => V3;
  /** The rigid frame of the body at a point along the spine, curl included. */
  readonly frameAt: (x: number) => Xf;
  readonly head: Xf;
  readonly limbs: readonly LimbPose[];
  readonly tail: readonly V3[];
  /** Which side a curl turns to, and a sprawl lays its legs: 1 left, -1 right. */
  readonly towards: 1 | -1;
}

/** The side of a body facing the viewer in a facing: 1 for its left, -1 for its right. */
function viewerSide(facing: Facing): 1 | -1 {
  const h = headingOf(facing);
  return -Math.sin(h) * VIEW[0] + Math.cos(h) * VIEW[1] > 0 ? 1 : -1;
}

/**
 * The spine bent round in the ground plane, `angle` radians from the first station to the
 * last, centred halfway: a point of the body at x is carried by the rigid frame of the
 * bent spine there. Ahead of the chest and behind the rump the body runs on straight.
 */
function bender(b: Build, angle: number): (x: number) => Xf {
  const xa = (b.stations[0] as Station).x;
  const xb = (b.stations[b.stations.length - 1] as Station).x;
  if (Math.abs(angle) < 1e-6) return () => ID;
  const x0 = (xa + xb) / 2;
  const k = angle / (xb - xa);
  return (x) => {
    const xc = Math.min(xb, Math.max(xa, x));
    const th = k * (xc - x0);
    const at = v(x0 + Math.sin(th) / k, (1 - Math.cos(th)) / k, 0);
    const m = yawAbout(th, v(0, 0, 0)).m;
    return { m, t: sub(at, v(m[0][0] * xc, m[1][0] * xc, 0)) };
  };
}

function pose(b: Build, p: Pose, facing: Facing): Posed {
  const spec = poseSpec(b, p);
  const towards = viewerSide(facing);
  const hipPivot = v(b.hind.socket[0], 0, b.hind.socket[2]);
  let torso = compose(
    translate(v(spec.shift[0], 0, spec.shift[1])),
    pitchAbout(spec.pitch, hipPivot),
  );
  const low = Math.min(...b.stations.map((s) => s.z - s.h));
  if (spec.belly) {
    // Let the belly down onto the ground.
    torso = compose(translate(v(0, 0, -low + b.back * 0.03)), torso);
  }
  if (spec.side) {
    // Rolled so the legs point at the viewer's side, then let down onto the ground.
    const mid = b.stations.reduce((s, st) => s + st.z, 0) / b.stations.length;
    const roll = Math.cos(headingOf(facing)) > 0 ? -Math.PI / 2 : Math.PI / 2;
    torso = compose(rollAbout(roll, v(0, 0, mid)), torso);
    const bottom = Math.min(...b.stations.map((s) => apply(torso, v(s.x, 0, s.z))[2] - s.w));
    torso = compose(translate(v(0, 0, -bottom + 2)), torso);
  }
  const bend = bender(b, (spec.curl ?? 0) * towards);
  const frameAt = (x: number): Xf => compose(torso, bend(x));
  // Curled up, a body that settles keeps its belly where it is and brings everything above
  // it down: the back, the shoulders and the hips.
  const settle = spec.belly && spec.curl ? (b.settle ?? 1) : 1;
  const body = (q: V3): V3 =>
    apply(frameAt(q[0]), settle === 1 ? q : v(q[0], q[1], low + (q[2] - low) * settle));
  /** A point on the ground in the body's frame at x, carried round by the curl only. */
  const onCurl = (q: V3): V3 => apply(bend(q[0]), q);

  // Neck and head.
  const last = b.stations[b.stations.length - 1] as Station;
  const neckBase = v(last.x - 20, 0, last.z);
  const headRoot = v(b.skull.x + 10, 0, b.skull.z);
  const neckFrame = frameAt(neckBase[0]);
  let turn: number;
  if (spec.curl) {
    // On a curled body the head turns on round towards the curl, or back along the facing
    // and 0.45 radians out towards the viewer. Facing SE and SW that would point it at the
    // viewer, so there it turns the other way, across the picture, and shows in profile.
    const along = Math.atan2(neckFrame.m[1][0], neckFrame.m[0][0]);
    const across = facing === "SE" || facing === "SW" ? -0.45 : 0.45;
    turn = spec.headAlong ? -along + across * towards : (spec.turn ?? 0) * towards;
  } else if (spec.gills === "shut" && (facing === "NW" || facing === "SE")) {
    // A resting head turns out from behind the body. Facing NW or SE the projection's shear
    // slides the head back over the body, so those two turn it a full radian to the left.
    turn = 1;
  } else if (!isLying(p) && FROM_BEHIND.includes(facing) && Math.abs(spec.turn ?? 0) < 0.35) {
    // Walking away, the head turns towards the viewer's side, so it and a gill cover come
    // out from behind the shoulders.
    turn = (facing === "N" ? HEAD_OFF_AXIS : HEAD_BEHIND) * towards;
  } else if (facing === "S" && !isLying(p) && Math.abs(spec.turn ?? 0) < 0.35) {
    // Seen from the front the head turns off the body's line, so the two gill covers and
    // the two sides of the head differ.
    turn = HEAD_OFF_AXIS * towards;
  } else {
    turn = (spec.turn ?? 0) * (spec.turnOut ? towards : 1);
  }
  // Seen from the front the brute's hung head comes down the screen into the gap between
  // its fists and closes it, so standing or walking towards the viewer it holds the head
  // up on its neck. Facing S it then tips the head down again at the skull, so the snout
  // points at the ground and the tusked jaw shows under the brow instead of the head
  // reading as a square block from the front. Facing SE the raised head also breaks the
  // top of its outline at 12 px, where it was a block like the hunter's.
  const headUp = b.knuckles && (p === "stand" || isWalk(p));
  const headPitch = spec.head + (headUp && facing === "S" ? -0.3 : 0);
  // On a curled body the head turns far round, so the neck dips it after the turn, about
  // the head's own crosswise line, rather than rolling the turned head onto its side.
  const headFor = (angle: number): Xf =>
    compose(
      neckFrame,
      compose(
        spec.curl
          ? compose(yawAbout(turn, neckBase), pitchAbout(angle, neckBase))
          : compose(pitchAbout(angle, neckBase), yawAbout(turn, neckBase)),
        pitchAbout(headPitch, headRoot),
      ),
    );
  let neckAngle = typeof spec.neck === "number" ? spec.neck : 0;
  if (headUp) {
    if (facing === "S") neckAngle += 0.5;
    else if (facing === "SE") neckAngle += 0.7;
  }
  if (typeof spec.neck !== "number") {
    // The neck pitch that sets the head's centre at the asked height.
    const want = spec.neck.headZ;
    let err = Number.POSITIVE_INFINITY;
    for (let a = -1.4; a <= 0.6; a += 0.02) {
      const z = apply(headFor(a), craniumMid(b))[2];
      if (Math.abs(z - want) < err) {
        err = Math.abs(z - want);
        neckAngle = a;
      }
    }
  }
  const head = headFor(neckAngle);

  // Legs.
  const limbs: LimbPose[] = [];
  for (const hind of [false, true]) {
    const L = hind ? b.hind : b.fore;
    const r = L.r;
    const at = frameAt(L.socket[0]);
    const up = rotOnly(at, v(0, 0, 1));
    const fwd = rotOnly(at, v(1, 0, 0));
    for (const side of [1, -1] as const) {
      const first = !hind && spec.foreNear ? towards : 1;
      let fs = (hind ? spec.hind : spec.fore)[side === first ? 0 : 1] ?? still;
      // Taking a blow seen from behind, the big families' raised forefoot swings out past
      // the flank, so it breaks the outline rather than lying on the side as a dark lump.
      if (p === "hit" && facing === "N" && !hind && side === first && b.fore.claws > 0) {
        if (b.family === "brute" && fs.air) fs = { ...fs, air: add(fs.air, v(10, 44, 10)) };
        else if (b.family === "elite")
          fs = { ...fs, dy: (fs.dy ?? 0) + 70, lift: (fs.lift ?? 0) + 30 };
      }
      const mirror = (q: V3): V3 => v(q[0], q[1] * side, q[2]);
      const socket = body(mirror(L.socket));
      const ground = v(L.foot[0] + (fs.dx ?? 0), (L.foot[1] + (fs.dy ?? 0)) * side, fs.lift ?? 0);
      // A leg lying out: where its foot lies, in the body's frame, carried by the torso's move.
      const lying = (dx: number, out: number, z: number): V3 => {
        const y = out !== 0 ? towards * (L.foot[1] + out) : L.foot[1] * side;
        const q = apply(torso, v(L.socket[0] + dx, y, 0));
        return v(q[0], q[1], z);
      };
      if (!hind) {
        // Foreleg: shoulder, elbow (bent back), wrist, then the paw.
        let wrist: V3;
        let toe: V3;
        const fist = b.knuckles && !fs.air && !fs.lie && !fs.folded;
        if (fist) {
          // On the knuckles: the wrist stands a fist's height over the ground and the
          // knuckles are under it, a little ahead.
          wrist = v(ground[0] - L.paw * 0.08, ground[1], ground[2] + fistHeight(L));
          toe = v(ground[0] + L.paw * 0.1, ground[1], ground[2]);
        } else if (fs.air) {
          wrist = apply(at, add(mirror(L.socket), mirror(fs.air)));
          toe = add(wrist, mul(norm(add(fwd, mul(up, -0.7))), L.paw));
        } else if (fs.lie) {
          // Out ahead on the ground, the forearm flat and the paw beyond it.
          wrist = lying(fs.lie.dx - L.paw * 0.5, fs.lie.out, r[3] * 0.9);
          toe = add(wrist, add(mul(fwd, L.paw * 0.9), v(0, 0, -r[3] * 0.3)));
        } else if (fs.folded && b.splay) {
          // A splayed leg folds flat along the flank: the knee on the ground beside the
          // chest, the lower leg lying back along the side, the foot turned forward.
          const y = (L.socket[1] + r[3] * 0.8) * side;
          const x = L.socket[0] + L.upper * 0.5 - L.lower * 0.5 + (fs.dx ?? 0);
          wrist = onCurl(v(x, y, r[3] * 0.9));
          toe = onCurl(v(x + L.paw * 0.9, y, r[3] * 0.6));
        } else if (fs.folded && b.knuckles) {
          // The brute's long arm folds flat beside the chest: the elbow low behind the
          // shoulder, the forearm forward on the ground, the hand open. On the outside of the
          // curl it lies in under the chest.
          const outside = spec.curl !== undefined && side !== towards;
          const y = (outside ? L.socket[1] * 0.3 : L.socket[1] + r[3] * 0.4) * side;
          const x = L.socket[0] + 20 + (fs.dx ?? 0);
          wrist = onCurl(v(x, y, r[3] * 0.9));
          toe = onCurl(v(x + L.paw * 0.8, y, r[3] * 0.5));
        } else if (fs.folded) {
          const q = v(
            L.socket[0] + (fs.dx ?? 0),
            (L.foot[1] * 0.72 + (fs.dy ?? 0)) * side,
            r[4] * 0.7,
          );
          wrist = onCurl(v(q[0] - L.paw * 0.7, q[1], r[4] * 0.8));
          toe = onCurl(add(q, v(L.paw * 0.35, 0, -r[4] * 0.1)));
        } else {
          const ankle = b.highWrist ? r[4] * 1.7 : r[4] * 1.1;
          wrist = v(ground[0] - L.paw * (b.highWrist ? 0.1 : 0.4), ground[1], ground[2] + ankle);
          toe = v(ground[0] + L.paw * 0.6, ground[1], ground[2] + r[4] * 0.6);
        }
        const outward = mul(rotOnly(at, v(0, 1, 0)), side);
        const hint = fs.elbow
          ? rotOnly(at, mirror(fs.elbow))
          : fs.lie
            ? add(add(mul(fwd, -0.3), mul(up, 0.6)), mul(outward, 0.8))
            : b.splay && !fs.folded
              ? // The knee goes up and out, over the back beside it.
                add(mul(up, 1), mul(outward, 0.7))
              : add(mul(fwd, -1), mul(up, fs.folded ? 0.6 : 0.1));
        // A foreleg never reaches its full length, so the elbow always shows.
        let { joint, end } = reach(socket, wrist, L.upper, L.lower, hint, 0.975);
        if (fs.folded && b.splay) {
          joint = onCurl(
            v(L.socket[0] + L.upper * 0.5, (L.socket[1] + r[2] * 0.7) * side, r[2] * 1.1),
          );
          end = wrist;
        } else if (fs.folded && b.knuckles) {
          const outside = spec.curl !== undefined && side !== towards;
          joint = onCurl(
            v(
              L.socket[0] - 30,
              (outside ? L.socket[1] * 0.6 : L.socket[1] + r[2] * 0.8) * side,
              r[2] * 1.3,
            ),
          );
          end = wrist;
        }
        const shift = sub(end, wrist);
        const midUpper = lerp3(socket, joint, 0.5);
        // A raised paw hooks on from the forearm, its claws turned down.
        const paw = fs.elbow
          ? add(end, mul(norm(add(norm(sub(end, joint)), v(0, 0, -0.9))), L.paw))
          : add(toe, shift);
        limbs.push({
          side,
          hind,
          pts: [socket, midUpper, joint, end, paw],
          radii: [r[0], r[1], r[2], r[3], r[4] * 0.8],
          claws: L.claws,
          folded: fs.folded === true,
          fist,
        });
      } else {
        // Hind leg: hip, knee (forward), hock (back), foot.
        let hock: V3;
        let foot: V3;
        let toe: V3;
        if (fs.air) {
          hock = apply(at, add(mirror(L.socket), mirror(fs.air)));
          foot = add(hock, mul(norm(add(mul(up, -1), mul(fwd, 0.5))), L.hock));
          toe = add(foot, mul(fwd, L.paw * 0.8));
        } else if (fs.lie) {
          // Out to the side on the ground: the hock down, the foot turned back and out.
          hock = lying(fs.lie.dx, fs.lie.out, r[3]);
          const outward = norm(sub(v(hock[0], hock[1], 0), v(socket[0], socket[1], 0)));
          foot = add(hock, add(mul(outward, L.hock * 0.9), v(0, 0, r[4] * 0.85 - r[3])));
          toe = add(foot, add(mul(outward, L.paw * 0.8), v(0, 0, -r[4] * 0.2)));
        } else if (fs.folded && b.splay) {
          // A splayed leg folds flat along the flank: the knee on the ground ahead of the
          // hip, the lower leg lying back beside the rump, the foot turned back.
          const y = (L.socket[1] + r[3] * 0.8) * side;
          const x = L.socket[0] + L.upper * 0.6 - L.lower * 0.6 + (fs.dx ?? 0);
          hock = onCurl(v(x, y, r[3]));
          foot = onCurl(v(x - L.hock * 0.8, y, r[4] * 0.7));
          toe = onCurl(v(x - L.hock * 0.8 - L.paw * 0.7, y, r[4] * 0.6));
        } else if (fs.folded) {
          // Tucked: the heel on the ground beside the hip, the foot along the belly ahead of it.
          // On the outside of a curl the leg lies under the belly, out of the outline.
          const outside = spec.curl !== undefined && side !== towards;
          const heel = v(
            L.socket[0] - L.hock * 0.3 + (fs.dx ?? 0),
            (outside ? L.foot[1] * 0.55 : L.foot[1] + r[3]) * side,
            r[3],
          );
          const c = onCurl;
          hock = c(heel);
          foot = c(v(heel[0] + L.hock * 1.1, heel[1] + side * 2, r[4] * 0.7));
          toe = c(v(heel[0] + L.hock * 1.1 + L.paw * 0.7, heel[1] + side * 2, r[4] * 0.6));
        } else {
          foot = v(ground[0], ground[1], ground[2] + r[4] * 0.7);
          hock = v(ground[0] - L.hock * 0.3, ground[1], ground[2] + L.hock);
          toe = v(ground[0] + L.paw * 0.8, ground[1], ground[2] + r[4] * 0.5);
        }
        const left = rotOnly(at, v(0, 1, 0));
        const hint = fs.lie
          ? add(mul(up, 0.7), mul(fwd, 0.6))
          : b.splay && !fs.folded
            ? add(mul(up, 1), mul(left, side * 0.7))
            : add(
                add(fwd, mul(up, fs.folded ? 0.5 : 0)),
                mul(left, side * (fs.folded ? 0.9 : 0.1)),
              );
        let { joint, end } = reach(socket, hock, L.upper, L.lower, hint);
        if (fs.folded && b.splay)
          joint = onCurl(
            v(L.socket[0] + L.upper * 0.6, (L.socket[1] + r[2] * 0.7) * side, r[2] * 1.1),
          );
        // A tucked leg's hock stays on the ground where it was put; the reach only finds the knee.
        const shift = fs.folded ? v(0, 0, 0) : sub(end, hock);
        const midUpper = lerp3(socket, joint, 0.5);
        limbs.push({
          side,
          hind,
          pts: [socket, midUpper, joint, fs.folded ? hock : end, add(foot, shift), add(toe, shift)],
          radii: [r[0], r[1], r[2], r[3], r[4] * 0.85, r[4] * 0.7],
          claws: L.claws,
          folded: fs.folded === true,
          fist: false,
        });
      }
    }
  }

  // The elite's tail runs back and down from the rump to the ground behind it, whatever
  // the torso does: in a rear it is the third point the animal leans on. On a curled body
  // it wraps round towards the nose.
  const tail: V3[] = [];
  if (b.tail.length > 0) {
    const rump = b.stations[1] as Station;
    const root = body(v(rump.x - 6, 0, rump.z + rump.h * 0.15));
    tail.push(root);
    const lift = spec.tail ?? 0;
    const angles = [-0.45 + lift, -0.7 + lift * 0.6, -0.35 + lift * 0.3];
    const flat = bend(rump.x);
    // Facing SE and SW the curl comes round towards the viewer and a tail wrapped the same
    // way lies hidden behind it, so there it sweeps out the other way, clear of the rump.
    const wrap = (spec.tailWrap ?? 0) * towards * (facing === "SE" || facing === "SW" ? -0.7 : 1);
    let at = root;
    for (const [i, a] of angles.entries()) {
      const dirLocal = v(-Math.cos(a), (i - 1) * 0.15, Math.sin(a));
      const dir = spec.side
        ? rotOnly(torso, dirLocal)
        : rotOnly(compose(flat, yawAbout(-wrap * (i + 1), v(0, 0, 0))), dirLocal);
      at = add(at, mul(norm(dir), b.tailSeg));
      if (at[2] < 8) at = v(at[0], at[1], 8);
      tail.push(at);
    }
  }
  return { b, spec, torso, body, frameAt, head, limbs, tail, towards };
}

// ---------------------------------------------------------------------------
// Faces: what a posed animal is made of, in world space, before painting.

type Kind = "torso" | "head" | "limb" | "plate" | "tail" | "gill";

interface Face {
  readonly pts: readonly V3[];
  /** Outward normal. */
  readonly n: V3;
  readonly ramp: Ramp;
  /** One colour, whatever the light. */
  readonly flat?: number;
  /** Drawn from either side. */
  readonly twoSided?: boolean;
  /** No outline of its own: it lies on another face. */
  readonly bare?: boolean;
  /** Added to its depth for drawing order. */
  readonly bias?: number;
  /** Takes flecks of the light value along its edges, close up. */
  readonly flecks?: boolean;
  /** The normal its value is lit from, where that isn't its own: a plane it is part of. */
  readonly toneN?: V3;
  /** Grown and painted as usual, but with no outline of its own. */
  readonly unlined?: boolean;
  readonly tag: string;
}

/** Faces drawn together under one outline. */
interface Group {
  readonly kind: Kind;
  readonly faces: Face[];
  readonly depth: number;
  readonly tag: string;
}

function centre(pts: readonly V3[]): V3 {
  let s = v(0, 0, 0);
  for (const p of pts) s = add(s, p);
  return mul(s, 1 / Math.max(1, pts.length));
}

/** A face with its normal turned away from `inside`. */
function face(
  pts: readonly V3[],
  inside: V3,
  ramp: Ramp,
  tag: string,
  more: Partial<Face> = {},
): Face {
  const a = pts[0] as V3;
  let n = v(0, 0, 0);
  for (let i = 1; i + 1 < pts.length; i++)
    n = add(n, cross(sub(pts[i] as V3, a), sub(pts[i + 1] as V3, a)));
  n = norm(n);
  if (dot(n, sub(centre(pts), inside)) < 0) n = mul(n, -1);
  return { pts, n, ramp, tag, ...more };
}

/** Faces between rings of equal size, each ring with its centre; caps on the ends if asked. */
function loft(
  rings: readonly (readonly V3[])[],
  centres: readonly V3[],
  ramp: Ramp,
  tag: string,
  caps: readonly [boolean, boolean],
  flecks = false,
): Face[] {
  const out: Face[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const a = rings[i] as readonly V3[];
    const b = rings[i + 1] as readonly V3[];
    const inside = lerp3(centres[i] as V3, centres[i + 1] as V3, 0.5);
    const m = a.length;
    for (let j = 0; j < m; j++) {
      const k = (j + 1) % m;
      out.push(
        face([a[j] as V3, b[j] as V3, b[k] as V3, a[k] as V3], inside, ramp, tag, { flecks }),
      );
    }
  }
  if (caps[0]) {
    const r = rings[0] as readonly V3[];
    const c = centres[0] as V3;
    out.push(face(r, add(c, sub(c, centres[1] as V3)), ramp, `${tag}-cap`));
  }
  if (caps[1]) {
    const r = rings[rings.length - 1] as readonly V3[];
    const c = centres[centres.length - 1] as V3;
    out.push(face(r, add(c, sub(c, centres[centres.length - 2] as V3)), ramp, `${tag}-cap`));
  }
  return out;
}

/**
 * A diamond lattice laid over a loft's surface in (along, round) coordinates, so that its
 * faces' values come from a few big planes whose edges run slantwise, never along the mesh's
 * rows or round its rings. `lu` is a cell's length along the loft, `lj` its span round the
 * ring in ring steps (a whole number of cells round), `u0` where the lattice starts, and `top`
 * the ring index the lattice is mirrored about.
 */
interface Lattice {
  readonly lu: number;
  readonly lj: number;
  readonly u0: number;
  readonly top: number;
  /**
   * How unevenly the two sets of lines are spaced along the loft, in cells. Zero spaces them
   * evenly; above it, cells grow and shrink along the body, each set out of step with the
   * other, so a long level flank doesn't read as a row of matching diamonds.
   */
  readonly warp?: number;
}

type Q2 = readonly [number, number];

/** A convex polygon cut in two by the line f = c, f linear: the parts below and above. */
function splitBy(poly: readonly Q2[], f: (q: Q2) => number, c: number): [Q2[], Q2[]] {
  const lo: Q2[] = [];
  const hi: Q2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Q2;
    const b = poly[(i + 1) % poly.length] as Q2;
    const fa = f(a) - c;
    const fb = f(b) - c;
    if (fa <= 0) lo.push(a);
    if (fa >= 0) hi.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      const q: Q2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      lo.push(q);
      hi.push(q);
    }
  }
  return [lo, hi];
}

const areaQ = (poly: readonly Q2[]): number => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Q2;
    const b = poly[(i + 1) % poly.length] as Q2;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
};

/**
 * The faces between rings, as `loft` makes them, each cut along the lattice's lines into
 * pieces. Every piece in one lattice cell is lit from the cell's mean normal, so the values
 * change only along the cell edges. `us` is each ring's place along the loft, and `points`
 * shares the points the cuts make, so pieces either side of a cut share an edge (flecks
 * find their edges by it). A piece keeps its face's own normal for which side shows.
 */
function latticeLoft(
  rings: readonly (readonly V3[])[],
  centres: readonly V3[],
  us: readonly number[],
  lat: Lattice,
  ramp: Ramp,
  tag: string,
  flecks: boolean,
  points: Map<string, V3>,
): Face[] {
  const n = (rings[0] as readonly V3[]).length;
  const half = n / 2;
  // Each warp stays monotonic along the loft: its slope never drops below a third of even.
  const wp = lat.warp ?? 0;
  const along = (u: number, period: number, phase: number): number => {
    const s = (u - lat.u0) / lat.lu;
    return s + wp * Math.sin((2 * Math.PI * s) / period + phase);
  };
  const P = (q: Q2): number => along(q[0], 2.7, 0) + q[1] / lat.lj;
  const Qf = (q: Q2): number => along(q[0], 1.9, 1.3) - q[1] / lat.lj;
  const key = (u: number, a: number): string => `${u.toFixed(3)}|${a.toFixed(3)}`;
  const pieces: { pts: V3[]; n: V3; cell: string; w: number }[] = [];
  const cells = new Map<string, V3>();
  for (let i = 0; i + 1 < rings.length; i++) {
    const r0 = rings[i] as readonly V3[];
    const r1 = rings[i + 1] as readonly V3[];
    const u0 = us[i] as number;
    const u1 = us[i + 1] as number;
    const inside = lerp3(centres[i] as V3, centres[i + 1] as V3, 0.5);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const aj = ((((j - lat.top + half) % n) + n) % n) - half;
      const c00 = r0[j] as V3;
      const c10 = r1[j] as V3;
      const c11 = r1[k] as V3;
      const c01 = r0[k] as V3;
      for (const [u, a, p] of [
        [u0, aj, c00],
        [u1, aj, c10],
        [u1, aj + 1, c11],
        [u0, aj + 1, c01],
      ] as const)
        if (!points.has(key(u, a))) points.set(key(u, a), p);
      const whole = face([c00, c10, c11, c01], inside, ramp, tag);
      const area =
        len3(cross(sub(c10, c00), sub(c01, c00))) / 2 +
        len3(cross(sub(c10, c11), sub(c01, c11))) / 2;
      const at = (q: Q2): V3 => {
        const kk = key(q[0], q[1]);
        const hit = points.get(kk);
        if (hit) return hit;
        const s = (q[0] - u0) / (u1 - u0);
        const t = q[1] - aj;
        const p = add(
          add(mul(c00, (1 - s) * (1 - t)), mul(c10, s * (1 - t))),
          add(mul(c11, s * t), mul(c01, (1 - s) * t)),
        );
        points.set(kk, p);
        return p;
      };
      let polys: Q2[][] = [
        [
          [u0, aj],
          [u1, aj],
          [u1, aj + 1],
          [u0, aj + 1],
        ],
      ];
      for (const f of [P, Qf]) {
        const next: Q2[][] = [];
        for (const poly of polys) {
          const vals = poly.map(f);
          let rest = poly;
          for (let c = Math.floor(Math.min(...vals)) + 1; c < Math.max(...vals); c++) {
            const [lo, hi] = splitBy(rest, f, c);
            if (lo.length >= 3) next.push(lo);
            rest = hi;
          }
          if (rest.length >= 3) next.push(rest);
        }
        polys = next;
      }
      const whole2 = (u1 - u0) * 1;
      for (const poly of polys) {
        const pa = areaQ(poly);
        if (pa < 1e-9) continue;
        const cu = poly.reduce((s, q) => s + q[0], 0) / poly.length;
        const ca = poly.reduce((s, q) => s + q[1], 0) / poly.length;
        const cell = `${Math.floor(P([cu, ca]))},${Math.floor(Qf([cu, ca]))}`;
        const w = (area * pa) / whole2;
        cells.set(cell, add(cells.get(cell) ?? v(0, 0, 0), mul(whole.n, w)));
        pieces.push({ pts: poly.map(at), n: whole.n, cell, w });
      }
    }
  }
  return pieces.map((p) => ({
    pts: p.pts,
    n: p.n,
    ramp,
    tag,
    flecks,
    toneN: norm(cells.get(p.cell) as V3),
  }));
}

const RING = 14;
/** The torso's lattice: two cells and a bit along the body, three round it, mirrored about the top. */
function latticeOf(b: Build): Lattice {
  const x0 = (b.stations[0] as Station).x;
  const x1 = (b.stations[b.stations.length - 1] as Station).x;
  // The hunter's long level flank showed its cells as a row of matching light diamonds.
  return {
    lu: (x1 - x0) / 2.2,
    lj: RING / 3,
    u0: x0,
    top: 3,
    warp: b.family === "hunter" ? 0.2 : 0,
  };
}
/** A torso ring's offsets (y, z) for half width w and height h: a squared-off oval. */
function ringOffsets(w: number, h: number, n = RING, p = 2.6): [number, number][] {
  const out: [number, number][] = [];
  for (let j = 0; j < n; j++) {
    const a = (j / n) * Math.PI * 2 + Math.PI / n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push([
      w * Math.sign(c) * Math.abs(c) ** (2 / p),
      h * Math.sign(s) * Math.abs(s) ** (2 / p),
    ]);
  }
  return out;
}

/** A tube along a chain of points with these radii, six-sided, mitred at the joints. */
function tube(
  pts: readonly V3[],
  radii: readonly number[],
  sideRef: V3,
  ramp: Ramp,
  tag: string,
  sides = 6,
  flatLast = 1,
  /** Where the first corner sits round the ring; zero puts an edge, not a face, to the side. */
  phase = Math.PI / sides,
  /**
   * The first this many parts lit in planes from a lattice (a thigh), so their values meet
   * along slanting edges rather than stepping at the rings.
   */
  planes = 0,
): Face[] {
  const rings: V3[][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i] as V3;
    const prev = pts[Math.max(0, i - 1)] as V3;
    const next = pts[Math.min(n - 1, i + 1)] as V3;
    let d = norm(sub(next, prev));
    if (len3(d) < 1e-6) d = v(0, 0, -1);
    let s0 = sub(sideRef, mul(d, dot(sideRef, d)));
    if (len3(s0) < 0.2) s0 = sub(v(1, 0, 0), mul(d, d[0]));
    const s = norm(s0);
    const t = cross(d, s);
    const r = radii[i] as number;
    const squash = i === n - 1 ? flatLast : 1;
    const ring: V3[] = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2 + phase;
      ring.push(
        add(add(p, mul(s, Math.cos(a) * r * (2 - squash))), mul(t, Math.sin(a) * r * squash)),
      );
    }
    rings.push(ring);
  }
  if (planes <= 0) return loft(rings, pts, ramp, tag, [true, true]);
  const us = [0];
  for (let i = 1; i < n; i++)
    us.push((us[i - 1] as number) + len3(sub(pts[i] as V3, pts[i - 1] as V3)));
  const lit = us[planes] as number;
  const capped = loft(rings, pts, ramp, tag, [true, true]);
  return [
    ...latticeLoft(
      rings.slice(0, planes + 1),
      pts.slice(0, planes + 1),
      us.slice(0, planes + 1),
      { lu: lit * 1.2, lj: sides / 2, u0: lit * 0.3, top: 0 },
      ramp,
      tag,
      false,
      new Map(),
    ),
    // The parts past the planes, and both caps, as usual.
    ...capped.slice(planes * sides),
  ];
}

/** The eight corners of a box in a frame: bottom back right, front right, front left, back left, then the top. */
function boxCorners(x: Xf, bx: Box): V3[] {
  const c = (px: number, py: number, pz: number): V3 => apply(x, v(px, py, pz));
  const t0 = bx.w0 * bx.taper;
  const t1 = bx.w1 * bx.taper;
  return [
    c(bx.x0, -bx.w0, bx.z0),
    c(bx.x1, -bx.w1, bx.fz0),
    c(bx.x1, bx.w1, bx.fz0),
    c(bx.x0, bx.w0, bx.z0),
    c(bx.x0, -t0, bx.z1),
    c(bx.x1, -t1, bx.fz1),
    c(bx.x1, t1, bx.fz1),
    c(bx.x0, t0, bx.z1),
  ];
}

const BOX_FACES: readonly (readonly number[])[] = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [0, 4, 5, 1],
  [3, 2, 6, 7],
  [1, 5, 6, 2],
  [0, 3, 7, 4],
];

/** A box's faces, with the side faces split along the middle so a chamfer shows. */
function boxFaces(cs: readonly V3[], ramp: Ramp, tag: string, more: Partial<Face> = {}): Face[] {
  const inside = centre(cs);
  return BOX_FACES.map((f) =>
    face(
      f.map((i) => cs[i] as V3),
      inside,
      ramp,
      tag,
      more,
    ),
  );
}

/**
 * A foreleg's two parts from its radii (shoulder, upper arm, elbow, wrist, paw): the upper
 * arm from the shoulder to a narrow elbow and the blunt point past it, and the forearm
 * from under the elbow, where it swells, to the wrist and the paw.
 */
type Radii4 = [number, number, number, number];
function armRadii(b: Build, r: readonly number[]): { upper: Radii4; lower: Radii4 } {
  const [r0, r1, r2, r3, r4] = r as [number, number, number, number, number];
  if (b.knuckles)
    // A knuckle-walker's forearm swells below the elbow and narrows to the wrist, so the
    // fist under it stands out as a club seen side on; the elbow between the two parts is
    // narrower than either.
    return {
      upper: [r0 * 0.9, r1 * 0.9, r2 * 0.7, r2 * 0.7],
      lower: [r2 * 0.8, r3 * 1.0, r3 * 0.72, r4],
    };
  if (b.splay)
    // A crawler's leg tapers from the body to a narrow knee, and the lower leg starts as a
    // knob wider than the knee and tapers again to the foot, so the joint is drawn.
    return {
      upper: [r0, r1 * 0.8, r2 * 0.66, r2 * 0.66],
      lower: [r2, r2 * 0.78, r3, r4 * 0.7],
    };
  return {
    // The elite's upper arm tapers hard to its elbow, so raised across the chest it and the
    // forearm read as one bent limb rather than two blocks.
    upper: b.highWrist
      ? [r0 * 0.9, r1 * 0.82, r2 * 0.62, r2 * 0.62]
      : [r0 * 0.9, r1 * 0.82, r2 * 0.75, r2 * 0.75],
    lower: [r2 * 0.85, r2 * 1.0, r3, r4],
  };
}

/** Sides round the upper arm. */
const UPPER_SIDES = 8;

/** A fist's height from the ground to the wrist, and its half width: wider than the wrist. */
const fistHeight = (L: Limb): number => L.r[3] * 1.3;
const fistHalfWidth = (L: Limb): number => L.r[3] * 1.35;

/**
 * A fist turned under: a blunt block from the knuckles on the ground up to the wrist, its
 * long side across the forearm, with the claws folded back under its heel. `along` is the
 * way the knuckles face, flat on the ground.
 */
function fistFaces(
  wrist: V3,
  knuckles: V3,
  along: V3,
  L: Limb,
  claws: number,
  tag: string,
): Face[] {
  const a = norm(v(along[0], along[1], 0));
  const s = cross(v(0, 0, 1), a);
  const hw = fistHalfWidth(L);
  // Longer along the knuckles than the wrist is thick, so side on it is a club under the arm.
  const len = L.paw * 1.3;
  const z0 = knuckles[2];
  const z1 = wrist[2] + L.r[3] * 0.25;
  // The knuckles' end is a little narrower and lower than the heel, so it reads as a fist.
  const front = add(v(knuckles[0], knuckles[1], 0), mul(a, len * 0.3));
  const back = add(v(knuckles[0], knuckles[1], 0), mul(a, -len * 0.7));
  const at = (p: V3, side: number, w: number, z: number): V3 =>
    add(add(p, mul(s, side * w)), v(0, 0, z));
  const cs = [
    at(back, -1, hw, z0),
    at(front, -1, hw * 0.9, z0),
    at(front, 1, hw * 0.9, z0),
    at(back, 1, hw, z0),
    at(back, -1, hw * 0.85, z1),
    at(front, -1, hw * 0.75, z1 - (z1 - z0) * 0.25),
    at(front, 1, hw * 0.75, z1 - (z1 - z0) * 0.25),
    at(back, 1, hw * 0.85, z1),
  ];
  const faces = boxFaces(cs, LIMB, tag);
  // The claws lie folded back along the ground under the heel, their tips at its back edge.
  const rr = L.r[4] * 0.8;
  for (let i = 0; i < claws; i++) {
    const off = claws === 1 ? 0 : (i / (claws - 1) - 0.5) * hw * 1.1;
    const base = add(at(back, 0, 0, z0 + rr * 0.15), add(mul(s, off), mul(a, len * 0.25)));
    const tip = add(base, add(mul(a, -len * 0.3), v(0, 0, -rr * 0.12)));
    const w = mul(s, rr * 0.26);
    faces.push(
      ...wedge([sub(base, w), add(base, w), add(base, v(0, 0, rr * 0.3))], tip, CLAW, "claw"),
    );
  }
  return faces;
}

/** Where the lower jaw's chin starts to round off, as a share of its length. */
const CHIN = 0.88;
/** The chin's half width over the hinge's, and the sides' bow at the middle over the jaw's length. */
const CHIN_WIDTH = 0.56;
const JAW_BOW = 0.04;

/**
 * The lower jaw at a fraction t along it, hinge to chin, in the head's space: its half width
 * at the bottom, and the height of its top rim and its lower edge. Seen from above the sides
 * bow out and taper to a narrow chin, which closes over two short rings; seen from the side
 * the lower edge sags below the line from hinge to chin and rises again to the chin.
 */
function jawAt(jw: Box, t: number): { x: number; half: number; top: number; bottom: number } {
  const len = jw.x1 - jw.x0;
  const chin = jw.w0 * CHIN_WIDTH;
  let half: number;
  if (t <= CHIN) {
    const s = t / CHIN;
    half = jw.w0 + (chin - jw.w0) * s + len * JAW_BOW * Math.sin(Math.PI * s);
  } else {
    const s = (t - CHIN) / (1 - CHIN);
    half = chin * (1 - 0.6 * s * s);
  }
  const chinBottom = jw.fz0 + (jw.fz1 - jw.fz0) * 0.25;
  const sag = (jw.z1 - jw.z0) * 0.55;
  return {
    x: jw.x0 + len * t,
    half,
    top: jw.z1 + (jw.fz1 - jw.z1) * t,
    bottom: jw.z0 + (chinBottom - jw.z0) * t - sag * Math.sin(Math.PI * Math.min(1, t / CHIN)),
  };
}

/** The jaw's rings, hinge to chin. */
const JAW_RINGS = [0, 0.22, 0.44, 0.66, CHIN, 0.95, 1];

/** The lower jaw as faces, lofted through its rings and capped at the hinge and the chin. */
function jawFaces(x: Xf, jw: Box): Face[] {
  const rings: V3[][] = [];
  const centres: V3[] = [];
  for (const t of JAW_RINGS) {
    const j = jawAt(jw, t);
    const w = j.half;
    rings.push(
      [
        v(j.x, -w, j.bottom),
        v(j.x, w, j.bottom),
        v(j.x, w * jw.taper, j.top),
        v(j.x, -w * jw.taper, j.top),
      ].map((p) => apply(x, p)),
    );
    centres.push(apply(x, v(j.x, 0, (j.top + j.bottom) / 2)));
  }
  // The chin's faces past the chin ring are twisted, so one seen nearly edge-on can test as
  // facing away while part of it shows, and the hole it leaves shows the outline round it as
  // a small box. Drawn from either side, they close the chin.
  const chin = JAW_RINGS.indexOf(CHIN) * 4;
  return loft(rings, centres, HEAD, "jaw", [true, true]).map((f, i) =>
    i >= chin ? { ...f, twoSided: true } : f,
  );
}

/** The lower jaw's chin and hinge half widths, and its bow at the middle, for the tests. */
export function jawShape(family: Family): {
  hinge: number;
  chin: number;
  bow: number;
  len: number;
} {
  const jw = BUILDS[family].jaw;
  const len = jw.x1 - jw.x0;
  const mid = jawAt(jw, CHIN / 2).half;
  const straight = (jw.w0 + jawAt(jw, CHIN).half) / 2;
  return { hinge: jw.w0, chin: jawAt(jw, CHIN).half, bow: 2 * (mid - straight), len };
}

/** A small wedge: a triangle base and a tip, for claws and teeth. */
function wedge(base: readonly V3[], tip: V3, rgb: number, tag: string, bare = false): Face[] {
  const inside = centre([...base, tip]);
  const [a, b, c] = base as [V3, V3, V3];
  return [
    face([a, b, tip], inside, LIMB, tag, { flat: rgb, bare }),
    face([b, c, tip], inside, LIMB, tag, { flat: rgb, bare }),
    face([c, a, tip], inside, LIMB, tag, { flat: rgb, bare }),
  ];
}

function build(posed: Posed, facing: Facing): Group[] {
  const { b, spec, torso, head } = posed;
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const W = (p: V3): V3 => apply(yaw, p);
  const torsoW = compose(yaw, torso);
  const bodyW = (p: V3): V3 => apply(yaw, posed.body(p));
  const headW = compose(yaw, head);
  const left = rotOnly(torsoW, v(0, 1, 0));
  const groups: Group[] = [];
  const group = (kind: Kind, tag: string, faces: Face[], bias = 0): Group => {
    const d = faces.reduce((s, f) => s + depthOf(centre(f.pts)), 0) / Math.max(1, faces.length);
    const g = { kind, faces, depth: d + bias, tag };
    groups.push(g);
    return g;
  };

  // Torso and neck under one outline.
  const rings: V3[][] = [];
  const centres: V3[] = [];
  for (const st of b.stations) {
    rings.push(ringOffsets(st.w, st.h).map(([y, z]) => bodyW(v(st.x, y, st.z + z))));
    centres.push(bodyW(v(st.x, 0, st.z)));
  }
  // The rump's end cap comes out of the loft facing into the body, so it drops out when the
  // rump faces the viewer and the outlines round it show through as a dark hole. Turned the
  // right way, without an outline of its own, it closes the rump in hide tones.
  const cap = face(
    rings[0] as V3[],
    add(centres[0] as V3, sub(centres[0] as V3, centres[1] as V3)),
    TORSO,
    "torso-cap",
  );
  const lat = latticeOf(b);
  const points = new Map<string, V3>();
  const torsoFaces = [
    b.bareRump ? { ...cap, n: mul(cap.n, -1), bare: true } : cap,
    ...latticeLoft(
      rings,
      centres,
      b.stations.map((s) => s.x),
      lat,
      TORSO,
      "torso",
      true,
      points,
    ),
  ];
  // The neck: from the last ring to a ring round the back of the head.
  const lastRing = rings[rings.length - 1] as V3[];
  const lastC = centres[centres.length - 1] as V3;
  const sk = b.skull;
  const headEnd = v(sk.x + 6, 0, sk.z - 3);
  const endRing = ringOffsets(b.neck[0], b.neck[1]).map(([y, z]) =>
    apply(headW, add(headEnd, v(0, y, z))),
  );
  const endC = apply(headW, headEnd);
  const midRing = lastRing.map((p, j) =>
    mul(add(lerp3(p, endRing[j] as V3, 0.5), lerp3(lastC, endC, 0.5)), 0.5),
  );
  const midFix = midRing.map((p, j) => {
    const q = lerp3(lastRing[j] as V3, endRing[j] as V3, 0.5);
    return lerp3(q, p, -0.1);
  });
  // The neck carries on the torso's lattice, so its planes run on from the shoulders.
  const lastX = (b.stations[b.stations.length - 1] as Station).x;
  const neckLen = len3(sub(endC, lastC));
  const neckFaces = [
    ...latticeLoft(
      [lastRing, midFix, endRing],
      [lastC, lerp3(lastC, endC, 0.5), endC],
      [lastX, lastX + neckLen / 2, lastX + neckLen],
      lat,
      TORSO,
      "neck",
      true,
      points,
    ),
    face(endRing, add(endC, sub(endC, lastC)), TORSO, "neck-cap"),
  ];
  const torsoGroup = group("torso", "torso", [...torsoFaces, ...neckFaces]);

  // Plates down the elite's back, shoulder to hip, tallest over the shoulder.
  if (b.plates.length > 0) {
    const faces: Face[] = [];
    for (const [i, pl] of platePlaces(b).entries()) {
      const { x, zb, h, half } = pl;
      const w = 15 - i;
      const c = (px: number, py: number, pz: number): V3 => bodyW(v(px, py, pz));
      // A wedge on the back, raked back to its top, 2w thick at the base and still
      // 2tw thick at the top, so end-on it is a face and not a line. The top is a strip
      // in the lightest hide value.
      const tw = w * 0.4;
      const cs = [
        c(x + half, -w, zb),
        c(x - half, -w, zb),
        c(x - half, w, zb),
        c(x + half, w, zb),
        c(x - half * 0.45, -tw, zb + h),
        c(x + half * 0.2, -tw, zb + h * 0.8),
        c(x - half * 0.45, tw, zb + h),
        c(x + half * 0.2, tw, zb + h * 0.8),
      ];
      const inside = c(x, 0, zb + h * 0.3);
      for (const f of [
        [0, 1, 4, 5],
        [3, 2, 6, 7],
        [1, 2, 6, 4],
        [0, 3, 7, 5],
      ])
        faces.push(
          face(
            f.map((k) => cs[k] as V3),
            inside,
            PLATE,
            `plate${i}`,
          ),
        );
      faces.push(
        face(
          [5, 4, 6, 7].map((k) => cs[k] as V3),
          inside,
          PLATE_TOP,
          `plate${i}`,
        ),
      );
    }
    groups.push({ kind: "plate", faces, depth: torsoGroup.depth - 1, tag: "plates" });
  }

  // Tail.
  if (posed.tail.length > 1) {
    const pts = posed.tail.map(W);
    group("tail", "tail", tube(pts, b.tail, left, LIMB, "tail"));
  }

  // Legs, with claws. A foreleg the animal stands or strikes on is two parts, so it
  // breaks at the elbow in every pose: the upper arm tapers from the shoulder to a blunt
  // elbow that stands out behind the joint, and the forearm swells under the elbow and
  // narrows to the wrist. Their tubes put an edge to the side, so a side view shows a lit
  // plane and a shaded one rather than one flat slab. A hind leg tucked under a lying body
  // is a thigh with the shin and foot lying over it under their own outline.
  for (const limb of posed.limbs) {
    const pts = limb.pts.map(W);
    const tag = `${limb.hind ? "hind" : "fore"}${limb.side === 1 ? "L" : "R"}`;
    let faces: Face[];
    let overForearm = (_g: Group): void => {};
    if (limb.hind && limb.folded) {
      const [hip, mid, knee, hock, foot, toe] = pts as [V3, V3, V3, V3, V3, V3];
      const r = limb.radii;
      const thigh = group(
        "limb",
        `${tag}-thigh`,
        tube(
          [hip, mid, knee],
          [r[0], r[1], r[2]] as number[],
          left,
          LIMB,
          `${tag}-thigh`,
          6,
          1,
          Math.PI / 6,
          2,
        ),
      );
      faces = tube(
        [knee, hock, foot, toe],
        [(r[2] as number) * 0.9, r[3], r[4], r[5]] as number[],
        left,
        LIMB,
        tag,
        6,
        0.62,
      );
      // Over the thigh it lies on, whatever their middles' depths say. The claws go on below.
      const d = faces.reduce((s, f) => s + depthOf(centre(f.pts)), 0) / faces.length;
      groups.push({
        kind: "limb",
        faces,
        depth: Math.min(d, thigh.depth - 1),
        tag,
      });
    } else if (limb.hind) {
      faces = tube(pts, limb.radii, left, LIMB, tag, 6, 0.62, Math.PI / 6, 2);
    } else {
      const [sh, , el, wr, paw] = pts as [V3, V3, V3, V3, V3];
      const arm = armRadii(b, limb.radii);
      const upDir = norm(sub(el, sh));
      const foreDir = norm(sub(wr, el));
      // The upper arm is a part of its own, outlined where it crosses the chest from the
      // shoulder down to the elbow, and lit in the body's values so it doesn't read as one
      // flat dark. On the near arm the dome at its top has no outline, so at the shoulder
      // arm and back are one surface and no line crosses the top of the shoulder.
      const [a0, a1, a2, a3] = arm.upper;
      // An awake animal's arm on the viewer's side is drawn over the chest, the upper arm
      // first and the forearm over it at the elbow. The far one is drawn behind the body
      // with its outline all round, so the body's outline crosses it and any part of it
      // that shows past the back is lined.
      const awake = !limb.folded && !spec.belly && !spec.side;
      const near = awake && limb.side === posed.towards;
      const below = [lerp3(sh, el, 0.42), el, add(el, mul(upDir, a2 * 0.4))];
      const upperFaces = near
        ? // The near arm's top is a low dome over the shoulder, its rings square to the arm,
          // so it rounds into the shoulder rather than coming to a point.
          tube(
            [sub(sh, mul(upDir, a0 * 0.55)), sub(sh, mul(upDir, a0 * 0.3)), sh, ...below],
            [a0 * 0.55, a0 * 0.88, a0 * 0.97, a1, a2, a3],
            left,
            TORSO,
            `${tag}-upper`,
            UPPER_SIDES,
            1,
            Math.PI / UPPER_SIDES,
          )
        : awake
          ? // The far arm's dome is lower, so less of it rises past the back. Where it shows
            // past the back its cap faces the viewer, and a loft's caps face into the tube, so
            // the cap is turned outward here; culled, it left a sliver of paper inside the
            // arm's outline facing S and SE.
            tube(
              [sub(sh, mul(upDir, a0 * 0.3)), sub(sh, mul(upDir, a0 * 0.12)), sh, ...below],
              [a0 * 0.6, a0 * 0.9, a0 * 0.97, a1, a2, a3],
              left,
              TORSO,
              `${tag}-upper`,
              UPPER_SIDES,
              1,
              Math.PI / UPPER_SIDES,
            ).map((f) => (f.tag.endsWith("-cap") ? { ...f, n: mul(f.n, -1) } : f))
          : tube(
              [add(sh, mul(left, -limb.side * a0 * 0.6)), sh, ...below],
              [a0, a0 * 0.97, a1, a2, a3],
              left,
              TORSO,
              `${tag}-upper`,
              6,
              1,
              0,
            );
      let nearDepth = 0;
      if (near) {
        // The dome's two bands and the cap over it lie on the body, unlined.
        const open = upperFaces.map((f, i, all) =>
          i < UPPER_SIDES * 2 || i === all.length - 2 ? { ...f, unlined: true } : f,
        );
        const upper = group("limb", `${tag}-upper`, open, 1);
        nearDepth = Math.min(upper.depth, torsoGroup.depth - 0.5);
        groups[groups.indexOf(upper)] = { ...upper, depth: nearDepth };
      } else if (awake) {
        const upper = group("limb", `${tag}-upper`, upperFaces, 1);
        const depth = Math.max(upper.depth, torsoGroup.depth + 0.5);
        groups[groups.indexOf(upper)] = { ...upper, depth };
      } else if (b.ownUpperArm) group("limb", `${tag}-upper`, upperFaces, 1);
      else torsoGroup.faces.push(...upperFaces);
      const overUpper = (g: Group): void => {
        if (near && g.depth > nearDepth - 0.5)
          groups[groups.indexOf(g)] = { ...g, depth: nearDepth - 0.5 };
      };
      // The forearm starts a little behind the elbow, over the end of the upper arm.
      const lowerPts = [sub(el, mul(foreDir, arm.lower[0] * 0.6)), lerp3(el, wr, 0.3), wr];
      if (limb.fist) {
        // The forearm runs down into the fist, which carries the folded claws.
        faces = [
          ...tube(lowerPts, arm.lower.slice(0, 3), left, LIMB, tag, 6, 1, 0),
          ...fistFaces(wr, paw, rotOnly(torsoW, v(1, 0, 0)), b.fore, limb.claws, `${tag}-fist`),
        ];
        overUpper(group("limb", tag, faces));
        continue;
      }
      overForearm = overUpper;
      faces = tube([...lowerPts, paw], arm.lower, left, LIMB, tag, 6, 0.62, 0);
    }
    const toe = pts[pts.length - 1] as V3;
    const heel = pts[pts.length - 2] as V3;
    const along = norm(sub(toe, heel));
    let sideways = cross(v(0, 0, 1), along);
    sideways = len3(sideways) < 0.2 ? left : norm(sideways);
    const rr = limb.radii[limb.radii.length - 1] as number;
    for (let i = 0; i < limb.claws; i++) {
      const off = limb.claws === 1 ? 0 : (i / (limb.claws - 1) - 0.5) * rr * 1.5;
      const base = add(add(toe, mul(sideways, off)), mul(along, rr * 0.5));
      const tip = add(add(base, mul(along, rr * 0.95)), v(0, 0, -rr * 0.7));
      const w = mul(sideways, rr * 0.26);
      faces.push(
        ...wedge([sub(base, w), add(base, w), add(base, v(0, 0, rr * 0.45))], tip, CLAW, "claw"),
      );
    }
    if (!(limb.hind && limb.folded)) overForearm(group("limb", tag, faces));
  }

  // Head: the upper head lofted from the back of the skull to the snout, the mouth,
  // the lower jaw, teeth, nostrils and eyes.
  const hf: Face[] = [];
  /** The upper head's ring at a fraction along it: centre height, half height, half width. */
  const skullAt = (u: number): [number, number, number] => {
    const rs = SKULL_RINGS;
    let i = 0;
    while (i + 2 < rs.length && (rs[i + 1] as (typeof rs)[number])[0] < u) i++;
    const a = rs[i] as (typeof rs)[number];
    const c = rs[i + 1] as (typeof rs)[number];
    const t = Math.min(1, Math.max(0, (u - a[0]) / (c[0] - a[0])));
    const m = (k: 1 | 2 | 3): number => a[k] + (c[k] - a[k]) * t;
    return [sk.z + m(1) * sk.ht, m(2) * sk.ht, m(3) * sk.wd];
  };
  const skullRings: V3[][] = [];
  const skullCentres: V3[] = [];
  for (const [i, [u, zc, hh, ww]] of SKULL_RINGS.entries()) {
    const x = sk.x + sk.len * u;
    const z = sk.z + sk.ht * zc;
    const w = ww * sk.wd;
    skullRings.push(
      ringOffsets(w, hh * sk.ht, 8, 3).map(([y, dz]) => {
        // The brow ring's upper corners stand out over the eyes.
        const ridge = i === BROW_RING && dz > 0 && Math.abs(y) > w * 0.6;
        return apply(
          headW,
          v(x, ridge ? y * 1.16 : y, z + (i === BROW_RING && dz > 0 ? dz * 1.05 : dz)),
        );
      }),
    );
    skullCentres.push(apply(headW, v(x, 0, z)));
  }
  hf.push(...loft(skullRings, skullCentres, HEAD, "skull", [true, true], true));
  const jawX = compose(headW, pitchAbout(-spec.jaw, b.hinge));
  const jw = b.jaw;
  if (spec.jaw > 0.08) {
    // The mouth's dark between the snout's underside and the jaw's top.
    const [tz, th, tw] = skullAt(0.96);
    const tx = sk.x + sk.len * 0.96;
    const mouth = [
      apply(headW, v(b.hinge[0], -sk.wd * 0.7, b.hinge[2] + 2)),
      apply(headW, v(tx, -tw * 0.6, tz - th * 0.8)),
      apply(headW, v(tx, tw * 0.6, tz - th * 0.8)),
      apply(headW, v(b.hinge[0], sk.wd * 0.7, b.hinge[2] + 2)),
      apply(jawX, v(jw.x1 - 4, jawAt(jw, 0.96).half * 0.8, jw.fz1)),
      apply(jawX, v(jw.x1 - 4, -jawAt(jw, 0.96).half * 0.8, jw.fz1)),
    ];
    hf.push(
      face(mouth, add(centre(mouth), v(0, 0, 1)), HEAD, "mouth", {
        flat: MOUTH,
        twoSided: true,
        bias: 40,
      }),
    );
  }
  hf.push(...jawFaces(jawX, jw));
  // Teeth stand up from the jaw's two top edges: a tusk at each corner of the chin,
  // ahead of the snout, then shorter ones back along the edge.
  const jawHalf = (t: number): number => jawAt(jw, t).half * jw.taper * 0.9;
  for (const side of [1, -1]) {
    for (let i = 0; i < b.teeth; i++) {
      const t = 0.96 - i * 0.12;
      const x = jw.x0 + (jw.x1 - jw.x0) * t;
      const hw = sk.len * (i === 0 ? 0.05 : 0.036);
      const ht = sk.ht * (i === 0 ? 0.36 : i === 1 ? 0.25 : 0.17);
      const y = side * jawHalf(t);
      const z = jw.z1 + (jw.fz1 - jw.z1) * t - 0.5;
      hf.push(
        ...wedge(
          [
            apply(jawX, v(x - hw, y, z)),
            apply(jawX, v(x + hw, y, z)),
            apply(jawX, v(x, y * 0.8, z)),
          ],
          apply(jawX, v(x + hw * 0.5, y * 0.97, z + ht)),
          TOOTH,
          "tooth",
        ),
      );
    }
    // Three short teeth hang from the upper jaw.
    for (const u of [0.93, 0.8, 0.67]) {
      const [zc, hh, w] = skullAt(u);
      const x = sk.x + sk.len * u;
      const y = side * w * 0.78;
      const z = zc - hh * 0.82;
      const hw = sk.len * 0.03;
      hf.push(
        ...wedge(
          [
            apply(headW, v(x - hw, y, z)),
            apply(headW, v(x + hw, y, z)),
            apply(headW, v(x, y * 0.8, z)),
          ],
          apply(headW, v(x + hw * 0.3, y * 0.98, z - sk.ht * 0.13)),
          TOOTH,
          "tooth",
        ),
      );
    }
    // A nostril on top of the snout.
    {
      const [zc, hh, w] = skullAt(0.94);
      const x = sk.x + sk.len * 0.94;
      const z = zc + hh * 0.97 + 0.5;
      const y = side * w * 0.32;
      const n = sk.len * 0.045;
      const pts = [
        apply(headW, v(x - n, y - side * n * 0.3, z)),
        apply(headW, v(x + n * 0.6, y, z)),
        apply(headW, v(x + n * 0.3, y + side * n * 0.5, z)),
        apply(headW, v(x - n * 0.8, y + side * n * 0.3, z)),
      ];
      hf.push(
        face(pts, apply(headW, v(x, y, zc)), HEAD, "nostril", {
          flat: MOUTH,
          bare: true,
          bias: -150,
        }),
      );
    }
  }
  // A small pale eye under each brow, in a dark socket, with the brow's ledge over it.
  // An eye is only drawn on a side of the head that faces the viewer, and then always on top
  // of the head's other faces, so the brow can't swallow it.
  for (const side of [1, -1]) {
    const sideN = rotOnly(headW, v(0, side, 0));
    if (dot(sideN, VIEW) < 0.12) continue;
    const u = 0.47;
    const [zc, hh, w] = skullAt(u);
    const ex = sk.x + sk.len * u;
    const ez = zc + hh * 0.3;
    const e = b.eye;
    const ey = side * (w * 0.95 + 1);
    const at = (dx: number, dz: number, out = 0): V3 =>
      apply(headW, v(ex + dx * e, ey + side * out * e, ez + dz * e));
    const inside = apply(headW, v(ex, 0, ez));
    const flatFace = (pts: V3[], rgb: number, tag: string, bias: number): Face =>
      face(pts, inside, HEAD, tag, { flat: rgb, bare: true, bias });
    // The socket, slanting down towards the snout.
    hf.push(
      flatFace(
        [at(-1.5, 0.75), at(1.4, 0.35), at(1.0, -0.6), at(-1.1, -0.5)],
        MOUTH,
        "eye-socket",
        -200,
      ),
    );
    if (spec.eye) {
      hf.push(
        flatFace([at(-0.9, 0.3), at(0.9, 0.05), at(0.6, -0.32), at(-0.7, -0.22)], EYE, "eye", -201),
      );
      hf.push(
        flatFace(
          [at(0.05, 0.2), at(0.32, 0.14), at(0.3, -0.26), at(0.04, -0.22)],
          MOUTH,
          "pupil",
          -202,
        ),
      );
    }
    // The brow's ledge: a plane over the socket that leans out, so it takes the light.
    hf.push(
      face(
        [at(-1.7, 0.75, 0), at(1.5, 0.35, 0), at(1.4, 0.9, 0.45), at(-1.6, 1.35, 0.45)],
        inside,
        HEAD,
        "brow",
        { bare: true, bias: -203 },
      ),
    );
  }
  // The head is drawn over the neck unless it is clearly farther away.
  group("head", "head", hf, -b.back * 0.3);

  // Gill covers, behind the jaw's hinge on each side of the neck.
  const [gl0, gh0] = b.gill;
  // Rearing, the neck stands upright and the covers show from behind at the usual flare.
  const awayN = facing === "N" && posed.spec.pitch < 1;
  // An open cover hinges far enough behind the skull that, on the viewer's side, at least
  // NECK_BAND units of neck show between it and the head on screen. Straight ahead or
  // away the head covers the neck whatever the hinge, so those keep the usual hinge.
  let back = openBack(facing);
  if (spec.gills === "open" && facing !== "N" && facing !== "S") {
    const headHull = hull(
      hf
        .filter((f) => !f.bare && f.tag !== "mouth" && (f.twoSided || dot(f.n, VIEW) > 0))
        .flatMap((f) => f.pts.map((q) => projectUnits(q))),
    );
    const side = posed.towards;
    const flat = v(-Math.cos(0.95), side * Math.sin(0.95), 0);
    const [len, ht] = b.openGill;
    const coverAt = (bk: number): P2[] =>
      hull(
        [0, 18, 36, 54, 72, 90, 108, 126, 144, 162, 180].map((deg) => {
          const a = ((deg - 90) * Math.PI) / 180;
          const s = Math.max(0, Math.cos(a));
          const t = Math.sin(a) * 0.62;
          const q = add(
            add(
              v(sk.x - sk.len * bk, side * b.neck[0] * 0.95, sk.z - sk.ht * 0.1),
              mul(flat, s * len),
            ),
            v(0, 0, t * ht),
          );
          return projectUnits(apply(headW, q));
        }),
      );
    while (back < 0.7 && polyGap(headHull, coverAt(back)) < NECK_BAND) back += 0.02;
  }
  for (const side of [1, -1] as const) {
    const open = spec.gills === "open";
    const len = open ? b.openGill[0] : gl0 * 0.86;
    const ht = open ? b.openGill[1] : gh0 * 0.62;
    // Walking straight away, the shoulders hide the neck, so the covers flare straight out
    // from a hinge beside the cheek and stand clear of the shoulders.
    const flare = open ? (awayN ? Math.PI / 2 : 0.95) : 0.36;
    // Hinged behind the skull, so an open cover lies back along the neck with a strip of
    // neck showing in front of it. A shut one lies just behind the skull, where it shows
    // past the body in every rest facing.
    const hx0 = sk.x - sk.len * (open ? (awayN ? -0.1 : back) : 0.04);
    // A shut cover lies on the neck's skin rather than inside it.
    const hy = side * b.neck[0] * (open ? 0.95 : 1.15);
    const hz0 = sk.z - sk.ht * 0.1;
    // With the head down behind the shoulders, the covers also tip up about the hinge so
    // they stand above the shoulder line.
    const tip = open && awayN ? (spec.gillsUp ?? 0) : 0;
    const flat = v(-Math.cos(flare), side * Math.sin(flare), 0);
    const out = add(mul(flat, Math.cos(tip)), v(0, 0, Math.sin(tip)));
    const upv = sub(v(0, 0, Math.cos(tip)), mul(flat, Math.sin(tip)));
    const at = (s: number, t: number): V3 =>
      apply(headW, add(add(v(hx0, hy, hz0), mul(out, s * len)), mul(upv, t * ht)));
    // Points on the cover by angle from its hinge (degrees, up positive) and reach (0 to 1).
    const arc = (deg: number, r: number): [number, number] => {
      const a = (deg * Math.PI) / 180;
      return [Math.cos(a) * r, Math.sin(a) * r * 0.62];
    };
    const rim = open ? [72, 50, 28, 6, -16, -38, -60, -76] : [66, 34, 0, -34, -66];
    const outlinePts = [[0, 0.5], ...rim.map((d) => arc(d, 1)), [0, -0.5]].map(([s, t]) =>
      at(s as number, t as number),
    );
    // Which face shows: the outer one, or the inner one from across the neck.
    const n = rotOnly(headW, mul(norm(cross(out, upv)), side));
    const outer = dot(n, VIEW) > 0;
    const color = spec.gills === "dead" ? GILL.dark : GILL.mid;
    const inside = apply(headW, v(hx0, 0, hz0));
    const faces: Face[] = [
      face(outlinePts, inside, HEAD, `gill${side}`, { flat: color, twoSided: true }),
    ];
    if (open) {
      // An open cover is a flap with thickness: its back face stands behind the front one,
      // and the free edge between them is the lightest red, so seen edge-on it is still a
      // red band rather than a line.
      const thick = mul(rotOnly(headW, mul(norm(cross(out, upv)), side)), -ht * GILL_THICK);
      const back = outlinePts.map((q) => add(q, thick));
      faces.push(face(back, inside, HEAD, `gill${side}`, { flat: color, twoSided: true }));
      // The edge strips face out from the flap's middle, so only the near ones are drawn. The
      // strips that face the light take the lightest red and the rest the mid red, so seen
      // edge-on the cover is one solid red shape with a light rim along one side.
      const mid = add(at(0.45, 0), mul(thick, 0.5));
      // All the way round, the hinge's edge included, so no gap between the two faces
      // shows the outline through as a dark slot.
      const edge = outlinePts;
      for (let i = 0; i < edge.length; i++) {
        const a = edge[i] as V3;
        const c = edge[(i + 1) % edge.length] as V3;
        const strip = face([a, c, add(c, thick), add(a, thick)], mid, HEAD, "gill-edge", {
          bare: true,
        });
        faces.push({ ...strip, flat: dot(strip.n, LIGHT) > 0.1 ? GILL.top : color });
      }
    }
    // How squarely the cover faces the viewer: near edge-on, its slits and rims would only
    // make a slotted pale bar, so they are left off.
    const square = Math.abs(dot(n, VIEW));
    const bare = (pts: number[][], rgb: number, tag: string): Face =>
      face(
        pts.map(([s, t]) => at(s as number, t as number)),
        inside,
        HEAD,
        tag,
        { flat: rgb, twoSided: true, bare: true, bias: -1 },
      );
    // The outer face gets the lit upper rim in the two lighter reds.
    if (open && outer) {
      faces.push(
        bare(
          [arc(74, 0.97), arc(52, 0.97), arc(30, 0.95), arc(22, 0.74), arc(46, 0.72), arc(70, 0.7)],
          GILL.light,
          "gill-light",
        ),
      );
      faces.push(
        bare([arc(72, 0.95), arc(54, 0.94), arc(50, 0.8), arc(68, 0.78)], GILL.top, "gill-top"),
      );
      // The cover bows out, so its lower edge, turned away from the light, falls into shade.
      if (square > GILL_SQUARE)
        faces.push(
          bare(
            [
              arc(-6, 0.97),
              arc(-30, 0.98),
              arc(-54, 0.98),
              arc(-74, 0.97),
              arc(-66, 0.84),
              arc(-36, 0.82),
            ],
            GILL.dark,
            "gill-shade",
          ),
        );
    }
    // Seen from its inner side the cover is a cup: the hollow under the upper rim is in
    // shadow and the lower lip catches the light.
    if (open && !outer && square > GILL_SQUARE) {
      faces.push(
        bare(
          [arc(70, 0.95), arc(46, 0.95), arc(22, 0.93), arc(8, 0.8), arc(28, 0.62), arc(56, 0.66)],
          GILL.dark,
          "gill-hollow",
        ),
      );
      faces.push(
        bare(
          [arc(-74, 0.97), arc(-50, 0.97), arc(-28, 0.95), arc(-34, 0.82), arc(-56, 0.84)],
          GILL.light,
          "gill-lip",
        ),
      );
    }
    // Three dark slits round the hinge, seen from either side of an open cover.
    if (open && square > GILL_SQUARE) {
      for (const r of [0.4, 0.6, 0.8]) {
        const steps = [44, 18, -8, -34, -54];
        for (let i = 0; i + 1 < steps.length; i++) {
          const a = steps[i] as number;
          const c = steps[i + 1] as number;
          faces.push(
            bare(
              [arc(a, r + 0.03), arc(c, r + 0.03), arc(c, r - 0.03), arc(a, r - 0.03)],
              GILL.dark,
              "gill-slit",
            ),
          );
        }
      }
    }
    const g = group("gill", `gill${side}`, faces, -b.back * 0.32);
    // Walking away, the covers stand up clear of the shoulders, so each goes over the upper
    // arm on its own side, which comes forward over the chest.
    const upper = groups.find((u) => u.tag === `fore${side === 1 ? "L" : "R"}-upper`);
    if (awayN && upper && upper.depth < torsoGroup.depth)
      groups[groups.indexOf(g)] = { ...g, depth: Math.min(g.depth, upper.depth - 0.5) };
    // The fodder's near cover stands out past the shoulder its splayed foreleg leaves from,
    // so it goes over that leg: a leg swung up in the walk hid it side on.
    if (open && b.splay && side === posed.towards) {
      const legs = groups.filter((u) => u.tag.startsWith(`fore${side === 1 ? "L" : "R"}`));
      const least = Math.min(...legs.map((u) => u.depth));
      const at = groups.findIndex((u) => u.tag === `gill${side}`);
      const cur = groups[at] as Group;
      if (legs.length > 0 && cur.depth > least - 0.5) groups[at] = { ...cur, depth: least - 0.5 };
    }
  }

  // A curled body bends towards the viewer, so its middle comes nearer than the head lying
  // in the crook of it. The head and the gill covers are drawn over the torso, in their order.
  if (spec.curl) {
    const over = groups.filter((g) => g.kind === "head" || g.kind === "gill");
    const ahead = Math.max(0, ...over.map((g) => g.depth - torsoGroup.depth + 1));
    for (const g of over) groups[groups.indexOf(g)] = { ...g, depth: g.depth - ahead };
  }

  groups.sort((a, c) => c.depth - a.depth);
  return groups;
}

// ---------------------------------------------------------------------------
// Painting: groups to flat convex polygons in screen pixels.

/** One filled polygon, in pixels from the ground anchor. */
export interface Paint {
  readonly pts: readonly number[];
  readonly rgb: number;
  readonly alpha: number;
  /** What it belongs to, for the tests: outline, shadow, or the face's tag. */
  readonly tag: string;
}

type P2 = readonly [number, number];

function hull(points: readonly P2[]): P2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const turn = (o: P2, a: P2, b: P2): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const p of pts) {
    while (
      lower.length >= 2 &&
      turn(lower[lower.length - 2] as P2, lower[lower.length - 1] as P2, p) <= 0
    )
      lower.pop();
    lower.push(p);
  }
  const upper: P2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i] as P2;
    while (
      upper.length >= 2 &&
      turn(upper[upper.length - 2] as P2, upper[upper.length - 1] as P2, p) <= 0
    )
      upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

const ROUND = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8),
  Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8),
]) as P2[];

/** A convex polygon grown by `w` all round. */
function grow(poly: readonly P2[], w: number): P2[] {
  if (w <= 0) return [...poly];
  const out: P2[] = [];
  for (const p of poly) for (const r of ROUND) out.push([p[0] + r[0] * w, p[1] + r[1] * w]);
  return hull(out);
}

/** Two discs and the band between them, as one convex polygon. */
function capsule2(a: P2, ra: number, b: P2, rb: number): P2[] {
  const pts: P2[] = [];
  for (const r of ROUND) {
    pts.push([a[0] + r[0] * ra, a[1] + r[1] * ra]);
    pts.push([b[0] + r[0] * rb, b[1] + r[1] * rb]);
  }
  return hull(pts);
}

const flat = (poly: readonly P2[]): number[] => poly.flatMap((p) => [p[0], p[1]]);

export interface PaintOptions {
  /** Pixels a unit. */
  readonly k: number;
  /** 0 at landing scale (two values a part), 1 on the deck, 2 close (flecks). */
  readonly detail: 0 | 1 | 2;
  /** Outline width in pixels. */
  readonly line: number;
}

/** The paint options for a scale: a citizen this many pixels tall. */
export function optionsFor(citizenPx: number): PaintOptions {
  return {
    k: citizenPx / 250,
    detail: citizenPx < 50 ? 0 : citizenPx < 120 ? 1 : 2,
    line: Math.max(1, citizenPx * 0.013),
  };
}

/** Which of its ramp's values a face takes from the light. */
function lit(f: Face, detail: 0 | 1 | 2): number {
  if (f.flat !== undefined) return f.flat;
  const l = dot(f.toneN ?? f.n, LIGHT);
  if (detail === 0) return l > 0.42 ? f.ramp[2] : f.ramp[1];
  return l > 0.6 ? f.ramp[2] : l > 0.08 ? f.ramp[1] : f.ramp[0];
}

/** The two pale hide values. */
const PALE: readonly number[] = [HIDE.light, HIDE.top];
/** The narrowest a face may be on screen and still take a pale value, units: 3 px close up. */
const SLIVER = 2.8;

/** A convex polygon's least width across. */
function widthOf(poly: readonly P2[]): number {
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as P2;
    const b = poly[(i + 1) % poly.length] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-9) continue;
    let far = 0;
    for (const q of poly)
      far = Math.max(
        far,
        Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l,
      );
    least = Math.min(least, far);
  }
  return least;
}

function paintGroup(g: Group, o: PaintOptions, out: Paint[]): void {
  const S2 = (p: V3): P2 => {
    const [x, y] = projectUnits(p);
    return [x * o.k, y * o.k];
  };
  const shown = g.faces.filter((f) => f.twoSided || dot(f.n, VIEW) > 0.0);
  const polys = new Map<Face, P2[]>();
  for (const f of shown) polys.set(f, hull(f.pts.map(S2)));
  // One outline round the whole group, then the faces far to near.
  for (const f of shown) {
    if (f.bare || f.unlined) continue;
    const p = polys.get(f) as P2[];
    if (p.length >= 3)
      out.push({ pts: flat(grow(p, o.line)), rgb: OUTLINE, alpha: 1, tag: "outline" });
  }
  const order = [...shown].sort(
    (a, b) => depthOf(centre(b.pts)) + (b.bias ?? 0) - depthOf(centre(a.pts)) - (a.bias ?? 0),
  );
  const colour = new Map<Face, number>();
  for (const f of order) {
    const p = polys.get(f) as P2[];
    if (p.length < 3) continue;
    let rgb = lit(f, o.detail);
    // A lit face seen nearly edge-on would be a pale sliver along a joint or a rim, so a
    // face narrower than SLIVER units on screen takes the darkest value that isn't pale. A
    // lattice piece keeps its cell's value, which its neighbours share. A limb's faces are
    // half hidden by its other faces and by the parts beside it, so they need twice the width.
    const least = g.kind === "limb" || g.kind === "tail" ? SLIVER * 2.2 : SLIVER;
    if (!f.toneN && f.flat === undefined && PALE.includes(rgb) && widthOf(p) < least * o.k)
      rgb = PALE.includes(f.ramp[1]) ? f.ramp[0] : f.ramp[1];
    colour.set(f, rgb);
    // Grown a third of a pixel so faces of one value meet without a seam.
    out.push({ pts: flat(grow(p, f.bare ? 0 : 0.35)), rgb, alpha: 1, tag: f.tag });
  }
  if (o.detail === 2) flecks(order, colour, polys, o, out);
}

/**
 * Flecks of the light value close up: a short stroke inside a base-value face
 * along the edge it shares with a light-value face, on the faces marked for it.
 */
function flecks(
  faces: readonly Face[],
  colour: Map<Face, number>,
  polys: Map<Face, P2[]>,
  o: PaintOptions,
  out: Paint[],
): void {
  const marked = faces.filter((f) => f.flecks);
  const byPoint = new Map<V3, Face[]>();
  for (const f of marked) for (const p of f.pts) byPoint.set(p, [...(byPoint.get(p) ?? []), f]);
  let n = 0;
  for (const f of marked) {
    const c = colour.get(f);
    if (c !== f.ramp[1]) continue;
    for (let i = 0; i < f.pts.length; i++) {
      const a = f.pts[i] as V3;
      const b = f.pts[(i + 1) % f.pts.length] as V3;
      const other = (byPoint.get(a) ?? []).find(
        (g) => g !== f && g.pts.includes(b) && colour.get(g) === g.ramp[2],
      );
      if (!other) continue;
      n++;
      if (n % 3 === 0) continue;
      const poly = polys.get(f) as P2[];
      const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length;
      const cy = poly.reduce((s, q) => s + q[1], 0) / poly.length;
      const [ax, ay] = projectUnits(a);
      const [bx, by] = projectUnits(b);
      const pa: P2 = [ax * o.k, ay * o.k];
      const pb: P2 = [bx * o.k, by * o.k];
      const into = (q: P2, t: number): P2 => [q[0] + (cx - q[0]) * t, q[1] + (cy - q[1]) * t];
      const t0 = n % 2 ? 0.2 : 0.35;
      const p0 = into([pa[0] + (pb[0] - pa[0]) * t0, pa[1] + (pb[1] - pa[1]) * t0], 0.3);
      const p1 = into(
        [pa[0] + (pb[0] - pa[0]) * (t0 + 0.4), pa[1] + (pb[1] - pa[1]) * (t0 + 0.4)],
        0.3,
      );
      const w = Math.max(0.8, o.line * 0.32);
      out.push({ pts: flat(capsule2(p0, w, p1, w)), rgb: f.ramp[2], alpha: 1, tag: "fleck" });
    }
  }
}

// ---------------------------------------------------------------------------
// Frames

export interface Frame {
  readonly family: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  /** Every filled polygon, back to front, in pixels from the ground anchor at (0, 0). */
  readonly paints: readonly Paint[];
  /** The bounds of the drawing, pixels from the anchor: x0, y0, x1, y1. */
  readonly box: readonly [number, number, number, number];
  /** On a contact frame, where the jaws close, pixels from the anchor. */
  readonly bite: readonly [number, number] | null;
  /** The ground anchor, always (0, 0): the point that sits on the monster's foothold. */
  readonly anchor: readonly [number, number];
}

const cache = new Map<string, Frame>();

export const frameKey = (family: Family, pose: Pose, facing: Facing): string =>
  `${family}:${pose}:${facing}`;

/** Whether a family has a drawing for this pose in this facing. */
export function hasFrame(family: Family, p: Pose, facing: Facing): boolean {
  return isLying(p)
    ? (LYING_FACINGS as readonly string[]).includes(facing)
    : awakePoses(family).includes(p);
}

/** Where a contact frame's jaws close, in world units from the anchor. */
function jawTip(posed: Posed, facing: Facing): V3 {
  const { b } = posed;
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const jawX = compose(compose(yaw, posed.head), pitchAbout(-posed.spec.jaw, b.hinge));
  return apply(jawX, v(b.jaw.x1, 0, b.jaw.fz1));
}

/** A frame of the sheet at a scale (a citizen `citizenPx` tall), or null where there is none. */
export function monsterFrame(
  family: Family,
  p: Pose,
  facing: Facing,
  citizenPx: number,
): Frame | null {
  if (!hasFrame(family, p, facing)) return null;
  const key = `${frameKey(family, p, facing)}@${citizenPx}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = BUILDS[family];
  const posed = pose(b, p, facing);
  const groups = build(posed, facing);
  const o = optionsFor(citizenPx);
  const paints: Paint[] = [];
  // One flat ground shadow at a fixed strength, under the body and the feet.
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const ground: P2[] = [];
  const onGround = (q: V3): void => {
    const [x, y] = projectUnits(v(q[0], q[1], 0));
    ground.push([x * o.k, y * o.k]);
  };
  for (const st of b.stations) {
    for (const [y, z] of ringOffsets(st.w * 1.12, st.h * 1.05, 10)) {
      const q = apply(yaw, posed.body(v(st.x, y, st.z + z)));
      if (q[2] < b.back * 1.2) onGround(q);
    }
  }
  for (const limb of posed.limbs) {
    const f = apply(yaw, limb.pts[limb.pts.length - 1] as V3);
    if (f[2] > b.back * 0.25) continue;
    const r = (limb.radii[limb.radii.length - 1] as number) * 1.7;
    for (const q of ROUND) onGround(v(f[0] + q[0] * r, f[1] + q[1] * r, 0));
  }
  paints.push({ pts: flat(hull(ground)), rgb: SHADOW, alpha: SHADOW_ALPHA, tag: "shadow" });
  for (const g of groups) paintGroup(g, o, paints);

  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const pt of paints) {
    for (let i = 0; i < pt.pts.length; i += 2) {
      const x = pt.pts[i] as number;
      const y = pt.pts[i + 1] as number;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  let bite: [number, number] | null = null;
  if (p === "contact") {
    const [x, y] = projectUnits(jawTip(posed, facing));
    bite = [x * o.k, y * o.k];
  }
  const frame: Frame = {
    family,
    pose: p,
    facing,
    paints,
    box: [x0, y0, x1, y1],
    bite,
    anchor: [0, 0],
  };
  cache.set(key, frame);
  return frame;
}

/** The narrowest a limb is drawn at a scale, in pixels across its fill, for the tests. */
export function limbWidthPx(family: Family, citizenPx: number): number {
  const b = BUILDS[family];
  const k = citizenPx / 250;
  const arm = armRadii(b, b.fore.r);
  const least = Math.min(...arm.upper, ...arm.lower.slice(0, 3), ...b.hind.r.slice(0, 4));
  // A six-sided tube is at least cos(30 degrees) of its diameter across.
  return 2 * least * Math.cos(Math.PI / 6) * k;
}

/** The torso's forward direction in the ground plane for a pose and facing, as (east, north). */
export function forwardOf(family: Family, p: Pose, facing: Facing): readonly [number, number] {
  const posed = pose(BUILDS[family], p, facing);
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const f = rotOnly(compose(yaw, posed.torso), v(1, 0, 0));
  return [f[0], f[1]];
}

/** The torso's middle over the ground for a pose and facing, units (east, north, up). */
export function torsoCentre(family: Family, p: Pose, facing: Facing): V3 {
  const b = BUILDS[family];
  const posed = pose(b, p, facing);
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  return centre(b.stations.map((s) => apply(yaw, posed.body(v(s.x, 0, s.z)))));
}

/** A posed frame's joints in world units (east, north, up), for the tests. */
export function jointsOf(
  family: Family,
  p: Pose,
  facing: Facing,
): {
  shoulders: V3[];
  elbows: V3[];
  wrists: V3[];
  /** Each forefoot's end: the knuckles under a fist, else the paw. */
  forePaws: V3[];
  /** Whether each forefoot is a fist. */
  fists: boolean[];
  hips: V3[];
  knees: V3[];
  hindFeet: V3[];
  skull: V3;
  /** The way the snout points. */
  snout: V3;
  /** The torso's forward direction. */
  forward: V3;
} {
  const b = BUILDS[family];
  const posed = pose(b, p, facing);
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const W = (q: V3): V3 => apply(yaw, q);
  const fore = posed.limbs.filter((l) => !l.hind);
  const hind = posed.limbs.filter((l) => l.hind);
  return {
    shoulders: fore.map((l) => W(l.pts[0] as V3)),
    elbows: fore.map((l) => W(l.pts[2] as V3)),
    wrists: fore.map((l) => W(l.pts[3] as V3)),
    forePaws: fore.map((l) => W(l.pts[4] as V3)),
    fists: fore.map((l) => l.fist),
    hips: hind.map((l) => W(l.pts[0] as V3)),
    knees: hind.map((l) => W(l.pts[2] as V3)),
    hindFeet: hind.map((l) => W(l.pts[4] as V3)),
    skull: W(apply(posed.head, craniumMid(b))),
    snout: rotOnly(compose(yaw, posed.head), v(1, 0, 0)),
    forward: rotOnly(compose(yaw, posed.torso), v(1, 0, 0)),
  };
}

/**
 * Every face of a frame in world units (east, north, up), before painting, with its part
 * and tag, for the tests to measure: the torso's top and belly, the head, the fists. `n` is
 * the side a face is drawn from.
 */
export function facesOf(
  family: Family,
  p: Pose,
  facing: Facing,
): { kind: string; group: string; tag: string; pts: V3[]; n: V3; lined: boolean }[] {
  const groups = build(pose(BUILDS[family], p, facing), facing);
  return groups.flatMap((g) =>
    g.faces.map((f) => ({
      kind: g.kind,
      group: g.tag,
      tag: f.tag,
      pts: [...f.pts],
      n: f.n,
      lined: !f.bare && !f.unlined,
    })),
  );
}

/** The tag letter of the side of the body that faces the viewer in a facing. */
export const nearSide = (facing: Facing): "L" | "R" => (viewerSide(facing) === 1 ? "L" : "R");

/** The top of the torso's back over a point along the body, standing, units. */
export const backAt = (family: Family, x: number): number => backTop(BUILDS[family], x);

/** A build's numbers the tests check against the brief. */
export function buildOf(family: Family): {
  stations: readonly { x: number; z: number; h: number; w: number }[];
  fore: { socket: V3; upper: number; lower: number; wrist: number };
  hind: { socket: V3; upper: number; lower: number };
  skull: { x: number; z: number; len: number; ht: number; wd: number };
  /** From the hinge to the chin, and from the rump to the jaw's tip, units. */
  jaw: number;
  length: number;
} {
  const b = BUILDS[family];
  const arm = armRadii(b, b.fore.r);
  return {
    stations: b.stations,
    fore: { socket: b.fore.socket, upper: b.fore.upper, lower: b.fore.lower, wrist: arm.lower[2] },
    hind: { socket: b.hind.socket, upper: b.hind.upper, lower: b.hind.lower },
    skull: b.skull,
    jaw: b.jaw.x1 - b.hinge[0],
    length: b.jaw.x1 - (b.stations[0] as Station).x,
  };
}

/** The angle at a joint between the parts either side of it, degrees: 180 is a straight post. */
export function jointAngle(a: V3, joint: V3, c: V3): number {
  const u = norm(sub(a, joint));
  const w = norm(sub(c, joint));
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, w)))) * 180) / Math.PI;
}

/** A contact frame's jaw tip in world units, for checking it leads the body along the facing. */
export function jawTipWorld(family: Family, facing: Facing): V3 {
  return jawTip(pose(BUILDS[family], "contact", facing), facing);
}

/**
 * Where a frame's forefeet and head fall on screen, pixels from the anchor, for the tests:
 * each foreleg's claws (root, tip, whether the tip shows and whether the head is drawn over
 * the paw) and its toes (every point of its claws), and the head's outline (skull, jaw and
 * teeth) as a convex polygon.
 */
export function pawsAndHead(
  family: Family,
  p: Pose,
  facing: Facing,
  citizenPx: number,
): {
  paws: {
    claws: { root: [number, number]; tip: [number, number]; shows: boolean; under: boolean }[];
    wrist: [number, number];
    toes: [number, number][];
  }[];
  head: [number, number][];
} {
  const posed = pose(BUILDS[family], p, facing);
  const k = citizenPx / 250;
  const S2 = (q: V3): [number, number] => {
    const [x, y] = projectUnits(q);
    return [x * k, y * k];
  };
  const groups = build(posed, facing);
  // A claw tip a nearer group paints over is not on screen.
  const covered = (q: [number, number], from: number): boolean =>
    groups.slice(from + 1).some((g) =>
      g.faces.some((f) => {
        if (!f.twoSided && dot(f.n, VIEW) <= 0) return false;
        const poly = hull(f.pts.map(S2));
        return poly.length >= 3 && insidePoly(q, poly);
      }),
    );
  const headAt = groups.findIndex((g) => g.kind === "head");
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  const paws = groups.flatMap((g, i) => {
    if (g.kind !== "limb" || (g.tag !== "foreL" && g.tag !== "foreR")) return [];
    const limb = posed.limbs.find((l) => !l.hind && (l.side === 1 ? "foreL" : "foreR") === g.tag);
    const wrist = S2(apply(yaw, limb?.pts[3] as V3));
    const faces = g.faces.filter((f) => f.tag === "claw");
    // Each claw is a wedge of three faces, [a, b, tip], [b, c, tip], [c, a, tip].
    const claws = [];
    for (let j = 0; j + 2 < faces.length; j += 3) {
      const f0 = faces[j] as Face;
      const f1 = faces[j + 1] as Face;
      const root = S2(centre([f0.pts[0] as V3, f0.pts[1] as V3, f1.pts[1] as V3]));
      const tip = S2(f0.pts[2] as V3);
      claws.push({ root, tip, shows: !covered(tip, i), under: headAt > i });
    }
    return [{ claws, wrist, toes: faces.flatMap((f) => f.pts.map(S2)) }];
  });
  const headGroup = groups.find((g) => g.kind === "head") as Group;
  const head = hull(
    headGroup.faces.filter((f) => !f.bare && f.tag !== "mouth").flatMap((f) => f.pts.map(S2)),
  ) as [number, number][];
  return { paws, head };
}

/**
 * The neck band on screen: how far, in units, the gill cover on the viewer's side stands
 * from the skull. Zero where they touch or overlap.
 */
export function neckBand(family: Family, p: Pose, facing: Facing): number {
  const posed = pose(BUILDS[family], p, facing);
  const groups = build(posed, facing);
  const S2 = (q: V3): P2 => projectUnits(q);
  const shown = (fs: readonly Face[]): P2[] =>
    hull(fs.filter((f) => f.twoSided || dot(f.n, VIEW) > 0).flatMap((f) => f.pts.map(S2)));
  const head = groups.find((g) => g.kind === "head") as Group;
  const skull = shown(head.faces.filter((f) => !f.bare && f.tag !== "mouth"));
  const cover = groups.find((g) => g.tag === `gill${posed.towards}`) as Group;
  const gill = shown(cover.faces);
  return polyGap(skull, gill);
}

/** The gap between two convex polygons, zero if they overlap. */
function polyGap(a: readonly P2[], b: readonly P2[]): number {
  if (a.some((q) => insidePoly(q, b)) || b.some((q) => insidePoly(q, a))) return 0;
  const segDist = (q: P2, s: P2, e: P2): number => {
    const ex = e[0] - s[0];
    const ey = e[1] - s[1];
    const t = Math.max(
      0,
      Math.min(1, ((q[0] - s[0]) * ex + (q[1] - s[1]) * ey) / (ex * ex + ey * ey || 1)),
    );
    return Math.hypot(q[0] - s[0] - ex * t, q[1] - s[1] - ey * t);
  };
  const crosses = (p1: P2, p2: P2, p3: P2, p4: P2): boolean => {
    const d = (a1: P2, a2: P2, a3: P2): number =>
      (a2[0] - a1[0]) * (a3[1] - a1[1]) - (a2[1] - a1[1]) * (a3[0] - a1[0]);
    return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0;
  };
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const a0 = a[i] as P2;
      const a1 = a[(i + 1) % a.length] as P2;
      const b0 = b[j] as P2;
      const b1 = b[(j + 1) % b.length] as P2;
      if (crosses(a0, a1, b0, b1)) return 0;
      best = Math.min(best, segDist(a0, b0, b1), segDist(a1, b0, b1), segDist(b0, a0, a1));
    }
  return best;
}

function insidePoly(q: readonly [number, number], poly: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as P2;
    const [xj, yj] = poly[j] as P2;
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/** The elite's tail and hind feet in a frame, world units (east, north, up), for the tests. */
export function tailOf(family: Family, p: Pose, facing: Facing): V3[] {
  const posed = pose(BUILDS[family], p, facing);
  const yaw = yawAbout(headingOf(facing), v(0, 0, 0));
  return posed.tail.map((q) => apply(yaw, q));
}
