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
// Each family has its own carry and blows. The sheet also supplies the
// pickup, hit and down drawings, and the head seen over the landed deck.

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
  FIST,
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
  onAnchor,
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
  "limpContact",
  "limpPassing",
  "coil",
  "contact",
  "follow",
  "backCoil",
  "backContact",
  "backFollow",
  "maulLift",
  "maulTop",
  "maulContact",
  "maulFollow",
  "thrustCoil",
  "thrustContact",
  "thrustFollow",
  "draw",
  "loose",
  "guard",
  "hit",
  "fall",
  "stoop",
  "down",
  "take",
  "kneel",
] as const;
const WORK_POSES = ["workPile", "workSeam", "workChest", "workGalley"] as const;
export type CitizenPose = (typeof CITIZEN_POSES)[number] | "deckDown" | (typeof WORK_POSES)[number];

/** The idle, walk and limp drawings: the weapon carried up, as each family carries it. */
export const CARRYING: readonly CitizenPose[] = [
  "stand",
  "shift",
  "rest",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "limpContact",
  "limpPassing",
];

/**
 * Drawings every family has: the above, guard and the hurt ones drawn from its own carry, and
 * `take`, the pickup, with the weapon low in the far hand.
 */
const SHARED: readonly CitizenPose[] = [
  ...CARRYING,
  "guard",
  "hit",
  "fall",
  "stoop",
  "down",
  "deckDown",
  "take",
  "kneel",
];

/** A blow's beats: the wind-up held, the drawing it lands on, the follow-through. */
type Beat = "wind" | "strike" | "after";
const BEAT: Partial<Record<CitizenPose, Beat>> = {
  coil: "wind",
  backCoil: "wind",
  maulLift: "wind",
  maulTop: "wind",
  thrustCoil: "wind",
  draw: "wind",
  contact: "strike",
  backContact: "strike",
  maulContact: "strike",
  thrustContact: "strike",
  loose: "strike",
  follow: "after",
  backFollow: "after",
  maulFollow: "after",
  thrustFollow: "after",
};

/**
 * Each family's own blow drawings (art.md, section 9): the blade's forehand and backhand, the
 * maul's lift, top, contact and follow-through, the spear's thrust, the bow's draw and loose.
 * Empty hands throw the blade's blows.
 */
const BLOWS: Readonly<Record<Family, readonly CitizenPose[]>> = {
  blade: ["coil", "contact", "follow", "backCoil", "backContact", "backFollow"],
  maul: ["maulLift", "maulTop", "maulContact", "maulFollow"],
  spear: ["thrustCoil", "thrustContact", "thrustFollow"],
  bow: ["draw", "loose"],
};

/** For each family, its drawing for each beat of a blow. */
const BEATS: Readonly<Record<Family, Readonly<Record<Beat, CitizenPose>>>> = {
  blade: { wind: "coil", strike: "contact", after: "follow" },
  maul: { wind: "maulTop", strike: "maulContact", after: "maulFollow" },
  spear: { wind: "thrustCoil", strike: "thrustContact", after: "thrustFollow" },
  bow: { wind: "draw", strike: "loose", after: "loose" },
};

/** The drawings a family has on the sheet. */
export const drawingsOf = (family: Family | null): readonly CitizenPose[] => [
  ...SHARED,
  ...(family === null ? WORK_POSES : []),
  ...BLOWS[family ?? "blade"],
];

/**
 * The drawing a family shows for a pose name: its own, or for another family's blow, its own
 * drawing of the same beat, so a maul asked for `contact` lands on `maulContact` and never on
 * the blade's arc.
 */
export function drawingFor(name: CitizenPose, family: Family | null, px = 0): CitizenPose {
  if (name === "down" && px >= DECK_PX) return "deckDown";
  if (family === null && WORK_POSES.some((work) => work === name)) return name;
  const fam = family ?? "blade";
  if (SHARED.includes(name) || BLOWS[fam].includes(name)) return name;
  const beat = BEAT[name];
  if (!beat) throw new Error(`citizen ${name}: neither a drawing every family has nor a blow`);
  return BEATS[fam][beat];
}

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
  /** For a drawing from the family's carry, how it moves the carry. */
  readonly nudge?: Nudge;
  /** The same for one family, where it differs. */
  readonly by?: Partial<Record<Family, Nudge>>;
  /** For a blow: the near hand, absolutely, the far hand, and the weapon's turn. */
  readonly hands?: readonly [handN: P, handF: P, turn: number];
  /** The weapon's turn for one family, where it differs from the one in `hands`. */
  readonly turnBy?: Partial<Record<Family, number>>;
  /** Two-handed: the far hand on the haft this far down from the near one, instead of handF. */
  readonly grip?: number;
  /** Slides the weapon forward along the grip as the fighter takes the haft near its end. */
  readonly haftSlide?: number;
  readonly mood?: "set" | "hurt";
  readonly shadow?: readonly [number, number, number, number];
  readonly lying?: boolean;
}

/** The walk tips the body 10 degrees. */
const WALK = (10 * Math.PI) / 180;

// The hips are given for a crotch at 108 (placeFrame moves them to 110). A planted foot's ankle
// is 12 off the ground; building the sheet throws if a foot can't reach where its frame puts it.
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
  // One stride in four drawings, the body tipped 10 degrees. Contact: both legs long, the heel
  // down a stride ahead (16 px at 40 px) and the rear foot pushing off its toe, the body 2 px
  // low.
  walkContact: {
    hip: [4, -99],
    lean: 0.2,
    footN: [62, -12, -0.35],
    footF: [-41, -14, 0.51],
    sweep: 0.35,
    nudge: [[-3, 3], [-12, -1], 0.05],
  },
  // Down: the front foot flat and its knee taking the weight, the rear heel coming up.
  walkDown: {
    hip: [4, -98],
    lean: 0.15,
    footN: [34, -12, -0.05],
    footF: [-29, -20, 0.69],
    sweep: 0.42,
    nudge: [[-2, 2], [-6, 1], 0.02],
  },
  // Passing: the body at full height over the planted foot, the swing knee lifted.
  walkPassing: {
    hip: [10, -108],
    lean: WALK,
    footN: [3, -12, 0],
    footF: [46, -36, 0.28],
    sweep: 0.3,
    nudge: [[0, -1], [4, 0], 0],
  },
  // Up: high off the rear toe, the swing foot reaching forward.
  walkUp: {
    hip: [14, -108],
    lean: 0.19,
    footN: [-12, -22, 0.48],
    footF: [48, -25, -0.27],
    sweep: 0.36,
    nudge: [[-2, -3], [5, -1], -0.01],
  },
  // The limp lands on the near boot. The hips and shoulder drop over that same sole as the
  // far leg drags partway through on its toe.
  limpContact: {
    hip: [16, -90],
    lean: 0.4,
    tilt: -0.33,
    footN: [50, -12, 0],
    footF: [-61, -26, 0.69],
    sweep: 0.48,
    nudge: [[10, -3], [-11, -10], -0.14],
    by: {
      blade: [[10, -3], [-23, -10], -0.14],
      maul: [[45, -18], [0, 0], -0.2],
      spear: [[32, -8], [7, -3], -0.08],
      bow: [[-14, -28], [0, 0], 0.04],
    },
  },
  limpPassing: {
    hip: [46, -74],
    lean: 0.42,
    tilt: -0.46,
    footN: [50, -12, 0],
    footF: [-48, -29, 0.89],
    sweep: 0.4,
    nudge: [[10, -3], [-11, -10], -0.22],
    by: {
      blade: [[10, -3], [-28, -10], -0.22],
      maul: [[22, 10], [0, 0], -0.06],
      spear: [[8, -12], [-37, -32], -0.34],
      bow: [[-17, -36], [0, 0], 0.02],
    },
  },

  // The blade's forehand. Coil: the spine back 16 degrees, the blade raised over the head from
  // a hand in front of the brow, the shield up in front.
  coil: {
    hip: [-11, -101],
    lean: -0.28,
    tilt: 0.04,
    footN: [39, -12, 0.08],
    footF: [-40, -12, 0.17],
    sweep: 0.15,
    hands: [[29, -251], [44, -155], -0.2],
    mood: "set",
  },
  // Contact: a lunge, the rear leg straight, the chest thrown forward, the head up and the
  // blade at full reach.
  contact: {
    hip: [20, -102],
    lean: 0.3,
    tilt: -0.23,
    footN: [65, -12, -0.03],
    footF: [-24, -13, 0.29],
    sweep: 0.5,
    hands: [[130, -166], [-10, -147], 1.53],
    mood: "set",
  },
  // Follow: the blade carried down past the target, the rear foot dragged onto its toe.
  follow: {
    hip: [20, -102],
    lean: 0.38,
    tilt: -0.37,
    footN: [73, -12, 0],
    footF: [-33, -18, 0.5],
    sweep: 0.6,
    hands: [[99, -106], [-23, -130], 1.9],
    mood: "set",
  },
  // The backhand: the blade drawn across to the far hip under the raised shield, swung out
  // level, and carried on up.
  backCoil: {
    hip: [0, -102],
    lean: -0.28,
    tilt: -0.01,
    footN: [34, -12, 0.07],
    footF: [-39, -12, 0.01],
    sweep: 0.1,
    hands: [[-34, -120], [21, -173], -2.25],
    mood: "set",
  },
  backContact: {
    hip: [22, -100],
    lean: 0.28,
    tilt: -0.2,
    footN: [72, -12, 0],
    footF: [-32, -14, 0.2],
    sweep: 0.45,
    hands: [[120, -176], [-20, -128], 1.2],
    mood: "set",
  },
  backFollow: {
    hip: [20, -101],
    lean: 0.21,
    tilt: -0.36,
    footN: [79, -12, 0.07],
    footF: [-33, -15, 0.51],
    sweep: 0.55,
    hands: [[93, -230], [-32, -131], 0.52],
    mood: "set",
  },

  // The maul in both hands: lifted behind the shoulder, raised overhead, and swung down.
  maulLift: {
    hip: [-6, -101],
    lean: -0.28,
    footN: [40, -12, 0],
    footF: [-40, -12, 0.05],
    sweep: 0.1,
    hands: [[-46, -108], [0, 0], -1.6],
    grip: 30,
    haftSlide: 34,
    mood: "set",
  },
  maulTop: {
    hip: [-4, -101],
    lean: 0.13,
    tilt: -0.07,
    footN: [39, -12, -0.03],
    footF: [-34, -12, 0.04],
    sweep: 0.15,
    hands: [[70, -205], [0, 0], 0.32],
    grip: 38,
    haftSlide: 26,
    mood: "set",
  },
  maulContact: {
    hip: [15, -104],
    lean: 0.41,
    tilt: -0.33,
    footN: [65, -12, 0.07],
    footF: [-16, -12, 0.36],
    sweep: 0.5,
    hands: [[126, -153], [0, 0], 2.24],
    grip: 48,
    haftSlide: 42,
    mood: "set",
  },
  maulFollow: {
    hip: [24, -101],
    lean: 0.41,
    tilt: -0.32,
    footN: [76, -12, 0.09],
    footF: [-31, -19, 0.5],
    sweep: 0.6,
    hands: [[132, -146], [0, 0], 2.27],
    grip: 46,
    haftSlide: 45,
    mood: "set",
  },

  // The spear in both hands: drawn back level, thrust at full reach off a lunge, recovered.
  thrustCoil: {
    hip: [-12, -101],
    lean: -0.27,
    footN: [37, -12, -0.08],
    footF: [-38, -12, 0.09],
    sweep: 0.1,
    hands: [[-3, -126], [16, 9], 1.54],
    grip: 54,
    mood: "set",
  },
  thrustContact: {
    hip: [22, -101],
    lean: 0.29,
    tilt: -0.23,
    footN: [77, -12, -0.06],
    footF: [-33, -17, 0.21],
    sweep: 0.5,
    hands: [[137, -148], [-2, -6], 1.58],
    grip: 70,
    mood: "set",
  },
  thrustFollow: {
    hip: [15, -104],
    lean: 0.12,
    tilt: 0.02,
    footN: [68, -12, 0.02],
    footF: [-45, -19, 0.25],
    sweep: 0.25,
    hands: [[68, -115], [0, 0], 1.41],
    grip: 54,
    mood: "set",
  },

  // The bow: drawn to the cheek, and loosed.
  draw: {
    hip: [-4, -106],
    lean: 0.03,
    footN: [29, -12, -0.15],
    footF: [-35, -12, 0.11],
    sweep: 0.05,
    hands: [[126, -164], [15, -172], 0.1],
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

  // Guard, after any blow: the family's carry from a wider stance, the weapon a little forward.
  guard: {
    hip: [-2, -99],
    lean: 0.07,
    footN: [45, -12, -0.01],
    footF: [-35, -12, -0.01],
    sweep: 0.05,
    nudge: [[6, -5], [8, -11], 0.09],
    mood: "set",
  },
  // Struck: thrown back off the lead foot, the arms flung, the weapon still held.
  hit: {
    hip: [-21, -99],
    lean: -0.29,
    tilt: -0.37,
    footN: [32, -25, -0.41],
    footF: [-34, -12, -0.04],
    sweep: 0.18,
    nudge: [[0, -19], [-29, -33], -0.35],
    by: { spear: [[10, -12], [-22, -32], 0.89], bow: [[-1, 8], [9, -5], 0.32] },
    mood: "hurt",
  },
  // Falling the way it was struck, between hit and down.
  fall: {
    hip: [-40, -74],
    lean: -0.92,
    tilt: -0.31,
    footN: [43, -31, -0.55],
    footF: [-17, -12, 0.1],
    sweep: 0.1,
    nudge: [[-2, -28], [-4, -34], -0.32],
    mood: "hurt",
    shadow: [-120, 70, 44, 16],
  },
  // Hurt and standing: bent over the wound with the far hand at its side, the head up and the
  // weapon still forward, never leant on.
  stoop: {
    hip: [-6, -82],
    lean: 1.2,
    tilt: -0.65,
    footN: [37, -12, 0],
    footF: [-27, -12, 0],
    sweep: 0.02,
    nudge: [[-27, -75], [7, -30], -0.69],
    by: {
      maul: [[-8, -96], [0, 0], -0.99],
      spear: [[-26, -108], [47, -46], 0.1],
      bow: [[-23, -118], [33, 50], -0.44],
    },
  },
  // Lying on its back, the weapon on the ground by it. Lifted onto the ground as drawn.
  down: {
    hip: [5, -30],
    lean: -1.54,
    tilt: -0.3,
    footN: [103, -44, -1.44],
    footF: [92, -36, -1.43],
    sweep: 0,
    nudge: [[-43, 0], [4, 0], -0.38],
    by: {
      maul: [[-10, 6], [10, 6], -1],
      spear: [[-74, 6], [10, 6], 0],
      bow: [[-63, 6], [10, 6], 0],
    },
    mood: "hurt",
    shadow: [-140, 132, 36, 12],
    lying: true,
  },
  // At deck size the near knee is up, the arm falls away, and the cheek faces the paper.
  deckDown: {
    hip: [5, -32],
    lean: -Math.PI / 2,
    tilt: 0.8,
    footN: [76, -12, -0.08],
    footF: [101, -28, -1.42],
    hands: [[-10, -18], [-45, -25], Math.PI / 2],
    sweep: 0,
    mood: "hurt",
    shadow: [-140, 145, 36, 12],
    lying: true,
  },
  // A pickup (docs/art.md, section 10, Loot, rule 7): bent a little at the waist toward the drop
  // with the back straight and the head up, so it does not read as `stoop`; the near arm out and
  // down to the drop, the weapon held low in the far hand. The blade and the bow hang point down;
  // the maul and the spear are too long for that and trail up behind, the spear's butt clear of
  // the ground.
  take: {
    hip: [8, -102],
    lean: 0.5,
    tilt: -0.45,
    footN: [52, -12, 0],
    footF: [-36, -14, 0.3],
    sweep: 0.2,
    hands: [[104, -44], [-6, -84], 2.4],
    turnBy: { maul: -0.7, spear: -0.7, bow: 2.6 },
  },
  workPile: {
    hip: [-12, -91],
    lean: 0.62,
    tilt: -0.64,
    footN: [32, -12, 0],
    footF: [-45, -12, 0.12],
    sweep: 0.24,
    hands: [[76, -30], [98, -37], 0],
  },
  workSeam: {
    hip: [1, -103],
    lean: 0.24,
    footN: [39, -12, 0],
    footF: [-43, -12, 0.2],
    sweep: 0.36,
    hands: [[61, -131], [83, -106], 0],
  },
  workChest: {
    hip: [-7, -56],
    lean: 0.34,
    tilt: -0.28,
    footN: [62, -12, 0],
    footF: [-56, -19, 1.31],
    sweep: 0.05,
    hands: [[72, -38], [89, -46], 0],
  },
  // One boot flat out front, the rear knee and toe on the ground.
  kneel: {
    hip: [-12, -57],
    lean: 0.6,
    tilt: -0.18,
    footN: [43, -12, 0],
    footF: [-72, -20, 1.1],
    sweep: 0,
    hands: [[101, -35], [89, -46], 0],
  },
  workGalley: {
    hip: [0, -107],
    lean: 0.16,
    tilt: 0.12,
    footN: [39, -12, 0],
    footF: [-35, -12, 0.12],
    sweep: 0.1,
    hands: [[66, -139], [12, -102], 0],
  },
};

/** On `take` the weapon is in the far hand, and the near hand is the one that reaches. */
const REACHES: ReadonlySet<CitizenPose> = new Set(["take"]);

/**
 * The bow's drawing for each pose. The archer holding a wound or lying down has let go of the
 * string.
 */
function bowDrawing(p: CitizenPose): "ready" | "drawn" | "loosed" {
  if (p === "draw") return "drawn";
  if (p === "loose" || FRAMES[p].lying || p === "stoop" || p === "kneel") return "loosed";
  return "ready";
}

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

/** A worker's two grips and the direction of the tool, in sheet coordinates. */
export interface Work {
  readonly near: P;
  readonly far: P;
  readonly angle: number;
  readonly tool: "hammer" | "pole" | "ladle" | "pick" | "scrap" | null;
}

/** A drawing's joints, for measuring a stance. */
export const citizenJoints = (name: CitizenPose, family: Family | null, coat: Coat): Joints =>
  placeFrame(drawingFor(name, family), family, coat).j;

/** The joints of a frame for a family, the weapon's turn and the far fist's place. */
function placeFrame(name: CitizenPose, family: Family | null, coat: Coat, work?: Work): Placed {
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
    turn = f.turnBy?.[fam] ?? turn;
    if (family === "bow" && (name === "draw" || name === "loose"))
      grip = name === "draw" ? handF : null;
    else if (family && f.grip) {
      handF = sub(handN, mul(dirOf(turn), f.grip));
      grip = handF;
    }
  } else {
    const carryNudge = family === null ? undefined : f.by?.[family];
    const [dn, df, dt] = carryNudge ?? f.nudge ?? [[0, 0], [0, 0], 0];
    handN = body(c.n[0] + dn[0], c.n[1] + dn[1]);
    turn = c.turn + c.follows * f.lean + dt;
    // Lying, the far hand has let go and lies by its side.
    if (f.lying) handF = body(c.f[0] + df[0], c.f[1] + df[1]);
    else if (family && c.both) {
      handF = sub(handN, mul(dirOf(turn), c.both));
      grip = handF;
    } else if (family === "bow" && name !== "stoop") {
      const [kx, ky] = NOCK.ready;
      handF = add(handN, [
        kx * Math.cos(turn) - ky * Math.sin(turn),
        kx * Math.sin(turn) + ky * Math.cos(turn),
      ]);
      grip = handF;
    } else handF = body(c.f[0] + df[0], c.f[1] + df[1]);
  }
  const shoulderOut = (CUTS[coat].shoulder * HEAD_W) / 2;
  const j = joints(
    hip,
    f.lean,
    f.tilt ?? 0,
    f.footN,
    f.footF,
    work?.near ?? handN,
    work?.far ?? handF,
    shoulderOut,
  );
  // A foot short of where its frame puts it floats, and a fist short of the haft holds air.
  const gap = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const where = `citizen ${name}, ${family ?? "empty hands"}, coat ${coat}`;
  const nearShort = gap(j.ankleN, [f.footN[0], f.footN[1]]);
  const farShort = gap(j.ankleF, [f.footF[0], f.footF[1]]);
  if (nearShort > 1) unreachable(`${where}: the near foot stops ${nearShort.toFixed(1)} short`);
  if (farShort > 1) unreachable(`${where}: the far foot stops ${farShort.toFixed(1)} short`);
  // A fist within most of its own width of the haft or string still closes on it.
  if (grip && gap(j.handF, grip) > FIST * 0.8)
    unreachable(`${where}: the far hand stops ${gap(j.handF, grip).toFixed(1)} short of the grip`);
  // The hands as the arms reach them.
  if (grip) grip = j.handF;
  return { j, turn, grip };
}

function unreachable(m: string): never {
  throw new Error(m);
}

/** Where the mark sits on the surcoat's chest, in the body's frame from the hips. */
const MARK_AT: P = [10, -44];
/** Where the quiver hangs on the back, from the shoulder line's middle. */
const QUIVER_AT: P = [-16, 34];

/** Where the haul bundle hangs, between the shoulder blades, from the shoulder line's middle. */
const PACK_AT: P = [-38, 34];

/** One pose of a body: its shapes, and its anchors for the parts. */
function makePose(name: CitizenPose, family: Family | null, coat: Coat, work?: Work): Pose {
  const f = FRAMES[name];
  const { j, turn, grip } = placeFrame(name, family, coat, work);
  const shapes = bodyShapes({ j, sweep: f.sweep, shadow: f.shadow, lying: f.lying }, coat);
  const eye = add(j.head, rotate(EYE_AT, j.tilt));
  const handTurn = turnOf(sub(j.handF, j.elF));
  const reach = REACHES.has(name);
  const weapon = f.haftSlide ? add(j.handN, mul(dirOf(turn), f.haftSlide)) : j.handN;
  const anchors: Record<string, Anchor> = {
    head: { x: j.head[0], y: j.head[1], turn: j.tilt, after: "eye" },
    face: { x: eye[0], y: eye[1], turn: j.tilt, after: "head", drawing: f.mood ?? "calm" },
    // Reaching, the weapon is in the far hand, over the body and under the near arm, and `grip`
    // marks the near hand, where a pole picked up is held.
    hand: reach
      ? { x: j.handF[0], y: j.handF[1], turn, after: "eye" }
      : { ...at(weapon), turn, after: "nearCuff" },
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
      // Falling, it lies along the back rather than standing off it.
      turn: f.lean - (name === "fall" ? 0 : 0.4),
      after: "capeShadeBack",
    },
    // Over the tunic's back and under the far shoulder, the head and the near arm, so the bundle
    // stands out of the back's line.
    pack: f.lying
      ? // Lying, the bundle is set down beyond its head, upright; citizenShapes stands it on the
        // ground by the sack's own foot, at any fill.
        { x: j.head[0] - 40, y: 0, turn: 0, after: "shadowBack" }
      : { ...at(inBody(j, j.sC, PACK_AT[0], PACK_AT[1])), turn: f.lean, after: "tunicHem" },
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

/** Every drawing on the sheet: each coat is one kind, holding each family's drawings. */
export const CITIZEN: Sheet = Object.fromEntries(
  COATS.map((coat) => {
    const poses: Record<string, Pose> = {};
    for (const family of [...FAMILIES, null])
      for (const name of drawingsOf(family))
        poses[key(name, family)] = makePose(name, family, coat);
    checkKind(`citizen in coat ${coat}`, poses);
    return [coat, poses];
  }),
) as unknown as Sheet;

/** A body's pose: the family's own drawing for the name (drawingFor). */
export function citizenPose(name: CitizenPose, family: Family | null, coat: Coat): Pose {
  return CITIZEN[coat][key(drawingFor(name, family), family)] as Pose;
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
  readonly ore?: boolean;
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
  if (h.ore) {
    // The cut faces break the sack's round outline, above the strap.
    out.push(
      S(
        "oreBack",
        "fill",
        "oreShade",
        [
          [cx - 40, mouth + 15, true],
          [cx - 46, mouth - 17, true],
          [cx - 28, mouth - 40, true],
          [cx - 9, mouth - 24, true],
          [cx - 9, mouth + 12, true],
        ],
        { line: true },
      ),
      S(
        "oreFront",
        "fill",
        "ore",
        [
          [cx - 21, mouth + 12, true],
          [cx - 16, mouth - 18, true],
          [cx + 3, mouth - 35, true],
          [cx + 22, mouth - 19, true],
          [cx + 12, mouth + 12, true],
        ],
        { line: true },
      ),
      S("oreFace", "fill", "oreShade", [
        [cx + 3, mouth - 35, true],
        [cx + 22, mouth - 19, true],
        [cx + 12, mouth + 12, true],
        [cx - 1, mouth + 12, true],
      ]),
    );
  } else if (full)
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
export const haulKey = (h: Haul): string =>
  `${h.fill}${h.pennants
    .slice(0, PENNANTS)
    .map((r) => (r === 3 ? "u" : "r"))
    .join("")}${h.ore ? "o" : ""}`;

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
    ore: 0x9ebdc3,
    oreShade: 0x628995,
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
  work?: Work,
  stowed?: Family,
): Shape[] {
  const own = drawingFor(name, k.family);
  const p = work ? makePose(own, null, k.coat, work) : citizenPose(own, k.family, k.coat);
  const mood = p.anchors.face?.drawing as keyof typeof EXPRESSIONS | undefined;
  const parts: Record<string, readonly Shape[] | undefined> = {
    face: EXPRESSIONS[mood ?? "calm"].shapes,
    head: headgear(k.head, crestId),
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
  if (fam === "bow" || stowed === "bow") parts.back = quiver(k.base);
  if (stowed) {
    const a = p.anchors.back as Anchor;
    if (stowed === "blade") {
      const hip = p.anchors.mark as Anchor;
      const length = [78, 104, 130][k.base] as number;
      parts.stowed = [
        S("scabbard", "fill", "leatherDeep", [
          [-5, -15, true],
          [5, -15, true],
          [5, length - 7, true],
          [0, length, true],
          [-5, length - 7, true],
        ]),
      ];
      anchors.stowed = { x: hip.x - 19, y: hip.y + 34, turn: -0.62, after: "tunicHem" };
    } else {
      const weapon = WEAPONS[stowed][k.base];
      parts.stowed = (weapon?.held ?? weapon?.loosed)?.shapes;
      anchors.stowed = {
        x: a.x - (stowed === "spear" ? 39 : 23),
        y: a.y - (stowed === "spear" ? 32 : 0),
        turn: -0.32,
        after: "shadowBack",
      };
    }
  }
  if (work?.tool === "scrap") {
    parts.hand = [
      S(
        "scrap",
        "fill",
        "iron",
        [
          [-19, -5, true],
          [12, -15, true],
          [28, -3, true],
          [18, 8, true],
          [-16, 9, true],
        ],
        { line: true },
      ),
    ];
  } else if (work?.tool) {
    const a = p.anchors.hand as Anchor;
    const up = dirOf(work.angle);
    const along = (work.near[0] - a.x) * up[0] + (work.near[1] - a.y) * up[1];
    const end =
      work.tool === "ladle" ? 65 : Math.max(22, (work.tool === "pole" ? 120 : 78) + along);
    const half = work.tool === "pole" ? 3 : 4;
    parts.hand = [
      S("workHaft", "fill", "wood", [
        [-half, 17, true],
        [-half, -end, true],
        [half, -end, true],
        [half, 17, true],
      ]),
    ];
    if (work.tool === "hammer")
      parts.hand = [
        ...parts.hand,
        S("workHead", "fill", "iron", [
          [-19, -end + 12, true],
          [-19, -end - 12, true],
          [19, -end - 12, true],
          [19, -end + 12, true],
        ]),
      ];
    if (work.tool === "pick")
      parts.hand = [
        ...parts.hand,
        S(
          "pickHead",
          "fill",
          "iron",
          [
            [-36, -end + 14, true],
            [-14, -end - 5, true],
            [14, -end - 7, true],
            [34, -end + 10, true],
            [10, -end + 3, true],
            [-12, -end + 5, true],
          ],
          { line: true },
        ),
      ];
    if (work.tool === "ladle")
      parts.hand = [
        ...parts.hand,
        S(
          "workBowl",
          "fill",
          "iron",
          [
            [-8, -end + 6],
            [-13, -end - 5],
            [-7, -end - 13],
            [5, -end - 15],
            [12, -end - 7],
            [10, -end + 3],
          ],
          { line: true },
        ),
      ];
    anchors.hand = { ...a, turn: work.angle };
  }
  if (fam) {
    const drawings = WEAPONS[fam][k.base] as Readonly<Record<string, Pose>>;
    const which = fam === "bow" ? bowDrawing(own) : "held";
    parts.hand = (drawings[which] ?? drawings.held)?.shapes;
    if (own === "kneel" && parts.hand) {
      const weapon = {
        x: fam === "spear" ? -124 : -88,
        y: 0,
        turn: -Math.PI / 2,
        after: "shadowBack",
      };
      anchors.hand = { ...weapon, y: -lowest(onAnchor(parts.hand, weapon)) };
    } else if (own === "deckDown" && parts.hand) {
      // The spear lies along the far side, with its head and pennon clear of the helm.
      const weapon =
        fam === "spear"
          ? { x: -30, y: 0, turn: -Math.PI / 2 + 0.065, after: "shadowBack" }
          : { x: 102, y: 0, turn: Math.PI / 2, after: "nearCuff" };
      anchors.hand = { ...weapon, y: -lowest(onAnchor(parts.hand, weapon)) };
    } else if (fam === "spear") {
      // The spear slides in the hand so its butt, corners and all, is never under the feet. On
      // the move it is carried with the butt 4 px off the ground at 40 px, not planted like a staff.
      const a = p.anchors.hand as Anchor;
      const d = dirOf(a.turn);
      const butt = a.y - d[1] * SPEAR_BUTT + 6 * Math.abs(d[0]);
      const clear = own.startsWith("walk") || own.startsWith("limp") ? 24 : 0;
      const lift = Math.max(0, butt + clear) / Math.max(0.2, -d[1]);
      anchors.hand = { ...a, x: a.x + d[0] * lift, y: a.y + d[1] * lift };
    }
    if (p.anchors.grip?.drawing === "held") parts.grip = farFist(k.coat);
  }
  // Preserve the small outline by lifting it as a unit. At deck size the heel and the
  // coat stay planted, and the far shoulder and kit flatten where they meet the ground.
  const lying = FRAMES[own].lying;
  const body = lying ? assemble(p, parts, anchors) : [];
  const lift = own === "down" ? lowest(body) : 0;
  const pose = lift > 0 ? lifted(p, lift) : p;
  if (lift > 0)
    for (const [n, a] of Object.entries(anchors))
      if (a && n !== "pack") anchors[n] = { ...a, y: a.y - lift };
  // Set down, the bundle stands on the ground whatever its size.
  const pack = bundleShapes(haul);
  if (lying && anchors.pack) {
    let x = anchors.pack.x;
    if (own === "deckDown" && pack.length) {
      const left = Math.min(...body.filter((s) => s.role !== "shadow").flatMap(xs));
      const right = Math.max(...pack.flatMap(xs));
      x = left - right - 12;
    }
    anchors.pack = { ...anchors.pack, x, y: -lowest(pack) };
  }
  const shapes = assemble(pose, { ...parts, pack }, anchors);
  return own === "deckDown"
    ? shapes.map((s) =>
        s.role === "shadow" ? s : { ...s, pts: s.pts.map((v, i) => (i % 2 ? Math.min(0, v) : v)) },
      )
    : shapes;
}

const xs = (s: Shape): number[] => s.pts.filter((_, i) => i % 2 === 0);

/** How far below the line of the feet a drawing reaches, its shadow aside. */
function lowest(shapes: readonly Shape[]): number {
  let y = 0;
  for (const s of shapes)
    if (s.role !== "shadow")
      for (let i = 1; i < s.pts.length; i += 2) y = Math.max(y, s.pts[i] as number);
  return y;
}

/** A pose's body raised by `dy`, its shadow left on the ground. */
function lifted(p: Pose, dy: number): Pose {
  return {
    anchors: p.anchors,
    shapes: p.shapes.map((s) =>
      s.role === "shadow" ? s : { ...s, pts: s.pts.map((v, i) => (i % 2 ? v - dy : v)) },
    ),
  };
}

/**
 * citizenShapes, kept: a crowd draws the same few hundred drawings over and over, and building
 * one re-runs `assemble`. Everything that picks the drawing is in the key.
 */
const SHAPES = new Map<string, readonly Shape[]>();
export function cachedShapes(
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
  // Two names for one drawing are one drawing: the same shapes and the same pen.
  const own = drawingFor(name, k.family, px);
  drawPose(
    d,
    cachedShapes(own, k, who.hat, who.id % 4, haul),
    x,
    y,
    px,
    CITIZEN_TALL,
    face,
    seedOf(who.id, own),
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
  const shapes = aboardShapes(step, who.hat);
  drawPose(d, shapes, x, y, px, CITIZEN_TALL, face, seedOf(who.id, "aboard"), look);
}

export const aboardShapes = (step: Step, hat: number): Shape[] =>
  assemble(ABOARD, { head: headgear(step, hat) });

/** The head and its gear, in the same coordinates as the full drawing. */
export function headShapes(shapes: readonly Shape[], step: Step, hat: number): Shape[] {
  const names = new Set(headgear(step, hat).map((s) => s.name));
  return shapes.filter((s) => s.name === "head" || names.has(s.name));
}

/** Where a carried pole is anchored in the drawing, in sheet units facing right. */
export function poleAnchor(name: CitizenPose, kit: Kit, inHand: boolean): Anchor {
  const p = citizenPose(name, kit.family, kit.coat);
  return (inHand ? p.anchors.grip : p.anchors.pack) as Anchor;
}
