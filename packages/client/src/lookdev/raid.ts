// The raid (docs/art.md, sections 6 and 12; the art brief on #445): 46
// seconds from 0:56 on the cycle clock, with 15 aboard. The transit frame
// widens from 100 to 50 px a tile as a raider rig comes up on the city's
// near side: three tower wagons on solid wheels behind a horned, armoured
// head. It throws three ropes to the near rail at 22.5 s and its crew comes
// across them; at 43 s the fight is aboard, at the rail and amidships.
//
// The rig's own tiles: x along it with the head at the plus end, y across
// with plus toward the viewer, z up. It goes through the city's projection.

import { type BeastPose, beastPose, drawBrute, drawElite, drawHound, ringOf } from "./beasts.ts";
import { GAIT_SECONDS } from "./city.ts";
import {
  crewPlaces,
  drawTransitPlan,
  itemInk,
  type Place,
  placeBox,
  TRANSIT_TILE,
  TRANSIT_X,
  TRANSIT_Y,
  tagAnchor,
} from "./deck.ts";
import { CONTOUR, type Draw, FORM, HAIR, HEAVY, INK, PAPER, shade } from "./draw.ts";
import {
  BLOW_CONTACT,
  detailFor,
  drawCitizen,
  hatTopOf,
  type Look,
  lookOf,
  type Pose,
  pose,
  shooting,
  standing,
  swinging,
  walking,
} from "./figure.ts";
import {
  BURST_HOLD,
  drawBurst,
  drawNumber,
  drawShaft,
  drawSwing,
  numberBox,
  swingAt,
} from "./fx.ts";
import { clamp, hash, lerp, smooth, smoother } from "./geom.ts";
import { columnRows, crewSides } from "./name-columns.ts";
import { itemName } from "./names.ts";
import type { Probe } from "./scenes.ts";
import {
  BACK,
  Boxes,
  type Corners,
  citizenFor,
  cornerBoxes,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  FRAME,
  hatBox,
  inside,
  NUMBER,
  type PlacedTag,
  SHADOW,
  TAG_LIFT,
  TAG_SIZE,
  type TagAsk,
  TagTimeline,
  type TagWant,
  tagBox,
  tagSeen,
  tagSize,
  UP,
} from "./stage.ts";
import { measure } from "./surface.ts";
import {
  BELLY_WALK,
  CANVAS,
  type Crew,
  drawTopCity,
  footAt,
  HULL_DEEP,
  halfWidth,
  hullRide,
  LEGS,
  lanternAt,
  MAST_AT,
  MAST_HIGH,
  NEST_HIGH,
  STATION,
  STATIONS,
  type Station,
  stayLines,
  TIMBER,
  type TopCity,
  WALK_SPEED,
} from "./topcity.ts";

export const SOOT = 0x5b5048;
/**
 * How strong the plate is where the crew stand, on a bed's top and a tower's open face: pale, so
 * the crew are the dark shapes on it (docs/art.md, section 6).
 */
export const PLATE_UNDER_CREW = 0.25;

export const RAID_SECONDS = 46;
/** The frame widens from the transit frame to RAID_TILE px a tile over these seconds. */
export const WIDEN = [4, 11] as const;
export const RAID_TILE = 50;
/** Where the lantern ends up once the frame has widened. */
export const LANTERN_TO: readonly [number, number] = [1010, 75];
/** The ropes are thrown, and they hook the rail. */
export const THROW = 22.5;
export const HOOK = 24;
/** Where the three ropes land on the near rail, in hull tiles along it, and how high the rail is. */
export const ROPE_AT = [-5.0, -0.5, 3.5] as const;
const RAIL_Z = 0.26;

/** The deck's height above the ground while walking, without the dip of each step. */
const HN = BELLY_WALK + HULL_DEEP;

// ---------------------------------------------------------------- the camera and the rig's place

/** How far the frame has widened, 0 to 1. The scale follows it in its logarithm. */
export const widened = (t: number): number =>
  smoother(clamp((t - WIDEN[0]) / (WIDEN[1] - WIDEN[0])));

/** The camera: px a tile, and where the ground under the hull's middle is on screen. */
export function raidView(t: number): { T: number; ox: number; oy: number } {
  const e = widened(t);
  const T = TRANSIT_TILE * (RAID_TILE / TRANSIT_TILE) ** e;
  // The lantern goes on a straight line from its place in the transit frame to LANTERN_TO.
  const x0 = TRANSIT_X + MAST_AT.x * TRANSIT_TILE;
  const y0 = TRANSIT_Y - (HN + MAST_HIGH) * UP * TRANSIT_TILE + 0.1 * TRANSIT_TILE;
  const lx = lerp(x0, LANTERN_TO[0], e);
  const ly = lerp(y0, LANTERN_TO[1], e);
  return { T, ox: lx - MAST_AT.x * T, oy: ly + (HN + MAST_HIGH) * UP * T - 0.1 * T };
}

/**
 * Where the rig's origin is, in tiles from the ground under the city's middle: along it (astern
 * negative) and across (toward the viewer positive). 34 astern and 15 across at 4 s, closing to
 * its station 4 astern and 11 across at 24 s, where it keeps the city's pace.
 */
export function rigPlace(t: number): [number, number] {
  const k = (1 - clamp((t - WIDEN[0]) / (HOOK - WIDEN[0]))) ** 1.8;
  // Across, it comes in faster: 13 tiles at 11 s and its 11 by 18 s, clear of the lower slips.
  const j = (1 - clamp((t - WIDEN[0]) / (18 - WIDEN[0]))) ** 1.2;
  return [-4 - 30 * k, 11 + 4 * j];
}

/** How far the rig has rolled over the ground by `t`, in tiles. */
export const rolled = (t: number): number => t * WALK_SPEED + rigPlace(t)[0] - rigPlace(0)[0];

// ---------------------------------------------------------------- the rig's build

interface Wagon {
  /** Its middle along the train, its floor, how it yaws and how far it sits off the line. */
  x: number;
  floor: "planks" | "plate" | "beams";
  amp: number;
  period: number;
  phase: number;
  off: number;
}

/** Three tower wagons, stern first. Each its own floor and its own yaw. */
export const WAGONS: readonly Wagon[] = [
  { x: -7.4, floor: "planks", amp: 0.05, period: 3.6, phase: 0.3, off: -0.1 },
  { x: -2.2, floor: "plate", amp: 0.068, period: 4.7, phase: 2.1, off: -0.12 },
  { x: 3.0, floor: "beams", amp: 0.038, period: 3.1, phase: 4.0, off: 0.05 },
];
/** A wagon's bed: half its length and width, and its floor's height. */
const BED_HALF = 2.3;
const BED_W = 1.8;
const FLOOR = 0.8;
const WHEEL_R = 0.8;
/** The head's bed, from x 6.0 to 10.2 and 3.8 wide, and its shell. */
const HEAD = { x0: 6.0, x1: 10.2, w: 1.9, mid: 8.1 } as const;
const SHELL = { rx: 2.0, ry: 1.6, rim: 0.9, top: 1.7 } as const;
/** The ram's height at its heel, under the bed's front, and how far ahead its point runs, in tiles. */
export const RAM_HEEL = 0.28;
export const RAM_REACH = 1.1;
/** A tower's head over its wagon, in the wagon's own tiles from its middle. */
const TOWER = { x: 0.4, y: -1.5, z: 3.4 } as const;

/** A wagon's yaw at `t`, in radians. */
const yawOf = (w: Wagon, t: number): number =>
  w.amp * Math.sin((t / w.period) * Math.PI * 2 + w.phase);

type Proj = (x: number, y: number, z: number) => [number, number];

/** The rig's projection at `t`, and a wagon's: its own tiles turned about its middle by its yaw. */
function rigProj(
  t: number,
  v = raidView(t),
  [a, c] = rigPlace(t),
): {
  P: Proj;
  car: (w: Wagon) => Proj;
  T: number;
} {
  const T = v.T;
  const P: Proj = (x, y, z) => [v.ox + (a + x) * T, v.oy + (c + y) * BACK * T - z * UP * T];
  const car =
    (w: Wagon): Proj =>
    (x, y, z) => {
      const yaw = yawOf(w, t);
      const dx = x - w.x;
      const off = w.off + 0.04 * Math.sin(t * 0.7 + w.phase);
      const bob = 0.03 * Math.sin(t * 3.1 + w.phase * 2);
      return P(
        w.x + dx * Math.cos(yaw) - y * Math.sin(yaw),
        off + dx * Math.sin(yaw) + y * Math.cos(yaw),
        z + (z > 0.05 ? bob : 0),
      );
    };
  return { P, car, T };
}

/** The tip of tower `i`'s arm on screen, where its rope leaves from. */
export function armTip(t: number, i: number, rig = rigProj(t)): [number, number] {
  const { car, T } = rig;
  const w = WAGONS[i] as Wagon;
  const [hx, hy] = car(w)(w.x + TOWER.x, TOWER.y, TOWER.z);
  // The head lags its wagon's yaw and swings a little.
  const swing = 6 * Math.sin((t - 0.4) * ((Math.PI * 2) / w.period) + w.phase);
  return [hx + swing + 0.6 * 0.9 * T, hy - 0.8 * 0.9 * BACK * T];
}

/** Where rope `i` lands on the near rail, on screen. */
export function railPoint(t: number, i: number): [number, number] {
  const v = raidView(t);
  const ride = hullRide(t, t / GAIT_SECONDS, 1, 0);
  const x = ROPE_AT[i] as number;
  return [
    v.ox + x * v.T,
    v.oy + halfWidth(x) * 0.97 * BACK * v.T - (ride.belly + HULL_DEEP + RAIL_Z) * UP * v.T,
  ];
}

/** A rope's points from the arm's tip to the rail, `sag` px under the straight line at its middle. */
export function ropePoints(
  a: readonly [number, number],
  b: readonly [number, number],
  sag: number,
): number[] {
  const out: number[] = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    out.push(lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(Math.PI * u) * sag);
  }
  return out;
}

/** A point along a rope at `u`, 0 at the arm and 1 at the rail, with the rope's angle there. */
export function along(pts: readonly number[], u: number): [number, number, number] {
  const n = pts.length / 2 - 1;
  const f = clamp(u) * n;
  const i = Math.min(n - 1, Math.floor(f));
  const k = f - i;
  const x0 = pts[i * 2] as number;
  const y0 = pts[i * 2 + 1] as number;
  const x1 = pts[i * 2 + 2] as number;
  const y1 = pts[i * 2 + 3] as number;
  return [lerp(x0, x1, k), lerp(y0, y1, k), Math.atan2(y1 - y0, x1 - x0)];
}

/**
 * The three ropes at `t`: none before the throw; in the air with the grapnel leading until they
 * hook; taut after, sagging 10 px. Each is its points and whether it has hooked.
 */
export function ropesAt(t: number): { pts: number[]; hooked: boolean }[] {
  if (t < THROW) return [];
  return ROPE_AT.map((_, i) => {
    const a = armTip(t, i);
    const b = railPoint(t, i);
    const k = clamp((t - THROW - i * 0.12) / (HOOK - THROW - i * 0.12));
    if (k >= 1) {
      const slack = 30 * (1 - smooth(HOOK, HOOK + 0.5, t));
      return { pts: ropePoints(a, b, 10 + slack), hooked: true };
    }
    // The grapnel on an arc above the line, the rope trailing slack behind it.
    const gx = lerp(a[0], b[0], k);
    const gy = lerp(a[1], b[1], k) - Math.sin(Math.PI * k) * 90;
    return { pts: ropePoints(a, [gx, gy], 26 * k), hooked: false };
  });
}

// ---------------------------------------------------------------- who boards when

type Fate = "rail" | "inboard" | "shot" | "knocked" | "back";

interface Boarder {
  rope: number;
  /** When it sets off from the arm, and how long it takes to cross. */
  start: number;
  climb: number;
  fate: Fate;
  /** For `rail`, `knocked` and `shot`: when it dies or goes over. For `back`, when it turns back. */
  end: number;
  /** For `inboard`: where it goes on the deck, in hull tiles. */
  to?: [number, number];
  build: number;
  brute?: boolean;
}

/**
 * The boarders, by rope (0 astern, 2 forward). At 43 s: one coming over the rail at rope 1 with
 * two climbing behind it; a boarder inboard at rope 2 with one climbing and one going back down
 * with a crate; one knocked back over the rail at rope 3, one shot off it by the fore gun and one
 * climbing; a wrecker amidships. Three earlier ones lie in the gap.
 */
export const BOARDERS: readonly Boarder[] = [
  { rope: 0, start: 24.2, climb: 2.8, fate: "rail", end: 28.2, build: 0 },
  { rope: 1, start: 24.8, climb: 2.8, fate: "inboard", end: 30.2, to: [-0.9, 1.6], build: 1 },
  { rope: 2, start: 25.6, climb: 2.8, fate: "inboard", end: 31.6, to: [4.0, 1.0], build: 2 },
  { rope: 0, start: 28.6, climb: 2.8, fate: "rail", end: 32.6, build: 1 },
  {
    rope: 1,
    start: 33.0,
    climb: 4.0,
    fate: "inboard",
    end: 99,
    to: [2.2, 0.45],
    build: 0,
    brute: true,
  },
  { rope: 0, start: 33.0, climb: 2.8, fate: "rail", end: 37.0, build: 2 },
  { rope: 1, start: 35.2, climb: 2.8, fate: "back", end: 40.0, build: 2 },
  { rope: 1, start: 36.0, climb: 2.8, fate: "inboard", end: 99, to: [-0.3, 1.9], build: 0 },
  { rope: 2, start: 37.4, climb: 2.8, fate: "knocked", end: 42.6, build: 1 },
  { rope: 0, start: 39.8, climb: 2.8, fate: "rail", end: 43.6, build: 0 },
  { rope: 0, start: 41.3, climb: 2.8, fate: "rail", end: 99, build: 1 },
  { rope: 2, start: 41.4, climb: 2.8, fate: "shot", end: 42.7, build: 2 },
  { rope: 1, start: 41.6, climb: 2.8, fate: "rail", end: 99, build: 1 },
  { rope: 2, start: 42.2, climb: 2.8, fate: "rail", end: 99, build: 0 },
  { rope: 0, start: 42.4, climb: 2.8, fate: "rail", end: 99, build: 2 },
];

/** The wrecker faces the bow, so it stands clear of the mast with its head toward its attackers. */
const WRECKER_FACE = 1;

/**
 * Where a boarder stands at the rail, in hull tiles along it: just past its rope's hook, or at
 * rope 1 a little astern of it, so it is not behind the near knee there.
 */
const railAt = (b: Boarder): number => (ROPE_AT[b.rope] as number) + (b.rope === 0 ? -0.35 : 0.15);

/** How long a body thrown off the rail or the rope takes to reach the ground. */
const FALL = 0.7;

/** Where a boarder is: on a rope, at the rail, aboard, falling or down on the ground. */
type Where =
  | { at: "rope"; u: number; down: boolean }
  | { at: "rail" }
  | { at: "deck"; x: number; y: number; walking: boolean }
  | { at: "falling"; k: number; from: "rail" | "rope"; u: number }
  | { at: "ground"; since: number; u: number; from: "rail" | "rope" }
  | { at: "dead-deck"; x: number; y: number; since: number }
  | null;

export function boarderAt(b: Boarder, t: number): Where {
  if (t < b.start) return null;
  const over = b.start + b.climb;
  if (b.fate === "shot") {
    if (t < b.end) return { at: "rope", u: (t - b.start) / b.climb, down: false };
    const u = (b.end - b.start) / b.climb;
    if (t < b.end + FALL) return { at: "falling", k: (t - b.end) / FALL, from: "rope", u };
    return { at: "ground", since: b.end + FALL, u, from: "rope" };
  }
  if (t < over) return { at: "rope", u: (t - b.start) / b.climb, down: false };
  if (b.fate === "back") {
    if (t < b.end) return { at: "rail" };
    const u = 1 - (t - b.end) / 5;
    return u > 0 ? { at: "rope", u, down: true } : null;
  }
  if (b.fate === "inboard") {
    const [tx, ty] = b.to as [number, number];
    const x0 = ROPE_AT[b.rope] as number;
    const y0 = halfWidth(x0) - 0.2;
    const walk = clamp((t - over - 0.4) / 2);
    if (t >= b.end) return { at: "dead-deck", x: tx, y: ty, since: b.end };
    if (t < over + 0.4) return { at: "rail" };
    return { at: "deck", x: lerp(x0, tx, walk), y: lerp(y0, ty, walk), walking: walk < 1 };
  }
  if (t < b.end) return { at: "rail" };
  if (t < b.end + FALL) return { at: "falling", k: (t - b.end) / FALL, from: "rail", u: 1 };
  return { at: "ground", since: b.end + FALL, u: 1, from: "rail" };
}

/** The corners: the dial counting to the landing from 2:04 at 0:56, the landing ahead, one log line. */
export function raidCorners(t: number): Corners {
  const who = lookOf(4);
  return {
    left: 124 - t,
    to: "landing",
    gone: (56 + t) / 180,
    horn: 1,
    late: false,
    head: "Medium 23–68",
    lines: ["packs ×2", "rares +40%"],
    log: { who: who.name, rgb: who.cloak, what: itemName(22, 1, 3), whatRgb: itemInk(1) },
    counts: [0, 15, killsBy(t), 31],
  };
}

/** Boarders killed by `t`: their bodies in the gap or their ink on the deck. */
export const killsBy = (t: number): number =>
  BOARDERS.filter((b) => b.fate !== "back" && b.end <= t && !b.brute).length;

// ---------------------------------------------------------------- the city's crew

interface Plan {
  /** Times and places in hull tiles; the citizen walks between them. */
  keys: readonly (readonly [number, number, number])[];
  /** Faces this way while it holds a place. */
  face: number;
  /** What it does from the fight on: swing at, shoot along a rope, carry, or stand ready. */
  act: "swing" | "shoot" | "carry" | "hold";
  /** Its blows: a contact every `period` s, one of them at `at`, in this fight window. */
  period: number;
  at: number;
  window: readonly [number, number];
}

/**
 * The eight who leave their stations (6 to 14 s) to wait about the deck, then go to where they
 * fight at 43 s: the bench astern of rope 1 with the crane shooting down it from astern of the
 * forge, the second bench and the carrier either side of the boarder inboard
 * at rope 2, the eater at rope 3, and three round the wrecker's head (the smith in front of its
 * shoulder, the navigator under its jaw, pixelwitch at its head). pixelwitch waits by the forge
 * at the back rail and the smith aft of the fore gun until they set off for the wrecker. The cook
 * carries stores aft to the forge from 38 s, and the helm leaves the wheel at 39 s to stand clear
 * of the fight.
 *
 * The waiting and fighting spots keep heads apart and leave room for the numbers (#528).
 */
const SMITH_HOME = STATIONS[STATION.smith] as Station;
const PLANS: Readonly<Record<number, Plan>> = {
  [STATION.bench]: {
    keys: [
      [6.0, -0.85, -1.55],
      [11.0, -5.1, 2.45],
      [26.0, -5.1, 2.45],
      [28.0, -6.9, 2.1],
    ],
    // Astern of rope 1, facing forward onto it, clear of the sleeper.
    face: 1,
    act: "swing",
    period: 1.35,
    at: 42.94,
    window: [27, 46],
  },
  [STATION.crane]: {
    keys: [
      [6.4, 1.25, 1.95],
      [12.0, -0.5, 0.8],
      [24.0, -0.5, 0.8],
      [27.5, -5.2, -2.0],
    ],
    face: -1,
    act: "shoot",
    period: 1.6,
    at: 42.6,
    window: [25.5, 46],
  },
  [STATION.bench2]: {
    keys: [
      [6.8, 1.35, -1.75],
      [12.4, 0.55, 0.8],
      [26.0, 0.55, 0.8],
      [28.5, -1.0, 0.7],
    ],
    face: 1,
    act: "swing",
    period: 1.2,
    at: 42.9,
    window: [28, 46],
  },
  [STATION.carrier]: {
    keys: [
      [7.0, -0.6, 0.85],
      [11.6, 0.6, 2.45],
      [26.0, 0.6, 2.45],
      [28.5, 0.7, 2.6],
    ],
    face: -1,
    act: "swing",
    period: 1.45,
    at: 43.0,
    window: [28.4, 46],
  },
  [STATION.eater]: {
    keys: [
      [7.4, 3.6, -0.9],
      [13.0, 2.6, 2.45],
      [26.0, 2.6, 2.45],
      [28.0, 2.4, 2.45],
    ],
    face: 1,
    act: "swing",
    period: 1.5,
    at: 42.6,
    window: [28.6, 46],
  },
  [STATION.smith]: {
    keys: [
      [7.8, SMITH_HOME.x, SMITH_HOME.y],
      [13.5, 6.2, -1.2],
      [36.0, 6.2, -1.2],
      [39.5, 1.5, 1.2],
    ],
    face: 1,
    act: "swing",
    period: 1.3,
    at: 42.75,
    window: [39, 46],
  },
  [STATION.bellows]: {
    keys: [
      [8.2, -3.0, -2.0],
      [14.0, -1.5, -2.3],
      [35.0, -1.5, -2.3],
      [40.0, 4.7, 0.3],
    ],
    face: -1,
    act: "swing",
    period: 1.4,
    at: 42.9,
    window: [39.5, 46],
  },
  [STATION.navigator]: {
    keys: [
      [8.6, 2.6, 1.3],
      [13.8, 5.5, 2.45],
      [37.4, 5.5, 2.45],
      [39.8, 3.6, 1.8],
    ],
    face: -1,
    act: "swing",
    period: 1.25,
    at: 43.2,
    window: [39.5, 46],
  },
  [STATION.cook]: {
    keys: [
      [38.0, 2.35, -1.25],
      [41.0, -2.0, -1.6],
    ],
    face: -1,
    act: "carry",
    period: 9,
    at: 99,
    window: [41, 46],
  },
  [STATION.helm]: {
    keys: [
      [39.0, 5.0, 0.3],
      [40.5, 5.9, 1.0],
    ],
    face: -1,
    act: "hold",
    period: 9,
    at: 99,
    window: [99, 99],
  },
};

/** Where a planned citizen is at `t`, in hull tiles, and how fast it is walking. */
function placeOf(
  p: Plan,
  home: Station,
  t: number,
): { x: number; y: number; moving: number; face: number } {
  let px = home.x;
  let py = home.y;
  let moving = 0;
  let face = home.face;
  const keys = p.keys;
  for (let i = 0; i + 1 < keys.length; i++) {
    const [t0, x0, y0] = keys[i] as readonly [number, number, number];
    const [t1, x1, y1] = keys[i + 1] as readonly [number, number, number];
    if (t < t0) break;
    const k = smooth(t0, t1, t);
    px = lerp(x0, x1, k);
    py = lerp(y0, y1, k);
    if (t < t1 && (x0 !== x1 || y0 !== y1)) {
      moving = 1;
      face = x1 >= x0 ? 1 : -1;
    } else face = p.face;
  }
  return { x: px, y: py, moving, face };
}

/** The contact before or at `t` in a plan's blows, or null outside its fight. */
function contactOf(p: Plan, t: number): number | null {
  if (t < p.window[0] || t > p.window[1] + 0.5) return null;
  const n = Math.floor((t - p.at) / p.period);
  const c = p.at + n * p.period;
  return c >= p.window[0] ? c : null;
}

/** The crew at `t`: stations, or a planned citizen's place and pose. */
function crewAt(crowd: readonly Look[], t: number): Crew[] {
  return STATIONS.map((home, i) => {
    const look = crowd[i] as Look;
    const p = PLANS[i];
    if (i === STATION.lookout) {
      // The lookout points down and astern from 3.5 s.
      if (t < 3.5) return { look, station: home };
      const k = smooth(3.5, 4.2, t);
      return {
        look,
        station: home,
        pose: pose({ face: -1, arm: lerp(0.1, 1.9, k), arm2: -0.2, lean: 0.12 * k, nod: 0.3 * k }),
      };
    }
    if (!p) return { look, station: home };
    if (t < (p.keys[0] as readonly [number, number, number])[0]) return { look, station: home };
    const at = placeOf(p, home, t);
    const station: Station = { ...home, x: at.x, y: at.y, act: "idle", range: 0, face: at.face };
    let ps: Pose;
    if (at.moving) ps = walking(t * 3.2 + i, 1, at.face);
    else if (p.act === "carry") ps = { ...walking(t * 2.4, 1, at.face), haul: 0.6, tool: "none" };
    else if (p.act === "shoot" && t >= p.window[0]) {
      const k = ((t - p.at) / p.period) % 1;
      const u = k < 0 ? k + 1 : k;
      ps = shooting(clamp(u / 0.8), at.face, u > 0.8);
    } else {
      const c = contactOf(p, t);
      if (c !== null && t - c < 0.5) ps = swinging(t - c + BLOW_CONTACT, at.face);
      else if (c !== null && t >= p.window[0]) {
        // Coiling for the next blow.
        const next = c + p.period;
        ps = swinging(Math.max(0, BLOW_CONTACT - (next - t)), at.face);
      } else if (t >= HOOK && t < 27)
        ps = pose({ face: at.face, crouch: 0.35, arm: 1.5, grip: 0.6, lean: 0.1 });
      else ps = pose({ ...standing(look.id, t, at.face), arm: 1.4, grip: 0.4 });
    }
    return { look, station, pose: ps };
  });
}

/** The guns' bearing in plan: idle until 6 s, then onto the rig, and from the hook onto the ropes. */
function gunAim(t: number): [number, number] {
  const idle: [number, number] = [
    0.25 * Math.sin(t * 0.3 + 13),
    Math.PI - 0.25 * Math.sin(t * 0.3),
  ];
  const rig: [number, number] = [2.45, 1.75];
  const ropes: [number, number] = [1.75, 1.6];
  const k = smooth(6, 10, t);
  const r = smooth(HOOK, HOOK + 2, t);
  return [lerp(lerp(idle[0], rig[0], k), ropes[0], r), lerp(lerp(idle[1], rig[1], k), ropes[1], r)];
}

// ---------------------------------------------------------------- drawing the rig

/** A wheel standing on the ground at (x, y), drawn round: planks, a hub, studs that turn with it. */
function wheel(
  d: Draw,
  x: number,
  y: number,
  r: number,
  turn: number,
  near: boolean,
  spokes: boolean,
  seed: number,
): void {
  const cy = y - r;
  d.body(d.round(x, cy, r, r, 20, seed), {
    wash: SOOT,
    washAlpha: near ? 0.35 : 0.25,
    weight: near ? HEAVY : CONTOUR,
    seed,
  });
  if (!near) return;
  if (spokes)
    for (let k = 0; k < 6; k++) {
      const a = turn + (k / 6) * Math.PI * 2;
      d.line(x, cy, x + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82, CONTOUR, seed + 2 + k);
    }
  else
    for (const s of [-0.4, 0.4]) {
      // Two plank seams across the disc, turning with it.
      const a = turn;
      const nx = Math.cos(a + Math.PI / 2) * s * r;
      const ny = Math.sin(a + Math.PI / 2) * s * r;
      const half = Math.sqrt(1 - s * s) * r * 0.92;
      d.line(
        x + nx - Math.cos(a) * half,
        cy + ny - Math.sin(a) * half,
        x + nx + Math.cos(a) * half,
        cy + ny + Math.sin(a) * half,
        FORM,
        seed + 3 + Math.round(s * 10),
      );
    }
  d.hatch(
    [x + r * 0.15, cy + r * 0.95, x + r * 0.98, cy + r * 0.1, x + r * 0.7, cy + r * 0.72],
    2,
    INK,
    0.6,
    true,
  );
  for (let k = 0; k < 8; k++) {
    const a = turn + (k / 8) * Math.PI * 2;
    d.dot(x + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, 2);
  }
  d.fill(d.round(x, cy, r * 0.2, r * 0.2, 8), INK, 1);
  d.dot(x, cy, 1.8, PAPER);
}

/** A crate the rig has taken: timber, with its braces. */
export function crate(d: Draw, x: number, y: number, s: number, seed: number): void {
  const top = [
    x - s,
    y - s * 1.1,
    x + s,
    y - s * 1.1,
    x + s * 0.9,
    y - s * 0.4,
    x - s * 0.9,
    y - s * 0.4,
  ];
  const front = [
    x - s * 0.9,
    y - s * 0.4,
    x + s * 0.9,
    y - s * 0.4,
    x + s * 0.9,
    y,
    x - s * 0.9,
    y,
  ];
  d.body(front, {
    smooth: false,
    wash: shade(TIMBER, 0.25),
    washAlpha: 0.95,
    weight: CONTOUR,
    seed,
  });
  d.body(top, { smooth: false, wash: TIMBER, washAlpha: 0.95, weight: CONTOUR, seed: seed + 1 });
  d.line(x - s * 0.9, y - s * 1.05, x + s * 0.85, y - s * 0.45, FORM, seed + 2);
  d.line(x - s * 0.8, y - s * 0.2, x + s * 0.8, y - s * 0.2, FORM, seed + 3);
}

/** A paper line along a monster's back where it lies over something dark (docs/art.md, section 6). */
function backLine(d: Draw, x: number, y: number, size: number, face: number, seed: number): void {
  const ink = d.ink;
  d.ink = PAPER;
  d.curve(
    [
      x - face * size * 0.95,
      y - size * 0.7,
      x - face * size * 0.2,
      y - size * 1.02,
      x + face * size * 0.6,
      y - size * 0.98,
    ],
    FORM,
    seed,
  );
  d.ink = ink;
}

/** The paper line along a brute's back, over the hump from its haunch to its shoulder. */
function bruteBackLine(
  d: Draw,
  x: number,
  y: number,
  size: number,
  face: number,
  seed: number,
): void {
  const ink = d.ink;
  d.ink = PAPER;
  const pts: number[] = [];
  for (const [bx, by] of [
    [-0.42, -0.62],
    [-0.16, -0.89],
    [0.04, -1.03],
    [0.21, -1.01],
    [0.34, -0.88],
  ] as const)
    pts.push(x + face * bx * size, y + by * size);
  d.curve(pts, FORM, seed);
  d.ink = ink;
}

/** A hound turned along a rope: a boarder crossing. */
function houndOn(
  d: Draw,
  x: number,
  y: number,
  angle: number,
  p: BeastPose,
  build: number,
  size: number,
  seed: number,
  dark: boolean,
): void {
  d.push();
  d.move(x, y);
  d.turn(clamp(angle, -0.9, 0.9));
  drawHound(d, 0, 0, size, p, build, seed);
  if (dark) backLine(d, 0, 0, size, p.face, seed + 7);
  d.pop();
}

/** Smoke from a stack: drawn puffs in close hatching that trail astern. */
function puffs(d: Draw, x: number, y: number, t: number, T: number, seed: number): void {
  const strength = d.strength;
  for (let i = 4; i >= 0; i--) {
    const age = (t * 0.45 + i / 5 + hash(seed, 1)) % 1;
    const r = (0.16 + age * 0.36) * T;
    const sx = x - age * 3 * T + Math.sin(age * 5 + i) * 0.1 * T;
    const sy = y - 0.2 * T - age * 1.2 * T;
    d.strength = strength * (1 - clamp((age - 0.65) / 0.35));
    const puff: number[] = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const lobe = k % 2 ? 0.86 : 1.04;
      puff.push(sx + Math.cos(a) * r * lobe, sy + Math.sin(a) * r * 0.78 * lobe);
    }
    d.body(puff, { wash: 0x8e867c, washAlpha: 0.8, weight: FORM, seed: seed + i });
    d.hatch(
      [sx, sy, sx + r, sy, sx + r * 0.7, sy + r * 0.6, sx - r * 0.2, sy + r * 0.75],
      2,
      INK,
      0.6,
      true,
    );
  }
  d.strength = strength;
}

/** The rig's track and shadows: churned ground behind each row of wheels, a flat shadow to each car's lower right. */
function drawRigGround(
  d: Draw,
  t: number,
  rig = rigProj(t),
  travel = rolled(t),
  churn = false,
): void {
  const { P } = rig;
  const strength = d.strength;
  for (const row of [-2.0, 2.0]) {
    // In stretches of two to three tiles, so no line in it runs unbroken over three.
    for (let s = -40; s < (WAGONS[0] as Wagon).x - 1.6; s += 0.5) {
      const wx = s;
      const g = Math.floor(wx + travel);
      const k = hash(g, row > 0 ? 1 : 2, 831);
      const wander = 0.25 * Math.sin((wx + travel) * 0.37 + row);
      const [ax, ay] = P(wx, row - 0.38 + wander, 0);
      const [bx, by] = P(wx + 0.5, row - 0.38 + wander, 0);
      d.strength = strength * 0.4;
      if (k > 0.25) {
        if (churn) {
          const [mx, my] = P(wx + 0.25, row + wander * 0.4, 0);
          d.wash([ax, ay, bx, by, mx + 9, my + 15, mx - 13, my + 9], SOOT, 0.32);
        }
        d.line(ax, ay, bx, by, HAIR, g * 7 + (row > 0 ? 1 : 0));
      }
      const [cx, cy] = P(wx, row + 0.38 - wander, 0);
      const [ex, ey] = P(wx + 0.5, row + 0.38 - wander, 0);
      if (hash(g, 5, 832) > 0.25) d.line(cx, cy, ex, ey, HAIR, g * 11 + (row > 0 ? 1 : 0));
      // Clods as short strokes.
      if (hash(Math.floor((wx + travel) * 2), row > 0 ? 3 : 4, 833) < 0.55) {
        const [qx, qy] = P(wx + 0.25, row + (hash(g, 6, 834) - 0.5) * 0.6, 0);
        d.line(qx - 3, qy, qx + 3, qy - 1.5, FORM, g * 13 + 3);
      }
    }
  }
  d.strength = strength;
  for (const w of WAGONS) {
    const sh = [
      ...P(w.x - BED_HALF + 0.7, -BED_W + 0.4, 0),
      ...P(w.x + BED_HALF + 0.7, -BED_W + 0.4, 0),
      ...P(w.x + BED_HALF + 0.5, BED_W + 0.9, 0),
      ...P(w.x - BED_HALF + 0.5, BED_W + 0.9, 0),
    ];
    d.wash(sh, SHADOW, 0.24, true);
  }
  const hs = [
    ...P(HEAD.x0 + 0.6, -HEAD.w + 0.4, 0),
    ...P(HEAD.x1 + 1.4, -HEAD.w + 0.4, 0),
    ...P(HEAD.x1 + 1.2, HEAD.w + 0.9, 0),
    ...P(HEAD.x0 + 0.5, HEAD.w + 0.9, 0),
  ];
  d.wash(hs, SHADOW, 0.24, true);
}

/** The rig's crew on one wagon: hounds pressed at the ladder's foot, two on the ladder, the loose ones. */
interface Hand {
  x: number;
  y: number;
  z: number;
  face: number;
  kind: "hound" | "brute" | "elite";
  build: number;
  head: number;
  seed: number;
  /** On the ladder: how far up it, 0 to 1. */
  ladder?: number;
}

function wagonHands(i: number, t: number): Hand[] {
  const w = WAGONS[i] as Wagon;
  const lx = w.x + TOWER.x;
  const out: Hand[] = [];
  // Eight to ten pressed at the ladder's foot, overlapping, heads toward the tower.
  const n = 9 + (i % 2);
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? 1 : -1;
    const ring = Math.floor(k / 2);
    const x = lx + side * (0.45 + ring * 0.42) + (hash(i, k, 841) - 0.5) * 0.3;
    const y = 0.35 + (ring % 3) * 0.42 + (hash(i, k, 842) - 0.5) * 0.25;
    out.push({
      x,
      y,
      z: FLOOR,
      face: x < lx ? 1 : -1,
      kind: "hound",
      build: (k + i) % 3,
      head: 0.5 + hash(i, k, 843) * 0.5,
      seed: 5000 + i * 100 + k,
    });
  }
  // Two on the ladder.
  for (const [k, up] of [
    [20, 0.35],
    [21, 0.72],
  ] as const)
    out.push({
      x: lx,
      y: 0.2,
      z: FLOOR,
      face: 1,
      kind: "hound",
      build: k % 3,
      head: 1,
      seed: 5000 + i * 100 + k,
      ladder: (up + t * 0.05) % 1,
    });
  // The loose ones: one up on the stern's sideboard, one looking astern.
  out.push({
    x: w.x - BED_HALF + 0.3,
    y: -0.8,
    z: FLOOR + 0.35,
    face: -1,
    kind: "hound",
    build: 2,
    head: 1,
    seed: 5000 + i * 100 + 30,
  });
  out.push({
    x: w.x - BED_HALF + 0.7,
    y: 1.2,
    z: FLOOR,
    face: -1,
    kind: "hound",
    build: 1,
    head: 0.3,
    seed: 5000 + i * 100 + 31,
  });
  if (i === 1)
    out.push({
      x: w.x + BED_HALF - 0.5,
      y: 1.4,
      z: FLOOR,
      face: 1,
      kind: "hound",
      build: 0,
      head: 0.6,
      seed: 5000 + i * 100 + 32,
    });
  // The wreckers yet to cross, and the captain on its step.
  if (i === 0)
    out.push({
      x: w.x - BED_HALF + 0.5,
      y: 1.35,
      z: FLOOR,
      face: 1,
      kind: "brute",
      build: 0,
      head: 1,
      seed: 5600,
    });
  if (i === 2)
    out.push({
      x: w.x + 1.3,
      y: 0.9,
      z: FLOOR,
      face: -1,
      kind: "brute",
      build: 0,
      head: 1,
      seed: 5610,
    });
  if (i === 1)
    out.push({
      x: w.x - BED_HALF + 0.6,
      y: 1.3,
      z: FLOOR + 0.5,
      face: 1,
      kind: "elite",
      build: 0,
      head: 1,
      seed: 5620,
    });
  return out;
}

/** The rig's sizes against the city's citizens: a pack monster, a brute and an elite. */
const sizesFor = (citizen: number): { hound: number; brute: number; elite: number } => ({
  hound: (citizen * 19.5) / 46,
  brute: (citizen * 68) / 46,
  elite: (citizen * 82) / 46,
});

/** The rig: couplings, the three wagons with their towers and crews, then the head. */
function drawRig(
  d: Draw,
  t: number,
  citizen: number,
  rig = rigProj(t),
  travel = rolled(t),
  handsFor = wagonHands,
  stores = true,
): void {
  const { P, car, T } = rig;
  const sz = sizesFor(citizen);
  const cars = WAGONS.map((w) => car(w));
  // Couplings: two chains from each bed's front corners to a ring on the back of the one ahead.
  for (let i = 0; i < WAGONS.length; i++) {
    const w = WAGONS[i] as Wagon;
    const here = cars[i] as Proj;
    const ring =
      i + 1 < WAGONS.length
        ? (cars[i + 1] as Proj)((WAGONS[i + 1] as Wagon).x - BED_HALF, 0, FLOOR - 0.3)
        : P(HEAD.x0, 0, FLOOR - 0.3);
    for (const s of [-1, 1]) {
      const [ax, ay] = here(w.x + BED_HALF, s * BED_W * 0.8, FLOOR - 0.3);
      d.line(ax, ay, ring[0], ring[1], CONTOUR, 6000 + i * 3 + s);
      for (let u = 0.12; u < 0.95; u += 6 / Math.max(6, Math.hypot(ring[0] - ax, ring[1] - ay)))
        d.dot(lerp(ax, ring[0], u), lerp(ay, ring[1], u), 1.2, PAPER);
    }
    d.curve(d.round(ring[0], ring[1], 5, 4, 8).slice(), FORM, 6010 + i, true);
  }
  WAGONS.forEach((w, i) => {
    const C = cars[i] as Proj;
    const x0 = w.x - BED_HALF;
    const x1 = w.x + BED_HALF;
    // Far wheels, before the bed, so only their tops show over the far sideboard.
    for (const wx of [w.x - 1.5, w.x + 1.5]) {
      const [x, y] = C(wx, -BED_W - 0.2, 0);
      wheel(d, x, y, WHEEL_R * T, 0, false, false, 6100 + i * 10 + Math.round(wx));
    }
    // The floor, then its near side in spot black with a paper line and dots under the rim.
    const top = [
      ...C(x0, -BED_W, FLOOR),
      ...C(x1, -BED_W, FLOOR),
      ...C(x1, BED_W, FLOOR),
      ...C(x0, BED_W, FLOOR),
    ];
    d.body(top, {
      smooth: false,
      wash: SOOT,
      washAlpha: PLATE_UNDER_CREW,
      weight: HEAVY,
      seed: 6200 + i,
    });
    drawFloor(d, C, w, i);
    const side = [
      ...C(x0, BED_W, FLOOR),
      ...C(x1, BED_W, FLOOR),
      ...C(x1, BED_W, FLOOR - 0.45),
      ...C(x0, BED_W, FLOOR - 0.45),
    ];
    d.body(side, { smooth: false, spot: true, seed: 6210 + i });
    const ink = d.ink;
    d.ink = PAPER;
    d.line(
      ...C(x0 + 0.08, BED_W, FLOOR - 0.07),
      ...C(x1 - 0.08, BED_W, FLOOR - 0.07),
      FORM,
      6220 + i,
    );
    d.ink = ink;
    for (let x = x0 + 0.25; x < x1; x += 0.5) {
      const [a, b] = C(x, BED_W, FLOOR - 0.25);
      d.dot(a, b, 1.5, PAPER);
    }
    // Sideboards along the far side and both ends; the near side is open, so the floor shows.
    for (const [ax, ay, bx, by] of [
      [x0, -BED_W, x1, -BED_W],
      [x0, -BED_W, x0, BED_W],
      [x1, -BED_W, x1, BED_W],
    ] as const)
      d.body(
        [
          ...C(ax, ay, FLOOR),
          ...C(bx, by, FLOOR),
          ...C(bx, by, FLOOR + 0.35),
          ...C(ax, ay, FLOOR + 0.35),
        ],
        {
          smooth: false,
          wash: SOOT,
          washAlpha: 0.55,
          weight: CONTOUR,
          seed: 6230 + i * 3 + Math.round(ax),
        },
      );
    drawTower(d, C, w, i, t, T);
    // Its crew, sorted by how near they stand; a crate on the middle wagon's bed.
    const hands = handsFor(i, t);
    const items: { y: number; draw: () => void }[] = hands.map((h) => ({
      y: h.ladder !== undefined ? 0.15 : h.y,
      draw: () => drawHand(d, C, h, t, sz, w),
    }));
    if (i === 1 && stores)
      items.push({
        y: 1.3,
        draw: () => {
          const [cx, cy] = C(w.x + 0.9, 1.3, FLOOR);
          crate(d, cx, cy, 0.36 * T, 6300);
        },
      });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    // Near wheels in front of the bed's near side; the middle wagon's stern one is another build.
    for (const wx of [w.x - 1.5, w.x + 1.5]) {
      const odd = i === 1 && wx < w.x;
      const r = (odd ? 0.95 : WHEEL_R) * T;
      const [x, y] = C(wx, BED_W + 0.2, 0);
      wheel(
        d,
        x,
        y,
        r,
        travel / (odd ? 0.95 : WHEEL_R) + wx,
        true,
        odd,
        6400 + i * 10 + Math.round(wx),
      );
    }
  });
  drawHead(d, P, t, T, travel);
}

/** A wagon's floor: planks with two iron straps, patched plate, or beams lashed across with hides. */
function drawFloor(d: Draw, C: Proj, w: Wagon, i: number): void {
  const x0 = w.x - BED_HALF;
  const x1 = w.x + BED_HALF;
  if (w.floor === "planks") {
    for (let k = 1; k < 7; k++) {
      const y = lerp(-BED_W, BED_W, k / 7);
      d.line(...C(x0 + 0.1, y, FLOOR), ...C(x1 - 0.1, y, FLOOR), FORM, 6500 + k);
    }
    for (const sx of [-1.1, 1.1])
      d.body(
        [
          ...C(w.x + sx - 0.1, -BED_W, FLOOR),
          ...C(w.x + sx + 0.1, -BED_W, FLOOR),
          ...C(w.x + sx + 0.1, BED_W, FLOOR),
          ...C(w.x + sx - 0.1, BED_W, FLOOR),
        ],
        { smooth: false, wash: SOOT, washAlpha: 0.7, weight: FORM, seed: 6510 + sx },
      );
  } else if (w.floor === "plate") {
    for (const sx of [-1.2, 0.3, 1.5])
      d.line(
        ...C(w.x + sx, -BED_W, FLOOR),
        ...C(w.x + sx + 0.15, BED_W, FLOOR),
        FORM,
        6520 + Math.round(sx * 10),
      );
    d.line(...C(x0, 0.1, FLOOR), ...C(x1, -0.05, FLOOR), FORM, 6530);
    for (const [px, py, pw, ph] of [
      [-1.6, -1.0, 0.7, 0.6],
      [0.6, 0.6, 0.8, 0.55],
      [1.2, -1.2, 0.6, 0.5],
    ] as const) {
      const patch = [
        ...C(w.x + px, py, FLOOR),
        ...C(w.x + px + pw, py, FLOOR),
        ...C(w.x + px + pw, py + ph, FLOOR),
        ...C(w.x + px, py + ph, FLOOR),
      ];
      d.body(patch, {
        smooth: false,
        wash: shade(SOOT, 0.15),
        washAlpha: 0.5,
        weight: FORM,
        seed: 6540 + i + px,
      });
      for (let k = 0; k < 8; k += 2) d.dot(patch[k] as number, patch[k + 1] as number, 1.6);
    }
  } else {
    for (let x = x0 + 0.4; x < x1; x += 0.55)
      d.line(...C(x, -BED_W, FLOOR), ...C(x + 0.08, BED_W, FLOOR), FORM, 6550 + Math.round(x * 10));
    for (const [hx, hy] of [
      [-1.2, 0.9],
      [1.4, -0.4],
    ] as const) {
      const [cx, cy] = C(w.x + hx, hy, FLOOR);
      const T = Math.hypot(
        ...(C(w.x + hx + 1, hy, FLOOR).map((v, k) => v - (k ? cy : cx)) as [number, number]),
      );
      const hide = d.round(cx, cy, 0.75 * T, 0.38 * T, 10, 6560 + hx).slice();
      d.body(hide, { wash: shade(SOOT, 0.4), washAlpha: 0.45, weight: FORM, seed: 6570 + hx });
      d.hatch(hide, 1, INK, 0.6, true);
      d.line(cx - 0.6 * T, cy, cx + 0.6 * T, cy, FORM, 6580 + hx);
    }
  }
}

/** A tower: two bent poles with a hide hung between, a ladder, the head with its arm, a winch. */
function drawTower(d: Draw, C: Proj, w: Wagon, i: number, t: number, T: number): void {
  const hx = w.x + TOWER.x;
  const swing = 6 * Math.sin((t - 0.4) * ((Math.PI * 2) / w.period) + w.phase);
  const [hx0, hy0] = C(hx, TOWER.y, TOWER.z);
  const head: [number, number] = [hx0 + swing, hy0];
  const feet: [number, number][] = [
    C(hx - 0.9, -BED_W, FLOOR + 0.35),
    C(hx + 0.9, -BED_W, FLOOR + 0.35),
  ];
  const [f0, f1] = feet as [[number, number], [number, number]];
  const tops: [number, number][] = [
    [head[0] - 9, head[1] + 4],
    [head[0] + 9, head[1] + 4],
  ];
  // The hide, from half a tile under the head to just above the sideboard, with a ragged lower edge.
  const [t0, t1] = tops as [[number, number], [number, number]];
  const hideTop = 0.5 * T * UP;
  const hide: number[] = [];
  const l0 = [lerp(f0[0], t0[0], 0.92), lerp(f0[1], t0[1], 0.92) + hideTop * 0.3];
  const r0 = [lerp(f1[0], t1[0], 0.92), lerp(f1[1], t1[1], 0.92) + hideTop * 0.3];
  const l1 = [lerp(f0[0], t0[0], 0.08), lerp(f0[1], t0[1], 0.08)];
  const r1 = [lerp(f1[0], t1[0], 0.08), lerp(f1[1], t1[1], 0.08)];
  hide.push(
    l0[0] as number,
    l0[1] as number,
    r0[0] as number,
    r0[1] as number,
    r1[0] as number,
    r1[1] as number,
  );
  for (let k = 1; k < 7; k++) {
    const u = k / 7;
    hide.push(
      lerp(r1[0] as number, l1[0] as number, u),
      lerp(r1[1] as number, l1[1] as number, u) + (k % 2 ? 6 : -2) + hash(i, k, 851) * 4,
    );
  }
  hide.push(l1[0] as number, l1[1] as number);
  d.body(hide, {
    smooth: false,
    wash: SOOT,
    washAlpha: PLATE_UNDER_CREW,
    weight: FORM,
    seed: 6600 + i,
  });
  d.hatch(hide, 1, INK, 0.7);
  for (const u of [0.28, 0.52, 0.76]) {
    const a = [
      lerp(l0[0] as number, l1[0] as number, u),
      lerp(l0[1] as number, l1[1] as number, u),
    ];
    const b = [
      lerp(r0[0] as number, r1[0] as number, u),
      lerp(r0[1] as number, r1[1] as number, u),
    ];
    d.line(
      a[0] as number,
      a[1] as number,
      b[0] as number,
      b[1] as number,
      FORM,
      6610 + i * 3 + Math.round(u * 10),
    );
    for (let s = 0.1; s < 1; s += 0.15) {
      const sx = lerp(a[0] as number, b[0] as number, s);
      const sy = lerp(a[1] as number, b[1] as number, s);
      d.line(sx - 2, sy - 3, sx + 2, sy + 3, HAIR, 6620 + Math.round(s * 100));
    }
  }
  // The poles: 16 px at the foot, 9 at the head, one bend, close hatching down the lower right.
  feet.forEach((f, k) => {
    const top = tops[k] as [number, number];
    const bend: [number, number] = [
      lerp(f[0], top[0], 0.5) + (k ? 5 : -5),
      lerp(f[1], top[1], 0.5),
    ];
    for (const [a, b, wa, wb] of [
      [f, bend, 8, 6.2],
      [bend, top, 6.2, 4.5],
    ] as const) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const pole = [
        a[0] + nx * wa,
        a[1] + ny * wa,
        b[0] + nx * wb,
        b[1] + ny * wb,
        b[0] - nx * wb,
        b[1] - ny * wb,
        a[0] - nx * wa,
        a[1] - ny * wa,
      ];
      d.body(pole, {
        smooth: false,
        wash: SOOT,
        washAlpha: 0.4,
        weight: CONTOUR,
        seed: 6630 + i * 4 + k,
      });
      d.hatch(
        [
          a[0],
          a[1],
          b[0],
          b[1],
          b[0] + Math.abs(nx) * wb,
          b[1] + Math.abs(ny) * wb,
          a[0] + Math.abs(nx) * wa,
          a[1] + Math.abs(ny) * wa,
        ],
        2,
        INK,
        0.7,
      );
    }
    d.line(bend[0] - 8, bend[1] - 3, bend[0] + 8, bend[1] + 3, FORM, 6640 + i * 2 + k);
    d.line(bend[0] - 8, bend[1] + 2, bend[0] + 8, bend[1] + 7, FORM, 6650 + i * 2 + k);
  });
  // The ladder: a third pole from the head down to the bed in front of the hide, with seven rungs.
  const foot = C(hx, 0.2, FLOOR);
  const lt: [number, number] = [head[0], head[1] + 8];
  {
    const dx = foot[0] - lt[0];
    const dy = foot[1] - lt[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    d.body(
      [
        lt[0] + nx * 4,
        lt[1] + ny * 4,
        foot[0] + nx * 5,
        foot[1] + ny * 5,
        foot[0] - nx * 5,
        foot[1] - ny * 5,
        lt[0] - nx * 4,
        lt[1] - ny * 4,
      ],
      { smooth: false, wash: SOOT, washAlpha: 0.45, weight: CONTOUR, seed: 6660 + i },
    );
    for (let k = 1; k <= 7; k++) {
      const u = k / 8;
      const x = lerp(lt[0], foot[0], u);
      const y = lerp(lt[1], foot[1], u);
      d.line(x - 11, y + 1, x + 11, y - 1, CONTOUR, 6670 + i * 8 + k);
    }
  }
  // The winch at the ladder's foot, with its coil in canvas.
  const [wx, wy] = C(hx + 0.75, 0.0, FLOOR);
  d.body(d.round(wx, wy - 6, 11, 7, 10, 6680 + i), {
    wash: CANVAS,
    weight: CONTOUR,
    seed: 6680 + i,
  });
  d.curve(d.round(wx, wy - 6, 6, 3.5, 8, 6690 + i).slice(), FORM, 6690 + i, true);
  // The head: a block of spot black, its arm reaching toward the city and forward.
  d.body(d.box(head[0] - 12.5, head[1] - 9, head[0] + 12.5, head[1] + 9), {
    smooth: false,
    spot: true,
    seed: 6700 + i,
  });
  const tip = [head[0] + 0.6 * 0.9 * T, head[1] - 0.8 * 0.9 * BACK * T] as const;
  d.line(head[0] + 4, head[1] - 4, tip[0], tip[1], HEAVY, 6710 + i);
  d.dot(tip[0], tip[1], 3.5);
}

/** One of the rig's crew. */
function drawHand(
  d: Draw,
  C: Proj,
  h: Hand,
  t: number,
  sz: { hound: number; brute: number; elite: number },
  w: Wagon,
): void {
  if (h.ladder !== undefined) {
    // Climbing: its body along the ladder.
    const head = C(w.x + TOWER.x, TOWER.y, TOWER.z);
    const foot = C(w.x + TOWER.x, 0.2, FLOOR);
    const u = 0.15 + h.ladder * 0.6;
    const x = lerp(foot[0], head[0], u);
    const y = lerp(foot[1], head[1], u);
    d.push();
    d.move(x + 6, y + sz.hound * 0.5);
    d.turn(-1.25);
    drawHound(
      d,
      0,
      0,
      sz.hound,
      beastPose({ face: 1, stride: (t * 1.4 + h.seed * 0.1) % 1, speed: 0.6, head: 0.8 }),
      h.build,
      h.seed,
    );
    backLine(d, 0, 0, sz.hound, 1, h.seed + 7);
    d.pop();
    return;
  }
  const [x, y] = C(h.x, h.y, h.z);
  if (h.kind === "brute") {
    drawBrute(
      d,
      x,
      y,
      sz.brute,
      beastPose({ face: h.face, head: 1, stride: (t * 0.5) % 1, speed: 0.1 }),
      h.seed,
    );
    return;
  }
  if (h.kind === "elite") {
    // Its step, half a tile high, then the captain on it, facing the city.
    const T = Math.hypot(
      ...(C(h.x + 1, h.y, h.z).map((v, k) => v - (k ? y : x)) as [number, number]),
    );
    d.body(d.box(x - 0.45 * T, y, x + 0.45 * T, y + 0.5 * UP * T), {
      smooth: false,
      wash: SOOT,
      washAlpha: 0.5,
      weight: CONTOUR,
      seed: h.seed + 1,
    });
    drawElite(
      d,
      x,
      y,
      sz.elite,
      beastPose({ face: h.face, head: 1, stride: (t * 0.4) % 1 }),
      h.seed,
    );
    return;
  }
  const beat = (t * 1.1 + hash(h.seed, 1)) % 1;
  drawHound(
    d,
    x,
    y,
    sz.hound,
    beastPose({
      face: h.face,
      head: h.head,
      coil: beat > 0.7 ? (beat - 0.7) * 2 : 0,
      stride: (t * 0.8 + hash(h.seed, 2)) % 1,
      speed: 0.15,
    }),
    h.build,
    h.seed,
  );
  if (h.y < 0.9) backLine(d, x, y, sz.hound, h.face, h.seed + 7);
}

/** The head: a bed on four wheels with a ram, the shell over it with its scutes and spines, two horns and a stack. */
function drawHead(d: Draw, P: Proj, t: number, T: number, travel: number): void {
  const z = FLOOR + 0.02 * Math.sin(t * 2.6);
  for (const wx of [HEAD.x0 + 0.9, HEAD.x1 - 0.9]) {
    const [x, y] = P(wx, -HEAD.w - 0.2, 0);
    wheel(d, x, y, 1.0 * T, 0, false, false, 6800 + Math.round(wx));
  }
  const top = [
    ...P(HEAD.x0, -HEAD.w, z),
    ...P(HEAD.x1, -HEAD.w, z),
    ...P(HEAD.x1, HEAD.w, z),
    ...P(HEAD.x0, HEAD.w, z),
  ];
  d.body(top, { smooth: false, wash: SOOT, washAlpha: 0.4, weight: HEAVY, seed: 6810 });
  d.body(
    [
      ...P(HEAD.x0, HEAD.w, z),
      ...P(HEAD.x1, HEAD.w, z),
      ...P(HEAD.x1, HEAD.w, z - 0.45),
      ...P(HEAD.x0, HEAD.w, z - 0.45),
    ],
    { smooth: false, spot: true, seed: 6811 },
  );
  // The ram: a low wedge of plate on the ground under the bed's front, RAM_HEEL high at its heel
  // and running to a point RAM_REACH ahead (the art brief on #445).
  const ramTop = [
    ...P(HEAD.x1, HEAD.w * 0.7, RAM_HEEL),
    ...P(HEAD.x1 + RAM_REACH, HEAD.w * 0.85, 0.02),
    ...P(HEAD.x1, HEAD.w, RAM_HEEL),
  ];
  d.body(ramTop, { smooth: false, wash: SOOT, washAlpha: 0.4, weight: CONTOUR, seed: 6812 });
  d.body(
    [
      ...P(HEAD.x1, HEAD.w, RAM_HEEL),
      ...P(HEAD.x1 + RAM_REACH, HEAD.w * 0.85, 0.02),
      ...P(HEAD.x1, HEAD.w, 0),
    ],
    { smooth: false, spot: true, seed: 6813 },
  );
  const rim = (zz: number, from: number, to: number, n = 28): number[] => {
    const out: number[] = [];
    for (let k = 0; k <= n; k++) {
      const a = lerp(from, to, k / n);
      out.push(...P(HEAD.mid + Math.cos(a) * SHELL.rx, Math.sin(a) * SHELL.ry, zz));
    }
    return out;
  };
  // The horns first where they leave the shell's front, so the shell lies over their roots.
  const horn = (s: number, long: number, seed: number): void => {
    const a = P(HEAD.mid + SHELL.rx - 0.3, s * 0.7, SHELL.top - 0.1);
    const reach = long / T;
    const b = P(
      HEAD.mid + SHELL.rx + reach * 0.55,
      s * (0.9 + reach * 0.3),
      SHELL.top + reach * 0.35,
    );
    const c = P(
      HEAD.mid + SHELL.rx + reach * 0.8,
      s * (1.1 + reach * 0.45),
      SHELL.top + reach * 0.75,
    );
    d.body(
      [a[0] - 6, a[1] + 2, b[0], b[1] - 4, c[0], c[1], b[0] + 4, b[1] + 5, a[0] + 6, a[1] + 5],
      { smooth: true, wash: CANVAS, weight: CONTOUR, seed },
    );
  };
  horn(-1, 40, 6820);
  // The near flank in spot black, from the top's edge down to the rim, with a skirt of scallops.
  d.body([...rim(SHELL.top, 0, Math.PI), ...rim(SHELL.rim, Math.PI, 0)], {
    smooth: false,
    spot: true,
    seed: 6830,
  });
  for (let k = 0; k < 10; k++) {
    const a = Math.PI * (0.05 + (k / 9) * 0.9);
    const [sx, sy] = P(HEAD.mid + Math.cos(a) * SHELL.rx, Math.sin(a) * SHELL.ry, SHELL.rim + 0.12);
    const ink = d.ink;
    d.ink = PAPER;
    d.curve([sx - 8, sy - 5, sx, sy + 2, sx + 8, sy - 5], FORM, 6840 + k);
    d.ink = ink;
  }
  const shell = rim(SHELL.top, 0, Math.PI * 2, 36);
  d.body(shell, { smooth: false, wash: SOOT, washAlpha: 0.35, weight: HEAVY, seed: 6850 });
  // Scutes in three rows of three, four and three, the gaps between them black.
  for (const [row, n] of [
    [-1, 3],
    [0, 4],
    [1, 3],
  ] as const)
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * 0.95;
      const yy = row * 0.8;
      const [sx, sy] = P(HEAD.mid + u, yy, SHELL.top);
      const seed = 6860 + k * 3 + row;
      d.fill(d.round(sx + 1, sy + 1, 0.5 * T, 0.33 * T, 6, seed).slice(), INK, 0.9);
      const sc = d.round(sx, sy, 0.42 * T, 0.27 * T, 6, seed).slice();
      d.body(sc, { smooth: false, wash: SOOT, washAlpha: 0.3, weight: FORM, seed: seed + 50 });
      d.hatch(
        [sx, sy, sx + 0.42 * T, sy, sx + 0.25 * T, sy + 0.25 * T, sx - 0.1 * T, sy + 0.25 * T],
        2,
        INK,
        0.7,
      );
    }
  // A ridge of seven spines down its middle.
  for (let k = -3; k <= 3; k++) {
    const [sx, sy] = P(HEAD.mid + k * 0.5, 0, SHELL.top);
    d.body([sx - 4, sy, sx + 1, sy - 14 + Math.abs(k), sx + 4, sy], {
      smooth: false,
      spot: true,
      seed: 6900 + k,
    });
  }
  // The near horn, whole; the far one was drawn broken at half.
  horn(1, 80, 6821);
  // The stack, leaning astern, and its smoke.
  const [s0x, s0y] = P(HEAD.mid - SHELL.rx / 3, -0.1, SHELL.top);
  const s1x = s0x - Math.sin(0.17) * 1.3 * UP * T;
  const s1y = s0y - Math.cos(0.17) * 1.3 * UP * T;
  d.body([s0x - 10, s0y, s1x - 10, s1y, s1x + 10, s1y, s0x + 10, s0y], {
    smooth: false,
    spot: true,
    seed: 6910,
  });
  puffs(d, s1x, s1y, t, T, 6920);
  for (const wx of [HEAD.x0 + 0.9, HEAD.x1 - 0.9]) {
    const [x, y] = P(wx, HEAD.w + 0.2, 0);
    wheel(d, x, y, 1.0 * T, travel / 1.0 + wx, true, false, 6950 + Math.round(wx));
  }
}

/** A rope: canvas between two lines at contour weight, twist marks every 14 px, a grapnel at the rail. */
export function drawRope(
  d: Draw,
  pts: readonly number[],
  hooked: boolean,
  seed: number,
  grapnel = true,
): void {
  const left: number[] = [];
  const right: number[] = [];
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = (pts[b * 2] as number) - (pts[a * 2] as number);
    const dy = (pts[b * 2 + 1] as number) - (pts[a * 2 + 1] as number);
    const l = Math.hypot(dx, dy) || 1;
    const x = pts[i * 2] as number;
    const y = pts[i * 2 + 1] as number;
    left.push(x - (dy / l) * 3, y + (dx / l) * 3);
    right.push(x + (dy / l) * 3, y - (dx / l) * 3);
  }
  const band: number[] = [...left];
  for (let i = n - 1; i >= 0; i--) band.push(right[i * 2] as number, right[i * 2 + 1] as number);
  d.fill(band, CANVAS, 1);
  d.curve(left, CONTOUR, seed);
  d.curve(right, CONTOUR, seed + 1);
  // Twist marks.
  let run = 0;
  for (let i = 1; i < n; i++) {
    const x0 = pts[i * 2 - 2] as number;
    const y0 = pts[i * 2 - 1] as number;
    const x1 = pts[i * 2] as number;
    const y1 = pts[i * 2 + 1] as number;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    for (let s = 14 - run; s < l; s += 14) {
      const x = lerp(x0, x1, s / l);
      const y = lerp(y0, y1, s / l);
      const ux = (x1 - x0) / l;
      const uy = (y1 - y0) / l;
      d.line(
        x - uy * 3 - ux * 3,
        y + ux * 3 - uy * 3,
        x + uy * 3 + ux * 3,
        y - ux * 3 + uy * 3,
        FORM,
        seed + 10 + i,
      );
    }
    run = (run + l) % 14;
  }
  // The grapnel: three prongs at contour weight.
  if (!grapnel) return;
  const gx = pts[pts.length - 2] as number;
  const gy = pts[pts.length - 1] as number;
  const px = pts[pts.length - 4] as number;
  const py = pts[pts.length - 3] as number;
  const l = Math.hypot(gx - px, gy - py) || 1;
  const ux = (gx - px) / l;
  const uy = (gy - py) / l;
  for (const a of [-0.95, 0, 0.95]) {
    const c = Math.cos(a + (hooked ? 0.6 : 0));
    const s = Math.sin(a + (hooked ? 0.6 : 0));
    d.line(
      gx,
      gy,
      gx + (ux * c - uy * s) * 11,
      gy + (ux * s + uy * c) * 11,
      CONTOUR,
      seed + 20 + Math.round(a * 10),
    );
  }
  d.dot(gx, gy, 3.5);
}

// ---------------------------------------------------------------- the fight's marks

/** How long a stroke is, and how far it turns: two and a half citizens and more (section 10). */
const STROKE_LONG = [2.65, 2.5] as const;
const STROKE_TURN = [1.5, 1.0, 0.6] as const;
const STROKE_WET = 14;
/**
 * Which way a stroke leaves the hand, in radians from straight ahead (down positive), tried in
 * this order until one clears every head.
 */
const STROKE_HEADING = [0.35, -0.3, 0.7, -0.65, 0.0, 1.05, -1.0] as const;

/** A stroke: drawSwing's arc round (x, y), its tail at its owner's weapon hand. */
export interface Stroke {
  owner: number;
  x: number;
  y: number;
  r: number;
  angle: number;
  sweep: number;
  /** When its blow landed. */
  at: number;
  rgb: number;
  seed: number;
}

/** A contact burst, drawn in the city's sorting at `sort` (hull y), before everything it meets. */
export interface Burst {
  x: number;
  y: number;
  at: number;
  size: number;
  seed: number;
  sort: number;
}

/** A blow's number: where it is drawn, its size and the foe whose fight it belongs to. */
export interface Num {
  x: number;
  y: number;
  value: number;
  size: number;
  at: number;
  foe: number;
}

/** Points along a stroke's middle line, with its half-width at each. */
export function strokePoints(s: Stroke, step = 0.05): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let u = 0; u <= 1 + 1e-9; u += step)
    out.push(swingAt(s.x, s.y, s.r, s.angle, s.sweep, u, STROKE_WET));
  return out;
}

/** Whether a point lies on a stroke. */
const onStroke = (pts: readonly [number, number, number][], x: number, y: number): boolean =>
  pts.some(([px, py, hw]) => Math.hypot(px - x, py - y) <= hw + 1);

/** A boarder's body on screen, from its feet: a hound 49 px tall and 85 long at 79, a brute's own. */
function bodyBox(x: number, y: number, size: number, brute: boolean, face: number): number[] {
  if (brute)
    return face < 0
      ? [x - size * 0.62, y - size, x + size * 0.42, y]
      : [x - size * 0.42, y - size, x + size * 0.62, y];
  return [x - size * 1.27, y - size * 1.46, x + size * 1.27, y];
}

/** The share of a box, on a grid, where `on` holds; and whether it holds anywhere in `head`. */
function shareOf(
  figure: readonly number[],
  head: readonly number[],
  on: (x: number, y: number) => boolean,
): { head: boolean; share: number } {
  let n = 0;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 12; j++)
      if (
        on(
          lerp(figure[0] as number, figure[2] as number, (i + 0.5) / 6),
          lerp(figure[1] as number, figure[3] as number, (j + 0.5) / 12),
        )
      )
        n++;
  let hit = false;
  for (let i = 0; i < 5 && !hit; i++)
    for (let j = 0; j < 5 && !hit; j++)
      hit = on(
        lerp(head[0] as number, head[2] as number, (i + 0.5) / 5),
        lerp(head[1] as number, head[3] as number, (j + 0.5) / 5),
      );
  return { head: hit, share: n / 72 };
}

const meets = (a: readonly number[], b: readonly number[]): boolean =>
  (a[0] as number) < (b[2] as number) &&
  (a[2] as number) > (b[0] as number) &&
  (a[1] as number) < (b[3] as number) &&
  (a[3] as number) > (b[1] as number);

/** The one blow that is set at 48 px: pixelwitch's on the wrecker at 42.9 s. */
const BIG = { who: STATION.bellows, at: 42.9, value: 286 } as const;
/** No tag comes within this many px of the 48 px number. */
export const BIG_KEEP = 40;
/** Names aboard take turns that change every five seconds (docs/art.md, section 11). */
const TURN = 5;

// ---------------------------------------------------------------- the scene

export function raidScene() {
  const crowd: Look[] = Array.from({ length: 15 }, (_, i) => lookOf(i + 1));
  const crowdTiles = (t: number): Crew[] => crewAt(crowd, t);
  const city = (t: number, more?: TopCity["more"]): TopCity => {
    const v = raidView(t);
    return {
      ox: v.ox,
      oy: v.oy,
      T: v.T,
      t,
      gait: t / GAIT_SECONDS,
      walk: 1,
      settle: 0,
      ramp: 0,
      rampSide: 1,
      detail: lerp(1, 0.55, widened(t)),
      size: citizenFor(v.T),
      crew: crowdTiles(t),
      raidCrew: (d, look, p, x, y, size) => drawCitizen(d, look, p, x, y, size, detailFor(size)),
      lantern: 0.2,
      gunAim: gunAim(t),
      ...(more ? { more } : {}),
    };
  };
  const hullP = (t: number): Proj => {
    const v = raidView(t);
    return (x, y, z) => [v.ox + x * v.T, v.oy + y * BACK * v.T - z * UP * v.T];
  };
  const deckZ = (t: number): number => hullRide(t, t / GAIT_SECONDS, 1, 0).belly + HULL_DEEP;
  /** Everyone aboard on screen, by the same sums the drawing makes. */
  const placesAt = (t: number): Place[] => crewPlaces(city(t));
  const sizeAt = (t: number): number => citizenFor(raidView(t).T);

  /** Where a boarder is on screen at `t`, if it is on a rope, at the rail, aboard or falling. */
  const boarderScreen = (b: Boarder, t: number, ropes: { pts: number[] }[]) => {
    const w = boarderAt(b, t);
    if (!w) return null;
    const P = hullP(t);
    const H = deckZ(t);
    const xL = ROPE_AT[b.rope] as number;
    const rope = ropes[b.rope];
    if (w.at === "rope" && rope) {
      const [x, y, a] = along(rope.pts, w.u);
      return { w, x, y, a };
    }
    if (w.at === "rail") {
      const [x, y] = P(railAt(b), halfWidth(xL) - 0.05, H + 0.15);
      return { w, x, y, a: 0 };
    }
    if (w.at === "deck" || w.at === "dead-deck") {
      const [x, y] = P(w.x, w.y, H);
      return { w, x, y, a: 0 };
    }
    if (w.at === "falling") {
      // Thrown back over the rail or shot off the rope: turning in the air, above where it will
      // lie. `a` is how far it has turned, `gx, gy` where it will land.
      const v = raidView(t);
      const xG = xL - (w.from === "rope" ? (1 - w.u) * 3.5 : -0.4);
      const from =
        w.from === "rope" && rope ? along(rope.pts, w.u) : P(xL, halfWidth(xL) + 0.2, H + 0.4);
      const gx = v.ox + xG * v.T;
      const gy = v.oy + 8.1 * BACK * v.T;
      const k = w.k;
      const x = lerp(from[0] as number, gx, k) + Math.sin(k * Math.PI) * 30;
      const y = lerp(from[1] as number, gy, k * k) - Math.sin(k * Math.PI) * 40;
      return { w, x, y, a: 1.4 + k * 2.2, gx, gy };
    }
    return { w, x: 0, y: 0, a: 0 };
  };

  /**
   * Which way a boarder on the deck or at the rail faces: one inboard faces the way it will stand
   * from when it comes over the rail, so it does not turn round on its way.
   */
  const faceOf = (b: Boarder, w: NonNullable<Where>): number => {
    if (w.at === "rail") return (ROPE_AT[b.rope] as number) < 0 ? 1 : -1;
    if (b.brute) return WRECKER_FACE;
    return (b.to?.[0] ?? 0) < -0.3 ? 1 : -1;
  };

  /** The boarders standing on the deck or at the rail at `t`: body on screen and where it sorts. */
  const foesAt = (t: number) => {
    const out: {
      i: number;
      x: number;
      y: number;
      box: number[];
      head: number[];
      sort: number;
      brute: boolean;
      /** Still walking inboard from the rail. */
      walking: boolean;
    }[] = [];
    const sz = sizesFor(sizeAt(t));
    const ropes = ropesAt(t);
    BOARDERS.forEach((b, i) => {
      const s = boarderScreen(b, t, ropes);
      if (!s || (s.w.at !== "rail" && s.w.at !== "deck")) return;
      const brute = b.brute === true;
      const size = brute ? sz.brute : sz.hound;
      const face = faceOf(b, s.w);
      const xL = ROPE_AT[b.rope] as number;
      const box = bodyBox(s.x, s.y, size, brute, face);
      // Its head: the end of its box it faces, from the brow to the jaw.
      const [x0, y0, x1, y1] = box as [number, number, number, number];
      const w = (x1 - x0) * 0.36;
      const h = y1 - y0;
      const head = [
        face > 0 ? x1 - w : x0,
        y0 + h * (brute ? 0.18 : 0),
        face > 0 ? x1 : x0 + w,
        y0 + h * (brute ? 0.6 : 0.6),
      ];
      out.push({
        i,
        x: s.x,
        y: s.y,
        box,
        head,
        sort: s.w.at === "rail" ? halfWidth(xL) : s.w.y,
        brute,
        walking: s.w.at === "deck" && s.w.walking,
      });
    });
    return out;
  };

  /** What blows land at `t`: each swinging plan's contact, its foe and where the burst goes. */
  interface Blow {
    who: number;
    at: number;
    foe: number;
    bx: number;
    by: number;
    sort: number;
  }
  const blowCache = new Map<string, Blow | null>();
  /** The blow a plan's contact at `c` lands, worked out once from where everyone stood then. */
  const blowAt = (who: number, c: number): Blow | null => {
    const key = `${who}:${c.toFixed(3)}`;
    const hit = blowCache.get(key);
    if (hit !== undefined) return hit;
    const size = sizeAt(c);
    const me = placesAt(c)[who] as Place;
    const foes = foesAt(c - 0.01);
    let best: (typeof foes)[number] | null = null;
    let bestD = size * 2.2;
    for (const f of foes) {
      const cx = ((f.box[0] as number) + (f.box[2] as number)) / 2;
      const d = Math.hypot(cx - me.x, f.y - me.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    let blow: Blow | null = null;
    if (best) {
      const [x0, y0, x1, y1] = best.box as [number, number, number, number];
      // At the foe's side toward its striker: a hound's middle, a brute's chest under its jaw.
      const side = Math.sign(me.x - (x0 + x1) / 2) || 1;
      blow = {
        who,
        at: c,
        foe: best.i,
        bx: (x0 + x1) / 2 + side * (x1 - x0) * 0.22,
        by: lerp(y0, y1, best.brute ? 0.7 : 0.5),
        sort: best.sort,
      };
    }
    blowCache.set(key, blow);
    return blow;
  };

  /** The blows whose marks are up at `t`, newest last. */
  const blowsAt = (t: number): Blow[] => {
    const out: Blow[] = [];
    for (const [key, p] of Object.entries(PLANS)) {
      const i = Number(key);
      if (p.act !== "swing") continue;
      const c = contactOf(p, t);
      if (c === null || t - c > 0.7) continue;
      const b = blowAt(i, c);
      if (b) out.push(b);
    }
    return out.sort((a, b) => a.at - b.at);
  };

  const strokeCache = new Map<string, Stroke | null>();
  /**
   * A blow's stroke: from its owner's weapon hand, away from it, clear of every head and hat
   * aboard and of the 48 px number while it is drawn, passing over the burst on its way out.
   * The first such of the turns, lengths and headings in order; none if no stroke fits, and the
   * burst alone shows the blow.
   */
  const strokeOf = (b: Blow): Stroke | null => {
    const key = `${b.who}:${b.at.toFixed(3)}`;
    const hit = strokeCache.get(key);
    if (hit !== undefined) return hit;
    const size = sizeAt(b.at);
    const me = placesAt(b.at)[b.who] as Place;
    const face = (crowdTiles(b.at)[b.who] as Crew).station.face;
    const hx = me.x + face * size * 0.36;
    const hy = me.y - size * 0.62;
    // Every head and hat aboard while the stroke is up, the owner's own included.
    const heads: number[][] = [];
    for (const t of [b.at, b.at + 0.2, b.at + 0.42])
      for (const p of placesAt(t)) {
        const box = p.lie === 0 ? hatBox(p.x, p.y, p.size, hatTopOf(p.look)) : placeBox(p);
        heads.push([box[0] - 2, box[1] - 2, box[2] + 2, box[3] + 2]);
      }
    // And every boarder's head, so the enemy shows its head.
    const bodies: number[][] = [];
    for (const t of [b.at, b.at + 0.42])
      for (const f of foesAt(t)) {
        heads.push(f.head);
        bodies.push(f.box);
      }
    // And the 48 px number, if it is up while the stroke is.
    const bigC = contactOf(PLANS[BIG.who] as Plan, BIG.at);
    if (bigC !== null && b.at <= BIG.at + 0.7 && b.at + 0.42 >= BIG.at) {
      const spot = bigPlace(bigC);
      if (spot) {
        const nb = numberBox(spot.x, spot.y, BIG.value, NUMBER.top, false);
        heads.push([nb[0] - 4, nb[1] - 12, nb[2] + 4, nb[3] + 4]);
      }
    }
    const ok = (s: Stroke): { clear: boolean; passes: boolean } => {
      const pts = strokePoints(s, 0.02);
      let passes = false;
      for (let k = 1; k < pts.length; k++) {
        const [x, y, hw] = pts[k] as [number, number, number];
        if (x < FRAME.x0 + 4 || x > FRAME.x1 - 4 || y < FRAME.y0 + 4 || y > FRAME.y1 - 4)
          return { clear: false, passes };
        // It goes away from its owner, never back past the hand, nor up into the rigging.
        if (face * (x - hx) < -2 || y < me.y - size * 1.6) return { clear: false, passes };
        for (const h of heads)
          if (
            x + hw > (h[0] as number) &&
            x - hw < (h[2] as number) &&
            y + hw > (h[1] as number) &&
            y - hw < (h[3] as number)
          )
            return { clear: false, passes };
        if (k >= 2 && Math.hypot(x - b.bx, y - b.by) < size * 0.5) passes = true;
      }
      // Nor over more than a third of any boarder's body, so the enemy is seen.
      for (const box of bodies)
        if (shareOf(box, box, (x, y) => onStroke(pts, x, y)).share > 1 / 3)
          return { clear: false, passes };
      return { clear: true, passes };
    };
    const rgb = (crowd[b.who] as Look).cloak;
    const seed = b.who * 31 + Math.round(b.at * 10);
    let found: Stroke | null = null;
    search: for (const turn of STROKE_TURN)
      for (const long of STROKE_LONG) {
        const R = (long * size) / (turn * 0.87);
        for (const h of STROKE_HEADING)
          for (const curl of [1, -1]) {
            const sweep = turn * curl * face;
            const heading = face > 0 ? h : Math.PI - h;
            const a0 = heading - Math.sign(sweep) * (Math.PI / 2);
            const s: Stroke = {
              owner: b.who,
              x: hx - 0.82 * R * Math.cos(a0),
              y: hy - 0.82 * R * Math.sin(a0),
              r: R,
              angle: a0 + sweep / 2,
              sweep,
              at: b.at,
              rgb,
              seed,
            };
            const { clear, passes } = ok(s);
            if (clear && passes) {
              found = s;
              break search;
            }
          }
      }
    strokeCache.set(key, found);
    return found;
  };

  /** The strokes still wet at `t`. */
  const strokesAt = (t: number): Stroke[] =>
    blowsAt(t)
      .filter((b) => t - b.at <= 0.42)
      .map(strokeOf)
      .filter((s): s is Stroke => s !== null);

  /** The bursts at `t`, each sorted before the foe it marks and every citizen it meets. */
  const burstsAt = (t: number): Burst[] => {
    const size = sizeAt(t);
    const places = placesAt(t);
    const crew = crowdTiles(t);
    const foes = foesAt(t);
    return blowsAt(t)
      .filter((b) => t - b.at <= BURST_HOLD)
      .map((b) => {
        // The star at its largest, with its thrown strokes' roots.
        const r = size * 0.7;
        const box = [b.bx - r, b.by - r, b.bx + r, b.by + r];
        let sort = b.sort;
        places.forEach((p, i) => {
          if (meets(box, placeBox(p))) sort = Math.min(sort, (crew[i] as Crew).station.y);
        });
        for (const f of foes) if (meets(box, f.box)) sort = Math.min(sort, f.sort);
        return {
          x: b.bx,
          y: b.by,
          at: b.at,
          size,
          seed: b.who * 17 + Math.round(b.at * 10),
          sort: sort - 0.01,
        };
      });
  };

  /**
   * Where the 48 px number stands, worked out once from the moment of its blow: on the side of the
   * wrecker away from those round it, its nearest edge within a citizen's height of the wrecker
   * (it may lie over the wrecker's own back), 150 px or more from the lantern, over no citizen,
   * and leaving its striker a place for its tag 40 px or more from it.
   */
  let bigSpot: { x: number; y: number; foe: number } | null | undefined;
  const bigPlace = (c: number): { x: number; y: number; foe: number } | null => {
    if (bigSpot !== undefined) return bigSpot;
    bigSpot = null;
    const b = blowAt(BIG.who, c);
    const foe = b && foesAt(c - 0.01).find((f) => f.i === b.foe);
    if (!b || !foe) return null;
    const cit = sizeAt(c);
    const places = placesAt(c);
    const [lx, ly] = lanternAt(city(c));
    const [x0, y0, x1, y1] = foe.box as [number, number, number, number];
    const wx = (x0 + x1) / 2;
    const wy = (y0 + y1) / 2;
    // Away from the mean of everyone standing round it.
    const round = places.filter((p) => p.lie === 0 && Math.hypot(p.x - wx, p.y - y1) < cit * 2.2);
    let ax = 0;
    let ay = -1;
    if (round.length > 0) {
      ax = wx - round.reduce((s, p) => s + p.x, 0) / round.length;
      ay = wy - round.reduce((s, p) => s + p.y - p.size * 0.5, 0) / round.length;
      const n = Math.hypot(ax, ay) || 1;
      ax /= n;
      ay /= n;
    }
    const figures = places.map(placeBox);
    const blocked = [
      ...figures,
      ...foesAt(c)
        .filter((f) => f.i !== b.foe)
        .map((f) => f.box),
    ];
    const cb = cornerBoxes(corners(c));
    for (let k = 0; k + 3 < cb.length; k += 4) blocked.push(cb.slice(k, k + 4));
    // The striker's own places for its tag: over its hat, shifted either way, and beside it.
    const me = places[BIG.who] as Place;
    const tw = measure("roman", TAG_SIZE, me.look.name);
    const hat = me.y - me.size * hatTopOf(me.look) - TAG_LIFT;
    const head = me.y - me.size * 0.66;
    const spots = [
      tagBox(me.x, hat, tw),
      tagBox(me.x + Math.max(0, tw / 2 - 18), hat, tw),
      tagBox(me.x - Math.max(0, tw / 2 - 18), hat, tw),
      tagBox(me.x + me.size * 0.32 + 6 + tw / 2, head, tw),
      tagBox(me.x - me.size * 0.32 - 6 - tw / 2, head, tw),
    ].filter((s) => !blocked.some((o) => meets(s, o)) && !meets(s, foe.box));
    const gap = (a: readonly number[], o: readonly number[]): number =>
      Math.hypot(
        Math.max(0, (o[0] as number) - (a[2] as number), (a[0] as number) - (o[2] as number)),
        Math.max(0, (o[1] as number) - (a[3] as number), (a[1] as number) - (o[3] as number)),
      );
    let best = Number.POSITIVE_INFINITY;
    for (let x = x0 - cit * 1.5; x <= x1 + cit * 1.5; x += 4)
      for (let y = y0 - cit * 1.5; y <= y1 + cit * 0.5; y += 4) {
        const box = numberBox(x, y, BIG.value, NUMBER.top, false);
        // It rises 8 px as it is held, so it is checked over that rise.
        const [bx0, by0, bx1, by1] = box;
        const tall = [bx0, by0 - 8, bx1, by1];
        const off = gap(box, foe.box);
        if (off > cit) continue;
        if (Math.hypot(x - lx, y - 8 - ly) < 150) continue;
        if (bx0 < FRAME.x0 + 6 || bx1 > FRAME.x1 - 6 || by0 - 8 < FRAME.y0 + 6) continue;
        if (blocked.some((o) => meets(tall, o))) continue;
        if (!spots.some((s) => gap(s, tall) >= BIG_KEEP + 2)) continue;
        // How far round from the side away it is, and how much of the wrecker it lies over.
        const dx = x - wx;
        const dy = y - wy;
        const turn = Math.acos(clamp((dx * ax + dy * ay) / (Math.hypot(dx, dy) || 1), -1, 1));
        if (turn > 1.2) continue;
        const ix = Math.max(0, Math.min(bx1, x1) - Math.max(bx0, x0));
        const iy = Math.max(0, Math.min(by1, y1) - Math.max(by0, y0));
        const over = (ix * iy) / ((bx1 - bx0) * (by1 - by0));
        const cost = off + over * 120 + turn * 30;
        if (cost < best) {
          best = cost;
          bigSpot = { x, y, foe: b.foe };
        }
      }
    return bigSpot;
  };

  /**
   * The 48 px number at `t`, laid out before the tags (bigPlace), rising 8 px over the half second
   * it is held.
   */
  const bigAt = (t: number): Num | null => {
    const c = contactOf(PLANS[BIG.who] as Plan, t);
    if (c === null || Math.abs(c - BIG.at) > 0.01 || t - c > 0.7) return null;
    const spot = bigPlace(c);
    if (!spot) return null;
    return {
      x: spot.x,
      y: spot.y - smooth(0, 0.5, t - c) * 8,
      value: BIG.value,
      size: NUMBER.top,
      at: c,
      foe: spot.foe,
    };
  };

  /**
   * What the tags keep off round the 48 px number at `t`: everything within 40 px of where it is
   * over the whole of its rise, as boxes grown by 41 px along each of seven directions, whose
   * outline runs round it at 40.6 px or more. Its place is kept from 0.4 s before the blow, so a
   * tag in the way has moved aside by the time the number is lettered. Over the 0.4 s before that
   * the margin round the number's box grows from nothing, slower than a tag slides, so a tag in
   * the way is pushed aside at full ink rather than fading out and back.
   */
  const bigKeep = (t: number): number[] => {
    if (t < BIG.at - 0.8 || t > BIG.at + 0.7) return [];
    const c = contactOf(PLANS[BIG.who] as Plan, BIG.at);
    const spot = c === null ? null : bigPlace(c);
    if (!spot) return [];
    const [x0, b0, x1, y1] = numberBox(spot.x, spot.y, BIG.value, NUMBER.top, false);
    const y0 = b0 - 8;
    const grow = clamp((t - (BIG.at - 0.8)) / 0.4);
    const out: number[] = [];
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * (Math.PI / 2);
      const gx = (BIG_KEEP + 1) * grow * Math.cos(a);
      const gy = (BIG_KEEP + 1) * grow * Math.sin(a);
      out.push(x0 - gx, y0 - gy, x1 + gx, y1 + gy);
    }
    return out;
  };

  const corners = raidCorners;

  const tags = new TagTimeline((t): TagAsk => {
    const c = city(t);
    // Once the camera has widened the outside column owns the lettering.
    if (t >= WIDEN[1]) return { wants: [], taken: [], must: false };
    const places = crewPlaces(c);
    const taken = cornerBoxes(corners(t));
    for (const p of places) taken.push(...placeBox(p));
    const [lx, ly] = lanternAt(c);
    const ls = Math.max(5, 0.26 * c.T);
    taken.push(lx - ls * 1.3, ly - ls * 1.6, lx + ls * 1.3, ly + ls * 1.3);
    const wants: TagWant[] = places.map((p) => ({
      key: p.look.id,
      ...tagAnchor(p),
      name: p.look.name,
      rgb: p.look.cloak,
    }));
    const moving = t >= WIDEN[0];
    return { wants, taken, must: !moving, lines: stayLines(c), homes: true, near: moving };
  });

  const wideNames = (t: number) => {
    const c = city(t);
    const places = crewPlaces(c);
    const log = corners(t).log?.who;
    const turn = Math.floor((t - WIDEN[1]) / TURN);
    const start = WIDEN[1] + turn * TURN;
    const called = t >= 38 && t < 44 ? BIG.who : -1;
    const first: number[] = [];
    const ordinary: number[] = [];
    for (const [i, p] of places.entries()) {
      const plan = PLANS[i];
      const fighting =
        plan &&
        (plan.act === "swing" || plan.act === "shoot") &&
        plan.window[0] < start + TURN &&
        plan.window[1] > start;
      if (
        p.look.name === log ||
        i === BIG.who ||
        fighting ||
        i === STATION.aftGun ||
        i === STATION.foreGun
      )
        first.push(i);
      else ordinary.push(i);
    }
    const begin = (turn % Math.max(1, Math.ceil(ordinary.length / 4))) * 4;
    const rows = columnRows(
      [...first, ...ordinary.slice(begin, begin + 4)].map((i): PlacedTag => {
        const p = places[i] as Place;
        const anchor = tagAnchor(p);
        const call = i === called;
        const size = tagSize(call);
        return {
          key: p.look.id,
          name: p.look.name,
          rgb: p.look.cloak,
          x: anchor.x,
          y: anchor.y,
          cx: 0,
          base: 0,
          size,
          w: measure("roman", size, p.look.name),
          alpha: 1,
          ink: 1,
          called: call,
          feet: call ? anchor.feet : null,
          column: true,
        };
      }),
    );
    const obstacles = Boxes.of([
      ...cornerBoxes(corners(t)),
      ...carBoxes(t).flat(),
      ...places.flatMap(placeBox),
      ...ringsAt(t).flatMap((ring) => ring.box),
      ...bigKeep(t),
    ]);
    return crewSides(c, rows, obstacles);
  };

  const placedAt = (t: number): PlacedTag[] =>
    t < WIDEN[1] ? tags.get(t) : (wideNames(t)?.tags ?? []);

  /**
   * The numbers at `t` other than the 48 px one, laid out after the tags. In each fight (one foe)
   * the largest leads at 24 px and the rest are 20. A number starts over the burst and rises along
   * its blow; it keeps off every citizen and boarder, every tag, the corners and, with 8 px
   * between, every other number. Where it starts is taken, it steps up, up and to either side, or
   * to either side, half its size a step and no further than a citizen and a half from the burst,
   * and takes the nearest free spot. A lead with nowhere free hands the lead to the largest of the
   * rest of its fight, which is laid at 24 px but keeps its place in the order, among the 20 px
   * numbers by when they landed; any other number with nowhere free is left out.
   */
  const numbersAt = (t: number, placed: readonly PlacedTag[]): Num[] => {
    const size = sizeAt(t);
    const places = placesAt(t);
    const big = bigAt(t);
    const hard: number[][] = [];
    for (const p of places) hard.push(placeBox(p));
    for (const f of foesAt(t)) hard.push(f.box);
    for (const tag of placed)
      if (tagSeen(tag) > 0) hard.push(tagBox(tag.cx, tag.base, tag.w, tag.size));
    const cb = cornerBoxes(corners(t));
    for (let k = 0; k + 3 < cb.length; k += 4) hard.push(cb.slice(k, k + 4));
    // And the lantern, with room round it.
    const [lx, ly] = lanternAt(city(t));
    hard.push([lx - 40, ly - 40, lx + 40, ly + 40]);
    const laid: number[][] = [];
    if (big) laid.push(numberBox(big.x, big.y, big.value, big.size, false));
    const blows = blowsAt(t).filter((b) => !(b.who === BIG.who && Math.abs(b.at - BIG.at) < 0.01));
    const nums: (Num & { bx: number; by: number })[] = blows.map((b) => ({
      x: b.bx,
      y: b.by - size * 0.3 - smooth(0, 0.5, t - b.at) * size * 0.6,
      value: 18 + Math.floor(hash(b.who, Math.round(b.at * 10), 861) * 40),
      size: NUMBER.blow,
      at: b.at,
      foe: b.foe,
      bx: b.bx,
      by: b.by,
    }));
    // One leads each fight: the largest, unless the fight has the 48 px number.
    for (const n of nums) {
      const fight = nums.filter((m) => m.foe === n.foe);
      const lead = fight.reduce((a, m) => (m.value > a.value ? m : a));
      if (lead === n && big?.foe !== n.foe) n.size = NUMBER.kill;
    }
    nums.sort((a, b) => b.size - a.size || a.at - b.at);
    const out: Num[] = [];
    for (const n of nums) {
      const clear = (x: number, y: number): boolean => {
        const b = numberBox(x, y, n.value, n.size, false);
        if (b[0] < FRAME.x0 + 6 || b[2] > FRAME.x1 - 6 || b[1] < FRAME.y0 + 6) return false;
        const gap = [b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8];
        return !hard.some((o) => meets(b, o)) && !laid.some((o) => meets(gap, o));
      };
      const dirs: [number, number][] = [
        [0, -1],
        [0.7, -0.7],
        [-0.7, -0.7],
        [1, 0],
        [-1, 0],
      ];
      // Within a citizen and a half of its burst, so it reads with its fight.
      const reach = size * 1.5;
      let best: [number, number] | null = null;
      let bestStep = Number.POSITIVE_INFINITY;
      for (const [dx, dy] of dirs)
        for (let k = 0; k < bestStep; k++) {
          const x = n.x + dx * k * (n.size / 2);
          const y = n.y + dy * k * (n.size / 2);
          if (Math.hypot(x - n.bx, y - n.by) > reach) break;
          if (clear(x, y)) {
            best = [x, y];
            bestStep = k;
            break;
          }
        }
      if (!best) {
        // A lead with nowhere free hands the lead to the largest of the rest of its fight. Those
        // are all still to be laid, as the 24 px numbers go first.
        if (n.size >= NUMBER.kill) {
          const rest = nums.filter((m) => m.foe === n.foe && m.size < NUMBER.kill);
          if (rest.length > 0)
            rest.reduce((a, m) => (m.value > a.value ? m : a)).size = NUMBER.kill;
        }
        continue;
      }
      const placedNum: Num = {
        x: best[0],
        y: best[1],
        value: n.value,
        size: n.size,
        at: n.at,
        foe: n.foe,
      };
      laid.push(numberBox(placedNum.x, placedNum.y, n.value, n.size, false));
      out.push(placedNum);
    }
    return out;
  };

  /**
   * The boarders drawn with a red ring at `t`, each body's box grown by the ring's weight, and
   * where it sorts among the crew: at the rail and on the deck among them, on the ropes or falling
   * over all. The ring is part of the body for cover (docs/art.md, section 4), and a tag over one
   * has its halo laid solid (section 11), so the one list serves both. The rig's crew on the beds
   * and ladders are not in it: no tag shown comes near them (#495).
   */
  const ringsAt = (t: number): { sort: number; box: number[] }[] => {
    const sz = sizesFor(sizeAt(t));
    const ropes = ropesAt(t);
    const ring = ringOf(2).weight;
    const ringed = (b: readonly number[]): number[] => [
      (b[0] as number) - ring,
      (b[1] as number) - ring,
      (b[2] as number) + ring,
      (b[3] as number) + ring,
    ];
    const bodies: { sort: number; box: number[] }[] = [];
    for (const f of foesAt(t)) bodies.push({ sort: f.sort, box: ringed(f.box) });
    for (const b of BOARDERS) {
      const s = boarderScreen(b, t, ropes);
      if (s?.w.at === "rope") {
        const k = b.brute ? 0.6 * (sz.brute / sz.hound) : 1;
        bodies.push({ sort: 99, box: ringed(bodyBox(s.x, s.y, sz.hound * k, false, 1)) });
      } else if (s?.w.at === "falling") {
        // Turned about its feet as it is drawn: the bounds of the ellipse inside its body's box,
        // so turned. The bounds of the turned box itself would reach well past the drawing.
        const [x0, y0, x1, y1] = bodyBox(0, 0, sz.hound, false, 1) as [
          number,
          number,
          number,
          number,
        ];
        const rx = (x1 - x0) / 2;
        const ry = (y1 - y0) / 2;
        const c = Math.cos(s.a);
        const n = Math.sin(s.a);
        const mx = s.x + (x0 + rx) * c - (y0 + ry) * n;
        const my = s.y + (x0 + rx) * n + (y0 + ry) * c;
        const hx = Math.hypot(rx * c, ry * n);
        const hy = Math.hypot(rx * n, ry * c);
        bodies.push({ sort: 99, box: ringed([mx - hx, my - hy, mx + hx, my + hy]) });
      }
    }
    return bodies;
  };

  /** What may lie over the citizens aboard at `t`, drawn after them: for the outline. */
  const coverAt = (t: number, strokes: readonly Stroke[]) => {
    const T = raidView(t).T;
    const P = hullP(t);
    const H = deckZ(t);
    const strokePts = strokes.map((s) => strokePoints(s, 0.04));
    // Boarders standing aboard sort among the crew; those on the ropes or falling are over all.
    const bodies = ringsAt(t);
    const m0 = P(MAST_AT.x, 0, H);
    const m1 = P(MAST_AT.x, 0, H + MAST_HIGH);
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
    const [nx, ny] = P(MAST_AT.x, 0, H + NEST_HIGH);
    const nest = [nx - 0.45 * T, ny - 0.2 * T, nx + 0.45 * T, ny + 0.32 * T];
    const inBox = (b: readonly number[], x: number, y: number): boolean =>
      x > (b[0] as number) && x < (b[2] as number) && y > (b[1] as number) && y < (b[3] as number);
    // A body's drawing fills about the ellipse inside its box.
    const inBody = (b: readonly number[], x: number, y: number): boolean => {
      const rx = ((b[2] as number) - (b[0] as number)) / 2;
      const ry = ((b[3] as number) - (b[1] as number)) / 2;
      return ((x - (b[0] as number) - rx) / rx) ** 2 + ((y - (b[1] as number) - ry) / ry) ** 2 <= 1;
    };
    return (p: Place, sort: number) => {
      const figure = placeBox(p);
      const head = p.lie === 0 ? hatBox(p.x, p.y, p.size, hatTopOf(p.look) - 0.02) : figure;
      const by = {
        stroke: shareOf(figure, head, (x, y) => strokePts.some((q) => onStroke(q, x, y))),
        body: shareOf(figure, head, (x, y) =>
          bodies.some((b) => b.sort > sort && inBody(b.box, x, y)),
        ),
        mast: shareOf(
          figure,
          head,
          (x, y) => (sort < 0.02 && inside(mast, x, y)) || (sort < 0.3 && inBox(nest, x, y)),
        ),
      };
      return by;
    };
  };

  /** Everything the fight puts on the frame at `t`, as the drawing lays it out. */
  const fightAt = (t: number) => {
    const column = t < WIDEN[1] ? null : wideNames(t);
    const placed = t < WIDEN[1] ? tags.get(t) : (column?.tags ?? []);
    const strokes = strokesAt(t);
    const bursts = burstsAt(t);
    const big = bigAt(t);
    const numbers = numbersAt(t, placed);
    return { column, placed, strokes, bursts, big, numbers };
  };

  const draw = (d: Draw, t: number): void => {
    const v = raidView(t);
    const T = v.T;
    const size = citizenFor(T);
    const sz = sizesFor(size);
    const P = hullP(t);
    const H = deckZ(t);
    const ropes = ropesAt(t);
    const fight = fightAt(t);
    // The land, with the stream kept to the upper right, off the ground between the machines.
    drawTransitPlan(d, v.ox, v.oy, T, t * WALK_SPEED, 1, { slope: 0.9, at: 18.9 });
    drawRigGround(d, t);
    // Bodies in the gap, each with its blot, moving astern with the land.
    for (const b of BOARDERS) {
      const w = boarderAt(b, t);
      if (w?.at !== "ground") continue;
      const xL = (ROPE_AT[b.rope] as number) - (w.from === "rope" ? (1 - w.u) * 3.5 : -0.4);
      const gx = v.ox + (xL - WALK_SPEED * (t - w.since)) * T;
      const gy = v.oy + (8.1 + (w.from === "rope" ? 0.6 : 0) + hash(b.start, 3) * 0.5) * BACK * T;
      if (gx < FRAME.x0 - 60) continue;
      drawHound(
        d,
        gx,
        gy,
        sz.hound,
        // Dead from the frame it lands: no ring and no red eyes (docs/art.md, section 6).
        beastPose({
          face: b.rope % 2 ? 1 : -1,
          rest: 1,
          hurt: 0,
          wake: 2,
          ink: 0.3,
          stretch: 0.9,
          dead: true,
        }),
        b.build,
        7000 + Math.round(b.start * 10),
      );
      const age = t - w.since;
      d.fill(
        d
          .round(
            gx + sz.hound * 0.4,
            gy + 3,
            sz.hound * 0.6,
            sz.hound * 0.22,
            10,
            Math.round(b.start * 10),
          )
          .slice(),
        age > 4.5 ? 0x8c7466 : INK,
        age > 4.5 ? 0.5 : 0.85,
        true,
      );
    }
    // The city, with the boarders aboard and the fight's bursts sorted among its crew.
    const more: TopCity["more"] = (PP, HH) => {
      const items: { y: number; draw: () => void }[] = [];
      // A burst goes down before the body it marks and anyone it meets, so they stand on its paper.
      for (const bu of fight.bursts)
        items.push({
          y: bu.sort,
          draw: () => drawBurst(d, bu.x, bu.y, t - bu.at, bu.size, bu.seed),
        });
      for (const b of BOARDERS) {
        const w = boarderAt(b, t);
        if (!w) continue;
        if (w.at === "rail") {
          const xL = ROPE_AT[b.rope] as number;
          items.push({
            y: halfWidth(xL),
            draw: () => {
              const [x, y] = PP(railAt(b), halfWidth(xL) - 0.05, HH + 0.15);
              const beat = (t * 1.3 + b.start) % 1;
              const face = faceOf(b, w);
              drawHound(
                d,
                x,
                y,
                sz.hound,
                beastPose({
                  face,
                  head: 1,
                  coil: beat > 0.5 ? (beat - 0.5) * 2 : 0,
                  lunge: beat < 0.2 ? 1 - beat / 0.2 : 0,
                  stretch: 1.05,
                }),
                b.build,
                7100 + Math.round(b.start * 10),
              );
              backLine(d, x, y, sz.hound, face, 7150 + Math.round(b.start * 10));
            },
          });
        } else if (w.at === "deck") {
          items.push({
            y: w.y,
            draw: () => {
              const [x, y] = PP(w.x, w.y, HH);
              if (b.brute) {
                // Standing, head low and forward, the near fist off the deck; it rears to strike
                // from 41 s and slams at 42.9.
                const rear = t > 41 ? clamp((t - 41) / 0.6) * (1 - smooth(42.85, 42.95, t)) : 0;
                drawBrute(
                  d,
                  x,
                  y,
                  sz.brute,
                  beastPose({
                    face: WRECKER_FACE,
                    head: 1,
                    stride: (t * 0.9) % 1,
                    speed: w.walking ? 0.5 : 0,
                    coil: rear,
                    hurt: t > 42.9 && t < 43.3 ? 0.35 * (1 - (t - 42.9) / 0.4) : 0,
                  }),
                  7200,
                );
                bruteBackLine(d, x, y, sz.brute, WRECKER_FACE, 7250);
              } else {
                const beat = (t * 1.2 + b.start) % 1;
                const face = faceOf(b, w);
                drawHound(
                  d,
                  x,
                  y,
                  sz.hound,
                  beastPose({
                    face,
                    head: 0.8,
                    speed: w.walking ? 0.6 : 0,
                    stride: (t * 1.5) % 1,
                    lunge: beat < 0.25 ? 1 - beat / 0.25 : 0,
                    coil: beat > 0.7 ? (beat - 0.7) * 3 : 0,
                    hurt: t > 42.95 && t < 43.3 ? 0.8 : 0,
                  }),
                  b.build,
                  7300 + Math.round(b.start * 10),
                );
                backLine(d, x, y, sz.hound, face, 7350 + Math.round(b.start * 10));
              }
            },
          });
        } else if (w.at === "dead-deck") {
          items.push({
            y: w.y - 0.3,
            draw: () => {
              const [x, y] = PP(w.x, w.y, HH);
              const age = t - w.since;
              d.fill(
                d
                  .round(x, y, sz.hound * 0.9, sz.hound * 0.32, 12, Math.round(b.start * 10))
                  .slice(),
                age > 4.5 ? 0x8c7466 : INK,
                age > 4.5 ? 0.45 : 0.85,
                true,
              );
            },
          });
        }
      }
      return items;
    };
    const c = city(t, more);
    const drawn = drawTopCity(d, c);
    // The ropes after the city's near legs, with the boarders on them and the bodies falling.
    ropes.forEach((r, i) => {
      drawRope(d, r.pts, r.hooked, 7500 + i * 30);
    });
    for (const b of BOARDERS) {
      const s = boarderScreen(b, t, ropes);
      if (!s) continue;
      const w = s.w;
      if (w.at === "rope") {
        const face = w.down ? -1 : 1;
        houndOn(
          d,
          s.x,
          s.y + 2,
          s.a,
          beastPose({ face, stride: (t * 2 + b.start) % 1, speed: 0.5, head: w.down ? -0.4 : 0.6 }),
          b.build,
          b.brute ? sz.brute * 0.6 : sz.hound,
          7600 + Math.round(b.start * 10),
          true,
        );
        if (b.fate === "back" && w.down) crate(d, s.x - 6, s.y + sz.hound * 0.7, 0.3 * T, 7650);
      } else if (w.at === "falling" && s.gx !== undefined && s.gy !== undefined) {
        const { x, y, gx, gy } = s;
        const k = w.k;
        d.wash(d.round(gx, gy, sz.hound * 0.8, sz.hound * 0.25, 10).slice(), SHADOW, 0.24, true);
        d.push();
        d.move(x, y);
        d.turn(s.a);
        drawHound(
          d,
          0,
          0,
          sz.hound,
          beastPose({ face: 1, hurt: 1 - k * 0.5, flash: k < 0.1 }),
          b.build,
          7700 + Math.round(b.start * 10),
        );
        d.pop();
        // Ink thrown along the blow.
        for (let q = 0; q < 6; q++)
          d.dot(
            x - (q + 1) * 9 * (w.from === "rope" ? -1 : 1),
            y - q * 5 + hash(q, b.start, 871) * 8,
            3 - q * 0.35,
          );
        if (w.from === "rope" && k < 0.7)
          drawNumber(
            d,
            x + 38,
            y - 36 - k * 30,
            41,
            NUMBER.kill,
            false,
            1 - clamp((k - 0.5) / 0.2),
          );
      }
    }
    // The fore gun's shot off rope 3 at 42.7: a burst at its muzzle and the shot's track.
    if (t > 42.6 && t < 43.1) {
      const aim = gunAim(t)[0];
      const [gx0, gy0] = P(6.85, 0.15, H + 0.18);
      const mx = gx0 + Math.cos(aim) * 1.25 * T;
      const my = gy0 + Math.sin(aim) * BACK * 1.25 * T - 0.12 * T;
      drawBurst(d, mx, my, t - 42.7, size * 0.6, 7800);
      for (let k = 1; k < 5; k++) {
        const a = 1.5 * T + k * 0.5 * T;
        d.line(
          gx0 + Math.cos(aim) * a,
          gy0 + Math.sin(aim) * BACK * a - 0.12 * T,
          gx0 + Math.cos(aim) * (a + 0.28 * T),
          gy0 + Math.sin(aim) * BACK * (a + 0.28 * T) - 0.12 * T,
          FORM,
          7810 + k,
        );
      }
    }
    // Arrows down rope 1 from the one shooting at the rail.
    {
      const p = PLANS[STATION.crane] as Plan;
      const rope = ropes[0];
      if (rope && t >= p.window[0]) {
        const k = ((((t - p.at) / p.period) % 1) + 1) % 1;
        if (k > 0.8) {
          const fly = (k - 0.8) / 0.2;
          const [x, y, a] = along(rope.pts, 1 - fly * 0.55);
          drawShaft(
            d,
            x,
            y - 10,
            6,
            -Math.cos(a),
            -Math.sin(a),
            (crowd[STATION.crane] as Look).cloak,
            false,
            7900,
            [size * 0.5, size * 1.5],
          );
        }
      }
    }
    drawRig(d, t, size);
    // The fight's strokes, over everything that stands.
    d.push();
    for (const s of fight.strokes)
      drawSwing(d, s.x, s.y, s.r, s.angle, s.sweep, t - s.at, s.rgb, s.seed, STROKE_WET);
    d.pop();
    // Anyone a stroke, a boarder, the mast or the nest lies over, its head or over a third of it,
    // again on top as an outline in its cloak colour (docs/art.md, section 4).
    const cover = coverAt(t, fight.strokes);
    const lying = new Map(placesAt(t).map((p) => [p.look.id, p.lie]));
    for (const a of drawn.aboard) {
      if (a.nest || a.outlined) continue;
      const lie = lying.get(a.look.id) ?? 0;
      const by = cover({ look: a.look, x: a.x, y: a.y, size: a.size, lie }, a.sort);
      if (Object.values(by).every((u) => !u.head && u.share <= 1 / 3)) continue;
      const ink = d.ink;
      d.ink = shade(a.look.cloak, 0.25);
      drawCitizen(d, a.look, { ...a.pose, outline: true }, a.x, a.y, a.size, detailFor(a.size));
      d.ink = ink;
    }
    if (fight.big)
      drawNumber(
        d,
        fight.big.x,
        fight.big.y,
        fight.big.value,
        fight.big.size,
        false,
        1 - clamp((t - fight.big.at - 0.5) / 0.2),
      );
    for (const n of fight.numbers)
      drawNumber(d, n.x, n.y, n.value, n.size, false, 1 - clamp((t - n.at - 0.5) / 0.2));
    drawCorners(d, corners(t));
    if (fight.column) d.line(...fight.column.leader, HAIR, 5);
    drawPlacedTags(
      d,
      fight.placed,
      1,
      ringsAt(t).flatMap((b) => b.box),
    );
    drawFrameRule(d);
  };

  return {
    duration: RAID_SECONDS,
    draw,
    probe(t: number): Probe & { extra: Record<string, unknown> } {
      const c = city(t);
      const places = placesAt(t);
      const ropes = ropesAt(t);
      const feet = LEGS.map((leg) => {
        const f = footAt(leg, c.gait, 1, 0);
        return {
          x: Math.round(c.ox + f.x * c.T),
          y: Math.round(c.oy + f.y * BACK * c.T - f.lift * UP * c.T),
          planted: f.planted < 90,
        };
      });
      const [lx, ly] = lanternAt(c);
      const box = rigBox(t);
      let onDeck = 0;
      let onRopes = 0;
      for (const b of BOARDERS) {
        const w = boarderAt(b, t);
        if (!w) continue;
        if (w.at === "rope") onRopes++;
        else if (w.at === "rail" || w.at === "deck") onDeck++;
      }
      return {
        out: 0,
        aboard: 15,
        monsters: rigCrewCount() + onDeck + onRopes,
        citizens: places.map((p) => ({
          key: p.look.id,
          x: p.x,
          y: p.y,
          size: p.size,
          outside: false,
          box: placeBox(p),
        })),
        get tags() {
          return placedAt(t);
        },
        extra: {
          tile: Math.round(c.T * 10) / 10,
          lantern: [Math.round(lx), Math.round(ly)],
          hull: [Math.round(c.ox - 7.5 * c.T), Math.round(c.ox + 7.6 * c.T)],
          feet,
          rig: box.map(Math.round),
          cars: carBoxes(t).map((b) => b.map(Math.round)),
          towers: WAGONS.map((_, i) => armTip(t, i).map(Math.round)),
          ropes: ropes.map((r) => [
            Math.round(r.pts[0] as number),
            Math.round(r.pts[1] as number),
            Math.round(r.pts[r.pts.length - 2] as number),
            Math.round(r.pts[r.pts.length - 1] as number),
          ]),
          tagsShown: placedAt(t).filter((q) => q.alpha > 0.5).length,
          // Whose tags are drawn at all, as the names test counts them.
          named: placedAt(t)
            .filter((q) => tagSeen(q) > 0)
            .map((q) => q.name),
          boarders: { deck: onDeck, ropes: onRopes, rig: rigCrewCount() },
          // The rig's crew on each wagon, stern first, in the order of `cars`.
          beds: bedCrew(t),
          // Where each boarder on the deck or at the rail stands, the wrecker among them.
          foes: foesAt(t).map((f) => ({ box: f.box.map(Math.round), brute: f.brute })),
        },
      };
    },
    /** For the tests: the fight as drawn at `t`, and what lies over each citizen aboard. */
    fight(t: number) {
      const f = fightAt(t);
      const cover = coverAt(t, f.strokes);
      const crew = crowdTiles(t);
      return {
        ...f,
        foes: foesAt(t),
        /** The ringed boarders' boxes, grown by the ring: for cover and for the tags' halos. */
        rings: ringsAt(t),
        /** The blows whose marks are up: who struck, when, and the foe. */
        blows: blowsAt(t).map((b) => ({ who: b.who, at: b.at, foe: b.foe })),
        crew: placesAt(t).map((p, i) => {
          const st = (crew[i] as Crew).station;
          const sort = st.z > 0 ? 0.3 : st.y;
          return { place: p, sort, nest: st.z > 0, cover: cover(p, sort) };
        }),
        lantern: lanternAt(city(t)),
      };
    },
  };
}

/** How many of the rig's crew are aboard it. */
export const rigCrewCount = (): number =>
  WAGONS.reduce((n, _, i) => n + wagonHands(i, 0).length, 0);

/**
 * The rig's crew wagon by wagon, stern first: how many stand on the bed (the sideboard and the
 * captain's step count as the bed), how many are on the tower's ladder, and how many of each kind.
 */
export const bedCrew = (
  t: number,
): { bed: number; ladder: number; hound: number; brute: number; elite: number }[] =>
  WAGONS.map((_, i) => {
    const out = { bed: 0, ladder: 0, hound: 0, brute: 0, elite: 0 };
    for (const h of wagonHands(i, t)) {
      if (h.ladder !== undefined) out.ladder++;
      else out.bed++;
      out[h.kind]++;
    }
    return out;
  });

/** Each car's box on screen (x0, y0, x1, y1): the three wagons with their towers, then the head with its horns. */
export function carBoxes(t: number, rig = rigProj(t)): number[][] {
  const { P, car, T } = rig;
  const out: number[][] = [];
  for (const w of WAGONS) {
    const C = car(w);
    const pts = [
      C(w.x - BED_HALF, -BED_W - 0.2, 0),
      C(w.x + BED_HALF, BED_W + 0.2, 0),
      C(w.x + TOWER.x, TOWER.y, TOWER.z),
      C(w.x - BED_HALF, -BED_W - 0.2, (2 * WHEEL_R) / UP),
    ];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    out.push([
      Math.min(...xs) - 12,
      Math.min(...ys) - 12,
      Math.max(...xs) + 12 + 0.6 * T,
      Math.max(...ys),
    ]);
  }
  const head = [
    P(HEAD.x0, -HEAD.w - 0.2, 0),
    P(HEAD.x1 + 1.1, HEAD.w + 0.2, 0),
    P(HEAD.mid, 0, SHELL.top + 1.3),
  ];
  const xs = head.map((p) => p[0]);
  const ys = head.map((p) => p[1]);
  out.push([Math.min(...xs), Math.min(...ys) - 2 * T, Math.max(...xs) + 1.6 * T, Math.max(...ys)]);
  return out;
}

/** The lookdev rig's drawing at a live position, with only the crew still waiting to cross. */
export function liveRig(
  t: number,
  view: ReturnType<typeof raidView>,
  place: [number, number],
  waiting: readonly { count: number; captain: boolean }[],
) {
  const rig = rigProj(t, view, place);
  const travel = t * WALK_SPEED + place[0];
  return {
    boxes: carBoxes(t, rig),
    arm: (wagon: number) => armTip(t, wagon, rig),
    ground(d: Draw) {
      drawRigGround(d, t, rig, travel, true);
      for (const [i, wagon] of WAGONS.entries())
        for (const [wheel, dx] of [-1.5, 1.5].entries()) {
          const [x, y] = rig.car(wagon)(wagon.x + dx, BED_W + 0.2, 0);
          puffs(d, x, y, t, rig.T, 6830 + i * 7 + wheel);
        }
    },
    draw(d: Draw, citizen: number) {
      drawRig(
        d,
        t,
        citizen,
        rig,
        travel,
        (i) => {
          const load = waiting[i];
          if (!load) return [];
          const w = WAGONS[i] as Wagon;
          const hands = wagonHands(i, t).filter((hand) => hand.kind === "hound");
          // Leave plate between the groups, with three or four approaching the ladder from each side.
          const slots = [
            [-1.55, 0.55],
            [1.36, 0.51],
            [-1.32, 0.94],
            [1.59, 0.97],
            [-1.15, 1.32],
            [1.75, 1.33],
            [-1.03, 0.38],
            [1.18, 1.55],
            [-0.25, -0.25],
            [0.5, 1.75],
          ] as const;
          const crew = hands.slice(0, Math.min(14, load.count));
          for (const [j, hand] of crew.entries()) {
            const slot = slots[j];
            if (slot) {
              hand.x = w.x + slot[0];
              hand.y = slot[1];
              hand.face = slot[0] < 0 ? 1 : -1;
            }
          }
          if (load.captain)
            crew.push({
              x: w.x - 0.5,
              y: 1.1,
              z: FLOOR + 0.5,
              face: -1,
              kind: "elite",
              build: 0,
              head: 1,
              seed: 5650 + i,
            });
          return crew;
        },
        false,
      );
    },
  };
}

/** The whole rig's box on screen. */
export function rigBox(t: number): number[] {
  const boxes = carBoxes(t);
  return [
    Math.min(...boxes.map((b) => b[0] as number)),
    Math.min(...boxes.map((b) => b[1] as number)),
    Math.max(...boxes.map((b) => b[2] as number)),
    Math.max(...boxes.map((b) => b[3] as number)),
  ];
}

/** The city's feet on screen at `t`. */
export function cityFeet(t: number): { x: number; y: number }[] {
  const v = raidView(t);
  return LEGS.map((leg) => {
    const f = footAt(leg, t / GAIT_SECONDS, 1, 0);
    return { x: v.ox + f.x * v.T, y: v.oy + f.y * BACK * v.T - f.lift * UP * v.T };
  });
}

/** The city at `t` for the tests: where it stands and how it rides. */
export const raidCity = (t: number) => {
  const v = raidView(t);
  return { ox: v.ox, oy: v.oy, T: v.T, t, gait: t / GAIT_SECONDS, walk: 1, settle: 0 };
};
