// The monster sheet: four families, one for each of the sim's ranks, drawn
// to the pick on #848 and the art brief on #854 (docs/art.md, section 6).
//
// - fodder: a one-eyed spider, a round body with one big pale eye and six
//   jointed legs spread wider than the body, drawn in swarms;
// - hunter (pack rank): a big-skulled hound with an open jaw, paper teeth,
//   pointed ears and a tail, in three builds and a leader;
// - brute: an upright horned hulk on two legs, head carried low and forward,
//   arms to the knees and a club resting on the ground;
// - elite: a heavier hound of its own, with the ribbed sail of section 6.
//
// Each family is a small posed rig in body space, measured as the citizen
// sheet is, a citizen standing 250 units: round parts (balls and tapered
// tubes) and flat pieces (ears, horns, teeth, the sail). A pose places the
// parts. A facing turns the rig about the vertical, and the cabinet
// projection puts it on screen: east-west true, north up and right at 69
// degrees at half depth, verticals upright. Each part is filled in three flat
// tones of the violet hide, the shade on the side away from the light at the
// upper left, with the top tone along the lit edge of the big parts' tops.
// One dark contour goes round the whole body and a thinner line round the
// parts that cross it (the near legs, the head). Eyes are red inside a pale
// rim and are sized in screen pixels, so they never drop out at landing size.
//
// Frames are built in screen pixels for a scale (the height of a citizen in
// pixels: 40 on the landing, 65 on the deck, 270 close), as a list of filled
// polygons, back to front, with the ground anchor at (0, 0). The live
// landing bakes them in `landing/page.ts`.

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
 * The lying drawings, each in the four diagonal facings: three at rest (curled, head up, head
 * laid aside), then the fall and the dead body.
 */
export const LYING_POSES: readonly LyingPose[] = ["rest", "rest-up", "rest-low", "fall", "dead"];
export const REST_POSES: readonly LyingPose[] = ["rest", "rest-up", "rest-low"];

export const isLying = (pose: Pose): pose is LyingPose =>
  (LYING_POSES as readonly string[]).includes(pose);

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

/**
 * How many builds a family is drawn in. The hound has three that differ in outline (lean,
 * heavy in the shoulder, long in the back) and a leader, a head taller with a notched ridge.
 */
export const BUILDS_OF: Readonly<Record<Family, number>> = {
  fodder: 1,
  hunter: 4,
  brute: 1,
  elite: 1,
};
/** The hound leader's build. */
export const LEADER = 3;

/** The build a monster is drawn in, by its id, and whether it leads its pack. */
export function buildFor(family: Family, id: number, leader: boolean): number {
  if (family !== "hunter") return 0;
  return leader ? LEADER : ((id % 3) + 3) % 3;
}

// ---------------------------------------------------------------------------
// Palette (docs/art.md, section 3: the monsters' violet hide)

export const HIDE = {
  darkest: 0x2a2036,
  shade: 0x433452,
  base: 0x5c4872,
  light: 0x8a72a6,
  top: 0xb7a2cf,
} as const;
/** The contour and lines. */
export const OUTLINE = 0x1c1626;
/** An eye's pale rim, near white, and its red. */
export const EYE = 0xfbf6ee;
export const RED = 0xe0142d;
/** Teeth, in paper. */
export const TOOTH = 0xefe3c6;
/** Inside an open mouth. */
export const MOUTH = 0x2a1220;
/** An elite's sail (section 6, An elite's crest). */
export const SAIL = 0x9c3b22;
/** The brute's club, dark wood. */
export const CLUB = { shade: 0x3e2c22, base: 0x5e4230, light: 0x7e5a40 } as const;
export const SHADOW = 0x463a35;
export const SHADOW_ALPHA = 0.63;
/** Every colour a monster frame may use. */
export const PALETTE: readonly number[] = [
  ...Object.values(HIDE),
  OUTLINE,
  EYE,
  RED,
  TOOTH,
  MOUTH,
  SAIL,
  ...Object.values(CLUB),
  SHADOW,
];

type Tones = readonly [number, number, number];
const HIDE3: Tones = [HIDE.shade, HIDE.base, HIDE.light];
/** Far limbs and parts turned from the light. */
const HIDE_FAR: Tones = [HIDE.darkest, HIDE.shade, HIDE.base];
/** Spot black: a hound's legs, a brute's shoulders and forearms. */
const BLACK3: Tones = [HIDE.darkest, HIDE.darkest, HIDE.shade];
const HORN: Tones = [HIDE.shade, HIDE.light, HIDE.top];
const CLUB3: Tones = [CLUB.shade, CLUB.base, CLUB.light];
const flatTones = (rgb: number): Tones => [rgb, rgb, rgb];

// ---------------------------------------------------------------------------
// Vectors, transforms and the projection

export type V3 = readonly [number, number, number];
const v = (x: number, y: number, z: number): V3 => [x, y, z];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));

/** A rigid transform: a 3x3 rotation (rows) and a translation. */
interface Xf {
  readonly m: readonly [V3, V3, V3];
  readonly t: V3;
}
const apply = (x: Xf, p: V3): V3 => add(v(dot(x.m[0], p), dot(x.m[1], p), dot(x.m[2], p)), x.t);
const turn = (x: Xf, p: V3): V3 => v(dot(x.m[0], p), dot(x.m[1], p), dot(x.m[2], p));
/** `a` after `b`. */
function compose(a: Xf, b: Xf): Xf {
  const col = (j: 0 | 1 | 2): V3 => v(b.m[0][j], b.m[1][j], b.m[2][j]);
  const m: [V3, V3, V3] = [
    v(dot(a.m[0], col(0)), dot(a.m[0], col(1)), dot(a.m[0], col(2))),
    v(dot(a.m[1], col(0)), dot(a.m[1], col(1)), dot(a.m[1], col(2))),
    v(dot(a.m[2], col(0)), dot(a.m[2], col(1)), dot(a.m[2], col(2))),
  ];
  return { m, t: apply(a, b.t) };
}
const ID: Xf = { m: [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)], t: v(0, 0, 0) };
const about = (m: [V3, V3, V3], pivot: V3): Xf => ({
  m,
  t: sub(pivot, v(dot(m[0], pivot), dot(m[1], pivot), dot(m[2], pivot))),
});
/** Rotation about the y axis through `pivot`, nose up positive. */
function pitchAbout(angle: number, pivot: V3 = v(0, 0, 0)): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(c, 0, -s), v(0, 1, 0), v(s, 0, c)], pivot);
}
/** Rotation about the x axis through `pivot`; positive lifts the right side (rolls onto the left). */
function rollAbout(angle: number, pivot: V3 = v(0, 0, 0)): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(1, 0, 0), v(0, c, -s), v(0, s, c)], pivot);
}
/** Rotation about the vertical through `pivot`; positive turns left. */
function yawAbout(angle: number, pivot: V3 = v(0, 0, 0)): Xf {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return about([v(c, -s, 0), v(s, c, 0), v(0, 0, 1)], pivot);
}
const translate = (t: V3): Xf => ({ m: ID.m, t });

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
const depthOf = (p: V3): number => dot(p, INTO);
/** Towards the light on screen: the upper left (the west, a little south, and above). */
const LIGHT2: P2 = [-0.8, -0.6];

/** The bending joint of a two-part limb from `a` towards `target`, bent towards `hint`. */
function reach(a: V3, target: V3, l1: number, l2: number, hint: V3): { joint: V3; end: V3 } {
  const d = sub(target, a);
  const dist = len3(d);
  const dir = norm(d);
  const dd = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 1, dist));
  const end = add(a, mul(dir, dd));
  const h0 = sub(hint, mul(dir, dot(hint, dir)));
  const h = norm(len3(h0) < 1e-6 ? v(0, 0, 1) : h0);
  const x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { joint: add(add(a, mul(dir, x)), mul(h, y)), end };
}

// ---------------------------------------------------------------------------
// Parts

type P2 = readonly [number, number];

/** What a part is, in body space. A disc is sized in screen pixels. */
type Shape =
  | { readonly kind: "ball"; readonly c: V3; readonly axes: readonly [V3, V3, V3] }
  | {
      readonly kind: "tube";
      readonly a: V3;
      readonly b: V3;
      readonly ra: number;
      readonly rb: number;
    }
  | { readonly kind: "flat"; readonly pts: readonly V3[] }
  | {
      readonly kind: "disc";
      readonly c: V3;
      readonly r: number;
      readonly snap: boolean;
      /** A tooth instead: a peg this many pixels wide and tall, standing up from `c`. */
      readonly peg?: readonly [number, number];
    };

interface Part {
  readonly shape: Shape;
  readonly tones: Tones;
  /** What it is, for the tests and the inks: hide, eye, red, tooth, mouth, sail, rib, club. */
  readonly tag: string;
  /** The parts that are drawn together, far to near as one: a leg, the head, the torso. */
  readonly group: string;
  /** Its place within the group; ties go far to near. */
  readonly order?: number;
  /** A thin line round it, where it crosses the body. */
  readonly lined?: boolean;
  /** The top tone along the lit edge of its top. */
  readonly top?: boolean;
  /** Parts sharing a light key are lit as one shape (a torso of several balls), so no seam shows. */
  readonly light?: string;
  /** Left out of the body's contour: the eyes, teeth and ribs inside it. */
  readonly inside?: boolean;
  /** Left out of the contour but still part of the body: the spider's legs, bare strokes. */
  readonly bare?: boolean;
  /** Drawn only while this way (body space) faces the viewer more than `seen`. */
  readonly face?: V3;
  readonly seen?: number;
}

const BALL_DIRS: V3[] = (() => {
  const out: V3[] = [v(0, 0, 1), v(0, 0, -1)];
  for (let i = 1; i < 8; i++) {
    const lat = -Math.PI / 2 + (i * Math.PI) / 8;
    for (let j = 0; j < 16; j++) {
      const lon = (j * Math.PI * 2) / 16;
      out.push(v(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)));
    }
  }
  return out;
})();

/** An upright ball with radii (rx, ry, rz), turned by `x` (a rotation, about its centre). */
function ball(c: V3, r: V3, x: Xf = ID): Shape {
  return {
    kind: "ball",
    c,
    axes: [
      mul(turn(x, v(1, 0, 0)), r[0]),
      mul(turn(x, v(0, 1, 0)), r[1]),
      mul(turn(x, v(0, 0, 1)), r[2]),
    ],
  };
}
const tube = (a: V3, b: V3, ra: number, rb: number): Shape => ({ kind: "tube", a, b, ra, rb });
const flatShape = (pts: readonly V3[]): Shape => ({ kind: "flat", pts });

/** A shape's points, carried by `x`. */
function samples(s: Shape, x: Xf): V3[] {
  switch (s.kind) {
    case "ball":
      return BALL_DIRS.map((d) =>
        apply(
          x,
          add(s.c, add(add(mul(s.axes[0], d[0]), mul(s.axes[1], d[1])), mul(s.axes[2], d[2]))),
        ),
      );
    case "tube": {
      const a = apply(x, s.a);
      const b = apply(x, s.b);
      const out: V3[] = [];
      for (const d of BALL_DIRS) {
        out.push(add(a, mul(d, s.ra)));
        out.push(add(b, mul(d, s.rb)));
      }
      return out;
    }
    case "flat":
      return s.pts.map((p) => apply(x, p));
    case "disc":
      return [apply(x, s.c)];
  }
}

function centreOf(s: Shape): V3 {
  switch (s.kind) {
    case "ball":
    case "disc":
      return s.c;
    case "tube":
      return lerp3(s.a, s.b, 0.5);
    case "flat": {
      let c = v(0, 0, 0);
      for (const p of s.pts) c = add(c, p);
      return mul(c, 1 / Math.max(1, s.pts.length));
    }
  }
}

// ---------------------------------------------------------------------------
// Rigs: each family's parts for a pose and a build

interface Rig {
  readonly parts: Part[];
  /** On a contact frame, where the blow lands, body space. */
  readonly bite: V3 | null;
  /** Let the lowest point down onto the ground. */
  readonly settle: boolean;
}

/** Pixels to body units at a scale. */
interface Scale {
  readonly k: number;
  /** Screen pixels per landing pixel: 1 on the landing, more on the deck and close. */
  readonly s: number;
}

/** A two-part limb from `socket` to `foot`, bent towards `hint`, with radii at the three joints. */
function limb(
  out: Part[],
  group: string,
  socket: V3,
  foot: V3,
  l1: number,
  l2: number,
  hint: V3,
  r: readonly [number, number, number],
  tones: Tones,
  lined: boolean,
  paw = 0,
): V3 {
  const { joint, end } = reach(socket, foot, l1, l2, hint);
  out.push({ shape: tube(socket, joint, r[0], r[1]), tones, tag: "hide", group, order: 0, lined });
  out.push({ shape: tube(joint, end, r[1], r[2]), tones, tag: "hide", group, order: 1, lined });
  if (paw > 0)
    out.push({
      shape: ball(add(end, v(paw * 0.35, 0, 0)), v(paw * 1.25, paw, paw * 0.8)),
      tones,
      tag: "hide",
      group,
      order: 2,
      lined,
    });
  return joint;
}

/** The side of a body facing the viewer at a heading: 1 for its left, -1 for its right. */
function viewerSide(heading: number): 1 | -1 {
  return -Math.sin(heading) * VIEW[0] + Math.cos(heading) * VIEW[1] > 0 ? 1 : -1;
}

/** An eye: a pale rim round a red disc, or a shut pale lid, sized in pixels. */
function eye(
  out: Part[],
  group: string,
  at: V3,
  facing: V3,
  sc: Scale,
  rim: number,
  red: number,
  open: boolean,
  order: number,
  seen = -0.05,
): void {
  const s = Math.max(1, sc.s);
  out.push({
    shape: { kind: "disc", c: at, r: rim * s, snap: sc.s <= 1.01 },
    tones: flatTones(EYE),
    tag: "eye",
    group,
    order,
    inside: true,
    face: facing,
    seen,
  });
  if (open)
    out.push({
      shape: { kind: "disc", c: at, r: red * s, snap: sc.s <= 1.01 },
      tones: flatTones(RED),
      tag: "red",
      group,
      order: order + 0.01,
      inside: true,
      face: facing,
      seen,
    });
}

// --- the head, shared by the hounds and the brute -------------------------

interface HeadDims {
  /** The skull's radii. */
  readonly skull: V3;
  /** The snout: how far ahead of the skull's centre, and its radii. */
  readonly snoutAt: V3;
  readonly snout: V3;
  /** The lower jaw's radii, hung from a hinge under the skull. */
  readonly jaw: V3;
  readonly hinge: V3;
  /** Ears: length and width at the base, or 0 for none. */
  readonly ear: number;
  readonly earW: number;
  /** Horns: length, or 0 for none. */
  readonly horn: number;
  /** Teeth on the upper jaw and on the lower. */
  readonly teethUp: number;
  readonly teethDown: number;
  /** The lower teeth stand round the jaw's rim rather than in a row along its side. */
  readonly arc?: boolean;
  /** Eye rim and red radii, in landing pixels, and where the eyes sit on the skull. */
  readonly eyeAt: V3;
}

interface HeadPose {
  readonly at: V3;
  readonly pitch: number;
  readonly yaw: number;
  /** How far the jaw drops, radians. */
  readonly jaw: number;
  readonly eyes: "open" | "shut" | "none";
  /** Ears laid back, 0 to 1. */
  readonly earsBack: number;
}

/** A head's parts, and where its jaws close. */
function head(out: Part[], d: HeadDims, p: HeadPose, tones: Tones, sc: Scale, near: 1 | -1): V3 {
  const g = "head";
  const hx = compose(translate(p.at), compose(yawAbout(p.yaw), pitchAbout(p.pitch)));
  const at = (q: V3): V3 => apply(hx, q);
  const way = (q: V3): V3 => turn(hx, q);
  const minR = 1 / sc.k;
  // Ears, the far one behind the skull and the near one in front of it.
  if (d.ear > 0) {
    for (const side of [1, -1] as const) {
      const back = p.earsBack;
      const base = v(-d.skull[0] * 0.25, side * d.skull[1] * 0.55, d.skull[2] * 0.7);
      const tip = add(
        base,
        v(-d.ear * (0.35 + back * 0.6), side * d.ear * 0.25, d.ear * (0.95 - back * 0.6)),
      );
      const w = d.earW / 2;
      out.push({
        shape: flatShape([
          at(add(base, v(w, 0, -w * 0.3))),
          at(add(base, v(-w, 0, w * 0.2))),
          at(tip),
        ]),
        tones: side === near ? HIDE3 : HIDE_FAR,
        tag: "hide",
        group: g,
        order: side === near ? 3 : -1,
        lined: side === near,
      });
    }
  }
  out.push({
    shape: ball(p.at, d.skull, hx),
    tones,
    tag: "hide",
    group: g,
    order: 0,
    top: true,
    light: "head",
  });
  // The open mouth, behind the snout and jaw.
  const jx = compose(hx, pitchAbout(-p.jaw, d.hinge));
  const jawTip = apply(jx, add(d.hinge, v(d.jaw[0] * 1.9, 0, -d.jaw[2] * 0.2)));
  const snoutTip = at(add(d.snoutAt, v(d.snout[0] * 0.95, 0, -d.snout[2] * 0.35)));
  if (p.jaw > 0.05)
    out.push({
      shape: flatShape([
        at(d.hinge),
        snoutTip,
        jawTip,
        apply(jx, add(d.hinge, v(d.jaw[0], 0, d.jaw[2] * 0.6))),
      ]),
      tones: flatTones(MOUTH),
      tag: "mouth",
      group: g,
      order: 0.5,
    });
  out.push({
    shape: ball(at(d.snoutAt), d.snout, hx),
    tones,
    tag: "hide",
    group: g,
    order: 1,
    top: true,
    light: "head",
  });
  out.push({
    shape: ball(apply(jx, add(d.hinge, v(d.jaw[0], 0, 0))), d.jaw, jx),
    tones: HIDE_FAR,
    tag: "hide",
    group: g,
    order: 1.5,
    lined: true,
  });
  // Teeth: a row hanging from the snout's lower edge, and a row standing on the jaw.
  const tooth = Math.max(d.snout[2] * 0.45, 2.2 * minR);
  const toothW = Math.max(tooth * 0.75, 2 * minR);
  if (p.jaw > 0.05) {
    const y = near * d.snout[1] * 0.55;
    for (let i = 0; i < d.teethUp; i++) {
      const x = d.snoutAt[0] + d.snout[0] * (0.75 - (i * 1.25) / Math.max(1, d.teethUp));
      const z = d.snoutAt[2] - d.snout[2] * 0.75;
      out.push({
        shape: flatShape([
          at(v(x - toothW / 2, y, z + 1)),
          at(v(x + toothW / 2, y, z + 1)),
          at(v(x, y, z - tooth)),
        ]),
        tones: flatTones(TOOTH),
        tag: "tooth",
        group: g,
        order: 2,
        inside: true,
        face: way(v(1, near * 0.6, 0)),
        seen: -0.45,
      });
    }
    // The brute's teeth stand round the rim of its wide lower jaw, from the far corner across the
    // front to the near side. Each is a peg sized in pixels, 2 by 4 of paper on the landing, so
    // the row reads at 1x from the front and the side.
    if (d.arc) {
      const s = Math.max(1, sc.s);
      for (let i = 0; i < d.teethDown; i++) {
        const th = near * (-0.7 + (i * 2.2) / Math.max(1, d.teethDown - 1));
        const root = apply(
          jx,
          add(
            d.hinge,
            v(d.jaw[0] * (1 + 0.95 * Math.cos(th)), d.jaw[1] * 0.95 * Math.sin(th), d.jaw[2] * 0.4),
          ),
        );
        out.push({
          shape: { kind: "disc", c: root, r: 0, snap: sc.s <= 1.01, peg: [2 * s, 4 * s] },
          tones: flatTones(TOOTH),
          tag: "tooth",
          group: g,
          order: 6 + i * 0.01,
          inside: true,
          face: way(v(Math.cos(th), Math.sin(th), 0.3)),
          seen: -0.2,
        });
      }
    }
    for (let i = 0; i < (d.arc ? 0 : d.teethDown); i++) {
      const x = d.jaw[0] * (1.75 - (i * 1.3) / Math.max(1, d.teethDown));
      const base = apply(jx, add(d.hinge, v(x, near * d.jaw[1] * 0.5, d.jaw[2] * 0.7)));
      const l = apply(jx, add(d.hinge, v(x - toothW / 2, near * d.jaw[1] * 0.5, d.jaw[2] * 0.7)));
      const r = apply(jx, add(d.hinge, v(x + toothW / 2, near * d.jaw[1] * 0.5, d.jaw[2] * 0.7)));
      const tip = add(base, mul(norm(turn(jx, v(0, 0, 1))), tooth));
      out.push({
        shape: flatShape([l, r, tip]),
        tones: flatTones(TOOTH),
        tag: "tooth",
        group: g,
        order: 2,
        inside: true,
        face: way(v(1, near * 0.6, 0)),
        seen: -0.45,
      });
    }
  }
  // Horns curve up and out from the top of the skull.
  if (d.horn > 0) {
    for (const side of [1, -1] as const) {
      const base = v(-d.skull[0] * 0.05, side * d.skull[1] * 0.6, d.skull[2] * 0.6);
      const pts: V3[] = [base];
      const l = d.horn / 3;
      let dir = norm(v(0.05, side * 0.95, 0.25));
      let p = base;
      for (let i = 0; i < 3; i++) {
        p = add(p, mul(dir, l));
        pts.push(p);
        dir = norm(add(dir, v(0.2, -side * 0.2, 0.75)));
      }
      const r = [d.horn * 0.2, d.horn * 0.15, d.horn * 0.1, Math.max(d.horn * 0.05, minR)];
      for (let i = 0; i < 3; i++)
        out.push({
          shape: tube(at(pts[i] as V3), at(pts[i + 1] as V3), r[i] as number, r[i + 1] as number),
          tones: side === near ? HORN : HIDE3,
          tag: "horn",
          group: g,
          order: side === near ? 4 + i * 0.01 : -2 + i * 0.01,
          lined: true,
        });
    }
  }
  // Eyes on each side of the skull's front; each shows while it faces the viewer.
  if (p.eyes !== "none") {
    for (const side of [1, -1] as const) {
      const e = v(d.eyeAt[0], side * d.eyeAt[1], d.eyeAt[2]);
      eye(
        out,
        g,
        at(e),
        way(norm(v(0.75, side * 0.65, 0.2))),
        sc,
        2,
        1,
        p.eyes === "open",
        5,
        -0.12,
      );
    }
  }
  return jawTip;
}

// --- the hound and the elite ----------------------------------------------

interface Hound {
  readonly scale: number;
  readonly chest: V3;
  readonly chestAt: V3;
  readonly rump: V3;
  readonly rumpAt: V3;
  readonly fore: number;
  readonly hind: number;
  readonly leg: readonly [number, number, number];
  readonly neck: number;
  readonly head: HeadDims;
  readonly headAt: V3;
  readonly tail: number;
  readonly tailR: number;
  readonly ridge: boolean;
  readonly sail: boolean;
}

const HOUND_HEAD: HeadDims = {
  skull: v(48, 40, 43),
  snoutAt: v(50, 0, -12),
  snout: v(42, 25, 19),
  jaw: v(26, 20, 9),
  hinge: v(12, 0, -26),
  ear: 44,
  earW: 22,
  horn: 0,
  teethUp: 4,
  teethDown: 2,
  eyeAt: v(27, 24, 11),
};

const hound = (o: Partial<Hound>): Hound => ({
  scale: 1,
  chest: v(58, 40, 48),
  chestAt: v(40, 0, 140),
  rump: v(46, 34, 40),
  rumpAt: v(-58, 0, 134),
  fore: 62,
  hind: 64,
  leg: [15, 11, 9],
  neck: 26,
  head: HOUND_HEAD,
  headAt: v(128, 0, 182),
  tail: 90,
  tailR: 11,
  ridge: false,
  sail: false,
  ...o,
});

/** The hound's three builds and its leader, then the elite. */
export const HOUNDS: readonly Hound[] = [
  // Lean: a narrow chest on longer legs.
  hound({
    chest: v(50, 31, 41),
    chestAt: v(40, 0, 158),
    rump: v(42, 28, 34),
    rumpAt: v(-58, 0, 152),
    fore: 74,
    hind: 76,
    leg: [13, 10, 8],
    neck: 22,
    headAt: v(126, 0, 200),
  }),
  // Heavy in the shoulder: a deep chest standing high, a bigger skull, a small rump.
  hound({
    chest: v(74, 56, 66),
    chestAt: v(48, 0, 152),
    rump: v(40, 30, 34),
    rumpAt: v(-50, 0, 124),
    head: { ...HOUND_HEAD, skull: v(52, 44, 46), snout: v(46, 28, 21), jaw: v(28, 22, 10) },
    headAt: v(148, 0, 198),
    neck: 34,
    leg: [19, 13, 11],
    tail: 70,
  }),
  // Long in the back: chest and rump far apart, low, with a long tail.
  hound({
    chestAt: v(58, 0, 128),
    rumpAt: v(-80, 0, 124),
    fore: 56,
    hind: 58,
    headAt: v(146, 0, 168),
    tail: 115,
  }),
  // The leader: the heavy build a head taller, with a notched ridge down its back.
  hound({
    scale: 1.2,
    chest: v(64, 46, 56),
    chestAt: v(44, 0, 146),
    rump: v(44, 32, 38),
    rumpAt: v(-56, 0, 132),
    head: { ...HOUND_HEAD, skull: v(45, 38, 40), snout: v(44, 26, 20), jaw: v(28, 21, 10) },
    headAt: v(136, 0, 190),
    neck: 30,
    leg: [16, 12, 10],
    ridge: true,
  }),
];

export const ELITE: Hound = hound({
  scale: 1.5,
  chest: v(76, 56, 66),
  chestAt: v(42, 0, 150),
  rump: v(46, 36, 42),
  rumpAt: v(-62, 0, 134),
  fore: 66,
  hind: 66,
  leg: [18, 13, 11],
  neck: 34,
  head: {
    ...HOUND_HEAD,
    skull: v(50, 44, 46),
    snoutAt: v(54, 0, -14),
    snout: v(48, 30, 23),
    jaw: v(30, 24, 11),
    hinge: v(14, 0, -28),
    ear: 34,
    earW: 24,
    teethUp: 4,
    teethDown: 3,
    eyeAt: v(28, 26, 12),
  },
  headAt: v(146, 0, 196),
  tail: 95,
  tailR: 13,
  sail: true,
});

/** How a hound's pose moves it from standing. */
interface HoundPose {
  /** The torso: moved by (dx, dz) and pitched about the hips, nose up positive. */
  readonly dx: number;
  readonly dz: number;
  readonly pitch: number;
  /** The front of the torso let down further (a crouch), units. */
  readonly front: number;
  /** The head moved from where the torso carries it, pitched and turned. */
  readonly head: V3;
  readonly headPitch: number;
  readonly headYaw: number;
  readonly jaw: number;
  /** Each foot's place: front left, front right, hind left, hind right (body space, absolute). */
  readonly feet: readonly [V3, V3, V3, V3];
  /** Leg bends: a hint for each leg, or null for the standing one. */
  readonly folded: boolean;
  /** The tail: lift from level (radians), turn, and curl a segment. */
  readonly tailUp: number;
  readonly tailYaw: number;
  readonly tailCurl: number;
  /** Rolled onto its side, radians, about the body's length. */
  readonly roll: number;
  readonly eyes: "open" | "shut" | "none";
  readonly earsBack: number;
  readonly settle: boolean;
}

function houndPose(h: Hound, pose: Pose): HoundPose {
  const cx = h.chestAt[0];
  const rx = h.rumpAt[0];
  const fy = h.chest[1] * 0.72;
  const hy = h.rump[1] * 0.8;
  const stand: HoundPose = {
    dx: 0,
    dz: 0,
    pitch: 0.04,
    front: 0,
    head: v(0, 0, 0),
    headPitch: 0,
    headYaw: 0,
    jaw: 0.55,
    feet: [v(cx + 26, fy, 0), v(cx + 2, -fy, 0), v(rx - 6, hy, 0), v(rx - 22, -hy, 0)],
    folded: false,
    tailUp: 0.55,
    tailYaw: 0,
    tailCurl: 0.25,
    roll: 0,
    eyes: "open",
    earsBack: 0,
    settle: false,
  };
  const lowZ = -(h.chestAt[2] - h.chest[2]) + 6;
  const lying: HoundPose = {
    ...stand,
    dz: lowZ,
    pitch: 0.02,
    head: v(18, 0, -40),
    headPitch: -0.25,
    jaw: 0.0,
    feet: [
      v(cx + 95, fy * 0.8, 6),
      v(cx + 85, -fy * 0.8, 6),
      v(rx + 40, hy * 1.6, 6),
      v(rx + 30, -hy * 1.6, 6),
    ],
    folded: true,
    tailUp: -0.2,
    tailYaw: 1.0,
    tailCurl: 0.5,
    eyes: "none",
    earsBack: 0.6,
    settle: true,
  };
  switch (pose) {
    case "stand":
      return stand;
    case "stalk":
      return {
        ...stand,
        dz: -30,
        pitch: -0.1,
        front: 10,
        head: v(22, 0, -48),
        headPitch: -0.12,
        jaw: 0.35,
        feet: [
          v(cx + 40, fy * 1.15, 0),
          v(cx + 6, -fy * 1.15, 0),
          v(rx - 2, hy * 1.2, 0),
          v(rx - 26, -hy * 1.2, 0),
        ],
        tailUp: 0.05,
        tailCurl: 0.05,
        earsBack: 0.7,
      };
    case "walk0":
    case "walk1":
    case "walk2":
    case "walk3": {
      // Diagonal pairs: front left with hind right, then front right with hind left.
      const i = Number(pose.slice(4));
      const swing = [1, 0, -1, 0][i] as number;
      const lift = [0, 1, 0, -1][i] as number;
      const a = 30 * swing;
      const up = (q: number): number => (q > 0 ? 22 * q : 0);
      return {
        ...stand,
        dz: lift === 0 ? -4 : 2,
        feet: [
          v(cx + 14 + a, fy, up(lift)),
          v(cx + 14 - a, -fy, up(-lift)),
          v(rx - 14 - a, hy, up(-lift)),
          v(rx - 14 + a, -hy, up(lift)),
        ],
        head: v(4, 0, -8 + 4 * Math.abs(swing)),
        tailUp: 0.4,
        tailYaw: 0.15 * swing,
      };
    }
    case "windup":
      // A coil away from the target: weight back on the haunches, head pulled up and back.
      return {
        ...stand,
        dx: -24,
        dz: -26,
        pitch: 0.22,
        head: v(-8, 0, 10),
        headPitch: 0.3,
        jaw: 0.75,
        feet: [
          v(cx + 40, fy, 0),
          v(cx + 22, -fy, 0),
          v(rx + 6, hy * 1.2, 0),
          v(rx - 10, -hy * 1.2, 0),
        ],
        tailUp: 0.1,
        earsBack: 1,
      };
    case "contact":
      // The lunge: stretched out, forelegs together reaching, hind legs trailing.
      return {
        ...stand,
        dx: 36,
        dz: -14,
        pitch: -0.12,
        head: v(30, 0, -26),
        headPitch: -0.15,
        jaw: 0.25,
        feet: [
          v(cx + 110, fy * 0.6, 8),
          v(cx + 96, -fy * 0.6, 18),
          v(rx - 40, hy, 0),
          v(rx - 58, -hy, 0),
        ],
        tailUp: 0.15,
        earsBack: 1,
      };
    case "hit":
      // Thrown up and back, one foreleg off the ground.
      return {
        ...stand,
        dx: -16,
        dz: 8,
        pitch: 0.3,
        head: v(-24, 0, 26),
        headPitch: 0.55,
        jaw: 0.8,
        feet: [v(cx + 30, fy, 40), v(cx - 6, -fy, 0), v(rx - 2, hy, 0), v(rx - 12, -hy, 0)],
        tailUp: -0.1,
        tailCurl: 0.5,
        earsBack: 1,
      };
    case "rest":
      return lying;
    case "rest-up":
      return {
        ...lying,
        head: v(6, 0, 4),
        headPitch: 0.1,
        jaw: 0.25,
        feet: [v(cx + 70, fy * 0.9, 6), v(cx + 60, -fy * 0.9, 6), lying.feet[2], lying.feet[3]],
        eyes: "open",
        earsBack: 0,
        tailUp: -0.1,
        tailYaw: 0.8,
      };
    case "rest-low":
      // Laid on its side, the head laid along the ground, legs out and a little bent.
      return {
        ...lying,
        dz: -30,
        roll: 1.25,
        head: v(16, 0, -18),
        headPitch: -0.1,
        headYaw: 0,
        jaw: 0.1,
        feet: [v(cx + 50, fy, 30), v(cx + 70, -fy, 40), v(rx - 10, hy, 30), v(rx + 10, -hy, 40)],
        folded: false,
        tailUp: -0.1,
        tailYaw: 0,
        tailCurl: 0.05,
      };
    case "fall":
      // Toppling onto its side, legs buckling.
      return {
        ...lying,
        dz: -10,
        roll: 0.75,
        head: v(-4, 0, -6),
        headPitch: 0.35,
        jaw: 0.6,
        feet: [
          v(cx + 30, fy * 1.4, 20),
          v(cx + 10, -fy * 0.6, 0),
          v(rx - 10, hy * 1.4, 20),
          v(rx - 25, -hy * 0.6, 0),
        ],
        folded: false,
        tailUp: 0.2,
        tailYaw: 0,
        eyes: "none",
      };
    case "dead":
      // On its side, legs out stiff, jaw slack.
      return {
        ...lying,
        dz: 0,
        roll: 1.55,
        head: v(18, 0, -10),
        headPitch: 0.1,
        jaw: 0.5,
        feet: [v(cx + 40, fy, 10), v(cx + 60, -fy, 20), v(rx - 30, hy, 10), v(rx - 10, -hy, 20)],
        folded: false,
        tailUp: -0.1,
        tailYaw: 0,
        tailCurl: 0.05,
        eyes: "none",
      };
  }
}

function houndRig(h: Hound, pose: Pose, sc: Scale, near: 1 | -1): Rig {
  const p = houndPose(h, pose);
  const out: Part[] = [];
  const hip = v(h.rumpAt[0], 0, h.rumpAt[2]);
  const torso = compose(translate(v(p.dx, 0, p.dz)), pitchAbout(p.pitch, hip));
  const T = (q: V3): V3 => apply(torso, q);
  const chestAt = add(T(h.chestAt), v(0, 0, -p.front));
  const rumpAt = T(h.rumpAt);
  // The torso: chest and rump, with the belly between.
  out.push({
    shape: ball(chestAt, h.chest, torso),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    top: true,
    light: "torso",
  });
  out.push({
    shape: ball(rumpAt, h.rump, torso),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    top: true,
    light: "torso",
  });
  out.push({
    shape: tube(
      lerp3(chestAt, rumpAt, 0.3),
      lerp3(chestAt, rumpAt, 0.75),
      h.chest[2] * 0.72,
      h.rump[2] * 0.8,
    ),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    top: true,
    light: "torso",
  });
  // The neck, up and forward to the head.
  const headAt = add(add(T(h.headAt), v(0, 0, -p.front)), p.head);
  const neckBase = add(chestAt, v(h.chest[0] * 0.55, 0, h.chest[2] * 0.25));
  out.push({
    shape: tube(neckBase, lerp3(neckBase, headAt, 0.75), h.neck, h.neck * 0.85),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    order: 1,
    light: "torso",
  });
  // The tail, from the top of the rump.
  {
    let at = add(rumpAt, v(-h.rump[0] * 0.85, 0, h.rump[2] * 0.4));
    let up = p.tailUp + p.pitch;
    const n = 3;
    const l = h.tail / n;
    for (let i = 0; i < n; i++) {
      const dir = v(
        -Math.cos(up) * Math.cos(p.tailYaw),
        -Math.cos(up) * Math.sin(p.tailYaw),
        Math.sin(up),
      );
      const next = add(at, mul(dir, l));
      const r0 = h.tailR * (1 - i * 0.25);
      out.push({
        shape: tube(at, next, r0, Math.max(r0 * 0.75, 1.1 / sc.k)),
        tones: HIDE3,
        tag: "hide",
        group: "tail",
        order: i,
      });
      at = next;
      up += p.tailCurl;
    }
  }
  // Legs: spot black. The near ones are lined over the body.
  const sockets: V3[] = [
    T(v(h.chestAt[0] + 8, h.chest[1] * 0.62, h.chestAt[2] - h.chest[2] * 0.45)),
    T(v(h.chestAt[0] + 8, -h.chest[1] * 0.62, h.chestAt[2] - h.chest[2] * 0.45)),
    T(v(h.rumpAt[0] - 6, h.rump[1] * 0.7, h.rumpAt[2] - h.rump[2] * 0.4)),
    T(v(h.rumpAt[0] - 6, -h.rump[1] * 0.7, h.rumpAt[2] - h.rump[2] * 0.4)),
  ];
  const names = ["fl", "fr", "hl", "hr"];
  for (let i = 0; i < 4; i++) {
    const fore = i < 2;
    const side = i % 2 === 0 ? 1 : -1;
    const socket = add(sockets[i] as V3, v(0, 0, fore ? -p.front : 0));
    const l = fore ? h.fore : h.hind;
    // A foreleg's elbow points back and a hind leg's knee forward; folded legs bend out.
    const hint = p.folded ? v(fore ? -1 : 1, side * 1.2, 0.6) : v(fore ? -1 : 1, 0, 0.1);
    const tones = side === near ? BLACK3 : ([HIDE.darkest, HIDE.darkest, HIDE.darkest] as const);
    limb(
      out,
      names[i] as string,
      socket,
      p.feet[i] as V3,
      l,
      l,
      hint,
      h.leg,
      tones,
      side === near,
      h.leg[2],
    );
  }
  // The leader's notched ridge, and the elite's sail, along the back.
  const back = (t: number): V3 => {
    const a = add(chestAt, v(-h.chest[0] * 0.2, 0, h.chest[2] * 0.92));
    const b = add(rumpAt, v(h.rump[0] * 0.1, 0, h.rump[2] * 0.85));
    return lerp3(a, b, t);
  };
  const upW = turn(torso, v(0, 0, 1));
  const backW = turn(torso, v(-1, 0, 0));
  if (h.ridge) {
    for (let i = 0; i < 5; i++) {
      const t = i / 4.5;
      const base = back(t);
      const hgt = 22 * (1 - t * 0.4);
      out.push({
        shape: flatShape([
          add(base, mul(backW, -9)),
          add(base, mul(backW, 9)),
          add(add(base, mul(upW, hgt)), mul(backW, 7)),
        ]),
        tones: flatTones(HIDE.darkest),
        tag: "hide",
        group: "torso",
        order: -1,
      });
    }
  }
  if (h.sail) {
    // One shape from behind the skull to the hips, tallest over the shoulder at a quarter of the
    // body's height, raked back, its top edge torn with three notches; five ribs in ink.
    const tall = (h.headAt[2] + h.head.skull[2]) * 0.34;
    const rake = Math.tan((25 * Math.PI) / 180);
    const top = (t: number): number =>
      tall * (t < 0.25 ? 0.45 + 2.2 * t : 1 - ((t - 0.25) / 0.75) * 0.9);
    const n = 12;
    const edge: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const notch = i === 3 || i === 6 || i === 9 ? 0.74 : 1;
      const hgt = top(t) * notch;
      edge.push(add(add(back(t), mul(upW, hgt)), mul(backW, hgt * rake)));
    }
    const base: V3[] = [];
    for (let i = n; i >= 0; i--) base.push(back(i / n));
    // Drawn as convex strips between the base and the edge, so a notch stays a notch.
    for (let i = 0; i < n; i++) {
      out.push({
        shape: flatShape([
          base[n - i] as V3,
          edge[i] as V3,
          edge[i + 1] as V3,
          base[n - i - 1] as V3,
        ]),
        tones: flatTones(SAIL),
        tag: "sail",
        group: "torso",
        order: -1,
      });
    }
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const j = Math.round(t * n);
      out.push({
        shape: tube(back(t), lerp3(back(t), edge[j] as V3, 0.92), 1 / sc.k, 1 / sc.k),
        tones: flatTones(OUTLINE),
        tag: "rib",
        group: "torso",
        order: -0.9,
        inside: true,
      });
    }
  }
  const hp: HeadPose = {
    at: headAt,
    pitch: p.headPitch + p.pitch * 0.5,
    yaw: p.headYaw,
    jaw: p.jaw,
    eyes: p.eyes,
    earsBack: p.earsBack,
  };
  const bite = head(out, h.head, hp, HIDE3, sc, near);
  // Scale the whole rig about the ground under its middle, then roll it onto its side.
  const sx = compose(rollAbout(p.roll * near, v(0, 0, h.chestAt[2] * 0.6 + p.dz)), {
    m: [v(h.scale, 0, 0), v(0, h.scale, 0), v(0, 0, h.scale)],
    t: v(0, 0, 0),
  });
  return { parts: carry(out, sx), bite: apply(sx, bite), settle: p.settle };
}

// --- the brute ---------------------------------------------------------------

const BRUTE_HEAD: HeadDims = {
  skull: v(56, 52, 46),
  snoutAt: v(42, 0, -14),
  snout: v(32, 42, 20),
  jaw: v(38, 50, 15),
  hinge: v(4, 0, -38),
  ear: 0,
  earW: 0,
  horn: 210,
  teethUp: 0,
  teethDown: 5,
  arc: true,
  eyeAt: v(42, 28, 10),
};

interface BrutePose {
  /** The hips' place and the spine's lean forward from upright, radians. */
  readonly hip: V3;
  readonly lean: number;
  /** The spine's turn, radians. */
  readonly twist: number;
  /** Feet (left, right), body space. */
  readonly feet: readonly [V3, V3];
  /** Hands (left, right), body space, and whether both hold the club overhead. */
  readonly hands: readonly [V3, V3];
  /** The club: from the right hand to here; null with both hands on it, from `grip` to `head`. */
  readonly club: V3 | null;
  readonly grip: readonly [V3, V3] | null;
  readonly head: V3;
  readonly headPitch: number;
  readonly jaw: number;
  readonly eyes: "open" | "shut" | "none";
  readonly roll: number;
  readonly settle: boolean;
  readonly knees: number;
  /** The head turned toward the viewer's side and moved out that way, at rest. */
  readonly headYaw: number;
  readonly headSide: number;
}

function brutePose(pose: Pose): BrutePose {
  const stand: BrutePose = {
    hip: v(0, 0, 168),
    lean: 0.5,
    twist: 0,
    feet: [v(52, 50, 0), v(-42, -52, 0)],
    hands: [v(70, 118, 96), v(66, -122, 86)],
    club: v(150, -134, 6),
    grip: null,
    head: v(0, 0, 0),
    headPitch: -0.1,
    jaw: 0.55,
    eyes: "open",
    roll: 0,
    settle: false,
    knees: 1,
    headYaw: 0,
    headSide: 0,
  };
  switch (pose) {
    case "stand":
      return stand;
    case "stalk":
      return {
        ...stand,
        hip: v(0, 0, 150),
        lean: 0.62,
        feet: [v(58, 46, 0), v(-46, -48, 0)],
        hands: [v(110, 92, 60), v(96, -100, 62)],
        club: v(190, -96, 30),
        head: v(10, 0, -10),
        headPitch: 0.05,
        knees: 1.4,
      };
    case "walk0":
    case "walk1":
    case "walk2":
    case "walk3": {
      const i = Number(pose.slice(4));
      const swing = [1, 0, -1, 0][i] as number;
      const lift = [0, 1, 0, -1][i] as number;
      return {
        ...stand,
        hip: v(0, 0, lift === 0 ? 168 : 176),
        lean: 0.52,
        twist: 0.08 * swing,
        feet: [v(4 + 48 * swing, 42, lift > 0 ? 26 : 0), v(4 - 48 * swing, -44, lift < 0 ? 26 : 0)],
        hands: [v(56 - 34 * swing, 98, 96), v(76 + 20 * swing, -104, 88)],
        club: v(160 + 20 * swing, -116, 20),
      };
    }
    case "windup":
      // The club overhead in both hands, the spine tipped back past upright.
      return {
        ...stand,
        hip: v(-10, 0, 168),
        lean: -0.35,
        feet: [v(50, 44, 0), v(-44, -46, 0)],
        hands: [v(-20, 30, 390), v(-10, -30, 380)],
        club: null,
        grip: [v(-15, 0, 385), v(-120, 0, 420)],
        head: v(-8, 0, 12),
        headPitch: 0.35,
        jaw: 0.75,
      };
    case "contact":
      // Brought down: the club's head on the ground ahead, the body bent over it.
      return {
        ...stand,
        hip: v(10, 0, 160),
        lean: 0.62,
        feet: [v(60, 46, 0), v(-50, -48, 0)],
        hands: [v(150, 28, 120), v(160, -28, 112)],
        club: null,
        grip: [v(155, 0, 116), v(270, 0, 14)],
        head: v(0, 0, -6),
        headPitch: 0.25,
        jaw: 0.7,
        knees: 1.5,
      };
    case "hit":
      // Thrown back onto one foot, arms flung out, head back.
      return {
        ...stand,
        hip: v(-20, 0, 174),
        lean: -0.12,
        feet: [v(40, 44, 34), v(-50, -46, 0)],
        hands: [v(10, 150, 220), v(30, -130, 120)],
        club: v(120, -150, 40),
        head: v(-12, 0, 10),
        headPitch: 0.5,
        jaw: 0.85,
      };
    case "rest":
      // Sat down, hunched forward over its knees, the head hung out past them with the jaw a
      // little open, the club stood upright in its hand, eyes shut.
      return {
        ...stand,
        hip: v(-30, 0, 42),
        lean: 0.62,
        feet: [v(120, 70, 0), v(110, -74, 0)],
        hands: [v(118, 86, 70), v(96, -140, 70)],
        club: v(116, -160, 230),
        head: v(6, 0, 26),
        headPitch: 0.1,
        jaw: 0.4,
        eyes: "shut",
        knees: 2.2,
        settle: true,
        headYaw: 1.1,
        headSide: 70,
      };
    case "rest-up":
      return {
        ...stand,
        hip: v(-30, 0, 42),
        lean: 0.5,
        feet: [v(120, 70, 0), v(106, -74, 0)],
        hands: [v(118, 86, 76), v(96, -140, 70)],
        club: v(116, -160, 230),
        head: v(10, 0, 8),
        headPitch: 0.1,
        jaw: 0.5,
        knees: 2.2,
        settle: true,
        headYaw: 1.1,
        headSide: 70,
      };
    case "rest-low":
      // Sat slumped, one leg out, the head hung low out in front and the club laid on the ground
      // beside it, still in its hand. Eyes shut.
      return {
        ...stand,
        hip: v(-30, 0, 42),
        lean: 0.78,
        feet: [v(150, 74, 0), v(170, -70, 0)],
        hands: [v(130, 96, 40), v(110, -150, 30)],
        club: v(250, -200, 10),
        head: v(18, 0, -26),
        headPitch: -0.2,
        jaw: 0.35,
        eyes: "shut",
        knees: 1.4,
        settle: true,
        headYaw: 1.0,
        headSide: 70,
      };
    case "fall":
      // Toppling backwards, a foot off the ground, the club let go.
      return {
        ...stand,
        hip: v(-30, 0, 100),
        lean: -0.9,
        feet: [v(70, 44, 70), v(10, -46, 0)],
        hands: [v(-40, 160, 200), v(0, -160, 180)],
        club: v(140, -190, 0),
        head: v(-10, 0, 10),
        headPitch: 0.6,
        jaw: 0.8,
        eyes: "none",
      };
    case "dead":
      // On its back, arms out.
      return {
        ...stand,
        hip: v(-40, 0, 44),
        lean: -1.48,
        feet: [v(150, 60, 10), v(120, -70, 0)],
        hands: [v(-200, 170, 10), v(-160, -180, 6)],
        club: v(-40, -260, 6),
        head: v(-10, 0, 0),
        headPitch: 0.45,
        jaw: 0.6,
        eyes: "none",
        knees: 0.4,
        settle: true,
      };
  }
}

function bruteRig(pose: Pose, sc: Scale, near: 1 | -1, back: boolean): Rig {
  const base = brutePose(pose);
  // Only seen from behind does a brute turn its head round, a little when awake and further at
  // rest, so its face shows past the shoulders; from the front it would turn front-on.
  const p = back
    ? { ...base, headYaw: base.headYaw || 0.5, headSide: base.headSide || 50 }
    : { ...base, headYaw: 0, headSide: 0 };
  const out: Part[] = [];
  // The spine: from the hips, leaning forward by `lean`.
  const spine = compose(translate(p.hip), compose(yawAbout(p.twist), pitchAbout(-p.lean)));
  const S = (q: V3): V3 => apply(spine, q);
  const pelvis = S(v(0, 0, 0));
  const chest = S(v(0, 0, 105));
  out.push({
    shape: ball(pelvis, v(44, 50, 40), spine),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    top: true,
    light: "torso",
  });
  out.push({
    shape: ball(S(v(8, 0, 55)), v(60, 64, 56), spine),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    top: true,
    light: "torso",
  });
  out.push({
    shape: ball(add(chest, turn(spine, v(14, 0, 6))), v(94, 122, 78), spine),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    order: 1,
    top: true,
    light: "torso",
  });
  // Shoulders in spot black on top.
  // Widest here: twice a citizen across at the shoulder.
  const shoulders: V3[] = [S(v(18, 120, 150)), S(v(18, -120, 150))];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    out.push({
      shape: ball(shoulders[i] as V3, v(64, 58, 38), spine),
      tones: BLACK3,
      tag: "hide",
      group: side === near ? "torso" : "torso",
      order: 2,
      top: false,
    });
  }
  // Legs: thick, wash-coloured, the near one lined.
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const hipJ = S(v(0, side * 44, -6));
    const tones = side === near ? HIDE3 : HIDE_FAR;
    const l = Math.max(80, (len3(sub(hipJ, p.feet[i] as V3)) / 2) * (1 + 0.02 * p.knees));
    limb(
      out,
      side === 1 ? "ll" : "lr",
      hipJ,
      p.feet[i] as V3,
      l,
      l,
      v(1, 0, 0.1),
      [32, 24, 20],
      tones,
      side === near,
    );
    out.push({
      shape: ball(add(p.feet[i] as V3, v(14, 0, 8)), v(30, 20, 14)),
      tones,
      tag: "hide",
      group: side === 1 ? "ll" : "lr",
      order: 3,
      lined: side === near,
    });
  }
  // Arms long enough to reach the knees: upper arm in hide, forearm and fist in spot black.
  const hands: V3[] = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const sh = shoulders[i] as V3;
    const hand = p.hands[i] as V3;
    const g = side === 1 ? "al" : "ar";
    // Elbows back and only a little out, so nothing below the shoulders is wider than they are.
    const { joint, end } = reach(sh, hand, 102, 106, v(-0.9, side * 0.3, -0.3));
    const lined = side === near;
    out.push({
      shape: tube(sh, joint, 32, 27),
      tones: side === near ? HIDE3 : HIDE_FAR,
      tag: "hide",
      group: g,
      order: 0,
      lined,
    });
    out.push({
      shape: tube(joint, end, 34, 28),
      tones: BLACK3,
      tag: "hide",
      group: g,
      order: 1,
      lined,
    });
    out.push({
      shape: ball(end, v(32, 30, 30)),
      tones: BLACK3,
      tag: "hide",
      group: g,
      order: 2,
      lined,
    });
    hands.push(end);
  }
  // The club: in the right hand resting on the ground, or in both hands.
  {
    const [a, b] = p.grip ?? [hands[1] as V3, p.club as V3];
    const d = norm(sub(b, a));
    out.push({
      shape: tube(sub(a, mul(d, 22)), lerp3(a, b, 0.55), 10, 15),
      tones: CLUB3,
      tag: "club",
      group: p.grip ? "club" : "ar",
      order: p.grip ? 0 : 1.5,
      lined: true,
    });
    out.push({
      shape: tube(lerp3(a, b, 0.5), b, 18, 30),
      tones: CLUB3,
      tag: "club",
      group: p.grip ? "club" : "ar",
      order: p.grip ? 0.1 : 1.6,
      lined: true,
    });
  }
  // The head hangs forward of the shoulders and below their line, on a thick neck. At rest it
  // turns to the side the viewer sees, so a sitting brute seen from behind still shows its face.
  const headAt = add(add(S(v(150, 0, 136)), p.head), v(0, near * p.headSide, 0));
  out.push({
    shape: tube(S(v(70, 0, 140)), lerp3(S(v(70, 0, 140)), headAt, 0.8), 46, 40),
    tones: HIDE3,
    tag: "hide",
    group: "torso",
    order: 0.5,
    light: "torso",
  });
  const bite = head(
    out,
    BRUTE_HEAD,
    {
      at: headAt,
      pitch: p.headPitch - p.lean * 0.4,
      yaw: near * p.headYaw,
      jaw: p.jaw,
      eyes: p.eyes,
      earsBack: 0,
    },
    HIDE3,
    sc,
    near,
  );
  const rx = rollAbout(p.roll * near, v(0, 0, 0));
  return {
    parts: carry(out, rx),
    bite: p.grip ? apply(rx, p.grip[1]) : apply(rx, bite),
    settle: p.settle,
  };
}

// --- the spider ---------------------------------------------------------------

interface SpiderPose {
  readonly body: V3;
  readonly pitch: number;
  readonly roll: number;
  /** Each leg's knee lift and foot reach from the body's centre, scaled; per leg overrides. */
  readonly knee: number;
  readonly reach: number;
  readonly footZ: number;
  /** Legs lifted, by index (0 to 5: left front, middle, back; right front, middle, back). */
  readonly lift: readonly number[];
  /** Front legs raised to strike. */
  readonly strike: number;
  readonly eye: "open" | "shut" | "none";
  readonly curl: number;
  readonly settle: boolean;
}

const SPIDER_BODY = v(36, 34, 31);

function spiderPose(pose: Pose): SpiderPose {
  const stand: SpiderPose = {
    body: v(0, 0, 58),
    pitch: 0.12,
    roll: 0,
    knee: 100,
    reach: 90,
    footZ: 0,
    lift: [0, 0, 0, 0, 0, 0],
    strike: 0,
    eye: "open",
    curl: 0,
    settle: false,
  };
  switch (pose) {
    case "stand":
    case "stalk":
      return stand;
    // The spider has two walk drawings; walk2 and walk3 never reach it, and are the same two.
    case "walk0":
    case "walk2":
      return { ...stand, body: v(0, 0, 62), lift: [1, 0, 1, 0, 1, 0] };
    case "walk1":
    case "walk3":
      return { ...stand, body: v(0, 0, 62), lift: [0, 1, 0, 1, 0, 1] };
    case "windup":
      return { ...stand, body: v(-12, 0, 66), pitch: 0.55, strike: 1 };
    case "contact":
      return { ...stand, body: v(22, 0, 44), pitch: -0.2, strike: -1, knee: 96 };
    case "hit":
      return { ...stand, body: v(-14, 0, 74), pitch: 0.35, lift: [1, 1, 0, 1, 1, 0], knee: 118 };
    case "rest":
      // Down on its belly, legs folded round it, the eye shut: a pale lid.
      return {
        ...stand,
        body: v(0, 0, 32),
        pitch: 0,
        knee: 40,
        reach: 46,
        eye: "shut",
        settle: true,
      };
    case "rest-up":
      return {
        ...stand,
        body: v(0, 0, 40),
        pitch: 0.12,
        knee: 78,
        reach: 86,
        eye: "open",
        settle: true,
      };
    case "rest-low":
      return {
        ...stand,
        body: v(0, 0, 31),
        pitch: -0.05,
        roll: 0.15,
        knee: 36,
        reach: 52,
        eye: "shut",
        settle: true,
      };
    case "fall":
      return {
        ...stand,
        body: v(0, 0, 46),
        pitch: 0.25,
        roll: 0.6,
        knee: 80,
        reach: 70,
        eye: "none",
        curl: 0.5,
        settle: true,
      };
    case "dead":
      // On its back, legs curled up into the air.
      return {
        ...stand,
        body: v(0, 0, 32),
        pitch: 0,
        roll: 0,
        knee: 70,
        reach: 50,
        eye: "none",
        curl: 1,
        settle: true,
      };
  }
}

function spiderRig(pose: Pose, sc: Scale, near: 1 | -1): Rig {
  const p = spiderPose(pose);
  const out: Part[] = [];
  const bx = compose(translate(p.body), pitchAbout(p.pitch));
  // The body is in the lit end of the hide and the legs carry the shade, so a swarm reads as
  // violet bodies with eyes rather than a mass of dark legs. Asleep, with the eye shut, body and
  // legs go pale and the legs tuck in, so a swarm at rest is one pale shape (docs/art.md,
  // section 6).
  const asleep = p.eye === "shut";
  const bodyTones: Tones = asleep
    ? [HIDE.light, HIDE.top, HIDE.top]
    : [HIDE.base, HIDE.light, HIDE.top];
  out.push({
    shape: ball(p.body, SPIDER_BODY, bx),
    tones: bodyTones,
    tag: "hide",
    group: "body",
  });
  // The eye fills most of the front.
  const eyeAt = apply(bx, v(SPIDER_BODY[0] * 0.86, 0, SPIDER_BODY[2] * 0.3));
  const eyeWay = norm(turn(bx, v(1, 0, 0.15)));
  if (p.eye !== "none") eye(out, "front", eyeAt, eyeWay, sc, 2.6, 1.3, p.eye === "open", 5, -0.3);
  // Six legs, jointed, spread wider than the body. On the landing each is a bare 2 px stroke,
  // the near ones in the base and the far ones in the shade, left out of the contour: a contour
  // round every leg is what made a swarm one dark bristle. Larger, they get a thin line.
  const angles = [0.6, 1.45, 2.35];
  let bite: V3 | null = null;
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1;
    const a = (angles[i % 3] as number) * side;
    const out1 = v(Math.cos(a), Math.sin(a), 0);
    const socket = apply(bx, v(Math.cos(a) * 24, Math.sin(a) * 26, -4));
    const lift = (p.lift[i] ?? 0) * 18;
    const front = i % 3 === 0;
    let foot = add(
      v(out1[0] * p.reach, out1[1] * p.reach, p.footZ + lift),
      v(p.body[0] * 0.5, 0, 0),
    );
    if (front && p.strike > 0) foot = v(p.body[0] + 70, side * 40, 115);
    if (front && p.strike < 0) foot = v(p.body[0] + 95, side * 26, 0);
    let knee = add(lerp3(socket, foot, 0.4), v(0, 0, p.knee - p.body[2] + lift));
    if (p.curl > 0) {
      // Curled: each leg goes out and up, and its tip folds back in over the body.
      knee = add(socket, add(mul(out1, 46), v(0, 0, 34 * p.curl)));
      foot = add(socket, add(mul(out1, 26), v(0, 0, 72 * p.curl)));
    }
    const tones: Tones = asleep
      ? flatTones(side === near ? HIDE.top : HIDE.light)
      : flatTones(side === near ? HIDE.base : HIDE.shade);
    const g = `leg${i}`;
    const r = Math.max(6.5, 1.05 / sc.k);
    const lined = sc.s > 1.5;
    out.push({
      shape: tube(socket, knee, r, r * 0.9),
      tones,
      tag: "leg",
      group: g,
      order: 0,
      lined,
      bare: true,
    });
    out.push({
      shape: tube(knee, foot, r * 0.9, r * 0.8),
      tones,
      tag: "leg",
      group: g,
      order: 1,
      lined,
      bare: true,
    });
    if (front && p.strike < 0) bite = foot;
  }
  const rx = rollAbout(p.roll * near, p.body);
  return { parts: carry(out, rx), bite: bite ? apply(rx, bite) : null, settle: p.settle };
}

/** A rig's parts carried by a transform (a roll onto the side, a scale). */
function carry(parts: Part[], x: Xf): Part[] {
  const moveShape = (s: Shape): Shape => {
    switch (s.kind) {
      case "ball":
        return {
          kind: "ball",
          c: apply(x, s.c),
          axes: [turn(x, s.axes[0]), turn(x, s.axes[1]), turn(x, s.axes[2])],
        };
      case "tube": {
        const k = len3(turn(x, v(1, 0, 0)));
        return { kind: "tube", a: apply(x, s.a), b: apply(x, s.b), ra: s.ra * k, rb: s.rb * k };
      }
      case "flat":
        return { kind: "flat", pts: s.pts.map((p) => apply(x, p)) };
      case "disc":
        return { ...s, c: apply(x, s.c) };
    }
  };
  return parts.map((p) => {
    const moved: Part = { ...p, shape: moveShape(p.shape) };
    return p.face ? { ...moved, face: norm(turn(x, p.face)) } : moved;
  });
}

function rigOf(
  family: Family,
  pose: Pose,
  build: number,
  sc: Scale,
  near: 1 | -1,
  back: boolean,
): Rig {
  switch (family) {
    case "fodder":
      return spiderRig(pose, sc, near);
    case "hunter":
      return houndRig(
        HOUNDS[Math.min(HOUNDS.length - 1, Math.max(0, build))] as Hound,
        pose,
        sc,
        near,
      );
    case "brute":
      return bruteRig(pose, sc, near, back);
    case "elite":
      return houndRig(ELITE, pose, sc, near);
  }
}

// ---------------------------------------------------------------------------
// Painting: parts to flat polygons in screen pixels.

/** One filled polygon, in pixels from the ground anchor. */
export interface Paint {
  readonly pts: readonly number[];
  readonly rgb: number;
  readonly alpha: number;
  /** What it belongs to: outline, line, shadow, or the part's tag. */
  readonly tag: string;
}

function hull(points: readonly P2[]): P2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: P2, a: P2, b: P2): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const p of pts) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2] as P2, lower[lower.length - 1] as P2, p) <= 0
    )
      lower.pop();
    lower.push(p);
  }
  const upper: P2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i] as P2;
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2] as P2, upper[upper.length - 1] as P2, p) <= 0
    )
      upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

const ROUND = Array.from({ length: 12 }, (_, i) => [
  Math.cos((i / 12) * Math.PI * 2 + Math.PI / 12),
  Math.sin((i / 12) * Math.PI * 2 + Math.PI / 12),
]) as P2[];

/** A convex polygon grown by `w` all round. */
function grow(poly: readonly P2[], w: number): P2[] {
  if (w <= 0) return [...poly];
  const out: P2[] = [];
  for (const p of poly) for (const r of ROUND) out.push([p[0] + r[0] * w, p[1] + r[1] * w]);
  return hull(out);
}

const shift = (poly: readonly P2[], dx: number, dy: number): P2[] =>
  poly.map((p) => [p[0] + dx, p[1] + dy] as P2);

/** The part of convex polygon `a` inside convex polygon `b` (both wound as `hull` winds them). */
function clip(a: readonly P2[], b: readonly P2[]): P2[] {
  let out: P2[] = [...a];
  for (let i = 0; i < b.length && out.length > 0; i++) {
    const p = b[i] as P2;
    const q = b[(i + 1) % b.length] as P2;
    const inside = (r: P2): boolean =>
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= 0;
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const c = input[j] as P2;
      const d = input[(j + 1) % input.length] as P2;
      const ci = inside(c);
      const di = inside(d);
      if (ci) out.push(c);
      if (ci !== di) {
        const ex = d[0] - c[0];
        const ey = d[1] - c[1];
        const den = (q[0] - p[0]) * ey - (q[1] - p[1]) * ex;
        if (Math.abs(den) > 1e-12) {
          const t = ((q[1] - p[1]) * (c[0] - p[0]) - (q[0] - p[0]) * (c[1] - p[1])) / den;
          out.push([c[0] + ex * t, c[1] + ey * t]);
        }
      }
    }
  }
  return out;
}

/** How far a polygon reaches along a direction. */
function extent(poly: readonly P2[], d: P2): number {
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (const p of poly) {
    const t = p[0] * d[0] + p[1] * d[1];
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return hi - lo;
}

const flat = (poly: readonly P2[]): number[] => poly.flatMap((p) => [p[0], p[1]]);

/** The outline's width in pixels at a scale: 2 on the landing. */
export const lineFor = (citizenPx: number): number => Math.max(2, citizenPx * 0.0135);
/** The thinner line round a part that crosses the body. */
const innerFor = (citizenPx: number): number => Math.max(1, citizenPx * 0.008);

/** A part's three tones, as flat shapes: the shade side away from the light, the lit edge towards it. */
/**
 * A part's three tones, as flat shapes: the shade side away from the light, the lit edge towards
 * it, and the top tone along the lit edge of its top. The bands are cut from `by`, the part's own
 * outline or that of the parts it is lit with, so a torso of several balls is lit as one.
 */
function fill(
  poly: readonly P2[],
  by: readonly P2[],
  tones: Tones,
  top: boolean,
  s: number,
  tag: string,
  out: Paint[],
): void {
  const [shade, base, lit] = tones;
  const push = (p: readonly P2[], rgb: number): void => {
    if (p.length >= 3) out.push({ pts: flat(p), rgb, alpha: 1, tag });
  };
  const e = extent(by, LIGHT2);
  if ((shade === base && base === lit) || e < 3 * s) {
    push(poly, base);
    return;
  }
  const ds = Math.max(1, e * 0.28);
  const dl = e >= 6 * s ? Math.max(1, e * 0.2) : 0;
  push(poly, shade);
  const a = clip(poly, shift(by, LIGHT2[0] * ds, LIGHT2[1] * ds));
  if (dl > 0) {
    if (top && e >= 9 * s) {
      push(a, HIDE.top);
      push(clip(a, shift(by, 0, Math.max(1, 1.2 * s))), lit);
    } else push(a, lit);
    push(clip(a, shift(by, -LIGHT2[0] * dl, -LIGHT2[1] * dl)), base);
  } else push(a, base);
}

// ---------------------------------------------------------------------------
// Frames

export interface Frame {
  readonly family: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly build: number;
  /** Every filled polygon, back to front, in pixels from the ground anchor at (0, 0). */
  readonly paints: readonly Paint[];
  /** The bounds of the drawing, pixels from the anchor: x0, y0, x1, y1. */
  readonly box: readonly [number, number, number, number];
  /** On a contact frame, where the blow lands, pixels from the anchor. */
  readonly bite: readonly [number, number] | null;
  /** The ground anchor, always (0, 0): the point that sits on the monster's foothold. */
  readonly anchor: readonly [number, number];
}

const cache = new Map<string, Frame>();

export const frameKey = (family: Family, pose: Pose, facing: Facing, build = 0): string =>
  `${family}:${pose}:${facing}${build > 0 ? `:${build}` : ""}`;

/** Whether a family has a drawing for this pose in this facing. */
export function hasFrame(family: Family, p: Pose, facing: Facing): boolean {
  return isLying(p)
    ? (LYING_FACINGS as readonly string[]).includes(facing)
    : awakePoses(family).includes(p);
}

/**
 * The heading a facing is drawn at. Straight north and south are turned off the line of sight,
 * so no monster is drawn front-on or straight from behind. They are turned most of the way to
 * the diagonal that lies flattest on screen (north toward NE, south toward SW, as north is
 * sheared to the right): run along the line of sight, a hound's body would go up the screen and
 * read as an upright post, and a brute's head would hide behind its shoulders.
 */
export function drawnHeading(facing: Facing): number {
  const h = headingOf(facing);
  return facing === "S" || facing === "N" ? h - 0.72 : h;
}

/** A frame of the sheet at a scale (a citizen `citizenPx` tall), or null where there is none. */
export function monsterFrame(
  family: Family,
  p: Pose,
  facing: Facing,
  citizenPx: number,
  build = 0,
): Frame | null {
  if (!hasFrame(family, p, facing)) return null;
  const b = family === "hunter" ? Math.min(BUILDS_OF.hunter - 1, Math.max(0, build)) : 0;
  const key = `${frameKey(family, p, facing, b)}@${citizenPx}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sc: Scale = { k: citizenPx / 250, s: citizenPx / 40 };
  const heading = drawnHeading(facing);
  const near = viewerSide(heading);
  const back = Math.cos(heading) * VIEW[0] + Math.sin(heading) * VIEW[1] < 0;
  const rig = rigOf(family, p, b, sc, near, back);
  const yaw = yawAbout(heading);
  // Let a lying body down onto the ground.
  let lift = 0;
  if (rig.settle) {
    let low = Number.POSITIVE_INFINITY;
    for (const part of rig.parts)
      if (part.shape.kind !== "disc")
        for (const q of samples(part.shape, ID)) low = Math.min(low, q[2]);
    lift = -low;
  }
  const world: Xf = compose(translate(v(0, 0, lift)), yaw);
  const px = (q: V3): P2 => {
    const [x, y] = projectUnits(q);
    return [x * sc.k, y * sc.k];
  };
  const paints: Paint[] = [];
  // One flat ground shadow under the body and the feet.
  {
    const ground: P2[] = [];
    for (const part of rig.parts) {
      if (part.shape.kind === "disc" || part.inside) continue;
      for (const q of samples(part.shape, world)) if (q[2] < 160) ground.push(px(v(q[0], q[1], 0)));
    }
    if (ground.length >= 3)
      paints.push({ pts: flat(hull(ground)), rgb: SHADOW, alpha: SHADOW_ALPHA, tag: "shadow" });
  }
  // Each part on screen, with its depth.
  interface Shown {
    readonly part: Part;
    readonly poly: P2[];
    readonly depth: number;
  }
  const shown: Shown[] = [];
  const groupDepth = new Map<string, number>();
  const groupCount = new Map<string, number>();
  for (const part of rig.parts) {
    if (part.face && dot(turn(world, part.face), VIEW) < (part.seen ?? 0)) continue;
    let poly: P2[];
    if (part.shape.kind === "disc" && part.shape.peg) {
      // A tooth sized in pixels: a peg standing up from its root, on whole pixels on the landing.
      const [cx, cy] = px(apply(world, part.shape.c));
      const [w, h] = part.shape.peg;
      const x0 = part.shape.snap ? Math.round(cx - w / 2) : cx - w / 2;
      const y0 = part.shape.snap ? Math.round(cy) : cy;
      poly = [
        [x0, y0],
        [x0 + w, y0],
        [x0 + w, y0 - h + w / 2],
        [x0 + w / 2, y0 - h],
        [x0, y0 - h + w / 2],
      ];
    } else if (part.shape.kind === "disc") {
      const [cx, cy] = px(apply(world, part.shape.c));
      const r = part.shape.r;
      if (part.shape.snap) {
        // On the landing an eye is set on the pixel grid, whole pixels across, so its red stays
        // red rather than blurring into its rim.
        const d = Math.max(2, Math.round(r * 2));
        const half = d / 2;
        const ox = d % 2 === 0 ? Math.round(cx) : Math.floor(cx) + 0.5;
        const oy = d % 2 === 0 ? Math.round(cy) : Math.floor(cy) + 0.5;
        const c = d >= 4 ? 1 : 0;
        poly = (
          [
            [-half + c, -half],
            [half - c, -half],
            [half, -half + c],
            [half, half - c],
            [half - c, half],
            [-half + c, half],
            [-half, half - c],
            [-half, -half + c],
          ] as P2[]
        ).map((q) => [ox + q[0], oy + q[1]] as P2);
        poly = hull(poly);
      } else poly = ROUND.map((q) => [cx + q[0] * r, cy + q[1] * r] as P2);
    } else poly = hull(samples(part.shape, world).map(px));
    if (poly.length < 3) continue;
    const depth = depthOf(apply(world, centreOf(part.shape)));
    shown.push({ part, poly, depth });
    if (!part.inside) {
      groupDepth.set(part.group, (groupDepth.get(part.group) ?? 0) + depth);
      groupCount.set(part.group, (groupCount.get(part.group) ?? 0) + 1);
    }
  }
  // The group "front" (the spider's eye) is drawn over everything else of its body once it shows.
  const gd = (g: string): number =>
    g === "front" ? -1e9 : (groupDepth.get(g) ?? 0) / Math.max(1, groupCount.get(g) ?? 1);
  shown.sort(
    (a, b) =>
      gd(b.part.group) - gd(a.part.group) ||
      (a.part.order ?? 0) - (b.part.order ?? 0) ||
      b.depth - a.depth,
  );
  // One contour round the whole body, then the parts far to near.
  const line = lineFor(citizenPx);
  const inner = innerFor(citizenPx);
  for (const s of shown)
    if (!s.part.inside && !s.part.bare)
      paints.push({ pts: flat(grow(s.poly, line)), rgb: OUTLINE, alpha: 1, tag: "outline" });
  const lights = new Map<string, P2[]>();
  for (const s of shown)
    if (s.part.light) lights.set(s.part.light, [...(lights.get(s.part.light) ?? []), ...s.poly]);
  for (const [k, pts] of lights) lights.set(k, hull(pts));
  for (const s of shown) {
    if (s.part.lined)
      paints.push({ pts: flat(grow(s.poly, inner)), rgb: OUTLINE, alpha: 1, tag: "line" });
    const by = (s.part.light && lights.get(s.part.light)) || s.poly;
    fill(s.poly, by, s.part.tones, s.part.top ?? false, sc.s, s.part.tag, paints);
  }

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
  const bite = p === "contact" && rig.bite ? px(apply(world, rig.bite)) : null;
  const frame: Frame = {
    family,
    pose: p,
    facing,
    build: b,
    paints,
    box: [x0, y0, x1, y1],
    bite,
    anchor: [0, 0],
  };
  cache.set(key, frame);
  return frame;
}

/** The top of a family's standing drawing, in units of a 250-unit citizen. */
export function standingHeight(family: Family, build = 0): number {
  const f = monsterFrame(family, "stand", "E", 250, build) as Frame;
  return -f.box[1];
}

/**
 * Mockup M1 (#945): a family's rig for a pose, turned to its heading and let down onto the
 * ground, as solids in world units (east, north, up; a citizen 250 tall) for a 3D renderer.
 */
export function monsterSolids(
  family: Family,
  p: Pose,
  facing: Facing,
  build = 0,
): { shape: Shape; tones: Tones; tag: string }[] {
  const b = family === "hunter" ? Math.min(BUILDS_OF.hunter - 1, Math.max(0, build)) : 0;
  const sc: Scale = { k: 1, s: 6.25 };
  const heading = drawnHeading(facing);
  const near = viewerSide(heading);
  const back = Math.cos(heading) * VIEW[0] + Math.sin(heading) * VIEW[1] < 0;
  const rig = rigOf(family, p, b, sc, near, back);
  let lift = 0;
  if (rig.settle) {
    let low = Number.POSITIVE_INFINITY;
    for (const part of rig.parts)
      if (part.shape.kind !== "disc")
        for (const q of samples(part.shape, ID)) low = Math.min(low, q[2]);
    lift = -low;
  }
  const world: Xf = compose(translate(v(0, 0, lift)), yawAbout(heading));
  return carry(rig.parts, world).map((q) => ({ shape: q.shape, tones: q.tones, tag: q.tag }));
}
export type { Shape as MonsterShape };
