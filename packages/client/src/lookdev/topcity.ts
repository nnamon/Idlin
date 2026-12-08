// The city from above (docs/art.md, section 7): one machine on eight
// splayed legs, seen from the south and above by the lean of section 4, with
// its deck open to the viewer. The same drawing at every size: in transit at
// 66 px a tile with the walls up and the furniture in full, on a landing at
// 30 or 23 px with the walls dropped and each room down to its largest piece.
//
// Hull-local units are tiles from the middle of the hull: x along it, stern
// at -7.5 and prow at +7.6; y across it, negative on the far side; z up from
// the ground. A flat shape is drawn at BACK of its depth and a height at UP.

import { type Act, GAIT_SECONDS, poseAt, type Spot, SWING } from "./city.ts";
import { BLOW, CONTOUR, type Draw, FORM, HAIR, HEAVY, INK, PAPER, shade } from "./draw.ts";
import { type Look, type Pose, pose } from "./figure.ts";
import { area2, clamp, easeInOut, hash, lerp, mix, ring, smooth } from "./geom.ts";
import {
  deckFigure,
  drawLiveCitizen,
  figureHead,
  galleyFigure,
  LANDED_HEAD_SIZE,
  type LiveFigure,
} from "./live-citizen.ts";
import { BACK, figureBox, headBox, inside, OXIDE, SHADOW, UP } from "./stage.ts";

export const TIMBER = 0xc9a36b;
export const CANVAS = 0xe7dcc0;
export const IRON = 0x5b5048;
export const BRASS = 0xd2a24c;
export const LAMP = 0xf6cf6a;
const LAND = 0xa9b4b0;

/** The deck's outline, hull-local: 15 tiles by 6, pointed at the prow, blunt at the stern. */
export const HULL = [
  -7.5, 0, -7.2, -2.2, -6.2, -2.9, 3.8, -3.0, 6.4, -1.8, 7.6, 0, 6.4, 1.8, 3.8, 3.0, -6.2, 2.9,
  -7.2, 2.2,
];
const NEAR_SIDE: readonly (readonly [number, number])[] = [
  [-7.5, 0],
  [-7.2, 2.2],
  [-6.2, 2.9],
  [3.8, 3.0],
  [6.4, 1.8],
  [7.6, 0],
];
/** How deep the hull's side is below the deck, in tiles. */
export const HULL_DEEP = 1.25;
/** The belly's height off the ground walking and parked. */
export const BELLY_WALK = 0.9;
export const BELLY_PARKED = 0.5;
export const MAST_HIGH = 3.5;
/** On the wide frame the mast stands taller, so its head is over a tile above the far knees. */
export const WIDE_MAST = 4.6;
export const MAST_AT = { x: 0.2, y: 0 } as const;
/** The crow's nest stands low enough that the lookout's hat is under the lantern at the mast's head. */
export const NEST_HIGH = 1.85;

/** The lantern at the mast's head on screen, for keeping tags off it. */
export function lanternAt(c: {
  ox: number;
  oy: number;
  T: number;
  t: number;
  gait: number;
  walk: number;
  settle: number;
}): [number, number] {
  const ride = hullRide(c.t, c.gait, c.walk, c.settle);
  const H = ride.belly + HULL_DEEP;
  return [
    c.ox + MAST_AT.x * c.T + ride.sway * 0.4 * c.T,
    c.oy - (H + MAST_HIGH) * UP * c.T + 0.1 * c.T,
  ];
}

/** The fitting and its light in screen space, ordered from the mast's foot on the deck. */
export function mastLantern(c: Where) {
  const [x, y] = lanternAt(c);
  const size = Math.max(5, 0.26 * c.T);
  const footY = c.oy - (hullRide(c.t, c.gait, c.walk, c.settle).belly + HULL_DEEP) * UP * c.T;
  const mastX = c.ox + MAST_AT.x * c.T;
  const topY = y - 0.1 * c.T;
  const mast: [number, number, number, number, number, number, number, number] = [
    mastX - 0.12 * c.T,
    footY,
    mastX - 0.08 * c.T,
    topY,
    mastX + 0.08 * c.T,
    topY,
    mastX + 0.12 * c.T,
    footY,
  ];
  const glass = [
    x - size * 0.7,
    y - size * 0.75,
    x + size * 0.7,
    y - size * 0.75,
    x + size * 0.6,
    y + size * 0.75,
    x - size * 0.6,
    y + size * 0.75,
  ];
  const cap = [
    x - size * 0.85,
    y - size * 0.75,
    x,
    y - size * 1.15,
    x + size * 0.85,
    y - size * 0.75,
  ];
  const base = [
    x - size * 0.75,
    y + size * 0.72,
    x + size * 0.75,
    y + size * 0.72,
    x + size * 0.75,
    y + size * 0.95,
    x - size * 0.75,
    y + size * 0.95,
  ];
  return { x, y, size, footY, mast, glass, cap, base };
}

/** The mast's stays on screen as segments (x0, y0, x1, y1, …), which no tag's leader may cross. */
export function stayLines(c: {
  ox: number;
  oy: number;
  T: number;
  t: number;
  gait: number;
  walk: number;
  settle: number;
}): number[] {
  const ride = hullRide(c.t, c.gait, c.walk, c.settle);
  const H = ride.belly + HULL_DEEP;
  const P = (x: number, y: number, z: number): [number, number] => [
    c.ox + x * c.T,
    c.oy + y * BACK * c.T - z * UP * c.T,
  ];
  const m1 = P(MAST_AT.x, 0, H + MAST_HIGH);
  const out: number[] = [];
  for (const [x, y] of STAY_FEET)
    out.push(m1[0], m1[1] + 0.55 * c.T, ...P(x, y * halfWidth(x) * 0.97, H + 0.28));
  return out;
}

const STAY_FEET = [
  [-7.17, -1],
  [6.45, -1],
  [-6.2, 1],
  [3.8, 1],
] as const;

/** Half the hull's width at `x` along it. */
export function halfWidth(x: number): number {
  for (let i = 0; i + 1 < NEAR_SIDE.length; i++) {
    const [x0, y0] = NEAR_SIDE[i] as readonly [number, number];
    const [x1, y1] = NEAR_SIDE[i + 1] as readonly [number, number];
    if (x >= x0 && x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0 || 1));
  }
  return 0;
}

// ---------------------------------------------------------------- the gait

interface LegDef {
  readonly x: number;
  readonly side: 1 | -1;
  readonly phase: number;
  /** How far across from the hull's middle line its foot comes down, in tiles. */
  readonly reach: number;
  /** Parking: when its short step outward starts and ends, in seconds from the start of the settle. */
  readonly plant: readonly [number, number];
}

/**
 * How long parking takes: `settle` runs from 0 to 1 over this many seconds. The far legs plant
 * one at a time in the first 1.2 s, the hull settles from 1.7 s to the end, and the near legs plant
 * from 2.8 s, late enough that the reveal's pull-back has each near foot inside the frame as it
 * comes down (the art brief on #439, section 4).
 */
export const SETTLE_SECONDS = 3.7;
const HULL_SETTLES = [1.7, 3.7] as const;

/**
 * Four legs a side; the phases keep at least five feet on the ground. Feet
 * come down seven tiles across from the hull's middle line. The two middle
 * legs on the far side reach further, as a spider's middle legs do, so that
 * their feet stand clear above the far walls and the stack in the close-up
 * instead of behind them.
 */
export const LEGS: readonly LegDef[] = [
  { x: -5.4, side: 1, phase: 0, reach: 7, plant: [2.8, 3.02] },
  { x: -2.2, side: 1, phase: 0.5, reach: 7, plant: [2.86, 3.08] },
  { x: 1.4, side: 1, phase: 0.25, reach: 7, plant: [3.04, 3.4] },
  { x: 4.4, side: 1, phase: 0.75, reach: 7, plant: [3.09, 3.55] },
  { x: -5.4, side: -1, phase: 0.625, reach: 7, plant: [0, 0.45] },
  { x: -2.2, side: -1, phase: 0.125, reach: 9.2, plant: [0.25, 0.7] },
  { x: 1.4, side: -1, phase: 0.875, reach: 9.2, plant: [0.5, 0.95] },
  { x: 4.4, side: -1, phase: 0.375, reach: 7, plant: [0.75, 1.2] },
];

const WINCH_AT = { x: -1.05, y: 0.95, rise: 0.25 };

/** The mouth of the winch, on the same projection as its drum. */
export function winchMouth(
  c: Pick<TopCity, "ox" | "oy" | "T" | "t" | "gait" | "walk" | "settle">,
): [number, number] {
  const H = hullRide(c.t, c.gait, c.walk, c.settle).belly + HULL_DEEP;
  return [c.ox + WINCH_AT.x * c.T, c.oy + (WINCH_AT.y * BACK - (H + WINCH_AT.rise) * UP) * c.T];
}

/** How far a foot travels in a step, in tiles, and the city's walking speed in tiles a second. */
export const STEP_TILES = 1.7;
export const WALK_SPEED = STEP_TILES / (GAIT_SECONDS * (1 - SWING));

export interface Foot {
  /** Hull-local, on the ground (y before BACK). */
  x: number;
  y: number;
  lift: number;
  /** Seconds since it came down; 99 while it is in the air. */
  planted: number;
}

/**
 * Where a leg's foot is. `gait` counts gait cycles walked; `walk` is 1 while
 * walking and falls to 0 as the city halts; `settle` 0 to 1 is the parking,
 * over SETTLE_SECONDS, in which each leg takes one short step outward when
 * its `plant` says. A `settle` past 1 is time after parking, so the footfalls
 * fade.
 */
export function footAt(leg: LegDef, gait: number, walk: number, settle: number): Foot {
  const out = Math.sign(leg.x) || 1;
  const rx = leg.x * 1.6 + out * 2.0;
  const ry = leg.side * leg.reach;
  const u = (((gait + leg.phase) % 1) + 1) % 1;
  let dx: number;
  let lift = 0;
  let planted = 99;
  if (u < SWING) {
    const k = u / SWING;
    dx = lerp(-STEP_TILES / 2, STEP_TILES / 2, easeInOut(k));
    lift = Math.sin(Math.PI * k) ** 0.8 * 0.55;
  } else {
    const k = (u - SWING) / (1 - SWING);
    dx = lerp(STEP_TILES / 2, -STEP_TILES / 2, k);
    planted = (u - SWING) * GAIT_SECONDS;
  }
  const s = settle * SETTLE_SECONDS;
  const turn = clamp((s - leg.plant[0]) / (leg.plant[1] - leg.plant[0]));
  const step = easeInOut(turn);
  const hop = Math.sin(Math.PI * turn) * 0.45;
  return {
    x: rx + dx + out * 0.5 * step,
    y: ry + leg.side * 0.6 * step,
    lift: lift * walk + hop,
    planted: walk > 0.5 ? planted : turn > 0 && turn < 1 ? 99 : turn >= 1 ? s - leg.plant[1] : 99,
  };
}

/** How the hull rides: its belly's height, dipping toward lifted legs, and how hung things swing. */
export function hullRide(
  t: number,
  gait: number,
  walk: number,
  settle: number,
): { belly: number; sway: number } {
  let dip = 0;
  let sway = 0;
  for (const leg of LEGS) {
    const f = footAt(leg, gait, walk, settle);
    dip += (f.lift / 0.55) * (leg.side > 0 ? 0.05 : 0.03);
    sway += ring(f.planted, 5.2, 1.5) * (leg.x > 0 ? 1 : -1) * 0.1;
  }
  const parked = hullParked(settle);
  const breath = Math.sin(t * 1.3) * 0.015 * parked;
  return { belly: lerp(BELLY_WALK, BELLY_PARKED, easeInOut(parked)) - dip + breath, sway };
}

/** How far the hull has settled between its knees, 0 to 1, at `settle` of the parking. */
export function hullParked(settle: number): number {
  return clamp((settle * SETTLE_SECONDS - HULL_SETTLES[0]) / (HULL_SETTLES[1] - HULL_SETTLES[0]));
}

// ---------------------------------------------------------------- stations

export interface Station extends Spot {
  /** Height above the deck, for the crow's nest. */
  readonly z: number;
}

const st = (x: number, y: number, act: Act, face = 1, range = 0, z = 0): Station => ({
  x,
  y,
  act,
  face,
  range,
  z,
});

/** What a worker's tool works on, in hull tiles and height above the deck. */
interface Worked {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
/** The firebox's door on the boiler's near face. */
const FIREBOX: Worked = { x: -5.0, y: 0.05, z: 0.25 };
/** Where the anvil stands, at the height of its waist: clear of the bellows, toward the bench. */
const ANVIL: Worked = { x: -2.45, y: -0.75, z: 0.42 };
/**
 * Where the hammer strikes: on the anvil's flat face over its waist, a twelfth of a tile toward the
 * horn from the face's middle. Struck there, the smith with more than forty aboard stands clear of
 * the crowd's lattice by more than a figure's width (crowdStations).
 */
const ANVIL_FACE: Worked = { x: ANVIL.x, y: ANVIL.y, z: ANVIL.z + 0.0675 };
const STOVE: Worked = { x: 2.4, y: -1.95, z: 0.4 };
const POT_OPENING: Worked = { ...STOVE, x: STOVE.x + 0.1, z: STOVE.z + 0.34 / UP };

/**
 * Where the end of a worker's tool is from its feet in the deck's work poses (`workPose`), facing
 * the way it faces, in its own heights: the stoker's rod end at the middle of its thrust, and the
 * bottom of the smith's hammer as it strikes.
 */
const TOOL_END: Readonly<Partial<Record<Act, readonly [number, number]>>> = {
  stoke: [0.903, 0.446],
  smith: [0.723, 0.327],
  cook: [0.62, 0.56],
};
/** What the tool's end goes to: a sixth of a tile through the firebox door, the anvil's face. */
const WORKS_ON: Readonly<Partial<Record<Act, Worked>>> = {
  stoke: { ...FIREBOX, x: FIREBOX.x - 0.15 },
  smith: ANVIL_FACE,
  cook: POT_OPENING,
};
/** The transit's citizen height with 40 or fewer aboard (deck.ts), and its tile in pixels. */
const NEAR_SIZE = 120;
const NEAR_T = 100;
/** Its citizen height with more than forty aboard (transitSize in deck.ts). */
const CROWD_SIZE = 76;

/**
 * Where a worker stands, in hull tiles, for its tool's end to be on what it works at a citizen's
 * height `size` and `T` pixels a tile: the stoker's rod in the firebox door, the smith's hammer
 * on the anvil's face. Null for the other acts, which stand at their station.
 */
export function workSpot(
  act: Act,
  face: number,
  size: number,
  T: number,
): readonly [number, number] | null {
  const end = TOOL_END[act];
  const on = WORKS_ON[act];
  if (!end || !on) return null;
  // No farther off than at the near size: where figures are larger against the tiles, as on the
  // raid's frame, it keeps to its room, out of the bunks and off the bench, and its tool's end goes
  // a little past the middle of what it works.
  const k = Math.min(size / T, NEAR_SIZE / NEAR_T);
  const x = on.x - face * end[0] * k;
  // On the crowded deck the cook stands farther back, clear of the next row.
  const reach = act === "cook" ? lerp(0.47, end[1], smooth(CROWD_SIZE, NEAR_SIZE, size)) : end[1];
  const y = on.y - (on.z * UP) / BACK + (reach * k) / BACK;
  // The stoker never stands inside the boiler.
  return [x, act === "stoke" ? Math.max(y, FIREBOX.y + 0.1) : y];
}

/**
 * The deck's stoker and smith at their work, kept to where TOOL_END says the tool's end is. The
 * stoker holds its rod level and thrusts it into the fire by leaning, so the end stays in the door.
 * The smith lifts its hammer straight up over the anvil, slowly, and brings it down on the face.
 */
function workPose(act: Act, face: number, id: number, t: number): Pose {
  const beat = t + hash(id, 21) * 5;
  if (act === "stoke") {
    const k = Math.sin(beat * 2.2);
    return pose({
      face,
      lean: 0.22 + k * 0.17,
      crouch: 0.2,
      arm: 1.15,
      arm2: 0.95,
      grip: 0.35,
      tool: "pole",
      step: 0.8,
      stride: 0.25,
    });
  }
  const k = (beat * 1.1) % 1;
  const up = k < 0.6 ? smooth(0, 0.6, k) : 1 - smooth(0.6, 0.7, k);
  return pose({
    face,
    lean: 0.12 + (1 - up) * 0.25,
    crouch: (1 - up) * 0.2,
    arm: lerp(1.0, 2.0, up),
    arm2: 0.9,
    grip: lerp(0.5, 0, up),
    tool: "hammer",
  });
}

/** The helm's wheel on its post in the wheelhouse, in hull tiles (the narrow frame's). */
const HELM_WHEEL = { x: 5.65, y: 0 } as const;

/**
 * Where on the deck the part a post's holder works at arm's length stands, in hull tiles, for
 * keeping a visitor from standing in front of it: the helm's wheel. Null for other acts.
 */
export function heldAt(act: Act): readonly [number, number] | null {
  return act === "helm" ? [HELM_WHEEL.x, HELM_WHEEL.y] : null;
}

/**
 * Where on the deck the thing a worker works stands, in hull tiles, for keeping others from
 * standing in front of it: the anvil's foot, the deck under the firebox door. Null for other acts.
 */
export function workedAt(act: Act): readonly [number, number] | null {
  const on = WORKS_ON[act];
  return on ? [on.x, act === "stoke" ? on.y + 0.2 : on.y] : null;
}

const worker = (act: Act, face: number): Station => {
  const [x, y] = workSpot(act, face, NEAR_SIZE, NEAR_T) as readonly [number, number];
  return st(x, y, act, face);
};

/**
 * The fifteen stations, one for each district's work. x and y are hull tiles; range is in hull
 * tiles. The stoker stands right of the boiler's end with its rod along the boiler's face into the
 * firebox, and the smith on the far side of the anvil from the bellows; both where the transit's
 * figures reach their work (`workSpot`).
 */
export const STATIONS: readonly Station[] = [
  st(-6.85, 0.15, "gunner", -1),
  worker("stoke", -1),
  worker("smith", -1),
  st(-3.0, -2.0, "bench", 1),
  st(-2.3, 1.55, "sleep", 1),
  st(-0.85, -1.55, "bench", 1),
  // Clear of the crow's nest, so the nest's basket is not over its head on the deck's frame.
  st(1.35, -1.75, "bench", -1),
  st(1.25, 1.95, "rail", 1),
  st(-0.6, 0.85, "carry", 1, 0.9),
  worker("cook", -1),
  st(3.6, -0.9, "sit", -1),
  st(2.6, 1.3, "map", 1),
  st(5.0, 0.3, "helm", 1),
  st(6.85, 0.15, "gunner", 1),
  st(MAST_AT.x - 0.05, 0.02, "lookout", 1, 0, NEST_HIGH),
];

/** Which station is which, for the scenes. */
export const STATION = {
  aftGun: 0,
  stoker: 1,
  smith: 2,
  bellows: 3,
  sleeper: 4,
  bench: 5,
  bench2: 6,
  crane: 7,
  carrier: 8,
  cook: 9,
  eater: 10,
  navigator: 11,
  helm: 12,
  foreGun: 13,
  lookout: 14,
} as const;

/** Places on the rail, for citizens shooting outward from it: hull x, y and which way they face. */
export const RAIL_SPOTS: readonly (readonly [number, number, number])[] = [
  [-4.2, -2.75, -1],
  [0.6, 2.75, 1],
  [3.4, -2.75, 1],
  [-1.6, 2.75, -1],
  [6.2, 1.5, 1],
  [-6.6, -2.2, -1],
];

/**
 * Stations for a crowd: two to a deck tile, a tile apart along a row and rows
 * half a tile apart, every other row offset by half a tile, so that no head
 * is behind the body or hat of the one in front. With more than the fifteen
 * aboard, the fifteen stations move to the nearest point of the same lattice
 * and keep their work; the rest fill it from the middle out.
 */
export function crowdStations(count: number): Station[] {
  if (count <= STATIONS.length) return STATIONS.slice(0, count);
  const blocked = (x: number, y: number): boolean =>
    // the mast, the hatch, the boiler, the wheel
    Math.hypot(x - MAST_AT.x, y) < 0.45 ||
    Math.hypot(x - 0.95, y - 1.05) < 0.5 ||
    Math.hypot(x + 5.4, y + 0.6) < 0.8 ||
    Math.hypot(x - 5.6, y) < 0.45;
  const spots: [number, number][] = [];
  for (let row = 0; row < 12; row++) {
    const y = -2.75 + row * 0.5;
    for (let col = 0; col < 16; col++) {
      const x = -7.0 + col + (row % 2 ? 0.5 : 0);
      if (Math.abs(y) > halfWidth(x) - 0.05) continue;
      if (blocked(x, y)) continue;
      spots.push([x, y]);
    }
  }
  const used = new Set<number>();
  const out: Station[] = STATIONS.map((s) => {
    // With a crowd the figures are smaller, so the nest goes higher to keep the lookout's head
    // above those at the far rail; its hat is still under the lantern.
    if (s.z > 0) return { ...s, z: NEST_HIGH + 0.45 };
    // The stoker and the smith stand off the lattice, where their tools reach their work at a
    // crowd's size.
    const w = workSpot(s.act, s.face, CROWD_SIZE, NEAR_T);
    if (w) return { ...s, x: w[0], y: w[1], range: 0 };
    let best = -1;
    let bd = Number.POSITIVE_INFINITY;
    spots.forEach(([x, y], k) => {
      const dist = Math.hypot(x - s.x, (y - s.y) * 1.5);
      if (!used.has(k) && dist < bd) {
        bd = dist;
        best = k;
      }
    });
    used.add(best);
    const [x, y] = spots[best] as [number, number];
    return { ...s, x, y, range: 0 };
  });
  // Being off the lattice, they could have a head behind them or a body in front: a spot within
  // half a body and half a head across of one of them (0.38 of a tile) and to 0.85 of a tile
  // behind or in front is taken last. With 150 aboard none is.
  const working = out.filter((s) => WORKS_ON[s.act]);
  const overWorker = (k: number): number => {
    const [x, y] = spots[k] as [number, number];
    return working.some((w) => Math.abs(x - w.x) < 0.38 && Math.abs(y - w.y) < 0.85) ? 1 : 0;
  };
  // Fill from the middle out, so a smaller crowd stands on the open deck.
  const order = spots
    .map((_, k) => k)
    .sort((a, b) => {
      const [ax, ay] = spots[a] as [number, number];
      const [bx, by] = spots[b] as [number, number];
      return overWorker(a) - overWorker(b) || Math.hypot(ax * 0.6, ay) - Math.hypot(bx * 0.6, by);
    });
  for (const k of order) {
    if (out.length >= count) break;
    if (used.has(k)) continue;
    const [x, y] = spots[k] as [number, number];
    // A crowd stands or sits where it is put; nobody paces into the head of the one beside it.
    const r = hash(Math.round(x * 10), Math.round(y * 10), 51);
    out.push(st(x, y, r < 0.3 ? "sit" : "idle", hash(x, y, 53) < 0.5 ? 1 : -1));
  }
  return out.slice(0, count);
}

// ---------------------------------------------------------------- drawing

/** The parts aboard that a citizen at a post works: the bellows, the wheel, the crane, the flywheel. */
export type WorkingPart = "bellows" | "wheel" | "crane" | "engine";
/** How many drawings each working part has. */
export const WORK_DRAWINGS: Readonly<Record<WorkingPart, number>> = {
  bellows: 2,
  wheel: 3,
  crane: 3,
  engine: 3,
};
/** The bellows open and shut, the wheel's turn, the jib's swing and the flywheel's, by drawing. */
const BELLOWS_PUMP = [0.15, 0.85] as const;
const WHEEL_TURN = [-0.35, 0, 0.35] as const;
const CRANE_TURN = [0.1, 0.6, 1.1] as const;
const FLYWHEEL_TURN = [0, Math.PI / 12, Math.PI / 6] as const;

export interface Crew {
  look: Look;
  station: Station;
  /** In place of the station's own pose, as for one shooting from the rail. */
  pose?: Pose;
}

export interface TopCity {
  /** Where the ground under the middle of the hull is on screen, and pixels a tile. */
  ox: number;
  oy: number;
  T: number;
  t: number;
  gait: number;
  walk: number;
  settle: number;
  /** 0 the ramp folded up against the rail, 1 down on the ground; and which side it is on. */
  ramp: number;
  rampSide: 1 | -1;
  /** 1 the close-up, walls up and furniture in full; 0 a landing. */
  detail: number;
  /** A citizen's height aboard, in pixels. */
  size: number;
  crew: readonly Crew[];
  /** The authored raid keeps its original crew drawings and choreography. */
  raidCrew?: (d: Draw, look: Look, p: Pose, x: number, y: number, size: number) => void;
  /** 0 the lantern plain, 1 at full accent. */
  lantern: number;
  /** The guns' bearing in radians in plan, fore then aft, in place of their idle turning. */
  gunAim?: readonly [number, number];
  /**
   * The working parts' drawings, for the live viewer (docs/art.md, section 7, Districts): which of
   * its WORK_DRAWINGS each part is on, changed only on the ticks the citizen at its post works it,
   * and 0, one held drawing, with nobody there. Without it the parts move on the clock, as the look
   * target's scenes have them.
   */
  works?: Readonly<Record<WorkingPart, number>>;
  /**
   * The deck on the wide frame (docs/art.md, section 7): each district's floor a tint of the
   * timber with lines between the rooms, one landmark a district standing above the far rail, the
   * mast's head the highest point, and no walls, furniture, planks, rail posts, stays, bunting or
   * lantern glass. The hull's near side and the legs are drawn as always.
   */
  wide?: boolean;
  /** Deck detail on the simulation tick, so the head and collar take over on a tick. */
  headPullback?: number;
  /** Holds the live viewer's outline through a brief change at a cover edge. */
  outline?(id: number, covered: boolean): boolean;
  /** Walkers painted at the lantern during the live far-ramp crossing. */
  afterLantern?(): void;
  /** More things aboard (boarders, crates), sorted with the crew by hull y. */
  more?: (
    P: (x: number, y: number, z: number) => [number, number],
    H: number,
  ) => { y: number; draw: () => void }[];
}

/** Shared by the deck painter and the name anchors. */
function crewDrawing(c: TopCity, member: Crew) {
  const sp = member.station;
  const spot100: Spot = { ...sp, x: sp.x * 100, y: sp.y * 100, range: sp.range * 100 };
  const placed = poseAt(spot100, member.look.id, c.t);
  const working = member.pose ? null : workSpot(sp.act, sp.face, c.size, c.T);
  const p =
    member.pose ??
    (working && sp.act !== "cook" ? workPose(sp.act, sp.face, member.look.id, c.t) : placed.p);
  const aboard =
    (c.headPullback === undefined ? c.detail <= 0.001 : c.headPullback <= 0.25) &&
    member.look.sheetKit !== undefined;
  const duty = sp.act !== "idle" && sp.act !== "pace";
  const art =
    sp.act === "cook" && !aboard
      ? galleyFigure(member.look, p, c.t)
      : deckFigure(member.look, p, duty, aboard);
  let rise = 0;
  if (aboard && c.headPullback !== undefined && c.detail > 0.06) {
    // Start the small head in the full figure's head and bring it down to the rail.
    const fullArt =
      sp.act === "cook"
        ? galleyFigure(member.look, p, c.t)
        : deckFigure(member.look, p, duty, false);
    const full = figureHead(member.look, fullArt, 0, 0, c.size);
    const small = figureHead(member.look, art, 0, 0, LANDED_HEAD_SIZE);
    rise = ((small[1] + small[3] - full[1] - full[3]) / 2) * smooth(0.06, 0.25, c.detail);
  }
  return {
    hx: working ? working[0] : placed.x / 100,
    hy: working ? working[1] : sp.y,
    p,
    art,
    rise,
    size: aboard ? LANDED_HEAD_SIZE : c.size,
  };
}

/** The painter and labels share these screen positions. As the deck gets small,
 * separate intersecting heads locally around their projected deck places. */
export function crewDrawings(
  c: TopCity,
  H = hullRide(c.t, c.gait, c.walk, c.settle).belly + HULL_DEEP,
) {
  const crew = c.crew.map((member) => {
    const { hx, hy, p, art, rise, size } = crewDrawing(c, member);
    const x = c.ox + hx * c.T;
    const y = c.oy + hy * BACK * c.T - (H + member.station.z) * UP * c.T - rise;
    return { member, x, y, deckY: y, hy, p, art, size };
  });
  const spread = (1 - smooth(0.25, 0.52, c.detail)) * (1 - smooth(0, 0.8, c.ramp));
  if (c.headPullback === undefined || spread === 0 || crew.length > 40) return crew;
  const onDeck = crew.filter((person) => person.member.station.z <= 0);
  if (onDeck.length < 2) return crew;

  // Give the rows nearest the closed ramp more depth within the deck. Once
  // the ramp lowers, return to the unshifted feet used by the crossing.
  for (const person of onDeck) {
    if (person.art.drawing === "workGalley") continue;
    const depth = clamp((person.hy * c.rampSide + 3.2) / 6.4);
    person.y += (depth ** 3 - depth) * 6.4 * BACK * c.T * c.rampSide * spread;
  }
  const heads = onDeck.map((person) => {
    const { member, art, x, y, size } = person;
    const [x0, y0, x1, y1] = figureHead(member.look, art, x, y, size);
    return { person, x0, y0, x1, y1, dx: 0 };
  });
  // Open space along a row for a cap or crest that still meets its neighbour.
  // Order by the deck positions: sheet poses can move a head across its feet.
  heads.sort(
    (a, b) => a.person.x - b.person.x || a.person.member.look.id - b.person.member.look.id,
  );
  for (let pass = 0; pass < 18; pass++)
    for (const [i, a] of heads.entries())
      for (let j = i + 1; j < heads.length; j++) {
        const b = heads[j] as (typeof heads)[number];
        const vertical = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        const across = a.x1 + a.dx - b.x0 - b.dx;
        if (vertical <= -2 || across <= 0) continue;
        const move = (across / 2) * smooth(-2, 0, vertical);
        const fixedA = a.person.art.drawing === "workGalley";
        const fixedB = b.person.art.drawing === "workGalley";
        if (!fixedA) a.dx -= move * (fixedB ? 2 : 1);
        if (!fixedB) b.dx += move * (fixedA ? 2 : 1);
      }
  for (const { person, dx } of heads) person.x += dx * spread;
  return crew;
}

export interface CityDrawn {
  /**
   * Each citizen aboard: feet on screen, height, and who; the pose it was drawn in, where it sorts
   * on the deck (hull y), and whether it was drawn again as an outline over cover.
   */
  aboard: {
    look: Look;
    x: number;
    y: number;
    size: number;
    pose: Pose;
    sort: number;
    nest: boolean;
    outlined: boolean;
  }[];
  /** The deck and the hull's near side as one outline on screen, for telling who is behind it. */
  hull: number[];
  /** Feet on screen. */
  feet: [number, number][];
}

/** Where the foot of the ramp meets the ground, in tiles from the ground under the hull's middle. */
export function rampFoot(side: 1 | -1): [number, number] {
  return [5.0, side * (halfWidth(5.0) + 3.2) * BACK];
}

/** Where the ramp meets the deck's edge, in tiles from the ground under the hull's middle, and its height. */
export function rampTop(side: 1 | -1): [number, number] {
  return [5.0, side * halfWidth(5.0) * BACK];
}

const ROOMS = {
  engine: [-6.8, -2.3, -3.7, 2.3],
  forge: [-3.5, -2.6, -1.3, -0.2],
  bunks: [-3.5, 0.2, -1.3, 2.6],
  galley: [1.7, -2.65, 4.1, -0.2],
  charts: [1.7, 0.2, 4.1, 2.65],
  wheel: [4.4, -1.3, 6.3, 1.3],
} as const;

/** A beam from a to b, `wa` and `wb` either side of its middle line at its ends, as points. */
function beam(
  a: [number, number],
  b: [number, number],
  wa: number,
  wb: number,
): [number, number, number, number, number, number, number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return [
    a[0] + nx * wa,
    a[1] + ny * wa,
    b[0] + nx * wb,
    b[1] + ny * wb,
    b[0] - nx * wb,
    b[1] - ny * wb,
    a[0] - nx * wa,
    a[1] - ny * wa,
  ];
}

function legPlate(at: [number, number], scale: number, points: readonly number[]): number[] {
  return points.map((value, i) => (at[i % 2] as number) + value * scale);
}

const HIP_PLATE = [-15, -7, -9, -13, 9, -13, 15, -7, 15, 9, 9, 15, -10, 15, -15, 10];
const HIP_CHEEK = [
  -13, -4, -10, -10, -4, -12, 5, -12, 11, -8, 13, -2, 12, 7, 7, 12, -7, 12, -12, 7,
];
const KNEE_CAP = [
  -11, -5, -8, -9, -4, -11, 5, -11, 10, -8, 12, -4, 12, 5, 7, 10, -6, 10, -10, 7, -12, 3,
];
const SOLE = [
  -14,
  -2 * BACK,
  -9,
  -6 * BACK,
  9,
  -6 * BACK,
  14,
  -2 * BACK,
  14,
  3 * BACK,
  9,
  6 * BACK,
  -10,
  6 * BACK,
  -14,
  3 * BACK,
];
const FOOT_SHADOW = [-13, 1 * BACK, 9, 1 * BACK, 21, 8 * BACK, 8, 10 * BACK, -10, 7 * BACK];

/** A closed ribbon centred on the metal edge, with a mitre at each corner. */
function legOutline(d: Draw, points: number[], weight: number): void {
  const count = points.length / 2;
  const reach = (Math.sign(area2(points, count)) * weight) / (2 * d.zoom);
  const outline: number[] = [];
  for (let i = 0; i < count; i++) {
    const prev = ((i + count - 1) % count) * 2;
    const next = ((i + 1) % count) * 2;
    const x = points[i * 2] as number;
    const y = points[i * 2 + 1] as number;
    const ax = x - (points[prev] as number);
    const ay = y - (points[prev + 1] as number);
    const bx = (points[next] as number) - x;
    const by = (points[next + 1] as number) - y;
    const a = Math.hypot(ax, ay);
    const b = Math.hypot(bx, by);
    const miter = reach / (1 + (ax * bx + ay * by) / (a * b));
    const dx = (ay / a + by / b) * miter;
    const dy = (ax / a + bx / b) * miter;
    outline.push(
      d.sx(x + dx, y - dy),
      d.sy(x + dx, y - dy),
      d.sx(x - dx, y + dy),
      d.sy(x - dx, y + dy),
    );
  }
  outline.push(...outline.slice(0, 4));
  d.surface.strip(outline, count + 1, d.ink, d.strength);
}

function legMetal(d: Draw, points: number[], rgb: number, wash: number, weight: number): void {
  d.fill(points, mix(d.ground, rgb, wash));
  legOutline(d, points, weight);
}

function legSeam(d: Draw, a: [number, number], b: [number, number]): void {
  const half = FORM / (2 * d.zoom);
  d.fill(beam(a, b, half, half), d.ink);
}

/** Three steps of light, cut to the rectangular face receiving them. */
function lampWash(
  d: Draw,
  [x, y]: readonly [number, number],
  rx: number,
  ry: number,
  [left, top, right, bottom]: readonly [number, number, number, number],
): void {
  const edges = [
    [0, left, 1],
    [0, right, -1],
    [1, top, 1],
    [1, bottom, -1],
  ] as const;
  for (const [scale, alpha] of [
    [1, 0.14],
    [0.68, 0.21],
    [0.36, 0.3],
  ] as const) {
    let points = d.round(x, y, rx * scale, ry * scale, 14);
    for (const [axis, edge, sign] of edges) {
      const clipped: number[] = [];
      for (let i = 0; i < points.length; i += 2) {
        const j = (i + 2) % points.length;
        const a = points[i + axis] as number;
        const b = points[j + axis] as number;
        const here = (a - edge) * sign >= 0;
        const next = (b - edge) * sign >= 0;
        if (here) clipped.push(points[i] as number, points[i + 1] as number);
        if (here !== next) {
          const u = (edge - a) / (b - a);
          const other = lerp(points[i + 1 - axis] as number, points[j + 1 - axis] as number, u);
          if (axis === 0) clipped.push(edge, other);
          else clipped.push(other, edge);
        }
      }
      points = clipped;
    }
    if (points.length >= 6) d.wash(points, 0xf3d9a0, alpha);
  }
}

function drawLegBeam(
  d: Draw,
  a: [number, number],
  b: [number, number],
  wa: number,
  wb: number,
  T: number,
  wash: number,
  weight: number,
): void {
  const plate = beam(a, b, wa, wb);
  d.fill(plate, mix(d.ground, IRON, wash));
  const [lx, ly, rx, ry, sx, sy, tx, ty] = plate;
  const light = (lx - a[0] + ly - a[1]) / wa;
  const edgeInk = wash * smooth(0, 0.25, Math.abs(light));
  const [ax, ay, bx, by] = light < 0 ? [tx, ty, sx, sy] : [lx, ly, rx, ry];
  const shadeSide = [
    lerp(a[0], ax, 0.46),
    lerp(a[1], ay, 0.46),
    lerp(b[0], bx, 0.46),
    lerp(b[1], by, 0.46),
    bx,
    by,
    ax,
    ay,
  ];
  d.fill(shadeSide, shade(IRON, 0.34), edgeInk * 0.72);
  if (T >= 30) {
    d.hatch(shadeSide, 1, INK, edgeInk * 0.65);
    for (const u of [0.31, 0.69]) {
      const x = lerp(a[0], b[0], u);
      const y = lerp(a[1], b[1], u);
      const edgeX = lerp(ax, bx, u) - x;
      const edgeY = lerp(ay, by, u) - y;
      legSeam(d, [x - edgeX, y - edgeY], [x + edgeX, y + edgeY]);
      d.dot(x - edgeX * 0.65, y - edgeY * 0.65, 1.5, PAPER, edgeInk);
      d.dot(x + edgeX * 0.65, y + edgeY * 0.65, 1.5, INK, edgeInk);
    }
  }
  legOutline(d, plate, weight);
}

function drawPiston(
  d: Draw,
  hip: [number, number],
  knee: [number, number],
  foot: [number, number],
  size: number,
  wash: number,
): void {
  const cylinder: [number, number] = [
    lerp(hip[0], knee[0], 0.56),
    lerp(hip[1], knee[1], 0.56) - 6 * size,
  ];
  const rod: [number, number] = [
    lerp(knee[0], foot[0], 0.38),
    lerp(knee[1], foot[1], 0.38) - 4 * size,
  ];
  const collar: [number, number] = [
    lerp(cylinder[0], rod[0], 0.49),
    lerp(cylinder[1], rod[1], 0.49),
  ];
  legMetal(d, beam(collar, rod, 1.5 * size, 1.5 * size), mix(IRON, CANVAS, 0.55), wash, FORM);
  legMetal(d, beam(cylinder, collar, 3.8 * size, 3.2 * size), IRON, wash, FORM);
  for (const eye of [cylinder, rod]) {
    legMetal(d, d.round(...eye, 3.8 * size, 3.8 * size, 12), IRON, wash, FORM);
    d.dot(...eye, 1.5, BRASS, wash);
  }
}

function drawLeg(
  d: Draw,
  { hip, knee, foot }: ReturnType<typeof legJoints>,
  T: number,
  side: 1 | -1,
): void {
  const size = T / 30;
  const wash = side < 0 ? 0.55 : 0.88;
  const weight = side < 0 ? CONTOUR : HEAVY;
  legMetal(d, legPlate(hip, size, HIP_PLATE), shade(IRON, 0.2), wash, weight);
  drawLegBeam(d, knee, foot, 7 * size, 4 * size, T, wash, weight);
  drawLegBeam(d, hip, knee, 10 * size, 7 * size, T, wash, weight);
  // The outer cheek is fixed to the hull and hides the heel of the moving beam.
  legMetal(d, legPlate(hip, size, HIP_CHEEK), IRON, wash, weight);
  if (T >= 30) {
    const bevel = legPlate(hip, size, [-10, 4, -5, 7, 5, 7, 10, 4, 6, 10, -6, 10]);
    d.fill(bevel, shade(IRON, 0.4), wash);
    d.hatch(bevel, 1, INK, wash * 0.65);
    d.dot(hip[0] - 7 * size, hip[1] + 1 * size, 1.8, PAPER, wash);
    d.dot(hip[0] + 7 * size, hip[1] + 1 * size, 1.8, PAPER, wash);
    drawPiston(d, hip, knee, foot, size, wash);
  }
  legMetal(d, legPlate(knee, size, KNEE_CAP), IRON, wash, weight);
  if (T >= 24) {
    const bevel = legPlate(knee, size, [-9, 5, -5, 6, 5, 6, 10, 3, 7, 8, 5, 9, -5, 9]);
    d.fill(bevel, shade(IRON, 0.4), wash);
    d.hatch(bevel, 1, INK, wash * 0.55);
    legMetal(d, d.round(...knee, 3.1 * size, 3.1 * size, 16), BRASS, wash, FORM);
    d.dot(...knee, 1.3, INK);
  } else {
    d.dot(...knee, Math.max(1.2, 2.6 * size * d.zoom), BRASS, wash);
  }
  // Only the horizontal dimensions take BACK. The low iron edge is the sole's thickness.
  const top: [number, number] = [foot[0], foot[1] - 3.2 * size];
  const tread = legPlate(top, size, SOLE);
  const base = legPlate(foot, size, SOLE);
  const outline = [...tread.slice(0, 8), ...base.slice(8)];
  d.fill(outline, mix(d.ground, shade(IRON, 0.45), wash));
  d.fill(tread, mix(d.ground, IRON, wash));
  for (let i = 6; i < 14; i += 2) {
    legSeam(
      d,
      [tread[i] as number, tread[i + 1] as number],
      [tread[i + 2] as number, tread[i + 3] as number],
    );
  }
  legSeam(d, [tread[14] as number, tread[15] as number], [tread[0] as number, tread[1] as number]);
  if (T >= 24) {
    for (const x of [-7, 7]) d.dot(top[0] + x * size, top[1] + 1.7 * size, 1.7, PAPER, wash);
  }
  legOutline(d, outline, weight);
}

type Where = Pick<TopCity, "ox" | "oy" | "T" | "t" | "gait" | "walk" | "settle">;

/** A leg's hip, knee and foot on screen. */
export function legJoints(
  c: Where,
  H: number,
  def: LegDef,
  f: Foot,
): { hip: [number, number]; knee: [number, number]; foot: [number, number] } {
  const P = (x: number, y: number, z: number): [number, number] => [
    c.ox + x * c.T,
    c.oy + y * BACK * c.T - z * UP * c.T,
  ];
  const far = def.side < 0;
  const out = Math.sign(def.x) || 1;
  const kx = lerp(def.x, f.x, 0.55) + out * 0.25;
  const ky = def.side * (far ? 4.7 : 5.3);
  const kz = H + (far ? 0.85 : 1.75) + f.lift * 0.4;
  return {
    hip: P(def.x, def.side * 2.6, H - 0.35),
    knee: P(kx, ky, kz),
    foot: P(f.x, f.y, f.lift),
  };
}

/**
 * The near legs' plates on screen: what a citizen aboard may stand behind.
 */
export function nearLegShapes(c: Where): number[][] {
  const ride = hullRide(c.t, c.gait, c.walk, c.settle);
  const H = ride.belly + HULL_DEEP;
  const px = c.T / 30;
  const out: number[][] = [];
  for (const def of LEGS) {
    if (def.side < 0) continue;
    const { hip, knee, foot } = legJoints(c, H, def, footAt(def, c.gait, c.walk, c.settle));
    out.push(
      beam(hip, knee, 10 * px, 7 * px),
      beam(knee, foot, 7 * px, 4 * px),
      legPlate(knee, px, KNEE_CAP),
      legPlate(hip, px, HIP_PLATE),
    );
  }
  return out;
}

/** Whether the shapes lie over the head of a citizen `size` tall with its feet at (x, y), or over a third of it. */
export function legCovers(
  shapes: readonly number[][],
  x: number,
  y: number,
  size: number,
  head = headBox(x, y, size),
  fig = figureBox(x, y, size),
): boolean {
  // Only a shape whose bounds meet the figure can cover it, and the head is inside the figure.
  const near = shapes.filter((s) => {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < s.length; k += 2) {
      x0 = Math.min(x0, s[k] as number);
      x1 = Math.max(x1, s[k] as number);
      y0 = Math.min(y0, s[k + 1] as number);
      y1 = Math.max(y1, s[k + 1] as number);
    }
    return x0 < fig[2] && x1 > fig[0] && y0 < fig[3] && y1 > fig[1];
  });
  if (near.length === 0) return false;
  const over = (box: readonly number[], cols: number, rows: number): number => {
    let n = 0;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const px = lerp(box[0] as number, box[2] as number, (i + 0.5) / cols);
        const py = lerp(box[1] as number, box[3] as number, (j + 0.5) / rows);
        if (near.some((s) => inside(s, px, py))) n++;
      }
    return n / (cols * rows);
  };
  return over(head, 4, 4) > 0 || over(fig, 5, 10) > 1 / 3;
}

export function drawTopCity(d: Draw, c: TopCity): CityDrawn {
  return d.registered(() => paintTopCity(d, c));
}

function paintTopCity(d: Draw, c: TopCity): CityDrawn {
  const { T, t } = c;
  const ride = hullRide(t, c.gait, c.walk, c.settle);
  const H = ride.belly + HULL_DEEP;
  const sway = ride.sway;
  const k = clamp(c.detail);
  const fine = smooth(0.25, 0.8, k);
  const wide = c.wide === true;
  const mastHigh = wide ? WIDE_MAST : MAST_HIGH;
  const px = T / 30;
  const P = (x: number, y: number, z: number): [number, number] => [
    c.ox + x * T,
    c.oy + y * BACK * T - z * UP * T,
  ];
  const poly = (pts: readonly number[], z: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < pts.length; i += 2)
      out.push(...P(pts[i] as number, pts[i + 1] as number, z));
    return out;
  };
  const strength = d.strength;
  const drawn: CityDrawn = { aboard: [], hull: [], feet: [] };
  // A working part's drawing: from `works` where it is given, else on the clock.
  const works = c.works;
  const worked = <V>(part: WorkingPart, drawings: readonly V[], clock: () => V): V =>
    works ? (drawings[works[part] % drawings.length] as V) : clock();
  const flywheel = worked("engine", FLYWHEEL_TURN, () => t * 1.8);
  const pump = worked("bellows", BELLOWS_PUMP, () => 0.5 + 0.5 * Math.sin(t * 3.1));
  const wheelTurn = worked("wheel", WHEEL_TURN, () => Math.sin(t * 0.45) * 0.6);
  const craneTurn = worked("crane", CRANE_TURN, () => 0.6 + Math.sin(t * 0.35) * 0.8);

  // ---- On the ground: footfalls, the hull's shadow, foot plates.
  const feet = LEGS.map((leg) => footAt(leg, c.gait, c.walk, c.settle));
  feet.forEach((f, i) => {
    if (f.planted > 1.6 || f.lift > 1e-6) return;
    const [fx, fy] = P(f.x, f.y, 0);
    d.push();
    d.move(fx, fy);
    d.scale(T / 100);
    drawFootfallTop(d, f.planted, i * 37 + 5);
    d.pop();
  });
  const shadow: number[] = [];
  for (let i = 0; i < HULL.length; i += 2)
    shadow.push(
      ...P(
        (HULL[i] as number) * 1.04 + 0.5 + H * 0.5,
        (HULL[i + 1] as number) * 1.08 + 0.4 + H * 0.35,
        0,
      ),
    );
  d.wash(shadow, SHADOW, 0.28, true);
  // Short hatch under the lip. Leave the rest of the cast shadow a flat wash.
  const shadowHatch = (depth: number): number[] => {
    const inner: number[] = [];
    const outer: number[] = [];
    for (const [x, reach] of [
      [-5.4, 0.25],
      [-4.9, 1],
      [3.8, 1],
      [5.3, 0.25],
    ] as const) {
      const foot = P(x, halfWidth(x / 0.97) * 0.9, H - HULL_DEEP);
      // Find the shadow's near edge directly below this point on the hull.
      const castX = (x - 0.5 - H * 0.5) / 1.04;
      const edge = P(x, halfWidth(castX) * 1.08 + 0.4 + H * 0.35, 0);
      inner.push(...foot);
      outer.unshift(foot[0], lerp(foot[1], edge[1], depth * reach));
    }
    return inner.concat(outer);
  };
  d.hatch(shadowHatch(1 / 3), 1, INK, 0.21);
  d.hatch(shadowHatch(1 / 6), 1, INK, 0.19);
  const joints = LEGS.map((def, i) => legJoints(c, H, def, feet[i] as Foot));
  feet.forEach((f, i) => {
    const ground = P(f.x, f.y, 0);
    // The shadow touches the sole at rest and stays on the map while the plate rises.
    d.fill(legPlate(ground, px, FOOT_SHADOW), SHADOW, 0.24);
    drawn.feet.push((joints[i] as (typeof joints)[number]).foot);
  });

  // ---- Legs: the far ones before the hull.
  for (const [i, def] of LEGS.entries())
    if (def.side < 0) drawLeg(d, joints[i] as (typeof joints)[number], T, def.side);

  // ---- A ramp on the far side comes down behind the hull.
  if (c.rampSide < 0) drawRamp(d, c, P, H, -1);

  // ---- The hull's near side, below the rim.
  const near: number[] = [];
  for (const [x, y] of NEAR_SIDE) near.push(...P(x, y, H));
  for (let i = NEAR_SIDE.length - 1; i >= 0; i--) {
    const [x, y] = NEAR_SIDE[i] as readonly [number, number];
    near.push(...P(x * 0.97, y * 0.9, H - HULL_DEEP));
  }
  d.body(near, { smooth: false, wash: IRON, washAlpha: 0.9, weight: 0 });
  // Spot black where the plate turns under.
  const under: number[] = [];
  for (let i = NEAR_SIDE.length - 1; i >= 0; i--) {
    const [x, y] = NEAR_SIDE[i] as readonly [number, number];
    under.push(...P(x * 0.97, y * 0.9, H - HULL_DEEP));
  }
  const underEdge = NEAR_SIDE.flatMap(([x, y]) => P(x * 0.975, y * 0.93, H - HULL_DEEP + 0.28));
  d.fill(under.concat(underEdge), INK, 0.95);
  // The plate rolls into the underside here. Keep the broad face in wash.
  const bevel = [...NEAR_SIDE]
    .reverse()
    .flatMap(([x, y]) => P(x * 0.982, y * 0.946, H - HULL_DEEP + 0.46));
  d.hatch(bevel.concat(underEdge), 1, INK, 0.55);
  // The oxide strake under the rim, and rivets.
  const strake: number[] = [];
  for (const [x, y] of NEAR_SIDE) strake.push(...P(x, y, H));
  for (let i = NEAR_SIDE.length - 1; i >= 0; i--) {
    const [x, y] = NEAR_SIDE[i] as readonly [number, number];
    strake.push(...P(x * 0.995, y * 0.985, H - 0.3));
  }
  d.fill(strake, OXIDE, 0.9);
  d.path(strake.slice(NEAR_SIDE.length * 2 - 2).concat(strake.slice(0, 2)), FORM);
  // The deck inks the upper edge, which it shares with the side.
  d.path(near.slice(NEAR_SIDE.length * 2 - 2).concat(near.slice(0, 2)), HEAVY);
  d.strength = strength * smooth(0.15, 0.6, T / 66);
  for (let x = -6.6; x <= 6; x += 0.55) {
    const yy = halfWidth(x) * 0.97;
    const [rx, ry] = P(x, yy, H - 0.62);
    d.dot(rx, ry, 1.6, PAPER, 0.85);
    if (k > 0.5) {
      const [qx, qy] = P(x + 0.27, yy, H - 0.95);
      d.dot(qx, qy, 1.3, PAPER, 0.6);
    }
  }
  // Portholes with lamplight behind them, below the engine room and the galley.
  for (const x of [-5.9, -5.1, -4.3, 2.2, 3.0]) {
    const yy = halfWidth(x) * 0.95;
    const [px, py] = P(x, yy, H - 0.72);
    const r = Math.max(2.2, 0.15 * T);
    d.body(d.round(px, py, r, r * 1.1, 9), {
      wash: LAMP,
      washAlpha: 0.85,
      weight: FORM,
      seed: 806 + Math.round(x * 10),
    });
    d.curve(d.round(px, py, r * 1.35, r * 1.45, 10).slice(), FORM, 807 + Math.round(x * 10), true);
  }
  // Plate seams down the side.
  for (let x = -5.6; x < 6; x += 1.8) {
    const yy = halfWidth(x);
    const [ax, ay] = P(x * 0.995, yy * 0.985, H - 0.3);
    const [bx, by] = P(x * 0.975, yy * 0.93, H - HULL_DEEP + 0.28);
    d.line(ax, ay, bx, by, FORM, 803 + Math.round(x * 3));
  }
  d.strength = strength;

  // ---- The deck: planking, the rim, then everything aboard sorted by its feet.
  const deck = poly(HULL, H);
  d.body(deck, { smooth: false, wash: TIMBER, washAlpha: 0.72, weight: HEAVY, seed: 803 });
  const inner = HULL.map((v, i) => v * (i % 2 === 0 ? 0.96 : 0.88));
  d.path(poly(inner, H), FORM, 804, true);
  // Planks run along the hull, with butt joints staggered.
  d.strength = strength * 0.55;
  if (!wide) {
    let previous: readonly number[] = [];
    for (let row = -6; row <= 6; row++) {
      const y = row * 0.42;
      const ends: number[] = [];
      for (let i = 0; i < inner.length; i += 2) {
        const j = (i + 2) % inner.length;
        const a = inner[i + 1] as number;
        const b = inner[j + 1] as number;
        if (a > y !== b > y)
          ends.push(lerp(inner[i] as number, inner[j] as number, (y - a) / (b - a)));
      }
      const left = Math.min(...ends);
      const right = Math.max(...ends);
      d.line(...P(left, y, H), ...P(right, y, H), HAIR);
      if (previous.length === 2) {
        const start = Math.max(left, previous[0] as number) + 0.5;
        const end = Math.min(right, previous[1] as number) - 0.5;
        for (let x = start + hash(row, 8) * 1.7; x < end; x += 2.6)
          d.line(...P(x, (row - 1) * 0.42, H), ...P(x, y, H), HAIR);
      }
      previous = [left, right];
    }
  }
  d.strength = strength;

  interface Item {
    y: number;
    draw: () => void;
    /** Drawn on the wide frame too: a district's landmark, or someone aboard. */
    landmark?: boolean;
  }
  const items: Item[] = [];
  const cover: number[][] = [];
  // Use the very polygons the painter puts over the deck. Each citizen remembers
  // how many of these had already been drawn when it was painted.
  const solid = (points: number[], style: Parameters<Draw["body"]>[1]): void => {
    if (!c.raidCrew) cover.push(points.slice());
    d.body(points, style);
  };
  const wallH = lerp(0.35, 0.9, k);
  const floor = (box: readonly number[], rgb: number, alpha: number): void => {
    const [x0, y0, x1, y1] = box as [number, number, number, number];
    const f = poly([x0, y0, x1, y0, x1, y1, x0, y1], H);
    d.fill(f, d.ground, 1);
    d.wash(f, rgb, alpha);
  };
  if (wide) drawWideFloors(d, poly, H);
  else {
    floor(ROOMS.engine, 0xb8ad9a, 0.7);
    floor(ROOMS.forge, mix(OXIDE, PAPER, 0.45), 0.75);
    floor(ROOMS.bunks, CANVAS, 0.85);
    floor(ROOMS.galley, mix(BRASS, PAPER, 0.35), 0.7);
    floor(ROOMS.charts, LAND, 0.6);
    floor(ROOMS.wheel, shade(TIMBER, 0.12), 0.8);
  }
  if (!wide) {
    for (const [[x0, y0, x1, y1], lx, ly, r, fade] of [
      [ROOMS.engine, FIREBOX.x, FIREBOX.y, 0.85, fine],
      [ROOMS.forge, ROOMS.forge[0] + 0.95, ROOMS.forge[1] + 0.35, 0.9, 1],
      [ROOMS.galley, 2.2, -1.95, 0.65, 1],
      [ROOMS.bunks, (ROOMS.bunks[0] + ROOMS.bunks[2]) / 2, ROOMS.bunks[1], 0.55, fine],
    ] as const) {
      d.strength = strength * fade;
      lampWash(d, P(lx, ly, H), r * T, r * BACK * T, [...P(x0, y0, H), ...P(x1, y1, H)]);
    }
  }
  // Brick in the forge, grating in the engine room: the floors differ as well as their washes.
  d.strength = strength * (0.35 + 0.4 * k) * (wide ? 0 : 1);
  for (let gx = -6.6; gx < -3.8; gx += 0.36) {
    const [ax, ay] = P(gx, -2.2, H);
    const [bx, by] = P(gx, 2.2, H);
    d.line(ax, ay, bx, by, HAIR, 840 + Math.round(gx * 10));
  }
  for (let by0 = -2.5; by0 < -0.3; by0 += 0.3)
    for (let bx0 = -3.4 + (Math.round(by0 * 10) % 2 ? 0.2 : 0); bx0 < -1.4; bx0 += 0.42) {
      const [ax, ay] = P(bx0, by0, H);
      const [cx, cy] = P(bx0 + 0.36, by0, H);
      d.line(ax, ay, cx, cy, HAIR, 860 + Math.round((bx0 + by0) * 30));
    }
  d.strength = strength;

  // Walls: a far wall stands up with what hangs on it, side walls are low, the near wall is a sill.
  const wall = (
    box: readonly number[],
    key: number,
    hung: (() => void) | null,
    open = false,
  ): void => {
    if (wide) return;
    const [x0, y0, x1, y1] = box as [number, number, number, number];
    const farH = open ? Math.min(wallH, 0.35) : wallH;
    items.push({
      y: y0 - 0.01,
      draw: () => {
        const a = P(x0, y0, H);
        const b = P(x1, y0, H);
        const at = P(x1, y0, H + farH);
        const bt = P(x0, y0, H + farH);
        if (!open) {
          solid([a[0], a[1], b[0], b[1], at[0], at[1], bt[0], bt[1]], {
            smooth: false,
            wash: TIMBER,
            washAlpha: 0.85,
            weight: 0,
          });
          d.path([...bt, ...a, ...b, ...at], CONTOUR);
          d.hatch(
            [
              a[0],
              a[1],
              b[0],
              b[1],
              at[0],
              at[1] + (a[1] - bt[1]) * 0.78,
              bt[0],
              bt[1] + (a[1] - bt[1]) * 0.78,
            ],
            1,
            INK,
            0.45,
          );
          // Its top, a board's thickness seen from above, and the boards it is built of.
          const cap = [
            bt[0],
            bt[1],
            at[0],
            at[1],
            at[0],
            at[1] - 0.1 * BACK * T,
            bt[0],
            bt[1] - 0.1 * BACK * T,
          ];
          solid(cap, {
            smooth: false,
            wash: shade(TIMBER, 0.2),
            washAlpha: 0.9,
            weight: 0,
          });
          d.path(cap, FORM, key + 7, true);
          d.strength = strength * fine * 0.6;
          for (let u = 0.25; u < 1; u += 0.25)
            d.line(
              a[0],
              lerp(a[1], bt[1], u),
              b[0],
              lerp(b[1], at[1], u),
              HAIR,
              key + 8 + Math.round(u * 8),
            );
          d.strength = strength;
        }
        if (hung) hung();
        // The side walls are edge-on in this projection.
        for (const x of [x0, x1]) d.line(...P(x, y0, H + (open ? 0.35 : 0)), ...P(x, y1, H), FORM);
      },
    });
    items.push({
      y: y1 + 0.01,
      draw: () => {
        const a = P(x0, y1, H);
        const b = P(x1, y1, H);
        const at = P(x1, y1, H + 0.12);
        const bt = P(x0, y1, H + 0.12);
        solid([a[0], a[1], b[0], b[1], at[0], at[1], bt[0], bt[1]], {
          smooth: false,
          wash: TIMBER,
          washAlpha: 0.9,
          weight: FORM,
          seed: key + 3,
        });
      },
    });
  };
  // The engine room: pipes and gauges on the far wall, the boiler and its stack, the flywheel.
  wall(ROOMS.engine, 810, () => {
    const [x0, y0, x1] = ROOMS.engine;
    for (let i = 0; i < 3; i++) {
      const z = H + wallH * (0.3 + i * 0.22);
      const a = P(x0 + 0.2, y0, z);
      const b = P(x1 - 0.2, y0, z);
      d.line(a[0], a[1], b[0], b[1], i === 1 ? CONTOUR : FORM, 811 + i);
    }
    d.strength = strength * fine;
    for (let i = 0; i < 3; i++) {
      const [gx, gy] = P(x0 + 0.7 + i * 0.95, y0, H + wallH * 0.72);
      d.body(d.round(gx, gy, 0.16 * T, 0.16 * T, 10), { wash: PAPER, weight: FORM, seed: 815 + i });
      const a = t * 0.6 + i * 2;
      d.line(gx, gy, gx + Math.cos(a) * 0.12 * T, gy + Math.sin(a) * 0.12 * T, FORM, 818 + i);
    }
    const [vx, vy] = P(x1 - 0.5, y0, H + wallH * 0.45);
    d.curve(d.round(vx, vy, 0.2 * T, 0.2 * T, 10).slice(), FORM, 819, true);
    d.line(vx - 0.2 * T, vy, vx + 0.2 * T, vy, FORM, 820);
    d.line(vx, vy - 0.2 * T, vx, vy + 0.2 * T, FORM, 821);
    d.strength = strength;
  });
  items.push({
    y: -0.6,
    draw: () => {
      // The boiler: a drum lying along the hull, brass bands round it.
      const top = H + 0.55;
      const body = [
        ...P(-6.35, -1.3, top),
        ...P(-4.45, -1.3, top),
        ...P(-4.45, 0.05, top),
        ...P(-4.45, 0.05, H),
        ...P(-6.35, 0.05, H),
        ...P(-6.35, 0.05, top),
      ];
      solid(body, { smooth: false, wash: BRASS, washAlpha: 0.85, weight: 0 });
      const faceTop = [
        ...P(-6.35, -1.3, top),
        ...P(-4.45, -1.3, top),
        ...P(-4.45, 0.05, top),
        ...P(-6.35, 0.05, top),
      ];
      d.fill(faceTop, mix(BRASS, PAPER, 0.35), 0.9);
      d.path(body, CONTOUR, 822, true);
      d.line(...P(-6.35, 0.05, top), ...P(-4.45, 0.05, top), FORM);
      d.hatch(
        [
          ...P(-6.35, 0.05, H + 0.15),
          ...P(-4.45, 0.05, H + 0.15),
          ...P(-4.45, 0.05, H),
          ...P(-6.35, 0.05, H),
        ],
        2,
        INK,
        0.55,
      );
      d.strength = strength * fine;
      for (const bx of [-5.9, -5.3, -4.8]) {
        const a = P(bx, -1.3, top);
        const b = P(bx, 0.05, top);
        const cc = P(bx, 0.05, H);
        d.line(a[0], a[1], b[0], b[1], FORM, 824 + Math.round(bx * 10));
        d.line(b[0], b[1], cc[0], cc[1], FORM, 825 + Math.round(bx * 10));
      }
      // The firebox's door, glowing.
      const [fx, fy] = P(FIREBOX.x, FIREBOX.y, H + FIREBOX.z);
      d.body(d.box(fx - 0.18 * T, fy - 0.14 * T, fx + 0.18 * T, fy + 0.14 * T), {
        smooth: false,
        spot: true,
      });
      d.dot(fx, fy, Math.max(2, 0.08 * T), 0xe0702c);
      d.strength = strength;
    },
  });
  items.push({
    y: 1.2,
    draw: () => {
      // The flywheel, turning, with its belt to the boiler.
      const [wx, wy] = P(-4.45, 1.25, H + 0.5);
      const r = 0.55 * T;
      solid(d.round(wx, wy, r * 0.35, r, 14), {
        wash: IRON,
        washAlpha: 0.8,
        weight: CONTOUR,
        seed: 830,
      });
      d.strength = strength * (0.5 + 0.5 * fine);
      for (let i = 0; i < 4; i++) {
        const a = flywheel + (i / 4) * Math.PI;
        d.line(
          wx - Math.cos(a) * r * 0.3,
          wy - Math.sin(a) * r * 0.9,
          wx + Math.cos(a) * r * 0.3,
          wy + Math.sin(a) * r * 0.9,
          FORM,
          831 + i,
        );
      }
      const [bx, by] = P(-5.0, -0.2, H + 0.45);
      d.line(wx, wy - r, bx, by - 0.1 * T, FORM, 835);
      d.line(wx, wy + r * 0.8, bx, by + 0.1 * T, FORM, 836);
      d.strength = strength;
    },
  });

  // The forge: the hood over the hearth on the far wall, tongs and hammers hung, the anvil, the bellows.
  wall(ROOMS.forge, 840, () => {
    const [x0, y0, x1] = ROOMS.forge;
    const hx = x0 + 0.95;
    lampWash(d, P(hx, y0, H + 0.2), 0.68 * T, 0.62 * T, [...P(x0, y0, H + wallH), ...P(x1, y0, H)]);
    const a = P(hx - 0.55, y0, H + wallH * 0.55);
    const b = P(hx + 0.55, y0, H + wallH * 0.55);
    const cc = P(hx + 0.22, y0, H + wallH + 0.55 * k + 0.15);
    const dd = P(hx - 0.22, y0, H + wallH + 0.55 * k + 0.15);
    solid([a[0], a[1], b[0], b[1], cc[0], cc[1], dd[0], dd[1]], {
      smooth: false,
      wash: OXIDE,
      washAlpha: 0.85,
      weight: CONTOUR,
      seed: 841,
    });
    d.hatch(
      [
        ...a,
        ...b,
        lerp(b[0], cc[0], 0.18),
        lerp(b[1], cc[1], 0.18),
        lerp(a[0], dd[0], 0.18),
        lerp(a[1], dd[1], 0.18),
      ],
      2,
      INK,
      0.55,
    );
    // The hearth under it, glowing.
    const [gx, gy] = P(hx, y0 + 0.35, H + 0.2);
    d.body(d.round(gx, gy, 0.5 * T, 0.22 * T, 10), {
      wash: 0x6d5e52,
      washAlpha: 0.9,
      weight: CONTOUR,
      seed: 842,
    });
    d.dot(gx, gy, Math.max(2.5, 0.12 * T), 0xe0702c);
    d.dot(gx + 0.1 * T, gy - 0.03 * T, Math.max(1.5, 0.06 * T), LAMP);
    // The fire: tongues of flame out of the coals, flickering.
    if (T >= 20)
      for (let f = 0; f < 3; f++) {
        const fx = gx + (f - 1) * 0.2 * T;
        const tall = (0.32 + 0.12 * Math.sin(t * 9 + f * 2.1)) * T * (f === 1 ? 1.25 : 1);
        const flame = [
          fx - 0.1 * T,
          gy,
          fx - 0.05 * T,
          gy - tall * 0.5,
          fx + 0.02 * T,
          gy - tall,
          fx + 0.08 * T,
          gy - tall * 0.45,
          fx + 0.1 * T,
          gy,
        ];
        d.fill(flame, 0xe0702c, 0.95, true);
        d.fill(
          flame.map((v, q) => (q % 2 ? gy + (v - gy) * 0.55 : fx + (v - fx) * 0.5)),
          LAMP,
          1,
          true,
        );
        d.curve(flame, HAIR, 848 + f, false, 1, true);
      }
    d.strength = strength * fine;
    for (let i = 0; i < 3; i++) {
      const [tx, ty] = P(x0 + 1.75 + i * 0.16, y0, H + wallH * 0.9);
      const swing = Math.sin(t * 1.4 + i) * sway * 0.4;
      d.line(tx, ty, tx + swing * T, ty + 0.38 * T, FORM, 843 + i);
      if (i === 1)
        d.body(
          d.box(tx - 0.07 * T + swing * T, ty + 0.36 * T, tx + 0.09 * T + swing * T, ty + 0.46 * T),
          { smooth: false, spot: true },
        );
    }
    d.strength = strength;
  });
  items.push({
    y: ANVIL.y - 0.05,
    draw: () => {
      // The anvil on its block: a horn to one side, a flat face, a waist.
      const [ax, ay] = P(ANVIL.x, ANVIL.y, H + ANVIL.z);
      const u = 1.35;
      solid(d.box(ax - 0.16 * T, ay + 0.26 * T * u, ax + 0.16 * T, ay + 0.5 * T * u), {
        smooth: false,
        wash: TIMBER,
        washAlpha: 0.95,
        weight: FORM,
        seed: 844,
      });
      solid(
        [
          ax - 0.42 * T * u,
          ay - 0.02 * T * u,
          ax - 0.22 * T * u,
          ay - 0.07 * T * u,
          ax + 0.34 * T * u,
          ay - 0.07 * T * u,
          ax + 0.34 * T * u,
          ay + 0.08 * T * u,
          ax + 0.14 * T * u,
          ay + 0.12 * T * u,
          ax + 0.1 * T * u,
          ay + 0.26 * T * u,
          ax - 0.12 * T * u,
          ay + 0.26 * T * u,
          ax - 0.14 * T * u,
          ay + 0.1 * T * u,
          ax - 0.26 * T * u,
          ay + 0.06 * T * u,
        ],
        { smooth: false, spot: true, seed: 845 },
      );
      d.fill(
        d.box(ax - 0.2 * T * u, ay - 0.06 * T * u, ax + 0.3 * T * u, ay - 0.03 * T * u),
        PAPER,
        0.7,
      );
    },
  });
  items.push({
    y: -1.95,
    draw: () => {
      // The bellows, pumping.
      const [bx, by] = P(-3.0, -1.75, H + 0.15);
      const w = 0.42 * T;
      const h = (0.1 + 0.12 * pump) * T;
      d.body(
        [
          bx - w,
          by,
          bx - w * 0.2,
          by - h,
          bx + w * 0.7,
          by - h * 0.5,
          bx + w,
          by,
          bx + w * 0.7,
          by + h * 0.5,
          bx - w * 0.2,
          by + h,
        ],
        { smooth: false, wash: 0x8a6a4a, washAlpha: 0.9, weight: CONTOUR, seed: 846 },
      );
      d.strength = strength * fine;
      d.line(bx + w, by, bx + w * 1.6, by - 0.05 * T, FORM, 847);
      d.strength = strength;
    },
  });

  // The bunks: hammocks slung between posts, swinging after each step.
  wall(
    ROOMS.bunks,
    850,
    () => {
      const [x0, y0, x1] = ROOMS.bunks;
      for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) {
        const a = P(x, y0, H);
        const b = P(x, y0, H + wallH);
        d.line(a[0], a[1], b[0], b[1], CONTOUR, 851 + Math.round(x * 10));
      }
      const l = P(x0 + 0.1, y0, H + wallH);
      const r = P(x1 - 0.1, y0, H + wallH);
      d.line(l[0], l[1], r[0], r[1], FORM, 855);
      // Washing hung on the line between the posts, and a lamp on the middle post.
      d.strength = strength * fine;
      for (let w = 0; w < 4; w++) {
        const u = 0.12 + w * 0.22;
        const hx = lerp(l[0], r[0], u);
        const hy = lerp(l[1], r[1], u);
        const swing = Math.sin(t * 1.2 + w) * 0.03 * T + sway * 0.2 * T;
        const cloth = [
          hx - 0.17 * T,
          hy,
          hx + 0.17 * T,
          hy,
          hx + 0.15 * T + swing,
          hy + 0.36 * T,
          hx - 0.15 * T + swing,
          hy + 0.36 * T,
        ];
        d.body(cloth, {
          smooth: false,
          wash: [CANVAS, 0x9fb4c8, 0xc98a6a, CANVAS][w] as number,
          washAlpha: 0.95,
          weight: FORM,
          seed: 856 + w * 3,
        });
      }
      const [lx, ly] = P((x0 + x1) / 2, y0, H + wallH * 0.7);
      d.body(d.round(lx, ly, 0.07 * T, 0.09 * T, 7), {
        wash: LAMP,
        washAlpha: 1,
        weight: FORM,
        seed: 870,
      });
      d.strength = strength;
    },
    true,
  );
  for (let i = 0; i < 3; i++) {
    const hy = 0.65 + i * 0.62;
    items.push({
      y: hy - 0.2,
      draw: () => {
        const swing = Math.sin(t * 1.1 + i * 1.7) * 0.06 + sway * 0.4;
        const a = P(-3.35, hy - 0.15, H + 0.55);
        const b = P(-1.45, hy - 0.15, H + 0.55);
        const m = P(-2.4, hy + swing, H + 0.22);
        if (i === 1 && k < 0.5) return;
        solid(
          [
            a[0],
            a[1],
            m[0] - 0.4 * T,
            m[1] + 0.05 * T,
            m[0] + 0.4 * T,
            m[1] + 0.05 * T,
            b[0],
            b[1],
            m[0] + 0.45 * T,
            m[1] - 0.12 * T,
            m[0] - 0.45 * T,
            m[1] - 0.12 * T,
          ],
          { wash: CANVAS, washAlpha: 0.95, weight: FORM, seed: 856 + i },
        );
        d.strength = strength * fine;
        d.line(a[0], a[1], a[0], a[1] + 0.3 * UP * T, FORM, 859 + i);
        d.line(b[0], b[1], b[0], b[1] + 0.3 * UP * T, FORM, 862 + i);
        d.strength = strength;
      },
    });
  }

  // The galley: pans on the far wall, the stove with a pot steaming, the table.
  wall(ROOMS.galley, 870, () => {
    const [x0, y0, x1] = ROOMS.galley;
    d.strength = strength * fine;
    const rackZ = H + wallH * 0.95;
    const [left, railY] = P(x0 + 0.89, y0, rackZ);
    const [right] = P(x1 - 0.1, y0, rackZ);
    const railHalf = 0.035 * T;
    d.body(d.box(left, railY - railHalf, right, railY + railHalf), {
      smooth: false,
      wash: IRON,
      weight: FORM,
    });
    for (const x of [left + 0.06 * T, right - 0.06 * T]) {
      d.dot(x, railY, 0.022 * T, BRASS);
    }
    for (let i = 0; i < 4; i++) {
      const [x] = P(x0 + 1.07 + i * 0.335, y0, rackZ);
      const handleY = railY + 0.098 * T;
      const panY = railY + 0.24 * T;
      const panRy = 0.11 * T;
      const hookX = x - 0.052 * T;
      d.curve(
        [hookX, railY + railHalf, hookX, handleY, x - 0.027 * T, handleY + 0.02 * T, x, handleY],
        CONTOUR,
      );
      d.line(x, handleY, x, panY - panRy, CONTOUR);
      d.body(d.round(x, panY, 0.13 * T, panRy, 8, 872 + i), {
        wash: i % 2 ? BRASS : IRON,
        washAlpha: 0.85,
        weight: FORM,
        seed: 872 + i,
      });
    }
    d.strength = strength;
  });
  items.push({
    y: -1.9,
    draw: () => {
      const [gx, gy] = P(STOVE.x, STOVE.y, H + STOVE.z);
      solid(d.box(gx - 0.42 * T, gy - 0.18 * T, gx + 0.42 * T, gy + 0.22 * T), {
        smooth: false,
        wash: 0x6d5e52,
        washAlpha: 0.92,
        weight: CONTOUR,
        seed: 880,
      });
      d.body(d.round(gx + 0.1 * T, gy - 0.18 * T, 0.2 * T, 0.12 * T, 9), {
        wash: IRON,
        washAlpha: 0.9,
        weight: FORM,
        seed: 881,
      });
      d.dot(gx - 0.2 * T, gy + 0.06 * T, Math.max(1.6, 0.06 * T), 0xe0702c);
      // The pot's opening is where the cook's stroke ends.
      const [rimX, rimY] = P(POT_OPENING.x, POT_OPENING.y, H + POT_OPENING.z);
      const [ox0, oy0] = [rimX, rimY + 0.12 * T];
      d.body(
        [
          ox0 - 0.26 * T,
          oy0 - 0.12 * T,
          ox0 + 0.26 * T,
          oy0 - 0.12 * T,
          ox0 + 0.3 * T,
          oy0 + 0.06 * T,
          ox0 + 0.2 * T,
          oy0 + 0.2 * T,
          ox0 - 0.2 * T,
          oy0 + 0.2 * T,
          ox0 - 0.3 * T,
          oy0 + 0.06 * T,
        ],
        { wash: IRON, washAlpha: 0.95, weight: CONTOUR, seed: 883 },
      );
      d.fill(d.round(rimX, rimY, 0.26 * T, 0.08 * T, 10), mix(0xc98a4a, PAPER, 0.2), 1);
      if (!c.crew.some((member) => member.station.act === "cook"))
        d.line(ox0 + 0.05 * T, oy0 - 0.14 * T, ox0 + 0.3 * T, oy0 - 0.42 * T, FORM, 884);
      // Steam off it, in drawn puffs.
      for (let i = 0; i < 4; i++) {
        const rise = (t * 0.5 + i / 4) % 1;
        const sx = ox0 + Math.sin(rise * 6 + i) * 0.1 * T - rise * 0.25 * T;
        const sy = oy0 - 0.25 * T - rise * 1.0 * T;
        const r = (0.08 + rise * 0.13) * T;
        d.strength = strength * (1 - smooth(0.55, 1, rise));
        d.body(d.round(sx, sy, r, r * 0.8, 8, 882 + i), {
          wash: PAPER,
          washAlpha: 0.9,
          weight: FORM,
          seed: 882 + i,
        });
      }
      d.strength = strength;
    },
  });
  items.push({
    y: -0.75,
    draw: () => {
      const tb = poly([3.05, -1.25, 4.0, -1.25, 4.0, -0.55, 3.05, -0.55], H + 0.3);
      solid(tb, { smooth: false, wash: TIMBER, washAlpha: 0.95, weight: FORM, seed: 885 });
      d.strength = strength * fine;
      const [bx, by] = P(3.3, -0.9, H + 0.3);
      d.body(d.round(bx, by, 0.12 * T, 0.07 * T, 7), { wash: PAPER, weight: HAIR, seed: 886 });
      d.strength = strength;
    },
  });

  // The chart room: a rack of rolled charts and a pinned map on the far wall, the table, a lamp swinging.
  const chartSwing = Math.sin(t * 1.5) * 0.12 + sway;
  const chartLampTop = P(2.9, 1.65, H + 1.2);
  const chartLamp = [chartLampTop[0] + chartSwing * T, chartLampTop[1] + 0.35 * T] as const;
  wall(ROOMS.charts, 890, () => {
    const [x0, y0, x1] = ROOMS.charts;
    d.strength = strength * fine;
    lampWash(d, chartLamp, 0.54 * T, 0.49 * T, [...P(x0, y0, H + wallH), ...P(x1, y0, H)]);
    d.strength = strength;
    const a = P(x0 + 0.25, y0, H + wallH * 0.2);
    const b = P(x0 + 1.25, y0, H + wallH * 0.2);
    const cc = P(x0 + 1.25, y0, H + wallH * 0.95);
    const dd = P(x0 + 0.25, y0, H + wallH * 0.95);
    d.body([a[0], a[1], b[0], b[1], cc[0], cc[1], dd[0], dd[1]], {
      smooth: false,
      wash: PAPER,
      washAlpha: 1,
      weight: FORM,
      seed: 891,
    });
    d.strength = strength * fine;
    d.curve(
      [
        a[0] + 0.15 * T,
        a[1] - 0.15 * T,
        b[0] - 0.3 * T,
        cc[1] + 0.4 * T,
        cc[0] - 0.1 * T,
        cc[1] + 0.2 * T,
      ],
      HAIR,
      892,
    );
    for (let i = 0; i < 5; i++) {
      const [rx, ry] = P(x1 - 1.0 + i * 0.17, y0, H + wallH * 0.75);
      d.body(d.round(rx, ry, 0.06 * T, 0.06 * T, 6), { wash: CANVAS, weight: FORM, seed: 893 + i });
    }
    d.strength = strength;
  });
  items.push({
    y: 1.95,
    draw: () => {
      const ct = poly([2.0, 1.1, 3.75, 1.1, 3.75, 2.2, 2.0, 2.2], H + 0.3);
      solid(ct, { smooth: false, wash: TIMBER, washAlpha: 0.9, weight: FORM, seed: 900 });
      const mp = poly([2.15, 1.22, 3.55, 1.18, 3.6, 2.08, 2.2, 2.05], H + 0.31);
      d.body(mp, { smooth: false, wash: PAPER, washAlpha: 1, weight: HAIR, seed: 901 });
      d.strength = strength * fine;
      lampWash(d, P(2.9 + chartSwing, 1.65, H + 0.31), 0.48 * T, 0.3 * T, [
        ...P(2.2, 1.23, H + 0.31),
        ...P(3.54, 2.04, H + 0.31),
      ]);
      const [mx, my] = P(2.8, 1.6, H + 0.31);
      d.curve(
        [mx - 0.4 * T, my, mx - 0.1 * T, my - 0.15 * T, mx + 0.3 * T, my + 0.05 * T],
        HAIR,
        902,
      );
      d.dot(mx + 0.3 * T, my + 0.05 * T, Math.max(1.3, 0.04 * T), BLOW);
      // The lamp over it, swinging on its chain.
      const [lx, ly] = chartLamp;
      d.line(...chartLampTop, lx, ly, HAIR, 903);
      d.body(d.round(lx, ly, 0.08 * T, 0.1 * T, 7), {
        wash: LAMP,
        washAlpha: 0.9,
        weight: FORM,
        seed: 904,
      });
      d.strength = strength;
    },
  });

  // The wheelhouse: an arched window frame on the far wall, the wheel turning, the binnacle.
  wall(ROOMS.wheel, 910, () => {
    const [x0, y0, x1] = ROOMS.wheel;
    const a = P(x0 + 0.35, y0, H + wallH * 0.3);
    const b = P(x1 - 0.35, y0, H + wallH * 0.3);
    const top = P((x0 + x1) / 2, y0, H + wallH + 0.25 * k);
    d.curve(
      [a[0], a[1], a[0], top[1] + 0.2 * T, top[0], top[1], b[0], top[1] + 0.2 * T, b[0], b[1]],
      CONTOUR,
      911,
    );
    d.strength = strength * fine;
    d.line(top[0], top[1], top[0], a[1], FORM, 912);
    d.line(a[0], (a[1] + top[1]) / 2 + 0.1 * T, b[0], (a[1] + top[1]) / 2 + 0.1 * T, FORM, 913);
    d.strength = strength;
  });
  items.push({
    y: 0.05,
    landmark: true,
    draw: () => {
      if (wide) {
        // Face on at the prow, on a short post: a rim, eight spokes with their handles out past
        // it, and the hub.
        const W = WIDE_WHEEL;
        const [wx, wy] = P(W.x, W.y, H + W.z);
        const r = W.r * T;
        const [px0, py0] = P(W.x, W.y, H);
        d.line(px0, py0, wx, wy, CONTOUR, 925);
        const turn = wheelTurn;
        for (let i = 0; i < 4; i++) {
          const a = turn + (i / 4) * Math.PI;
          const ex = Math.cos(a) * (r + 2.6);
          const ey = Math.sin(a) * (r + 2.6);
          d.line(wx - ex, wy - ey, wx + ex, wy + ey, FORM, 921 + i);
        }
        d.curve(d.round(wx, wy, r, r, 16).slice(), CONTOUR, 920, true);
        d.dot(wx, wy, Math.max(2.2, 0.16 * T));
        return;
      }
      const [wx, wy] = P(HELM_WHEEL.x, HELM_WHEEL.y, H + 0.45);
      const r = 0.42 * T;
      const thin = 0.32;
      const spoke = 0.42;
      d.curve(d.round(wx, wy, r * thin, r, 12).slice(), CONTOUR, 920, true);
      const turn = wheelTurn;
      for (let i = 0; i < 4; i++) {
        const a = turn + (i / 4) * Math.PI;
        d.line(
          wx - Math.cos(a) * r * spoke,
          wy - Math.sin(a) * r * 1.25,
          wx + Math.cos(a) * r * spoke,
          wy + Math.sin(a) * r * 1.25,
          FORM,
          921 + i,
        );
      }
      d.dot(wx, wy, Math.max(2, 0.06 * T));
      const [px0, py0] = P(HELM_WHEEL.x, HELM_WHEEL.y, H);
      d.line(px0, py0, wx, wy + r * 0.6, CONTOUR, 925);
    },
  });

  // Gun posts at either end, the guns turning.
  for (const [gx, dir, key] of [
    [6.85, 1, 930],
    [-6.85, -1, 940],
  ] as const) {
    items.push({
      y: -0.25,
      draw: () => {
        const [cx, cy] = P(gx, 0, H + 0.18);
        solid(d.round(cx, cy, 0.5 * T, 0.4 * T, 12), {
          wash: IRON,
          washAlpha: 0.8,
          weight: CONTOUR,
          seed: key,
        });
        const aim = c.gunAim
          ? (c.gunAim[dir > 0 ? 0 : 1] as number)
          : dir * (0.25 * Math.sin(t * 0.3 + key)) + (dir < 0 ? Math.PI : 0);
        const ax = Math.cos(aim);
        const ay = Math.sin(aim) * BACK;
        const len = 1.15 * T;
        solid(
          [
            cx - ay * 0.12 * T,
            cy + ax * 0.12 * T - 0.1 * T,
            cx + ax * len - ay * 0.08 * T,
            cy + ay * len + ax * 0.08 * T - 0.12 * T,
            cx + ax * len + ay * 0.08 * T,
            cy + ay * len - ax * 0.08 * T - 0.12 * T,
            cx + ay * 0.12 * T,
            cy - ax * 0.12 * T - 0.1 * T,
          ],
          { smooth: false, spot: true, seed: key + 1 },
        );
      },
    });
  }

  // The open deck: the bench, the hatch and its crane, stores, the winch.
  items.push({
    y: -1.75,
    draw: () => {
      const bt = poly([-0.55, -2.15, 0.45, -2.15, 0.45, -1.75, -0.55, -1.75], H + 0.35);
      solid(bt, { smooth: false, wash: TIMBER, washAlpha: 0.95, weight: CONTOUR, seed: 950 });
      d.strength = strength * fine;
      const [vx, vy] = P(-0.3, -1.95, H + 0.35);
      d.body(d.box(vx - 0.12 * T, vy - 0.1 * T, vx + 0.12 * T, vy + 0.04 * T), {
        smooth: false,
        wash: IRON,
        washAlpha: 0.9,
        weight: FORM,
        seed: 951,
      });
      const [sx, sy] = P(0.15, -1.95, H + 0.36);
      d.line(sx - 0.2 * T, sy, sx + 0.25 * T, sy - 0.05 * T, CONTOUR, 952);
      d.strength = strength;
    },
  });
  items.push({
    y: 1.05,
    landmark: true,
    draw: () => {
      const hatch = poly([0.45, 0.6, 1.5, 0.6, 1.5, 1.5, 0.45, 1.5], H + 0.05);
      d.fill(hatch, INK, 0.9);
      d.path(hatch, CONTOUR, 955, true);
      // The crane: a post, a jib that turns, a crate on its line. The wide frame has its own.
      if (wide) return;
      const [cx, cy] = P(1.55, 0.55, H);
      const top = P(1.55, 0.55, H + 1.5);
      d.line(cx, cy, top[0], top[1], CONTOUR, 956);
      const turn = craneTurn;
      const jx = top[0] + Math.cos(turn) * 1.1 * T;
      const jy = top[1] + Math.sin(turn) * 0.6 * BACK * T - 0.1 * T;
      d.line(top[0], top[1], jx, jy, CONTOUR, 957);
      const hang = (0.5 + (works ? 0 : 0.2 * Math.sin(t * 0.9))) * UP * T;
      const swing = sway * T * 0.6;
      d.line(jx, jy, jx + swing, jy + hang, HAIR, 958);
      solid(d.box(jx + swing - 0.16 * T, jy + hang, jx + swing + 0.16 * T, jy + hang + 0.24 * T), {
        smooth: false,
        wash: TIMBER,
        washAlpha: 0.95,
        weight: FORM,
        seed: 959,
      });
    },
  });
  if (wide)
    items.push({
      y: WIDE_CRANE.y,
      landmark: true,
      draw: () => {
        // The wide frame's crane (WIDE_CRANE): a post, a jib heeled on it leaning out over the far
        // rail, a stay from the post's head to the jib's tip, and a crate on the line below it,
        // swinging a little as the hull breathes.
        const K = WIDE_CRANE;
        const foot = P(K.x, K.y, H);
        const head = P(K.x, K.y, H + K.head);
        const heel = P(K.x, K.y, H + K.heel);
        const tip = P(K.tip[0], K.tip[1], H + K.tip[2]);
        d.line(foot[0], foot[1], head[0], head[1], CONTOUR, 956);
        d.line(heel[0], heel[1], tip[0], tip[1], CONTOUR, 957);
        d.line(head[0], head[1], tip[0], tip[1], FORM, 960);
        const swing = sway * T * 0.3;
        const drop = (K.drop + 0.04 * Math.sin(t * 0.9)) * UP * T;
        d.line(tip[0], tip[1], tip[0] + swing, tip[1] + drop, FORM, 958);
        const lx = tip[0] + swing;
        const ly = tip[1] + drop;
        solid(d.box(lx - (K.load[0] / 2) * T, ly, lx + (K.load[0] / 2) * T, ly + K.load[1] * T), {
          smooth: false,
          wash: TIMBER,
          washAlpha: 0.95,
          weight: FORM,
          seed: 959,
        });
      },
    });
  const stores: [number, number, number][] = [
    [-1.0, 2.05, 0],
    [-0.55, 2.2, 1],
    [1.15, -2.3, 0],
    [1.45, -2.0, 1],
    [6.3, -1.0, 0],
    [-6.6, 1.5, 1],
  ];
  for (const [x, y, kind] of stores) {
    items.push({
      y,
      draw: () => {
        if (k < 0.4 && (x < -6 || x > 6)) return;
        const [cx, cy] = P(x, y, H + 0.18);
        const s = 0.24 * T;
        if (kind === 0) {
          solid(d.box(cx - s, cy - s * 0.8, cx + s, cy + s * 0.8), {
            smooth: false,
            wash: TIMBER,
            washAlpha: 0.95,
            weight: FORM,
            seed: 960 + Math.round(x * 10),
          });
          d.line(cx - s, cy - s * 0.8, cx + s, cy + s * 0.8, HAIR, 961);
        } else {
          solid(d.round(cx, cy, s * 0.85, s * 0.75, 9), {
            wash: 0xa8845a,
            washAlpha: 0.95,
            weight: FORM,
            seed: 962 + Math.round(x * 10),
          });
          d.curve(d.round(cx, cy, s * 0.5, s * 0.42, 8).slice(), HAIR, 963, true);
        }
      },
    });
  }
  items.push({
    y: 0.9,
    draw: () => {
      // The winch: a drum of rope on two cheeks.
      const [wx, wy] = winchMouth(c);
      solid(d.box(wx - 0.3 * T, wy - 0.14 * T, wx + 0.3 * T, wy + 0.14 * T), {
        smooth: false,
        wash: CANVAS,
        washAlpha: 0.95,
        weight: CONTOUR,
        seed: 965,
      });
      d.strength = strength * fine;
      for (let i = 0; i < 4; i++)
        d.line(
          wx - 0.24 * T + i * 0.16 * T,
          wy - 0.14 * T,
          wx - 0.2 * T + i * 0.16 * T,
          wy + 0.14 * T,
          HAIR,
          966 + i,
        );
      d.strength = strength;
    },
  });

  // The rail: posts and a top rail round the deck; the far half now, the near half in front of everyone.
  const railHalf = (sign: 1 | -1): void => {
    const railY = (x: number): number => sign * halfWidth(x) * 0.97;
    const anchors = STAY_FEET.filter(([, side]) => side === sign).map(([x]) => x);
    const posts = Array.from({ length: 16 }, (_, i) => lerp(-7.3, 7.4, i / 15)).filter((x) =>
      anchors.every((anchor) => Math.abs(x - anchor) >= 0.11),
    );
    for (const x of [...posts, ...anchors]) {
      const y = railY(x);
      d.line(...P(x, y, H), ...P(x, y, H + 0.28), FORM);
    }
    const corners = [-7.3, -7.2, -6.2, 3.8, 6.4, 7.4];
    d.path(
      corners.flatMap((x) => P(x, railY(x), H + 0.28)),
      CONTOUR,
    );
  };
  items.push({ y: -3.2, draw: () => railHalf(-1) });

  // Citizens aboard.
  const raidCrew = c.raidCrew;
  const posed: { citizen: CityDrawn["aboard"][number]; art: LiveFigure; from: number }[] = [];
  for (const { member, x: fx, y: fy, hy, p, art, size } of crewDrawings(c, H)) {
    const sp = member.station;
    const z = H + sp.z;
    items.push({
      landmark: true,
      y: sp.z > 0 ? 0.3 : hy,
      draw: () => {
        if (sp.z > 0) {
          // The crow's nest: its basket's back, the lookout, its front.
          const [nx, ny] = P(MAST_AT.x, 0, z);
          d.body(d.round(nx, ny, 0.45 * T, 0.2 * T, 10), {
            wash: TIMBER,
            washAlpha: 0.9,
            weight: CONTOUR,
            seed: 990,
          });
          if (raidCrew) d.registered(() => raidCrew(d, member.look, p, fx, fy, size), false);
          else drawLiveCitizen(d, member.look, art, fx, fy, size);
          const front = [
            nx - 0.45 * T,
            ny,
            nx + 0.45 * T,
            ny,
            nx + 0.4 * T,
            ny + 0.32 * T,
            nx - 0.4 * T,
            ny + 0.32 * T,
          ];
          d.body(front, {
            smooth: false,
            wash: TIMBER,
            washAlpha: 0.95,
            weight: CONTOUR,
            seed: 991,
          });
        } else if (raidCrew) d.registered(() => raidCrew(d, member.look, p, fx, fy, size), false);
        else drawLiveCitizen(d, member.look, art, fx, fy, size);
        const citizen = {
          look: member.look,
          x: fx,
          y: fy,
          size,
          pose: p,
          sort: sp.z > 0 ? 0.3 : hy,
          nest: sp.z > 0,
          outlined: false,
        };
        drawn.aboard.push(citizen);
        if (sp.z <= 0) posed.push({ citizen, art, from: cover.length });
      },
    });
  }

  // The mast: up out of the open deck, stays to the corners, the nest, the lantern at its head.
  const mastDepth = 0.02;
  const m0 = P(MAST_AT.x, 0, H);
  const m1 = P(MAST_AT.x, 0, H + mastHigh);
  if (!wide)
    for (const sign of [-1, 1]) {
      items.push({
        // The far stays pass behind the wall fittings and chimney. The near
        // pair leaves the mast on the crew's side.
        y: sign < 0 ? -3.1 : mastDepth - 0.001,
        draw: () => {
          d.strength = strength * (0.65 + 0.35 * fine);
          for (const [x, side] of STAY_FEET) {
            if (side !== sign) continue;
            const [ax, ay] = P(x, side * halfWidth(x) * 0.97, H + 0.28);
            d.line(m1[0], m1[1] + 0.55 * T, ax, ay, HAIR);
            d.dot(ax, ay, 1.35);
          }
          d.strength = strength;
        },
      });
    }
  const mast = [
    m0[0] - 0.12 * T,
    m0[1],
    m1[0] - 0.08 * T,
    m1[1],
    m1[0] + 0.08 * T,
    m1[1],
    m0[0] + 0.12 * T,
    m0[1],
  ];
  items.push({
    y: mastDepth,
    landmark: true,
    draw: () => {
      d.body(d.round(m0[0], m0[1], 0.32 * T, 0.24 * T, 10), {
        wash: TIMBER,
        washAlpha: 0.9,
        weight: CONTOUR,
        seed: 1000,
      });
      // The scripted raid checks its own mast, together with boarders and blows.
      if (!c.raidCrew) cover.push(mast);
      d.body(mast, { smooth: false, wash: TIMBER, washAlpha: 0.9, weight: CONTOUR, seed: 1005 });
      d.hatch(
        [m0[0] + 0.02 * T, m0[1], m1[0], m1[1], m1[0] + 0.08 * T, m1[1], m0[0] + 0.12 * T, m0[1]],
        2,
        INK,
        0.5,
      );
      // A yard across it, and the pennant streaming back.
      const yard = P(MAST_AT.x, 0, H + mastHigh * 0.82);
      if (!wide)
        d.line(
          yard[0] - 0.8 * T,
          yard[1] + 0.05 * T,
          yard[0] + 0.8 * T,
          yard[1] - 0.05 * T,
          CONTOUR,
          1006,
        );
      const flap = Math.sin(t * 3.2) * 0.08 * T;
      d.body(
        [
          m1[0],
          m1[1] - 0.05 * T,
          m1[0] - 0.9 * T,
          m1[1] + 0.05 * T + flap,
          m1[0] - 0.75 * T,
          m1[1] + 0.15 * T + flap,
          m1[0] - 0.95 * T,
          m1[1] + 0.25 * T + flap,
          m1[0],
          m1[1] + 0.22 * T,
        ],
        { smooth: false, wash: OXIDE, washAlpha: 0.95, weight: FORM, seed: 1007 },
      );
      if (c.crew.every((m) => m.station.z <= 0)) {
        const [nx, ny] = P(MAST_AT.x, 0, H + NEST_HIGH);
        d.body(d.round(nx, ny, 0.45 * T, 0.2 * T, 10), {
          wash: TIMBER,
          washAlpha: 0.9,
          weight: CONTOUR,
          seed: 990,
        });
        d.body(
          [
            nx - 0.45 * T,
            ny,
            nx + 0.45 * T,
            ny,
            nx + 0.4 * T,
            ny + 0.32 * T,
            nx - 0.4 * T,
            ny + 0.32 * T,
          ],
          { smooth: false, wash: TIMBER, washAlpha: 0.95, weight: CONTOUR, seed: 991 },
        );
      }
    },
  });
  // The lantern at the mast's head, after everyone aboard so the lookout never covers it.
  const lantern = mastLantern(c);
  items.push({
    y: 0.5,
    draw: () => {
      const m1 = P(MAST_AT.x, 0, H + MAST_HIGH);
      const { x: lx, y: ly, size: s } = lantern;
      // The brass cap and base stop the light. The three tones sit inside the glass.
      d.line(m1[0], m1[1] - 0.2 * T, lx, ly - s * 1.1, FORM, 1012);
      d.curve(d.round(lx, ly - s * 1.25, s * 0.28, s * 0.22, 8).slice(), FORM, 1013, true);
      d.body(lantern.glass, {
        smooth: false,
        wash: mix(BRASS, LAMP, 0.45),
        washAlpha: 1,
        weight: CONTOUR,
        seed: 1008,
      });
      d.body(lantern.cap, {
        smooth: false,
        wash: BRASS,
        washAlpha: 0.95,
        weight: FORM,
        seed: 1009,
      });
      d.body(lantern.base, {
        smooth: false,
        wash: BRASS,
        washAlpha: 0.95,
        weight: FORM,
        seed: 1010,
      });
      d.fill(d.round(lx, ly + s * 0.1, s * 0.52, s * 0.52, 8), LAMP);
      d.fill(
        d.round(lx, ly + s * 0.1, s * 0.26, s * 0.29, 8),
        mix(LAMP, 0xe0702c, 0.4 + 0.6 * c.lantern),
      );
      d.line(lx, ly - s * 0.72, lx, ly + s * 0.72, HAIR, 1014);
      c.afterLantern?.();
    },
  });

  // The stack and its smoke, drifting back as it walks.
  items.push({
    y: -0.95,
    landmark: true,
    draw: () => {
      // On the wide frame the engine room's stack stands from the deck, taller and broader.
      const s0 = P(-5.85, -0.85, H + (wide ? 0.1 : 0.55));
      const s1 = P(-5.85, -0.85, H + (wide ? 2.8 : 2.2));
      const sw = (wide ? 0.34 : 0.2) * T;
      solid([s0[0] - sw, s0[1], s1[0] - sw, s1[1], s1[0] + sw, s1[1], s0[0] + sw, s0[1]], {
        smooth: false,
        wash: IRON,
        washAlpha: 0.95,
        weight: CONTOUR,
        seed: 1010,
      });
      d.hatch([s0[0], s0[1], s1[0], s1[1], s1[0] + sw, s1[1], s0[0] + sw, s0[1]], 2, INK, 0.6);
      d.fill(d.round(s1[0], s1[1], sw, sw * 0.4, 8), INK, 1);
      // Smoke as drawn puffs: each a scalloped outline with a grey wash and hatching on its shade side,
      // held whole until late in its rise.
      for (let i = 4; i >= 0; i--) {
        const age = (t * 0.45 + i / 5) % 1;
        const r = (0.2 + age * 0.42) * T;
        const drift = -age * (0.6 + c.walk * 1.6) * T;
        const sx = s1[0] + drift + Math.sin(age * 5 + i) * 0.1 * T;
        const sy = s1[1] - 0.25 * T - age * 1.6 * T;
        d.strength = strength * (1 - smooth(0.65, 1, age));
        const puff: number[] = [];
        for (let k2 = 0; k2 < 14; k2++) {
          const a = (k2 / 14) * Math.PI * 2;
          const lobe = k2 % 2 ? 0.86 : 1.04;
          puff.push(sx + Math.cos(a) * r * lobe, sy + Math.sin(a) * r * 0.78 * lobe);
        }
        d.body(puff, { wash: 0xbdb5aa, washAlpha: 0.85, weight: FORM, seed: 1011 + i });
        d.hatch(
          [sx, sy, sx + r, sy, sx + r * 0.7, sy + r * 0.6, sx - r * 0.2, sy + r * 0.75],
          1,
          INK,
          0.5,
          true,
        );
      }
      d.strength = strength;
    },
  });

  // Bunting from the mast's head to the stern and the prow, swaying after each step.
  for (const [depth, end] of [
    [-3.05, P(-7.25, 0, H + 0.6)],
    [mastDepth - 0.001, P(7.4, halfWidth(7.4) * 0.97, H + 0.28)],
  ] as const)
    items.push({
      y: depth,
      draw: () => {
        const top = P(MAST_AT.x, 0, H + MAST_HIGH * 0.95);
        const sag = (0.35 + sway * 0.6) * T;
        const line: number[] = [];
        for (let k = 0; k <= 10; k++) {
          const u = k / 10;
          line.push(lerp(top[0], end[0], u), lerp(top[1], end[1], u) + Math.sin(u * Math.PI) * sag);
        }
        d.curve(line, HAIR, 1030);
        if (k < 0.3) return;
        d.strength = strength * smooth(0.3, 0.8, k);
        for (let f = 1; f < 10; f++) {
          const u = f / 10;
          const x0 = lerp(top[0], end[0], u);
          const y0 = lerp(top[1], end[1], u) + Math.sin(u * Math.PI) * sag;
          const flag = 0.16 * T;
          const tint = [OXIDE, BRASS, CANVAS][f % 3] as number;
          d.body(
            [
              x0 - flag * 0.5,
              y0,
              x0 + flag * 0.5,
              y0,
              x0 + Math.sin(t * 2 + f) * 2,
              y0 + flag * 1.3,
            ],
            { smooth: false, wash: tint, washAlpha: 0.95, weight: HAIR, seed: 1035 + f },
          );
        }
        d.strength = strength;
      },
    });
  items.push({
    y: 0.03,
    draw: () => {
      // The flag at the stern.
      const pole = P(-7.25, 0, H + 0.2);
      const head = P(-7.25, 0, H + 1.6);
      d.line(pole[0], pole[1], head[0], head[1], CONTOUR, 1040);
      const flap = Math.sin(t * 2.6) * 0.06 * T;
      d.body(
        [
          head[0],
          head[1],
          head[0] - 0.75 * T,
          head[1] + 0.1 * T + flap,
          head[0] - 0.7 * T,
          head[1] + 0.45 * T + flap,
          head[0],
          head[1] + 0.4 * T,
        ],
        { smooth: false, wash: OXIDE, washAlpha: 0.95, weight: FORM, seed: 1041 },
      );
    },
  });
  items.push({ y: 3.2, draw: () => railHalf(1) });
  if (c.more)
    for (const { y, draw } of c.more(P, H))
      items.push({ y, draw: () => d.registered(draw, false), landmark: true });
  const shown = wide ? items.filter((it) => it.landmark) : items;
  shown.sort((a, b) => a.y - b.y);
  for (const item of shown) item.draw();

  // ---- A ramp on the near side comes down in front of the hull.
  if (c.rampSide > 0) drawRamp(d, c, P, H, 1);

  // ---- The near legs, in front of everything aboard.
  for (const [i, def] of LEGS.entries())
    if (def.side > 0) drawLeg(d, joints[i] as (typeof joints)[number], T, def.side);
  // Give a covered head or body its outline at the same feet (docs/art.md, section 4).
  cover.push(...nearLegShapes(c));
  for (const { citizen, art, from } of posed) {
    const { look, x, y, size, pose } = citizen;
    const head = figureHead(look, art, x, y, size);
    const fig = art.aboard ? head : figureBox(x, y, size, (y - head[1]) / size);
    const shapes = cover.slice(from);
    const covered = legCovers(
      shapes,
      x,
      y,
      size,
      c.raidCrew ? undefined : head,
      c.raidCrew ? undefined : fig,
    );
    if (!(c.outline?.(look.id, covered) ?? covered)) continue;
    citizen.outlined = true;
    if (raidCrew) {
      const ink = d.ink;
      d.ink = shade(look.cloak, 0.25);
      d.registered(() => raidCrew(d, look, { ...pose, outline: true }, x, y, size), false);
      d.ink = ink;
    } else drawLiveCitizen(d, look, art, x, y, size, true);
  }

  // The outline of deck and side together, for who is behind the hull.
  for (let i = 0; i < HULL.length; i += 2) {
    const y = HULL[i + 1] as number;
    if (y <= 0) drawn.hull.push(...P(HULL[i] as number, y, H));
  }
  for (let i = NEAR_SIDE.length - 1; i >= 0; i--) {
    const [x, y] = NEAR_SIDE[i] as readonly [number, number];
    drawn.hull.push(...P(x * 0.97, y * 0.9, H - HULL_DEEP));
  }
  d.strength = strength;
  return drawn;
}

/**
 * How far the mast's head stands above the highest knee on screen, in pixels, for a city parked
 * at `T` px a tile: on the wide frame it is the highest point of the city.
 */
export function mastOverKnees(T: number, wide: boolean): number {
  const c: Where = { ox: 0, oy: 0, T, t: 0, gait: 0, walk: 0, settle: 1 };
  const H = hullRide(0, 0, 0, 1).belly + HULL_DEEP;
  let knee = Number.POSITIVE_INFINITY;
  for (const leg of LEGS) knee = Math.min(knee, legJoints(c, H, leg, footAt(leg, 0, 0, 1)).knee[1]);
  return knee + (H + (wide ? WIDE_MAST : MAST_HIGH)) * UP * T;
}

/**
 * The crane and the wheel on the wide frame, in hull-local tiles (the look pass on #563). The
 * crane's post stands over three tiles along the deck from the mast, in the gap between the third
 * and fourth far legs, with its jib heeled on the post and leaning out over the far rail, held by
 * a stay from the post's head; its line and load hang against the ground beyond the hull. The
 * wheel stands face on at the prow on a short post, under the fourth far leg's thigh and clear of
 * it, as the legs stand parked.
 */
export const WIDE_CRANE = {
  x: 3.6,
  y: -1.45,
  /** The post's head and the jib's heel, above the deck. */
  head: 2.2,
  heel: 1.75,
  /** The jib's tip: along, across and above the deck. */
  tip: [5.8, -4.0, 1.4],
  /** The line's drop below the tip, and the load's width and height. */
  drop: 0.55,
  load: [0.5, 0.36],
} as const;
export const WIDE_WHEEL = { x: 7.2, y: 0.1, z: 0.8, r: 0.93 } as const;

/** Where the wide frame's crane, wheel and legs fall on screen, parked, about the city's middle. */
export function wideLandmarks(T: number): {
  mast: { x: number; foot: number; head: number };
  post: [number, number, number, number];
  jib: [number, number, number, number];
  stay: [number, number, number, number];
  line: [number, number, number, number];
  load: [number, number, number, number];
  wheel: { x: number; y: number; r: number };
  /** Each leg's thigh and shin as hip, knee, foot, and the beam's half width at each. */
  legs: { hip: [number, number]; knee: [number, number]; foot: [number, number] }[];
  half: [number, number, number];
  /** The far rail on screen at x along the hull. */
  rail: (x: number) => number;
} {
  const H = hullRide(0, 0, 0, 1).belly + HULL_DEEP;
  const c: Where = { ox: 0, oy: 0, T, t: 0, gait: 0, walk: 0, settle: 1 };
  const P = (x: number, y: number, z: number): [number, number] => [
    x * T,
    y * BACK * T - z * UP * T,
  ];
  const K = WIDE_CRANE;
  const foot = P(K.x, K.y, H);
  const head = P(K.x, K.y, H + K.head);
  const heel = P(K.x, K.y, H + K.heel);
  const tip = P(K.tip[0], K.tip[1], H + K.tip[2]);
  const drop = tip[1] + K.drop * UP * T;
  const W = WIDE_WHEEL;
  const [wx, wy] = P(W.x, W.y, H + W.z);
  const px = T / 30;
  return {
    mast: {
      x: MAST_AT.x * T,
      foot: P(MAST_AT.x, 0, H)[1],
      head: P(MAST_AT.x, 0, H + WIDE_MAST)[1],
    },
    post: [foot[0], foot[1], head[0], head[1]],
    jib: [heel[0], heel[1], tip[0], tip[1]],
    stay: [head[0], head[1], tip[0], tip[1]],
    line: [tip[0], tip[1], tip[0], drop],
    load: [tip[0] - (K.load[0] / 2) * T, drop, tip[0] + (K.load[0] / 2) * T, drop + K.load[1] * T],
    wheel: { x: wx, y: wy, r: W.r * T },
    legs: LEGS.map((leg) => legJoints(c, H, leg, footAt(leg, 0, 0, 1))),
    half: [10 * px, 7 * px, 4 * px],
    rail: (x: number) => P(x, -halfWidth(x), H)[1],
  };
}

/**
 * The district floors on the wide frame: each district's wash at 40% over the deck's timber, so
 * the deck reads as one deck, and a form line round each room drawn once where two rooms meet.
 */
function drawWideFloors(
  d: Draw,
  poly: (pts: readonly number[], z: number) => number[],
  H: number,
): void {
  // The rooms, with the ones that share a wall meeting on it and each corner a little off true.
  const rooms: [readonly number[], number, readonly (0 | 1 | 2 | 3)[]][] = [
    [ROOMS.engine, 0xb8ad9a, [0, 1, 2, 3]],
    [[-3.5, -2.6, -1.3, 0], mix(OXIDE, PAPER, 0.45), [0, 1, 2, 3]],
    [[-3.5, 0, -1.3, 2.6], CANVAS, [1, 2, 3]],
    [[1.7, -2.65, 4.1, 0], mix(BRASS, PAPER, 0.35), [0, 1, 2, 3]],
    [[1.7, 0, 4.1, 2.65], LAND, [1, 2, 3]],
    [ROOMS.wheel, shade(TIMBER, 0.12), [0, 1, 2, 3]],
  ];
  const off = (x: number, y: number, k: number): number =>
    (hash(Math.round(x * 10), Math.round(y * 10), k) - 0.5) * 0.16;
  for (const [n, [box, rgb, sides]] of rooms.entries()) {
    const [x0, y0, x1, y1] = box as [number, number, number, number];
    // Corners off true by the same amount for both rooms that share them.
    const c = [x0, y0, x1, y0, x1, y1, x0, y1].map(
      (v, i, a) => v + off(a[i - (i % 2)] as number, a[i - (i % 2) + 1] as number, i % 2),
    );
    const f = poly(c, H);
    d.wash(f, rgb, 0.4);
    for (const side of sides) {
      const j = (side + 1) % 4;
      d.line(
        f[side * 2] as number,
        f[side * 2 + 1] as number,
        f[j * 2] as number,
        f[j * 2 + 1] as number,
        FORM,
        860 + n * 4 + side,
      );
    }
  }
}

/** The ramp: timber, through a gap in the rail, folded up against it when stowed. */
function drawRamp(
  d: Draw,
  c: TopCity,
  P: (x: number, y: number, z: number) => [number, number],
  H: number,
  side: 1 | -1,
): void {
  const edge = halfWidth(5.0) * side;
  // Stowed, it is folded in two and stands half a tile up against the rail; it unfolds as it comes down.
  const e = easeInOut(clamp(c.ramp));
  const R = lerp(0.55, Math.hypot(3.2, H), e);
  const down = Math.atan2(3.2, -H);
  const a = down * e;
  const endY = edge + Math.sin(a) * R * side;
  const endZ = H + Math.cos(a) * R;
  const x0 = 4.4;
  const x1 = 5.6;
  const q = [
    ...P(x0, edge, H),
    ...P(x1, edge, H),
    ...P(x1 + 0.35, endY, endZ),
    ...P(x0 + 0.35, endY, endZ),
  ];
  d.body(q, { smooth: false, wash: TIMBER, washAlpha: 0.92, weight: CONTOUR, seed: 1020 + side });
  const strength = d.strength;
  d.strength = strength * smooth(0.3, 0.8, c.T / 66) * 0.8 + strength * 0.2;
  for (let i = 1; i < 8; i++) {
    const u = i / 8;
    const l = P(x0 + 0.35 * u, lerp(edge, endY, u), lerp(H, endZ, u));
    const r = P(x1 + 0.35 * u, lerp(edge, endY, u), lerp(H, endZ, u));
    d.line(l[0], l[1], r[0], r[1], HAIR, 1022 + i);
  }
  d.strength = strength;
  if (c.ramp > 0.98) {
    const [fx, fy] = P(x0 + 0.35, endY, 0);
    const [gx, gy] = P(x1 + 0.35, endY, 0);
    d.wash(
      [fx - 4, fy, gx + 4, gy, gx + 8, gy + 0.3 * c.T, fx, fy + 0.3 * c.T],
      SHADOW,
      0.24,
      false,
    );
  }
}

/** The ring of strokes and puff of dust where a foot has come down, flattened to lie on the ground. */
export function drawFootfallTop(d: Draw, age: number, key: number): void {
  if (age > 1.6) return;
  const k = age / 1.6;
  const strength = d.strength;
  const held = Math.floor(age * 12) / 12 / 1.6;
  const r = 40 + 80 * (1 - (1 - held) ** 2);
  d.strength = strength * (1 - k) ** 0.7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + hash(key, i) * 0.4;
    const r0 = r * (0.78 + hash(i, key) * 0.1);
    const r1 = r * (1.0 + hash(i, key + 1) * 0.16);
    d.line(
      Math.cos(a) * r0,
      Math.sin(a) * r0 * BACK * 0.55,
      Math.cos(a) * r1,
      Math.sin(a) * r1 * BACK * 0.55,
      a > Math.PI ? FORM : CONTOUR,
      key + i,
    );
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const px = side * (30 + held * 60 + i * 9);
    const py = -6 - held * 26 * (0.5 + hash(i, key + 2));
    const pr = 8 + held * 14 + i * 2;
    d.fill(d.round(px, py, pr, pr * 0.7, 8, key + i), PAPER, 0.7, true);
    d.curve(d.round(px, py, pr, pr * 0.7, 8, key + i).slice(0, 12), FORM, key + i + 20);
  }
  d.strength = strength;
}
