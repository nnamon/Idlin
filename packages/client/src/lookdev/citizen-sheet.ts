// The citizen's model sheet (#612, to the art director's pick on #594). An
// armed fighter in its chatter's colours, 4.5 heads tall: feet at the origin,
// facing right, 240 units to the top of the head (citizen-rig.ts has the
// measures). What it wears is what it has earned, in three parts that
// change on their own (docs/art.md, section 5):
//
// - the head is the citizen's level: bare with a bandana, an iron helm, a
//   helm trimmed in brass, on the `head` anchor, with one of four crests;
// - the body and cape are the coat: four bodies, each its own kind with the
//   same shapes and point counts in every pose;
// - the weapon is its base, three drawings for each of the four families, in
//   the near hand on the `hand` anchor. The blade's shield is on `shield`, a
//   bow's quiver on `back`, and a weapon held in both hands puts a second fist
//   on `grip`.
//
// The idle and walk drawings are drawn for each family's carry. The blows,
// the shots, hit, stoop and down are on the new body with the blade's
// drawings for every family until #613 draws each family's own.

import { HAUL_SLOTS } from "@idlin/sim";
import {
  add,
  bodyShapes,
  CITIZEN_TALL,
  COATS,
  type Coat,
  CROTCH,
  CUTS,
  cw,
  dirOf,
  EYE_AT,
  EYE_R,
  ellipse,
  type Foot,
  fist,
  HEAD,
  HEAD_PTS,
  HEAD_W,
  inBody,
  type Joints,
  joints,
  moved,
  mul,
  type P,
  type Q,
  S,
  SHOULDERS,
  sub,
  turnOf,
} from "./citizen-rig.ts";
import { type Draw, INK, shade } from "./draw.ts";
import {
  type Anchor,
  assemble,
  checkKind,
  drawPose,
  type Look,
  type Pose,
  type Shape,
  SMALL,
  seedOf,
  shape,
} from "./model.ts";

export { CITIZEN_TALL, COATS, type Coat, HEAD };

/** The four weapon families the simulation issues (packages/sim/src/weapons.ts). */
export const FAMILIES = ["blade", "maul", "spear", "bow"] as const;
export type Family = (typeof FAMILIES)[number];
/** A step of the head or of the weapon: 0, 1 or 2. */
export type Step = 0 | 1 | 2;

/** What a citizen is drawn wearing and holding: one step of each part. */
export interface Kit {
  /** The weapon's family, or null for empty hands. */
  readonly family: Family | null;
  /** The head by the citizen's level. */
  readonly head: Step;
  /** The body and cape by the coat. */
  readonly coat: Coat;
  /** The weapon by its base. */
  readonly base: Step;
}

/**
 * The steps a citizen is drawn at from its level, its coat's item level (null with no coat) and
 * its weapon's item level (docs/art.md, section 5; slice.md 3.1).
 */
export function stepsOf(
  level: number,
  coatLevel: number | null | undefined,
  weaponLevel: number,
): Pick<Kit, "head" | "coat" | "base"> {
  const head: Step = level >= 45 ? 2 : level >= 15 ? 1 : 0;
  // A coat slot that is missing in any form (null, undefined, NaN) draws no coat.
  const none = coatLevel == null || Number.isNaN(coatLevel);
  const coat: Coat = none ? 0 : coatLevel >= 45 ? 3 : coatLevel >= 20 ? 2 : 1;
  const base: Step = weaponLevel >= 45 ? 2 : weaponLevel >= 20 ? 1 : 0;
  return { head, coat, base };
}

/**
 * The citizens of slice.md section 6: level, coat item level and weapon item level at hour 1, 10
 * and 100. The hour-1 citizen has its first den's blade and no coat.
 */
export const HOURS = {
  1: { level: 6, coat: null, weapon: 12 },
  10: { level: 23, coat: 25, weapon: 25 },
  100: { level: 58, coat: 60, weapon: 60 },
} as const;
export type Hour = keyof typeof HOURS;

/** The kit of the hour-1, hour-10 or hour-100 citizen, with a weapon of `family`. */
export function kitAt(hour: Hour, family: Family | null): Kit {
  const h = HOURS[hour];
  return { family, ...stepsOf(h.level, h.coat, h.weapon) };
}

// ---------------------------------------------------------------- poses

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
  "take",
] as const;
export type CitizenPose = (typeof CITIZEN_POSES)[number];

/** The idle and walk drawings, drawn for each family's carry. The rest take explicit hands. */
export const CARRYING: readonly CitizenPose[] = [
  "stand",
  "shift",
  "rest",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
];

/** Where a family's hands and weapon go, in the body's frame from the shoulder line's middle. */
interface Carry {
  /** The near hand: forward and down from the shoulders' middle. */
  readonly n: P;
  /** The far hand, where it is not on the weapon. */
  readonly f: P;
  /** The weapon's turn in the near hand, on top of the body's lean times `follows`. */
  readonly turn: number;
  readonly follows: number;
  /** Two-handed: the far hand this far down the haft from the near one. */
  readonly both?: number;
}

/** How each family carries its weapon standing ready and walking (docs/art.md, 5). */
const CARRY: Readonly<Record<Family, Carry>> = {
  // Point up and forward with the hilt at the chest, over the shield held low and forward on the
  // far arm, so the blade and the shield are two shapes in black.
  blade: { n: [64, 24], f: [30, 70], turn: 0.6, follows: 1 },
  // At port: both hands on the haft across the chest, the head up and forward of the lead
  // shoulder.
  maul: { n: [42, 34], f: [0, 0], turn: 0.98, follows: 1, both: 80 },
  // Upright in the near hand, the butt on the ground, the far arm down.
  spear: { n: [58, 44], f: [-10, 84], turn: 0.02, follows: 1 },
  // Upright in the lead hand with an arrow nocked, the string hand at the nock.
  bow: { n: [67, 45], f: [0, 0], turn: 0, follows: 1 },
};

/** What a pose moves a carry by: the near hand, the far hand and the weapon's turn. */
type Nudge = readonly [dn: P, df: P, turn: number];

interface Frame {
  readonly hip: P;
  readonly lean: number;
  readonly tilt?: number;
  readonly footN: Foot;
  readonly footF: Foot;
  /** The cape's sweep back, 0 hanging. */
  readonly sweep: number;
  /** For a carrying drawing, how it moves the family's carry. */
  readonly nudge?: Nudge;
  /** For the others: the hands, absolutely, and the weapon's turn. */
  readonly hands?: readonly [handN: P, handF: P, turn: number];
  readonly mood?: "set" | "hurt";
  readonly shadow?: readonly [number, number, number, number];
  readonly lying?: boolean;
}

/** The walk tips the body 10 degrees. */
const WALK = (10 * Math.PI) / 180;

const FRAMES: Readonly<Record<CitizenPose, Frame>> = {
  // Upright, knees all but straight, feet a head apart with the lead foot forward.
  stand: { hip: [0, -108], lean: 0, footN: [33, -12, 0], footF: [-27, -12, 0], sweep: 0 },
  // The weight on the back leg, the weapon tipped back a little and still up.
  shift: {
    hip: [-6, -107],
    lean: -0.04,
    tilt: -0.06,
    footN: [24, -12, 0],
    footF: [-20, -12, 0],
    sweep: 0.05,
    nudge: [[3, 0], [-2, 2], -0.04],
  },
  // Looking about, the head up.
  rest: {
    hip: [2, -108],
    lean: 0.02,
    tilt: -0.16,
    footN: [20, -12, 0],
    footF: [-24, -12, 0],
    sweep: 0,
    nudge: [[2, 7], [2, -2], 0.1],
  },
  // One step in four drawings, the body tipped 10 degrees, both legs in full below the hem. On
  // contact the feet are 8 px apart at 40 px.
  walkContact: {
    hip: [6, -102],
    lean: WALK,
    footN: [52, -12, -0.25],
    footF: [-38, -15, 0.35],
    sweep: 0.35,
    nudge: [[0, 0], [0, 0], 0],
  },
  walkDown: {
    hip: [6, -97],
    lean: WALK,
    footN: [26, -12, 0],
    footF: [-24, -22, 0.6],
    sweep: 0.42,
    nudge: [[0, 3], [-2, 2], 0],
  },
  walkPassing: {
    hip: [6, -106],
    lean: WALK,
    footN: [12, -12, 0],
    footF: [8, -36, 0.5],
    sweep: 0.3,
    nudge: [[0, -1], [6, 0], 0],
  },
  walkUp: {
    hip: [8, -109],
    lean: WALK,
    footN: [-8, -14, 0.25],
    footF: [40, -18, -0.1],
    sweep: 0.36,
    nudge: [[0, -3], [4, -2], 0],
  },
  coil: {
    hip: [-6, -100],
    lean: -0.25,
    tilt: 0.08,
    footN: [40, -12, 0],
    footF: [-40, -12, 0],
    sweep: 0.15,
    hands: [[-36, -214], [34, -150], -0.85],
    mood: "set",
  },
  contact: {
    hip: [16, -96],
    lean: 0.42,
    tilt: -0.1,
    footN: [66, -12, 0],
    footF: [-46, -14, 0.3],
    sweep: 0.5,
    hands: [[96, -132], [-18, -122], 1.6],
    mood: "set",
  },
  follow: {
    hip: [28, -92],
    lean: 0.6,
    tilt: -0.2,
    footN: [70, -12, 0],
    footF: [-44, -32, 0.6],
    sweep: 0.6,
    hands: [[100, -76], [-26, -132], 2.3],
    mood: "set",
  },
  guard: {
    hip: [0, -101],
    lean: -0.05,
    footN: [38, -12, 0],
    footF: [-36, -12, 0],
    sweep: 0.05,
    hands: [[46, -150], [28, -138], 0.95],
    mood: "set",
  },
  hit: {
    hip: [-18, -104],
    lean: -0.42,
    tilt: -0.3,
    footN: [30, -30, -0.3],
    footF: [-30, -12, 0],
    sweep: 0.2,
    hands: [[40, -186], [-86, -176], 2.6],
    mood: "hurt",
  },
  stoop: {
    hip: [-8, -84],
    lean: 1.0,
    tilt: -0.15,
    footN: [30, -12, 0],
    footF: [-30, -12, 0],
    sweep: 0.1,
    hands: [[70, -30], [94, -24], 1.72],
    shadow: [-50, 120, 52, 20],
  },
  down: {
    hip: [10, -22],
    lean: -1.52,
    tilt: -0.1,
    footN: [112, -14, -1.45],
    footF: [104, -24, -1.4],
    sweep: 0,
    hands: [[-28, -18], [-56, -26], 1.6],
    mood: "hurt",
    shadow: [-140, 132, 36, 12],
    lying: true,
  },
  draw: {
    hip: [0, -106],
    lean: -0.02,
    footN: [40, -12, 0],
    footF: [-30, -12, 0],
    sweep: 0.05,
    hands: [[100, -176], [18, -188], 0],
    mood: "set",
  },
  loose: {
    hip: [0, -106],
    lean: -0.04,
    footN: [40, -12, 0],
    footF: [-30, -12, 0],
    sweep: 0.08,
    hands: [[100, -176], [-50, -204], 0],
    mood: "set",
  },
  // A pickup (docs/art.md, section 10, Loot, rule 7): bent a little at the waist toward the drop
  // with the back straight and the head up, so it does not read as `stoop`; the near arm out and
  // down to the drop, the weapon held low in the far hand.
  take: {
    hip: [6, -98],
    lean: 0.5,
    tilt: -0.45,
    footN: [56, -12, 0],
    footF: [-34, -14, 0.3],
    sweep: 0.3,
    hands: [[104, -44], [-6, -84], 2.4],
  },
};

/** On `take` the weapon is in the far hand, and the near hand is the one that reaches. */
const REACHES: ReadonlySet<CitizenPose> = new Set(["take"]);

/** The bow's drawing for each pose: drawn with an arrow on `draw`, loosed on `loose`. */
const bowDrawing = (p: CitizenPose): "ready" | "drawn" | "loosed" =>
  p === "draw" ? "drawn" : p === "loose" ? "loosed" : "ready";

/** The nock, where the string hand holds the arrow, in the bow's units for each drawing. */
const NOCK: Readonly<Record<"ready" | "drawn" | "loosed", P>> = {
  ready: [-24, -2],
  drawn: [-82, -2],
  loosed: [-12, 0],
};

interface Placed {
  readonly j: Joints;
  readonly turn: number;
  /** Where the far fist goes on a weapon held in both hands or on the bow's string. */
  readonly grip: P | null;
}

/** The joints of a frame for a family, the weapon's turn and the far fist's place. */
function placeFrame(name: CitizenPose, family: Family | null, coat: Coat): Placed {
  const f = FRAMES[name];
  const fam = family ?? "blade";
  const c = CARRY[fam];
  const up = dirOf(f.lean);
  const fwd = cw(up);
  // The frames are given for a crotch at 108; it is at 110.
  const hip: P = [f.hip[0], f.hip[1] - (CROTCH - 108)];
  const sC = add(hip, mul(up, SHOULDERS - CROTCH));
  const body = (x: number, y: number): P => add(add(sC, mul(fwd, x)), mul(up, -y));
  let handN: P;
  let handF: P;
  let turn: number;
  let grip: P | null = null;
  if (f.hands) {
    [handN, handF, turn] = f.hands;
    if (family === "bow" && (name === "draw" || name === "loose"))
      grip = name === "draw" ? handF : null;
  } else {
    const [dn, df, dt] = f.nudge ?? [[0, 0], [0, 0], 0];
    handN = body(c.n[0] + dn[0], c.n[1] + dn[1]);
    turn = c.turn + c.follows * f.lean + dt;
    if (family && c.both) {
      handF = sub(handN, mul(dirOf(turn), c.both));
      grip = handF;
    } else if (family === "bow") {
      const [kx, ky] = NOCK.ready;
      handF = add(handN, [
        kx * Math.cos(turn) - ky * Math.sin(turn),
        kx * Math.sin(turn) + ky * Math.cos(turn),
      ]);
      grip = handF;
    } else handF = body(c.f[0] + df[0], c.f[1] + df[1]);
  }
  const shoulderOut = (CUTS[coat].shoulder * HEAD_W) / 2;
  const j = joints(hip, f.lean, f.tilt ?? 0, f.footN, f.footF, handN, handF, shoulderOut);
  // The hands as the arms reach them.
  if (grip) grip = j.handF;
  return { j, turn, grip };
}

/** Where the mark sits on the surcoat's chest, in the body's frame from the hips. */
const MARK_AT: P = [10, -44];
/** Where the quiver hangs on the back, from the shoulder line's middle. */
const QUIVER_AT: P = [-16, 34];

/** Where the haul bundle hangs, between the shoulder blades, from the shoulder line's middle. */
const PACK_AT: P = [-38, 34];

/** One pose of a body: its shapes, and its anchors for the parts. */
function makePose(name: CitizenPose, family: Family | null, coat: Coat): Pose {
  const f = FRAMES[name];
  const { j, turn, grip } = placeFrame(name, family, coat);
  const shapes = bodyShapes({ j, sweep: f.sweep, shadow: f.shadow, lying: f.lying }, coat);
  const eye = add(j.head, rotate(EYE_AT, j.tilt));
  const handTurn = turnOf(sub(j.handF, j.elF));
  const reach = REACHES.has(name);
  const anchors: Record<string, Anchor> = {
    head: { x: j.head[0], y: j.head[1], turn: j.tilt, after: "eye" },
    face: { x: eye[0], y: eye[1], turn: j.tilt, after: "head", drawing: f.mood ?? "calm" },
    // Reaching, the weapon is in the far hand, over the body and under the near arm, and `grip`
    // marks the near hand, where a pole picked up is held.
    hand: reach
      ? { x: j.handF[0], y: j.handF[1], turn, after: "eye" }
      : { x: j.handN[0], y: j.handN[1], turn, after: "nearCuff" },
    grip: {
      x: (reach ? j.handN : (grip ?? j.handF))[0],
      y: (reach ? j.handN : (grip ?? j.handF))[1],
      turn: handTurn,
      after: "nearCuff",
      drawing: grip && !reach ? "held" : "free",
    },
    // On the far arm across the chest: over the body and under the near arm and the blade, which
    // is held forward of it.
    shield: { x: j.handF[0], y: j.handF[1], turn: f.lean * 0.6, after: "eye" },
    mark: { ...at(inBody(j, j.hip, MARK_AT[0], MARK_AT[1])), turn: f.lean, after: "belt" },
    back: {
      ...at(inBody(j, j.sC, QUIVER_AT[0], QUIVER_AT[1])),
      turn: f.lean - 0.4,
      after: "capeShadeBack",
    },
    // Over the tunic's back and under the far shoulder, the head and the near arm, so the bundle
    // stands out of the back's line.
    pack: { ...at(inBody(j, j.sC, PACK_AT[0], PACK_AT[1])), turn: f.lean, after: "tunicHem" },
  };
  return { shapes, anchors };
}

const at = (p: P): { x: number; y: number } => ({ x: p[0], y: p[1] });
const rotate = (p: P, t: number): P => [
  p[0] * Math.cos(t) - p[1] * Math.sin(t),
  p[0] * Math.sin(t) + p[1] * Math.cos(t),
];

/** The poses a body has, by coat, pose and family ("" for empty hands). */
type Sheet = Readonly<Record<Coat, Readonly<Record<string, Pose>>>>;

const key = (name: CitizenPose, family: Family | null): string => `${name}:${family ?? ""}`;

/** Every drawing on the sheet: each coat is one kind, holding every pose for every family. */
export const CITIZEN: Sheet = Object.fromEntries(
  COATS.map((coat) => {
    const poses: Record<string, Pose> = {};
    for (const name of CITIZEN_POSES)
      for (const family of [...FAMILIES, null])
        poses[key(name, family)] = makePose(name, family, coat);
    checkKind(`citizen in coat ${coat}`, poses);
    return [coat, poses];
  }),
) as unknown as Sheet;

/** A body's pose. */
export function citizenPose(name: CitizenPose, family: Family | null, coat: Coat): Pose {
  return CITIZEN[coat][key(name, family)] as Pose;
}

// ---------------------------------------------------------------- the head

/** The helm's top in the head's units. */
const HELM_TOP = -33.5;

/**
 * The four crests by id, for a crest `h` units tall standing on the helm: a comb fore and aft
 * standing off the helm on a short post, a comb across seen edge on, a horsehair tail, a pair of
 * feathers. Each is a different shape in black at 40 px: the comb a broad fan held up above the
 * helm, the comb across a narrow upright brush, the tail swept back and down past the nape, the
 * feathers two points.
 */
function crest(id: number, h: number): Shape[] {
  const top = HELM_TOP + 1;
  const y = (k: number): number => top - h * k;
  if (id === 0) {
    // A fan on a post 2 px wide at landing size, widening from the post to a long arched top,
    // raked a little forward: it stands off the helm instead of sitting on it.
    const lift = top - 6;
    const up = (k: number): number => lift - h * k;
    return [
      S("crest", "fill", "crest", [
        [7, top + 2, true],
        [-7, top + 2, true],
        [-8, lift],
        [-20, up(0.7)],
        [-17, up(1.18)],
        [-3, up(1.36)],
        [12, up(1.26)],
        [20, up(0.8)],
        [9, lift],
      ]),
      S(
        "crestShade",
        "fill",
        "crestShade",
        [
          [-8, lift],
          [-20, up(0.7)],
          [-17, up(1.18)],
          [-9, up(1.3)],
          [-3, up(0.4)],
        ],
        {
          glaze: true,
        },
      ),
    ];
  }
  if (id === 1)
    return [
      // A brush across the helm, seen edge on: narrow, upright and the tallest of the four.
      S("crest", "fill", "crest", [
        [-8, top + 2, true],
        [8, top + 2, true],
        [9, y(0.6)],
        [12, y(1.2)],
        [2, y(1.42), true],
        [-10, y(1.2)],
        [-10, y(0.6)],
      ]),
      S(
        "crestShade",
        "fill",
        "crestShade",
        [
          [1, top + 2, true],
          [8, top + 2, true],
          [9, y(0.6)],
          [12, y(1.2)],
          [2, y(1.42), true],
          [2, y(0.6)],
        ],
        {
          glaze: true,
        },
      ),
    ];
  if (id === 2) {
    // A tail of horsehair 2 px thick at landing size, from a socket on the crown up, back and
    // down past the neck guard, standing clear of the helm's back: longer on the brass helm.
    const fall = h > 40 ? 40 : 22;
    return [
      S("crest", "fill", "crest", [
        [12, top + 2, true],
        [8, y(0.85)],
        [-12, y(1.02)],
        [-34, y(0.66)],
        [-49, y(0.12)],
        [-55, 8],
        [-53, fall, true],
        [-41, fall - 10],
        [-42, 2],
        [-36, y(0.02)],
        [-26, y(0.36)],
        [-13, y(0.46)],
        [-5, top + 2, true],
      ]),
      S(
        "crestShade",
        "fill",
        "crestShade",
        [
          [-53, fall, true],
          [-41, fall - 10],
          [-42, 2],
          [-36, y(0.02)],
          [-44, y(0.2)],
          [-50, 4],
        ],
        {
          glaze: true,
        },
      ),
    ];
  }
  return [
    // Two feathers from one socket, one raked forward and one back.
    S("crest", "fill", "crest", [
      [2, top + 2, true],
      [14, top + 1, true],
      [22, y(0.5)],
      [27, y(1.16), true],
      [15, y(0.88)],
      [6, y(0.52)],
      [1, y(0.64)],
      [-12, y(1.24), true],
      [-17, y(0.86)],
      [-6, y(0.4)],
    ]),
    S(
      "crestShade",
      "fill",
      "crestShade",
      [
        [6, y(0.52)],
        [15, y(0.88)],
        [27, y(1.16), true],
        [22, y(0.5)],
        [14, top + 1, true],
      ],
      {
        glaze: true,
      },
    ),
  ];
}

/**
 * The helm's outline, which is all of it drawn at landing size: a bowl with a lip standing out
 * over the brow, a neck guard flaring out at the nape and a cheek guard down to the jaw. It is
 * open at the face 3 px across at landing size, from the cheek guard's front edge to the nose,
 * and the lip sits on the eye. 69 units across by 61.5 tall.
 */
const BOWL: readonly Q[] = [
  [31, -11, true],
  [26, -19],
  [21, -27],
  [9, HELM_TOP],
  [-6, HELM_TOP],
  [-19, -28],
  [-26, -16],
  [-28, -1],
  [-31, 10],
  [-38, 20, true],
  [-27, 24],
  [-14, 28, true],
  [1, 27, true],
  [0, 8],
  [3, -6, true],
  [24, -6, true],
];

/**
 * The helm's plates from the siege's size, each with its own line: the brow band under the lip,
 * and the cheek guard.
 */
const helmPlates = (): Shape[] => [
  S(
    "helmBrow",
    "fill",
    "steel",
    [
      [31, -11, true],
      [27, -18],
      [-25, -15],
      [-27, -7],
      [24, -6, true],
    ],
    { line: true, from: SMALL },
  ),
  S(
    "cheekGuard",
    "fill",
    "steel",
    [
      [3, -6, true],
      [0, 8],
      [1, 27, true],
      [-14, 28, true],
      [-19, -7, true],
    ],
    { line: true, from: SMALL },
  ),
];

/**
 * The helm's shade for each facing, on its lower right: down the cheek guard's front, or under
 * the neck guard. Both are narrower than 2 px at landing size, so they are drawn from 60 px.
 */
const helmShade = (): Shape[] => [
  S(
    "helmShade",
    "fill",
    "steelShade",
    [
      [1, 27, true],
      [0, 8],
      [-7, 9],
      [-8, 27.5, true],
    ],
    {
      face: 1,
      glaze: true,
      hatch: "open",
      from: SMALL,
    },
  ),
  S(
    "helmShadeBack",
    "fill",
    "steelShade",
    [
      [-28, -1],
      [-31, 10],
      [-38, 20, true],
      [-27, 24],
      [-23, 6],
    ],
    {
      face: -1,
      glaze: true,
      hatch: "open",
      from: SMALL,
    },
  ),
];

/** The brass helm's trim: along the lip and down the cheek guard's front edge. */
const TRIM: readonly Q[] = [
  [31, -11, true],
  [24, -6, true],
  [3, -6, true],
  [0, 8],
  [1, 27, true],
  [-6, 27.5, true],
  [-7, 8],
  [-4, -12],
  [25, -13, true],
];

/** The hair under the bandana: tufts on top, down the back to the nape. */
const HAIR: readonly Q[] = [
  [17, -14],
  [20, -23],
  [23, -32, true],
  [11, -29],
  [6, -38, true],
  [-3, -31],
  [-12, -36, true],
  [-17, -27],
  [-23, -17],
  [-25, -3],
  [-21, 11, true],
  [-14, 9],
  [-11, -3],
  [-4, -10],
];

/**
 * The bandana round the brow, knotted at the back with its two tails hanging behind the neck, so
 * the head with it is no wider than it is tall.
 */
const BANDANA: readonly Q[] = [
  [16, -26, true],
  [23.5, -8, true],
  [8, -8],
  [-9, -8],
  [-22, -5],
  [-29, 4],
  [-33, 17, true],
  [-34, 2],
  [-40, -4, true],
  [-33, -19],
  [-23, -28],
  [-7, -30],
  [7, -29],
];

/**
 * The headgear for a level's step and a crest's id, on the head's middle: hair and a bandana, an
 * iron helm with a crest half a head tall, or a helm trimmed in brass with a crest a head tall.
 * Nothing hangs down the helm's back but crest 2's own tail, so the helm keeps its neck guard's
 * flare and never reads as a bonnet.
 */
export function headgear(step: Step, id: number): Shape[] {
  const c = ((id % 4) + 4) % 4;
  if (step === 0) return [S("hair", "fill", "hair", HAIR), S("bandana", "fill", "crest", BANDANA)];
  // No line of its own: at landing size a line would close the face's opening, and the steel
  // against the face's paper reads without one. Its plates get their lines from 60 px.
  const bowl = S("helm", "fill", "steel", BOWL);
  // The crest's shade and the brass trim are under 2 px at landing size: drawn from 60 px.
  const crestOf = (h: number): Shape[] =>
    crest(c, h).map((s) => (s.name === "crestShade" ? { ...s, from: SMALL } : s));
  if (step === 1) return [bowl, ...helmPlates(), ...helmShade(), ...crestOf(HEAD / 2)];
  return [
    bowl,
    ...helmPlates(),
    ...helmShade(),
    S("trim", "fill", "brass", TRIM, { glaze: true, from: SMALL }),
    ...crestOf(HEAD),
  ];
}

// ---------------------------------------------------------------- weapons

/** The smallest height at which the deck size's parts are drawn (docs/art.md, 5). */
export const DECK_PX = 96;
/** The siege's size, from which the surcoat's pattern and the weapon's fittings are drawn. */
export const MID_PX = 54;

const toolPose = (shapes: Shape[]): Pose => ({ shapes, anchors: {} });
/** A form line on the kit, drawn from the deck size up. */
const kit = (name: string, pts: readonly Q[]): Shape =>
  S(name, "form", "ink", pts, { from: DECK_PX });

/** A rectangle from (x0, y0) to (x1, y1), sharp at its corners. */
const box = (x0: number, y0: number, x1: number, y1: number): Q[] => [
  [x0, y0, true],
  [x1, y0, true],
  [x1, y1, true],
  [x0, y1, true],
];

/** The blade, grip at the origin pointing up: 1.5, 2 and 2.5 heads long, pommel to point. */
function blade(base: Step): Shape[] {
  const L = HEAD * ([1.5, 2, 2.5] as const)[base];
  const w = ([16, 19, 21] as const)[base];
  const g = ([28, 36, 46] as const)[base];
  const tip = -(L - 20);
  const metal = base === 2 ? "brass" : "iron";
  const shapes: Shape[] = [
    S(
      "blade",
      "fill",
      "steel",
      [
        [-w / 2, -14, true],
        [w / 2, -14, true],
        [w / 2 + (base === 0 ? 1 : 0), tip * 0.72],
        [w / 2 - 1, tip + w * 1.2],
        [0, tip, true],
        [-w / 2 + 1, tip + w * 1.2],
        [-w / 2, tip * 0.6],
      ],
      { line: true },
    ),
    kit("fuller", [
      [0, -24],
      [0, tip * 0.74],
    ]),
    S(
      "guard",
      "fill",
      metal,
      base === 2
        ? [
            [-g / 2 - 3, -22, true],
            [-g / 2 + 4, -14],
            [g / 2 - 4, -14],
            [g / 2 + 3, -22, true],
            [g / 2 + 1, -7],
            [-g / 2 - 1, -7],
          ]
        : box(-g / 2, -16, g / 2, -6),
      { line: true },
    ),
    S("grip", "fill", "leather", box(-5, -8, 5, 13)),
    S("pommel", "fill", metal, ellipse(0, 18, 7.5, 7, 8), { line: true }),
  ];
  return shapes;
}

/** The blade's shield on the far hand: a buckler, a round shield, a tall shield. */
function shield(base: Step, mark: number): Shape[] {
  const markShapes = MARKS[mark % 4] ?? [];
  if (base === 0)
    return [
      // Hung low on the fist, so the short blade shows above it.
      S("shield", "fill", "crest", ellipse(0, 16, 19, 19, 14), { line: true }),
      // The shade and the boss are under 2 px at landing size: drawn from 60 px.
      S(
        "shieldShade",
        "fill",
        "crestShade",
        [
          [17, 22],
          [9, 33],
          [-4, 34],
          [6, 20],
        ],
        { glaze: true, from: SMALL },
      ),
      S("boss", "fill", "iron", ellipse(0, 16, 6, 6, 8), { line: true, from: SMALL }),
      // From the deck size the mark is on the buckler's face, over the boss.
      ...markShapes.map((s) => ({
        ...s,
        pts: s.pts.map((v, i) => (i % 2 ? v * 0.8 + 16 : v * 0.8)),
      })),
    ];
  if (base === 1)
    // The iron rim is 2 px wide at landing size.
    return [
      S("rim", "fill", "iron", ellipse(0, 0, 34, 35, 16), { line: true }),
      S("shield", "fill", "crest", ellipse(0, 0, 21, 22, 16), { glaze: true }),
      ...markShapes.map((s) => ({ ...s, pts: s.pts.map((v, i) => v + (i % 2 ? -12 : 0)) })),
      S("boss", "fill", "iron", ellipse(0, 3, 8, 8, 8), { line: true, from: SMALL }),
    ];
  // A tall heater, hung low on the arm so its top stays under the chin.
  const heater: Q[] = (
    [
      [-24, -38, true],
      [24, -38, true],
      [23, 2],
      [12, 26],
      [0, 40, true],
      [-12, 26],
      [-23, 2],
    ] as Q[]
  ).map(([x, y, k]) => [x * 1.2, y * 1.2 + 12, k] as Q);
  return [
    S("rim", "fill", "brass", heater, { line: true }),
    S(
      "shield",
      "fill",
      "crest",
      // Inside a brass rim 2 px wide at landing size.
      heater.map(([x, y, k]) => [x * 0.5, (y - 10) * 0.62 + 10, k] as Q),
      { glaze: true },
    ),
    S(
      "shieldShade",
      "fill",
      "crestShade",
      (
        [
          [18, 0],
          [10, 20],
          [0, 32, true],
          [6, 6],
          [10, -30, true],
          [19, -31, true],
        ] as Q[]
      ).map(([x, y, k]) => [x * 0.7, y * 0.84 + 13, k] as Q),
      { glaze: true, from: SMALL },
    ),
    ...markShapes,
    S("boss", "fill", "brass", ellipse(0, 24, 7, 7, 8), { line: true, from: SMALL }),
  ];
}

/** Where the maul's head sits up the haft from the near hand, by base. */
const MAUL_UP = [80, 90, 96] as const;

/**
 * The maul, the near hand at the origin, the haft up through the head and down past the far hand:
 * a head as big as the citizen's, then a third bigger, then banded and spiked.
 */
function maul(base: Step): Shape[] {
  const across = ([60, 80, 82] as const)[base];
  const deep = ([44, 58, 60] as const)[base];
  const c = -MAUL_UP[base];
  // Wood bound in iron straps, then dark wood with iron faces, then that banded in brass and
  // spiked: the iron is on the faces, so the steel and iron stay under the chatter's colour.
  const head = base === 0 ? "wood" : "woodDark";
  const shapes: Shape[] = [
    S("haft", "fill", "wood", box(-6.5, 92, 6.5, c), { line: true }),
    S(
      "head",
      "fill",
      head,
      [
        [-across / 2, c + deep / 2, true],
        [across / 2, c + deep / 2, true],
        [across / 2 + 4, c, true],
        [across / 2, c - deep / 2, true],
        [-across / 2, c - deep / 2, true],
        [-across / 2 - 4, c, true],
      ],
      { line: true },
    ),
    S(
      "headShade",
      "fill",
      base === 0 ? "woodShade" : "woodDarkShade",
      [
        [across / 2 + 4, c, true],
        [across / 2, c + deep / 2, true],
        [-across / 2, c + deep / 2, true],
        [-across / 2 + 4, c + deep * 0.2],
      ],
      { glaze: true },
    ),
  ];
  if (base === 0)
    shapes.push(
      S(
        "strap",
        "fill",
        "iron",
        box(-across / 2 + 9, c - deep / 2, -across / 2 + 17, c + deep / 2),
        { glaze: true },
      ),
      S(
        "strap2",
        "fill",
        "iron",
        box(across / 2 - 17, c - deep / 2, across / 2 - 9, c + deep / 2),
        { glaze: true },
      ),
    );
  if (base > 0)
    shapes.push(
      S("face", "fill", "iron", box(across / 2 - 12, c - deep / 2, across / 2 + 4, c + deep / 2), {
        line: true,
      }),
      S(
        "face2",
        "fill",
        "iron",
        box(-across / 2 - 4, c - deep / 2, -across / 2 + 12, c + deep / 2),
        { line: true },
      ),
    );
  if (base === 2) {
    shapes.push(
      S(
        "band",
        "fill",
        "brass",
        box(-across / 2 + 17, c - deep / 2, -across / 2 + 27, c + deep / 2),
        { glaze: true, from: SMALL },
      ),
      S(
        "band2",
        "fill",
        "brass",
        box(across / 2 - 27, c - deep / 2, across / 2 - 17, c + deep / 2),
        { glaze: true, from: SMALL },
      ),
      S(
        "spike",
        "fill",
        "iron",
        [
          [-9, c - deep / 2 + 1, true],
          [9, c - deep / 2 + 1, true],
          [0, c - deep / 2 - 26, true],
        ],
        { line: true },
      ),
      S(
        "spikes",
        "fill",
        "iron",
        [
          [across / 2 + 3, c - 9, true],
          [across / 2 + 22, c, true],
          [across / 2 + 3, c + 9, true],
        ],
        { line: true },
      ),
    );
  }
  shapes.push(S("wrap", "fill", "leather", box(-7.5, 54, 7.5, 84), { from: MID_PX }));
  return shapes;
}

/** How far below the near hand the spear's butt is: the hand's height in the stand. */
export const SPEAR_BUTT = 128;

/**
 * The spear, the near hand at the origin, the butt down at SPEAR_BUTT: 1.3 of the citizen's
 * height, then 1.5 with a pennon, then a winged head in brass.
 */
function spear(base: Step): Shape[] {
  const T = CITIZEN_TALL * (base === 0 ? 1.3 : 1.5);
  const hl = ([44, 52, 56] as const)[base];
  const hw = ([20, 22, 24] as const)[base];
  const top = SPEAR_BUTT - T + hl;
  const shapes: Shape[] = [S("shaft", "fill", "wood", box(-6, SPEAR_BUTT, 6, top), { line: true })];
  if (base > 0) {
    // The pennon flies forward off the shaft below the head, away from the crest: a long banner
    // on the third base.
    const k = base === 2 ? 1.45 : 1;
    const pennon: Q[] = [
      [5, 4, true],
      [44, 10],
      [62, 6, true],
      [48, 18],
      [60, 30, true],
      [42, 30],
      [5, 34, true],
    ];
    shapes.push(
      S(
        "pennon",
        "fill",
        "crest",
        pennon.map((q) => moved(q, q[0] === 5 ? 5 : q[0] * k, top + q[1] * k)),
        { line: true },
      ),
    );
  }
  shapes.push(
    S(
      "point",
      "fill",
      "steel",
      base === 2
        ? [
            [-6, top + 2, true],
            [-hw / 2 - 8, top - 6, true],
            [-7, top - 12],
            [-hw / 2, top - hl * 0.45],
            [0, top - hl, true],
            [hw / 2, top - hl * 0.45],
            [7, top - 12],
            [hw / 2 + 8, top - 6, true],
            [6, top + 2, true],
          ]
        : [
            [-6, top + 2, true],
            [6, top + 2, true],
            [hw / 2, top - hl * 0.4],
            [0, top - hl, true],
            [-hw / 2, top - hl * 0.4],
          ],
      { line: true },
    ),
    kit("ridge", [
      [0, top - 8],
      [0, top - hl * 0.8],
    ]),
  );
  if (base === 2)
    shapes.push(S("socket", "fill", "brass", box(-8, top + 14, 8, top - 2), { line: true }));
  shapes.push(S("wrap", "fill", "leather", box(-7.5, -14, 7.5, 14), { from: MID_PX }));
  return shapes;
}

/**
 * The bow, its grip at the origin, belly forward and limbs up and down: 2, 2.5 and 3.2 heads long.
 * `pull` draws the string back that far from its rest; `arrow` lays one nocked on it.
 */
function bow(base: Step, pull: number, arrow: boolean): Shape[] {
  const h = (HEAD * ([2, 2.5, 3.2] as const)[base]) / 2;
  const b = 16;
  const bend = pull > 30 ? 8 : 0;
  const curl = base === 0 ? 0 : 9;
  const wood = base === 2 ? "woodDark" : "wood";
  const tipX = -12 - bend;
  const shapes: Shape[] = [
    S(
      "bow",
      "fill",
      wood,
      [
        [tipX + curl, -h, true],
        [tipX + 8, -h + 6],
        [b - 2 - bend * 0.3, -h * 0.55],
        [b + 3, 0],
        [b - 2 - bend * 0.3, h * 0.55],
        [tipX + 8, h - 6],
        [tipX + curl, h, true],
        [tipX - 5, h - 10],
        [b - 15 - bend * 0.3, h * 0.5],
        [b - 10, 0],
        [b - 15 - bend * 0.3, -h * 0.5],
        [tipX - 5, -h + 10],
      ],
      { line: true },
    ),
    S("string", "form", "ink", [
      [tipX + 1, -h + 6],
      [-12 - pull, 0],
      [tipX + 1, h - 6],
    ]),
    S("grip", "fill", base === 2 ? "brass" : "leather", box(b - 12, -12, b + 4, 12), {
      line: true,
    }),
  ];
  if (base === 2)
    shapes.push(
      S("nockUp", "fill", "brass", ellipse(tipX + curl, -h + 2, 6, 6, 8), { line: true }),
      S("nockDown", "fill", "brass", ellipse(tipX + curl, h - 2, 6, 6, 8), { line: true }),
    );
  shapes.push(
    kit("wrapUp", [
      [b - 12, -20],
      [b + 2, -20],
    ]),
    kit("wrapDown", [
      [b - 12, 20],
      [b + 2, 20],
    ]),
  );
  if (arrow) {
    const from = -12 - pull;
    shapes.push(
      S("shaft", "fill", "wood", box(from, -8, b + 34, 4), { line: true }),
      S("fletch", "fill", "crest", [
        [from - 4, -14, true],
        [from + 20, -7, true],
        [from + 20, 3, true],
        [from - 4, 10, true],
      ]),
      S(
        "arrowhead",
        "fill",
        "steel",
        [
          [b + 30, -13, true],
          [b + 54, -2, true],
          [b + 30, 9, true],
        ],
        { line: true },
      ),
    );
  }
  return shapes;
}

/** The quiver over the shoulder: a leather tube with the fletchings out of its mouth. */
const QUIVER: readonly Shape[] = [
  S(
    "fletchings",
    "fill",
    "crest",
    [
      [-14, -62, true],
      [-11, -82, true],
      [-2, -76, true],
      [9, -88, true],
      [14, -64, true],
    ],
    { line: true },
  ),
  S("quiver", "fill", "leather", box(-13, 30, 13, -62), { line: true }),
  S("quiverBand", "fill", "leatherDeep", box(-13, -52, 13, -44), { glaze: true }),
];

/** The quiver by the bow's base: a short one with a few arrows, then fuller and longer. */
const quiver = (base: Step): Shape[] => {
  const k = ([0.6, 1.3, 1.55] as const)[base];
  return QUIVER.map((s) => ({ ...s, pts: s.pts.map((v) => v * k) }));
};

// ---------------------------------------------------------------- the haul bundle

/** How full the haul bundle is drawn: 0 none, 1 part full, 2 full. */
export type Fill = 0 | 1 | 2;

/** The bundle's fill for a bag with `slots` full: none, part full from 1, full from HAUL_SLOTS. */
export const fillOf = (slots: number): Fill => (slots <= 0 ? 0 : slots < HAUL_SLOTS ? 1 : 2);

/** What a citizen carries, as far as its drawing goes. */
export interface Haul {
  readonly fill: Fill;
  /** A pennant for each unopened rare (2) or unique (3) in the bag, at most PENNANTS drawn. */
  readonly pennants: readonly number[];
}

/** The most pennants a bundle shows: one for each of the bag's slots. */
export const PENNANTS = 4;

/**
 * The haul bundle on the `pack` anchor, facing right with the back to the left: a sack tied with
 * a strap, part full or full, and a pennant on a short staff for each unopened rare or unique,
 * swallowtail streaming back, in its rarity's colour. The full sack is twice the part one's area
 * with a bedroll across its top, standing over the shoulder line and out behind the cape, so the
 * silhouette is a loaded one. The staffs stand up out of the sack's mouth, the flags at helm
 * height and clear behind the head.
 */
export function bundleShapes(h: Haul): Shape[] {
  const n = Math.min(PENNANTS, h.pennants.length);
  if (h.fill === 0 && n === 0) return [];
  const full = h.fill === 2;
  const out: Shape[] = [];
  // The sack's middle and size, behind the anchor; a pennant on an empty bag rides a small roll.
  const [cx, cy, rx, ry] = full
    ? [-38, -24, 34, 44]
    : h.fill === 1
      ? [-22, 6, 25, 30]
      : [-14, 12, 14, 12];
  const mouth = cy - ry * 0.8;
  for (let i = 0; i < n; i++) {
    const r = h.pennants[i] === 3 ? 3 : 2;
    // Fanned back from the sack's mouth, the first upright-most.
    const foot: P = [cx + rx * 0.35 - i * 9, mouth + 6];
    const lean = -0.1 - i * 0.14;
    const tall = 112 - i * 6;
    const top: P = [foot[0] + Math.sin(lean) * tall, foot[1] - Math.cos(lean) * tall];
    const w = 3.5;
    out.push(
      S(`pennantStaff${i}`, "fill", "wood", [
        [foot[0] - w, foot[1], true],
        [top[0] - w, top[1], true],
        [top[0] + w, top[1], true],
        [foot[0] + w, foot[1], true],
      ]),
    );
    // A swallowtail 40 units long and 26 deep, so it is 7 px by 4 at 40 px.
    const [tx, ty] = top;
    out.push(
      S(
        `pennant${i}`,
        "fill",
        r === 3 ? "unique" : "rare",
        [
          [tx, ty, true],
          [tx - 42, ty + 3, true],
          [tx - 28, ty + 13, true],
          [tx - 42, ty + 25, true],
          [tx, ty + 26, true],
        ],
        { line: true },
      ),
    );
  }
  if (h.fill === 0) {
    out.push(S("sack", "fill", "sack", ellipse(cx, cy, rx, ry, 10), { line: true }));
    return out;
  }
  // A sack, wide at the bottom and drawn in to a tied neck at the top.
  out.push(
    S(
      "sack",
      "fill",
      "sack",
      [
        [cx - rx * 0.28, cy - ry, true],
        [cx + rx * 0.28, cy - ry, true],
        [cx + rx * 0.8, cy - ry * 0.45],
        [cx + rx, cy + ry * 0.25],
        [cx + rx * 0.7, cy + ry * 0.88],
        [cx, cy + ry],
        [cx - rx * 0.75, cy + ry * 0.88],
        [cx - rx, cy + ry * 0.25],
        [cx - rx * 0.8, cy - ry * 0.45],
      ],
      { line: true },
    ),
  );
  // The shade on its lower right, then the strap round its middle and the neck tied off.
  out.push(
    S(
      "sackShade",
      "fill",
      "sackShade",
      [
        [cx + rx * 0.95, cy + ry * 0.1],
        [cx + rx * 0.6, cy + ry * 0.8],
        [cx - rx * 0.1, cy + ry * 0.98],
        [cx + rx * 0.2, cy + ry * 0.55],
      ],
      { glaze: true },
    ),
  );
  out.push(
    S("sackStrap", "fill", "leather", [
      [cx - rx * 0.98, cy - 4, true],
      [cx + rx * 0.98, cy - 9, true],
      [cx + rx * 0.98, cy - 1, true],
      [cx - rx * 0.98, cy + 4, true],
    ]),
  );
  if (full)
    // The bedroll across the top, longer than the sack is wide: the loaded silhouette.
    out.push(
      S(
        "bedroll",
        "fill",
        "cloakDeep",
        [
          [cx - rx * 1.35, mouth - 6, true],
          [cx + rx * 0.95, mouth - 12],
          [cx + rx * 1.05, mouth + 4],
          [cx - rx * 1.3, mouth + 12, true],
        ],
        { line: true },
      ),
    );
  return out;
}

/** Nothing carried. */
export const NO_HAUL: Haul = { fill: 0, pennants: [] };

/** A haul as a cache key: the fill, then a letter for each pennant drawn. */
const haulKey = (h: Haul): string =>
  `${h.fill}${h.pennants
    .slice(0, PENNANTS)
    .map((r) => (r === 3 ? "u" : "r"))
    .join("")}`;

const BUNDLES = new Map<string, readonly Shape[]>();

/**
 * The haul bundle alone, with its anchor at (x, y) on screen, for a citizen `px` tall: for a
 * figure that is not drawn from the sheet, which hangs the bundle on its own back.
 */
export function drawBundle(
  d: Draw,
  who: CitizenLook,
  haul: Haul,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
): void {
  const key = haulKey(haul);
  let shapes = BUNDLES.get(key);
  if (!shapes) {
    shapes = bundleShapes(haul);
    BUNDLES.set(key, shapes);
  }
  if (shapes.length === 0) return;
  const look: Look = { palette: citizenPalette(who.cloak, who.hood, who.id), black, washes: true };
  drawPose(d, shapes, x, y, px, CITIZEN_TALL, face, seedOf(who.id, "bundle"), look);
}

/**
 * Each family's drawings by base, the grip at the origin pointing up. A pose's anchor picks the
 * bow's drawing: ready with an arrow nocked, drawn, or loosed.
 */
export const WEAPONS: Readonly<Record<Family, readonly Readonly<Record<string, Pose>>[]>> = {
  blade: ([0, 1, 2] as const).map((b) => ({ held: toolPose(blade(b)) })),
  maul: ([0, 1, 2] as const).map((b) => ({ held: toolPose(maul(b)) })),
  spear: ([0, 1, 2] as const).map((b) => ({ held: toolPose(spear(b)) })),
  bow: ([0, 1, 2] as const).map((b) => ({
    ready: toolPose(bow(b, 12, true)),
    drawn: toolPose(bow(b, 70, true)),
    loosed: toolPose(bow(b, 0, false)),
  })),
};

/** The far fist on a weapon held in both hands or on the bow's string, by coat. */
function farFist(coat: Coat): Shape[] {
  return [S("farGrip", "fill", CUTS[coat].handSlot, fist([0, 0], [0, -1]), { line: true })];
}

// ---------------------------------------------------------------- the face and the mark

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
 * The face from the deck size, on the `face` anchor at the eye, facing right: a brow sitting on
 * the eye, a mouth under the nose and the line of the jaw from under the ear to the chin (the
 * nose and the chin are the head's own outline). Calm on the idle drawings and the walk, set on a
 * blow or a shot, hurt when struck or down.
 */
const JAW = "-27 4, -25 15, -16 22";
export const EXPRESSIONS: Readonly<Record<"calm" | "set" | "hurt", Pose>> = {
  calm: toolPose([
    deck("brow", "form", "ink", "-7 -6.5, 3 -7.5"),
    deck("mouth", "form", "ink", "-5 15, -1 15.5, 2 14.5"),
    deck("jaw", "form", "ink", JAW),
  ]),
  set: toolPose([
    deck("brow", "form", "ink", "-7 -8.5, 3 -5.5"),
    deck("mouth", "form", "ink", "-5 15.5, -1 15.5, 2 15"),
    deck("jaw", "form", "ink", JAW),
  ]),
  hurt: toolPose([
    deck("brow", "form", "ink", "-7 -5.5, 3 -8.5"),
    deck("mouth", "form", "ink", "-4.5 16.5, -1 14, 2 16.5"),
    deck("jaw", "form", "ink", JAW),
  ]),
};
checkKind("expression", EXPRESSIONS);

/** The mark from the deck size, by id: a diamond, a disc, a cross and a chevron, in the second colour. */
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

// ---------------------------------------------------------------- colours

/** Hair, by id: dark brown, black, auburn, fair. */
const HAIRS = [0x4a3324, 0x2c2522, 0x8a4a2a, 0xb08a52] as const;

/** Steel: a cool grey under 20% saturation, dark enough that the chatter's colour wins over it. */
export const STEEL = 0xa9aeb1;
/** Leather: the city's timber (#c9a36b) a step darker. */
export const LEATHER = shade(0xc9a36b, 0.3);
/** Brass: the city's. */
export const BRASS = 0xd2a24c;

/** The colours a citizen's slots take, from its two colours and its id. */
export function citizenPalette(cloak: number, crestColour: number, id = 0): Record<string, number> {
  return {
    cloak,
    cloakShade: shade(cloak, 0.22),
    cloakDeep: shade(cloak, 0.36),
    cloakDarker: shade(cloak, 0.5),
    crest: crestColour,
    crestShade: shade(crestColour, 0.28),
    mark: shade(crestColour, 0.35),
    skin: 0xf3e2c6,
    hair: HAIRS[((id % 4) + 4) % 4] as number,
    legs: 0x7a6a5c,
    legsDeep: shade(0x7a6a5c, 0.3),
    wrap: 0xe2d6bb,
    leather: LEATHER,
    leatherDeep: shade(LEATHER, 0.3),
    steel: STEEL,
    steelShade: shade(STEEL, 0.22),
    steelDeep: shade(STEEL, 0.3),
    iron: 0x6f6862,
    ironShade: shade(0x6f6862, 0.3),
    brass: BRASS,
    wood: 0x9c7048,
    woodShade: shade(0x9c7048, 0.28),
    woodDark: 0x5e4330,
    woodDarkShade: shade(0x5e4330, 0.3),
    shadow: 0x4a4038,
    sack: SACK,
    sackShade: shade(SACK, 0.25),
    // The rarities' colours, as fx.ts's RARITY has them.
    rare: 0xd79a1e,
    unique: 0xd9622b,
    ink: INK,
  };
}

/** The haul bundle's canvas. */
const SACK = 0xc9a36b;

// ---------------------------------------------------------------- assembling and drawing

/**
 * A citizen's shapes in a pose with its kit, its crest (0 to 3) and its mark (0 to 3). The face
 * and the mark are drawn from the deck size only. A haul puts the bundle on its back.
 */
export function citizenShapes(
  name: CitizenPose,
  k: Kit,
  crestId = 0,
  mark = 0,
  haul: Haul = NO_HAUL,
): Shape[] {
  const p = citizenPose(name, k.family, k.coat);
  const mood = p.anchors.face?.drawing as keyof typeof EXPRESSIONS | undefined;
  const parts: Record<string, readonly Shape[] | undefined> = {
    face: EXPRESSIONS[mood ?? "calm"].shapes,
    head: headgear(k.head, crestId),
    pack: bundleShapes(haul),
  };
  const anchors: Record<string, Anchor | undefined> = { ...p.anchors };
  const fam = k.family;
  // The mark on the surcoat's chest, unless it is on the blade's shield.
  if (fam !== "blade") parts.mark = MARKS[mark % 4];
  // Strapped on the forearm, so its middle is forward of the fist.
  if (fam === "blade")
    parts.shield = shield(k.base, mark).map((s) => ({
      ...s,
      pts: s.pts.map((v, i) => (i % 2 ? v : v + 14)),
    }));
  if (fam === "bow") parts.back = quiver(k.base);
  if (fam) {
    const drawings = WEAPONS[fam][k.base] as Readonly<Record<string, Pose>>;
    const which = fam === "bow" ? bowDrawing(name) : "held";
    parts.hand = (drawings[which] ?? drawings.held)?.shapes;
    if (fam === "spear") {
      // The spear slides in the hand so its butt, corners and all, is never under the feet.
      const a = p.anchors.hand as Anchor;
      const d = dirOf(a.turn);
      const butt = a.y - d[1] * SPEAR_BUTT + 6 * Math.abs(d[0]);
      const lift = Math.max(0, butt) / Math.max(0.2, -d[1]);
      anchors.hand = { ...a, x: a.x + d[0] * lift, y: a.y + d[1] * lift };
    }
    if (p.anchors.grip?.drawing === "held") parts.grip = farFist(k.coat);
  }
  return assemble(p, parts, anchors);
}

/**
 * citizenShapes, kept: a crowd draws the same few hundred drawings over and over, and building
 * one re-runs `assemble`. Everything that picks the drawing is in the key.
 */
const SHAPES = new Map<string, readonly Shape[]>();
function cachedShapes(
  name: CitizenPose,
  k: Kit,
  crestId: number,
  mark: number,
  haul: Haul,
): readonly Shape[] {
  const c = ((crestId % 4) + 4) % 4;
  const m = ((mark % 4) + 4) % 4;
  const key = `${name} ${k.family} ${k.head} ${k.coat} ${k.base} ${c} ${m} ${haulKey(haul)}`;
  let s = SHAPES.get(key);
  if (!s) {
    s = citizenShapes(name, k, c, m, haul);
    SHAPES.set(key, s);
  }
  return s;
}

/** Who a citizen is, as far as its drawing goes. */
export interface CitizenLook {
  readonly id: number;
  /** The chatter's first colour: the cape and the tunic or surcoat. */
  readonly cloak: number;
  /** The chatter's second colour: the bandana or crest, the shield's face, the pennon. */
  readonly hood: number;
  /** The crest's shape, 0 to 3. */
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
  k: Kit,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
  haul: Haul = NO_HAUL,
): void {
  const look: Look = { palette: citizenPalette(who.cloak, who.hood, who.id), black, washes: true };
  drawPose(
    d,
    cachedShapes(name, k, who.hat, who.id % 4, haul),
    x,
    y,
    px,
    CITIZEN_TALL,
    face,
    seedOf(who.id, name),
    look,
  );
}

/** The head is this many units across, for the head aboard. */
export const HEAD_ACROSS = HEAD_W;
/** How deep the collar aboard shows under the chin: 4 px on a head 9 px across. */
export const COLLAR_DEEP = (4 / 9) * HEAD_ACROSS;

/**
 * A citizen aboard, seen over the rail: its head and headgear over a collar in the cape's colour,
 * the head's middle at (0, -30), drawn at the scale of a whole citizen.
 */
export const ABOARD: Pose = {
  shapes: [
    S("collar", "fill", "cloak", [
      [-21, 22],
      [19, 22],
      [33, 31],
      [39, 31 + COLLAR_DEEP, true],
      [-39, 31 + COLLAR_DEEP, true],
      [-33, 31],
    ]),
    S("head", "fill", "skin", HEAD_PTS, { line: true }),
    S("eye", "spot", "ink", ellipse(...EYE_AT, ...EYE_R, 8)),
  ].map((s) => ({ ...s, pts: s.pts.map((v, i) => (i % 2 ? v - 30 : v)) })),
  anchors: { head: { x: 0, y: -30, turn: 0, after: "eye" } },
};

/**
 * A citizen aboard: head, headgear and collar, the head's middle 30 units over (x, y), for a
 * citizen `px` tall. A head 9 px across is `px` = 240 × 9 / HEAD_ACROSS.
 */
export function drawAboard(
  d: Draw,
  who: CitizenLook,
  step: Step,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
): void {
  const look: Look = { palette: citizenPalette(who.cloak, who.hood, who.id), black, washes: true };
  const shapes = assemble(ABOARD, { head: headgear(step, who.hat) });
  drawPose(d, shapes, x, y, px, CITIZEN_TALL, face, seedOf(who.id, "aboard"), look);
}
