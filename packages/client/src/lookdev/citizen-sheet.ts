// The citizen's model sheet (#550). Feet at the origin, facing right, 200
// units from the feet to the top of the head: two and a half heads, so a
// 40 px citizen has a head 15.6 px across. Hats sit on the `head` anchor at
// the head's middle. Tools sit on the `hand` anchor, grip at the origin and
// pointing up, unless the pose gives a tool its own grip.
//
// Every pose has the same ten shapes and the shade for each facing, with the
// same point counts. stand, coil and contact are the drawings signed on #543;
// the rest were drawn for #550.

import { type Draw, INK, shade } from "./draw.ts";
import {
  type Anchor,
  assemble,
  checkKind,
  drawPose,
  type Look,
  type Pose,
  type Shape,
  seedOf,
  shape,
} from "./model.ts";

/** Sheet units from the feet to the top of the head. */
export const CITIZEN_TALL = 200;

export type ToolName = "blade" | "bow" | "pot" | "sling";

/** An arm from shoulder to wrist through the elbow, `w` across, as a closed path. */
function arm(
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  hx: number,
  hy: number,
  w: number,
): string {
  const n = (ax: number, ay: number, bx: number, by: number): [number, number] => {
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [-(by - ay) / l, (bx - ax) / l];
  };
  const [ux, uy] = n(sx, sy, ex, ey);
  const [lx, ly] = n(ex, ey, hx, hy);
  // The elbow's width follows the bend, but never under 0.7 of the arm's, however sharp the fold.
  const bend = Math.hypot(ux + lx, uy + ly) / 2;
  const keep = bend < 0.7 ? 0.7 / Math.max(bend, 1e-6) : 1;
  const mx = ((ux + lx) / 2) * keep;
  const my = ((uy + ly) / 2) * keep;
  const h = w / 2;
  const p = (x: number, y: number, c = false): string =>
    `${x.toFixed(1)} ${y.toFixed(1)}${c ? "!" : ""}`;
  return [
    p(sx + ux * h, sy + uy * h),
    p(ex + mx * h, ey + my * h),
    p(hx + lx * h, hy + ly * h, true),
    p(hx - lx * h, hy - ly * h, true),
    p(ex - mx * h, ey - my * h),
    p(sx - ux * h, sy - uy * h),
    p(sx - (ey - sy) * 0.12, sy - 10),
  ].join(",");
}

type Joints = readonly [number, number, number, number, number, number];
/** Where a tool goes: a point, or the near hand moved by (dx, dy), or the near hand itself. */
type Grip = Omit<Anchor, "x" | "y"> & {
  readonly x?: number;
  readonly y?: number;
  readonly dx?: number;
  readonly dy?: number;
};

interface Frame {
  readonly head: readonly [number, number];
  readonly tilt: number;
  /** Where the eye sits from the head's middle, if not looking ahead. */
  readonly eye?: readonly [number, number];
  readonly cloak: string;
  /** The shade facing right, on the cloak's lower right. */
  readonly shade: string;
  /** The shade facing left: drawn on the cloak's lower left, which the turn puts lower right. */
  readonly shadeBack: string;
  readonly near: string;
  readonly far: string;
  /** Shoulder, elbow and hand of the near arm and the far arm. */
  readonly armN: Joints;
  readonly armF: Joints;
  /** The blade's turn in the near hand, and the shape it is drawn after. */
  readonly tool: readonly [number, string];
  /** Where another tool goes, where it is not simply in the near hand. */
  readonly grips?: Partial<Record<Exclude<ToolName, "blade">, Grip>>;
  /**
   * The shadow's left and right ends along the ground, where they are not the feet's, and how
   * far it falls right and down.
   */
  readonly shadow?: readonly [number, number, number, number];
  /** The face from 96 px: calm unless the pose is set on a blow or a shot, or hurt. */
  readonly mood?: "set" | "hurt";
  /** Where the mark sits on the cloak, if not up and back from the cloak's middle. */
  readonly mark?: readonly [number, number];
}

/** The mark's place from the cloak's middle: up on the chest and back from the near arm. */
const MARK_AT: readonly [number, number] = [-10, -8];

/** How far a standing citizen's shadow falls: a quarter of its height, to the lower right. */
const FALL: readonly [number, number] = [42, 18];

/** The shadow on the ground, `x0` to `x1` at the feet and falling (dx, dy), drawn without a line. */
function shadowPath(x0: number, x1: number, dx: number, dy: number): string {
  return [
    [x0 - 2, -2],
    [x1, -3],
    [x1 + dx, dy - 2],
    [x0 + dx, dy],
  ]
    .map(([x, y]) => `${x} ${y}`)
    .join(", ");
}

/** The left and right of what of a body's legs is on the ground (within 12 units of it). */
function feetSpan(...legs: string[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const src of legs)
    for (const p of src.split(",")) {
      const [x = 0, y = 0] = p.replace("!", "").trim().split(/\s+/).map(Number);
      if (y < -12) continue;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  return [lo, hi];
}

/** The pot hung from the near hand by its rim, low and forward, its flame under the chin. */
const POT_HUNG: Grip = { dx: 8, dy: 48, turn: 0, after: "nearArm" };
/** The sling hung short from the near hand, the pouch swung a little forward. */
const SLING_HUNG: Grip = { turn: 2.6, after: "nearArm", drawing: "carried" };
/**
 * Each tool as it is carried standing and walking, low and forward like the walk's blade: the bow
 * by its grip pointing forward and down, the pot and the sling hung from the hand.
 */
const CARRIED: Frame["grips"] = {
  bow: { dx: 22, turn: 1.85, after: "nearArm", drawing: "carried" },
  pot: POT_HUNG,
  sling: SLING_HUNG,
};

/** How each tool sits in the near hand when the pose says nothing about it. */
const CARRY: Readonly<Record<Exclude<ToolName, "blade">, number>> = {
  bow: 0.12,
  pot: 0.2,
  sling: Math.PI,
};

/**
 * A shade on the cloak for one facing. Its first point is the wedge's top, drawn as a point. From
 * 100 px it is a second wash over the cloak's, with close hatching over it.
 */
function shadeShape(name: string, src: string, face: 1 | -1): Shape {
  const s = shape(name, "fill", "cloakShade", src, { face, glaze: true, hatch: true });
  return { ...s, corners: s.corners.map((c, i) => c || i === 0) };
}

/** The smallest height at which the deck size's parts are drawn (docs/art.md, 5). */
export const DECK_PX = 96;

/** The area's middle of a path's points. */
function middle(src: string): [number, number] {
  const { pts } = shape("", "fill", "", src);
  const n = pts.length / 2;
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const x0 = pts[i * 2] as number;
    const y0 = pts[i * 2 + 1] as number;
    const x1 = pts[((i + 1) % n) * 2] as number;
    const y1 = pts[((i + 1) % n) * 2 + 1] as number;
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

function pose(f: Frame): Pose {
  const [hx, hy] = f.head;
  const [nsx, nsy, nex, ney, nhx, nhy] = f.armN;
  const [fsx, fsy, fex, fey, fhx, fhy] = f.armF;
  const [ex, ey] = f.eye ?? [20, 1];
  const [gx0, gx1, fx, fy] = f.shadow ?? [...feetSpan(f.near, f.far), ...FALL];
  const shapes: Shape[] = [
    // The shadow for each facing, so that it falls to the lower right after the turn too.
    shape("shadow", "shadow", "shadow", shadowPath(gx0, gx1, fx, fy), { face: 1 }),
    shape("shadowBack", "shadow", "shadow", shadowPath(gx0, gx1, -fx, fy), { face: -1 }),
    shape("farArm", "fill", "farSleeve", arm(fsx, fsy, fex, fey, fhx, fhy, 17)),
    shape("farHand", "fill", "skin", `c ${fhx} ${fhy} 10 10`),
    shape("farLeg", "spot", "ink", f.far),
    shape("nearLeg", "spot", "ink", f.near),
    shape("cloak", "fill", "cloak", f.cloak, { line: true }),
    shadeShape("shade", f.shade, 1),
    shadeShape("shadeBack", f.shadeBack, -1),
    // The near arm's top is tucked under the head, so the chin's line runs whole over it.
    shape("nearArm", "fill", "cloak", arm(nsx, nsy, nex, ney, nhx, nhy, 18), { line: true }),
    shape("head", "fill", "skin", `c ${hx} ${hy} 39 14`, { line: true }),
    shape("eye", "spot", "ink", `c ${hx + ex} ${hy + ey} 6.5 8 8`),
    shape("nearHand", "fill", "skin", `c ${nhx} ${nhy} 11 10`, { line: true }),
  ];
  const [cx, cy] = middle(f.cloak);
  const [mx, my] = f.mark ?? [cx + MARK_AT[0], cy + MARK_AT[1]];
  const anchors: Record<string, Anchor> = {
    head: { x: hx, y: hy, turn: f.tilt, after: "head" },
    hand: { x: nhx, y: nhy, turn: f.tool[0], after: f.tool[1] },
    // The face's parts at the eye, turned with the head and laid before the hat, so a brim
    // covers them.
    face: { x: hx + ex, y: hy + ey, turn: f.tilt, after: "head", drawing: f.mood ?? "calm" },
    // The mark on the cloak, over the shade and under the near arm.
    mark: { x: mx, y: my, turn: f.tilt * 0.5, after: "shadeBack" },
  };
  for (const t of ["bow", "pot", "sling"] as const) {
    const { dx = 0, dy = 0, ...g }: Partial<Grip> = f.grips?.[t] ?? {};
    anchors[t] = {
      after: "nearArm",
      turn: CARRY[t],
      ...g,
      x: g.x ?? nhx + dx,
      y: g.y ?? nhy + dy,
    };
  }
  return { shapes, anchors };
}

export const CITIZEN_POSES = [
  "stand",
  "shift",
  "rest",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "coil",
  "contact",
  "follow",
  "guard",
  "hit",
  "stoop",
  "down",
  "draw",
  "loose",
  "wind",
  "throw",
] as const;
export type CitizenPose = (typeof CITIZEN_POSES)[number];

const STAND: Frame = {
  head: [6, -160],
  tilt: 0,
  cloak: "20 -126, 32 -116, 38 -96, 48 -38!, 6 -32, -42 -37!, -36 -92, -28 -117, -10 -127",
  shade: "38 -96, 48 -38!, 6 -32, 12 -58, 28 -90",
  shadeBack: "-36 -92, -42 -37!, -2 -33, -8 -58, -24 -88",
  near: "6 -42!, 22 -42!, 22 -12, 34 -9, 38 0!, 6 0!",
  far: "-34 -42!, -18 -42!, -18 -12, -8 -9, -5 0!, -34 0!",
  armN: [20, -112, 36, -92, 44, -74],
  armF: [-22, -112, -34, -92, -36, -72],
  tool: [0.32, "nearArm"],
  grips: CARRIED,
};

export const CITIZEN: Readonly<Record<CitizenPose, Pose>> = {
  stand: pose(STAND),
  // Weight on the back leg, the blade's point on the ground and a hand on the pommel, the other
  // hand on the hip.
  shift: pose({
    head: [0, -161],
    tilt: -0.06,
    cloak: "14 -127, 26 -118, 34 -98, 44 -38!, 2 -33, -44 -36!, -40 -92, -32 -118, -14 -128",
    shade: "34 -98, 44 -38!, 2 -33, 8 -60, 24 -92",
    shadeBack: "-40 -92, -44 -36!, -4 -34, -10 -58, -26 -90",
    near: "8 -42!, 24 -42!, 32 -12, 44 -9, 48 0!, 14 0!",
    far: "-32 -42!, -16 -42!, -18 -12, -8 -9, -4 0!, -34 0!",
    armN: [20, -113, 44, -100, 66, -106],
    armF: [-26, -112, -56, -98, -40, -78],
    tool: [Math.PI, "nearArm"],
    // The bow leant forward, clear of the head and the brim.
    // The pot hung from the hand by its rim, out past the cloak, its flame well under the chin
    // and the brim.
    grips: { bow: { turn: 0.55, after: "nearArm" }, pot: { ...POT_HUNG, dx: 10 } },
  }),
  // The blade held behind, its point down near the ground, the head up, looking about.
  rest: pose({
    head: [8, -159],
    tilt: -0.14,
    eye: [19, -5],
    cloak: "22 -125, 34 -115, 40 -95, 50 -36!, 8 -32, -40 -38!, -34 -92, -26 -116, -8 -126",
    shade: "40 -95, 50 -36!, 8 -32, 14 -58, 30 -88",
    shadeBack: "-34 -92, -40 -38!, 0 -33, -6 -58, -22 -88",
    near: "8 -42!, 24 -42!, 22 -12, 34 -9, 38 0!, 6 0!",
    far: "-30 -42!, -14 -42!, -20 -12, -10 -9, -7 0!, -36 0!",
    armN: [16, -112, -2, -96, -26, -82],
    armF: [-20, -112, -6, -94, 6, -80],
    tool: [-2.45, "nearArm"],
    // The bow across the body from the hand behind, its front tip down at the hem.
    grips: {
      ...CARRIED,
      bow: { turn: 2.25, after: "farHand" },
      pot: { ...POT_HUNG, dx: 2, dy: 54 },
      // The sling trailed from the hand behind, as the blade is, its pouch out past the cloak's
      // back edge.
      sling: { turn: -2.1, after: "nearArm" },
    },
  }),
  // The walk is one step in four drawings, the body tipped 10 degrees and the blade carried low
  // and forward. Both legs are ink, so the next step uses the same four.
  walkContact: pose({
    head: [26, -157],
    tilt: 0.12,
    cloak: "34 -121, 44 -109, 46 -89, 52 -34!, 4 -31, -50 -42!, -30 -96, -15 -121, 5 -127",
    shade: "46 -89, 52 -34!, 4 -31, 14 -56, 36 -84",
    shadeBack: "-30 -96, -50 -42!, -6 -33, -8 -60, -20 -90",
    near: "10 -40!, 28 -40!, 54 -12, 64 -8, 68 0!, 38 0!",
    far: "-24 -42!, -4 -42!, -22 -14, -14 -6, -14 0!, -44 -8!",
    armN: [32, -107, 40, -90, 48, -76],
    armF: [-10, -115, -30, -98, -46, -84],
    tool: [2.3, "nearArm"],
    grips: CARRIED,
  }),
  walkDown: pose({
    head: [26, -151],
    tilt: 0.12,
    cloak: "34 -115, 44 -103, 46 -83, 50 -26!, 4 -25, -52 -36!, -30 -90, -15 -115, 5 -121",
    shade: "46 -83, 50 -26!, 4 -25, 14 -50, 36 -78",
    shadeBack: "-30 -90, -52 -36!, -6 -27, -8 -54, -20 -84",
    near: "8 -34!, 26 -34!, 40 -12, 52 -8, 56 0!, 24 0!",
    far: "-22 -36!, -4 -36!, -24 -22, -16 -14, -16 -8!, -46 -16!",
    armN: [32, -101, 40, -84, 48, -70],
    armF: [-10, -109, -28, -92, -42, -78],
    tool: [2.3, "nearArm"],
    grips: CARRIED,
  }),
  walkPassing: pose({
    head: [26, -159],
    tilt: 0.12,
    cloak: "34 -123, 44 -111, 46 -91, 48 -34!, 4 -33, -46 -46!, -28 -100, -15 -123, 5 -129",
    shade: "46 -91, 48 -34!, 4 -33, 14 -58, 36 -86",
    shadeBack: "-28 -100, -46 -46!, -6 -35, -8 -62, -18 -92",
    near: "0 -42!, 18 -42!, 18 -12, 30 -9, 34 0!, 2 0!",
    far: "-14 -42!, 4 -42!, 4 -26, 16 -24, 20 -12!, -14 -10!",
    armN: [32, -109, 42, -92, 50, -78],
    armF: [-10, -117, -20, -98, -26, -80],
    tool: [2.3, "nearArm"],
    grips: CARRIED,
  }),
  walkUp: pose({
    head: [26, -163],
    tilt: 0.12,
    cloak: "34 -127, 44 -115, 46 -95, 50 -38!, 4 -37, -52 -50!, -30 -104, -15 -127, 5 -133",
    shade: "46 -95, 50 -38!, 4 -37, 14 -62, 36 -90",
    shadeBack: "-30 -104, -52 -50!, -6 -39, -8 -66, -20 -96",
    near: "-6 -46!, 12 -46!, -8 -14, 0 -6, 4 0!, -28 -8!",
    far: "-2 -46!, 16 -46!, 38 -22, 48 -20, 52 -12!, 22 -8!",
    armN: [32, -113, 42, -96, 48, -82],
    armF: [-10, -121, -26, -104, -38, -90],
    tool: [2.3, "nearArm"],
    grips: CARRIED,
  }),
  coil: pose({
    mood: "set",
    head: [-4, -150],
    tilt: -0.22,
    cloak: "10 -116, 24 -108, 34 -88, 52 -34!, 6 -28, -50 -32!, -46 -80, -34 -108, -20 -118",
    shade: "34 -88, 52 -34!, 6 -28, 14 -54, 26 -82",
    shadeBack: "-46 -80, -50 -32!, -8 -29, -14 -54, -32 -78",
    near: "12 -38!, 28 -38!, 46 -12, 58 -9, 62 0!, 32 0!",
    far: "-38 -38!, -22 -38!, -34 -12, -24 -9, -20 0!, -52 0!",
    armN: [-14, -98, -48, -112, -62, -152],
    armF: [-24, -104, 16, -98, 50, -104],
    tool: [-0.75, "farHand"],
  }),
  contact: pose({
    mood: "set",
    head: [34, -146],
    tilt: 0.3,
    cloak: "46 -112, 56 -98, 58 -76, 54 -34!, 8 -36, -66 -54!, -34 -88, -2 -114, 18 -122",
    shade: "58 -76, 54 -34!, 8 -36, 18 -58, 40 -76",
    shadeBack: "-34 -88, -66 -54!, -12 -40, -14 -62, -30 -84",
    near: "16 -40!, 32 -40!, 62 -14, 74 -10, 78 0!, 48 0!",
    far: "-16 -42!, 0 -42!, -36 -10, -28 -5, -26 0!, -58 -2!",
    armN: [42, -104, 66, -92, 90, -80],
    armF: [-2, -108, -14, -92, -22, -78],
    tool: [1.85, "nearArm"],
  }),
  // After the blow: thrown on past it, the arm out low, the back foot off the ground.
  follow: pose({
    mood: "set",
    head: [70, -122],
    tilt: 0.55,
    cloak: "64 -92, 72 -76, 68 -56, 50 -24!, 6 -28, -54 -52!, -18 -86, 18 -106, 48 -104",
    shade: "68 -56, 50 -24!, 6 -28, 22 -46, 54 -58",
    shadeBack: "-18 -86, -54 -52!, -10 -37, -6 -58, -12 -80",
    near: "18 -34!, 36 -34!, 60 -12, 72 -9, 76 0!, 44 0!",
    far: "-8 -47!, 2 -34!, -34 -14, -36 -10, -38 -4!, -52 -24!",
    armN: [54, -90, 76, -74, 90, -62],
    armF: [20, -98, -10, -88, -40, -76],
    tool: [2.25, "nearArm"],
  }),
  // Knees bent and the blade held up across the front, ready to take a blow.
  guard: pose({
    mood: "set",
    head: [2, -150],
    tilt: -0.08,
    cloak: "16 -116, 28 -106, 34 -86, 48 -30!, 4 -26, -48 -30!, -40 -82, -30 -106, -12 -117",
    shade: "34 -86, 48 -30!, 4 -26, 10 -52, 26 -80",
    shadeBack: "-40 -82, -48 -30!, -4 -27, -10 -52, -28 -80",
    near: "10 -34!, 26 -34!, 44 -12, 56 -9, 60 0!, 30 0!",
    far: "-36 -34!, -20 -34!, -38 -12, -28 -9, -24 0!, -56 0!",
    armN: [18, -102, 40, -96, 54, -106],
    armF: [-20, -102, 0, -96, 30, -104],
    tool: [0.9, "nearArm"],
  }),
  // Struck: the spine bent back, the head thrown back, the arms flung and one foot off the ground.
  hit: pose({
    mood: "hurt",
    head: [-30, -150],
    tilt: -0.5,
    eye: [18, -10],
    cloak: "-12 -120, 2 -112, 8 -94, 30 -36!, -8 -30, -50 -42!, -54 -88, -48 -112, -30 -122",
    shade: "8 -94, 30 -36!, -8 -30, -4 -58, 2 -88",
    shadeBack: "-54 -88, -50 -42!, -14 -31, -22 -56, -44 -86",
    near: "-2 -40!, 16 -40!, 34 -24, 46 -24, 52 -16!, 22 -10!",
    far: "-34 -40!, -18 -40!, -26 -12, -16 -9, -12 0!, -42 0!",
    armN: [-2, -112, 22, -108, 44, -118],
    armF: [-34, -110, -58, -118, -76, -108],
    tool: [2.7, "nearArm"],
  }),
  // Bent over to pick something up: both hands at the ground ahead, the blade laid along it.
  stoop: pose({
    head: [58, -106],
    tilt: 0.45,
    eye: [18, 8],
    cloak: "62 -66, 64 -50, 54 -34, 28 -20!, -4 -30, -38 -42!, -30 -82, 8 -102, 40 -90",
    shade: "64 -50, 54 -34, 28 -20!, 14 -30, 40 -48",
    shadeBack: "-30 -82, -38 -42!, -6 -31, -2 -52, -12 -76",
    near: "10 -32!, 28 -32!, 40 -12, 52 -9, 56 0!, 24 0!",
    far: "-28 -36!, -10 -36!, -18 -12, -8 -9, -4 0!, -32 0!",
    armN: [30, -84, 46, -54, 62, -26],
    armF: [44, -78, 73, -50, 95, -18],
    tool: [1.72, "nearArm"],
    // Each tool laid on the ground ahead of the hands: the bow on its side, the sling's cord along
    // the ground, the pot standing clear of the face.
    grips: {
      bow: { x: 104, y: -12, turn: -Math.PI / 2, after: "farHand" },
      pot: { x: 176, y: 4, turn: 0, after: "nearHand" },
      sling: { turn: 1.79, after: "nearArm" },
    },
    shadow: [-32, 92, ...FALL],
  }),
  // Down: laid on its back on the ground, head to the back, the blade dropped beside it.
  down: pose({
    mood: "hurt",
    head: [-76, -36],
    tilt: -1.45,
    eye: [2, -20],
    cloak: "-42 -58, -26 -64, 4 -60, 62 -48!, 66 -6, 10 -2, -44 -6!, -54 -28, -50 -48",
    shade: "4 -60, 62 -48!, 66 -6, 40 -18, 14 -40",
    shadeBack: "-50 -48, -54 -28, -44 -6!, 4 -10, -20 -36",
    near: "60 -6!, 60 -22!, 90 -22, 93 -34, 102 -38!, 102 -6!",
    far: "54 -18!, 54 -34!, 84 -34, 87 -44, 96 -47!, 96 -18!",
    armN: [-26, -50, 0, -42, 20, -16],
    armF: [-28, -40, -8, -36, 12, -34],
    tool: [1.65, "nearHand"],
    // The sling dropped by the hand along the ground, the bow on its side behind the legs and
    // past the feet, and the pot standing past the feet.
    grips: {
      bow: { x: 126, y: -12, turn: -Math.PI / 2, after: "" },
      pot: { x: 132, y: 4, turn: 0, after: "nearHand" },
      sling: { turn: 1.64, after: "nearHand" },
    },
    // Under the whole length of the body, falling a quarter of its height lying down.
    shadow: [-114, 102, 16, 12],
  }),
  // The bow drawn: side on, the bow at arm's length in the far hand, the string at the cheek.
  draw: pose({
    mood: "set",
    head: [2, -160],
    tilt: 0,
    cloak: "18 -126, 30 -116, 36 -96, 48 -38!, 6 -32, -44 -37!, -38 -92, -30 -117, -12 -127",
    shade: "36 -96, 48 -38!, 6 -32, 12 -58, 26 -90",
    shadeBack: "-38 -92, -44 -37!, -4 -33, -10 -58, -26 -88",
    near: "12 -42!, 28 -42!, 42 -12, 54 -9, 58 0!, 26 0!",
    far: "-30 -42!, -14 -42!, -28 -12, -18 -9, -14 0!, -46 0!",
    armN: [14, -110, 26, -96, 36, -120],
    armF: [-20, -114, 40, -122, 90, -124],
    tool: [0.3, "nearArm"],
    grips: { bow: { x: 92, y: -124, turn: 0.02, after: "farHand", drawing: "drawn" } },
  }),
  // The arrow gone: the bow arm held, the string hand flung back past the head.
  loose: pose({
    mood: "set",
    head: [0, -160],
    tilt: -0.04,
    cloak: "18 -126, 30 -116, 36 -96, 48 -38!, 6 -32, -44 -37!, -38 -92, -30 -117, -12 -127",
    shade: "36 -96, 48 -38!, 6 -32, 12 -58, 26 -90",
    shadeBack: "-38 -92, -44 -37!, -4 -33, -10 -58, -26 -88",
    near: "12 -42!, 28 -42!, 42 -12, 54 -9, 58 0!, 26 0!",
    far: "-30 -42!, -14 -42!, -28 -12, -18 -9, -14 0!, -46 0!",
    armN: [20, -110, -18, -112, -54, -122],
    armF: [-20, -114, 40, -122, 90, -124],
    tool: [0.3, "nearArm"],
    grips: { bow: { x: 92, y: -124, turn: 0.02, after: "farHand" } },
  }),
  // The throw wound up: leaning back, the thrown thing behind the head, the far arm forward.
  wind: pose({
    mood: "set",
    head: [-14, -156],
    tilt: -0.2,
    cloak: "2 -124, 16 -118, 26 -100, 48 -44!, 8 -32, -40 -30!, -46 -84, -44 -110, -28 -122",
    shade: "26 -100, 48 -44!, 8 -32, 10 -60, 18 -92",
    shadeBack: "-46 -84, -40 -30!, 0 -33, -10 -56, -32 -82",
    near: "14 -40!, 30 -40!, 46 -12, 58 -9, 62 0!, 30 0!",
    far: "-32 -40!, -16 -40!, -30 -12, -20 -9, -16 0!, -48 0!",
    armN: [0, -104, -34, -106, -66, -116],
    armF: [-26, -108, 10, -110, 42, -116],
    tool: [-1.2, "nearArm"],
    grips: {
      pot: { turn: -0.95, after: "nearArm" },
      sling: { turn: -1.1, after: "nearArm", drawing: "whirl" },
    },
  }),
  // Thrown: the body over the front leg, the throwing arm out ahead, the far arm swung back.
  throw: pose({
    mood: "set",
    head: [44, -140],
    tilt: 0.36,
    cloak: "52 -106, 60 -92, 60 -70, 52 -30!, 6 -32, -60 -48!, -28 -88, 4 -112, 28 -116",
    shade: "60 -70, 52 -30!, 6 -32, 18 -54, 44 -72",
    shadeBack: "-28 -88, -60 -48!, -10 -35, -10 -60, -22 -84",
    near: "16 -38!, 32 -38!, 58 -12, 70 -9, 74 0!, 44 0!",
    far: "-18 -40!, 0 -40!, -36 -10, -28 -5, -26 0!, -60 -4!",
    armN: [44, -100, 72, -112, 98, -128],
    armF: [0, -104, -26, -92, -48, -80],
    tool: [0.9, "nearArm"],
    grips: {
      pot: { turn: 0.9, after: "eye" },
      sling: { turn: 1.1, after: "eye", drawing: "whirl" },
    },
  }),
};
checkKind("citizen", CITIZEN);

/** The four hats on the head's middle, for a head 78 across: pointed, cap, brimmed, cowl. */
export const HATS: readonly (readonly Shape[])[] = [
  [
    shape(
      "crown",
      "fill",
      "hat",
      "-30 -26!, 28 -32!, 18 -62, 2 -88, -26 -110, -44 -120!, -40 -108!, -22 -84, -30 -52",
    ),
    shape("band", "fill", "hatShade", "-31 -26!, 29 -32!, 20 -53!, -30 -50!", { glaze: true }),
    shape(
      "brim",
      "fill",
      "hat",
      "-54 -32!, -36 -38, 2 -40, 40 -38, 58 -30!, 58 -20!, 40 -18, 2 -16, -36 -18, -54 -22!",
    ),
  ],
  [
    shape("cap", "fill", "hat", "-42 -12!, 44 -14!, 42 -42, 14 -60, -24 -54, -42 -32"),
    shape("peak", "fill", "hatShade", "30 -22!, 74 -16!, 70 -6!, 30 -8!"),
    shape("bob", "fill", "hatShade", "c 6 -64 10 10"),
  ],
  [
    shape(
      "hatBrim",
      "fill",
      "hat",
      "-64 -34!, -44 -41, 2 -43, 48 -41, 68 -32!, 68 -22!, 48 -19, 2 -17, -44 -19, -64 -24!",
    ),
    shape("crown", "fill", "hat", "-30 -32!, 34 -34!, 34 -70, 24 -82!, -22 -78!, -32 -66"),
    shape("band", "fill", "hatShade", "-31 -34!, 34 -36!, 34 -48!, -31 -46!", { glaze: true }),
  ],
  [
    shape(
      "cowl",
      "fill",
      "hat",
      "-24 40!, -46 12, -54 -22, -76 -44!, -42 -48, -8 -54, 28 -46, 46 -22!, 22 -30, 2 -34, -16 -24, -22 2, -12 38!",
    ),
    shape(
      "fold",
      "fill",
      "hatShade",
      "-24 40!, -46 12, -54 -22, -76 -44!, -58 -47!, -46 -30, -36 -4, -34 22!, -16 32!, -12 38!",
      { glaze: true },
    ),
  ],
];

const toolPose = (shapes: Shape[]): Pose => ({ shapes, anchors: {} });
/** A form line on the kit, drawn from the deck size up. */
const kit = (name: string, src: string): Shape =>
  shape(name, "form", "ink", src, { from: DECK_PX });
/** The bindings either side of the bow's grip, the same on each of its drawings. */
const WRAPS = [kit("wrapUp", "8 -17, 19 -16"), kit("wrapDown", "8 17, 19 16")];

/**
 * Each tool's drawings, grip at the origin, pointing up. A pose's grip picks the drawing. From the
 * deck size each has form lines: the blade's fuller, the bow's bindings, the pot's hoop and the
 * sling pouch's seam.
 */
export const TOOLS: Readonly<Record<ToolName, Readonly<Record<string, Pose>>>> = {
  blade: {
    held: toolPose([
      shape("blade", "fill", "steel", "-7 -10!, 7 -10!, 7 -78, 0 -94!, -7 -78"),
      kit("fuller", "0 -20, 0 -74"),
      shape("guard", "spot", "ink", "-17 -4!, 17 -4!, 17 -14!, -17 -14!"),
      shape("grip", "spot", "ink", "-5 14!, 5 14!, 5 -6!, -5 -6!"),
    ]),
  },
  bow: {
    held: toolPose([
      shape("bow", "fill", "wood", "-6 -70!, 10 -60, 20 0, 10 60, -6 70!, 0 56, 8 0, 0 -56"),
      shape("string", "form", "ink", "-3 -68, -10 0, -3 68"),
      shape("grip", "spot", "ink", "6 -10!, 18 -10!, 18 10!, 6 10!"),
      ...WRAPS,
    ]),
    // Carried across the front: the held bow with its own line, so the limb over the cloak shows.
    carried: toolPose([
      shape("bow", "fill", "wood", "-6 -70!, 10 -60, 20 0, 10 60, -6 70!, 0 56, 8 0, 0 -56", {
        line: true,
      }),
      shape("string", "form", "ink", "-3 -68, -10 0, -3 68"),
      shape("grip", "spot", "ink", "6 -10!, 18 -10!, 18 10!, 6 10!"),
      ...WRAPS,
    ]),
    // The string drawn back 58 units and the limbs bent harder.
    drawn: toolPose([
      shape("bow", "fill", "wood", "-12 -64!, 8 -56, 20 0, 8 56, -12 64!, -2 52, 8 0, -2 -52"),
      shape("string", "form", "ink", "-9 -62, -58 0, -9 62"),
      shape("grip", "spot", "ink", "6 -10!, 18 -10!, 18 10!, 6 10!"),
      ...WRAPS,
    ]),
  },
  pot: {
    held: toolPose([
      shape("pot", "fill", "iron", "c 0 -26 22 12"),
      kit("hoop", "-20 -22, 0 -15, 20 -22"),
      shape("lip", "spot", "ink", "-12 -50!, 12 -50!, 10 -42!, -10 -42!"),
      shape("flame", "fill", "flame", "-6 -50!, 6 -50!, 10 -62, 0 -80!, -8 -62"),
    ]),
  },
  sling: {
    held: toolPose([
      shape("cord", "form", "ink", "0 0, -6 -30, -2 -56"),
      shape("pouch", "fill", "leather", "c -2 -62 12 10"),
      kit("seam", "-11 -64, -2 -59, 7 -64"),
    ]),
    // Carried: the cord gathered in the hand and the pouch hanging just under it.
    carried: toolPose([
      shape("cord", "form", "ink", "0 0, 3 -9, 0 -17"),
      shape("pouch", "fill", "leather", "c 0 -28 12 10"),
      kit("seam", "-9 -30, 0 -25, 9 -30"),
    ]),
    // Whirled: the cord pulled straight by the stone.
    whirl: toolPose([
      shape("cord", "form", "ink", "0 0, -2 -40, 0 -78"),
      shape("pouch", "fill", "leather", "c 0 -88 13 10"),
      kit("seam", "-10 -90, 0 -85, 10 -90"),
    ]),
  },
};
for (const [name, drawings] of Object.entries(TOOLS)) checkKind(name, drawings);

/**
 * The arrow on the drawn bow, in the bow's units: from the string drawn back to the string hand,
 * past the grip, with its head. The loosed bow has none.
 */
export const ARROW: readonly Shape[] = [
  shape("shaft", "fill", "wood", "-58 -5!, 34 -5!, 34 5!, -58 5!", { line: true }),
  shape("head", "fill", "steel", "30 -12!, 56 0!, 30 12!"),
];

/** A part of the deck size: drawn from DECK_PX up. */
const deck = (name: string, role: "form" | "fill", slot: string, src: string): Shape =>
  shape(
    name,
    role,
    slot,
    src,
    role === "fill" ? { from: DECK_PX, glaze: true } : { from: DECK_PX },
  );

/**
 * The face from the deck size, on the `face` anchor at the eye, facing right: a brow over the eye
 * and a mouth below it. Calm on the idle drawings and the walk, set on a blow or a shot, hurt when
 * struck or down.
 */
export const EXPRESSIONS: Readonly<Record<"calm" | "set" | "hurt", Pose>> = {
  calm: toolPose([
    deck("brow", "form", "ink", "-7 -10, 8 -11"),
    deck("mouth", "form", "ink", "-1 19, 5 21, 11 18"),
  ]),
  set: toolPose([
    deck("brow", "form", "ink", "-7 -13, 8 -8"),
    deck("mouth", "form", "ink", "-1 20, 5 20, 11 19"),
  ]),
  hurt: toolPose([
    deck("brow", "form", "ink", "-7 -8, 8 -13"),
    deck("mouth", "form", "ink", "0 22, 5 18, 10 22"),
  ]),
};
checkKind("expression", EXPRESSIONS);

/**
 * The mark on the cloak from the deck size, by id as the pen's figure has it: a diamond, a disc,
 * a cross and a chevron, laid in the hat's colour a step darker.
 */
export const MARKS: readonly (readonly Shape[])[] = [
  [deck("mark", "fill", "mark", "0 -11!, 8 0!, 0 11!, -8 0!")],
  [deck("mark", "fill", "mark", "c 0 0 8 10")],
  [
    deck(
      "mark",
      "fill",
      "mark",
      "-3 -10!, 3 -10!, 3 -3!, 10 -3!, 10 3!, 3 3!, 3 10!, -3 10!, -3 3!, -10 3!, -10 -3!, -3 -3!",
    ),
  ],
  [deck("mark", "fill", "mark", "-10 3!, 0 -8!, 10 3!, 10 10!, 0 -1!, -10 10!")],
];

/** The colours a citizen's slots take, from its cloak and hat. */
export function citizenPalette(cloak: number, hood: number): Record<string, number> {
  return {
    cloak,
    cloakShade: shade(cloak, 0.22),
    farSleeve: shade(cloak, 0.38),
    skin: 0xf6e7cc,
    hat: hood,
    hatShade: shade(hood, 0.3),
    steel: 0xdedad0,
    wood: 0x9c7048,
    iron: 0x6a5e54,
    flame: 0xe8a23a,
    leather: 0x8a6a4a,
    shadow: 0x4a4038,
    mark: shade(hood, 0.35),
    ink: INK,
  };
}

/**
 * A citizen's shapes in a pose, with its hat (0 to 3), its tool if it holds one, and its mark (0
 * to 3). The face and the mark are drawn from the deck size only.
 */
export function citizenShapes(
  name: CitizenPose,
  hat: number,
  tool: ToolName | null,
  mark = 0,
): Shape[] {
  const p = CITIZEN[name];
  const mood = p.anchors.face?.drawing as keyof typeof EXPRESSIONS | undefined;
  // The face first, so the hat laid after the same shape covers it.
  const parts: Record<string, readonly Shape[] | undefined> = {
    face: EXPRESSIONS[mood ?? "calm"].shapes,
    head: HATS[hat % 4],
    mark: MARKS[mark % 4],
  };
  const anchors: Record<string, Anchor | undefined> = {
    face: p.anchors.face,
    head: p.anchors.head,
    mark: p.anchors.mark,
  };
  if (tool) {
    const a = tool === "blade" ? p.anchors.hand : p.anchors[tool];
    const drawings = TOOLS[tool];
    const held = (drawings[a?.drawing ?? "held"] ?? drawings.held)?.shapes ?? [];
    parts.hand = tool === "bow" && a?.drawing === "drawn" ? [...held, ...ARROW] : held;
    anchors.hand = a;
  }
  return assemble(p, parts, anchors);
}

/** How deep the collar aboard shows under the chin: 4 px on a head 9 px across. */
export const COLLAR_DEEP = (4 / 9) * 78;

/**
 * A citizen aboard, seen over the rail: its head and hat alone over a collar in the cloak's
 * colour, the bottom of the head at the origin, drawn at the scale of a whole citizen.
 */
export const ABOARD: Pose = {
  shapes: [
    shape(
      "collar",
      "fill",
      "cloak",
      `-28 -24, 28 -24, 46 -4, 50 ${COLLAR_DEEP}!, -50 ${COLLAR_DEEP}!, -46 -4`,
    ),
    shape("head", "fill", "skin", "c 0 -39 39 14", { line: true }),
    shape("eye", "spot", "ink", "c 20 -38 6.5 8 8"),
  ],
  anchors: { head: { x: 0, y: -39, turn: 0, after: "head" } },
};

/** Who a citizen is, as far as its drawing goes. */
export interface CitizenLook {
  readonly id: number;
  readonly cloak: number;
  readonly hood: number;
  readonly hat: number;
}

/**
 * A citizen from the sheet, feet at (x, y), `px` from the feet to the top of the head on screen,
 * facing right for 1 and left for -1.
 */
export function drawSheetCitizen(
  d: Draw,
  who: CitizenLook,
  name: CitizenPose,
  tool: ToolName | null,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
): void {
  const look: Look = { palette: citizenPalette(who.cloak, who.hood), black, washes: true };
  drawPose(
    d,
    citizenShapes(name, who.hat, tool, who.id % 4),
    x,
    y,
    px,
    CITIZEN_TALL,
    face,
    seedOf(who.id, name),
    look,
  );
}

/**
 * A citizen aboard: head, hat and collar, the bottom of the head at (x, y) and the collar below
 * it, for a citizen `px` tall. A head 9 px across is `px` = 200 × 9 / 78, about 23.
 */
export function drawAboard(
  d: Draw,
  who: CitizenLook,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
): void {
  const look: Look = { palette: citizenPalette(who.cloak, who.hood), black, washes: true };
  const shapes = assemble(ABOARD, { head: HATS[who.hat % 4] });
  drawPose(d, shapes, x, y, px, CITIZEN_TALL, face, seedOf(who.id, "aboard"), look);
}
