// How the citizen's sheet drawings are built (#612): each drawing is put
// together from a few joints (the hips, the lean, the two feet and the two
// hands) and comes out as the fixed list of shapes model.ts draws. Knees and
// elbows come from the bone lengths, so no pose can stretch a limb, and every
// pose of a coat has the same shapes with the same point counts.
//
// Sheet units: feet at the origin, facing right, 240 from the feet to the top
// of the head. The head is 53 tall, the shoulders are at 180 and the crotch at
// 110, four and a half heads (docs/art.md, section 5).

import { type Role, type Shape, type ShapeMore, SMALL } from "./model.ts";

export type P = readonly [number, number];

/** A head: the measure everything on the citizen is given in. */
export const HEAD = 53;
export const CITIZEN_TALL = 240;
/** The crotch and the shoulder line, up from the feet, standing. */
export const CROTCH = 110;
export const SHOULDERS = 180;
/** From the crotch up to the shoulder line, standing. */
const TORSO = SHOULDERS - CROTCH;
/** From the shoulder line to the head's middle. */
const NECK = CITIZEN_TALL - HEAD / 2 - SHOULDERS;
/** The hip joints, up from the crotch and out each side of it. */
const HIP_UP = 6;
const HIP_OUT = 13;
export const THIGH = 55;
export const SHIN = 52;
/** The ankle's height off the sole. */
export const ANKLE = 12;
/** A boot's length from the ankle to the toe. */
const BOOT_LEN = 28;
/** The shoulder joints, down from the shoulder line. */
const SHOULDER_DOWN = 6;
export const UPPER = 52;
/**
 * How deep the cape's shade runs up from its hem: 7 px at landing size, so that on the long
 * capes its top edge is behind the surcoat's hem and never crosses a leg at a slant.
 */
const SHADE_DEEP = 40;
/** The band of the second colour along a hem: 2 px at landing size and a little over. */
export const HEM_BAND = 14;
export const FORE = 45;
/** A fist's half-width. */
export const FIST = 10;
/** How far in from the far shoulder joint the far arm's top starts. */
const FAR_IN = 12;
/** How far the cape's back edge stands behind the far arm: 3 px at landing size. */
const CAPE_CLEAR = 18;

export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
export const lerpP = (a: P, b: P, t: number): P => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const hyp = (a: P): number => Math.hypot(a[0], a[1]) || 1e-6;
export const unit = (a: P): P => mul(a, 1 / hyp(a));
/** A right angle clockwise on screen: up becomes forward. */
export const cw = (a: P): P => [-a[1], a[0]];
/** The way "up" points after a turn: 0 up, a quarter turn forward. */
export const dirOf = (turn: number): P => [Math.sin(turn), -Math.cos(turn)];
/** The turn whose "up" points along `a`. */
export const turnOf = (a: P): number => Math.atan2(a[0], -a[1]);

/** A point on a path and whether it is a sharp corner. */
export type Q = readonly [number, number, boolean?];

/** The point `x, y` keeping the corner flag of `q`. */
export const moved = (q: Q, x: number, y: number): Q => (q[2] ? [x, y, true] : [x, y]);

export function S(
  name: string,
  role: Role,
  slot: string,
  pts: readonly (Q | P)[],
  more: ShapeMore = {},
): Shape {
  const flat: number[] = [];
  const corners: boolean[] = [];
  for (const p of pts) {
    flat.push(Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10);
    corners.push((p as Q)[2] === true);
  }
  return { name, role, slot, pts: flat, corners, ...more };
}

/** Points given with "up" as their axis, turned by `turn` and moved to `at`. */
export function place(local: readonly Q[], at: P, turn: number): Q[] {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return local.map(([x, y, k]) => [at[0] + x * c - y * s, at[1] + x * s + y * c, k] as Q);
}

/** An ellipse of `n` points from its top, turned by `turn`. */
export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 12, turn = 0): Q[] {
  const out: Q[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    out.push([Math.cos(a) * rx, Math.sin(a) * ry]);
  }
  return place(out, [cx, cy], turn);
}

/** Two bones from `a` toward `t`: the joint between them, and where the end gets to. */
export function ik(a: P, t: P, l1: number, l2: number, bend: 1 | -1): [P, P] {
  const d0 = sub(t, a);
  const u = unit(d0);
  const d = Math.min(hyp(d0), l1 + l2 - 0.01);
  const end = add(a, mul(u, d));
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return [add(add(a, mul(u, x)), mul(cw(u), h * bend)), end];
}

/**
 * A limb from `a` through the joint `b` to `c`, tapering `wa` to `wb` to `wc` across, with a swell
 * a third of the way down each bone on the side `swell` names (1 the side `cw` points to, the
 * back of a leg; -1 the other). Twelve points, the first a cap over `a`.
 */
export function limb(a: P, b: P, c: P, wa: number, wb: number, wc: number, swell: 1 | -1): Q[] {
  const u1 = unit(sub(b, a));
  const u2 = unit(sub(c, b));
  const n1 = cw(u1);
  const n2 = cw(u2);
  const both = add(n1, n2);
  // Across the joint along the bend's bisector, so it keeps its width however far it folds.
  const m = hyp(both) < 0.2 ? n1 : unit(both);
  const up1 = lerpP(a, b, 0.36);
  const up2 = lerpP(b, c, 0.3);
  const w1 = (wa + wb) / 2;
  const w2 = (wb + wc) / 2;
  const at = (k: 1 | -1): [Q, Q, Q, Q, Q] => {
    const s1 = k === swell ? 0.6 : 0.5;
    const s2 = k === swell ? 0.58 : 0.5;
    return [
      [...add(a, mul(n1, (k * wa) / 2))] as Q,
      [...add(up1, mul(n1, k * w1 * s1))] as Q,
      [...add(b, mul(m, (k * wb) / 2))] as Q,
      [...add(up2, mul(n2, k * w2 * s2))] as Q,
      [...add(c, mul(n2, (k * wc) / 2))] as Q,
    ];
  };
  const one = at(1);
  const other = at(-1).reverse();
  return [
    [...sub(a, mul(u1, wa * 0.42))] as Q,
    ...one,
    [...add(c, mul(u2, wc * 0.3))] as Q,
    ...other,
  ];
}

/**
 * A boot on the ankle `e`, its shin coming down from `k`, its sole `toe` radians off level (toe
 * down for more): a cuff wider than the shin `cuff` up the shin, the instep, a toe and a heel.
 * Nine points.
 */
export function boot(k: P, e: P, toe: number, w: number, cuff: number, len: number): Q[] {
  const s = unit(sub(e, k));
  const n = cw(s);
  const f: P = [Math.cos(toe), Math.sin(toe)];
  const down: P = [-f[1], f[0]];
  const top = sub(e, mul(s, cuff));
  const sole = add(e, mul(down, ANKLE));
  return [
    [...add(top, mul(n, w * 0.62)), true] as Q,
    [...sub(top, mul(n, w * 0.62)), true] as Q,
    [...sub(add(e, mul(s, -cuff * 0.35)), mul(n, w * 0.45))] as Q,
    [...add(add(e, mul(f, len * 0.42)), mul(down, -ANKLE * 0.15))] as Q,
    [...add(add(sole, mul(f, len - 3)), mul(down, -ANKLE * 0.55))] as Q,
    [...add(sole, mul(f, len)), true] as Q,
    [...add(sole, mul(f, -len * 0.42)), true] as Q,
    [...add(add(sole, mul(f, -len * 0.46)), mul(down, -ANKLE * 0.7))] as Q,
    [...add(add(e, mul(n, w * 0.5)), mul(s, -cuff * 0.3))] as Q,
  ];
}

/** A fist round `at`, its knuckles toward `along`: a rounded block of eight points. */
export function fist(at: P, along: P, r = FIST): Q[] {
  const a = unit(along);
  const n = cw(a);
  const pts: Q[] = [];
  const box: P[] = [
    [0.95, -0.55],
    [1.05, 0.15],
    [0.75, 0.8],
    [0, 1],
    [-0.8, 0.85],
    [-1, 0.05],
    [-0.75, -0.8],
    [0.1, -1],
  ];
  for (const [x, y] of box) pts.push([...add(at, add(mul(a, x * r), mul(n, y * r * 0.95)))] as Q);
  return pts;
}

// ---------------------------------------------------------------- the frame

/** A foot: where its ankle is, and its sole's turn off level, toe down for more. */
export type Foot = readonly [x: number, y: number, toe: number];

export interface Joints {
  readonly hip: P;
  readonly up: P;
  readonly fwd: P;
  readonly lean: number;
  /** The middle of the shoulder line. */
  readonly sC: P;
  readonly head: P;
  readonly tilt: number;
  readonly hipN: P;
  readonly hipF: P;
  readonly kneeN: P;
  readonly kneeF: P;
  readonly ankleN: P;
  readonly ankleF: P;
  readonly toeN: number;
  readonly toeF: number;
  readonly shN: P;
  readonly shF: P;
  readonly elN: P;
  readonly elF: P;
  readonly handN: P;
  readonly handF: P;
}

/**
 * Joints from the hips, the lean, the feet and where each hand reaches for, the shoulder joints
 * `shoulderOut` each side of the shoulder line's middle.
 */
export function joints(
  hip: P,
  lean: number,
  tilt: number,
  footN: Foot,
  footF: Foot,
  handN: P,
  handF: P,
  shoulderOut: number,
): Joints {
  const up = dirOf(lean);
  const fwd = cw(up);
  const sC = add(hip, mul(up, TORSO));
  const head = add(sC, mul(dirOf(lean + tilt), NECK));
  const hipN = add(add(hip, mul(up, HIP_UP)), mul(fwd, HIP_OUT));
  const hipF = add(add(hip, mul(up, HIP_UP)), mul(fwd, -HIP_OUT));
  const [kneeN, ankleN] = ik(hipN, [footN[0], footN[1]], THIGH, SHIN, -1);
  const [kneeF, ankleF] = ik(hipF, [footF[0], footF[1]], THIGH, SHIN, -1);
  const shN = add(add(sC, mul(fwd, shoulderOut)), mul(up, -SHOULDER_DOWN));
  const shF = add(add(sC, mul(fwd, -shoulderOut)), mul(up, -SHOULDER_DOWN));
  const [elN, hN] = ik(shN, handN, UPPER, FORE, 1);
  const [elF, hF] = ik(shF, handF, UPPER, FORE, 1);
  return {
    hip,
    up,
    fwd,
    lean,
    sC,
    head,
    tilt: lean + tilt,
    hipN,
    hipF,
    kneeN,
    kneeF,
    ankleN,
    ankleF,
    toeN: footN[2],
    toeF: footF[2],
    shN,
    shF,
    elN,
    elF,
    handN: hN,
    handF: hF,
  };
}

/** A point given in the body's frame: `x` forward and `y` down from `from`, turned with the lean. */
export const inBody = (j: Joints, from: P, x: number, y: number): P =>
  add(add(from, mul(j.fwd, x)), mul(j.up, -y));

// ---------------------------------------------------------------- the body by its coat

/** The four bodies by the coat worn: none, under item level 20, 20 to 44, 45 and over. */
export type Coat = 0 | 1 | 2 | 3;
export const COATS: readonly Coat[] = [0, 1, 2, 3];

/** The head's width, the measure of the shoulders. */
export const HEAD_W = 50;

interface CoatCut {
  /** Shoulder joint to shoulder joint, in head widths. */
  readonly shoulder: number;
  /**
   * The tunic's or surcoat's hem between the legs, down from the crotch, and its back panel's hem
   * behind the rear leg. A split surcoat is open at the front from the belt, so the lead leg
   * shows to mid-thigh.
   */
  readonly hem: number;
  readonly hemBack: number;
  readonly split: boolean;
  /** The cape's hem off the ground, and how far it reaches back of the shoulders. */
  readonly capeHem: number;
  readonly capeBack: number;
  /** Arm widths at the shoulder, the elbow and the wrist; the same for legs at hip, knee, ankle. */
  readonly arm: readonly [number, number, number];
  readonly leg: readonly [number, number, number];
  readonly armSlot: string;
  readonly farArmSlot: string;
  readonly legSlot: string;
  readonly farLegSlot: string;
  readonly handSlot: string;
  readonly cuffSlot: string;
  readonly bootSlot: string;
  /** The boot's cuff up the shin. */
  readonly bootCuff: number;
  /** The shoulder plates' size, 0 for none, and whether the far one is worn too. */
  readonly pauldron: number;
  readonly farPauldron: boolean;
  readonly pauldronSlot: string;
}

export const CUTS: Readonly<Record<Coat, CoatCut>> = {
  // A tunic, a belt, wrapped forearms and soft boots, a cape to the hip.
  0: {
    shoulder: 1.6,
    hem: 22,
    hemBack: 22,
    split: false,
    capeHem: 90,
    capeBack: 46,
    arm: [27, 21, 17],
    leg: [30, 25, 18],
    armSlot: "cloak",
    farArmSlot: "cloakDeep",
    legSlot: "cloakDeep",
    farLegSlot: "cloakDarker",
    handSlot: "skin",
    cuffSlot: "wrap",
    bootSlot: "leather",
    bootCuff: 14,
    pauldron: 0,
    farPauldron: false,
    pauldronSlot: "leather",
  },
  // A padded jack, one leather shoulder and bracers, a cape to the knee.
  1: {
    shoulder: 1.7,
    hem: 24,
    hemBack: 34,
    split: false,
    capeHem: 58,
    capeBack: 52,
    arm: [29, 22, 18],
    leg: [30, 25, 18],
    armSlot: "cloak",
    farArmSlot: "cloakDeep",
    legSlot: "cloakDeep",
    farLegSlot: "cloakDarker",
    handSlot: "skin",
    cuffSlot: "leather",
    bootSlot: "leather",
    bootCuff: 28,
    pauldron: 20,
    farPauldron: false,
    pauldronSlot: "leather",
  },
  // Mail under a surcoat, steel shoulders and greaves. The sleeves and hose are the arming
  // coat's, in the chatter's colour.
  2: {
    shoulder: 1.8,
    hem: 24,
    hemBack: 52,
    split: true,
    capeHem: 36,
    capeBack: 54,
    arm: [29, 22, 18],
    leg: [31, 25, 18],
    armSlot: "cloakDeep",
    farArmSlot: "cloakDarker",
    legSlot: "cloakDeep",
    farLegSlot: "cloakDarker",
    handSlot: "leather",
    cuffSlot: "leather",
    bootSlot: "leather",
    bootCuff: 30,
    pauldron: 16,
    farPauldron: true,
    pauldronSlot: "steel",
  },
  // Plate with layered shoulders two head widths across, tassets, gauntlets and greaves under the
  // surcoat, the shoulders edged in brass and brass vambraces, and a cape to the ankle hung
  // behind the rear leg. Sleeves and hose in the chatter's colour show between the plates.
  3: {
    shoulder: 2,
    hem: 24,
    hemBack: 62,
    split: true,
    capeHem: 8,
    capeBack: 84,
    arm: [31, 23, 19],
    leg: [32, 26, 19],
    armSlot: "cloakDeep",
    farArmSlot: "cloakDarker",
    legSlot: "cloakDeep",
    farLegSlot: "cloakDarker",
    handSlot: "steel",
    cuffSlot: "brass",
    bootSlot: "leather",
    bootCuff: 32,
    pauldron: 27,
    farPauldron: true,
    pauldronSlot: "steel",
  },
};

/** What a frame gives the body besides its joints. */
export interface BodyFrame {
  readonly j: Joints;
  /** How far the cape's hem trails back, 0 hanging. */
  readonly sweep: number;
  /** The shadow's ends along the ground and how far it falls, where not the feet's. */
  readonly shadow?: readonly [number, number, number, number] | undefined;
  /** Lying down: the cape and tunic are laid along the body instead of hanging. */
  readonly lying?: boolean | undefined;
}

/** How far a standing citizen's shadow falls: a quarter of its height, to the lower right. */
const FALL: P = [52, 20];

function shadowPts(x0: number, x1: number, dx: number, dy: number): Q[] {
  return [
    [x0 - 2, -2],
    [x1, -3],
    [x1 + dx, dy - 2],
    [x0 + dx, dy],
  ];
}

/** The pauldron on the shoulder `at`, its arm going to `elbow`: a plate over the shoulder's cap. */
function pauldron(j: Joints, at: P, elbow: P, r: number, flip: 1 | -1): Q[] {
  const u = unit(sub(elbow, at));
  // It rides with the upper arm, half way between the arm and the body's lean.
  const turn = 0.55 * turnOf(mul(u, -1)) + 0.45 * j.lean + flip * 0.2;
  // A low, broad plate: its top stays under the chin line however big it is.
  const c = add(at, mul(j.up, -r * 0.2));
  return place(
    [
      [-r * 1.0, r * 0.66, true],
      [-r * 1.04, -r * 0.06],
      [-r * 0.6, -r * 0.36],
      [r * 0.1, -r * 0.44],
      [r * 0.8, -r * 0.26],
      [r * 1.06, r * 0.3],
      [r * 0.96, r * 0.74, true],
      [0, r * 0.48],
    ],
    c,
    turn,
  );
}

/** A leg's middle at the height `y` (up is negative), along its hip, knee and ankle. */
function legAt(h: P, k: P, a: P, y: number): number {
  const seg = (p: P, q: P): number | null => {
    if (y < Math.min(p[1], q[1]) || y > Math.max(p[1], q[1])) return null;
    return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1e-6);
  };
  return seg(h, k) ?? seg(k, a) ?? (y < h[1] ? h[0] : a[0]);
}

/** Just behind the rear leg at the height `y`: the further back of the two legs' back edges. */
function rearOf(j: Joints, cut: CoatCut, y: number): number {
  const n = legAt(j.hipN, j.kneeN, j.ankleN, y);
  const f = legAt(j.hipF, j.kneeF, j.ankleF, y);
  return Math.min(n, f) - cut.leg[0] / 2 - 6;
}

/**
 * The body in one frame and coat, back to front: shadow, cape, the far arm and leg, the near leg,
 * what hangs under the tunic, the tunic or surcoat, the belt, the head, the near arm, its plates
 * and cuff, the near hand. The headgear, the weapon and the shield are parts on its anchors.
 */
export function bodyShapes(f: BodyFrame, coat: Coat): Shape[] {
  const { j } = f;
  const cut = CUTS[coat];
  const out: Shape[] = [];
  const [aw0, aw1, aw2] = cut.arm;
  const [lw0, lw1, lw2] = cut.leg;

  // The shadow, under the feet for each facing.
  const xs = [j.ankleN[0], j.ankleF[0]];
  const [gx0, gx1, fx, fy] = f.shadow ?? [Math.min(...xs) - 24, Math.max(...xs) + 30, ...FALL];
  out.push(S("shadow", "shadow", "shadow", shadowPts(gx0, gx1, fx, fy), { face: 1 }));
  out.push(S("shadowBack", "shadow", "shadow", shadowPts(gx0, gx1, -fx, fy), { face: -1 }));

  // The cape, hung from the shoulders behind everything, its hem trailing back.
  // Its top is behind the neck, under the tunic's collar.
  const capeTop = inBody(j, j.sC, -4, 6);
  const shF = j.shF;
  let cape: P[];
  if (!f.lying) {
    // Hanging: its hem level on the ground's measure whatever the lean, trailing as it sweeps.
    // Its front edge falls behind the back and then behind the rear leg, so it never fills the
    // daylight between the legs.
    const back = shF[0] - cut.capeBack - f.sweep * 46;
    const hemY = -cut.capeHem;
    const lift = f.sweep * 26;
    const midY = (capeTop[1] + hemY) / 2;
    const front = Math.min(j.hip[0] - 24, rearOf(j, cut, midY));
    const frontHem = Math.min(j.hip[0] - 20, rearOf(j, cut, hemY));
    // Its back edge stands clear of the far arm, so what shows of it behind the arm is a band
    // and never a sliver: past the arm's back at the shoulder and round the elbow.
    const shoulderBack = inBody(j, shF, -Math.max(20, aw0 / 2 + CAPE_CLEAR), 10);
    const elbowBack = Math.min(j.elF[0], shF[0]) - aw1 / 2 - CAPE_CLEAR;
    cape = [
      inBody(j, j.sC, 8, -2),
      [front, midY],
      [frontHem, hemY],
      [frontHem * 0.45 + back * 0.55, hemY + 4 - lift * 0.4],
      [back * 0.8 + frontHem * 0.2, hemY - 3 - lift * 0.75],
      [back, hemY - lift],
      [Math.min(back * 0.82 + shF[0] * 0.18, elbowBack), midY - lift * 0.4],
      shoulderBack,
      capeTop,
    ];
  } else {
    // Lying: the same cape laid along the body toward its feet, under it, flat on the ground.
    const deep = CROTCH - cut.capeHem;
    const B = (x: number, y: number): P => inBody(j, j.hip, x, y);
    const back = (-cut.shoulder * HEAD_W) / 2 - cut.capeBack * 0.6;
    cape = [
      inBody(j, j.sC, 8, -2),
      B(10, -30),
      B(16, deep),
      B(-4, deep + 4),
      B(back * 0.6, deep - 3),
      B(back, deep),
      B(back, -30),
      inBody(j, shF, -10, 6),
      capeTop,
    ].map(([x, y]): P => [x, Math.min(-2, y)]);
  }
  const c = (i: number): P => cape[i] as P;
  out.push(
    S("cape", "fill", "cloak", [
      c(0),
      c(1),
      [...c(2), true],
      c(3),
      c(4),
      [...c(5), true],
      c(6),
      c(7),
      c(8),
    ]),
  );
  // The cape's shade: a band up from the whole hem, 8 px deep at landing size, square to the
  // hem's chord. The legs cross a band across the cape square, and it ends at the hem's two
  // corners, so what shows of it between and behind the legs is never a sliver. One drawing a
  // facing, so its hatching leans the same way on screen after the turn.
  const along = unit(sub(c(5), c(2)));
  const toTop = sub(capeTop, c(2));
  const n: P =
    along[1] * toTop[0] - along[0] * toTop[1] > 0 ? [along[1], -along[0]] : [-along[1], along[0]];
  const up = (p: P): P => add(p, mul(n, SHADE_DEEP));
  // Its ends run up the cape's own edges, so it stays inside the cape.
  const upEdge = (a: P, b: P): Q => [...add(a, mul(unit(sub(b, a)), SHADE_DEEP)), true];
  const band: Q[] = [
    [...c(2), true],
    c(3),
    c(4),
    [...c(5), true],
    upEdge(c(5), c(6)),
    up(c(4)),
    up(c(3)),
    upEdge(c(2), c(1)),
  ];
  out.push(S("capeShade", "fill", "cloakShade", band, { face: 1, glaze: true, hatch: true }));
  out.push(S("capeShadeBack", "fill", "cloakShade", band, { face: -1, glaze: true, hatch: true }));
  // A band of the second colour along the hem, so a cape in a dull colour still reads as dyed.
  const upBand = (p: P): P => add(p, mul(n, HEM_BAND));
  const upBandEdge = (a: P, b: P): Q => [...add(a, mul(unit(sub(b, a)), HEM_BAND)), true];
  out.push(
    S(
      "capeHem",
      "fill",
      "crest",
      [
        [...c(2), true],
        c(3),
        c(4),
        [...c(5), true],
        upBandEdge(c(5), c(6)),
        upBand(c(4)),
        upBand(c(3)),
        upBandEdge(c(2), c(1)),
      ],
      { glaze: true },
    ),
  );

  // The far arm: behind the body, its hand now (a weapon held in both hands gets a second fist).
  const wristOf = (h: P, e: P): P => sub(h, mul(unit(sub(h, e)), FIST * 0.7));
  const wF = wristOf(j.handF, j.elF);
  // Its top starts inside the tunic's far shoulder, so no sliver of it shows between the tunic
  // and the cape.
  const topF = add(j.shF, mul(unit(sub(j.sC, j.shF)), FAR_IN));
  out.push(S("farArm", "fill", cut.farArmSlot, limb(topF, j.elF, wF, aw0, aw1, aw2, -1)));
  out.push(S("farCuff", "fill", cut.cuffSlot, cuffPts(j.elF, wF, aw1, aw2)));
  out.push(S("farHand", "fill", cut.handSlot, fist(j.handF, sub(j.handF, j.elF))));

  // The legs and boots, far then near.
  const legs = (side: "far" | "near"): void => {
    const near = side === "near";
    const h = near ? j.hipN : j.hipF;
    const k = near ? j.kneeN : j.kneeF;
    const a = near ? j.ankleN : j.ankleF;
    const toe = near ? j.toeN : j.toeF;
    out.push(
      S(
        `${side}Leg`,
        "fill",
        near ? cut.legSlot : cut.farLegSlot,
        limb(h, k, a, lw0, lw1, lw2, 1),
        {
          line: near,
        },
      ),
    );
    if (coat >= 2)
      // A greave over the shin, from under the knee to the boot. The far one is in shadow and
      // mostly behind the near leg: drawn from 60 px.
      out.push(
        S(
          `${side}Greave`,
          "fill",
          near ? "steel" : "steelDeep",
          cuffPts(k, a, lw1 * 1.05, lw2 * 1.12, 0.12, 0.98),
          near ? { line: true } : { from: SMALL },
        ),
      );
    out.push(
      S(
        `${side}Boot`,
        "fill",
        near ? cut.bootSlot : `${cut.bootSlot}Deep`,
        // A tipped boot's heel or toe presses flat on the ground rather than going under it.
        boot(k, a, toe, lw2, cut.bootCuff, BOOT_LEN).map((q) => moved(q, q[0], Math.min(q[1], 0))),
        {
          line: true,
        },
      ),
    );
  };
  legs("far");
  legs("near");

  // Under the tunic: the mail's hem, or the tassets over the near thigh.
  const T = (x: number, y: number, corner = false): Q =>
    corner ? [...inBody(j, j.hip, x, y), true] : inBody(j, j.hip, x, y);
  const { hem, hemBack } = cut;
  if (coat === 2)
    // Mail, shown where the surcoat opens over the lead thigh; open hatching from 100 px.
    out.push(
      S("mailHem", "fill", "steel", [T(24, -4), T(27, 17), T(10, 21), T(-6, 19), T(-22, -4)], {
        hatch: "open",
      }),
    );
  if (coat === 3)
    out.push(
      S(
        "tassets",
        "fill",
        "steel",
        [T(14, -6), T(33, 4, true), T(34, 30, true), T(21, 34, true), T(9, 26)],
        { line: true },
      ),
    );

  // The tunic, or the surcoat over the armour: a V from broad shoulders and a deep chest to a
  // narrow waist, and a short skirt that leaves daylight between the legs. The surcoat is open
  // at the front from the belt, and its back panel hangs long behind the rear leg.
  const so = (cut.shoulder * HEAD_W) / 2;
  const hemLine: Q[] = cut.split
    ? [
        T(26, 13, true),
        T(4, hem),
        T(-5, hem + 2, true),
        T(-22, hemBack, true),
        T(-40, hemBack - 6, true),
      ]
    : [T(30 + hem * 0.2, hem, true), T(-2, hem + 3), T(-31 - (hemBack - hem) * 0.4, hemBack, true)];
  const frontCorner = hemLine[0] as Q;
  const tunic: Q[] = [
    T(-12, -78),
    T(10, -75),
    T(so - 10, -69),
    T(so - 7, -52),
    T(so * 0.6, -33),
    T(19, -14),
    T(cut.split ? 24 : 26, 3),
    ...hemLine,
    T(-27, 3),
    T(-19, -14),
    T(-so * 0.6, -33),
    T(-(so - 7), -52),
    T(-(so - 10), -69),
  ];
  out.push(S("tunic", "fill", "cloak", tunic, { line: true }));
  out.push(
    S(
      "tunicShade",
      "fill",
      "cloakShade",
      [
        T(so * 0.6, -33),
        T(19, -14),
        T(cut.split ? 24 : 26, 3),
        frontCorner,
        T(cut.split ? 12 : 8, cut.split ? 19 : hem + 2, true),
        T(10, -2),
        T(8, -20),
      ],
      { face: 1, glaze: true, hatch: true },
    ),
  );
  const backCorner = hemLine[hemLine.length - 1] as Q;
  out.push(
    S(
      "tunicShadeBack",
      "fill",
      "cloakShade",
      [
        T(-so * 0.6, -33),
        T(-19, -14),
        T(-27, 3),
        backCorner,
        T(-12, cut.split ? hemBack - 10 : hemBack + 2, true),
        T(-11, -2),
        T(-9, -22),
      ],
      { face: -1, glaze: true, hatch: true },
    ),
  );
  // A band of the second colour along the hem, 2 px deep at landing size. Its ends run up the
  // skirt's own edges, so it stays inside the skirt.
  const upSkirt = (a: Q, b: Q): Q => {
    const u = unit(sub([b[0], b[1]], [a[0], a[1]]));
    return [a[0] + u[0] * HEM_BAND, a[1] + u[1] * HEM_BAND, true];
  };
  const raised = hemLine.map((q, i): Q => {
    if (i === 0) return upSkirt(q, T(cut.split ? 24 : 26, 3));
    if (i === hemLine.length - 1) return upSkirt(q, T(-27, 3));
    return moved(q, ...inBody(j, [q[0], q[1]], 0, -HEM_BAND));
  });
  out.push(S("tunicHem", "fill", "crest", [...hemLine, ...raised.reverse()], { glaze: true }));
  if (coat >= 2)
    // The surcoat's pattern from the siege's size: a band of the second colour down its front.
    out.push(
      S(
        "pattern",
        "fill",
        "crest",
        [T(4, -66, true), T(14, -66, true), T(17, 4, true), T(5, 6, true)],
        {
          glaze: true,
          from: 54,
        },
      ),
    );
  out.push(
    S(
      "belt",
      "fill",
      "leather",
      [T(21, -9, true), T(23.5, 2, true), T(-23.5, 2, true), T(-21, -9, true)],
      { line: true },
    ),
  );
  if (cut.farPauldron)
    // Over the surcoat's back shoulder, which would otherwise show as a sliver between this
    // plate, the head and the near one at landing size.
    out.push(
      S("farPauldron", "fill", cut.pauldronSlot, pauldron(j, j.shF, j.elF, cut.pauldron, -1), {
        line: true,
      }),
    );

  // The head, and its eye.
  out.push(S("head", "fill", "skin", headPts(j.head, j.tilt), { line: true }));
  out.push(
    S("eye", "spot", "ink", ellipse(...add(j.head, rot(EYE_AT, j.tilt)), ...EYE_R, 8, j.tilt)),
  );

  // The near arm, its plates and cuff, then (after the weapon, laid on the anchor) the near hand.
  const wN = wristOf(j.handN, j.elN);
  out.push(
    S("nearArm", "fill", cut.armSlot, limb(j.shN, j.elN, wN, aw0, aw1, aw2, -1), { line: true }),
  );
  if (cut.pauldron > 0) {
    if (coat === 3)
      out.push(
        S(
          "nearLame",
          "fill",
          "steel",
          pauldron(j, add(j.shN, mul(unit(sub(j.elN, j.shN)), 15)), j.elN, cut.pauldron * 0.86, 1),
          {
            line: true,
          },
        ),
      );
    out.push(
      S("nearPauldron", "fill", cut.pauldronSlot, pauldron(j, j.shN, j.elN, cut.pauldron, 1), {
        line: true,
      }),
    );
    if (coat === 3)
      out.push(
        S("pauldronTrim", "fill", "brass", trimPts(j, j.shN, j.elN, cut.pauldron), { glaze: true }),
      );
  }
  out.push(S("nearCuff", "fill", cut.cuffSlot, cuffPts(j.elN, wN, aw1, aw2), { line: true }));
  out.push(S("nearHand", "fill", cut.handSlot, fist(j.handN, sub(j.handN, j.elN)), { line: true }));
  return out;
}

const rot = (p: P, t: number): P => [
  p[0] * Math.cos(t) - p[1] * Math.sin(t),
  p[0] * Math.sin(t) + p[1] * Math.cos(t),
];

/**
 * The eye's middle from the head's, under the brow at the face's front edge, so that at landing
 * size it sits on the line there and the face behind it shows as one patch of paper.
 */
export const EYE_AT: P = [18.5, -1.5];
/** The eye's half width and half height: a sixth of the face tall. */
export const EYE_R: P = [3.4, 4.3];

/**
 * The head in three-quarter view, facing right, 53 tall and 50 across: the skull, a brow over
 * the eye, a nose, the mouth, a chin and the jaw, and the back of the neck down to the collar.
 */
export const HEAD_PTS: readonly Q[] = [
  [1, -26.5],
  [13, -23.5],
  [20, -15],
  [22.5, -7, true],
  [20.5, -3],
  [24, 2],
  [27, 7.5, true],
  [21.5, 10],
  [22, 14],
  [21, 19],
  [15.5, 24, true],
  [6, 25.5],
  [-6, 26.5],
  [-16, 24],
  [-22, 10],
  [-23, -6],
  [-16, -21],
];

function headPts(c: P, tilt: number): Q[] {
  return place(HEAD_PTS, c, tilt);
}

/** A band round a limb from `t0` to `t1` of the way from `a` to `b`: a cuff, a bracer, a greave. */
function cuffPts(a: P, b: P, wa: number, wb: number, t0 = 0.5, t1 = 1.02): Q[] {
  const u = unit(sub(b, a));
  const n = cw(u);
  const p0 = lerpP(a, b, t0);
  const p1 = lerpP(a, b, t1);
  const w0 = (wa + (wb - wa) * t0) * 0.56;
  const w1 = wb * 0.68;
  return [
    [...add(p0, mul(n, w0)), true] as Q,
    [...add(p1, mul(n, w1)), true] as Q,
    [...add(p1, mul(u, 2))] as Q,
    [...sub(p1, mul(n, w1)), true] as Q,
    [...sub(p0, mul(n, w0)), true] as Q,
  ];
}

/** The brass edge along a plate pauldron's lower rim, toward the elbow. */
function trimPts(j: Joints, at: P, elbow: P, r: number): Q[] {
  const all = pauldron(j, at, elbow, r, 1);
  const pick = (i: number): P => [(all[i] as Q)[0], (all[i] as Q)[1]];
  const mid = mul(
    all.reduce<P>((s, q) => add(s, [q[0], q[1]]), [0, 0]),
    1 / all.length,
  );
  const inward = (i: number): P => lerpP(pick(i), mid, 0.24);
  return [
    [...pick(0), true],
    pick(7),
    [...pick(6), true],
    [...inward(6), true],
    inward(7),
    [...inward(0), true],
  ];
}
