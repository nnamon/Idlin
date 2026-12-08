// Drawing a landing (docs/art.md, sections 3, 4, 9, 10 and 11): the map, the
// city standing in it, citizens out in every direction, monsters in their
// pockets, what is in the air, numbers and markers, the black at the rim,
// the four corners and the name tags. A siege adds its shield and the horde
// pressed on it through `Stage.siege`. The scenes in expeditions.ts and
// siege.ts say what happens; this draws any moment of it.

import {
  beastPose,
  drawBrute,
  drawElite,
  drawHound,
  drawSwarm,
  inHorde,
  type Mite,
  restingMonsterLook,
  restOf,
  ringOf,
  type WakeState,
  wakeState,
} from "./beasts.ts";
import { drawBundle, type Fill, fillOf, type Haul, NO_HAUL } from "./citizen-sheet.ts";
import { crewPlaces, type Place, placeBox, tagAnchor } from "./deck.ts";
import { CONTOUR, type Draw, FORM, HAIR, HEAVY, INK, PAPER } from "./draw.ts";
import {
  type CitizenNow,
  type Feed,
  firstFrom,
  type MonsterNow,
  type RestingLook,
} from "./feed.ts";
import { HAT_TOP, type Look, type Pose, pose } from "./figure.ts";
import {
  ACID,
  ACT,
  ADD,
  ALERT,
  type Blow,
  type BodyAt,
  BRUTE,
  ELITE,
  type Fray,
  type Hit,
  HOUND,
  type Kill,
  type Marker,
  MITE,
  REROLL,
  SALVAGE,
  type Shot,
} from "./fray.ts";
import {
  BURST_HOLD,
  drawBurn,
  drawBurst,
  drawDust,
  drawMarker,
  drawNumber,
  drawPot,
  drawShaft,
  drawSlam,
  drawSpills,
  drawStone,
  drawSwing,
  drawTelegraph,
  drawUnmade,
  flagHeight,
  flagOpening,
  flagWidth,
  numberBox,
  onTwos,
  SPILL_DRY,
  SPILL_GONE,
  type Spill,
} from "./fx.ts";
import { clamp, easeOutBack, hash, lerp, mix } from "./geom.ts";
import { faceHeap, type HeapPlace, type HeapRow, heapPlaces } from "./heap.ts";
import {
  drawGround,
  drawShadows,
  type Landing,
  type Pocket,
  type Standing,
  standingItems,
  type View,
} from "./land.ts";
import {
  drawLiveCitizen,
  drawRaisedSack,
  figureBootSpan,
  figureHead,
  figureInkBounds,
  groundFigure,
  type LiveFigure,
  raisedAt,
  raisedPackStrap,
} from "./live-citizen.ts";
import { BRUTE_TALL, bruteShapes, drawMonster, HOUND_TALL, houndShapes } from "./monster-sheet.ts";
import {
  BUNCH_SIDES,
  Bunches,
  cityFootprint,
  columnClear,
  columnNear,
  columnRows,
  columnSpot,
  columnTarget,
  crewSides,
  GroundNameTurns,
  makeColumn,
  type NameBox,
  type NameColumn,
  nameBox,
  stepColumn,
} from "./name-columns.ts";
import type { Probe } from "./scenes.ts";
import {
  Boxes,
  band,
  type Corners,
  citizenFor,
  cornerBoxes,
  drawBlack,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  FRAME,
  figureBox,
  HALO,
  haloFor,
  inside,
  LiveTags,
  NUMBER,
  type PlacedTag,
  type Station,
  TAG_QUIET,
  type TagAsk,
  TagTimeline,
  type TagTrack,
  type TagWant,
  tagBox,
  tagSeen,
  tagSize,
  tagsQuiet,
  UP,
} from "./stage.ts";
import { measure } from "./surface.ts";
import {
  crewDrawings,
  drawTopCity,
  legCovers,
  mastLantern,
  nearLegShapes,
  type TopCity,
  winchMouth,
} from "./topcity.ts";
import { type Reveal, SHOWN } from "./vale.ts";

/** Sizes on a landing at its own scale, in frame pixels. */
export interface Sizes {
  citizen: number;
  mite: number;
  hound: number;
  brute: number;
  elite: number;
  stroke: number;
  rare: number;
  unique: number;
  /** A contact burst across, and a maul's ring or an elite's telegraph, wide and deep. */
  burst: number;
  ring: readonly [number, number];
  /** An arrow's shaft and streak. */
  arrow: readonly [number, number];
  /** A swing's stroke at its wet end. */
  wet: number;
}

export const MEDIUM_SIZES: Sizes = {
  citizen: 58,
  mite: 27,
  hound: 25,
  brute: 86,
  elite: 104,
  stroke: 90,
  rare: 90,
  unique: 150,
  burst: 40,
  ring: [120, 96],
  arrow: [26, 80],
  wet: 0,
};
export const LARGE_SIZES: Sizes = {
  citizen: 46,
  mite: 21,
  hound: 19.5,
  brute: 68,
  elite: 82,
  stroke: 70,
  rare: 70,
  unique: 115,
  burst: 40,
  ring: [92, 74],
  arrow: [26, 80],
  wet: 0,
};
/**
 * The mid city's landing at 23 px a tile (the art brief of 28 November on
 * #362, sections 2 and 3). Effects are sized against the 46 px citizen: a
 * stroke two and a half citizens long. A contact burst is a citizen and a
 * half across, so a blow carries at 640.
 */
export const MID_SIZES: Sizes = {
  citizen: 46,
  mite: 24,
  hound: 19.5,
  brute: 68,
  elite: 82,
  stroke: 115,
  rare: 69,
  unique: 115,
  burst: 69,
  ring: [115, 92],
  arrow: [23, 70],
  wet: 14,
};

export type Black = { kind: "edges"; alpha: number } | null;

/**
 * What a siege draws over a landing (docs/art.md, section 7, the shield):
 * `ground` after the ground and before anything that stands (lamplight, the
 * trodden ground, the black and the horde pressed on the shield's wall, the
 * foot); `items` the posts, sorted with everything else that stands;
 * `over` what lands on top (bursts on the wall, the break's drops).
 */
export interface Siege {
  ground(d: Draw, f: Frame, t: number): void;
  items(d: Draw, f: Frame, t: number): Standing[];
  over(d: Draw, f: Frame, t: number): void;
  /** Whether the map's own things at this place, in tiles, are hidden: under the black or on ground the horde has trodden. */
  covered(x: number, y: number, t: number): boolean;
  /** Whether the black covers this place: a drop there has gone under. */
  under(x: number, y: number, t: number): boolean;
  /** Whether a point on screen lies over the black, and not over the wall standing in front of it. */
  dark(f: Frame, px: number, py: number, t: number): boolean;
  /** What the capture records of a moment. */
  probe(t: number): Record<string, unknown>;
}

/**
 * A landing to draw: the map, who is on it and what happens there (the feed), and the scene's
 * camera, city, corners and the rest. Citizens are named by their id in the feed.
 */
export interface Stage {
  land: Landing;
  feed: Feed;
  /** The scripted fight behind the feed, for the tests; a live landing has none. */
  fray?: () => Fray;
  /**
   * A live landing: its tags are laid out once a drawn frame, carrying their places forward, and
   * its numbers forget hits past their life. A scripted one is a function of time, so that any
   * moment can be drawn in any order.
   */
  live?: boolean;
  seconds: number;
  sizes: Sizes;
  view(t: number): View;
  /** The city as it stands at `t`, less where it is drawn. */
  city(t: number): Omit<TopCity, "ox" | "oy" | "T" | "t">;
  /** How much of the map is inked yet, during the reveal. */
  reveal?(t: number): Reveal | null;
  black(t: number): Black;
  corners(t: number): Corners;
  /** Stains from before the scene starts. */
  stains?: Spill[];
  /** Names of uniques by their marker's seed. */
  uniques?: Record<number, string>;
  /** How strong the lettering on the map is: it fades out and in during the camera move. */
  lettering?(t: number): number;
  /** The deck tag mode during the camera move, then the wide column's five-second turn. */
  deckNames?(t: number): "deck" | "moving" | number;
  /** Whether the city is still parked, for the crew names' resting ink. */
  parked?(t: number): boolean;
  /** Who gets a tag first when there are too many, by id. */
  firstTags?(t: number): number[];
  /** A pennant on a citizen's bundle, by id. */
  pennants?: Record<number, number>;
  /** How much each citizen carries, by id. */
  hauls?: Record<number, number>;
  /** Routes drawn as a march: a citizen, from when, and the path. */
  routes?: { who: number; from: number; to: number; path: [number, number][] }[];
  /** Remaining simulation route, in landing tiles, for a called walker. */
  route?(who: number): readonly [number, number][];
  /** Those aboard (by look id) who shoot from the rail or a gun post: always named. */
  shooters?(t: number): number[];
  /** Citizens out (by id) whose tags are called at `t`: 24 px, with a ring at their feet. */
  called?(t: number): number[];
  /** A citizen's height in pixels at `t`, where the scene sets it from its own camera. */
  size?(t: number): number;
  /** The monsters are the horde's: drawn in its black. */
  horde?: boolean;
  /**
   * Swarms at rest are laid in heaps (`heapUp`): for a world whose swarms rest a tile apart, as
   * the sim's do. The look target's scenes place their swarms as heaps already.
   */
  heaps?: boolean;
  /** The shield and the horde on it, for a siege. */
  siege?: Siege;
  /** Pennants that go up during the scene: a citizen's id, from when, and its rarity. */
  pennantsFrom?: { who: number; at: number; rarity: number }[];
  /** How far a citizen out (by id) is lifted off the ground at `t`, in tiles: one hauled up on a line. */
  lift?(id: number, t: number): number;
  /** Add this offset to world tiles to place a rope's ground end on this map. */
  winchOrigin?: { readonly x: number; readonly y: number };
  /** A drop that has been taken by `t`, by its marker's seed: its pole is down. */
  taken?(seed: number, t: number): boolean;
  /** The ground, drawn in place of the land's own: for a landing laid out as a country (country.ts). */
  ground?(d: Draw, v: View): void;
  /** The city's px a tile as a share of the view's: under 1 draws it smaller against the map. */
  cityScale?: number;
  /** More for the probe to report, for the capture's counts. */
  extra?(t: number): Record<string, unknown>;
}

export interface Frame {
  v: View;
  sx: (x: number) => number;
  sy: (y: number) => number;
  /** Citizen size at this camera. */
  size: number;
  scale: number;
}

export const frameOf = (s: Stage, t: number): Frame => {
  const v = s.view(t);
  const scale = v.T / s.land.T;
  // Closer than the landing, by the camera (docs/art.md, section 5), by whole parts as it moves.
  const size =
    s.size?.(t) ??
    (scale > 1 ? Math.max(s.sizes.citizen, citizenFor(v.T)) : s.sizes.citizen * scale);
  return { v, sx: (x) => v.ox + x * v.T, sy: (y) => v.oy + y * v.T, size, scale };
};

/** The existing work motion, sampled by the sheet's arm rig. */
function groundWork(c: CitizenNow, t: number): Pose | undefined {
  if (c.body.act !== ACT.work) return undefined;
  const face = c.body.face || 1;
  if (c.chest)
    return pose({
      face,
      crouch: 0.7,
      lean: 0.45,
      arm: 1.3 + Math.sin(t * 5) * 0.2,
      arm2: 1.0,
      tool: "none",
    });
  const beat = (t * 1.3 + c.look.id * 0.37) % 1;
  const up = beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3;
  return pose({
    face,
    lean: 0.1 + (1 - up) * 0.3,
    arm: lerp(0.9, 2.9, up),
    arm2: 0.8,
    grip: lerp(0.5, -0.2, up),
    tool: "hammer",
    crouch: (1 - up) * 0.2,
  });
}

/**
 * What a citizen out carries home at `t`: from the feed's bag where it has one (a live landing),
 * else from the scene's hauls (0 to 1) and pennants. A citizen down or thrown shows no bundle.
 */
export function haulOf(s: Stage, c: CitizenNow, t: number): Haul {
  const b = c.body;
  if (b.act === ACT.down || b.act === ACT.thrown) return NO_HAUL;
  if (c.bag)
    return {
      fill: fillOf(c.bag.slots),
      pennants: c.bag.pennants,
      ...(c.bag.ore ? { ore: true } : {}),
    };
  const share = s.hauls?.[c.id] ?? 0;
  const pen =
    s.pennants?.[c.id] ?? s.pennantsFrom?.find((q) => q.who === c.id && q.at <= t)?.rarity;
  const fill: Fill = share <= 0.02 ? 0 : share >= 0.99 ? 2 : 1;
  if (fill === 0 && pen === undefined) return NO_HAUL;
  return { fill, pennants: pen === undefined ? [] : [pen] };
}

/** Magic pegs are drawn at far size only while fewer than this many are in frame (slice.md, 3.4). */
export const MAGIC_IN_FRAME = 30;

/**
 * The markers drawn at `t`, as slice.md 3.4 filters them: rares, uniques, Adds and Acids always;
 * magic at far size only while fewer than MAGIC_IN_FRAME are in frame; salvage and Rerolls at
 * mid and near size only. A drop taken or gone under the black is not drawn.
 */
export function markersShown(s: Stage, f: Frame, t: number): Marker[] {
  const far = f.size < 54;
  const out: Marker[] = [];
  let magic = 0;
  const inFrame = (mk: Marker): boolean => {
    const x = f.sx(mk.x);
    const y = f.sy(mk.y);
    return x >= FRAME.x0 && x <= FRAME.x1 && y >= FRAME.y0 && y <= FRAME.y1;
  };
  for (const mk of s.feed.markers) {
    if (mk.t > t || s.taken?.(mk.seed, t) || s.siege?.under(mk.x, mk.y, t)) continue;
    if (far && (mk.rarity === SALVAGE || mk.rarity === REROLL)) continue;
    if (mk.rarity === 1 && inFrame(mk)) magic++;
    out.push(mk);
  }
  return far && magic >= MAGIC_IN_FRAME ? out.filter((mk) => mk.rarity !== 1) : out;
}

/** A marker's height in frame pixels, from the citizen's (docs/art.md, section 10). */
export function markerTall(s: Stage, f: Frame, rarity: number): number {
  const k = Math.min(1, f.scale);
  if (rarity === 3) return s.sizes.unique * k;
  if (rarity === 2) return s.sizes.rare * k;
  if (rarity === ADD || rarity === ACID) return s.sizes.rare * k;
  if (rarity === 1) return f.size * 0.5;
  return f.size * 0.2;
}

/**
 * A pole raised on a citizen drawn in pose `p` with its feet at (x, y) (docs/art.md, section 10,
 * Loot, rule 7): at the length it had in the ground, its flag trailing away from the way the
 * citizen faces.
 */
export function drawRaised(
  d: Draw,
  s: Stage,
  f: Frame,
  art: LiveFigure,
  x: number,
  y: number,
  raise: NonNullable<CitizenNow["raise"]>,
  t: number,
  flagStep = 0,
  poleX?: number,
): void {
  const [fx, fy] = raisedAt(art, x, y, f.size, raise.inHand);
  const tall = markerTall(s, f, raise.rarity);
  drawMarker(d, poleX ?? fx, fy, raise.rarity, tall, raise.age, t, raise.seed, raise.name, {
    flag: art.face === 1 ? -1 : 1,
    flagStep,
  });
}

const monsterPose = (b: BodyAt, t: number, j: number, leader = false) => {
  const since = b.since;
  const stride = (t * (b.act === ACT.chase ? 1.8 : 0.9) + j * 0.37) % 1;
  return beastPose({
    wake: b.wake,
    leader,
    face: b.face || 1,
    stride,
    speed: b.act === ACT.chase ? 1 : b.act === ACT.pace ? 0.35 : b.act === ACT.stalk ? 0.2 : 0,
    coil:
      b.act === ACT.coil
        ? clamp(since / 0.3) * 0.9
        : b.act === ACT.wind
          ? clamp(since / 0.5)
          : b.act === ACT.stalk
            ? 0.35
            : 0,
    lunge:
      b.act === ACT.lunge
        ? 0.9 * (1 - clamp((since - 0.15) / 0.3))
        : b.act === ACT.slam
          ? 1 - clamp(since / 0.6)
          : 0,
    hurt: b.act === ACT.hurt ? 1 - clamp(since / 0.35) : b.act === ACT.thrown ? 1 : 0,
    flash: (b.act === ACT.hurt || b.act === ACT.thrown) && since < 0.07,
    stretch: b.act === ACT.thrown ? 1.12 : 1,
    ink: b.ink,
    rest: b.act === ACT.sleep ? 1 : 0,
    head: b.act === ACT.gnaw || b.act === ACT.stalk ? -1 : b.act === ACT.idle ? 0.6 : 0,
  });
};

const RESTING_POSES = ["lying", "headUp", "stand"] as const;
const RESTING_BRUTES = RESTING_POSES.map((pose) => bruteShapes(pose));
const RESTING_ELITES = RESTING_POSES.map((pose) => bruteShapes(pose, { elite: true }));
const RESTING_HOUNDS = RESTING_POSES.map((pose) =>
  [false, true].map((leader) => [0, 1, 2].map((build) => houndShapes(pose, build, { leader }))),
);

function drawRestingMonster(d: Draw, size: number, plan: MonsterNow, look: RestingLook): void {
  const {
    kind,
    leader,
    id,
    body: { wake },
  } = plan;
  const { pose, face } = restingMonsterLook(look, wake, leader, plan.quarryFace);
  const key = RESTING_POSES.indexOf(pose);
  const shapes =
    kind === HOUND
      ? RESTING_HOUNDS[key]?.[Number(leader)]?.[look.build]
      : (kind === BRUTE ? RESTING_BRUTES : RESTING_ELITES)[key];
  if (shapes)
    drawMonster(
      d,
      shapes,
      0,
      0,
      size * d.zoom,
      kind === HOUND ? HOUND_TALL : BRUTE_TALL,
      face,
      id,
      pose,
      { wake },
    );
}

/** What a landing scene needs at a moment, without drawing: who is where, for tags, probes and tests. */
export interface Moment {
  f: Frame;
  /** Citizens out: their id, feet on screen, and the citizen. */
  out: {
    i: number;
    x: number;
    y: number;
    groundX: number;
    groundY: number;
    body: BodyAt;
    c: CitizenNow;
    art: LiveFigure;
    head: Mark["box"];
    figure: Mark["box"];
    tagY: number;
    flagStep: number;
    pole?: RaisedPole;
  }[];
  aboard: Place[];
  bundles: {
    bundle: NonNullable<Feed["bundles"]>[number];
    x: number;
    y: number;
    box: Mark["box"];
  }[];
  denLabels: { pocket: Pocket; x: number; y: number; box: Mark["box"] }[];
  labels: number[];
}

/** A number in frame. */
export interface ShownNumber {
  /** Its middle on screen. */
  x: number;
  y: number;
  value: number;
  size: number;
  crit: boolean;
  alpha: number;
  /** Where the blow was, in tiles. */
  tx: number;
  ty: number;
}

/** How long a number is up, and when it starts to go. */
const NUMBER_LIFE = 0.7;
const NUMBER_HOLD = 0.5;
/** How often what stands in a number's way is looked at over its life, in seconds. */
const NUMBER_GRID = 0.05;
/** At most this many numbers in frame. */
const NUMBERS_IN_FRAME = 24;
/**
 * A striker's number this old is rising and going, and gives way to the same striker's next one
 * where it holds the place that one wants: four ticks of the sim, or most of its hold.
 */
const GIVE_WAY = 0.39;
/** Numbers within this many tiles of each other are one fight's, of which one leads. */
const FIGHT = 4;

interface Laid {
  h: Hit;
  /** Set at 48 px: the largest blow in frame when it landed, one at a time. */
  top: boolean;
  /** Left out: a 20 px number with no free place within three citizens of its own. */
  out: boolean;
  /** When it is gone: at the end of its life, or sooner if it gave way to its striker's next. */
  until: number;
  /** Which way it rises on screen, its rise per tile of the camera, and how far on along that it was stepped, in px. */
  dir: [number, number];
  rise: number;
  step: number;
}

/** What a number keeps off at a moment: heads with their hats, figures, and boxes it never meets. */
interface KeepOff {
  heads: number[];
  figures: number[];
  hard: number[];
}

/** The same, in grids for asking quickly. */
interface Keep {
  f: Frame;
  heads: Boxes;
  figures: Boxes;
  hard: Boxes;
}

const meets = (b: readonly number[], list: readonly number[], pad = 0): boolean => {
  for (let k = 0; k < list.length; k += 4)
    if (
      (b[0] as number) - pad < (list[k + 2] as number) &&
      (b[2] as number) + pad > (list[k] as number) &&
      (b[1] as number) - pad < (list[k + 3] as number) &&
      (b[3] as number) + pad > (list[k + 1] as number)
    )
      return true;
  return false;
};

/** The share of box `f` that box `b` lies over. */
export const overShare = (b: readonly number[], f: readonly number[]): number =>
  overShareAt(b, f, 0);

/** The share of the box at `q` in a flat list that box `b` lies over. */
function overShareAt(b: readonly number[], list: readonly number[], q: number): number {
  const fx0 = list[q] as number;
  const fy0 = list[q + 1] as number;
  const fx1 = list[q + 2] as number;
  const fy1 = list[q + 3] as number;
  const w = Math.min(b[2] as number, fx1) - Math.max(b[0] as number, fx0);
  const h = Math.min(b[3] as number, fy1) - Math.max(b[1] as number, fy0);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / ((fx1 - fx0) * (fy1 - fy0));
}

/** A figure is measured for cover at this many points across and down (`shareUnder`). */
const FIGURE_COLS = 6;
const FIGURE_ROWS = 12;

/**
 * Whether box `b`, with the boxes in `laid` (the other numbers up at the same moment), lies over
 * more than a third of the figure at `q` in a flat list, by the points the cover check samples.
 * That check counts every number over a figure together, so this does too. False if `b` covers
 * none of those points: a number is not refused for cover it adds nothing to.
 */
export function overFigure(
  b: readonly number[],
  laid: readonly (readonly number[])[],
  list: readonly number[],
  q: number,
): boolean {
  if (overShareAt(b, list, q) === 0) return false;
  const fx0 = list[q] as number;
  const fy0 = list[q + 1] as number;
  const fx1 = list[q + 2] as number;
  const fy1 = list[q + 3] as number;
  const near = laid.filter((o) => overShareAt(o, list, q) > 0);
  const under = (o: readonly number[], x: number, y: number): boolean =>
    x >= (o[0] as number) &&
    x <= (o[2] as number) &&
    y >= (o[1] as number) &&
    y <= (o[3] as number);
  let mine = 0;
  let n = 0;
  for (let c = 0; c < FIGURE_COLS; c++) {
    const x = lerp(fx0, fx1, (c + 0.5) / FIGURE_COLS);
    for (let r = 0; r < FIGURE_ROWS; r++) {
      const y = lerp(fy0, fy1, (r + 0.5) / FIGURE_ROWS);
      if (under(b, x, y)) {
        mine++;
        n++;
      } else if (near.some((o) => under(o, x, y))) n++;
    }
  }
  return mine > 0 && n * 3 > FIGURE_COLS * FIGURE_ROWS;
}

/**
 * The numbers of a landing, each laid out once, when its blow lands (docs/art.md, section 10, and
 * the precedence on #371: a head, then its tag, then numbers, then bursts). A number starts over
 * what was struck and rises along the blow. Where that place lies over a head, more than a third
 * of a figure, a tag, a corner, a den's letters or another number at any moment of its life, it
 * steps on along the blow by half its own height, up to three citizens away. A 20 px number with
 * nowhere free is left out; a crit, a 24, the 48 and the number that leads its fight (the largest
 * up within four tiles when it lands) look further and in other directions. Where the place a
 * number wants is held by its striker's last number, already rising and going, that one gives way.
 * A number stays with its blow: within its reach of what was struck, and off the dens and loot
 * markers of every pocket but the one it was struck in. The 48
 * starts a citizen's height or more from its striker's hat, over the bodies the blow throws.
 * Laid out in the order the blows land, so on a scripted landing a number is a function of time
 * alone. On a live one the hits come as the feed has them, what is still to come is not known,
 * and hits past their life are forgotten.
 */
class NumberLayout {
  private readonly hits: Hit[] = [];
  private readonly laid: Laid[] = [];
  private readonly keeps = new Map<number, Keep>();
  private readonly s: Stage;
  private readonly keepAt: (t: number) => KeepOff;
  /** The time of the last hit taken from a live feed. */
  private taken = Number.NEGATIVE_INFINITY;
  constructor(s: Stage, keepAt: (t: number) => KeepOff) {
    this.s = s;
    this.keepAt = keepAt;
  }

  private static order = (a: Hit, b: Hit): number =>
    a.t - b.t || Number(b.crit) - Number(a.crit) || b.value - a.value;

  /** Takes the hits the feed has that this has not, in the order they are laid out. */
  private take(t: number): void {
    const feed = this.s.feed;
    if (feed.scripted) {
      if (this.taken > Number.NEGATIVE_INFINITY) return;
      this.hits.push(...feed.hits.filter((h) => h.value > 0).sort(NumberLayout.order));
      this.taken = Number.POSITIVE_INFINITY;
      return;
    }
    const fresh = feed.hits
      .slice(firstFrom(feed.hits, this.taken, (h) => h.t))
      .filter((h) => h.t > this.taken && h.value > 0)
      .sort(NumberLayout.order);
    if (fresh.length > 0) {
      this.hits.push(...fresh);
      this.taken = (fresh[fresh.length - 1] as Hit).t;
    }
    // Forget what has had its life, and what stood in its way.
    let gone = 0;
    while (gone < this.laid.length && t - (this.laid[gone] as Laid).h.t > NUMBER_LIFE * 2) gone++;
    if (gone > 0) {
      this.laid.splice(0, gone);
      this.hits.splice(0, gone);
    }
    const before = Math.floor((t - NUMBER_LIFE * 2) / NUMBER_GRID);
    for (const g of this.keeps.keys()) if (g < before) this.keeps.delete(g);
  }

  private keep(g: number): Keep {
    let k = this.keeps.get(g);
    if (!k) {
      const t = g * NUMBER_GRID;
      const off = this.keepAt(t);
      k = {
        f: frameOf(this.s, t),
        heads: Boxes.of(off.heads),
        figures: Boxes.of(off.figures),
        hard: Boxes.of(off.hard),
      };
      this.keeps.set(g, k);
    }
    return k;
  }

  /** Where a laid number's middle is at `t`, in a frame `f`, stepped `step` px along `dir`. */
  static at(L: Laid, f: Frame, t: number, dir = L.dir, step = L.step): [number, number] {
    const age = t - L.h.t;
    const along = (1 - (1 - clamp(age / NUMBER_HOLD)) ** 3) * 0.9 * f.v.T * L.rise + step;
    return [
      f.sx(L.h.ax) + dir[0] * along,
      f.sy(L.h.ay) - f.size * (L.h.lift + 0.6) + dir[1] * along,
    ];
  }

  private lay(h: Hit, index: number): Laid {
    // The 48 is the largest blow up at any moment of its life, the earlier of two the same: the
    // blows are scripted, so the ones still to come are known. So there is one at a time.
    let top = !h.crit && h.value >= 200;
    for (let k = 0; top && k < this.hits.length; k++) {
      const o = this.hits[k] as Hit;
      if (k === index || o.crit || Math.abs(o.t - h.t) >= NUMBER_LIFE) continue;
      if (o.value > h.value || (o.value === h.value && k < index)) top = false;
    }
    const laid = this.place(h, top);
    // A 48 with nowhere free is set at 24 instead.
    return laid.step >= 0 || !top ? laid : this.place(h, false);
  }

  /** Where a number goes; `step` is -1 if nowhere was free and it is not left out. */
  private place(h: Hit, top: boolean): Laid {
    const live = this.laid.filter((q) => !q.out && h.t < q.until);
    // The striker's last number, if it is already rising and going: it gives way to this one.
    let last: Laid | undefined;
    for (let k = this.laid.length - 1; k >= 0 && h.who >= 0 && !last; k--) {
      const q = this.laid[k] as Laid;
      if (q.h.who === h.who && !q.out && q.h.t < h.t) last = q;
    }
    const going = last && h.t < last.until && h.t - last.h.t >= GIVE_WAY ? last : undefined;
    const others = going ? live.filter((q) => q !== going) : live;
    // It leads its fight if nothing larger is up within four tiles: it is set at 24 px at least
    // when drawn, so it is placed as a 24 is, and looks further for a place.
    const leads = !others.some(
      (o) => o.h.value > h.value && Math.hypot(o.h.x - h.x, o.h.y - h.y) <= FIGHT,
    );
    // A 20 px number may be set at 24 to lead its fight later, so it keeps room for that.
    const size = h.crit ? NUMBER.crit : top ? NUMBER.top : NUMBER.kill;
    const vx = h.dx * 0.8;
    const vy = h.dy * 0.4 - 0.8;
    const rise = Math.hypot(vx, vy);
    const L: Laid = {
      h,
      top,
      out: false,
      until: h.t + NUMBER_LIFE,
      dir: [vx / rise, vy / rise],
      rise,
      step: 0,
    };
    const f0 = frameOf(this.s, h.t);
    const reach = 3 * f0.size;
    const unit = size / 2;
    const g0 = Math.ceil(h.t / NUMBER_GRID - 1e-6);
    const g1 = Math.floor((h.t + NUMBER_LIFE) / NUMBER_GRID - 1e-6);
    // The striker's hat at the blow, for the 48.
    let hat: [number, number] | null = null;
    const striker = top && h.who >= 0 ? this.s.feed.citizen(h.who, h.t) : undefined;
    if (striker) hat = [f0.sx(striker.body.x), f0.sy(striker.body.y) - f0.size * HAT_TOP];
    // What was struck, on screen.
    const struck: [number, number] = [f0.sx(h.ax), f0.sy(h.ay) - f0.size * h.lift];
    const away = (b: readonly number[], p: readonly [number, number]): number =>
      Math.hypot(
        Math.max((b[0] as number) - p[0], 0, p[0] - (b[2] as number)),
        Math.max((b[1] as number) - p[1], 0, p[1] - (b[3] as number)),
      );
    const theirs = this.elsewhere(h);
    const free = (dir: [number, number], step: number, far: number): boolean => {
      {
        // It stays within its reach of what was struck.
        const [x, y] = NumberLayout.at(L, f0, h.t + NUMBER_HOLD, dir, step);
        const b = numberBox(x, y, h.value, size, h.crit);
        if (away(b, struck) > far) return false;
        if (hat && away(b, hat) < f0.size) return false;
      }
      for (let g = g0; g <= g1; g++) {
        const k = this.keep(g);
        const t = g * NUMBER_GRID;
        const [x, y] = NumberLayout.at(L, k.f, t, dir, step);
        const box = numberBox(x, y, h.value, size, h.crit);
        if (
          box[0] < FRAME.x0 + 6 ||
          box[2] > FRAME.x1 - 6 ||
          box[1] < FRAME.y0 + 6 ||
          box[3] > FRAME.y1 - 6
        )
          return false;
        const [x0, y0, x1, y1] = box;
        if (k.heads.meets(x0, y0, x1, y1) || k.hard.meets(x0, y0, x1, y1)) return false;
        if (meets(box, theirs(k.f, t))) return false;
        const up: [number, number, number, number][] = [];
        for (const o of others) {
          if (t >= o.until || t < o.h.t) continue;
          const [ox, oy] = NumberLayout.at(o, k.f, t);
          const osize = o.h.crit ? NUMBER.crit : o.top ? NUMBER.top : NUMBER.kill;
          const ob = numberBox(ox, oy, o.h.value, osize, o.h.crit);
          if (meets(box, ob, 3)) return false;
          up.push(ob);
        }
        const figs = k.figures.all;
        if (k.figures.some(x0, y0, x1, y1, (q) => overFigure(box, up, figs, q))) return false;
      }
      return true;
    };
    const tryAlong = (dir: [number, number], far: number): number => {
      for (let step = 0; step <= far; step += unit) if (free(dir, step, far)) return step;
      return -1;
    };
    const found = ((): Laid => {
      const step = tryAlong(L.dir, reach);
      if (step >= 0) return { ...L, step };
      if (size === NUMBER.kill && !h.big && !leads) return { ...L, out: true };
      // Never left out: turned off the blow's line either way, near first, then further out.
      for (const far of [reach, reach * 2])
        for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
          const c = Math.cos(turn);
          const sn = Math.sin(turn);
          const dir: [number, number] = [
            L.dir[0] * c - L.dir[1] * sn,
            L.dir[0] * sn + L.dir[1] * c,
          ];
          const at = tryAlong(dir, far);
          if (at >= 0) return { ...L, dir, step: at };
        }
      if (top) return { ...L, step: -1 };
      // Nowhere free anywhere near: left out after all, rather than over a head or a tag.
      return { ...L, out: true };
    })();
    // The striker's last number gives way if this one is laid where it is.
    if (going && !found.out && found.step >= 0 && this.meetsLater(found, going)) going.until = h.t;
    return found;
  }

  /** Whether laid number `a` meets the earlier `b` at any moment both are up. */
  private meetsLater(a: Laid, b: Laid): boolean {
    const size = (q: Laid): number => (q.h.crit ? NUMBER.crit : q.top ? NUMBER.top : NUMBER.kill);
    const g0 = Math.ceil(a.h.t / NUMBER_GRID - 1e-6);
    const g1 = Math.floor((Math.min(a.until, b.until) - 1e-6) / NUMBER_GRID);
    for (let g = g0; g <= g1; g++) {
      const k = this.keep(g);
      const t = g * NUMBER_GRID;
      const [ax, ay] = NumberLayout.at(a, k.f, t);
      const [bx, by] = NumberLayout.at(b, k.f, t);
      const ab = numberBox(ax, ay, a.h.value, size(a), a.h.crit);
      if (meets(ab, numberBox(bx, by, b.h.value, size(b), b.h.crit), 3)) return true;
    }
    return false;
  }

  /**
   * The dens and loot markers of every pocket but the one hit `h` was struck in, as boxes on
   * screen at a moment: a number keeps off them so it is not read as another fight's.
   */
  private elsewhere(h: Hit): (f: Frame, t: number) => number[] {
    const pockets = this.s.land.pockets;
    const nearest = (x: number, y: number): number => {
      let best = -1;
      let d = Number.POSITIVE_INFINITY;
      for (const [k, p] of pockets.entries()) {
        const e = Math.hypot(p.x - x, p.y - y);
        if (e < d) {
          d = e;
          best = k;
        }
      }
      return best;
    };
    const home = nearest(h.ax, h.ay);
    const dens = pockets.filter((p, k) => k !== home && p.kind === "den");
    const markers = this.s.feed.markers.filter((mk) => nearest(mk.x, mk.y) !== home);
    return (f, t) => {
      const out: number[] = [];
      const T = f.v.T;
      for (const p of dens) {
        const x = f.sx(p.x);
        const y = f.sy(p.y);
        out.push(x - 2.5 * T, y - 2.2 * UP * T, x + 2.5 * T, y + 0.2 * T);
      }
      for (const mk of markers) {
        if (mk.t > t || this.s.taken?.(mk.seed, t)) continue;
        const tall =
          (mk.rarity === 3 ? this.s.sizes.unique : mk.rarity === 2 ? this.s.sizes.rare : 28) *
          Math.min(1, f.scale);
        const x = f.sx(mk.x);
        const y = f.sy(mk.y);
        out.push(x - 6, y - tall - (mk.rarity === 3 ? 44 : 4), x + 38, y + 4);
      }
      return out;
    };
  }

  /** The numbers in frame at `t`: at most 24, the smallest left out first and a crit never. */
  shown(t: number, labels: readonly number[]): ShownNumber[] {
    this.take(t);
    while (this.laid.length < this.hits.length) {
      const h = this.hits[this.laid.length] as Hit;
      if (h.t > t) break;
      this.laid.push(this.lay(h, this.laid.length));
    }
    const f = frameOf(this.s, t);
    const live = this.laid.filter((q) => !q.out && q.h.t <= t && t < q.until);
    live.sort((a, b) => Number(b.h.crit) - Number(a.h.crit) || b.h.value - a.h.value);
    const shown = live.slice(0, NUMBERS_IN_FRAME);
    // In each fight (blows within four tiles of each other) one number is set at 24 px at least,
    // so every fight with a number has one that leads: the largest first, then any number with no
    // such lead within four tiles of it.
    const leads = new Set<Laid>();
    for (const q of [...shown].sort((a, b) => b.h.value - a.h.value || a.h.t - b.h.t))
      if (![...leads].some((o) => Math.hypot(o.h.x - q.h.x, o.h.y - q.h.y) <= FIGHT)) leads.add(q);
    return shown.flatMap((q) => {
      const [x, y] = NumberLayout.at(q, f, t);
      const number = {
        x,
        y,
        value: q.h.value,
        size: q.h.crit
          ? NUMBER.crit
          : q.top
            ? NUMBER.top
            : q.h.big || leads.has(q)
              ? NUMBER.kill
              : NUMBER.blow,
        crit: q.h.crit,
        alpha: 1 - clamp((t - q.h.t - NUMBER_HOLD) / (NUMBER_LIFE - NUMBER_HOLD)),
        tx: q.h.x,
        ty: q.h.y,
      };
      const { value, size, crit } = number;
      const box = numberBox(x, y, value, size, crit);
      // The general number box is tight to the digits. For lettering, allow the
      // whole offset halo and the low end of the crit rule as well.
      box[3] = Math.max(box[3], y + size * 0.46 + haloFor(size), crit ? y + size * 0.32 + 8.5 : 0);
      return meets(box, labels) ? [] : [number];
    });
  }
}

type Ground = readonly [number, number];

const tileOf = (x: number, y: number): string => `${Math.floor(x)},${Math.floor(y)}`;

// The two steps of a low-discrepancy sequence, in unsigned 32-bit fractions. Nearby ids
// scatter across the tile, and a citizen's place doesn't depend on who else is there.
const footSlot = (id: number, step: number, start: number): number =>
  (((Math.imul(id, step) + start) >>> 0) / 0x100000000 - 0.5) * 0.94;
const footAcross = (id: number): number => footSlot(id, 3242174889, 0x80000000);
const footDepth = (id: number): number => footSlot(id, 2447445413, 0x64000000);
const edgeRoom = (x: number): number => Math.min(x - Math.floor(x), Math.ceil(x) - x);

function spreadFeet(citizens: readonly CitizenNow[]): Map<number, Ground> {
  const tiles = new Map<string, { c: CitizenNow; room: number }[]>();
  for (const c of citizens) {
    const { x, y, z, act } = c.body;
    if (act === ACT.aboard) continue;
    const room = Math.min(2 * Math.min(edgeRoom(x), edgeRoom(y)), clamp(1 - Math.abs(z)));
    const tile = tileOf(x, y);
    const group = tiles.get(tile);
    if (group) group.push({ c, room });
    else tiles.set(tile, [{ c, room }]);
  }
  const feet = new Map<number, Ground>();
  for (const group of tiles.values()) {
    if (group.length < 2) continue;
    let most = 0;
    let next = 0;
    for (const { room } of group) {
      if (room > most) [most, next] = [room, most];
      else next = Math.max(next, room);
    }
    for (const { c, room } of group) {
      const { x, y, z } = c.body;
      // A single taper gives both the moving foot and its neighbours up as it leaves.
      // Along a step the offset changes by less than the available room.
      const share = Math.min(room === most ? next : most, clamp(1 - Math.abs(z)));
      feet.set(c.id, [
        x + footAcross(c.id) * Math.min(share, 2 * edgeRoom(x)),
        y + footDepth(c.id) * Math.min(share, 2 * edgeRoom(y)),
      ]);
    }
  }
  return feet;
}

interface RaisedPole {
  x: number;
  y: number;
  anchorX: number;
  tall: number;
  foreground: boolean;
  strap?: ReturnType<typeof raisedPackStrap>;
}

type Flag = { owner: Moment["out"][number]; pole: RaisedPole; width: number; height: number };

/** Give close shafts room without moving the group sideways. Each foot is still tied to its anchor. */
function spaceShafts(flags: readonly Flag[]): void {
  const poles = flags.map(({ pole }) => pole).sort((a, b) => a.anchorX - b.anchorX);
  const gap = 4;
  const blocks: { first: number; count: number; sum: number }[] = [];
  poles.forEach((p, i) => {
    let block = { first: i, count: 1, sum: p.anchorX - i * gap };
    for (let prev = blocks.at(-1); prev; prev = blocks.at(-1)) {
      if (prev.sum / prev.count <= block.sum / block.count) break;
      blocks.pop();
      block = { first: prev.first, count: prev.count + block.count, sum: prev.sum + block.sum };
    }
    blocks.push(block);
  });
  for (const { first, count, sum } of blocks)
    for (const [index, pole] of poles.slice(first, first + count).entries())
      pole.x = sum / count + (first + index) * gap;
}

function layoutRaisedPoles(s: Stage, f: Frame, out: Moment["out"]): void {
  const groups: Flag[][] = [];
  for (const o of out) {
    const raise = o.c.raise;
    if (!raise) continue;
    const [anchorX, y] = raisedAt(o.art, o.x, o.y, f.size, raise.inHand);
    const tall = markerTall(s, f, raise.rarity);
    const foreground = out.some(
      (other) =>
        other !== o &&
        other.figure[0] < anchorX + 2 &&
        other.figure[2] > anchorX - 2 &&
        other.figure[1] < y &&
        other.figure[3] > y - 8,
    );
    const pole = { x: anchorX, y, anchorX, tall, foreground };
    o.pole = pole;
    if ((raise.rarity !== 2 && raise.rarity !== 3) || flagOpening(raise.age) === 0) continue;
    const width = flagWidth(raise.rarity);
    const height = flagHeight(raise.rarity);
    const group: Flag[] = [{ owner: o, pole, width, height }];
    // Group by the reach from the feet, including both ends of the hand-to-pack move.
    // Sorting the instantaneous cloth rectangles would change the group at the pose change.
    for (let i = groups.length - 1; i >= 0; i--) {
      const other = groups[i] as Flag[];
      if (
        other.some(
          (flag) =>
            Math.abs(o.x - flag.owner.x) < f.size * 0.65 + Math.max(width, flag.width) &&
            Math.abs(o.y - flag.owner.y) < f.size * 0.5 + Math.max(height, flag.height),
        )
      ) {
        group.push(...other);
        groups.splice(i, 1);
      }
    }
    groups.push(group);
  }
  const depth = (o: Moment["out"][number]): number => Math.floor(o.body.y) + footDepth(o.i);
  for (const flags of groups) {
    if (flags.length < 2) continue;
    flags.sort((a, b) => depth(a.owner) - depth(b.owner) || a.owner.i - b.owner.i);
    spaceShafts(flags);

    // Share the height the shafts have in this drawing. Capping individual steps after
    // laying out the cloth would pile up the last flags at the bottom.
    const spans = flags.map(({ pole, height }) => ({
      top: pole.y - pole.tall,
      end: pole.y - Math.min(pole.tall, height + 8),
    }));
    let gap = 10.4;
    for (const [i, { top }] of spans.entries())
      for (let j = i + 1; j < spans.length; j++) {
        const { end } = spans[j] as (typeof spans)[number];
        gap = Math.min(gap, (end - top) / (j - i));
      }
    gap = Math.max(0, gap);
    let last = -Infinity;
    flags.forEach(({ owner, pole }, i) => {
      const { top, end } = spans[i] as (typeof spans)[number];
      const placed = Math.min(end, Math.max(top, last + gap));
      owner.flagStep = placed - top;
      pole.foreground = true;
      last = placed;
    });
  }
  for (const o of out) {
    const { pole, c } = o;
    if (
      pole?.foreground &&
      c.raise &&
      !c.raise.inHand &&
      (c.raise.rarity === 2 || c.raise.rarity === 3)
    )
      pole.strap = raisedPackStrap(c.look, o.art, o.x, o.y, f.size);
  }
}

function raisedBoxes(out: Moment["out"], boxes: number[]): void {
  for (const o of out) {
    const pole = o.pole;
    const raise = o.c.raise;
    if (!pole || !raise) continue;
    const { x, y, tall, strap } = pole;
    const top = y - tall;
    boxes.push(x - 3, top - 3, x + 3, y + 3);
    if (strap) {
      const [nx, ny, fx, fy] = strap;
      boxes.push(
        Math.min(x, nx, fx) - 3,
        Math.min(y - 4, ny, fy) - 3,
        Math.max(x, nx, fx) + 3,
        Math.max(y - 4, ny, fy) + 3,
      );
    }
    const open = flagOpening(raise.age);
    if ((raise.rarity !== 2 && raise.rarity !== 3) || open === 0) continue;
    const tip = x - flagWidth(raise.rarity) * open * o.art.face;
    const cloth = top + o.flagStep;
    boxes.push(
      Math.min(x, tip) - 3,
      cloth - 3,
      Math.max(x, tip) + 3,
      cloth + flagHeight(raise.rarity) + 4,
    );
    if (raise.rarity === 3 && raise.name) {
      const w = measure("roman", 24, raise.name) + 20;
      boxes.push(x + 8 - w / 2, top - 42, x + 8 + w / 2, top - 10);
    }
  }
}

function bundlesAt(s: Stage, f: Frame, t: number): Moment["bundles"] {
  const tiles = new Map<string, NonNullable<Feed["bundles"]>[number][]>();
  for (const b of s.feed.bundles ?? []) {
    if (s.siege?.covered(b.x, b.y, t)) continue;
    const tile = tileOf(b.x, b.y);
    const others = tiles.get(tile);
    if (others) others.push(b);
    else tiles.set(tile, [b]);
  }
  return [...tiles.values()].flatMap((group) =>
    group
      .sort((a, b) => a.id - b.id)
      .map((bundle, i) => {
        const row = Math.floor(i / 3);
        const columns = Math.min(3, group.length - row * 3);
        const x = f.sx(bundle.x) + ((i % 3) - (columns - 1) / 2) * f.size * 0.92;
        const y = f.sy(bundle.y) + row * f.size * 0.86;
        const h = f.size * (bundle.haul.pennants.length ? 0.82 : 0.31);
        return { bundle, x, y, box: [x - f.size * 0.42, y - h, x + f.size * 0.32, y + 3] };
      }),
  );
}

export function momentOf(s: Stage, t: number): Moment {
  const f = frameOf(s, t);
  const city = {
    ...s.city(t),
    ox: f.sx(s.land.city.x),
    oy: f.sy(s.land.city.y),
    T: f.v.T * (s.cityScale ?? 1),
    t,
  };
  let mouth: [number, number] | undefined;
  const out: Moment["out"] = [];
  const citizens = s.feed.citizens(t);
  const byId = new Map(citizens.map((c) => [c.id, c]));
  const feet = spreadFeet(citizens);
  for (const c of citizens) {
    const b = c.body;
    if (b.act === ACT.aboard) continue;
    const z = b.z + (s.lift?.(c.id, t) ?? 0);
    let [groundX, groundY] = feet.get(c.id) ?? [b.x, b.y];
    let x = f.sx(groundX - (c.work?.kind === "seam" && c.work.dy ? 0.35 : 0));
    let y = f.sy(groundY) - z * UP * f.v.T;
    if (c.line && s.winchOrigin) {
      mouth ??= winchMouth(city);
      const fromX = c.line.x + s.winchOrigin.x + 0.5;
      const fromY = c.line.y + s.winchOrigin.y + 0.5;
      const done = c.line.done;
      groundX = lerp(fromX, s.land.city.x, done);
      groundY = lerp(fromY, s.land.city.y, done);
      x = lerp(f.sx(fromX), mouth[0], done);
      y = lerp(f.sy(fromY), mouth[1] + 0.12 * f.size, done);
    }
    let art = groundFigure(c, haulOf(s, c, t), groundWork(c, t));
    const casualty = c.aidTarget === undefined ? undefined : byId.get(c.aidTarget);
    if (casualty && !b.ramp) {
      const [tx, ty] = feet.get(casualty.id) ?? [casualty.body.x, casualty.body.y];
      const dx = x - f.sx(tx);
      const dy = y - f.sy(ty);
      // Leave the head and the planted knee clear when the helper kneels across the body.
      const side = Math.sign(dx) || casualty.body.face || 1;
      if (Math.abs(dy) < f.size * 0.65 && Math.abs(dx) < f.size * 0.68)
        x = f.sx(tx) + side * f.size * 0.68;
      art = { ...art, face: side < 0 ? 1 : -1 };
    }
    const head = figureHead(c.look, art, x, y, f.size);
    const tagY =
      c.rescue || c.line
        ? head[1]
        : figureHead(c.look, { ...art, drawing: "stand" }, x, y, f.size)[1];
    const figure =
      b.act === ACT.down
        ? ([x - f.size * 0.65, head[1] - 1, x + f.size * 0.65, y + 3] as Mark["box"])
        : figureBox(x, y, f.size, (y - Math.min(head[1], tagY)) / f.size);
    // Keep lettering clear of the whole swing in both pick poses.
    if (art.drawing === "workSeam") {
      figure[1] = Math.min(figure[1], y - f.size);
      if (art.face > 0) figure[2] = Math.max(figure[2], x + f.size * 0.72);
      else figure[0] = Math.min(figure[0], x - f.size * 0.72);
    }
    out.push({ i: c.id, x, y, groundX, groundY, body: b, c, art, head, figure, tagY, flagStep: 0 });
  }
  layoutRaisedPoles(s, f, out);
  const aboard = crewPlaces(city);
  const bundles = bundlesAt(s, f, t);
  const denLabels = denLabelsAt(s.land.pockets, f, bundles);
  return { f, out, aboard, bundles, denLabels, labels: denLabels.flatMap((label) => label.box) };
}

/** A den is lettered with its letter and level, `den A 28`, at 24 px under its mouth. */
const DEN_SIZE = 24;
const denLabel = (p: Pocket): string =>
  p.letter ? `den ${p.letter} ${p.level}` : `den ${p.level}`;

function denLabelsAt(
  pockets: readonly Pocket[],
  f: Frame,
  bundles: Moment["bundles"],
): Moment["denLabels"] {
  const sacks = bundles.map(({ box }) => box).sort((a, b) => a[1] - b[1]);
  return pockets.flatMap((pocket) => {
    if (pocket.kind !== "den") return [];
    const x = f.sx(pocket.x);
    let y = f.sy(pocket.y) + 22 + 14 * Math.min(1, f.scale);
    const half = measure("roman", DEN_SIZE, denLabel(pocket)) / 2 + HALO;
    // Leave the whole letter and its paper halo below any sack it would cover.
    const box: Mark["box"] = [x - half, y - DEN_SIZE - HALO, x + half, y + DEN_SIZE / 4 + HALO];
    for (const sack of sacks) {
      if (!meets(box, sack, HALO)) continue;
      const shift = sack[3] + HALO - box[1];
      y += shift;
      box[1] += shift;
      box[3] += shift;
    }
    return [{ pocket, x, y, box }];
  });
}

export interface LandingScene {
  duration: number;
  draw(d: Draw, t: number): void;
  probe(t: number): Probe & LandingProbe;
  /** The scripted fight behind it, and the map, for the tests. */
  fray(): Fray;
  land: Landing;
  /** For each citizen out in the frame drawn last: what was drawn over it, and whether it was outlined. */
  covers(): CitizenCover[];
  /** The boxes round the red rings in the frame drawn last, four numbers each, as the tags get them. */
  rings(): readonly number[];
  /** The monsters drawn in the frame drawn last, by id: singly, or in a swarm's drawing. */
  monstersDrawn(): readonly number[];
}

/** What lies over a citizen out, as the frame was drawn. */
export interface CitizenCover {
  i: number;
  /** Its head and hat, and its figure, on screen. */
  head: [number, number, number, number];
  figure: [number, number, number, number];
  /** Of what was drawn after it, by kind: whether any lies over its head, and the share of its figure under them. */
  over: Record<MarkKind, { head: boolean; share: number }>;
  /** Drawn again on top as an outline (docs/art.md, section 4). */
  outlined: boolean;
}

export type MarkKind = "body" | "burst" | "number" | "tag";

/** Order the walker against the mast's projected footing, and keep covered steps legible. */
export function rampLanternLayer(
  lantern: ReturnType<typeof mastLantern>,
  walker: Pick<Moment["out"][number], "x" | "y" | "head" | "figure">,
  size: number,
  bootSpan: () => ReturnType<typeof figureBootSpan>,
): "front" | "outline" | undefined {
  const { x, y, size: lampSize, footY, mast, glass, cap, base } = lantern;
  const [left, top, right, bottom] = walker.figure;
  const atLamp =
    left < x + lampSize + 2 &&
    right > x - lampSize - 2 &&
    top < y + lampSize + 2 &&
    bottom > y - lampSize * 1.5 - 2;
  const solids = [mast, glass, cap, base];
  const covered = legCovers(solids, walker.x, walker.y, size, walker.head, walker.figure);
  if (walker.y >= footY) return atLamp || covered ? "front" : undefined;
  if (covered) return "outline";
  const boots = atLamp ? bootSpan() : undefined;
  if (!boots) return undefined;
  const [bootLeft, bootTop, bootRight, bootBottom] = boots;
  // Keep the step readable across the mast. A boot brushing the lamp above it
  // leaves the exposed walker in colour.
  const crossesMast =
    bootLeft < mast[6] && bootRight > mast[0] && bootTop < footY && bootBottom > mast[3];
  return crossesMast ? "outline" : undefined;
}

/** Something drawn that may lie over a citizen: a box, or with `ellipse` the ellipse inside it. */
export interface Mark {
  kind: MarkKind;
  box: [number, number, number, number];
  ellipse: boolean;
}

/**
 * The share of a box, sampled on a grid, that the marks of one kind drawn from `from` on lie over,
 * and whether any lies over `head`. With `grid`, the marks of that kind by their boxes, only those
 * near are looked at.
 */
export function shareUnder(
  marks: readonly Mark[],
  from: number,
  kind: MarkKind,
  figure: readonly [number, number, number, number],
  head: readonly number[],
  grid?: { boxes: Boxes; marks: number[] },
): { head: boolean; share: number } {
  const near: Mark[] = [];
  const take = (k: number): void => {
    const m = marks[k] as Mark;
    if (k >= from && m.kind === kind && overShare(m.box, figure) > 0) near.push(m);
  };
  if (grid) {
    const seen = new Set<number>();
    grid.boxes.some(...figure, (at) => {
      const k = grid.marks[at / 4] as number;
      if (!seen.has(k)) {
        seen.add(k);
        take(k);
      }
      return false;
    });
    // The order marks were drawn in does not matter to what they cover.
  } else for (let k = from; k < marks.length; k++) take(k);
  if (near.length === 0) return { head: false, share: 0 };
  const inside = (m: Mark, x: number, y: number): boolean => {
    const [x0, y0, x1, y1] = m.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    if (!m.ellipse) return true;
    const rx = (x1 - x0) / 2;
    const ry = (y1 - y0) / 2;
    return ((x - x0 - rx) / rx) ** 2 + ((y - y0 - ry) / ry) ** 2 <= 1;
  };
  const sample = (b: readonly number[], cols: number, rows: number): number => {
    let n = 0;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const x = lerp(b[0] as number, b[2] as number, (c + 0.5) / cols);
        const y = lerp(b[1] as number, b[3] as number, (r + 0.5) / rows);
        if (near.some((m) => inside(m, x, y))) n++;
      }
    return n / (cols * rows);
  };
  return { head: sample(head, 4, 5) > 0, share: sample(figure, FIGURE_COLS, FIGURE_ROWS) };
}

/** A pack monster that leads its pack: its id, its item among those sorted by their feet, and its feet on screen. */
interface Sentinel {
  id: number;
  item: Standing;
  x: number;
  y: number;
}

/**
 * How far in front of the heap's middle its sentinel stands, in body lengths: just in front of
 * the middle tier, so the backs behind show above its own and the front tier comes over its feet.
 */
const SENTINEL_AT = 0.04;

/** Where a body lies in its swarm's heap: its place, the way it faces there, and whether it is in front of the sentinel. */
interface HeapSlot {
  x: number;
  y: number;
  face: number;
  front: boolean;
}

/**
 * A swarm's heap as last laid: by the rows it was laid from, each body's slot by its id, and the
 * heap's middle in tiles (so it holds where it is when the view moves). `stands` says whether the
 * swarm's sentinel stood in it.
 */
interface Heap {
  key: string;
  slots: Map<number, HeapSlot>;
  mx: number;
  my: number;
  stands: boolean;
}

/** Each swarm's heap, by its bodies' ids. */
const heaps = new Map<string, Heap>();

/** A swarm laid in its heap: the bodies to draw again over its sentinel's feet, and how much at rest it is drawn. */
export interface Heaped {
  /** The bodies in front of the sentinel, if it stands in the heap; each is drawn over it by how much at rest it is. */
  front: Mite[];
  /** Whether the sentinel stands in the heap, so the heap is drawn behind it. */
  stands: boolean;
  /** How much at rest the most rested body is, 0 to 1: how far the heap is the sentinel's ground. */
  rest: number;
}

/**
 * Lays a swarm's bodies at rest in its heap (the art brief on #491): each row of tiles the sim
 * has them in becomes a tier of the heap, and each body, `size` long on screen, is moved from
 * where the sim has it toward its place by how much at rest it is, never more than a tile
 * (`view.T` px, with tile (0, 0) at `view.ox`, `view.oy`). The tiers are laid round the swarm's
 * sentinel if it stands among the bodies, else round the bodies' middle. A leader among the
 * bodies is the sentinel and keeps its place.
 *
 * The heap is laid again only while every body is fully at rest, as they can walk at rest. While
 * any body is part way or fully up, the heap is kept as it was, middle and all, so as one body
 * wakes or settles the rest stay where they lie, and only that body's ease moves it.
 */
export function heapUp(
  mites: Mite[],
  size: number,
  view: { ox: number; oy: number; T: number },
  sentinel?: { x: number; y: number },
): Heaped {
  const tile = view.T;
  const order = mites.filter((m) => !m.leader);
  order.sort((a, b) => a.seed - b.seed);
  const id = order.map((m) => m.seed).join(",");
  let rest = 0;
  let still = true;
  for (const m of order) {
    const r = restOf(m.wake ?? 2);
    rest = Math.max(rest, r);
    if (r < 1) still = false;
  }
  if (rest === 0) {
    heaps.delete(id);
    return { front: [], stands: false, rest: 0 };
  }
  let heap = heaps.get(id);
  if (!heap || still) heap = layHeap(order, size, view, sentinel, heap);
  if (heaps.size > 512 && !heaps.has(id)) heaps.clear();
  heaps.set(id, heap);
  const cx = view.ox + heap.mx * tile;
  const cy = view.oy + heap.my * tile;
  const front: Mite[] = [];
  for (const m of order) {
    const p = heap.slots.get(m.seed) as HeapSlot;
    const r = restOf(m.wake ?? 2);
    if (r <= 0) continue;
    let dx = cx + p.x * size - m.x;
    let dy = cy + p.y * size - m.y;
    const far = Math.hypot(dx, dy);
    if (far > tile) {
      dx *= tile / far;
      dy *= tile / far;
    }
    m.x += dx * r;
    m.y += dy * r;
    m.heaped = true;
    // It faces the heap's way while it is in the heap at all, and its own once fully up.
    m.face = p.face;
    if (heap.stands && p.front) front.push(m);
  }
  return { front, stands: heap.stands, rest };
}

/**
 * Lays the heap from where the bodies are now, keeping `last`'s slots if the rows are the same.
 * The rows are the tiles the sim has them in, back to front and each left to right.
 */
function layHeap(
  order: readonly Mite[],
  size: number,
  view: { ox: number; oy: number; T: number },
  sentinel: { x: number; y: number } | undefined,
  last: Heap | undefined,
): Heap {
  const tile = view.T;
  let cx = 0;
  let cy = 0;
  for (const m of order) {
    cx += m.x / order.length;
    cy += m.y / order.length;
  }
  const stands =
    sentinel !== undefined && Math.hypot(sentinel.x - cx, sentinel.y - cy) < tile * 1.5;
  if (stands) {
    cx = sentinel.x;
    cy = sentinel.y - SENTINEL_AT * size;
  }
  const row = (m: Mite): number => Math.round((m.y - cy) / tile);
  const rowed = [...order].sort((a, b) => row(a) - row(b) || a.x - b.x || a.seed - b.seed);
  const rows: HeapRow[] = [];
  let key = stands ? "s|" : "|";
  for (let i = 0; i < rowed.length; ) {
    const r = row(rowed[i] as Mite);
    const ids: number[] = [];
    let x = 0;
    for (; i < rowed.length && row(rowed[i] as Mite) === r; i++) {
      ids.push((rowed[i] as Mite).seed);
      x += (rowed[i] as Mite).x;
    }
    x = (x / ids.length - cx) / size;
    rows.push({ ids, x });
    key += `${ids.join(",")}@${x.toFixed(2)}|`;
  }
  const mx = (cx - view.ox) / tile;
  const my = (cy - view.oy) / tile;
  if (last && last.key === key) return { ...last, mx, my };
  const places = heapPlaces(rows);
  const faces = faceHeap(
    places,
    rowed.map((m) => m.build ?? 0),
    rowed.map((m) => m.seed),
  );
  const slots = new Map<number, HeapSlot>();
  for (const [k, m] of rowed.entries()) {
    const p = places[k] as HeapPlace;
    slots.set(m.seed, { x: p.x, y: p.y, face: faces[k] as number, front: p.y > SENTINEL_AT });
  }
  return { key, slots, mx, my, stands };
}

/**
 * A monster's body for the cover test, as the ellipse it mostly fills: a mite `size` long, a
 * hound `size` at the shoulder, a brute or an elite `size` tall, with its feet at (x, y).
 */
export const bodyBox = (kind: number, x: number, y: number, size: number): Mark["box"] =>
  kind === MITE
    ? [x - size * 0.6, y - size * 0.95, x + size * 0.6, y]
    : kind === HOUND
      ? [x - size * 0.95, y - size * 1.25, x + size * 0.95, y]
      : kind === BRUTE
        ? [x - size * 0.5, y - size * 1.1, x + size * 0.5, y]
        : [x - size * 0.8, y - size * 1.05, x + size * 0.8, y];

/**
 * A monster's box for the cover test: its body's box grown by the weight of the ring `wake` gives
 * it, since the ring is part of the body (docs/art.md, section 4). At rest, alert or in the horde's
 * tone it has no ring, and `box` itself comes back.
 */
export const coverBox = (box: Mark["box"], wake: number, horde: boolean): Mark["box"] => {
  const w = horde ? 0 : ringOf(wake).weight;
  return w === 0 ? box : [box[0] - w, box[1] - w, box[2] + w, box[3] + w];
};

/** What the tests ask of a landing at a moment. */
export interface LandingProbe {
  /** Monsters alive, on screen; and how many of them are awake. */
  monsterPoints: number[];
  awake: number;
  /** The same monsters by the state they are drawn in, and each one: where, what kind, which state. */
  wake: Record<WakeState, number>;
  monsterWake: [number, number, string, WakeState][];
  /** Pockets on screen, and where the hull's middle is. */
  pocketPoints: number[];
  hull: [number, number];
  /** What a siege says of the moment: its shield and the horde on it. */
  extra?: Record<string, unknown>;
  /** Shots in the air, and bodies thrown into it. */
  shots: number;
  airborne: number;
  /** The numbers in frame: where on screen, how big, and where the blow was on the map. */
  numbers: Pick<ShownNumber, "x" | "y" | "size" | "tx" | "ty" | "value" | "crit">[];
  denLabels: readonly number[];
  routes: { who: number; end: readonly [number, number] }[];
}

/** Each kind of monster by name, for the probe. */
const KIND_NAMES: Record<number, string> = {
  [MITE]: "mite",
  [HOUND]: "hound",
  [BRUTE]: "brute",
  [ELITE]: "elite",
};

/** The acts in which a citizen is fighting, whatever is near it. */
const FIGHTING = new Set<number>([ACT.swing, ACT.shoot, ACT.hurt, ACT.thrown]);

/**
 * Which tags are at full ink at `t` (docs/art.md, section 11). With 20 citizens or fewer out, all
 * of them. With more, a citizen's while it is in a fight (swinging, shooting, hurt or thrown, or
 * within four tiles of an awake monster), within two tiles of a drop still on the ground, or named
 * in the log; a called tag is loud wherever it is.
 */
export function loudness(
  s: Stage,
  t: number,
  m: Moment,
  log: string | null,
): { quiet: boolean; log: string | null; out: (o: Moment["out"][number]) => boolean } {
  if (!tagsQuiet(m.out.length)) return { quiet: false, log, out: () => true };
  // Awake monsters by the four-tile cell they are in.
  const cells = new Map<number, [number, number][]>();
  const cell = (x: number, y: number): number => Math.floor(x / 4) * 1000 + Math.floor(y / 4);
  for (const mo of s.feed.monsters(t)) {
    const b = mo.body;
    if (b.wake < 1.5 || b.ink <= 0) continue;
    const k = cell(b.x, b.y);
    const list = cells.get(k);
    if (list) list.push([b.x, b.y]);
    else cells.set(k, [[b.x, b.y]]);
  }
  const drops = s.feed.markers.filter((q) => q.t <= t && !(s.taken?.(q.seed, t) ?? false));
  const near = (x: number, y: number): boolean => {
    for (let gx = Math.floor(x / 4) - 1; gx <= Math.floor(x / 4) + 1; gx++)
      for (let gy = Math.floor(y / 4) - 1; gy <= Math.floor(y / 4) + 1; gy++)
        for (const [mx, my] of cells.get(gx * 1000 + gy) ?? [])
          if (Math.hypot(mx - x, my - y) <= 4) return true;
    return false;
  };
  return {
    quiet: true,
    log,
    out: (o) =>
      FIGHTING.has(o.body.act) ||
      o.c.look.name === log ||
      o.c.raise !== undefined ||
      near(o.body.x, o.body.y) ||
      drops.some((q) => Math.hypot(q.x - o.body.x, q.y - o.body.y) <= 2),
  };
}

export function landingScene(s: Stage): LandingScene {
  const deckMode = (t: number, f: Frame) => {
    const mode = s.deckNames?.(t);
    return typeof mode === "number" && f.scale > 1.6 ? "deck" : mode;
  };
  const bunches = new Bunches();
  let bunchPlaces = new Map<number, ReturnType<typeof stepColumn>["place"]>();
  let priorGrouped = new Set<number>();
  const groundTurns = new GroundNameTurns();
  const inkUntil = new Map<number, number>();
  const scriptedColumns = new Map<number, NameColumn[]>();
  let liveColumns: NameColumn[] = [];
  const columnsAt = (t: number): NameColumn[] =>
    s.live ? liveColumns : (scriptedColumns.get(Math.floor(t * 60 + 1e-6)) ?? []);
  const routesAt = (t: number) =>
    (s.called?.(t) ?? []).flatMap((who) => {
      const walker = s.feed.citizen(who, t);
      if (!walker || (walker.body.act !== ACT.walk && walker.body.act !== ACT.run)) return [];
      const path = s.route
        ? s.route(who)
        : (s.routes?.find((r) => r.who === who && t >= r.from && t < r.to)?.path ?? []);
      if (path.length === 0) return [];
      return [{ walker, path }];
    });
  // Start with the crew on the near side, whose heads are drawn in front.
  // Keep those turns as the crew moves about.
  const columnOrder = new Map<number, number>();
  let crewPlace: NonNullable<ReturnType<typeof crewSides>>["place"] | undefined;
  const cityAt = (t: number, f: Frame) => ({
    ...s.city(t),
    ox: f.sx(s.land.city.x),
    oy: f.sy(s.land.city.y),
    T: f.v.T * (s.cityScale ?? 1),
    t,
  });
  const aboardColumn = (m: Moment, t: number, obstacles: Boxes, called: ReadonlySet<number>) => {
    const turn = deckMode(t, m.f);
    if (typeof turn !== "number" || m.aboard.length === 0) {
      crewPlace = undefined;
      return null;
    }
    const shooters = new Set(s.shooters?.(t) ?? []);
    const log = s.corners(t).log?.who;
    const ordered = [...m.aboard].sort(
      (a, b) => (b.deckY ?? b.y) - (a.deckY ?? a.y) || a.x - b.x || a.look.id - b.look.id,
    );
    for (const { look } of ordered)
      if (!columnOrder.has(look.id)) columnOrder.set(look.id, columnOrder.size);
    ordered.sort((a, b) => (columnOrder.get(a.look.id) ?? 0) - (columnOrder.get(b.look.id) ?? 0));
    const priority = (a: Place): boolean =>
      called.has(a.look.id) || shooters.has(a.look.id) || a.look.name === log;
    const first = ordered
      .filter(priority)
      .sort((a, b) => Number(called.has(b.look.id)) - Number(called.has(a.look.id)));
    const rest = ordered.filter((a) => !priority(a));
    const group = (turn % Math.max(1, Math.ceil(rest.length / 4))) * 4;
    const named = [...first, ...rest.slice(group, group + 4)];
    const outCalls = m.out.length > 40 ? m.out.filter((o) => called.has(o.i)).length : 0;
    const rows = columnRows(
      named.slice(0, 24 - outCalls).map((a): PlacedTag => {
        const call = called.has(a.look.id);
        const size = tagSize(call);
        const head = a.head ?? placeBox(a);
        return {
          key: 1000 + a.look.id,
          name: a.look.name,
          rgb: a.look.cloak,
          x: (head[0] + head[2]) / 2,
          y: (head[1] + head[3]) / 2,
          cx: 0,
          base: 0,
          w: measure("roman", size, a.look.name),
          size,
          alpha: 1,
          ink: 1,
          called: call,
          feet: null,
          column: true,
        };
      }),
    );
    const crew = crewSides(cityAt(t, m.f), rows, obstacles, crewPlace);
    if (crew) crewPlace = crew.place;
    return crew;
  };
  const keepOffMonsters = (f: Frame, t: number, obstacles: Boxes): void => {
    const reveal = s.reveal?.(t);
    const scales: Record<number, number> = {
      [MITE]: s.sizes.mite,
      [HOUND]: s.sizes.hound,
      [BRUTE]: s.sizes.brute,
      [ELITE]: s.sizes.elite,
    };
    for (const monster of s.feed.monsters(t)) {
      const b = monster.body;
      if (b.act === ACT.hidden || b.act === ACT.dead || s.siege?.covered(b.x, b.y, t)) continue;
      if (reveal && reveal.ink(b.x, b.y) <= 0.01) continue;
      const size =
        (scales[monster.kind] ?? s.sizes.elite) *
        f.scale *
        (monster.kind === HOUND && monster.leader ? 1.15 : 1) *
        (b.z > 0.02 ? 1.5 : 1);
      const [x0, y0, x1, y1] = coverBox(
        bodyBox(monster.kind, f.sx(b.x), f.sy(b.y) - b.z * UP * f.v.T, size),
        b.wake,
        s.horde === true,
      );
      // Leave room for the contour, the gap inside an alert ring and a resting head.
      const pad = monster.kind === MITE ? size / 2 + 4 : 6;
      obstacles.add(x0 - pad, y0 - pad, x1 + pad, y1 + pad);
    }
  };
  // What a moment asks of the tags.
  const ask = (t: number): TagAsk => {
    const m = momentOf(s, t);
    const out40 = m.out.length > 40;
    const corners = s.corners(t);
    const taken = cornerBoxes(corners);
    const called = new Set(s.called?.(t) ?? []);
    // No tag lies over a citizen, out or aboard, its own or another's.
    for (const o of m.out) taken.push(...o.figure);
    for (const a of m.aboard) taken.push(...placeBox(a));
    for (const { box } of m.bundles) taken.push(...box);
    const poles: number[] = [];
    raisedBoxes(m.out, poles);
    // A den's mound and mouth are never under a tag.
    for (const p of s.land.pockets)
      if (p.kind === "den") {
        const x = m.f.sx(p.x);
        const y = m.f.sy(p.y);
        const T = m.f.v.T;
        taken.push(x - 2.5 * T, y - 2.2 * UP * T, x + 2.5 * T, y + 0.2 * T);
      }
    taken.push(...m.labels);
    const uniqueSlip = (x: number, y: number, name: string): void => {
      if (!name) return;
      const half = measure("roman", 24, name) / 2 + 12;
      const top = y - markerTall(s, m.f, 3);
      taken.push(x + 8 - half, top - 44, x + 8 + half, top - 8);
    };
    for (const marker of s.feed.markers)
      if (marker.rarity === 3 && marker.t + 0.2 <= t && !s.taken?.(marker.seed, t))
        uniqueSlip(
          m.f.sx(marker.x),
          m.f.sy(marker.y),
          marker.name ?? s.uniques?.[marker.seed] ?? "",
        );
    const columns: NameColumn[] = [];
    const mode = deckMode(t, m.f);
    if (mode === "deck") columnOrder.clear();
    const groups = bunches.at(t, m.out);
    const clearance = new Boxes();
    if (m.out.length > 0 || (typeof mode === "number" && m.aboard.length > 0))
      keepOffMonsters(m.f, t, clearance);
    const ground = Boxes.of([...taken, ...poles, ...clearance.all]);
    const crew = aboardColumn(m, t, ground, called);
    if (m.out.length > 0) {
      const { footprint } = cityFootprint(cityAt(t, m.f));
      clearance.add(...footprint);
      ground.add(...footprint);
    }
    if (crew) {
      columns.push(crew);
      for (const tag of crew.tags) {
        const box = nameBox(tag);
        taken.push(...box);
        ground.add(...box);
      }
    }
    const wants: TagWant[] = [];
    const loud = loudness(s, t, m, corners.log?.who ?? null);
    const add = (
      key: number,
      anchor: ReturnType<typeof tagAnchor>,
      look: Look,
      call: boolean,
      isLoud: boolean,
      rank = 0,
      groundName = false,
      keepVisible = false,
    ): void => {
      wants.push({
        key,
        ...anchor,
        name: look.name,
        rgb: look.cloak,
        size: tagSize(call),
        called: call,
        loud: isLoud || call,
        rank,
        keepVisible,
        ...(groundName ? { clearance, fromColumn: priorGrouped.has(key) } : {}),
      });
    };
    for (const { bundle, x, y, box } of m.bundles) {
      add(
        -bundle.id,
        { x, y: box[1], feet: [x, y, m.f.size * 0.4] },
        bundle.look,
        false,
        true,
        -2,
        true,
        true,
      );
    }
    let order = m.out.map((o) => o.i);
    if (out40) {
      // More than forty out: at most 24 tags. Called ones, then the log, a pennant, a down, a
      // fight with something big; then whoever has gone longest without, changing every five seconds.
      const first = new Set(s.firstTags?.(t) ?? []);
      const turn = Math.floor((t + 2.5) / 5);
      const priority = (o: Moment["out"][number]): number =>
        called.has(o.i)
          ? 0
          : o.c.look.name === loud.log
            ? 1
            : o.c.raise || o.c.bag?.pennants.length
              ? 2
              : o.body.act === ACT.down
                ? 3
                : first.has(o.i)
                  ? 4
                  : 5;
      const selected = m.out
        .filter((o) => priority(o) < 5)
        .sort((a, b) => priority(a) - priority(b));
      const rest = m.out.filter((o) => priority(o) === 5).map((o) => o.i);
      const room = 24 - (crew?.tags.length ?? (mode === undefined ? 4 : 0));
      order = [
        ...selected.slice(0, room).map((o) => o.i),
        ...groundTurns.pick(turn, rest, room - selected.length),
      ];
    }
    const byId = new Map(m.out.map((o) => [o.i, o]));
    const eligible = new Set(order);
    const grouped = new Set<number>();
    const nextPlaces = new Map<number, ReturnType<typeof stepColumn>["place"]>();
    for (const i of order) {
      const o = byId.get(i);
      if (o && loud.out(o)) inkUntil.set(i, t + 2);
    }
    for (const [i, until] of inkUntil) if (until <= t) inkUntil.delete(i);
    for (const group of groups) {
      const people = group.flatMap((i) => {
        const o = byId.get(i);
        return o ? [o] : [];
      });
      if (people.length < 3) continue;
      const rows = columnRows(
        people
          .filter(({ i, c }) => eligible.has(i) && !called.has(i) && !c.rescue && !c.line)
          .map(
            ({ i, x, y, c }): PlacedTag => ({
              key: i,
              name: c.look.name,
              rgb: c.look.cloak,
              x,
              y,
              cx: 0,
              base: 0,
              w: measure("roman", tagSize(), c.look.name),
              size: tagSize(),
              alpha: 1,
              ink: inkUntil.has(i) ? 1 : TAG_QUIET,
              called: false,
              feet: null,
              column: true,
            }),
          ),
      );
      if (rows.length === 0) continue;
      const groupBox: NameBox = [
        Math.min(...people.map((o) => o.figure[0])),
        Math.min(...people.map((o) => o.figure[1])),
        Math.max(...people.map((o) => o.figure[2])),
        Math.max(...people.map((o) => o.figure[3])),
      ];
      const middle = [
        people.reduce((x, o) => x + o.x, 0) / people.length,
        people.reduce((y, o) => y + (o.figure[1] + o.figure[3]) / 2, 0) / people.length,
      ] as const;
      // Tie the held offset to a member's feet so a neighbour joining does not yank the column.
      const key = Math.min(...people.map((o) => o.i));
      const anchor = byId.get(key) as Moment["out"][number];
      const origin = [anchor.x, anchor.y] as const;
      const previous = bunchPlaces.get(key);
      const held = previous && columnTarget(origin, previous);
      const wanted =
        (held && columnNear(rows, ground, held)) ??
        columnSpot(rows, groupBox, ground, BUNCH_SIDES) ??
        columnSpot(rows, groupBox, ground, BUNCH_SIDES, undefined, true);
      if (!wanted) {
        if (previous) nextPlaces.set(key, previous);
        continue;
      }
      const { at, place } = stepColumn(t, wanted, origin, previous);
      nextPlaces.set(key, place);
      const column = makeColumn(rows, at, middle);
      if (!columnClear(column, ground)) continue;
      columns.push(column);
      for (const tag of column.tags) {
        const box = nameBox(tag);
        ground.add(...box);
        taken.push(...box);
        grouped.add(tag.key);
      }
    }
    bunchPlaces = nextPlaces;
    for (const i of order) {
      if (grouped.has(i)) continue;
      const o = byId.get(i) as Moment["out"][number];
      const following = o.c.rescue || o.c.line;
      add(
        i,
        {
          x: following ? (o.head[0] + o.head[2]) / 2 : o.x,
          y: o.tagY,
          feet: [o.x, o.y, m.f.size],
        },
        o.c.look,
        called.has(i),
        Boolean(following) || loud.out(o),
        following ? -3 : o.pole ? -1 : 0,
        true,
        Boolean(following),
      );
    }
    // Aboard on a landing: those shooting are named, and the rest take turns, four at a time.
    const shooters = new Set(s.shooters?.(t) ?? []);
    const turn = Math.floor(t / 5);
    const rest = m.aboard.filter((a) => !shooters.has(a.look.id));
    // Close on the deck, as in transit: every one named with forty aboard or fewer, and with more,
    // 24 at a time, moving on every five seconds.
    const count = m.aboard.length;
    const close = (k: number): number => (k + Math.floor((t + 2.5) / 5) * 47) % count;
    const named =
      mode === "deck" || m.f.scale > 1.6
        ? count > 40
          ? [
              ...m.aboard.filter((a) => called.has(a.look.id)),
              ...m.aboard.filter((a, k) => !called.has(a.look.id) && close(k) < 24),
            ].slice(0, 24)
          : m.aboard
        : [
            ...m.aboard.filter((a) => shooters.has(a.look.id)),
            ...rest.filter(
              (_, k) => rest.length <= 4 || Math.floor(k / 4) === turn % Math.ceil(rest.length / 4),
            ),
          ];
    if (
      (mode === undefined || mode === "deck") &&
      (count <= 40 || mode === "deck" || m.f.scale > 1.6)
    )
      for (const a of named)
        add(
          1000 + a.look.id,
          tagAnchor(a),
          a.look,
          called.has(a.look.id),
          loud.quiet === false || shooters.has(a.look.id) || a.look.name === loud.log,
        );
    if (s.live) liveColumns = columns;
    else scriptedColumns.set(Math.floor(t * 60 + 1e-6), columns);
    priorGrouped = grouped;
    return { wants, taken, must: !out40, homes: true, poles };
  };
  const tags: TagTrack = s.live ? new LiveTags(ask) : new TagTimeline(ask);

  // What a number keeps off at a moment: every head and hat, every figure out and aboard, the
  // tags as laid out then, the corners and the dens' letters.
  const numbers = new NumberLayout(s, (t) => {
    const m = momentOf(s, t);
    const heads: number[] = [];
    const figures: number[] = [];
    for (const o of m.out) {
      heads.push(...o.head);
      figures.push(...o.figure);
    }
    for (const a of m.aboard) {
      heads.push(...(a.head ?? placeBox(a)));
      figures.push(...placeBox(a));
    }
    const hard = [...cornerBoxes(s.corners(t)), ...m.labels];
    for (const tag of tags.get(t)) if (tagSeen(tag) > 0) hard.push(...nameBox(tag));
    for (const column of columnsAt(t)) for (const tag of column.tags) hard.push(...nameBox(tag));
    return { heads, figures, hard };
  });
  let drawn: () => CitizenCover[] = () => [];
  /** The boxes round the red rings drawn in the last frame, four numbers each. */
  const rings: number[] = [];
  /** The monsters drawn in the last frame, by id. */
  const drewMonsters: number[] = [];

  const draw = (d: Draw, t: number): void => {
    const feed = s.feed;
    drewMonsters.length = 0;
    tags.advance(t);
    const m = momentOf(s, t);
    const placed = tags.get(t);
    const columns = columnsAt(t);
    const onRope = new Set(m.out.filter((o) => o.c.line).map((o) => o.i));
    const { f } = m;
    const v = f.v;
    const r = s.reveal?.(t) ?? null;
    const shown = (x: number, y: number): number => (r ? r.ink(x, y) : 1);
    const lettering = s.lettering?.(t) ?? 1;
    const T = v.T;
    const strength = d.strength;

    // The ground is drawn once for a camera and kept, and drawn again only when the camera moves
    // or, during the reveal, every frame as the ink comes in.
    const groundKey = `${idOf(s.land)} ${idOf(r ?? SHOWN)} ${v.ox} ${v.oy} ${v.T} ${strength}`;
    // The layer starts clear, so what a scene drew before the landing (the reveal's land of the
    // march) still shows through it.
    d.surface.layer("ground", groundKey, () =>
      s.ground ? s.ground(d, v) : drawGround(d, s.land, v, r ?? undefined),
    );

    // Ink on the ground: stains from before, and what the fighting has spilt. Dry stains are kept
    // as a picture made again four times a second; what is still wet is drawn every frame. The wet
    // rims go under the dry stains and the wet fills over them, so stains that touch are still
    // one pool with one edge.
    const dryAt = Math.floor(t * 4) / 4;
    const dry = spillsAt(s, dryAt, dryAt, (age) => age >= SPILL_DRY);
    const wet = spillsAt(s, t, dryAt, (age) => age < SPILL_DRY);
    d.push();
    d.move(v.ox, v.oy);
    d.scale(T);
    drawSpills(d, wet, wet.length, 0, 1);
    d.pop();
    d.surface.layer(
      "stains",
      dry.length > 0 ? `${groundKey} ${dryAt}` : `${groundKey} none`,
      () => {
        d.push();
        d.move(v.ox, v.oy);
        d.scale(T);
        drawSpills(d, dry, dry.length, 0, 2);
        d.pop();
      },
    );
    d.push();
    d.move(v.ox, v.oy);
    d.scale(T);
    drawSpills(d, wet, wet.length, 1, 3);
    // Burns where firepots landed.
    for (const b of feed.burns) {
      if (b.t > t || t - b.t > 3) continue;
      d.push();
      d.move(b.x, b.y);
      d.scale(0.9, 0.72);
      drawBurn(d, 0, 0, t - b.t, Math.round(b.x * 13));
      d.pop();
    }
    d.pop();
    // Heavy blows coming: the telegraph fills a stroke at a time.
    // Sized against the citizen: an elite's telegraph and a maul's ring at the stage's ring size.
    const [ringW, ringH] = s.sizes.ring;
    for (const tg of feed.telegraphs) {
      if (t < tg.t0 || t > tg.t1 + 0.05) continue;
      drawTelegraph(
        d,
        f.sx(tg.x),
        f.sy(tg.y),
        ringW * (tg.w / 4) * f.scale,
        ringH * (tg.w / 4) * f.scale,
        (t - tg.t0) / (tg.t1 - tg.t0),
        Math.round(tg.x * 7),
      );
    }
    for (const sl of feed.slams)
      drawSlam(
        d,
        f.sx(sl.x),
        f.sy(sl.y),
        ringW * (sl.w / 3) * f.scale,
        ringH * (sl.h / 2.4) * f.scale,
        t - sl.t,
        Math.round(sl.x * 11),
      );
    drawShadows(d, s.land, v, r ?? undefined);

    // A siege lays its lamplight, the black and the horde on the shield before anything stands.
    // What the black covers on the map is not drawn.
    const black = s.black(t);
    s.siege?.ground(d, f, t);
    const covered = (x: number, y: number): boolean => s.siege?.covered(x, y, t) ?? false;

    // Routes drawn as a march. The dashes run under figures and standing features.
    const routes = routesAt(t);
    for (const { walker, path } of routes) {
      const { body } = walker;
      const pts = [[body.x, body.y], ...path];
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, ay] = pts[k] as [number, number];
        const [bx, by] = pts[k + 1] as [number, number];
        const len = Math.hypot(bx - ax, by - ay);
        for (let u = 0; u < len; u += 0.7) {
          const e = Math.min(len, u + 0.35);
          d.line(
            f.sx(ax + ((bx - ax) * u) / len),
            f.sy(ay + ((by - ay) * u) / len),
            f.sx(ax + ((bx - ax) * e) / len),
            f.sy(ay + ((by - ay) * e) / len),
            HAIR,
            k * 31 + Math.round(u * 10),
          );
        }
      }
    }

    // What is drawn from here on that may lie over a citizen, in the order it is drawn.
    const marks: Mark[] = [];
    // Bursts where blows land: on what was struck, and under the citizens of the fight, so a
    // citizen always lies over its own blow's burst (the precedence on #371: a head, its tag,
    // numbers, then bursts).
    const hits = feed.hits;
    for (let k = firstFrom(hits, t - BURST_HOLD, (h) => h.t); k < hits.length; k++) {
      const h = hits[k] as Hit;
      if (h.t > t) break;
      if (t - h.t > BURST_HOLD) continue;
      const across = s.sizes.burst * Math.min(1, f.scale);
      const x = f.sx(h.ax);
      const y = f.sy(h.ay) - f.size * h.lift;
      drawBurst(d, x, y, t - h.t, across, Math.round(h.t * 97));
      const r = across * 1.2;
      marks.push({ kind: "burst", box: [x - r, y - r, x + r, y + r], ellipse: true });
    }

    // Strokes of blows, under the bodies that made them.
    const lift = (f.size * 0.45) / T;
    d.push();
    d.move(v.ox, v.oy);
    d.scale(T);
    const blows = feed.blows;
    for (let k = firstFrom(blows, t - 0.42, (b) => b.contact); k < blows.length; k++) {
      const b = blows[k] as Blow;
      if (b.contact > t + 0.01) break;
      const age = t - b.contact;
      if (age > 0.42 || b.weapon !== "blade") continue;
      const look = feed.citizen(b.who, t)?.look;
      if (!look) continue;
      const radius = s.sizes.stroke / (2.0 * s.land.T);
      drawSwing(
        d,
        b.x,
        b.y - lift,
        radius,
        Math.atan2(b.dy, b.dx),
        2.0,
        age,
        look.cloak,
        b.who * 17 + Math.round(b.contact * 10),
        s.sizes.wet,
      );
    }
    d.pop();
    for (const th of feed.thrusts) {
      const age = t - th.t;
      if (age < 0 || age > 0.25) continue;
      const who = blows.find((b) => Math.abs(b.contact - th.t) < 1e-6 && b.weapon === "spear");
      const look = who ? (feed.citizen(who.who, t)?.look ?? null) : null;
      const held = onTwos(age);
      const x0 = f.sx(th.x0);
      const y0 = f.sy(th.y0) - f.size * 0.45;
      const x1 = f.sx(th.x1);
      const y1 = f.sy(th.y1) - f.size * 0.45;
      const nx = -(y1 - y0) / Math.hypot(x1 - x0, y1 - y0);
      const ny = (x1 - x0) / Math.hypot(x1 - x0, y1 - y0);
      d.strength = strength * (1 - held / 0.25);
      d.surface.poly(
        [
          x0 + nx * 2,
          y0 + ny * 2,
          x1 + nx * 6,
          y1 + ny * 6,
          x1 + (x1 - x0) * 0.04,
          y1 + (y1 - y0) * 0.04,
          x1 - nx * 6,
          y1 - ny * 6,
          x0 - nx * 2,
          y0 - ny * 2,
        ],
        5,
        mix(look?.cloak ?? INK, INK, 0.3),
        d.strength,
      );
      d.strength = strength;
    }

    // ---- Everything that stands, sorted by its feet.
    // What stands on the map does not move: each is drawn once for a camera and kept.
    const mapKey = [idOf(s.land), idOf(r ?? SHOWN), v.ox, v.oy, v.T, strength];
    const items = standingItems(d, s.land, v, r ?? undefined, (p) => {
      if (p.workSite !== undefined) return feed.worked?.[p.workSite] ?? 0;
      const ch = feed.chests.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < 2);
      return ch ? clamp((t - ch.at) / 0.4) : 0;
    })
      .map<Standing & { footing?: number; hullOrder?: number; citizenId?: number }>((it, k) => {
        const still = it.still;
        if (!still) return it;
        const draw = it.draw;
        return { ...it, draw: () => d.surface.keep(`stand ${k}`, [...mapKey, ...still()], draw) };
      })
      .filter((it) => !covered(it.x, it.y));
    if (s.siege) items.push(...s.siege.items(d, f, t));
    let hull: number[] = [];
    const city = cityAt(t, f);
    const lantern =
      s.live && !city.wide && city.rampSide < 0 && city.ramp > 0.98 ? mastLantern(city) : null;
    const deckHeads =
      lantern && m.out.some((o) => o.body.ramp)
        ? crewDrawings(city).flatMap(({ member, x, y, size, art }) =>
            art.aboard && member.station.z <= 0 ? [figureHead(member.look, art, x, y, size)] : [],
          )
        : [];
    const crossing: {
      box: ReturnType<typeof figureInkBounds>;
      deck: boolean;
      draw: (solids?: readonly number[][]) => void;
    }[] = [];
    const afterDeck = () => crossing.some((walker) => walker.deck);
    const hullDepth = s.land.city.y + 2.5 * (s.cityScale ?? 1);
    items.push({
      x: Number.NaN,
      y: hullDepth,
      draw: () => {
        const drawn = drawTopCity(d, {
          ...city,
          afterLantern: () => {
            if (!afterDeck()) for (const walker of crossing) walker.draw();
          },
        });
        hull = drawn.hull;
        if (afterDeck()) {
          // Deck heads (including their cover outlines) are down. The hull and legs still count as cover.
          const solids = [hull, ...nearLegShapes(city)];
          for (const walker of crossing) walker.draw(solids);
        }
      },
    });
    const behind: number[] = [];
    const rescues: Moment["out"] = [];
    // Where each citizen out comes in the marks, as it is drawn.
    const starts = new Map<number, number>();
    for (const o of m.out) {
      const plan = o.c;
      const rescuing = !plan.line && (plan.rescue || o.body.act === ACT.kneel);
      // Use the same simulated footing as the ramp's height reaches zero at touchdown.
      // The arms and pick cross the seam's visible edge even from the back of the outcrop.
      const work = plan.work;
      const seam =
        work?.kind === "seam" ? s.land.pockets.find((p) => p.workSite === work.site) : null;
      const ground = o.body.y - o.body.z * UP;
      const footing = s.live ? Math.max(ground, seam?.y ?? ground) : o.groundY;
      // The hull can cover the far ramp. The near ramp stays in front of it all the
      // way up to the deck, even where its projected footing is above the hull's sort row.
      const behindHull = o.body.ramp ? city.rampSide < 0 : o.groundY < hullDepth;
      const y = behindHull ? Math.min(footing, hullDepth) : Math.max(footing, hullDepth);
      let lampLayer: ReturnType<typeof rampLanternLayer>;
      let deck = false;
      let coverHead = o.head;
      if (lantern && behindHull && !plan.line) {
        // Measure cover in the passing pose so a swinging boot or bobbing head
        // cannot toggle it while the walker is at the same place by the mast.
        const walking = o.body.act === ACT.walk || o.body.act === ACT.run;
        const stance: LiveFigure = walking
          ? {
              ...o.art,
              drawing:
                o.art.drawing === "limpContact" || o.art.drawing === "limpPassing"
                  ? "limpPassing"
                  : "walkPassing",
            }
          : o.art;
        coverHead = walking ? figureHead(plan.look, stance, o.x, o.y, f.size) : o.head;
        lampLayer = rampLanternLayer(lantern, { ...o, head: coverHead }, f.size, () =>
          figureBootSpan(plan.look, stance, o.x, o.y, f.size),
        );
        if (o.body.ramp && deckHeads.length > 0) {
          // The heads can hide the first boot even when the coat is clear.
          const boots = figureBootSpan(plan.look, stance, o.x, o.y, f.size);
          deck = deckHeads.some(
            (head) => overShare(head, o.figure) > 0 || (boots && overShare(head, boots) > 0),
          );
        }
      }
      items.push({
        x: o.groundX,
        y,
        footing,
        hullOrder: y === hullDepth ? (behindHull ? -1 : 1) : 0,
        citizenId: o.i,
        draw: () => {
          starts.set(o.i, marks.length);
          const k = o.c.line ? 1 : shown(o.body.x, o.body.y);
          d.strength = strength * k;
          if (o.art.airborne && !plan.line) {
            // In the air above its shadow.
            d.fill(d.round(o.x + 4, f.sy(o.groundY) + 2, f.size * 0.3, f.size * 0.09, 8), INK, 0.3);
          }
          // Behind the figure and its sack: upright in the reaching hand, then on the pack.
          const raise = plan.raise;
          if (raise && !o.pole?.foreground) drawRaised(d, s, f, o.art, o.x, o.y, raise, t);
          if (!plan.line) {
            const paint = (cover = false) =>
              drawLiveCitizen(d, plan.look, o.art, o.x, o.y, f.size, cover);
            const box =
              behindHull && (deck || lampLayer || crossing.length > 0)
                ? figureInkBounds(plan.look, o.art, o.x, o.y, f.size)
                : undefined;
            // The items are already in footing order. Carry a nearer walker
            // through this pass if a deferred figure would paint across it.
            if (
              box &&
              (deck || lampLayer || crossing.some((walker) => overShare(walker.box, box) > 0))
            ) {
              if (deck || lampLayer === "outline") paint();
              crossing.push({
                box,
                deck,
                draw: (solids) => {
                  const cover =
                    lampLayer === "outline" ||
                    (solids !== undefined &&
                      legCovers(solids, o.x, o.y, f.size, coverHead, o.figure));
                  d.strength = strength * k;
                  d.registered(() => paint(cover), false);
                  d.strength = strength;
                },
              });
            } else if (rescuing) rescues.push(o);
            else paint();
          }
          d.strength = strength;
          if (behindHull && !deck) behind.push(o.i);
        },
      });
    }
    // Monsters: hounds, brutes and elites singly; each swarm as one drawing at its middle.
    const swarms = new Map<number, { mites: Mite[]; x: number; y: number; n: number }>();
    const sentinels = new Map<number, Sentinel>();
    /** The sentinels standing in a heap, by id, and how far the heap is their ground, 0 to 1. */
    const heaped = new Map<number, number>();
    // A monster's ring is part of its body for the cover test (docs/art.md, section 4), and the
    // boxes round the rings drawn are kept, so a tag over one can cover it.
    rings.length = 0;
    const ringedBox = (box: Mark["box"], wake: number): Mark["box"] => {
      const out = coverBox(box, wake, s.horde === true);
      if (out !== box) rings.push(...out);
      return out;
    };
    feed.monsters(t).forEach((plan) => {
      const j = plan.id;
      const b = plan.body;
      if (b.act === ACT.hidden) return;
      const sx = f.sx(b.x);
      const sy = f.sy(b.y);
      const dead = b.act === ACT.dead;
      if (plan.kind === MITE) {
        if (dead) return;
        let g = swarms.get(plan.group);
        if (!g) {
          g = { mites: [], x: 0, y: 0, n: 0 };
          swarms.set(plan.group, g);
        }
        g.mites.push({
          x: sx,
          y: sy,
          face: b.face || 1,
          phase: t * 3 + j * 0.37,
          stretch: 1 + (j % 3) * 0.05 + (b.act === ACT.thrown ? 0.2 : 0),
          flash: (b.act === ACT.hurt || b.act === ACT.thrown) && b.since < 0.08,
          seed: j,
          build: j % 3,
          z: b.z * UP * T,
          lunge: b.act === ACT.lunge ? 1 - clamp(b.since / 0.25) : 0,
          wake: b.wake,
          leader: plan.leader === true,
        });
        g.x += b.x;
        g.y += b.y;
        g.n++;
        return;
      }
      const size =
        (plan.kind === HOUND
          ? s.sizes.hound * (plan.leader ? 1.15 : 1)
          : plan.kind === BRUTE
            ? s.sizes.brute
            : s.sizes.elite) * f.scale;
      if (dead) {
        const dur = plan.kind === HOUND ? 0.5 : plan.kind === BRUTE ? 0.7 : 1.4;
        if (b.since > dur) return;
        items.push({
          x: b.x,
          y: b.y,
          draw: () => {
            d.push();
            d.move(sx, sy);
            d.scale(size);
            drawUnmade(
              d,
              0,
              0,
              plan.kind === HOUND ? 1.4 : 1.0,
              0.6,
              -0.2,
              clamp(b.since / dur),
              j,
            );
            d.pop();
          },
        });
        return;
      }
      const stand = {
        x: b.x,
        y: b.y,
        draw: () => {
          const k = shown(b.x, b.y);
          if (k <= 0.01) return;
          drewMonsters.push(j);
          const p = { ...monsterPose(b, t, j, plan.leader === true), heaped: heaped.get(j) ?? 0 };
          const rise = b.act === ACT.rise ? clamp(b.since / 0.6) : 1;
          d.strength = strength * clamp(k * 2) * (b.act === ACT.rise ? clamp(rise * 1.5) : 1);
          d.push();
          d.move(sx, sy - b.z * UP * T);
          d.scale(1, (r ? easeOutBack(clamp(k), 1.6) : 1) * rise);
          if (b.z > 0.02) d.turn(-0.4 * (b.face || 1));
          const body = (): void => {
            if (plan.restingLook && !s.horde && b.act === ACT.idle && b.wake <= ALERT)
              drawRestingMonster(d, size, plan, plan.restingLook);
            else if (plan.kind === HOUND) drawHound(d, 0, 0, size, p, plan.build, j * 11 + 3);
            else if (plan.kind === BRUTE) drawBrute(d, 0, 0, size, p, j * 11 + 3);
            else drawElite(d, 0, 0, size, p, j * 11 + 3);
          };
          if (s.horde) inHorde(body);
          else body();
          d.pop();
          d.strength = strength;
          marks.push({
            kind: "body",
            box: ringedBox(
              bodyBox(plan.kind, sx, sy - b.z * UP * T, size * (b.z > 0.02 ? 1.5 : 1)),
              b.wake,
            ),
            ellipse: true,
          });
        },
      };
      items.push(stand);
      // A pack monster leading its pack is a swarm's sentinel when its pack is a swarm.
      if (plan.kind === HOUND && plan.leader && b.z <= 0.02)
        sentinels.set(plan.group, { id: j, item: stand, x: sx, y: sy });
    });
    for (const [group, g] of swarms) {
      const sentinel = sentinels.get(group);
      const heap = s.heaps ? heapUp(g.mites, s.sizes.mite * f.scale, v, sentinel) : undefined;
      // A swarm is one drawing, sorted at its middle row; one with a citizen among it is sorted
      // at its rearmost body, so it never comes down over a citizen standing in it.
      let y = g.y / g.n;
      let x0 = Number.POSITIVE_INFINITY;
      let x1 = Number.NEGATIVE_INFINITY;
      let y0 = Number.POSITIVE_INFINITY;
      let y1 = Number.NEGATIVE_INFINITY;
      for (const mt of g.mites) {
        x0 = Math.min(x0, mt.x);
        x1 = Math.max(x1, mt.x);
        y0 = Math.min(y0, mt.y);
        y1 = Math.max(y1, mt.y);
      }
      const reach = f.size;
      if (m.out.some((o) => o.x > x0 - reach && o.x < x1 + reach && o.y > y0 && o.y < y1 + reach))
        y = (y0 - v.oy) / T - 0.01;
      // Revealed with its pack's post, or where it stands if the feed gives it none.
      const revealed = (): number => {
        const home = feed.home(group) ?? [g.x / g.n, g.y / g.n];
        return r ? shown(home[0], home[1]) : 1;
      };
      // A heap's sentinel stands in it: the heap is drawn just behind it, and the heap's front
      // tier again just in front of it, over its feet, each body as strongly as it is at rest, so
      // a body waking out of the heap comes from in front of the sentinel to behind it by degrees.
      if (sentinel && heap?.stands) {
        heaped.set(sentinel.id, heap.rest);
        y = Math.min(y, sentinel.item.y - 0.001);
        const front = [...heap.front].sort((a, b) => a.y - b.y);
        items.push({
          x: Number.NaN,
          y: sentinel.item.y + 0.001,
          draw: () => {
            const k = revealed();
            if (k <= 0.01) return;
            for (const mt of front) {
              d.strength = strength * clamp(k * 2) * restOf(mt.wake ?? 2);
              drawSwarm(d, [mt], 1, s.sizes.mite * f.scale, false);
            }
            d.strength = strength;
          },
        });
      }
      items.push({
        x: Number.NaN,
        y,
        draw: () => {
          const k = revealed();
          if (k <= 0.01) return;
          for (const mt of g.mites) drewMonsters.push(mt.seed);
          d.strength = strength * clamp(k * 2);
          const size = s.sizes.mite * f.scale;
          const body = (): void => drawSwarm(d, g.mites, g.mites.length, size);
          if (s.horde) inHorde(body);
          else body();
          d.strength = strength;
          // A body thrown into the air is drawn stretched and turned, so it covers more.
          for (const mt of g.mites) {
            const s = size * (mt.leader ? 1.3 : 1) * ((mt.z ?? 0) > 0 ? 2 : mt.stretch);
            marks.push({
              kind: "body",
              box: ringedBox(bodyBox(MITE, mt.x, mt.y - (mt.z ?? 0), s), mt.wake ?? 2),
              ellipse: true,
            });
          }
        },
      });
    }
    // Markers stand taller than a figure: what the stream draws of the ground's drops.
    for (const { bundle, x, y } of m.bundles) {
      items.push({
        x: bundle.x,
        y: bundle.y,
        draw: () => {
          drawBundle(d, bundle.look, bundle.haul, x + f.size * 0.12, y - f.size * 0.08, f.size, 1);
        },
      });
    }
    for (const mk of markersShown(s, f, t)) {
      items.push({
        x: mk.x,
        y: mk.y,
        draw: () =>
          drawMarker(
            d,
            f.sx(mk.x),
            f.sy(mk.y),
            mk.rarity,
            markerTall(s, f, mk.rarity),
            t - mk.t,
            t,
            mk.seed,
            mk.name ?? s.uniques?.[mk.seed] ?? "",
            undefined,
            mk.share,
          ),
      });
    }
    // Where a pole was pulled out of the ground this tick: its two dust ticks, for one drawing.
    for (const dt of feed.dusts ?? []) {
      if (t < dt.t || t >= dt.t + 0.1) continue;
      items.push({ x: dt.x, y: dt.y, draw: () => drawDust(d, f.sx(dt.x), f.sy(dt.y), dt.seed) });
    }
    items.sort(
      (a, b) =>
        a.y - b.y ||
        (a.hullOrder ?? 0) - (b.hullOrder ?? 0) ||
        (a.footing ?? a.y) - (b.footing ?? b.y) ||
        (a.citizenId ?? -1) - (b.citizenId ?? -1),
    );
    for (const item of items) {
      item.draw();
      for (const box of item.covers?.() ?? []) marks.push({ kind: "body", box, ellipse: false });
    }
    // Paint the pair over the fight, with the helper's planted knee in front of the coat.
    rescues.sort((a, b) => Number(a.body.act === ACT.kneel) - Number(b.body.act === ACT.kneel));
    for (const o of rescues) {
      starts.set(o.i, marks.length);
      const headX = (o.head[0] + o.head[2]) / 2;
      const headY = (o.head[1] + o.head[3]) / 2;
      const underHull =
        behind.includes(o.i) &&
        (inside(hull, headX, headY) || inside(hull, o.x, o.y - f.size * 0.4));
      if (underHull) continue;
      d.strength = strength * shown(o.body.x, o.body.y);
      drawLiveCitizen(d, o.c.look, o.art, o.x, o.y, f.size);
    }
    d.strength = strength;
    let mouth: [number, number] | undefined;
    for (const o of m.out) {
      if (!o.c.line) continue;
      mouth ??= winchMouth(cityAt(t, f));
      const [wx, wy] = mouth;
      const waist = o.y - 0.12 * f.size;
      const sag = Math.min(12, Math.hypot(o.x - wx, waist - wy) * 0.035);
      d.curve([wx, wy, (wx + o.x) / 2, (wy + waist) / 2 + sag, o.x, waist], CONTOUR, o.i);
      drawLiveCitizen(d, o.c.look, o.art, o.x, o.y, f.size);
    }

    // Anyone the hull covers, again on top as an outline in its cloak colour.
    if (hull.length > 0)
      for (const i of behind) {
        const o = m.out.find((q) => q.i === i) as Moment["out"][number];
        if (o.c.line) continue;
        const headX = (o.head[0] + o.head[2]) / 2;
        const headY = (o.head[1] + o.head[3]) / 2;
        if (!inside(hull, headX, headY) && !inside(hull, o.x, o.y - f.size * 0.4)) continue;
        drawLiveCitizen(d, o.c.look, o.art, o.x, o.y, f.size, true);
      }

    // ---- In the air: shots, and bursts where blows land.
    // No shot is in the air for anything like five seconds.
    const shots = feed.shots;
    for (let k = firstFrom(shots, t - 5, (q) => q.t0); k < shots.length; k++) {
      const sh = shots[k] as Shot;
      if (sh.t0 > t) break;
      if (sh.t1 <= t) continue;
      const u = (t - sh.t0) / (sh.t1 - sh.t0);
      const x = lerp(sh.x0, sh.x1, u);
      const y = lerp(sh.y0, sh.y1, u);
      const arc = sh.weapon === "bow" ? 0.6 : sh.weapon === "gun" ? 0.2 : 1.6;
      const z = sh.z0 * (1 - u) + Math.sin(u * Math.PI) * arc;
      const px = f.sx(x);
      const py = f.sy(y);
      const height = z * UP * T;
      const dx = (sh.x1 - sh.x0) * T;
      const dy = (sh.y1 - sh.y0) * T - Math.cos(u * Math.PI) * arc * UP * T * 0.5;
      if (sh.weapon === "bow" || sh.weapon === "gun")
        drawShaft(
          d,
          px,
          py,
          height,
          dx,
          dy,
          sh.rgb,
          sh.weapon === "gun",
          Math.round(sh.t0 * 100),
          s.sizes.arrow,
        );
      else if (sh.weapon === "sling") drawStone(d, px, py, height);
      else drawPot(d, px, py, height, dx, dy, t, Math.round(sh.t0 * 100));
    }
    s.siege?.over(d, f, t);

    // The end cross has to show even when the route ends behind a den or a fold.
    for (const { walker, path } of routes) {
      const [ex, ey] = path[path.length - 1] as [number, number];
      const x = f.sx(ex);
      const y = f.sy(ey);
      const ink = d.ink;
      d.ink = walker.look.cloak;
      d.line(x - 8, y - 6, x + 8, y + 6, CONTOUR, 77);
      d.line(x - 8, y + 6, x + 8, y - 6, CONTOUR, 78);
      d.ink = ink;
    }

    // ---- Numbers, laid out off heads, figures, tags and each other; over the black in paper.
    for (const n of numbers.shown(t, m.labels)) {
      const onBlack =
        (s.siege?.dark(f, n.x, n.y, t) ?? false) ||
        (black?.kind === "edges" &&
          black.alpha > 0.5 &&
          (n.x < FRAME.x0 + 52 ||
            n.x > FRAME.x1 - 52 ||
            n.y < FRAME.y0 + 52 ||
            n.y > FRAME.y1 - 52));
      drawNumber(d, n.x, n.y, n.value, n.size, n.crit, n.alpha, onBlack);
      marks.push({
        kind: "number",
        box: numberBox(n.x, n.y, n.value, n.size, n.crit),
        ellipse: false,
      });
    }

    // ---- Den labels, as the ink reaches them; lettering is never scaled.
    for (const { pocket: p, x, y } of m.denLabels) {
      if (covered(p.x, p.y)) continue;
      const a = lettering * clamp((shown(p.x, p.y) - 0.6) / 0.4);
      if (a <= 0.01) continue;
      d.text(denLabel(p), x, y, { size: DEN_SIZE, align: 0.5, halo: 1, reach: HALO, alpha: a });
    }

    // ---- Anyone a body in front covers, its head or over a third of it, again on top as an
    // outline in its cloak colour with its head in paper (docs/art.md, section 4).
    const outlined = new Set<number>();
    const bodies = { boxes: new Boxes(), marks: [] as number[] };
    marks.forEach((mk, k) => {
      if (mk.kind !== "body") return;
      bodies.boxes.add(...mk.box);
      bodies.marks.push(k);
    });
    for (const o of m.out) {
      const from = starts.get(o.i);
      if (from === undefined) continue;
      const under = shareUnder(marks, from, "body", o.figure, o.head, bodies);
      if (!under.head && under.share <= 1 / 3) continue;
      outlined.add(o.i);
      d.strength = strength * shown(o.body.x, o.body.y);
      drawLiveCitizen(d, o.c.look, o.art, o.x, o.y, f.size, true);
      d.strength = strength;
    }

    // Keep the cloth and its attachment over covering shoulders.
    const raised = m.out.flatMap((o) =>
      o.pole?.foreground && o.c.raise ? [{ ...o, pole: o.pole, raise: o.c.raise }] : [],
    );
    raised.sort(
      (a, b) => b.pole.y - b.pole.tall + b.flagStep - (a.pole.y - a.pole.tall + a.flagStep),
    );
    for (const o of raised) {
      const { x, y, tall } = o.pole;
      d.strength = strength * shown(o.body.x, o.body.y);
      const ink = d.ink;
      d.ink = d.ground;
      d.line(x, y - 17, x, y, HEAVY, o.raise.seed);
      d.ink = ink;
      drawRaised(d, s, f, o.art, o.x, o.y, o.raise, t, o.flagStep, x);
      // The narrow strip along the wood joins the cloth's lashing to the lower binding.
      if ((o.raise.rarity === 2 || o.raise.rarity === 3) && flagOpening(o.raise.age) > 0) {
        const cloth = y - tall + o.flagStep;
        d.ink = o.c.look.cloak;
        d.line(x + 0.5, cloth + 5, x + 0.5, y - 4, FORM, o.i);
        d.line(x - 2.5, cloth + 5, x + 2.5, cloth + 5, CONTOUR, o.i);
        d.ink = ink;
      }
    }
    // A lowered swallowtail can cover a neighbour's sack as well as its shaft.
    const packed = raised.filter((o) => o.pole.strap).sort((a, b) => a.groundY - b.groundY);
    for (const o of packed) {
      d.strength = strength * shown(o.body.x, o.body.y);
      drawRaisedSack(d, o.c.look, o.art, o.x, o.y, f.size);
    }
    for (const o of raised) {
      const { x, y, anchorX, strap } = o.pole;
      d.strength = strength * shown(o.body.x, o.body.y);
      const ink = d.ink;
      if (strap) {
        const binding = [x, y - 10, x, y - 4, ...strap];
        d.ink = d.ground;
        d.path(binding, HEAVY, o.i);
        d.ink = o.c.look.cloak;
        d.path(binding, CONTOUR, o.i);
      } else {
        d.ink = d.ground;
        d.line(x, y - 4, anchorX, y, HEAVY, o.i);
        d.ink = o.c.look.cloak;
        d.line(x, y - 4, anchorX, y, CONTOUR, o.i);
      }
      d.ink = ink;
    }
    d.strength = strength;

    // ---- The black at the rim.
    if (black?.kind === "edges") drawTheBlack(d, s, f, black, t);

    const corners = s.corners(t);
    drawCorners(d, corners);
    const crew = s.parked?.(t)
      ? new Map(m.aboard.map(({ look }) => [1000 + look.id, look.name]))
      : undefined;
    drawPlacedTags(d, placed, lettering, rings, crew, onRope);
    for (const column of columns) {
      const ink = column.tags.some((tag) => crew?.get(tag.key) === tag.name)
        ? TAG_QUIET
        : Math.max(...column.tags.map((tag) => tag.ink));
      d.line(...column.leader, HAIR, 5, lettering * ink);
      drawPlacedTags(d, column.tags, lettering, rings, crew);
    }
    for (const tag of [...placed, ...columns.flatMap((column) => column.tags)])
      if (tagSeen(tag) * (onRope.has(tag.key) ? 1 : lettering) > 0.01)
        marks.push({ kind: "tag", box: tagBox(tag.cx, tag.base, tag.w, tag.size), ellipse: false });
    drawFrameRule(d);

    // What lies over each citizen, worked out only if asked for: the tests ask, a viewer does not.
    drawn = () =>
      m.out.flatMap((o) => {
        const from = starts.get(o.i);
        if (from === undefined) return [];
        const figure = o.figure;
        const head = o.head;
        const over = {} as CitizenCover["over"];
        for (const kind of ["body", "burst", "number", "tag"] as const)
          over[kind] = shareUnder(marks, from, kind, figure, head);
        return [{ i: o.i, head, figure, over, outlined: outlined.has(o.i) }];
      });
  };

  return {
    duration: s.seconds,
    draw,
    fray:
      s.fray ??
      ((): Fray => {
        throw new Error("a live landing has no script");
      }),
    land: s.land,
    covers: () => drawn(),
    rings: (): readonly number[] => rings,
    monstersDrawn: () => drewMonsters,
    probe(t: number) {
      const m = momentOf(s, t);
      const monsters = s.feed.monsters(t);
      const monsterPoints: number[] = [];
      let awake = 0;
      const wake: Record<WakeState, number> = { rest: 0, alert: 0, awake: 0 };
      const monsterWake: [number, number, string, WakeState][] = [];
      for (const { body: b, kind } of monsters) {
        if (b.act === ACT.dead || b.act === ACT.hidden) continue;
        monsterPoints.push(m.f.sx(b.x), m.f.sy(b.y));
        if (b.wake > 1.5) awake++;
        const state = wakeState(b.wake, kind === HOUND && b.act === ACT.sleep);
        wake[state]++;
        monsterWake.push([
          Math.round(m.f.sx(b.x)),
          Math.round(m.f.sy(b.y)),
          KIND_NAMES[kind] ?? String(kind),
          state,
        ]);
      }
      return {
        out: m.out.length,
        aboard: s.city(t).crew.length,
        monsters: monsterPoints.length / 2,
        awake,
        wake,
        monsterWake,
        citizens: [
          ...m.out.map((o) => ({
            key: o.i,
            x: o.x,
            y: o.y,
            size: m.f.size,
            outside: true,
            box: o.figure,
          })),
          ...m.aboard.map((a) => ({
            key: 1000 + a.look.id,
            x: a.x,
            y: a.y,
            size: a.size,
            outside: false,
            box: placeBox(a),
          })),
        ],
        // Laid out only when asked for: a tag's place depends on every frame before it.
        get tags(): readonly PlacedTag[] {
          return [...tags.get(t), ...columnsAt(t).flatMap((column) => column.tags)];
        },
        denLabels: m.labels,
        routes: routesAt(t).map(({ walker, path }) => ({
          who: walker.id,
          end: path[path.length - 1] as [number, number],
        })),
        monsterPoints,
        pocketPoints: s.land.pockets.flatMap((p) => [m.f.sx(p.x), m.f.sy(p.y)]),
        hull: [m.f.sx(s.land.city.x), m.f.sy(s.land.city.y)] as [number, number],
        ...(s.siege ? { extra: s.siege.probe(t) } : s.extra ? { extra: s.extra(t) } : {}),
        numbers: numbers
          .shown(t, m.labels)
          .map(({ x, y, size, tx, ty, value, crit }) => ({ x, y, size, tx, ty, value, crit })),
        shots: s.feed.shots.filter((sh) => sh.t0 <= t && sh.t1 > t).length,
        airborne:
          m.out.filter((o) => o.body.z > 0.05).length +
          monsters.filter((q) => q.body.z > 0.05).length,
      };
    },
  };
}

/** How long after a kill its ink starts to spill: at once for fodder, after the body has come apart for the rest. */
const spillDelay = (kind: number): number =>
  kind === MITE ? 0 : kind === HOUND ? 0.5 : kind === BRUTE ? 0.7 : 1.4;

/**
 * The ink on the ground at `t`: stains from before the scene and the spills of its kills, each
 * aged to `t`, that `keep` takes by their age at `pick`. A spill whose stain has gone is left out.
 */
function spillsAt(s: Stage, t: number, pick: number, keep: (age: number) => boolean): Spill[] {
  const out: Spill[] = [];
  for (const st of s.stains ?? [])
    if (keep(st.age + pick) && st.age + t < SPILL_GONE) out.push({ ...st, age: st.age + t });
  const kills = s.feed.kills;
  // Kills are in time order: skip those whose stains have gone whatever they were.
  const from = firstFrom(kills, t - SPILL_GONE - spillDelay(ELITE), (k) => k.t);
  for (let k = from; k < kills.length; k++) {
    const kill = kills[k] as Kill;
    if (kill.t > t) break;
    const delay = spillDelay(kill.kind);
    if (t - kill.t < delay || !keep(pick - kill.t - delay)) continue;
    out.push({
      x: kill.x,
      y: kill.y,
      dx: kill.dx,
      dy: kill.dy,
      age: t - kill.t - delay,
      rank: kill.kind === MITE ? 0 : kill.kind === HOUND ? 1 : 2,
      seed: kill.seed,
    });
  }
  return out;
}

/**
 * A number for each object, for a layer's key: a layer drawn of one landing, or of one stage of
 * the ink coming in, is never put down for another. A reveal that changes with time is a new
 * object each frame, and one that does not is the same one.
 */
const ids = new WeakMap<object, number>();
let idsGiven = 0;
const idOf = (o: object): number => {
  let id = ids.get(o);
  if (id === undefined) {
    id = ++idsGiven;
    ids.set(o, id);
  }
  return id;
};

/** The black at the rim, with the drowned map showing through as paper lines. */
function drawTheBlack(d: Draw, s: Stage, f: Frame, black: NonNullable<Black>, t: number): void {
  if (black.alpha <= 0.01) return;
  const box = { x0: FRAME.x0, y0: FRAME.y0, x1: FRAME.x1, y1: FRAME.y1 };
  const stations: Station[][] = (["n", "e", "s", "w"] as const).map((e, k) =>
    band(box, e, 60, 7 + k * 10),
  );
  for (const [k, st] of stations.entries()) drawBlack(d, st, t, 7 + k * 10, black.alpha);
  drawDrowned(d, s.land, f, black.alpha, (x, y) => {
    const px = f.sx(x);
    const py = f.sy(y);
    return px < FRAME.x0 + 52 || px > FRAME.x1 - 52 || py < FRAME.y0 + 52 || py > FRAME.y1 - 52;
  });
}

/**
 * What the black has covered on the map, over two tiles tall, still shows the
 * top of its outline as paper lines: tree crowns, the tops of woods and
 * crags, den mounds. `covered` says, in tiles, where the black is.
 */
export function drawDrowned(
  d: Draw,
  land: Landing,
  f: Frame,
  alpha: number,
  covered: (x: number, y: number) => boolean,
): void {
  const strength = d.strength;
  const ink = d.ink;
  d.ink = PAPER;
  d.strength = strength * alpha * 0.42;
  const T = f.v.T;
  for (const [x, y, kind, size] of land.things) {
    if (kind > 4 && kind !== 7 && kind !== 11) continue;
    if (size < 2 || !covered(x, y)) continue;
    const px = f.sx(x);
    const py = f.sy(y);
    const h = size * T * UP * 0.85;
    const w = size * T * 0.3;
    // The top of a crown: lobes, not a smooth hump.
    const seed = Math.round(x * 17 + y);
    const crown: number[] = [];
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI + (k / 8) * Math.PI;
      const lobe = k % 2 ? 0.86 : 1;
      crown.push(
        px + Math.cos(a) * w * lobe,
        py - h * 0.62 + Math.sin(a) * h * 0.4 * lobe * (0.9 + hash(k, seed) * 0.2),
      );
    }
    d.curve(crown, FORM, seed);
  }
  for (const mass of land.masses) {
    const b = mass.base;
    for (let i = 0; i + 2 < b.length; i += 2) {
      const x = b[i] as number;
      const y = b[i + 1] as number;
      if (!covered(x, y)) continue;
      const x1 = b[i + 2] as number;
      const y1 = b[i + 3] as number;
      const h = mass.height * T * UP * (0.75 + hash(i, mass.seed) * 0.3);
      d.curve(
        [
          f.sx(x),
          f.sy(y) - h * 0.85,
          f.sx((x + x1) / 2),
          f.sy((y + y1) / 2) - h,
          f.sx(x1),
          f.sy(y1) - h * 0.8,
        ],
        FORM,
        mass.seed + i,
      );
    }
  }
  for (const p of land.pockets) {
    if (p.kind !== "den" || !covered(p.x, p.y)) continue;
    const px = f.sx(p.x);
    const py = f.sy(p.y);
    d.curve(
      [
        px - 2.2 * T,
        py,
        px - 1.6 * T,
        py - 1.6 * T * UP * 0.6,
        px,
        py - 2 * T * UP * 0.6,
        px + 1.5 * T,
        py - 1.7 * T * UP * 0.6,
        px + 2.3 * T,
        py,
      ],
      FORM,
      p.n * 7,
    );
  }
  d.ink = ink;
  d.strength = strength;
}
