// The live landing in direction C (#753): everything on the landing frame
// from legs-plant to the siege, drawn from the world server's message each
// tick through the batcher in batch.ts, on a canvas of its own over the old
// one. Transit is drawn here too (#754): the sim's transit ground is the deck
// at world (0, 0), so the city stands on a transit stand with its hull there,
// and everyone aboard is placed, posed and named by the same code as on a
// landing. In transit the land moves under the city (transit-land.ts), the
// legs walk on every frame (walk.ts) and the camera holds the whole machine
// (transit.ts). The switch at legs-plant and back at lift-off is a cut until
// #755.
//
// The country past the map's edge and the ground are the landing set's, each
// baked once a landing and drawn as one quad at the camera's scale, with trees
// and rocks standing on them as sprites. The black is the sim's front, crept
// into the ground it never takes (black.ts), filled even-odd with the frame.
// Then the lying bodies, then everything standing sorted by the screen height
// of its ground anchor: places, the city part by part, monsters, drop markers
// and the horde along the black, then the dens' lettering, then every citizen
// (`coverOrder`). Then the blows' crescents, the numbers, the plates and the
// corners.
//
// Drawings change only when a tick's message is read (`take`): each actor's
// drawing and facing are chosen then, by the tables in poses.ts, and footholds
// are given out then, with the crowds' shifts (crowds.ts: the deck spread, the
// fodder heaps) and the numbers' places (numbers.ts). Between ticks a figure
// moves along the sim's step and its height off the ground eases with it.

import {
  type Actor,
  ADVENTURER,
  type Biome,
  BOARDING,
  breakAt,
  CITIES,
  type CitySize,
  CUT_TICKS,
  type Cycle,
  crewLanding,
  DIRECTIONS,
  type Edge,
  frontOf,
  itemName,
  kindOf,
  type Landing,
  type LandingInput,
  LEGS_PLANT,
  landed,
  landingAhead,
  landingFor,
  liftAt,
  liftEta,
  type Message,
  nextLanding,
  nextStart,
  onLine,
  RAID,
  RAID_CAPTAIN_START,
  RAID_CAPTAIN_TICKS,
  RAID_OVER,
  RAMP_WIDTH,
  type Rank,
  raidCrossings,
  rampDown,
  SIGHTING,
  siegeAt,
  slotsOf,
  stepTicks,
  TERRAINS,
  TICKS_PER_SECOND,
  takenAt,
  type WorkSite,
  type World,
  workSites,
} from "@idlin/sim";
import { type Load, loadOf } from "../citizen/figure.ts";
import {
  type Dress,
  DYE_TONES,
  dressKey,
  gearKey,
  gearOfActor,
  INK,
  lookOf,
} from "../citizen/look.ts";
import { type Facing, facingsOf, type Pose } from "../citizen/pose.ts";
import type { FrameSize } from "../fill.ts";
import {
  BUILDS_OF,
  buildFor,
  type Family,
  familyOf,
  hasFrame,
  type Facing as MFacing,
  monsterFrame,
  standingHeight,
} from "../lookdev/c-monster.ts";
import { AWAKE } from "../lookdev/fray.ts";
import { shownSteps } from "../lookdev/front.ts";
import { wantWake } from "../lookdev/message.ts";
import { siteLandingSteps } from "../lookdev/sitemap.ts";
import type { Corners } from "../lookdev/stage.ts";
import { clockLabel, clockText } from "../lookdev/stage.ts";
import { ringMeets } from "../three/cover.ts";
import {
  type Blow3,
  type Citizen3,
  type Drop3,
  type Dust3,
  type Frame3,
  type Horde3,
  KILL_TICKS,
  type Kill3,
  type Monster3,
  type Night3,
  type Renderer3,
  type Stand3,
  type Transit3,
} from "../three/frame.ts";
import { cityMarks } from "../three/marks.ts";
import {
  aboardLevel,
  aboardSpot,
  bodyLift,
  CX,
  CY,
  levelSpan,
  packRow,
  rOut,
  shiftOf,
  winchAt,
  Z,
} from "../three/sitter.ts";
import { APART, Spread } from "../three/spread.ts";
import { FlatPainter, GlPainter, type Painter, rgba } from "./batch.ts";
import {
  duskIndex,
  duskMask,
  duskOf,
  type Body as HordeBody,
  heldAt,
  horde,
  hordeLanes,
  SWEEP,
} from "./black.ts";
import { blowBoxes, CITIZEN_CHEST, chestOf, killingBlows } from "./blows3d.ts";
import { type Aim, between, type Cam, type Keep, step, viewOf } from "./camera.ts";
import {
  type CityPart,
  type Placed as CityPlaced,
  cityDust,
  cityKeeps,
  cityParts,
  cityShadow,
  citySky,
  craneHook,
  DECK_Z,
  deckAt,
  dustStage,
  hullShadow,
  type Leg,
  legOps,
  legShadow,
  legsOf,
  OPEN_ROW,
  padDust,
  rampAt,
  walkingLeg,
} from "./city.ts";
import { heapOf, jitterOf, type Placed, spreadDeck } from "./crowds.ts";
import {
  type Baked,
  bakeDrawing,
  boxOf,
  context2d,
  type Drawing,
  ellipse,
  paintOps,
} from "./draw.ts";
import {
  MARKED,
  type Marked,
  markerDrawing,
  nameDrawing,
  plantedAt,
  plateOf,
  type Taken,
  takenSince,
} from "./drops.ts";
import { Footholds } from "./footholds.ts";
import { BAKE_MS, Frames, type Frames as FramesT, type Sprite } from "./frames.ts";
import {
  bakingCountry,
  bakingGround,
  COUNTRY_X,
  COUNTRY_Y,
  countryOf,
  curves,
  darken,
  finished,
  type GroundPlan,
  noise,
  PAD,
  planGround,
  type Standing,
  TERRAIN_DRAWN,
  tileHash,
  WASHES,
} from "./ground.ts";
import { placeNumber } from "./numbers.ts";
import { castOf, castQuad, DUSK, duskBy, dusked, SHADOW, SHADOW_ALPHA } from "./palette.ts";
import {
  BARK,
  LEAF,
  LEAF_DRY,
  PINE,
  type PlaceKind,
  placeDrawing,
  placeShadow,
  REED,
  ROCK,
  ROCK_GREY,
  SIM_PLACES,
} from "./places.ts";
import {
  type Box,
  CALLED_PROUD,
  columnBoxes,
  type Deck,
  figureOf,
  HOLD,
  headOf,
  layPlates,
  MOST_CALLED,
  monsterCover,
  type Named,
  PLATE_CUT,
  PLATE_EDGE_W,
  PLATE_H,
  type Plate,
  type PlateParts,
  placeAt,
  plateLayout,
  ROW,
  type Segment,
  SHADOW_DX,
  SHADOW_DY,
  tabOnLeft,
} from "./plates.ts";
import {
  type CitizenRow,
  type CitizenTick,
  citizenPose,
  contactPose,
  DEAD_TICKS,
  facingOf,
  isLyingPose,
  type MonsterRow,
  monsterPose,
  nearestDiagonal,
  nearestGrid,
} from "./poses.ts";
import { DEPTH, SHEAR, toScreen, toTile, type View } from "./project.ts";
import {
  BONE,
  knotAt,
  RIG_WIDE,
  type RigPlan,
  rigDrawing,
  rigPlan,
  rigShadow,
  towerHead,
  wheelsOf,
} from "./rig.ts";
import { standKey } from "./scene.ts";
import {
  covered,
  drawnAt,
  FIGURE,
  type Fighter,
  figureAt,
  overlap,
  roomOf,
  standOff,
} from "./standoff.ts";
import {
  aidsOf,
  CAP_LOOK,
  CAP_W,
  type CapKind,
  drawIcon,
  FRESH_TAG,
  factsOf,
  GAUGE_W,
  ICONS,
  LOUD,
  RED_BROWN,
  stepTag,
  type TagMem,
  type TagShown,
  type TagState,
} from "./tag-state.ts";
import {
  blendAim,
  CLOSE_SECONDS,
  easeMove,
  LIFT_SECONDS,
  movePx,
  nightAfter,
  OPEN_SECONDS,
  openAim,
  openBy,
  PLANT_SECONDS,
  RIG_SOUTH,
  smooth,
  TICK as TICK_S,
  transitPx,
} from "./transit.ts";
import { TransitLand } from "./transit-land.ts";
import {
  firstStep,
  footAt,
  footfall,
  landAt,
  lastStep,
  rideAt,
  SETTLE,
  SINK_TICKS,
  settleWalk,
  standing,
  type Walk,
} from "./walk.ts";

/**
 * The frame's size in layout pixels: the window's (#977), set by `LiveLanding.resize`. Everything
 * on the landing is measured in these, so the camera, the culling and the corners follow the
 * window. There is one landing on a page, so the size is the module's.
 */
let W = 1920;
let H = 1080;
/** A citizen's height on the landing, in pixels, at every camera. */
export const PX = 40;
const TICK = 1 / TICKS_PER_SECOND;
/** The face names, numbers and the corners are lettered in (assets/fonts, served from the repo). */
export const FACE = '"Idlin Plex", sans-serif';
/** A name tag's lettering, and a called tag's, in px (art.md, section 11). */
export const NAME_SIZE = 20;
const CALLED_SIZE = 24;
/** The face's x-height as a share of its size, which a plate's letters are centred by. */
const X_HEIGHT = 0.516;
/** A den's lettering, in pixels (art.md, section 11). */
const DEN_SIZE = 20;
/** How much of the ink a den's lettering takes over its halo, so it weighs less than a name tag. */
const DEN_INK = 0.68;
/** The plate: one neutral colour lighter than any ground or dye value, lettered in the ink. */
export const PLATE = "#f2ecdc";
const PLATE_EDGE = INK;
/** Every tag is at full ink with this many citizens out or fewer (art.md, section 11, Its ink). */
const ALL_INK = 20;
/** A tag goes back to 60% ink this many ticks after its reason for full ink has gone. */
const INK_HOLD = 2 * TICKS_PER_SECOND;
/** Down, being aided, at risk or on the lift-off line: the first claim on a tag after the log. */
const needsHelp = (state: TagState | undefined): boolean =>
  state !== undefined && state !== "getting-up" && LOUD.has(state);
/** A tag at rest past ALL_INK out: its letters, an ink gauge, the rest icon and its leader. */
export const QUIET_INK = mixHex(INK, PLATE, 0.6);
/** Named, every citizen out up to this many; past it, at most MOST_PLATES. */
const ALL_NAMED = 40;
const MOST_PLATES = 24;
/** Of those, the most aboard at once (the called besides). */
const MOST_ABOARD = 4;
/** The rule round the picture, this far in from the frame's edge (art.md, section 11). */
const RULE = 20;
/** The deck's column stands this far out from the city's outermost foot pad. */
const DECK_GAP = 12;
/** The middle of a citizen's head, this far above its feet (`headOf`). */
const HEAD_MID = 34;
/** Where the deck's column stands, as points on the city (`LiveLanding.deckPlace`). */
interface DeckPlace {
  /** The foot pad's outer edge the column stands clear of, and a point on the far rail. */
  readonly foot: readonly [number, number, number];
  readonly rail: readonly [number, number, number];
  readonly side: 1 | -1;
  /** How many lines below the far rail it stands, to keep clear of a den's lettering or a slip. */
  readonly shift?: number;
  /**
   * Set when the camera has the side's feet too near the frame's edge for the column: it stands
   * against the rule on that side instead, this many px wide.
   */
  readonly edge?: number;
}
/** The most lines the deck's column drops below the far rail to keep clear. */
const DECK_DROPS = 8;
/** The most lines it drops past that to keep off a citizen or a monster under it. */
const DECK_NUDGE = 2;
/** Ticks the deck's column stays down once it comes down mid-landing, at least. */
const DECK_DOWN = 5 * TICKS_PER_SECOND;
/** Ticks a citizen is called for: an ink plate and a ring at its feet. */
const CALLED_TICKS = 6 * TICKS_PER_SECOND;
/** Ticks a monster stands under a plate of the deck's column before the column moves for it. */
const MONSTER_UNDER = TICKS_PER_SECOND;
/** Bodies left lying, at most. */
const MOST_DEAD = 60;
/** How far a killed monster's body lies back from its killer, in tiles. */
const KNOCK_BACK = 0.35;
/** Ticks a swarm's leader takes to slide between its place and the edge of its resting heap. */
const EDGE_TICKS = 8;
/** Numbers on screen at most, and ticks each stands. */
const MOST_NUMBERS = 24;
const NUMBER_TICKS = 8;
/** Ticks the alert drawing is held at least, and that a monster stays up after losing its quarry. */
const ALERT_HOLD = 2;
const STAY_UP = 20;
const DOWN_EACH = 3;
/** A move of more than this many tiles in one tick is a relocation, drawn without a slide. */
const RELOCATE = 2;
/**
 * The most a step-in moves a figure in a tick, in tiles. Six frames a tick at 60 a second, and
 * a step of a quarter tile a tick, keep every frame's move under a tenth of a tile.
 */
const MOST_REACH = 0.32;
/** The most a drawing catches up on a jump in the sim's place in a tick, in tiles. */
const MOST_CARRY = 0.3;
/** The most a stand-off (standoff.ts) moves a citizen in a tick, in px: under 2 px a frame. */
const STAND_STEP = 10;
/**
 * A move to a new stand-off of more than this many px in a tick is walked, on a step of
 * STAND_STRIDE ticks, rather than slid on the standing drawing.
 */
const WALK_OVER = 1.5;
/**
 * The most a monster's body box shifts on screen in a tick for the stand-offs to sweep it, in px:
 * a step and a change of pose, which moves a brute's box by up to about 50 px. A camera cut
 * shifts it by hundreds.
 */
const SWEPT_MOST = 100;
const STAND_STRIDE = 4;
/** A downed citizen's body as a box about its feet, which those standing off keep clear of. */
const LYING: Box = [-22, -16, 22, 2];
/** The ways a citizen standing aboard faces, picked by id: every way but straight back. */
const DECK_FACINGS: readonly Facing[] = ["S", "SE", "SW", "E", "W", "NE", "NW", "S", "SE", "SW"];
/** Ticks a citizen out stands still before it takes a facing of its own. */
const STILL_FOR = 10;
/** Tiles of the black the camera keeps past the open ground on each side, from the sighting. */
const BLACK_BAND = 2;
/** Ticks before the sighting the camera widens to it, so it is wide before the horde shows. */
const SIGHTED = 120;

type Rgb = readonly [number, number, number, number];
/** The held land's two steps at its edge, a third and two thirds of the way to dusk (#897). */
const DUSK_STEPS = [duskBy(1 / 3), duskBy(2 / 3), DUSK] as const;
/** Colours as they are, for putting the 3D frame down again over lettering. */
const AS_IS = duskBy(0);
/** The most horde drawings in a frame, a swarm counting as one (#897). */
export const HORDE_DRAWINGS = 400;
const SHADOW_RGBA: Rgb = rgba(SHADOW, SHADOW_ALPHA);
const INK_RGBA: Rgb = rgba(INK);
const ROPE_RGBA: Rgb = rgba("#5e4a37");
const BONE_RGBA: Rgb = rgba(BONE[1]);
/** A raider's line, in pixels across at every camera (art.md, section 6). */
const ROPE_W = 9;
/** How far astern the rig is when it starts to come up, and how far it drops back, in tiles. */
const RIG_RUN = 52;
const PLATE_RGBA: Rgb = rgba(PLATE);
/**
 * Under the 3D landing the plate paper, the corners' paper, the halo round the numbers and den
 * lettering, and the leaders' casing are darkened by this much, so no lettering is brighter than a
 * blow (the exposure order on #945).
 */
const PAPER_DIM = 0.16;
const PLATE_DIM_RGBA: Rgb = [
  PLATE_RGBA[0] * (1 - PAPER_DIM),
  PLATE_RGBA[1] * (1 - PAPER_DIM),
  PLATE_RGBA[2] * (1 - PAPER_DIM),
  PLATE_RGBA[3],
];
/** Darkens what is painted on a sprite's canvas by PAPER_DIM, leaving the clear parts clear. */
function dimPaper(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext("2d") as CanvasRenderingContext2D;
  g.save();
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(0, 0, 0, ${PAPER_DIM})`;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.restore();
}
/** A leader is drawn at form weight over a casing of the plate's colour as wide again each side. */
const LEADER_W = 1.5;
/** A leader stops this far short of the figure it names. */
const LEADER_SHORT = 3;

const QUIET_RGBA: Rgb = rgba(QUIET_INK);

/** `a` laid over `b` at strength `k`, as one opaque colour: `#rrggbb`. */
function mixHex(a: string, b: string, k: number): string {
  const ch = (hex: string, i: number): number =>
    Number.parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) * k + ch(b, i) * (1 - k)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** A leader drawn LEADER_SHORT px short of its far end, the figure's. */
function short(s: Segment): Segment {
  const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
  if (len <= 2 * LEADER_SHORT) return s;
  const k = (len - LEADER_SHORT) / len;
  return [s[0], s[1], s[0] + (s[2] - s[0]) * k, s[1] + (s[3] - s[1]) * k];
}

/** What is remembered of an actor from tick to tick, by its id. */
interface Memory {
  /** The facing kept while it stands. */
  facing: Facing;
  /** The tick its current step started, its length in ticks, and steps taken (the lead foot). */
  stepAt: number;
  stepLen: number;
  steps: number;
  /** When it went down and got up, on the world's tick. */
  downAt: number | null;
  upAt: number | null;
  /** When its blow last landed, and whether that blow is held for two ticks. */
  landedAt: number | null;
  landedHeld: boolean;
  /** Blows it has landed, which numbers its blows (see `blowNumber`). */
  blows: number;
  /** Drawn this tick, and the tick before. */
  pose: string;
  row: CitizenRow | MonsterRow;
  /** The anchor offset (step-in) last tick and this tick, in tiles. */
  reachFrom: readonly [number, number];
  reach: readonly [number, number];
  /** What is left of a jump in the sim's place, carried off over the tick (see `take`). */
  carryFrom: readonly [number, number];
  carry: readonly [number, number];
  /** Its shift in a crowd (`layCrowds`) last tick and this tick, in tiles. */
  shiftFrom: readonly [number, number];
  shift: readonly [number, number];
  /** Whether its crowd shift has been laid once: the first is taken whole, with no easing. */
  laid: boolean;
  /** Where the deck's layout put it last, and the tile it stood on then. */
  deckAt: readonly [number, number] | null;
  deckTile: number;
  /** A monster's wake as drawn, since when, and when it lost its quarry. */
  wake: 0 | 1 | 2;
  wakeAt: number;
  lostAt: number | null;
  /** Where it was drawn last tick, in tiles, for the relocation test. */
  lastX: number;
  lastY: number;
  /** How high it was drawn last tick, in tiles, for its blow numbers. */
  lastZ: number;
  /** The tick it was last named, for the plate rota past 40. */
  namedAt: number;
  /** What its blow is aimed at, from the tick it lands through its recovery. */
  target: number | null;
  /** A citizen's contact drawing for its current blow, whose weapon tip is reached to the target. */
  blow: Pose;
  /** Where it stood off the bodies round it last tick, in px from its place (standoff.ts). */
  stood: readonly [number, number] | null;
  /** What a citizen's drawing was chosen from this tick, for the walk to a new stand-off. */
  chosen: CitizenTick | null;
}

/** A killed monster lying where it died. */
interface Body {
  readonly id: number;
  readonly family: Family;
  readonly x: number;
  readonly y: number;
  readonly facing: MFacing;
  readonly at: number;
  /** The build it was drawn in standing, so a pack's leader stays the leader drawing dead. */
  readonly build: number;
}

/** A blow's number over what it struck: anchored there, set off by (dx, dy) pixels. */
interface Number_ {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly text: string;
  readonly crit: boolean;
  readonly at: number;
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
}

/** A blow's number before it is laid out: what it struck, how tall, and where the blow came from. */
interface Fresh {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly text: string;
  readonly crit: boolean;
  /** Pixels from the feet to just over the head. */
  readonly lift: number;
  readonly fromX: number;
  readonly fromY: number;
}

/** One frame's figure: what it is drawn on and where. */
interface Drawn {
  readonly id: number;
  readonly citizen: boolean;
  readonly s: Sprite;
  /** Its ground anchor on screen. */
  readonly sx: number;
  readonly sy: number;
  readonly key: number;
  readonly lying: boolean;
  /** Where on screen its shadow is anchored on the ground, or null for none (aboard the city). */
  readonly shade: readonly [number, number] | null;
  /** Where it stands in tiles (east, south, up), and the pose and facing it is drawn in. */
  readonly at: readonly [number, number, number];
  readonly pose: string;
  readonly facing: string;
}

/** Counters the clip and the bench read. */
export interface LiveStats {
  renderer: string;
  /** Placing the plates, milliseconds a tick: the last few hundred. */
  plateMs: number[];
  /** Reading a tick's message, plates included, milliseconds: the last few hundred. */
  takeMs: number[];
  /** The most citizens on the landing whose figure was not wholly on screen in any one frame. */
  offScreen: number;
  /** Baking at load, and the frames baked since. */
  loadMs: number;
  /** Whether the last load found its Stand made ahead, in transit (`prepare`). */
  prepared: boolean;
  baked: number;
  bakeMs: number;
  atlasBytes: number;
  /** The largest move of a figure from one frame to the next, in tiles, outside relocations. */
  mostMove: number;
  /** Figures that kept their tile from one tick to the next but were given another seat in it. */
  seatShifts: number;
  /** Moves started by plates already shown: a glide of several ticks counts once. */
  plateMoves: number;
  /**
   * Citizens striking on the ground, counted once a tick each; of those, how many ended the tick
   * with over half their figure under monsters' bodies, and how many would have without the
   * stand-off (standoff.ts).
   */
  fights: number;
  hidden: number;
  hiddenUnmoved: number;
  /** Of the fighter-ticks, those whose figure ended the tick over a third under another citizen. */
  shared: number;
  /** Citizens standing, walking or fighting on the ground, once a tick each; and of those, sharing. */
  standing: number;
  crowded: number;
  /** Laying out the stand-offs, milliseconds a tick: the last few hundred. */
  standMs: number[];
}

/** The landing `prepare` is making ahead, by its key: its pieces, and its Stand once made. */
interface Ahead {
  readonly key: string;
  steps: Generator<void, void, void>;
  stand: Stand | null;
  done: boolean;
}

/** The landing a world stands on, made once. */
interface Stand {
  readonly key: string;
  readonly size: CitySize;
  readonly landing: Landing;
  readonly plan: GroundPlan;
  readonly sites: readonly WorkSite[];
  readonly ground: HTMLCanvasElement;
  /** The view the ground was baked at. */
  readonly bakedAt: View;
  /** The country past the map's edge, under the ground, the view it was baked at, and its trees. */
  readonly country: HTMLCanvasElement;
  readonly countryAt: View;
  readonly countryTrees: readonly Standing[];
  /** Scenery: its drawing's key in `things`, ground anchor in tiles, and a hash for thinning. */
  readonly scenery: readonly {
    kind: PlaceKind;
    build: number;
    x: number;
    y: number;
    hash: number;
  }[];
  /** Places the sim lays, and which chest each cache is. */
  readonly places: readonly {
    kind: PlaceKind;
    build: number;
    x: number;
    y: number;
    chest: number;
  }[];
  /** Every work site's place, in the order of `workSites`. */
  readonly sitePlaces: readonly { x: number; y: number; kind: PlaceKind; build: number }[];
  /** The crane's hook, where the winch line runs from: landing tiles, and tiles up. */
  readonly winch: readonly [number, number, number];
}

/** A city part baked to a bitmap, with its anchor in the bitmap and in tiles from the hull. */
interface CityPiece {
  readonly part: CityPart;
  readonly canvas: HTMLCanvasElement;
  readonly ax: number;
  readonly ay: number;
  readonly x: number;
  readonly y: number;
}

/**
 * The city baked at one tile size: the parts that hold still once, the smoke and the flag for
 * each of their four beats, and the dust round the feet in its three drawings.
 */
interface CityBake {
  readonly tile: number;
  readonly side: Edge | null;
  /** Parked, with its legs and cracked ground; walking, the legs are drawn on every frame. */
  readonly parked: boolean;
  readonly parts: readonly CityPiece[];
  readonly sky: readonly CityPiece[];
  /** Each of the dust's three drawings: the far feet's and the near feet's. */
  readonly dust: readonly (readonly [CityPiece, CityPiece])[];
  /** The shadow it casts, as convex shapes in tiles from the hull's north-west corner. */
  readonly shadow: readonly number[][];
}

/** The city walking between landings: what the transit frame is drawn from. */
interface Transit {
  readonly size: CitySize;
  /** The tick the legs plant next, which the gait is counted from (walk.ts). */
  readonly plant: number;
  /**
   * The walk to that plant: from the lift-off this transit began with, if the page saw it. Until
   * its first step is known (`startWalk`) the city stands on its marks.
   */
  walk: Walk;
  /** The lift-off tick while the walk's first step waits on the ramp and the winch lines. */
  waiting: number | null;
  /**
   * Tiles the 2D land is drawn east of where the walk has it (`settleWalk`): where the land
   * stands before the first step depends on that step, so settling it would move the land.
   */
  offset: number;
  /** The lift-off this transit began with, seen or not, which the night in 3D is timed from. */
  readonly lift: number | null;
  readonly land: TransitLand;
  /** Each leg's bitmap, painted on every frame, by its index in `legsOf`. */
  readonly legs: HTMLCanvasElement[];
  /** Footfalls still raising dust: the leg, the tick it came down, and where on the land. */
  dust: { leg: number; at: number; x: number; y: number }[];
  /** How many citizens are aboard, which sets their height (transit.ts, `transitPx`). */
  aboard: number;
  /**
   * The raiders' rig while a raid is on: laid out for its lines, how far east its track runs,
   * and its body as last baked, with the crates it was baked with.
   */
  rig: { plan: RigPlan; start: number; track: number; crates: number; body: Baked | null } | null;
}

/** Ticks a footfall's dust lasts: its three drawings, three ticks each. */
const FOOT_DUST = 9;
/** Ticks the ramp takes to go up once the sim has stowed it, which the walk waits for. */
const RAMP_UP = 10;

/**
 * Under `?3d`, the camera between the transit frame and the landing's (#953): from an aim in the
 * tiles of the stand it ends on, starting on tick `at`, over `ticks`, with a citizen's height at
 * its start.
 */
interface Move {
  readonly from: Aim;
  readonly at: number;
  readonly ticks: number;
  readonly px: number;
}

export class LiveLanding {
  canvas: HTMLCanvasElement;
  private painter: Painter;
  private frames: FramesT;
  private lost = false;
  private readonly prefer: string | null;
  /** Names, numbers and corners; off for the captures without lettering. */
  lettering: boolean;
  /** The 3D renderer (#946), which draws the landing in the default view; null under `?2d`. */
  three: Renderer3 | null = null;
  /**
   * Each citizen's place as the 3D scene last stood it, less its 2D place (#978): the names are
   * laid round the figures where they are drawn. Empty in 2D and in transit.
   */
  private stoodBy: ReadonlyMap<number, readonly [number, number, number]> = new Map();
  /** The frame as last sized (`resize`), and the pixel ratio the canvas is drawn at. */
  private size: FrameSize = { w: W, h: H, ratio: 1, bufferW: W, bufferH: H };
  private ratio = 1;
  /**
   * In the 3D view: the camera moves between deck and landing, the hull settles, and the landing
   * lifted off from is kept as the land behind (#953). Set before the first tick, since the
   * renderer itself loads later.
   */
  moves = false;
  /** The 3D citizens drawn apart, kept from frame to frame (three/spread.ts). */
  private readonly spread = new Spread();
  private stand: Stand | null = null;
  /** The city walking, while the stand is the transit one; null on a landing. */
  private transit: Transit | null = null;
  /** The rig's body as last baked, whose texture is let go when it is baked again. */
  private rigCanvas: HTMLCanvasElement | null = null;
  /** Trees and rocks south of the rig on this frame, drawn after it. */
  private nearLand: { sp: Sprite; sx: number; sy: number }[] = [];
  /** A citizen's height in the frame: PX on a landing, from the camera in transit. */
  private px = PX;
  /** Under `?3d`, the camera's move after the plant or after lift-off, while it runs. */
  private move: Move | null = null;
  /**
   * Under `?3d`, the hull's height over its parked height on a landing, in tiles, while it
   * settles after the plant; everything aboard rides it (`zAt`). Set for the tick, then for
   * each frame. The plant's tick and the walk that ended on it, while it settles.
   */
  private ride = 0;
  private settle: { at: number; walk: Walk } | null = null;
  /**
   * Under `?3d`, the landing lifted off from, kept as the land behind the walking city until the
   * next plant, and the lift-off's tick.
   */
  private behind: { stand: Stand; lift: number } | null = null;
  /** Each Stand as the 3D renderer is handed it, made once. */
  private readonly stands3 = new WeakMap<Stand, Stand3>();
  /** The next landing, while `prepare` makes it and once it is made. */
  private ahead: Ahead | null = null;
  private world: World | null = null;
  private readonly mem = new Map<number, Memory>();
  private readonly dresses = new Map<
    number,
    { actor: Actor; name: string; key: string; dress: Dress }
  >();
  private readonly holds = new Footholds();
  private bodies: Body[] = [];
  private numbers: Number_[] = [];
  private calls = new Map<number, number>();
  /** Calls waiting for one of the MOST_CALLED to end, oldest first (`callsAfter`). */
  private callQueue: number[] = [];
  private camFrom: Cam | null = null;
  private camTo: Cam | null = null;
  private city: CityBake | null = null;
  private plates = new Map<number, Plate>();
  /** Each citizen's tag holds, and its tag as drawn this tick: state, gauge and cap (#938). */
  private tagMem = new Map<number, TagMem>();
  private tags = new Map<number, TagShown>();
  /** The tick each tag stays at full ink until, past ALL_INK out, and its latest reason. */
  private inkUntil = new Map<number, number>();
  private inkWhy = new Map<number, string>();
  /** Whose tags are at full ink this tick. */
  private loud = new Set<number>();
  /** Those aboard while the deck's column can stand: a called tag among them has no counts. */
  private bare = new Set<number>();
  /** Who the log's line names, as the corners were last drawn: a reason for full ink. */
  private logWho: string | null = null;
  /** The last plate layout's inputs and result on screen, for the capture tool to measure. */
  lastPlates: {
    named: Named[];
    heads: Box[];
    walls: Box[];
    plates: Plate[];
    /** Each name's two dyes, which its plate's tab carries, and whether it is called. */
    looks: { id: number; name: string; first: string; second: string; called: boolean }[];
    /** The monsters' drawn boxes the deck's column keeps clear of. */
    monsters: Box[];
    /**
     * The deck's column, when up: the monster under its plates in px², whether no place was clear
     * of monsters, and the most layouts in a row a monster has stood under it.
     */
    column?: { cover: number; fallback: boolean; stood: number };
    /** Every leader as laid at the start of the tick, the column's rim leader included. */
    leaders: Segment[];
    deck?: Deck;
    /**
     * Each name's tag (#938): its state, the gauge's filled px and colour, its cap, its owner's
     * hitpoints and life, and whether it is at full ink and why.
     */
    tags: {
      id: number;
      name: string;
      state: TagState;
      gauge: { px: number; colour: "ink" | "red-brown" };
      cap: CapKind | null;
      hp: number;
      life: number;
      full: boolean;
      why: string | null;
    }[];
  } | null = null;
  /** The inputs and results of the last few dozen plate layouts, oldest first, for the same. */
  readonly plateHistory: {
    tick: number;
    named: Named[];
    heads: Box[];
    walls: Box[];
    plates: Plate[];
    deck?: Deck;
  }[] = [];
  /** The corner plates' boxes as last drawn, which name plates keep off. */
  private cornerBoxes: Box[] = [];
  private named = new Set<number>();
  private namedSince = 0;
  /**
   * The deck's column on a landing (art.md, section 11): where it stands, as points on the city
   * that the camera carries, and who is named in it this tick. Null while it isn't up and none of
   * its plates is still on the way out of it.
   */
  private deck: (DeckPlace & { readonly ids: ReadonlySet<number> }) | null = null;
  /** Whether the column was up at the last layout, and the tick it last came down. */
  private deckUp = false;
  private deckDownAt = Number.NEGATIVE_INFINITY;
  /** Those aboard taking their turn in the deck's column, four at a time, and since when. */
  private deckTurn = new Set<number>();
  private deckTurnAt = 0;
  /**
   * The black at a cycle tick: the open ground's edge as rings in tiles, and the same edge grown
   * by one tile and by two (`steps`), for the held land's steps.
   */
  private black: {
    tick: number;
    count: number;
    rings: Float32Array[];
    steps: [Float32Array[], Float32Array[], Float32Array[]];
    held: Uint8Array;
    /** 1 for each tile of the grown grid (`duskOf`) drawn at dusk. */
    atDusk: Uint8Array;
  } | null = null;
  /** This tick's events by actor id. */
  private struck = new Set<number>();
  private strikes = new Map<number, number>();
  /** This tick's blows as the message has them, every one, for the 3D landing. */
  private tickBlows: Message["blows"] = [];
  /** What the 3D landing drew last as boxes on screen, one round each blow and each kill's ring. */
  blowsShown: Box[] = [];
  /** This tick's blows on the ground as boxes on screen, each striker's figure and its target's body. */
  private blowBoxes: Box[] = [];
  /** Each monster's body box on screen where the last tick ended, for the stand-offs. */
  private lastBody = new Map<number, Box>();
  /**
   * Every monster standing this tick as its drawn body's box on screen where it ends the tick,
   * by a key that holds from tick to tick; with the horde's bodies drawn singly once the column
   * is laid (`layNames`). The deck's column keeps clear of them.
   */
  private monsterBoxes: { key: string; box: Box }[] = [];
  /** How many layouts in a row each monster has stood under the deck's column, by its key. */
  private underColumn = new Map<string, number>();
  /** The monster under the column's plates where it stands, in px², and whether no place was clear. */
  private columnCover = { cover: 0, fallback: false };
  private took = new Map<number, number>();
  /** Marked drops taken in the last DUST_TICKS ticks, for the dust at their foot in 3D (#1001). */
  private taken: Taken[] = [];
  /** The view and citizen height the 3D frame was last drawn with, which the unique's name is lettered by. */
  private view3: { readonly view: View; readonly px: number } | null = null;
  private prevDrawn = new Map<number, [number, number]>();
  /** Each swarm leader's share of the way out to its heap's edge, and when it was last eased. */
  private readonly edges = new Map<number, { w: number; t: number }>();
  readonly stats: LiveStats = {
    renderer: "",
    plateMs: [],
    takeMs: [],
    offScreen: 0,
    loadMs: 0,
    prepared: false,
    baked: 0,
    bakeMs: 0,
    atlasBytes: 0,
    mostMove: 0,
    seatShifts: 0,
    plateMoves: 0,
    fights: 0,
    hidden: 0,
    hiddenUnmoved: 0,
    shared: 0,
    standing: 0,
    crowded: 0,
    standMs: [],
  };

  constructor(host: HTMLElement, renderer: string | null, lettering = true) {
    this.prefer = renderer;
    this.lettering = lettering;
    this.canvas = this.freshCanvas();
    host.append(this.canvas);
    this.painter = this.makePainter();
    this.frames = new Frames(Math.min(2048, this.painter.maxTexture));
    this.stats.renderer = this.painter.kind;
  }

  private freshCanvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    this.sizeCanvas(c);
    c.style.position = "absolute";
    c.style.left = "0";
    c.style.top = "0";
    c.hidden = true;
    return c;
  }

  /** Gives a canvas the frame's layout size on the page and its buffer size at `ratio`. */
  private sizeCanvas(c: HTMLCanvasElement): void {
    c.width = this.ratio === 1 ? W : this.size.bufferW;
    c.height = this.ratio === 1 ? H : this.size.bufferH;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
  }

  /**
   * Sizes the frame to the window (#977). The layout is `size.w` by `size.h`, which everything is
   * measured in. The canvas is drawn at `size.ratio` only for the 3D view through WebGL: the 2D
   * view's sprites are baked to land on whole pixels, so it and the Canvas 2D fallback stay at
   * one buffer pixel a layout pixel. The camera goes on from where it is and refits to the new
   * shape as it would for anyone nearing the edge. Called again once the 3D renderer is set.
   */
  resize(size: FrameSize): void {
    const ratio = this.three && this.painter.kind === "webgl" ? size.ratio : 1;
    this.three?.resize(size.w, size.h, ratio);
    if (size.w === W && size.h === H && ratio === this.ratio) return;
    this.size = size;
    W = size.w;
    H = size.h;
    this.ratio = ratio;
    this.sizeCanvas(this.canvas);
    this.painter.resize(W, H);
  }

  /** WebGL 2 unless asked for Canvas 2D or it can't be had, with its context loss handled. */
  private makePainter(): Painter {
    if (this.prefer !== "canvas") {
      try {
        const p = new GlPainter(this.canvas);
        this.canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          this.lost = true;
        });
        this.canvas.addEventListener("webglcontextrestored", () => {
          try {
            this.painter = new GlPainter(this.canvas, W, H);
          } catch (error) {
            console.warn("WebGL 2 did not come back, drawing the landing with Canvas 2D", error);
            this.fallBack();
          }
          this.city = null;
          this.lost = false;
        });
        return p;
      } catch (error) {
        console.warn("no WebGL 2 for the landing, drawing it with Canvas 2D", error);
        const fresh = this.freshCanvas();
        this.canvas.replaceWith(fresh);
        this.canvas = fresh;
      }
    }
    return new FlatPainter(this.canvas);
  }

  /** Swaps to Canvas 2D on a fresh canvas after WebGL 2 failed mid-run. */
  private fallBack(): void {
    try {
      this.painter.dispose();
    } catch {
      // The context may already be gone.
    }
    // Canvas 2D draws at one buffer pixel a layout pixel, and the 3D frame put down to match.
    this.ratio = 1;
    this.three?.resize(W, H, 1);
    const fresh = this.freshCanvas();
    fresh.hidden = this.canvas.hidden;
    this.canvas.replaceWith(fresh);
    this.canvas = fresh;
    this.painter = new FlatPainter(fresh);
    this.stats.renderer = this.painter.kind;
    this.city = null;
  }

  /** Shows or hides the landing's canvas. */
  show(on: boolean): void {
    this.canvas.hidden = !on;
  }

  /** Whether a landing is ready to draw. */
  get ready(): boolean {
    return this.stand !== null && this.world !== null;
  }

  // -------------------------------------------------------------------------
  // Ticks

  /** Reads a tick's message. Nothing on a tick when the city isn't landed. */
  take(message: Message): void {
    const start = performance.now();
    this.takeTick(message);
    if (!this.world) return;
    this.stats.takeMs.push(performance.now() - start);
    if (this.stats.takeMs.length > 600) this.stats.takeMs.shift();
  }

  private takeTick(message: Message): void {
    const world = message.world;
    const cycle = world.cycle;
    if (!cycle) {
      this.world = null;
      return;
    }
    if (!landed(cycle, world.tick)) {
      this.prepare(world);
      this.walk(world, cycle);
    } else {
      const key = landingKey(cycle.city, cycle.start, cycle.landing);
      if (!this.stand || this.stand.key !== key) this.load(key, cycle.city, cycle.landing, world);
      this.endMoves(world.tick);
    }
    this.frameAt(world.tick);
    const stand = this.stand as Stand;
    // The frames whose anchors the step-in reads are baked on the same budget as a drawn frame's.
    this.frames.deadline = performance.now() + BAKE_MS;
    const prev = this.world && this.world.tick === world.tick - 1 ? this.world : null;
    const tick = world.tick;
    const left = leftOf(world);
    const top = topOf(world);
    const city = stand.landing.city;
    const [CW] = CITIES[stand.size].hull;

    this.struck = new Set(message.blows.map((b) => b.target));
    this.strikes = new Map();
    this.tickBlows = message.blows;
    for (const b of message.blows) this.strikes.set(b.by, b.target);
    this.took = new Map(message.takes.map((t) => [t.actor, t.drop]));
    this.taken = takenSince(
      prev?.drops ?? [],
      message.takes.map((t) => t.drop),
      tick,
      this.taken,
    );
    this.calls = callsAfter(this.calls, this.callQueue, message.calls ?? [], tick, (id) => {
      const p = this.plates.get(id);
      return (
        !!p && p.anchored === true && p.slot !== undefined && !p.hidden && (p.still ?? HOLD) < HOLD
      );
    });

    const byId = new Map(world.actors.map((a) => [a.id, a]));
    const prevById = new Map((prev?.actors ?? []).map((a) => [a.id, a]));
    this.orders.clear();
    this.members.clear();
    const out = world.actors.filter((a) => a.kind === ADVENTURER && a.hp > 0 && !a.down);
    const packs = new Map((world.plate?.packs ?? []).map((p) => [p.id, p]));

    // Kills: monsters in the last message that aren't in this one, but for those the black took.
    if (prev) {
      const ct = tick - cycle.start;
      const front = ct >= SIGHTING && !this.transit ? frontOf(stand.landing) : null;
      // The last message's leaders: a leader killed with the rest of its pack is gone from this
      // one's packs.
      const leaders = new Set((prev.plate?.packs ?? []).map((pk) => pk.leader));
      for (const a of prev.actors) {
        if (a.kind === ADVENTURER || byId.has(a.id)) continue;
        const lx = a.x - left;
        const ly = a.y - top;
        if (front && lx >= 0 && ly >= 0 && lx < front.width && ly < front.height)
          if (takenAt(front, ly * front.width + lx, 0) <= ct) continue;
        const m = this.mem.get(a.id);
        const fam = familyOf((kindOf(prev, a).rank ?? "fodder") as Rank);
        let bx = m?.lastX ?? lx + 0.5;
        let by = m?.lastY ?? ly + 0.5;
        // Knocked back from whoever killed it, so the fight isn't drawn standing on its bodies.
        const blow = message.blows.find((b) => b.target === a.id);
        const killer = blow ? this.mem.get(blow.by) : undefined;
        if (killer) {
          const dx = bx - killer.lastX;
          const dy = by - killer.lastY;
          const far = Math.hypot(dx, dy);
          if (far > 1e-3) {
            bx += (dx / far) * KNOCK_BACK;
            by += (dy / far) * KNOCK_BACK;
          }
        }
        this.bodies.push({
          id: a.id,
          family: fam,
          x: bx,
          y: by,
          facing: nearestDiagonal(m?.facing ?? "S") as MFacing,
          at: tick,
          build: buildFor(fam, a.id, leaders.has(a.id)),
        });
      }
    } else {
      this.bodies = [];
      this.numbers = [];
    }
    this.bodies = this.bodies.filter((b) => tick - b.at < DEAD_TICKS);
    if (this.bodies.length > MOST_DEAD) this.bodies.splice(0, this.bodies.length - MOST_DEAD);

    // Blows: one number a blow, over the body it struck first, held a few ticks.
    const byStriker = new Map<number, { target: number; value: number; crit: boolean }>();
    for (const b of message.blows) {
      const had = byStriker.get(b.by);
      if (had) {
        had.value += b.amount;
        had.crit ||= b.crit;
      } else byStriker.set(b.by, { target: b.target, value: b.amount, crit: b.crit });
    }
    // Laid out once the camera has moved this tick (`layNumbers`).
    const fresh: Fresh[] = [];
    for (const [by, b] of byStriker) {
      const target = byId.get(b.target) ?? prevById.get(b.target);
      if (!target) continue;
      const m = this.mem.get(b.target);
      const striker = this.mem.get(by);
      const citizen = target.kind === ADVENTURER;
      const x = m?.lastX ?? target.x - left + 0.5;
      const y = m?.lastY ?? target.y - top + 0.5;
      fresh.push({
        x,
        y,
        // The height it was drawn at: on the deck its place is drawn moved, so the height of
        // the drawn place can be the wrong one.
        z: m?.lastZ ?? this.zAt(x, y),
        text: String(b.value),
        crit: b.crit,
        lift: citizen
          ? this.px + 4
          : (standingHeight(familyOf((kindOf(prev ?? world, target).rank ?? "fodder") as Rank)) *
              this.px) /
              250 +
            4,
        fromX: striker?.lastX ?? x,
        fromY: striker?.lastY ?? y,
      });
    }
    this.numbers = this.numbers.filter((n) => tick - n.at < NUMBER_TICKS);

    // Where everyone was drawn at the end of the last tick, before anything changes.
    const ends = new Map<number, [number, number, number]>();
    if (prev)
      for (const a of prev.actors) if (this.mem.has(a.id)) ends.set(a.id, this.placeOf(a, 1));
    this.holds.begin(tick);
    for (const a of world.actors) {
      const lx = a.x - left;
      const ly = a.y - top;
      const far = ly === city.y - 1 && lx >= city.x && lx < city.x + CW;
      const m = this.memoryOf(a);
      const citizen = a.kind === ADVENTURER;
      const fam = citizen ? null : familyOf((kindOf(world, a).rank ?? "fodder") as Rank);
      // Big bodies take the middle seat; a fodder and a citizen take what's free.
      const sat = this.holds.at(a.id);
      // Keyed on the world's tiles, which stay put at the plant and lift-off while the stand's move.
      const seat = this.holds.seat(a.id, a.x, a.y, far && citizen);
      // The step: a new one starts when the countdown goes up or the tile changes.
      const was = prevById.get(a.id);
      if (sat && was && was.x === a.x && was.y === a.y && sat !== seat) this.stats.seatShifts++;
      if (a.moveTicksLeft > 0) {
        if (!was || a.moveTicksLeft > was.moveTicksLeft || a.x !== was.x || a.y !== was.y) {
          m.stepAt = tick;
          m.stepLen = Math.max(a.moveTicksLeft, was ? 1 : stepTicks(world, a));
          m.steps++;
        }
      }
      // The facing: the blow's aim while winding up or striking, the way it steps while walking.
      const [ax, ay] = DIRECTIONS[a.aim] ?? [0, 1];
      if (a.windup > 0 || this.strikes.has(a.id)) m.facing = facingOf(ax, ay, m.facing);
      else if (a.moveTicksLeft > 0) m.facing = facingOf(a.x - a.fromX, a.y - a.fromY, m.facing);
      // Down and up.
      const downed = a.down !== undefined || a.hp <= 0 || onLine(a.winch, tick);
      if (downed && m.downAt === null) m.downAt = a.down?.at ?? tick;
      if (!downed && m.downAt !== null) {
        m.downAt = null;
        m.upAt = tick;
      }
      // Its blow landed: held two ticks for a crit, or a kill above fodder.
      const target = this.strikes.get(a.id);
      if (target !== undefined) {
        const victim = byId.get(target);
        const killed = !victim || victim.hp <= 0;
        const tRank = victim ?? prevById.get(target);
        const aboveFodder =
          tRank !== undefined &&
          tRank.kind !== ADVENTURER &&
          (kindOf(prev ?? world, tRank).rank ?? "fodder") !== "fodder";
        m.landedAt = tick;
        m.blows++;
        m.landedHeld =
          message.blows.some((b) => b.by === a.id && b.crit) || (killed && aboveFodder);
      }
      if (citizen) this.chooseCitizen(a, m, world, stand);
      else this.chooseMonster(a, m, fam as Family, world, packs, out);
    }
    this.holds.end();
    for (const id of [...this.mem.keys()])
      if (!byId.has(id)) {
        this.mem.delete(id);
        this.dresses.delete(id);
        this.prevDrawn.delete(id);
      }

    this.world = world;
    // Where the sim puts someone can jump within a tick (a step cut short by a swing puts it on
    // the tile it was stepping onto). Short of a relocation, the drawing carries on from where it
    // was and catches up at most MOST_CARRY a tick.
    for (const a of world.actors) {
      const m = this.mem.get(a.id) as Memory;
      const end = ends.get(a.id);
      m.carryFrom = [0, 0];
      m.carry = [0, 0];
      // The step-in and the crowd's shift start this tick where they ended the last (`reachOf`
      // and `layCrowds` set their new ends).
      m.reachFrom = m.reach;
      m.shiftFrom = m.shift;
      if (!end) continue;
      const raw = this.placeOf(a, 0);
      const dx = end[0] - raw[0];
      const dy = end[1] - raw[1];
      const far = Math.hypot(dx, dy);
      if (far < 1e-6 || far > RELOCATE) continue;
      const k = Math.max(0, 1 - MOST_CARRY / far);
      m.carryFrom = [dx, dy];
      m.carry = [dx * k, dy * k];
    }
    // Positions at the tick, for the camera and the plates.
    const at = new Map<number, [number, number, number]>();
    for (const a of world.actors) at.set(a.id, this.placeOf(a, 0));
    for (const a of world.actors) {
      const m = this.mem.get(a.id) as Memory;
      const p = at.get(a.id) as [number, number, number];
      m.lastX = p[0];
      m.lastY = p[1];
      m.lastZ = p[2];
    }
    if (this.transit) this.holdCamera(world);
    else this.aimCamera(world, at);
    // Citizens standing aboard spread over the deck, and fodder standing still heaped.
    this.layCrowds(world);
    // The anchors: step-ins toward the site, the body or the drop, and for citizens in a fight
    // on the ground the stand-off from the bodies round them. Monsters first, so the stand-off
    // reads where they end the tick.
    for (const a of world.actors) if (a.kind !== ADVENTURER) this.reachOf(a, world, at);
    const standStart = performance.now();
    const stood = this.standOffs(world);
    this.stats.standMs.push(performance.now() - standStart);
    if (this.stats.standMs.length > 600) this.stats.standMs.shift();
    for (const a of world.actors)
      if (a.kind === ADVENTURER && !stood.has(a.id)) this.reachOf(a, world, at);
    this.layNumbers(fresh, world, at);
    if (this.lettering) {
      this.readTags(world);
      this.layNames(world, at);
    }
    // Forget the frames of looks no one here wears, now and then.
    if (tick % 50 === 0) {
      const worn = new Set<string>();
      for (const a of world.actors) if (a.kind === ADVENTURER) worn.add(dressKey(this.dressOf(a)));
      this.frames.forgetLooks(worn);
    }
  }

  private memoryOf(a: Actor): Memory {
    let m = this.mem.get(a.id);
    if (!m) {
      const left = this.world ? leftOf(this.world) : 0;
      const top = this.world ? topOf(this.world) : 0;
      m = {
        facing: "S",
        stepAt: -1,
        stepLen: 1,
        steps: a.id,
        downAt: null,
        upAt: null,
        landedAt: null,
        landedHeld: false,
        blows: 0,
        pose: "stand",
        row: "stand",
        reachFrom: [0, 0],
        reach: [0, 0],
        carryFrom: [0, 0],
        carry: [0, 0],
        shiftFrom: [0, 0],
        shift: [0, 0],
        laid: false,
        deckAt: null,
        deckTile: -1,
        wake: 0,
        wakeAt: -100,
        lostAt: null,
        lastX: a.x - left + 0.5,
        lastY: a.y - top + 0.5,
        lastZ: this.zAt(a.x - left + 0.5, a.y - top + 0.5),
        namedAt: -1_000_000,
        target: null,
        blow: "contact",
        stood: null,
        chosen: null,
      };
      this.mem.set(a.id, m);
    }
    return m;
  }

  /**
   * What a citizen is drawn wearing: the colours its name picks and the gear the sim gives it,
   * worked out once a tick and kept while neither changes.
   */
  private dressOf(a: Actor): Dress {
    const had = this.dresses.get(a.id);
    if (had?.actor === a) return had.dress;
    const gear = gearOfActor(a);
    const key = gearKey(gear);
    const dress: Dress =
      had && had.name === a.name && had.key === key ? had.dress : { look: lookOf(a.name), gear };
    this.dresses.set(a.id, { actor: a, name: a.name, key, dress });
    return dress;
  }

  private chooseCitizen(a: Actor, m: Memory, world: World, stand: Stand): void {
    const tick = world.tick;
    const site = a.work ? stand.sites[a.work[0]] : undefined;
    const c: CitizenTick = {
      id: a.id,
      downFor: m.downAt === null ? null : tick - m.downAt,
      upFor: m.upAt === null ? null : tick - m.upAt,
      struck: this.struck.has(a.id),
      landedFor: m.landedAt === null ? null : tick - m.landedAt,
      landedHeld: m.landedHeld,
      took: this.took.has(a.id),
      windup: a.windup,
      recover: a.recover,
      aiding: a.aid !== undefined,
      work: site ? site.kind : null,
      step:
        a.moveTicksLeft > 0
          ? { k: tick - m.stepAt, n: m.stepLen, right: (m.steps + a.id) % 2 === 1 }
          : null,
      carrying: a.haul.length > 0,
      tick,
      family: this.dressOf(a).gear.family,
      blowAt: blowNumber(a.windup, m.landedAt, m.blows),
    };
    const { pose, row } = citizenPose(c);
    m.pose = pose;
    m.row = row;
    m.blow = contactPose(c);
    m.chosen = c;
    // Standing aboard, each faces its own way by id, so the deck is a crowd and not a parade.
    const hull = stand.landing.city;
    const [CW, CH] = CITIES[stand.size].hull;
    const tx = a.x - leftOf(world) - hull.x;
    const ty = a.y - topOf(world) - hull.y;
    // Out on the ground the same, once it has stood STILL_FOR ticks, so a pause between steps
    // doesn't turn it, and a queue on a row of tiles isn't a file.
    const deck = tx >= 0 && tx < CW && ty >= 0 && ty < CH;
    if (row === "stand" && (deck || tick - (m.stepAt + m.stepLen) >= STILL_FOR))
      m.facing = DECK_FACINGS[Math.floor(tileHash(a.id, 5, 978) * DECK_FACINGS.length)] as Facing;
    // Facings for the drawings that aren't drawn in all eight.
    if (row === "kneel" && a.aid) {
      const body = world.actors.find((b) => b.id === a.aid?.target);
      if (body) m.facing = nearestGrid(body.x - a.x, body.y - a.y, m.facing);
    } else if (row === "work" && site) {
      m.facing = nearestGrid(site.x - a.x, site.y - a.y, m.facing);
    } else if (row === "take") {
      const drop = this.took.get(a.id);
      const d = world.drops.find((x) => x.id === drop);
      if (d) m.facing = facingOf(d.x - a.x, d.y - a.y, m.facing);
    }
  }

  private chooseMonster(
    a: Actor,
    m: Memory,
    family: Family,
    world: World,
    packs: Map<number, NonNullable<World["plate"]>["packs"][number]>,
    out: readonly Actor[],
  ): void {
    const tick = world.tick;
    const pack = a.pack > 0 ? packs.get(a.pack) : undefined;
    const want = wantWake(a, pack, out, this.struck.has(a.id) ? tick : undefined, tick);
    const sentinel = pack?.leader === a.id;
    // The holds: up through the alert drawing for at least ALERT_HOLD ticks, the sentinel first
    // and the rest one a tick nearest first; down STAY_UP ticks after losing the quarry, then one
    // every DOWN_EACH ticks.
    const order = pack ? this.packOrder(a, pack.id, world, out) : 0;
    if (want > m.wake) {
      m.lostAt = null;
      if (m.wake === 0 && tick - m.wakeAt >= ALERT_HOLD) {
        m.wake = 1;
        m.wakeAt = tick + order;
      } else if (m.wake === 1 && want === AWAKE && tick - m.wakeAt >= ALERT_HOLD) {
        m.wake = 2;
        m.wakeAt = tick;
      }
    } else if (want < m.wake) {
      if (m.lostAt === null) m.lostAt = tick;
      if (tick - m.lostAt >= STAY_UP + order * DOWN_EACH && tick - m.wakeAt >= ALERT_HOLD) {
        m.wake = (m.wake - 1) as 0 | 1;
        m.wakeAt = tick;
      }
    } else m.lostAt = null;
    if (a.windup > 0 || this.struck.has(a.id)) m.wake = 2;
    const near = out.some((c) => Math.hypot(c.x - a.x, c.y - a.y) <= 9);
    const chosen = monsterPose({
      id: a.id,
      family,
      deadFor: null,
      bit: this.strikes.has(a.id),
      struck: this.struck.has(a.id),
      windup: a.windup,
      step: a.moveTicksLeft > 0 ? { k: tick - m.stepAt, n: m.stepLen } : null,
      wake: m.wake,
      sentinel,
      near,
    });
    if (chosen) {
      m.pose = chosen.pose;
      m.row = chosen.row;
    }
    // At rest, each of a pack lies its own way: a different one of the eight lying drawings
    // (two poses in four facings) for each, by its place in the pack, so no two of a pack are
    // one drawing at one offset (art.md, section 6).
    if (m.wake === 0 && a.moveTicksLeft === 0 && a.windup === 0 && !this.struck.has(a.id)) {
      const [pose, facing] = restDrawing(a.pack, this.restIndex(a, world), a.id);
      m.facing = facing;
      if (m.pose === "rest" || m.pose === "rest-low") m.pose = pose;
    }
    // An awake monster that stands looks at the nearest citizen it sees.
    if (m.wake > 0 && a.moveTicksLeft === 0 && a.windup === 0 && !this.strikes.has(a.id)) {
      let best: Actor | null = null;
      let d = 10;
      for (const c of out) {
        const e = Math.hypot(c.x - a.x, c.y - a.y);
        if (e < d) {
          d = e;
          best = c;
        }
      }
      if (best) m.facing = facingOf(best.x - a.x, best.y - a.y, m.facing);
    }
  }

  /**
   * The crowds' shifts for this tick (crowds.ts): citizens standing aboard spread over the deck,
   * and the members of each fodder pack that stand still heaped. A shift moves at most
   * MOST_CARRY a tick, so no frame moves a figure far, and goes back to nothing once the figure
   * steps or fights.
   */
  private layCrowds(world: World): void {
    const stand = this.stand as Stand;
    const left = leftOf(world);
    const top = topOf(world);
    const { x: hx, y: hy } = stand.landing.city;
    const [CW, CH] = CITIES[stand.size].hull;
    const tile = this.camTo?.aim.tile ?? 20;
    const want = new Map<number, [number, number]>();
    // Where each is now, short of its shift: its tile, its seat and its own offset.
    const base = (a: Actor): [number, number] => {
      const seat = this.holds.at(a.id) ?? [0.5, 0.5];
      const [jx, jy] = jitterOf(a.id);
      return [a.x - left + seat[0] + jx, a.y - top + seat[1] + jy];
    };
    const deck: Placed[] = [];
    const was = new Map<number, readonly [number, number]>();
    const heaps = new Map<number, Placed[]>();
    for (const a of world.actors) {
      const m = this.mem.get(a.id) as Memory;
      const tx = a.x - left;
      const ty = a.y - top;
      const still = a.moveTicksLeft === 0 && a.windup === 0 && a.recover === 0;
      if (a.kind === ADVENTURER) {
        const aboard = tx >= hx && tx < hx + CW && ty >= hy && ty < hy + CH;
        const downed = m.downAt !== null || a.down !== undefined;
        if (aboard && still && !downed && !a.winch) {
          // Laid out where the deck's rows are drawn, on the open deck.
          const [bx, by] = this.drawnAt(...base(a));
          deck.push({ id: a.id, x: bx, y: by });
          const tileKey = ty * 4096 + tx;
          if (m.deckAt && m.deckTile === tileKey) was.set(a.id, m.deckAt);
          m.deckTile = tileKey;
        } else {
          m.deckAt = null;
          m.deckTile = -1;
        }
      } else if (still && a.pack > 0 && !this.struck.has(a.id) && !this.strikes.has(a.id)) {
        // A pack waiting its turn at a fight heaps too, or it stands in a grid of one drawing.
        if (familyOf((kindOf(world, a).rank ?? "fodder") as Rank) !== "fodder") continue;
        const [bx, by] = base(a);
        const list = heaps.get(a.pack);
        if (list) list.push({ id: a.id, x: bx, y: by });
        else heaps.set(a.pack, [{ id: a.id, x: bx, y: by }]);
      }
    }
    if (deck.length > 0) {
      const laid = spreadDeck(
        deck,
        [hx + 0.2, hy + OPEN_ROW + 0.25, hx + CW - 0.2, hy + CH - 0.12],
        tile,
        was,
      );
      for (const f of deck) {
        const p = laid.get(f.id) as [number, number];
        (this.mem.get(f.id) as Memory).deckAt = p;
        want.set(f.id, [p[0] - f.x, p[1] - f.y]);
      }
    }
    for (const bodies of heaps.values()) {
      if (bodies.length < 3) continue;
      const laid = heapOf(bodies, tile);
      for (const b of bodies) {
        const p = laid.get(b.id) as [number, number];
        want.set(b.id, [p[0] - b.x, p[1] - b.y]);
      }
    }
    for (const a of world.actors) {
      const m = this.mem.get(a.id) as Memory;
      const [wx, wy] = want.get(a.id) ?? [0, 0];
      // The first tick a figure is seen on the landing, it takes its place in the crowd whole.
      if (!m.laid) {
        m.laid = true;
        m.shiftFrom = [wx, wy];
        m.shift = [wx, wy];
        continue;
      }
      const dx = wx - m.shiftFrom[0];
      const dy = wy - m.shiftFrom[1];
      const far = Math.hypot(dx, dy);
      const k = far > MOST_CARRY ? MOST_CARRY / far : 1;
      m.shift = [m.shiftFrom[0] + dx * k, m.shiftFrom[1] + dy * k];
    }
  }

  /**
   * This tick's numbers laid out over what each blow struck (numbers.ts): clear of the numbers
   * still standing and of every citizen's head, stepped aside along the blow when the spot is
   * taken, and left out when there is nowhere. At most MOST_NUMBERS stand, the oldest going.
   */
  private layNumbers(
    fresh: readonly Fresh[],
    world: World,
    at: Map<number, [number, number, number]>,
  ): void {
    if (!this.lettering || fresh.length === 0) return;
    const v = this.viewAt(0);
    const boxOf = (n: Number_): Box => {
      const [sx, sy] = toScreen(v, n.x, n.y, n.z);
      return [sx + n.dx, sy + n.dy, sx + n.dx + n.w, sy + n.dy + n.h];
    };
    const taken: Box[] = this.numbers.map(boxOf);
    // A number never lies over a den's lettering (art.md, section 11).
    for (const l of this.denLabels(v)) taken.push(l.box);
    const heads: Box[] = [];
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const p = at.get(a.id);
      if (!p) continue;
      const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
      heads.push(this.headBox(sx, sy));
    }
    // Nor over a blow: the striker's figure and its target's body.
    heads.push(...this.blowBoxes);
    for (const f of fresh) {
      const s = this.textSprite(f.text, f.crit ? 22 : 18, false);
      const [sx, sy] = toScreen(v, f.x, f.y, f.z);
      const [fx, fy] = toScreen(v, f.fromX, f.fromY, f.z);
      const spot = placeNumber(
        sx,
        sy,
        f.lift,
        [sx - fx, sy - fy],
        s.r.w,
        s.r.h,
        taken,
        heads,
        W,
        H,
      );
      if (!spot) continue;
      const n: Number_ = {
        x: f.x,
        y: f.y,
        z: f.z,
        text: f.text,
        crit: f.crit,
        at: world.tick,
        dx: spot[0],
        dy: spot[1],
        w: s.r.w,
        h: s.r.h,
      };
      this.numbers.push(n);
      taken.push(boxOf(n));
    }
    if (this.numbers.length > MOST_NUMBERS)
      this.numbers.splice(0, this.numbers.length - MOST_NUMBERS);
  }

  /** Each pack's members by id, for the lying drawings; worked out once a pack a tick. */
  private members = new Map<number, number[]>();

  /** A monster's place among its pack's members, by id. */
  private restIndex(a: Actor, world: World): number {
    if (a.pack <= 0) return 0;
    let ids = this.members.get(a.pack);
    if (!ids) {
      ids = world.actors
        .filter((b) => b.pack === a.pack)
        .map((b) => b.id)
        .sort((p, q) => p - q);
      this.members.set(a.pack, ids);
    }
    return Math.max(0, ids.indexOf(a.id));
  }

  /** Each pack's wake order this tick, by monster id; worked out once a pack a tick. */
  private orders = new Map<number, Map<number, number>>();

  /** A monster's place in its pack's wake order: nearest a citizen first. */
  private packOrder(a: Actor, pack: number, world: World, out: readonly Actor[]): number {
    let order = this.orders.get(pack);
    if (!order) {
      const dist = new Map<number, number>();
      const members = world.actors.filter((b) => b.pack === pack);
      for (const b of members)
        dist.set(
          b.id,
          out.reduce((d, c) => Math.min(d, Math.hypot(c.x - b.x, c.y - b.y)), 1e9),
        );
      members.sort(
        (p, q) => (dist.get(p.id) as number) - (dist.get(q.id) as number) || p.id - q.id,
      );
      order = new Map(members.map((b, i) => [b.id, i]));
      this.orders.set(pack, order);
    }
    return order.get(a.id) ?? 0;
  }

  // -------------------------------------------------------------------------
  // Places

  /** Height off the ground at a tile position: the deck, along the ramp, or the ground. */
  private zAt(x: number, y: number): number {
    const stand = this.stand;
    const world = this.world;
    if (!stand) return 0;
    const [CW, CH] = CITIES[stand.size].hull;
    const rx = x - stand.landing.city.x;
    const ry = y - stand.landing.city.y;
    // Landed, the deck is up by the hull's ride while it settles (under `?3d`); in transit the
    // city's view carries the ride.
    if (rx >= 0 && rx <= CW && ry >= 0 && ry <= CH) return DECK_Z + (this.transit ? 0 : this.ride);
    const side = world?.cycle && rampDown(world.cycle, world.tick) ? stand.landing.rampSide : null;
    if (!side) return 0;
    const half = RAMP_WIDTH / 2 + 0.5;
    const cx = (CW >> 1) + 0.5;
    const cy = (CH >> 1) + 0.5;
    const down = (along: number): number => DECK_Z * Math.max(0, Math.min(1, 1 - along / 2));
    if (side === "south" && ry > CH && ry < CH + 2 && Math.abs(rx - cx) <= half)
      return down(ry - CH);
    if (side === "north" && ry < 0 && ry > -2 && Math.abs(rx - cx) <= half) return down(-ry);
    if (side === "east" && rx > CW && rx < CW + 2 && Math.abs(ry - cy) <= half)
      return down(rx - CW);
    if (side === "west" && rx < 0 && rx > -2 && Math.abs(ry - cy) <= half) return down(-rx);
    return 0;
  }

  /**
   * Where an actor stands `f` of a tick after the last message: its tile position and height.
   * Without `reach`, the step-in and stand-off are left out.
   */
  private placeOf(a: Actor, f: number, reach = true): [number, number, number] {
    const world = this.world as World;
    const left = leftOf(world);
    const top = topOf(world);
    const seat = this.holds.at(a.id) ?? [0.5, 0.5];
    let x = a.x - left + seat[0];
    let y = a.y - top + seat[1];
    const m = this.mem.get(a.id);
    // On the winch line: drawn up the rope toward the drum as the sim winds it.
    if (a.winch && onLine(a.winch, world.tick) && this.stand) {
      const done = Math.max(
        0,
        Math.min(1, (world.tick - a.winch.at + f) / Math.max(1, a.winch.ticks)),
      );
      const sx = a.winch.x - left + 0.5;
      const sy = a.winch.y - top + 0.5;
      const [dx, dy, dz] = this.winchPoint();
      x = sx + (dx - sx) * done;
      y = sy + (dy - sy) * done;
      return [x, y, dz * done];
    }
    // The middle of the tile it stands on, or of the step it is taking: which side of the hull's
    // edge it is on. The seat and the offsets below never carry it across.
    let cx = a.x - left + 0.5;
    let cy = a.y - top + 0.5;
    if (a.moveTicksLeft > 0 && m) {
      const far = Math.max(Math.abs(a.x - a.fromX), Math.abs(a.y - a.fromY));
      if (far <= RELOCATE) {
        const from = this.holds.from(a.id) ?? seat;
        const fx = a.fromX - left + from[0];
        const fy = a.fromY - top + from[1];
        const len = Math.max(1, m.stepLen);
        const done = Math.max(0, Math.min(1, (len - a.moveTicksLeft + f) / len));
        x = fx + (x - fx) * done;
        y = fy + (y - fy) * done;
        cx = a.fromX - left + 0.5 + (a.x - a.fromX) * done;
        cy = a.fromY - top + 0.5 + (a.y - a.fromY) * done;
      }
    }
    // Spacing that differs by id, so a file of figures on a row of tiles isn't at even offsets.
    const [jx, jy] = jitterOf(a.id);
    x += jx;
    y += jy;
    [x, y] = this.sideOf(cx, cy, x, y);
    // The height from where the sim has it; then the deck's rows drawn on the open deck, and
    // what was worked out where it is drawn: the step-in, the catch-up and the crowd's shift.
    const z = this.zAt(x, y);
    const [simX, simY] = [x, y];
    // Aboard the 3D city when the 3D renderer draws the frame, with the crowd's spread along the
    // deck carried along its floors (not across, where the deck's rows pick the floor); the
    // first transit, before there is 3D land to walk over, is drawn in 2D on the old deck.
    if (z > 0.01 && this.drawn3()) {
      const along = m ? m.shiftFrom[0] + (m.shift[0] - m.shiftFrom[0]) * f : 0;
      const s = this.aboard(simX + along, simY, z, f);
      if (s) return s;
    }
    [x, y] = this.drawnAt(x, y);
    if (m) {
      if (reach) {
        x += m.reachFrom[0] + (m.reach[0] - m.reachFrom[0]) * f;
        y += m.reachFrom[1] + (m.reach[1] - m.reachFrom[1]) * f;
      }
      x += m.carryFrom[0] + (m.carry[0] - m.carryFrom[0]) * f;
      y += m.carryFrom[1] + (m.carry[1] - m.carryFrom[1]) * f;
      x += m.shiftFrom[0] + (m.shift[0] - m.shiftFrom[0]) * f;
      y += m.shiftFrom[1] + (m.shift[1] - m.shiftFrom[1]) * f;
    }
    return this.keepSide(simX, simY, x, y, z);
  }

  /**
   * Where the 3D city draws someone the sim stands aboard at (x, y), `z` up as the old deck had
   * it, `f` of a tick on: on a floor's front two tiles, the terrace, or the ramp (`aboardSpot`),
   * up by the body's lift. In transit the city's view carries the walk's ride, so only the rest
   * of the lift is added here. Null for someone not aboard.
   */
  private aboard(x: number, y: number, z: number, f: number): [number, number, number] | null {
    const stand = this.stand;
    const world = this.world;
    if (!stand || !world) return null;
    const side = world.cycle && rampDown(world.cycle, world.tick) ? stand.landing.rampSide : null;
    const { x: hx, y: hy } = stand.landing.city;
    const s = aboardSpot(stand.size, side, x - hx, y - hy, z);
    if (!s) return null;
    return [s[0] + hx, s[1] + hy, s[2] + this.aboardLift(world, f)];
  }

  /**
   * How far up the 3D city's body stands, `f` of a tick on, beyond what the city's view already
   * carries: in transit the view carries the walk's ride, so only the rest of the lift.
   */
  private aboardLift(world: World, f: number): number {
    const t = this.transit;
    if (!t) return bodyLift(this.ride);
    const ride = rideAt(t.walk, world.tick + f - t.plant);
    return bodyLift(ride) - ride;
  }

  /** Whether a point on the landing, in tiles, is over the hull's footprint. */
  private inHull(x: number, y: number): boolean {
    const stand = this.stand as Stand;
    const [W, H] = CITIES[stand.size].hull;
    const { x: hx, y: hy } = stand.landing.city;
    return x >= hx && x <= hx + W && y >= hy && y <= hy + H;
  }

  /**
   * A point moved, if it must be, to the side of the hull's edge that (cx, cy) is on: inside
   * the footprint when (cx, cy) is aboard, else just past the edge it is nearest outside.
   */
  private sideOf(cx: number, cy: number, x: number, y: number): [number, number] {
    const stand = this.stand;
    if (!stand) return [x, y];
    const [W, H] = CITIES[stand.size].hull;
    const { x: hx, y: hy } = stand.landing.city;
    const e = 0.02;
    if (this.inHull(cx, cy))
      return [Math.max(hx + e, Math.min(hx + W - e, x)), Math.max(hy + e, Math.min(hy + H - e, y))];
    if (!this.inHull(x, y)) return [x, y];
    if (cx < hx) return [hx - e, y];
    if (cx > hx + W) return [hx + W + e, y];
    if (cy < hy) return [x, hy - e];
    return [x, hy + H + e];
  }

  /**
   * A drawn place kept on the same side of the hull's edge as the sim's: on the open deck for
   * someone aboard, and off the hull's footprint for someone on the ground. A crowd's shift
   * catches up over a few ticks after a figure changes tiles, and could otherwise carry it off
   * the deck's rim or under the deck for those ticks. Someone on the ramp who still carries the
   * shift from where they stood on the deck is drawn on the open deck while that holds them
   * over the hull, and on the ramp's treads, at their height, once it has them past the rim.
   */
  private keepSide(
    simX: number,
    simY: number,
    x: number,
    y: number,
    z: number,
  ): [number, number, number] {
    const stand = this.stand;
    if (!stand) return [x, y, z];
    const [W, H] = CITIES[stand.size].hull;
    const { x: hx, y: hy } = stand.landing.city;
    const onDeck = (): [number, number, number] => [
      Math.max(hx, Math.min(hx + W, x)),
      Math.max(hy + OPEN_ROW + 0.1, Math.min(hy + H - 0.05, y)),
      DECK_Z,
    ];
    if (this.inHull(simX, simY)) return onDeck();
    if (z > 0) {
      if (this.inHull(x, y)) return onDeck();
      const world = this.world;
      const side =
        world?.cycle && rampDown(world.cycle, world.tick) ? stand.landing.rampSide : null;
      const q = side ? rampAt(stand.size, side, x - hx, y - hy) : null;
      return q ? [q[0] + hx, q[1] + hy, q[2]] : [x, y, z];
    }
    if (this.inHull(x, y)) {
      // On the ground: out past the nearest edge.
      const out = [x - hx, hx + W - x, y - hy, hy + H - y];
      const k = out.indexOf(Math.min(...out));
      if (k === 0) x = hx - 0.05;
      else if (k === 1) x = hx + W + 0.05;
      else if (k === 2) y = hy - 0.05;
      else y = hy + H + 0.05;
    }
    return [x, y, z];
  }

  /**
   * Where a point the sim has at (x, y) on the landing is drawn: on the deck, its row drawn on
   * the open deck south of the houses, and blended back down an east or west ramp (`deckAt`).
   */
  private drawnAt(x: number, y: number): [number, number] {
    const stand = this.stand;
    const world = this.world;
    if (!stand) return [x, y];
    const side = world?.cycle && rampDown(world.cycle, world.tick) ? stand.landing.rampSide : null;
    const { x: hx, y: hy } = stand.landing.city;
    const [dx, dy] = deckAt(stand.size, side, x - hx, y - hy);
    return [dx + hx, dy + hy];
  }

  /**
   * The step-in for this tick (the art brief on #753, "Anchors"): a contact frame's tip on what
   * it strikes, a worker's work anchor on its site, a helper's hands on the body and a pickup's
   * hand at the drop, each reached over the wind-up and given back over the recovery, inside
   * the actor's own tile.
   */
  private reachOf(a: Actor, world: World, at: Map<number, [number, number, number]>): void {
    const m = this.mem.get(a.id) as Memory;
    m.reachFrom = m.reach;
    const v = this.viewAt(0);
    const here = at.get(a.id) as [number, number, number];
    // The point the anchor wants, on screen, and the anchor's offset in the frame from its feet.
    let goal: [number, number] | null = null;
    let anchor: readonly [number, number] | null = null;
    let share = 1;
    const citizen = a.kind === ADVENTURER;
    const struckPoint = (id: number): [number, number] | null => {
      // A killed monster is gone from the world on the tick the blow lands, and lies where it
      // was drawn: its body is the struck point then, and on the second tick of a held contact.
      const dead = this.bodies.find(
        (b) => b.id === id && (b.at === world.tick || b.at === world.tick - 1),
      );
      if (dead) {
        const [sx, sy] = toScreen(v, dead.x, dead.y, 0);
        return [sx, sy - (standingHeight(dead.family) * this.px) / 250 / 2];
      }
      const t = world.actors.find((b) => b.id === id);
      const p = at.get(id);
      if (!t || !p) return null;
      const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
      const tall =
        t.kind === ADVENTURER
          ? this.px * 0.55
          : (standingHeight(familyOf((kindOf(world, t).rank ?? "fodder") as Rank)) * this.px) /
            250 /
            2;
      return [sx, sy - tall];
    };
    this.aimOf(a, world, m);
    const target = m.target;
    // A monster biting a citizen who stood off the bodies round it last tick keeps its seat:
    // the stand-off has them face to face.
    const faced = !citizen && target !== null && this.mem.get(target)?.stood != null;
    if (
      !faced &&
      target !== null &&
      target !== undefined &&
      (a.windup > 0 || a.recover > 0 || this.strikes.has(a.id))
    ) {
      goal = struckPoint(target);
      const s = citizen ? this.frames.citizen(this.dressOf(a), m.blow, m.facing, this.px, 3) : null;
      anchor = s?.tip ? [s.tip[0] - s.ax, s.tip[1] - s.ay] : null;
      if (!citizen) {
        const fam = familyOf((kindOf(world, a).rank ?? "fodder") as Rank);
        const bite = this.biteOf(fam, m.facing as MFacing);
        anchor = bite;
      }
      const kind = kindOf(world, a);
      if (a.windup > 0)
        share = Math.max(0, Math.min(1, 1 - (a.windup - 1) / Math.max(1, kind.windup)));
      else if (!this.strikes.has(a.id) && a.recover > 0)
        share = Math.max(0, Math.min(1, a.recover / Math.max(1, kind.recovery)));
    } else if (citizen && m.row === "work" && a.work && this.stand) {
      const place = this.stand.sitePlaces[a.work[0]];
      if (place) {
        const d = this.frames.drawing(placeDrawing(this.siteKind(place, world), place.build, PX));
        const g = (d.works as Record<string, readonly [number, number]> | null)?.[m.facing];
        if (g) {
          const [px, py] = toScreen(v, place.x, place.y);
          goal = [px - d.ax + g[0], py - d.ay + g[1]];
        }
        const s = this.frames.citizen(
          this.dressOf(a),
          m.pose as Pose,
          m.facing,
          PX,
          this.loadFor(a),
        );
        anchor = s?.work ? [s.work[0] - s.ax, s.work[1] - s.ay] : null;
      }
    } else if (citizen && m.row === "kneel" && a.aid) {
      const body = at.get(a.aid.target);
      if (body) {
        const [bx, by] = toScreen(v, body[0], body[1], body[2]);
        goal = [bx, by - 4];
      }
      const s = this.frames.citizen(
        this.dressOf(a),
        m.pose as Pose,
        m.facing,
        this.px,
        this.loadFor(a),
      );
      anchor = s?.hand ? [s.hand[0] - s.ax, s.hand[1] - s.ay] : null;
    } else if (citizen && m.row === "take") {
      const drop = world.drops.find((d) => d.id === this.took.get(a.id));
      if (drop) {
        const [dx, dy] = toScreen(v, drop.x - leftOf(world) + 0.5, drop.y - topOf(world) + 0.5);
        goal = [dx, dy];
      }
      const s = this.frames.citizen(
        this.dressOf(a),
        m.pose as Pose,
        m.facing,
        this.px,
        this.loadFor(a),
      );
      anchor = s?.hand ? [s.hand[0] - s.ax, s.hand[1] - s.ay] : null;
    }
    if (!goal || !anchor) {
      // Nothing to reach for: the step-in eases back to the seat under the same cap.
      const far = Math.hypot(m.reachFrom[0], m.reachFrom[1]);
      const k = far > MOST_REACH ? 1 - MOST_REACH / far : 0;
      m.reach = [m.reachFrom[0] * k, m.reachFrom[1] * k];
      return;
    }
    // Where the feet would have to be, as a move in tiles, kept inside the actor's own tile.
    const [fx, fy] = toScreen(v, here[0] - m.reach[0], here[1] - m.reach[1], here[2]);
    const dpx = goal[0] - anchor[0] - fx;
    const dpy = goal[1] - anchor[1] - fy;
    const dyT = dpy / (DEPTH * v.tile);
    const dxT = dpx / v.tile + SHEAR * dyT;
    const left = leftOf(world);
    const top = topOf(world);
    const baseX = here[0] - m.reach[0];
    const baseY = here[1] - m.reach[1];
    const tx = a.x - left;
    const ty = a.y - top;
    const cx = Math.max(tx + 0.06, Math.min(tx + 0.94, baseX + dxT));
    const cy = Math.max(ty + 0.06, Math.min(ty + 0.94, baseY + dyT));
    const want: [number, number] = [(cx - baseX) * share, (cy - baseY) * share];
    // A tick's move of the step-in is kept under MOST_REACH, so no frame moves a figure far.
    const dx = want[0] - m.reachFrom[0];
    const dy = want[1] - m.reachFrom[1];
    const far = Math.hypot(dx, dy);
    const k = far > MOST_REACH ? MOST_REACH / far : 1;
    m.reach = [m.reachFrom[0] + dx * k, m.reachFrom[1] + dy * k];
  }

  /**
   * What an actor's blow is aimed at: what it struck on the tick it lands, and while it winds up
   * the first foe along its aim, within its reach; kept through its recovery.
   */
  private aimOf(a: Actor, world: World, m: Memory): void {
    if (this.strikes.has(a.id)) m.target = this.strikes.get(a.id) as number;
    else if (a.windup > 0) m.target = this.aimedAt(a, world) ?? m.target;
    else if (a.recover === 0) m.target = null;
  }

  /**
   * Citizens on the ground, standing, fighting, walking or down, moved off the monsters' bodies
   * round them and off one another (standoff.ts). Every other citizen on the ground (at work,
   * kneeling or taking) is in the layout as the box it is drawn in, which the rest keep off.
   * Sets their step-in to the stand-off, eased at most STAND_STEP px a tick, and draws one
   * who moves to a new spot outside a blow on the walk drawing. Turns a striker to face what it
   * strikes from where it is drawn, and a monster to face the citizen it bites. Notes each
   * blow's boxes for the numbers and plates. Returns the ids it placed.
   */
  private standOffs(world: World): Set<number> {
    const placed = new Set<number>();
    this.blowBoxes = [];
    this.monsterBoxes = [];
    if (!this.stand) return placed;
    const v = this.viewAt(1);
    const leaders = new Set((world.plate?.packs ?? []).map((pk) => pk.leader));
    const feetOf = (a: Actor, reach = true): [number, number] => {
      const p = this.placeOf(a, 1, reach);
      return toScreen(v, p[0], p[1], p[2]);
    };
    // Every monster standing, as its feet and its body's box on screen where it ends the tick;
    // and, for the layout, the box it is drawn over across the tick, from where the last one
    // ended to where this one ends, so a citizen isn't sent back onto a body that a one-tick
    // change of pose drew smaller, or across ground a body walks through.
    const bodies: Box[] = [];
    const swept: Box[] = [];
    const lastBody = this.lastBody;
    this.lastBody = new Map();
    const monsters = new Map<number, { feet: [number, number]; box: Box }>();
    for (const a of world.actors) {
      if (a.kind === ADVENTURER || a.hp <= 0) continue;
      const m = this.mem.get(a.id);
      if (!m) continue;
      const fam = familyOf((kindOf(world, a).rank ?? "fodder") as Rank);
      const build = buildFor(fam, a.id, leaders.has(a.id));
      const [x0, y0, x1, y1] = monsterBox(fam, m.pose, m.facing as MFacing, build);
      const feet = feetOf(a);
      const box: Box = [feet[0] + x0, feet[1] + y0, feet[0] + x1, feet[1] + y1];
      bodies.push(box);
      // A body that jumped, or a camera that cut, starts afresh.
      const had = lastBody.get(a.id);
      const was =
        had && Math.abs(had[0] - box[0]) < SWEPT_MOST && Math.abs(had[3] - box[3]) < SWEPT_MOST
          ? had
          : undefined;
      swept.push(
        was
          ? [
              Math.min(box[0], was[0]),
              Math.min(box[1], was[1]),
              Math.max(box[2], was[2]),
              Math.max(box[3], was[3]),
            ]
          : box,
      );
      this.lastBody.set(a.id, box);
      monsters.set(a.id, { feet, box });
      this.monsterBoxes.push({ key: `m${a.id}`, box });
    }
    const fighters: Fighter[] = [];
    const fixed: Box[] = [];
    const downed = new Set<number>();
    const struck = new Map<number, { feet: [number, number]; box: Box }>();
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const m = this.mem.get(a.id);
      if (!m) continue;
      this.aimOf(a, world, m);
      const fighting =
        m.target !== null && (a.windup > 0 || a.recover > 0 || this.strikes.has(a.id));
      const winched = onLine(a.winch, world.tick);
      const up = a.hp > 0 && !a.down && !winched;
      const busy = m.row === "work" || m.row === "kneel" || m.row === "take";
      const sim = this.placeOf(a, 0, false);
      const ground = sim[2] <= 0.01 && !this.inHull(sim[0], sim[1]);
      const lying = !up && !winched;
      // Someone who falls on the ground lies where they fell, as a lying box laid out with the
      // rest, so the body doesn't slide back over the ground, and is eased off a monster's body
      // or another citizen it falls on.
      if (lying && ground) {
        m.stood = null;
        downed.add(a.id);
        const [x, y] = feetOf(a, false);
        fighters.push({ id: a.id, x, y, held: toPx(v, m.reachFrom), from: null, box: LYING });
        continue;
      }
      if (!up || busy || !ground) {
        m.stood = null;
        // Off the ground the step-in holds.
        if (lying) {
          m.reach = m.reachFrom;
          placed.add(a.id);
        }
        // Workers, helpers and takers are kept clear of where they are drawn.
        if (ground && !winched) {
          const [x, y] = feetOf(a);
          fixed.push(figureAt(x, y));
        }
        continue;
      }
      // One walking out of a fight steps round bodies and other citizens, and holds no spot.
      const walking = a.moveTicksLeft > 0 && !fighting;
      const target = fighting && m.target !== null ? monsters.get(m.target) : undefined;
      if (target) struck.set(a.id, target);
      // Between blows it still keeps within reach of what it fights.
      const aim = !walking && m.target !== null ? monsters.get(m.target) : undefined;
      const [x, y] = feetOf(a, false);
      fighters.push({
        id: a.id,
        x,
        y,
        held: toPx(v, m.reachFrom),
        from: aim?.feet ?? null,
        target: aim?.box ?? null,
        walking,
      });
    }
    const offs = standOff(fighters, swept, fixed);
    const rooms = bodies.map(roomOf);
    const ends = new Map<number, Box>();
    const lyingAt: Box[] = [];
    const strikers = new Set<number>();
    for (const f of fighters) {
      const m = this.mem.get(f.id) as Memory;
      const [dx, dy] = offs.get(f.id) ?? [0, 0];
      m.stood = dx === 0 && dy === 0 ? null : [dx, dy];
      // This tick's move on screen from where the last one ended, eased to STAND_STEP.
      const [fx, fy] = toPx(v, m.reachFrom);
      const [ox, oy] = easeTo(f, [fx, fy], [dx, dy], rooms);
      const step = Math.hypot(ox - fx, oy - fy);
      m.reach = toTiles(v, ox, oy);
      placed.add(f.id);
      const [ex, ey] = [f.x + ox, f.y + oy];
      if (downed.has(f.id)) {
        lyingAt.push([ex + LYING[0], ey + LYING[1], ex + LYING[2], ey + LYING[3]]);
        continue;
      }
      ends.set(f.id, figureAt(ex, ey));
      // Moving to a spot outside a blow, it walks there, facing the way it goes.
      if (m.row === "stand" && m.chosen && step > WALK_OVER) {
        const n = STAND_STRIDE;
        const tick = world.tick;
        const right = (Math.floor(tick / n) + f.id) % 2 === 1;
        const { pose, row } = citizenPose({ ...m.chosen, step: { k: tick % n, n, right } });
        m.pose = pose;
        m.row = row;
        const [gx, gy] = toTiles(v, ox - fx, oy - fy);
        m.facing = facingOf(gx, gy, m.facing);
      }
      const target = struck.get(f.id);
      if (!target) continue;
      // A striker faces what it strikes from where it ends the tick.
      const [gx, gy] = toTiles(v, target.feet[0] - ex, target.feet[1] - ey);
      m.facing = facingOf(gx, gy, m.facing);
      const fig = figureAt(ex, ey);
      this.blowBoxes.push(fig, target.box);
      this.stats.fights++;
      if (covered(fig, bodies) > 0.5) this.stats.hidden++;
      if (covered(figureAt(f.x, f.y), bodies) > 0.5) this.stats.hiddenUnmoved++;
      strikers.add(f.id);
    }
    // A citizen shares a spot when over a third of it as drawn, at its widest, lies under one
    // other citizen as drawn.
    const drawn = (b: Box): Box => drawnAt((b[0] + b[2]) / 2, b[3]);
    const all = [...ends].map(([id, b]) => [id, drawn(b)] as const);
    const others = [...fixed.map(drawn), ...lyingAt];
    const sharing = (id: number): boolean => {
      const fig = drawn(ends.get(id) as Box);
      const third = ((fig[2] - fig[0]) * (fig[3] - fig[1])) / 3;
      const over = (o: Box): boolean => overlap(fig, o) > third;
      return others.some(over) || all.some(([other, o]) => other !== id && over(o));
    };
    for (const id of ends.keys()) {
      this.stats.standing++;
      if (!sharing(id)) continue;
      this.stats.crowded++;
      if (strikers.has(id)) this.stats.shared++;
    }
    // A monster winding up or biting a citizen who stands off faces where that citizen is drawn,
    // so the bite goes at it and not at the ground where the sim has it.
    for (const a of world.actors) {
      if (a.kind === ADVENTURER || a.hp <= 0) continue;
      if (a.windup <= 0 && !this.strikes.has(a.id)) continue;
      const m = this.mem.get(a.id);
      const me = monsters.get(a.id);
      if (!m || !me || m.target === null) continue;
      const end = ends.get(m.target);
      if (!end || !this.mem.get(m.target)?.stood) continue;
      const [gx, gy] = toTiles(v, (end[0] + end[2]) / 2 - me.feet[0], end[3] - me.feet[1]);
      m.facing = facingOf(gx, gy, m.facing);
    }
    return placed;
  }

  /** The first foe along an actor's aim, within its kind's reach. */
  private aimedAt(a: Actor, world: World): number | null {
    const [dx, dy] = DIRECTIONS[a.aim] ?? [0, 0];
    const reach = kindOf(world, a).reach;
    const citizen = a.kind === ADVENTURER;
    for (let k = 1; k <= reach; k++) {
      const x = a.x + dx * k;
      const y = a.y + dy * k;
      const foe = world.actors.find(
        (b) => b.x === x && b.y === y && (b.kind === ADVENTURER) !== citizen && b.hp > 0,
      );
      if (foe) return foe.id;
    }
    return null;
  }

  private biteCache = new Map<string, [number, number]>();
  private biteOf(family: Family, facing: MFacing): [number, number] | null {
    const key = `${family}/${facing}@${this.px}`;
    const hit = this.biteCache.get(key);
    if (hit) return hit;
    const s = this.frames.monster(family, "contact", facing, this.px);
    void s;
    // The bite anchor comes from the monster sheet's frame, in pixels from the ground anchor, at
    // PX; a transit figure is larger by as much as the frame's figure height.
    const b = monsterBite(family, facing);
    const k = this.px / PX;
    const f: [number, number] | null = b ? [b[0] * k, b[1] * k] : null;
    if (f) this.biteCache.set(key, f);
    return f;
  }

  private siteKind(place: { kind: PlaceKind }, _world: World): PlaceKind {
    return place.kind;
  }

  private loadFor(a: Actor): Load {
    const l = loadOf(slotsOf(a.haul));
    return l === 0 ? 3 : l;
  }

  // -------------------------------------------------------------------------
  // Transit

  /**
   * The city walking, on a tick in transit: the transit stand, with the hull at (0, 0) where the
   * sim has the deck, and the land under it. Coming off a landing, what was remembered of it
   * goes, as `load` does going onto one, but for those aboard, who are carried with the hull.
   * Under `?3d` the landing is kept as the land behind the city, and the camera closes on the
   * deck from where it was.
   */
  private walk(world: World, cycle: Cycle): void {
    const size = cycle.city;
    const plant =
      (world.tick < cycle.start + LEGS_PLANT ? cycle.start : nextStart(cycle)) + LEGS_PLANT;
    const key = `transit:${size}`;
    const input = nextLanding(world) ?? cycle.landing;
    // The tick the city lifted off, while the cycle it lifted off in is still the world's.
    const lift = cycle.broke > 0 && world.tick >= liftAt(cycle) ? liftAt(cycle) : null;
    let left: { stand: Stand; aim: Aim | null } | null = null;
    if (this.stand?.key !== key) {
      const was = this.stand;
      // Off the landing it stood on: those aboard keep their places on the deck, and under
      // `?3d` the landing stays as the land behind.
      const off =
        was !== null && lift !== null && was.key === landingKey(size, cycle.start, cycle.landing);
      if (off && was) left = { stand: was, aim: this.camTo ? this.landingAim(1) : null };
      // The landing left behind isn't drawn again in 2D, unless `prepare` has made it the next one.
      if (was && was !== this.ahead?.stand) {
        this.painter.forget(was.ground);
        this.painter.forget(was.country);
      }
      this.leaveTransit();
      this.stand = transitStand(size, input.biome);
      const to = this.stand.landing.city;
      if (left)
        this.carryMemory(to.x - left.stand.landing.city.x, to.y - left.stand.landing.city.y);
      else this.mem.clear();
      this.prevDrawn.clear();
      this.bodies = [];
      this.numbers = [];
      this.plates.clear();
      this.camFrom = null;
      this.camTo = null;
      this.city = null;
      this.black = null;
      this.deck = null;
      this.deckUp = false;
      this.move = null;
      this.settle = null;
      this.ride = 0;
      this.behind = null;
    }
    if (!this.transit || this.transit.size !== size || this.transit.plant !== plant) {
      this.leaveTransit();
      const tile = openAim(size, RIG_SOUTH, 0, W, H).tile;
      // The city stands after a lift-off only on a page that saw it: one opened later finds it
      // already walking.
      this.transit = {
        size,
        plant,
        walk: left ? standing(size) : { size, start: null },
        waiting: left ? lift : null,
        offset: 0,
        lift,
        land: new TransitLand(input.seed, input.biome, tile),
        legs: legsOf(size).map(() => document.createElement("canvas")),
        dust: [],
        aboard: 0,
        rig: null,
      };
    }
    const t = this.transit;
    if (left && lift !== null && this.moves) {
      // The landing behind, and the camera closing on the deck from its aim.
      this.behind = { stand: left.stand, lift };
      const { x, y } = left.stand.landing.city;
      if (left.aim)
        this.move = {
          from: { tile: left.aim.tile, x: left.aim.x - x, y: left.aim.y - y },
          at: world.tick,
          ticks: Math.round(LIFT_SECONDS * TICKS_PER_SECOND),
          px: this.px,
        };
    }
    t.aboard = world.actors.filter((a) => a.kind === ADVENTURER).length;
    this.startWalk(world, t);
    if (this.move && world.tick >= this.move.at + this.move.ticks) this.move = null;
    this.px = this.transitFigure(world.tick);
    // The footfall on this tick lays its dust on the land, where the pad came down.
    const wt = world.tick - t.plant;
    const leg = footfall(t.walk, wt);
    if (leg >= 0) {
      const l = legsOf(size)[leg] as Leg;
      const f = footAt(t.walk, leg, wt);
      t.dust.push({ leg, at: world.tick, x: l.foot[0] + f.dx + this.land2(wt), y: l.foot[1] });
    }
    t.dust = t.dust.filter((d) => world.tick - d.at < FOOT_DUST);
    // The rig, laid out once for the raid's lines.
    const raid = world.raid;
    if (!raid) t.rig = null;
    else if (!t.rig || t.rig.start !== cycle.start)
      t.rig = {
        plan: rigPlan(size, raid.lines),
        start: cycle.start,
        track: Number.NEGATIVE_INFINITY,
        crates: -1,
        body: null,
      };
    // The land's next column, baked ahead on the tick before it comes into the frame.
    const v = viewOf(this.transitAim(world.tick), W, H);
    const shift = this.land2(wt);
    for (const k of t.land.inFrame(v, shift + 2, W))
      if (!t.land.has(k)) {
        t.land.column(k);
        break;
      }
  }

  /**
   * Settles the walk's first step after a lift-off, on the first tick nobody is left on the
   * ramp (`Cycle.boarding`): once the ramp has gone up and every lift line is wound in, and the
   * hull has sunk and risen (art.md, section 7). Until then the city stands on its marks.
   */
  private startWalk(world: World, t: Transit): void {
    const lift = t.waiting;
    if (lift === null || world.cycle?.boarding) return;
    let wound = lift;
    for (const a of world.actors)
      if (a.winch && a.winch.at >= lift) wound = Math.max(wound, a.winch.at + a.winch.ticks);
    const ready = Math.max(world.tick + RAMP_UP, wound) + 2 * SINK_TICKS;
    const { walk, jump } = settleWalk(
      t.walk,
      firstStep(t.size, ready - t.plant),
      world.tick - t.plant,
    );
    t.walk = walk;
    t.offset += jump;
    t.waiting = null;
  }

  /**
   * How far the 2D land has moved at walk tick `wt` (fractions allowed): the walk's, moved by
   * the offset that keeps it still when the walk settles. The 3D land is laid by the walk's own,
   * against which the landings behind and ahead are placed.
   */
  private land2(wt: number): number {
    const t = this.transit as Transit;
    return landAt(t.walk, wt) + t.offset;
  }

  /**
   * A citizen's height in transit at `tick` (fractions allowed): from the camera, in steps of
   * 4 px so the frame opening for a raid changes it on a few ticks and not on every one; and
   * across the camera's close after lift-off, from its height on the landing.
   */
  private transitFigure(tick: number): number {
    const t = this.transit as Transit;
    const px = 4 * Math.round(transitPx(this.heldAim(tick).tile, t.aboard) / 4);
    const m = this.move;
    if (!m) return px;
    return movePx(m.px, px, easeMove((tick - m.at) / m.ticks));
  }

  /** Moves what is remembered at a place by (dx, dy) tiles; offsets from a place stay as they are. */
  private carryMemory(dx: number, dy: number): void {
    for (const m of this.mem.values()) {
      if (m.deckAt) m.deckAt = [m.deckAt[0] + dx, m.deckAt[1] + dy];
      if (m.deckTile >= 0) m.deckTile += dy * 4096 + dx;
      m.lastX += dx;
      m.lastY += dy;
    }
  }

  /** Lets go of the walking city's bitmaps. */
  private leaveTransit(): void {
    const t = this.transit;
    if (!t) return;
    for (const c of t.land.bitmaps()) this.painter.forget(c);
    for (const c of t.legs) this.painter.forget(c);
    if (this.rigCanvas) this.painter.forget(this.rigCanvas);
    this.rigCanvas = null;
    this.transit = null;
    this.px = PX;
  }

  /** How far the frame is open for a raid at walk tick `tick` (fractions allowed), 0 to 1. */
  private raidOpen(tick: number): number {
    const world = this.world;
    const raid = world?.raid;
    const cycle = world?.cycle;
    if (!raid || !cycle) return 0;
    const endedAt = raid.endedAt || (raid.end === 3 ? RAID_OVER : 0);
    const ended = raid.end !== 0 && endedAt > 0 ? (cycle.start + endedAt) * TICK_S : null;
    return openBy(tick * TICK_S, (cycle.start + RAID) * TICK_S, ended);
  }

  /**
   * How far east of where it runs alongside the rig is at `tick` (fractions allowed), in tiles:
   * coming up from astern over OPEN_SECONDS as the frame opens, and dropping back over
   * CLOSE_SECONDS from cast-off. Null once it has gone.
   */
  private rigShift(tick: number): number | null {
    const world = this.world;
    const raid = world?.raid;
    const cycle = world?.cycle;
    if (!raid || !cycle) return null;
    const s = tick * TICK_S;
    const from = (cycle.start + RAID) * TICK_S;
    const endedAt = raid.endedAt || (raid.end === 3 ? RAID_OVER : 0);
    const ended = raid.end !== 0 && endedAt > 0 ? (cycle.start + endedAt) * TICK_S : null;
    const come = smooth(from, from + OPEN_SECONDS, s);
    const go = ended === null ? 0 : smooth(ended, ended + CLOSE_SECONDS, s);
    if (come <= 0 || go >= 1) return null;
    return -RIG_RUN * (1 - come) - RIG_RUN * go;
  }

  /** The transit camera at `tick` (fractions allowed): held on the city, opened for a raid. */
  private heldAim(tick: number): Aim {
    const size = this.transit?.size ?? 1;
    return openAim(size, RIG_SOUTH, this.raidOpen(tick), W, H);
  }

  /** The transit camera as drawn at `tick`: the held one, or closing on it after lift-off. */
  private transitAim(tick: number): Aim {
    const aim = this.heldAim(tick);
    const m = this.move;
    return m ? blendAim(m.from, aim, easeMove((tick - m.at) / m.ticks)) : aim;
  }

  /**
   * The landing camera as drawn `f` into the tick: the step-in's (camera.ts), or under `?3d`
   * opening out to it from the walking city's frame over the move after the plant. The step-in's
   * camera runs under the move from the plant on, so the move hands over to it with no jump.
   */
  private landingAim(f: number): Aim {
    const aim = between(this.camFrom as Cam, this.camTo as Cam, f);
    const m = this.move;
    if (!m) return aim;
    const tick = (this.world?.tick ?? m.at) + f;
    return blendAim(m.from, aim, easeMove((tick - m.at) / m.ticks));
  }

  /** How far through the camera's move the frame at `tick` is, 0 to 1, or null with none. */
  private moveAt(tick: number): number | null {
    const m = this.move;
    return m ? Math.max(0, Math.min(1, (tick - m.at) / m.ticks)) : null;
  }

  /**
   * The figure's height and the hull's ride for a landed frame at `tick` (fractions allowed):
   * under `?3d` citizens grow from their transit height to PX over the move after the plant, and
   * the hull settles between its knees (`rideAt`). In transit `walk` sets the figure and the
   * views carry the ride.
   */
  private frameAt(tick: number): void {
    if (this.transit) {
      this.px = this.transitFigure(tick);
      this.ride = 0;
      return;
    }
    const m = this.move;
    this.px = m ? movePx(m.px, PX, easeMove((tick - m.at) / m.ticks)) : PX;
    const s = this.settle;
    this.ride = s ? rideAt(s.walk, tick - s.at) : 0;
  }

  /** Lets go of the move and the settle once they have run, on a landed tick. */
  private endMoves(tick: number): void {
    if (this.move && tick >= this.move.at + this.move.ticks) this.move = null;
    if (this.settle && tick >= this.settle.at + SETTLE) this.settle = null;
  }

  /** The camera as a still Cam, for what reads the camera's aim on a tick. */
  private holdCamera(world: World): void {
    const aim = this.transitAim(world.tick);
    const cam: Cam = {
      aim,
      speed: [0, 0, 0],
      accel: [0, 0, 0],
      goal: aim,
      move: null,
      at: 0,
      pulled: false,
    };
    this.camFrom = this.camTo ?? cam;
    this.camTo = cam;
  }

  /**
   * The transit views at `tick` (fractions allowed): the ground's, and the city's, which is the
   * ground's moved up by the hull's ride, so the hull and everyone and everything aboard ride
   * with it while the land and the feet stay on the ground.
   */
  private transitViews(tick: number): { ground: View; city: View; ride: number } {
    const t = this.transit as Transit;
    const ground = viewOf(this.transitAim(tick), W, H);
    const ride = rideAt(t.walk, tick - t.plant);
    return { ground, city: { ...ground, oy: ground.oy - ride * ground.tile }, ride };
  }

  /**
   * The land, the shadows on it, the footfalls' dust and the far legs: what the transit frame
   * draws before the hull. Returns the walking legs on this frame, by their index in `legsOf`.
   */
  private drawLand(world: World, f: number): Leg[] {
    const t = this.transit as Transit;
    const p = this.painter;
    const tick = world.tick + f;
    const wt = tick - t.plant;
    const { ground: g, ride } = this.transitViews(tick);
    const shift = this.land2(wt);
    // The land, a column at a time, and what stands on it once the shadows are down.
    const shown = t.land.inFrame(g, shift, W);
    for (const k of shown) {
      const c = t.land.column(k);
      const [x, y, s] = t.land.placeOf(k, g, shift);
      p.ground(c.canvas, x, y, s);
    }
    // The columns in frame are kept, and the one baked ahead east of them; the rest have left.
    for (const c of t.land.forget(new Set([...shown, (shown.at(-1) ?? 0) + 1]))) p.forget(c);
    const legs = legsOf(t.size).map((l, i) => {
      const foot = footAt(t.walk, i, wt);
      return walkingLeg(l, foot.dx, foot.z, ride);
    });
    // The rig's track: two bands of churned ground under its wheels, broken and wandering, laid
    // on the land as far east as its head has been.
    const rig = t.rig;
    const rx = this.rigShift(tick);
    if (rig) {
      if (rx !== null) rig.track = Math.max(rig.track, rig.plan.head[1] - 1 + rx + shift);
      this.drawTrack(rig.plan, rig.track, shift, g, t.land.wash.path);
    }
    // The hull's, the legs' and the rig's shadows, east along the land.
    p.shadowsBegin(SHADOW_RGBA);
    const rigShadows =
      rig && rx !== null
        ? rigShadow(rig.plan).map((q) => q.map((v, i) => (i % 2 === 0 ? v + rx : v)))
        : [];
    for (const poly of [...hullShadow(t.size, ride), ...legs.flatMap(legShadow), ...rigShadows]) {
      const pts: number[] = [];
      for (let i = 0; i < poly.length; i += 2)
        pts.push(...toScreen(g, poly[i] as number, poly[i + 1] as number));
      p.shadowPolygon(pts);
    }
    const standing: { sp: Sprite; sx: number; sy: number; y: number }[] = [];
    for (const k of shown)
      for (const s of t.land.column(k).standing) {
        const [sx, sy] = toScreen(g, s.x - shift, s.y);
        if (sx < -120 || sx > W + 120 || sy < -20 || sy > H + 220) continue;
        if (s.kind === "rock") {
          const sh = this.frames.drawing(placeShadow(s.kind, s.build, this.px));
          p.shadow(sh.r, upright(sh, sx, sy));
        }
        standing.push({
          sp: this.frames.drawing(placeDrawing(s.kind, s.build, this.px)),
          sx,
          sy,
          y: s.y,
        });
      }
    p.shadowsEnd();
    // What stands south of the rig's rows is nearer than the rig, so while the rig is in the
    // frame it is held back and drawn after it (`drawRig`).
    this.nearLand = [];
    for (const s of standing) {
      if (rig && rx !== null && s.y > rig.plan.north) this.nearLand.push(s);
      else p.sprite(s.sp.r, s.sx - s.sp.ax, s.sy - s.sp.ay);
    }
    // Each footfall's puffs, on the land where its pad came down, in their three drawings.
    for (const d of t.dust) {
      const stage = Math.min(2, Math.floor((world.tick - d.at) / 3)) as 0 | 1 | 2;
      const sp = this.frames.drawing(padDust(Math.round(g.tile), stage));
      const [sx, sy] = toScreen(g, d.x - shift, d.y);
      p.sprite(sp.r, sx - sp.ax, sy - sp.ay);
    }
    for (const [i, l] of legs.entries()) if (!l.near) this.drawLeg(i, l, g);
    return legs;
  }

  /** The rig's two wheel tracks, from the frame's west edge to `end` on the land. */
  private drawTrack(plan: RigPlan, end: number, shift: number, g: View, path: string): void {
    const p = this.painter;
    const dark = rgba(darken(path, 0.78));
    const x0 = Math.floor(toTile(g, 0, H)[0] + shift) - 2;
    const x1 = Math.min(end, toTile(g, W, 0)[0] + shift + 6);
    for (const [band, y] of [
      [0, plan.north - 0.12],
      [1, plan.north + RIG_WIDE + 0.12],
    ] as const)
      for (let u = x0; u < x1; u += 0.5) {
        // A run of ground churned or not, decided by where it is on the land.
        if (tileHash(Math.floor(u * 2), band, 0x7c) < 0.22) continue;
        const v = Math.min(u + 0.5, x1);
        const yu = y + 0.18 * Math.sin(u / 2.3 + band * 2) + 0.12 * Math.sin(u * 1.7);
        const yv = y + 0.18 * Math.sin(v / 2.3 + band * 2) + 0.12 * Math.sin(v * 1.7);
        const wu = 0.2 + 0.08 * tileHash(Math.floor(u * 2), band, 0x7d);
        const wv = 0.2 + 0.08 * tileHash(Math.floor(v * 2), band, 0x7d);
        const a = toScreen(g, u - shift, yu - wu);
        const b = toScreen(g, v - shift, yv - wv);
        const c = toScreen(g, v - shift, yv + wv);
        const d = toScreen(g, u - shift, yu + wu);
        p.quad([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], dark);
      }
  }

  /**
   * The rig alongside, at `rx` tiles from where it runs: its body baked once for its lines and
   * the crates it has taken, its wheels turning, the crew in knots at the towers' feet, the lines
   * from the tower heads to the hatches, and those crossing on them.
   */
  private drawRig(world: World, f: number, v: View): void {
    const t = this.transit as Transit;
    const rig = t.rig;
    const raid = world.raid;
    const cycle = world.cycle;
    const tick = world.tick + f;
    const rx = this.rigShift(tick);
    if (!rig || !raid || !cycle || rx === null) return;
    const p = this.painter;
    const g = this.transitViews(tick).ground;
    const plan = rig.plan;
    const base = Math.round(t.land.tile);
    // Baked again only when the crates it carries change.
    const crates = Math.min(raid.stolen, 16);
    if (!rig.body || rig.crates !== crates) {
      rig.body = bakeDrawing(rigDrawing(plan, base, crates));
      rig.crates = crates;
    }
    const body = rig.body;
    if (this.rigCanvas !== body.canvas) {
      if (this.rigCanvas) p.forget(this.rigCanvas);
      this.rigCanvas = body.canvas;
    }
    const k = g.tile / base;
    const [ox, oy] = toScreen(g, rx, 0);
    p.ground(body.canvas, ox - body.ax * k, oy - body.ay * k, k);
    // The near wheels turn as the rig rolls over the land: three bolts round each hub.
    const rolled = this.land2(tick - t.plant) + rx;
    for (const [x, y, r] of wheelsOf(plan, true)) {
      const [cx, cy] = toScreen(g, x + rx, y, r);
      for (let b = 0; b < 3; b++) {
        const a = rolled / r + (b * Math.PI * 2) / 3;
        const bx = cx + Math.cos(a) * r * 0.45 * g.tile;
        const by = cy + Math.sin(a) * r * 0.45 * g.tile;
        const s = Math.max(2, r * 0.12 * g.tile);
        p.rect(bx - s / 2, by - s / 2, s, s, BONE_RGBA);
      }
    }
    // The crew waiting their turn on each line, in a knot at its tower's foot.
    const ct = world.tick - cycle.start;
    for (const [i, l] of raid.lines.entries()) {
      const waiting = Math.max(0, raidCrossings(raid, i) - l.sent - l.riders.length);
      for (const k of knotAt(plan, i, waiting)) {
        const s = this.frames.monster("hunter", k.pose, k.facing, this.px, "awake", k.build);
        const [sx, sy] = toScreen(g, k.at[0] + rx, k.at[1], k.at[2]);
        p.sprite(s.r, Math.round(sx - s.ax), Math.round(sy - s.ay));
      }
    }
    // The lines: thrown over in the seconds before boarding, then taut from tower to hatch; a
    // cut line hangs from its tower, and at cast-off every line is let go.
    const thrown = smooth(
      (cycle.start + BOARDING - 40) * TICK_S,
      (cycle.start + BOARDING) * TICK_S,
      tick * TICK_S,
    );
    for (const [i, l] of raid.lines.entries()) {
      const head = towerHead(plan, i);
      const [hx, hy] = toScreen(g, head[0] + rx, head[1], head[2]);
      if (l.cut >= CUT_TICKS || raid.end !== 0) {
        const sway = Math.sin(tick / 7 + i) * 0.25;
        const [ex, ey] = toScreen(g, head[0] + rx + 0.4 + sway, head[1] - 0.3, head[2] - 3.4);
        this.rope([hx, hy], [ex, ey], 6);
        continue;
      }
      if (thrown <= 0) continue;
      const [tx, ty] = toScreen(v, l.x + 0.5, l.y + 0.5, DECK_Z);
      const end: [number, number] = [
        hx + (tx - hx) * thrown,
        ty + (hy - ty) * (1 - thrown) - Math.sin(thrown * Math.PI) * 60,
      ];
      const pts = this.rope([hx, hy], end, 10 + (1 - thrown) * 30);
      if (thrown < 1) continue;
      // Those crossing, along the line from the tower, hanging from it by their hands.
      const crossing: { u: number; elite: boolean }[] = l.riders.map((r) => ({
        u: r / 1000,
        elite: false,
      }));
      const captain = i % 3 === 0 && i + 2 < raid.lines.length;
      if (captain && (l.captain === 1 || (l.captain === 0 && ct >= RAID_CAPTAIN_START)))
        crossing.push({
          u: Math.max(0, Math.min(0.96, (ct - RAID_CAPTAIN_START) / RAID_CAPTAIN_TICKS)),
          elite: true,
        });
      for (const [n, c] of crossing.entries()) {
        const [rx0, ry0] = along(pts, c.u);
        const pose = (Math.floor(tick / 3) + n) % 2 === 0 ? "walk0" : "walk1";
        const s = this.frames.monster(
          c.elite ? "elite" : "hunter",
          pose,
          "N",
          this.px,
          "awake",
          n % 3,
        );
        p.sprite(s.r, Math.round(rx0 - s.ax), Math.round(ry0 + this.px * 0.4 - s.ay));
      }
    }
    for (const s of this.nearLand) p.sprite(s.sp.r, s.sx - s.sp.ax, s.sy - s.sp.ay);
  }

  /**
   * A line from `a` to `b` on screen, sagging `sag` px at its middle: 9 px of the bone tone
   * between two ink edges, with twist marks along it. Returns its points.
   */
  private rope(a: readonly [number, number], b: readonly [number, number], sag: number): number[] {
    const p = this.painter;
    const pts: number[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      pts.push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + sag * 4 * u * (1 - u));
    }
    const seg = (w: number, c: Rgb): void => {
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const x0 = pts[i] as number;
        const y0 = pts[i + 1] as number;
        const x1 = pts[i + 2] as number;
        const y1 = pts[i + 3] as number;
        const len = Math.hypot(x1 - x0, y1 - y0) || 1;
        // Each piece runs on past its ends by half the width, so the bends close.
        const ex = ((x1 - x0) / len) * (w / 2);
        const ey = ((y1 - y0) / len) * (w / 2);
        line(p, x0 - ex, y0 - ey, x1 + ex, y1 + ey, w, c);
      }
    };
    seg(ROPE_W, INK_RGBA);
    seg(ROPE_W - 6, BONE_RGBA);
    // Twist marks every 14 px along the line, across the core.
    let run = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const x0 = pts[i] as number;
      const y0 = pts[i + 1] as number;
      const x1 = pts[i + 2] as number;
      const y1 = pts[i + 3] as number;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      for (let d = 14 - run; d < len; d += 14) {
        const mx = x0 + ((x1 - x0) * d) / len;
        const my = y0 + ((y1 - y0) * d) / len;
        const ux = (x1 - x0) / len;
        const uy = (y1 - y0) / len;
        line(
          p,
          mx - uy * 2 - ux * 2,
          my + ux * 2 - uy * 2,
          mx + uy * 2 + ux * 2,
          my - ux * 2 + uy * 2,
          1.5,
          INK_RGBA,
        );
      }
      run = (run + len) % 14;
    }
    return pts;
  }

  /** One walking leg, painted into its own bitmap on this frame and drawn at the ground's view. */
  private drawLeg(i: number, l: Leg, g: View): void {
    const t = this.transit as Transit;
    const canvas = t.legs[i] as HTMLCanvasElement;
    const ops = legOps(g.tile, l);
    const [x0, y0, x1, y1] = boxOf(ops);
    const pad = 4;
    const w = Math.ceil(x1 - x0) + 2 * pad;
    const h = Math.ceil(y1 - y0) + 2 * pad;
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w);
      canvas.height = Math.max(canvas.height, h);
    }
    const ax = Math.floor(x0) - pad;
    const ay = Math.floor(y0) - pad;
    const c = context2d(canvas);
    c.clearRect(0, 0, canvas.width, canvas.height);
    paintOps(c, ops, -ax, -ay);
    const [ox, oy] = toScreen(g, 0, 0);
    // The leg changes on every frame, so its texture is filled again in place.
    this.painter.refresh(canvas);
    this.painter.ground(canvas, ox + ax, oy + ay, 1);
  }

  // -------------------------------------------------------------------------
  // The landing

  /**
   * Makes, during transit, what the landing the legs are about to plant on is drawn from, so
   * that the landed tick finds it ready: one piece a tick (a stage of the sim's landing, the
   * ground's plan, a pass of its bake, a texture, a run of frames). The landing is the one the
   * crew aboard now would get (`nextLanding`); if the crew changes before the legs plant, it
   * starts again on the new one, and if that isn't made in time `load` makes it on the tick.
   * Under `?3d`, in a transit with the landing behind on the land, it starts at the cycle's 0:00
   * (`crewLanding`), when the landing is drawn: the land ahead has to go on east of the frame,
   * and the land crosses the frame in about 1,450 ticks.
   */
  private prepare(world: World): void {
    const cycle = world.cycle;
    const early = this.moves && this.behind !== null;
    const input = cycle ? (nextLanding(world) ?? (early ? crewLanding(world) : null)) : null;
    if (!cycle || !input) return;
    // The sim's landing and grounds first, a piece a tick: the landed tick's message reads them.
    if (!landingAhead(cycle.city, input)) return;
    const key = landingKey(cycle.city, cycle.start, input);
    if (this.ahead?.key !== key) {
      this.forgetAhead();
      const ahead: Ahead = { key, stand: null, done: false, steps: null as never };
      ahead.steps = this.aheadSteps(ahead, cycle.city, input, world);
      this.ahead = ahead;
    }
    const ahead = this.ahead as Ahead;
    if (!ahead.done && ahead.steps.next().done) ahead.done = true;
  }

  /**
   * What `prepare` makes, a piece at a time: the Stand, its two textures, then the frames and
   * drawings the landing will draw first.
   */
  private *aheadSteps(
    ahead: Ahead,
    size: CitySize,
    input: LandingInput,
    world: World,
  ): Generator<void, void, void> {
    const stand = yield* this.standSteps(ahead.key, size, input);
    ahead.stand = stand;
    // The last landing's textures go first: it isn't drawn again once the city is in transit.
    if (this.stand) {
      this.painter.forget(this.stand.ground);
      this.painter.forget(this.stand.country);
    }
    this.painter.upload(stand.country);
    yield;
    this.painter.upload(stand.ground);
    yield;
    yield* this.bakeFrames(world, stand, 8);
  }

  /** Lets go of the textures of a landing `prepare` made that won't be drawn. */
  private forgetAhead(): void {
    const stand = this.ahead?.stand;
    if (stand && stand !== this.stand) {
      this.painter.forget(stand.ground);
      this.painter.forget(stand.country);
    }
    this.ahead = null;
  }

  /**
   * Bakes each citizen's standing frames, the drawings of the landing's scenery and places, and
   * every monster frame, yielding once it has baked for `ms` since it last resumed.
   */
  private *bakeFrames(world: World, stand: Stand, ms: number): Generator<void, void, void> {
    let since = performance.now();
    const pause = (): boolean => performance.now() - since >= ms;
    for (const a of world.actors)
      if (a.kind === ADVENTURER)
        for (const f of ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const) {
          this.frames.citizen(this.dressOf(a), "stand", f, PX, 3, true);
          if (pause()) {
            yield;
            since = performance.now();
          }
        }
    const drawings = new Map<string, Drawing>();
    const add = (d: Drawing): void => {
      drawings.set(d.key, d);
    };
    for (const s of stand.countryTrees) add(darkDrawing(placeDrawing(s.kind, s.build, PX)));
    for (const s of stand.scenery) {
      add(placeDrawing(s.kind, s.build, PX));
      if (s.kind === "rock") add(placeShadow(s.kind, s.build, PX));
    }
    for (const pl of stand.places)
      for (const kind of pl.kind === "chest" ? (["chest", "chest-open"] as const) : [pl.kind]) {
        add(placeDrawing(kind, pl.build, PX));
        add(placeShadow(kind, pl.build, PX));
      }
    for (const d of drawings.values()) {
      this.frames.drawing(d);
      if (pause()) {
        yield;
        since = performance.now();
      }
    }
    for (const fam of ["fodder", "hunter", "brute", "elite"] as const)
      for (const pose of [
        "stand",
        "walk0",
        "walk1",
        "rest",
        "rest-up",
        "rest-low",
        "contact",
      ] as const)
        for (const facing of facingsFor(fam, pose))
          for (let b = 0; b < BUILDS_OF[fam]; b++) {
            this.frames.monster(fam, pose, facing, PX, "awake", b);
            if (pause()) {
              yield;
              since = performance.now();
            }
          }
    for (const fam of ["fodder", "hunter", "brute"] as const)
      for (const pose of ["stand", "stalk", "walk0", "walk1", "walk2", "walk3"] as const)
        if (hasFrame(fam, pose, "N"))
          for (const facing of facingsFor(fam, pose)) {
            this.frames.monster(fam, pose, facing, PX, "horde");
            if (pause()) {
              yield;
              since = performance.now();
            }
          }
  }

  /** Makes what a landing is drawn from, if `prepare` has not: its plan, the baked ground, scenery and places. */
  private load(key: string, size: CitySize, input: LandingInput, world: World): void {
    const start = performance.now();
    const ahead = this.ahead?.key === key ? this.ahead : null;
    let stand = ahead?.stand ?? null;
    this.stats.prepared = stand !== null;
    stand ??= finished(this.standSteps(key, size, input));
    // Off the walk on the plant's tick: those aboard keep their places, carried with the hull,
    // and under `?3d` the camera opens out from the walking city's frame and the hull settles.
    // A page that first sees the city landed starts on the landing camera.
    const t = this.transit;
    const off = t !== null && t.plant === world.tick;
    const from = off ? this.transitAim(world.tick) : null;
    const px = this.px;
    const was = this.stand?.landing.city;
    const shift: [number, number] | null =
      off && was ? [stand.landing.city.x - was.x, stand.landing.city.y - was.y] : null;
    if (this.stand) {
      this.painter.forget(this.stand.ground);
      this.painter.forget(this.stand.country);
    }
    this.leaveTransit();
    this.stand = stand;
    this.forgetAhead();
    this.behind = null;
    const { x, y } = stand.landing.city;
    this.move =
      this.moves && t && from
        ? {
            from: { tile: from.tile, x: from.x + x, y: from.y + y },
            at: world.tick,
            ticks: Math.round(PLANT_SECONDS[size] * TICKS_PER_SECOND),
            px,
          }
        : null;
    this.settle = this.moves && t && off ? { at: world.tick, walk: t.walk } : null;
    this.ride = 0;
    if (shift) this.carryMemory(...shift);
    else this.mem.clear();
    this.prevDrawn.clear();
    this.bodies = [];
    this.numbers = [];
    this.plates.clear();
    this.camFrom = null;
    this.camTo = null;
    this.city = null;
    this.black = null;
    // Each citizen's standing frames, the scenery's and places' drawings and every monster
    // frame, baked now rather than mid-landing; those `prepare` baked are found baked.
    finished(this.bakeFrames(world, stand, Number.POSITIVE_INFINITY));
    this.stats.loadMs = Math.round(performance.now() - start);
  }

  /** A Stand made a piece at a time: it yields after each slow piece and returns the Stand. */
  private *standSteps(key: string, size: CitySize, input: LandingInput): Generator<void, Stand> {
    const landing = landingFor(size, input);
    yield;
    // What the page's other scene makes from the same landing on the landed tick (WorldScene,
    // lookdev/world.ts), kept by the landing: its site map and the march's front.
    yield* siteLandingSteps(landing);
    yield;
    yield* shownSteps(landing);
    yield;
    const plan = planGround(landing);
    yield;
    // The ground baked at a fixed scale, as large as a texture allows, for the whole map and
    // the ground past its edge.
    const wide = landing.width + 2 * PAD + SHEAR * (landing.height + 2 * PAD);
    const deep = DEPTH * (landing.height + 2 * PAD) + 1;
    const tile = Math.max(
      4,
      Math.min(24, Math.floor(this.painter.maxTexture / Math.max(wide, deep))),
    );
    const bakedAt: View = {
      tile,
      ox: (PAD + SHEAR * (landing.height + PAD)) * tile,
      oy: (PAD * DEPTH + 0.6) * tile,
    };
    const ground = yield* bakingGround(landing, plan, {
      view: bakedAt,
      width: Math.ceil(wide * tile),
      height: Math.ceil(deep * tile),
      px: PX,
      bare: true,
      clear: true,
    });
    yield;
    // The country past the map's edge, under the ground, coarser: it is one value darker and
    // only ever at the frame's edges.
    const country = countryOf(landing, plan.grid);
    yield;
    const cWide = landing.width + 2 * COUNTRY_X + SHEAR * (landing.height + 2 * COUNTRY_Y);
    const cDeep = DEPTH * (landing.height + 2 * COUNTRY_Y);
    const cTile = Math.max(
      4,
      Math.min(16, Math.floor(this.painter.maxTexture / Math.max(cWide, cDeep))),
    );
    const countryAt: View = {
      tile: cTile,
      ox: (COUNTRY_X + SHEAR * (landing.height + COUNTRY_Y)) * cTile,
      oy: DEPTH * COUNTRY_Y * cTile,
    };
    const countryCanvas = yield* bakingCountry(landing, country, {
      view: countryAt,
      width: Math.ceil(cWide * cTile),
      height: Math.ceil(cDeep * cTile),
      px: PX,
    });
    yield;
    const [FW, FH] = CITIES[size].feet;
    const [CW, CH] = CITIES[size].hull;
    const fx0 = landing.city.x - (FW - CW) / 2 - 1;
    const fy0 = landing.city.y - (FH - CH) / 2 - 1;
    const scenery = plan.scenery
      .filter(
        (s) =>
          s.kind === "tree" ||
          s.kind === "dark_tree" ||
          s.kind === "rock" ||
          s.kind === "stone" ||
          s.kind === "tuft",
      )
      .filter((s) => !(s.x >= fx0 && s.x <= fx0 + FW + 2 && s.y >= fy0 && s.y <= fy0 + FH + 2))
      .map((s) => ({ ...s, hash: tileHash(Math.floor(s.x * 7), Math.floor(s.y * 7), 41) }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const places: Stand["places"][number][] = [];
    for (const [list, kind] of Object.entries(SIM_PLACES) as [
      keyof typeof SIM_PLACES,
      PlaceKind,
    ][]) {
      const laid = landing[list] as readonly { x: number; y: number }[];
      laid.forEach((p, n) => {
        places.push({
          kind,
          build: n + p.x + p.y,
          x: p.x + 0.5,
          y: p.y + 0.62,
          chest: list === "caches" ? n : -1,
        });
      });
    }
    const sites = workSites(landing);
    const sitePlaces = sites.map((s) => {
      const lx = s.x + landing.city.x;
      const ly = s.y + landing.city.y;
      const p = places.find((q) => Math.floor(q.x) === lx && Math.floor(q.y) === ly);
      return p
        ? { x: p.x, y: p.y, kind: p.kind, build: p.build }
        : { x: lx + 0.5, y: ly + 0.62, kind: "heap" as PlaceKind, build: 0 };
    });
    const hook = craneHook(size);
    return {
      key,
      size,
      landing,
      plan,
      sites,
      ground,
      bakedAt,
      country: countryCanvas,
      countryAt,
      countryTrees: country.trees,
      scenery,
      places,
      sitePlaces,
      winch: [landing.city.x + hook[0], landing.city.y + hook[1], hook[2]],
    };
  }

  /** The camera's aim for this tick, from the city and everyone out. */
  private aimCamera(world: World, at: Map<number, [number, number, number]>): void {
    const stand = this.stand as Stand;
    const { x, y } = stand.landing.city;
    const [FW, FH] = CITIES[stand.size].feet;
    const [CW, CH] = CITIES[stand.size].hull;
    const mx = (FW - CW) / 2;
    const my = (FH - CH) / 2;
    const keep: Keep[] = [
      [x - mx, y - my, 0],
      [x + CW + mx, y - my, 0],
      [x - mx, y + CH + my, 0],
      [x + CW + mx, y + CH + my, 0],
      // The tower's flag and the stacks' tops, and every foot pad's outer edge.
      ...cityKeeps(stand.size).map(([kx, ky, kz]): Keep => [x + kx, y + ky, kz]),
    ];
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const p = at.get(a.id);
      if (p) keep.push(p);
    }
    // From the sighting the open ground is kept in frame with a band of the black past it on
    // every side, so the black reads as closing round the city, not as two fronts. The camera
    // widens to the sighting's open ground from SIGHTED ticks before it, so that the horde comes
    // in on every side in frame.
    const cycle = world.cycle;
    const ct = cycle ? world.tick - cycle.start : -1;
    const black = cycle ? this.blackAt(ct) : null;
    const held =
      black ??
      (ct >= SIGHTING - SIGHTED && ct < SIGHTING
        ? heldAt(stand.landing, frontOf(stand.landing), stand.plan.grid, SIGHTING)
        : null);
    if (held) {
      const grid = stand.plan.grid;
      let x0 = Number.POSITIVE_INFINITY;
      let y0 = Number.POSITIVE_INFINITY;
      let x1 = Number.NEGATIVE_INFINITY;
      let y1 = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < held.length; i++) {
        if (held[i] === 1) continue;
        const gx = (i % grid.w) - PAD;
        const gy = Math.floor(i / grid.w) - PAD;
        x0 = Math.min(x0, gx);
        y0 = Math.min(y0, gy);
        x1 = Math.max(x1, gx + 1);
        y1 = Math.max(y1, gy + 1);
      }
      if (Number.isFinite(x0)) {
        const m = BLACK_BAND;
        keep.push(
          [x0 - m, y0 - m, 0],
          [x1 + m, y0 - m, 0],
          [x0 - m, y1 + m, 0],
          [x1 + m, y1 + m, 0],
        );
      }
    }
    this.camFrom = this.camTo;
    this.camTo = step(this.camTo, keep, W, H, black !== null);
    if (!this.camFrom) this.camFrom = this.camTo;
  }

  private viewAt(f: number): View {
    if (this.transit && this.world) return this.transitViews(this.world.tick + f).city;
    return viewOf(this.landingAim(f), W, H);
  }

  /** A citizen's whole figure on screen from its feet, at the frame's figure height. */
  private figureBox(x: number, y: number): Box {
    const b = figureOf(x, y);
    if (this.px === PX) return b;
    const k = this.px / PX;
    return [x + (b[0] - x) * k, y + (b[1] - y) * k, x + (b[2] - x) * k, b[3]];
  }

  /** A citizen's head on screen from its feet, at the frame's figure height. */
  private headBox(x: number, y: number): Box {
    const b = headOf(x, y);
    if (this.px === PX) return b;
    const k = this.px / PX;
    return [x + (b[0] - x) * k, y + (b[1] - y) * k, x + (b[2] - x) * k, y + (b[3] - y) * k];
  }

  /**
   * How far up from a citizen's feet its plate is laid: the plates are laid round a figure of
   * PX, so a taller one is named as if its feet were where a figure of PX would have its head
   * level with this one's.
   */
  private get nameLift(): number {
    return this.px - PX;
  }

  // -------------------------------------------------------------------------
  // Names

  /** Each citizen's tag this tick (tag-state.ts): its state, gauge and cap, with their holds. */
  private readTags(world: World): void {
    const aids = aidsOf(world);
    const eta = liftEta(world);
    const mem = new Map<number, TagMem>();
    const tags = new Map<number, TagShown>();
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const step = stepTag(this.tagMem.get(a.id) ?? FRESH_TAG, factsOf(world, a, aids, eta));
      mem.set(a.id, step.mem);
      tags.set(a.id, step.shown);
    }
    this.tagMem = mem;
    this.tags = tags;
  }

  /**
   * Why a citizen's tag is at full ink this tick past ALL_INK out, or null (art.md, section 11,
   * Its ink): called, named in the log, down, being aided, at risk, on the lift-off line or
   * getting up, in a fight, or within a figure's height of a drop's marker.
   */
  private inkReason(
    a: Actor,
    feet: readonly [number, number] | undefined,
    markers: readonly (readonly [number, number])[],
  ): string | null {
    if (this.calls.has(a.id)) return "called";
    if (a.name === this.logWho) return "log";
    const state = this.tags.get(a.id)?.state;
    if (state && LOUD.has(state)) return state;
    const m = this.mem.get(a.id);
    if ((m?.target ?? null) !== null || a.windup > 0 || this.struck.has(a.id)) return "fight";
    if (feet && markers.some(([x, y]) => Math.hypot(x - feet[0], y - feet[1]) <= this.px))
      return "drop";
    return null;
  }

  /** Who is named this tick and where their plates go. */
  private layNames(world: World, at: Map<number, [number, number, number]>): void {
    const start = performance.now();
    const v = this.viewAt(0);
    const tick = world.tick;
    const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
    const stand = this.stand as Stand;
    const hull = stand.landing.city;
    const [CW, CH] = CITIES[stand.size].hull;
    const aboard = (a: Actor): boolean => {
      const tx = a.x - leftOf(world) - hull.x;
      const ty = a.y - topOf(world) - hull.y;
      return tx >= 0 && tx < CW && ty >= 0 && ty < CH;
    };
    // Named in the deck's column: drawn standing on the deck, the rim's row and the leg mounts
    // included, so no one drawn on the deck is named over it.
    // On the 3D city, standing on one of the Sitter's floors or its terrace.
    const lift3 = this.drawn3() ? this.aboardLift(world, 0) : 0;
    const onDeck = (a: Actor): boolean => {
      const p = at.get(a.id);
      if (!p) return false;
      if (this.drawn3())
        return aboardLevel(stand.size, p[0] - hull.x, p[1] - hull.y, p[2] - lift3) !== null;
      return p[2] >= DECK_Z - 0.01 && this.inHull(p[0], p[1]);
    };
    // Where each citizen is drawn: in 3D where the scene last stood it (`stoodBy`), so a bunch
    // is found and a tag laid clear of the figures as the viewer sees them.
    const by = (a: Actor, p: readonly [number, number, number]): [number, number, number] => {
      const o = this.stoodBy.get(a.id);
      return o ? [p[0] + o[0], p[1] + o[1], p[2] + o[2]] : [p[0], p[1], p[2]];
    };
    const seen = new Map<number, [number, number, number]>();
    for (const a of citizens) {
      const p = at.get(a.id);
      if (p) seen.set(a.id, by(a, p));
    }
    // A called tag in the deck's column carries no counts (#938): aboard, its haul is banked as
    // it comes, and with them the column is too wide to stand beside the city.
    // From the siege, and in transit, the uncalled on the deck are one bunch, named in the column
    // (`aboardBunch`). A called citizen keeps its called tag and ring at its own figure, as in any
    // bunch (art.md, section 11).
    const bunch = this.bunchAboard(world);
    const loose = citizens.filter(onDeck);
    const crew = bunch ? aboardBunch(loose, this.calls) : null;
    const spot = this.deckPlace(world);
    const placed = spot && (!bunch || crew) ? spot : null;
    // Those the column names, who take no turn with the rest while it is up.
    const inDeck = crew ?? loose;
    const looseIds = new Set(inDeck.map((a) => a.id));
    this.bare = new Set(placed ? looseIds : []);
    const widths = new Map(citizens.map((a) => [a.id, this.partsOf(a, true).w]));
    // Full ink past ALL_INK out: on the tick a reason starts, held INK_HOLD after it has gone. An
    // away citizen's tag is at 60% at any crowd unless it is called.
    {
      const out = citizens.filter((a) => !aboard(a)).length;
      const markers = world.drops
        .filter((d) => !d.bundle && (MARKED as readonly string[]).includes(d.kind))
        .map((d) => toScreen(v, d.x - leftOf(world) + 0.5, d.y - topOf(world) + 0.5));
      this.loud = new Set();
      for (const a of citizens) {
        const p = seen.get(a.id);
        const why = this.inkReason(a, p ? toScreen(v, p[0], p[1], p[2]) : undefined, markers);
        if (why) {
          this.inkUntil.set(a.id, tick + INK_HOLD);
          this.inkWhy.set(a.id, why);
        } else if ((this.inkUntil.get(a.id) ?? 0) <= tick) {
          this.inkUntil.delete(a.id);
          this.inkWhy.delete(a.id);
        }
        const away = this.tags.get(a.id)?.state === "away" && !this.calls.has(a.id);
        if (!away && (out <= ALL_INK || this.inkUntil.has(a.id))) this.loud.add(a.id);
      }
      for (const id of [...this.inkUntil.keys()])
        if (!this.tags.has(id)) {
          this.inkUntil.delete(id);
          this.inkWhy.delete(id);
        }
    }
    // Where citizens ashore stand, which the column takes a new place clear of.
    const shore = citizens
      .filter((a) => !onDeck(a))
      .map((a) => {
        const p = seen.get(a.id) as [number, number, number];
        const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
        return { key: `c${a.id}`, box: this.figureBox(sx, sy) };
      });
    // The horde's bodies drawn singly join the monsters the column keeps clear of, and so do the
    // citizens ashore: one that stands under a plate for a second moves it, as a monster does.
    const monsters = [...this.monsterBoxes, ...this.hordeBoxes(world, v), ...shore];
    // On a landing until the siege, those aboard are named in one column beside the city
    // (art.md, section 11), when it fits in the frame; the rest of them aren't named.
    const keep = [...this.cornerBoxes, ...this.denLabels(v).map((l) => l.box)];
    const column = placed ? (crew ?? this.deckChoice(loose, tick)) : [];
    // Outside the feet on the side away from the ramp; with those feet at the frame's edge,
    // against the rule on that side; failing both, outside the feet on the ramp's side. Against
    // the rule it stands as far in as the widest tag of those aboard, who are the ones it names:
    // a called tag ashore, with its counts, would push it far enough in to meet a den's lettering.
    const widest = Math.max(0, ...inDeck.map((a) => widths.get(a.id) as number));
    const other = placed ? this.deckPlace(world, placed.side > 0 ? -1 : 1) : null;
    // The frame's edge only when the feet are too near it for the column to stand outside them,
    // so the column never stands across the yard from the city with leaders running to it.
    const nearEdge =
      !!placed &&
      [this.viewAt(0), this.viewAt(1)].some((view) => {
        const [ax] = this.deckAnchor(placed, view);
        const left = placed.side > 0 ? ax : ax - widest;
        return left < RULE || left + widest > W - RULE;
      });
    const places = placed
      ? [placed, ...(nearEdge ? [{ ...placed, edge: widest }] : []), ...(other ? [other] : [])]
      : [];
    // The city's hull and legs, which no name rests on while the column is up.
    const city = [this.hullBox(v), ...this.legBoxes(v)];
    // Once down, it stays down for DECK_DOWN, so it doesn't go off and on from tick to tick.
    const fit =
      placed && tick - this.deckDownAt >= DECK_DOWN
        ? this.deckAt(
            places,
            column.map((a) => widths.get(a.id) as number),
            keep,
            city,
            shore.map((s) => s.box),
            monsters,
          )
        : null;
    // How long each monster has stood under the column where it now stands.
    const under = new Map<string, number>();
    if (fit) {
      const plates = columnBoxes(
        fit.deck.x,
        fit.deck.y,
        fit.deck.side,
        column.map((a) => widths.get(a.id) as number),
      );
      for (const m of monsters)
        if (monsterCover(plates, [m.box]) > 0)
          under.set(m.key, (this.underColumn.get(m.key) ?? 0) + 1);
    }
    this.underColumn = under;
    if (this.deckUp && !fit) this.deckDownAt = tick;
    this.deckUp = !!fit;
    let deck = fit?.deck ?? null;
    let where = fit?.where ?? null;
    if (!fit && this.deck && [...this.plates.values()].some((p) => p.anchored && !p.hidden)) {
      // Coming down: it keeps its last place, with no one in it, until its plates are out of it,
      // so they leave it as any plate leaves it rather than jumping.
      where = this.deck;
      deck = this.deckOn(where);
    }
    const inColumn = new Set(fit ? column.map((a) => a.id) : []);
    this.deck = deck && where ? { ...where, ids: inColumn } : null;
    const candidates = fit ? citizens.filter((a) => !looseIds.has(a.id)) : citizens;
    // Past ALL_NAMED out, MOST_PLATES by priority (art.md, section 11, #938): called or in the
    // log; down, being aided, at risk of missing lift-off or on the lift-off line; on a winch
    // line, carrying a rare or a unique, or fighting a brute or an elite; then whoever has gone
    // longest without. The set changes at most every 5 seconds, and everyone gets 5 seconds a
    // minute.
    let chosen: Actor[];
    if (candidates.length <= ALL_NAMED) chosen = candidates;
    else {
      if (tick - this.namedSince >= 5 * TICKS_PER_SECOND || this.named.size === 0) {
        const rank = (a: Actor): number => {
          if (this.calls.has(a.id) || a.name === this.logWho) return 0;
          const state = this.tags.get(a.id)?.state;
          if (needsHelp(state)) return 1;
          if (state === "line") return 2;
          if (a.haul.some((c) => c.kind === "rare" || c.kind === "unique")) return 2;
          const t = this.mem.get(a.id)?.target;
          const foe =
            t !== null && t !== undefined ? world.actors.find((b) => b.id === t) : undefined;
          if (foe && foe.kind !== ADVENTURER) {
            const r = kindOf(world, foe).rank;
            if (r === "brute" || r === "elite") return 2;
          }
          return 3;
        };
        const picked = nameTurn(
          candidates,
          rank,
          (a) => this.mem.get(a.id)?.namedAt ?? 0,
          aboard,
          this.calls,
          !!this.transit,
        );
        this.named = new Set(picked);
        this.namedSince = tick;
      }
      for (const id of this.calls.keys()) this.named.add(id);
      chosen = candidates.filter((a) => this.named.has(a.id));
    }
    if (fit) chosen = [...chosen, ...column];
    // Plates keep off every figure, and off the corner plates as last drawn.
    const heads = citizens.map((a) => {
      const p = seen.get(a.id) as [number, number, number];
      const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
      return this.figureBox(sx, sy);
    });
    // With the column up, no name lies over the hull or the legs (art.md, section 11). No plate
    // stays over these, even one held there. A called citizen on the deck, out of the column,
    // is named at its own figure, over the hull, so then the hull is open to plates as it is
    // with the column down.
    const apart = loose.some((a) => !looseIds.has(a.id));
    const walls = fit && !apart ? [...keep, ...city] : keep;
    heads.push(...walls);
    // And off every blow on the ground: the striker's figure and its target's body (#900).
    heads.push(...this.blowBoxes);
    const lift = this.nameLift;
    const named = chosen.map((a): Named => {
      const p = seen.get(a.id) as [number, number, number];
      const [sx, sy0] = toScreen(v, p[0], p[1], p[2]);
      const sy = sy0 - lift;
      // Where its feet are drawn at the end of the tick: the plate follows them there, so it is
      // laid clear of the others over the whole tick, not only at its start (#874).
      const e = by(a, this.placeOf(a, 1));
      const [ex, ey0] = toScreen(v, e[0], e[1], e[2]);
      const ey = ey0 - lift;
      const m = this.mem.get(a.id);
      if (m) m.namedAt = tick;
      const w = widths.get(a.id) as number;
      const first = this.calls.has(a.id);
      return {
        id: a.id,
        x: sx,
        y: sy,
        ex,
        ey,
        w,
        first,
        ...(needsHelp(this.tags.get(a.id)?.state) ? { urgent: true } : {}),
        ...(inColumn.has(a.id) ? { deck: true } : {}),
      };
    });
    const laid = layPlates(named, heads, this.plates, deck, walls, [W, H]);
    for (const p of laid) {
      const was = this.plates.get(p.id);
      if (p.since === 0 && !p.hidden && was && !was.hidden) this.stats.plateMoves++;
    }
    this.plates = new Map(laid.map((p) => [p.id, p]));
    // For the capture tool: each name's dyes, the monsters' boxes, and every leader as laid.
    const looks = chosen.map((a) => {
      const l = lookOf(a.name);
      return {
        id: a.id,
        name: a.name,
        first: l.first,
        second: l.second,
        called: this.calls.has(a.id),
      };
    });
    const byId = new Map(named.map((n) => [n.id, n]));
    const leaders: Segment[] = laid.flatMap((p) => {
      const n = byId.get(p.id);
      if (!n || p.hidden || !p.leader) return [];
      return [
        [n.x + p.leader[0], n.y + p.leader[1], n.x + p.leader[2], n.y + p.leader[3]] as Segment,
      ];
    });
    // The column's one leader to the rim, from the middle of its lines with a name at rest, as
    // the page draws it.
    const lines = columnRows(laid);
    if (deck?.rim && lines.length) {
      const mid = lines[(lines.length - 1) >> 1] as number;
      leaders.push([deck.x, deck.y + mid * ROW + PLATE_H / 2, deck.rim[0], deck.rim[1]]);
    }
    const crowd = citizens.filter((a) => !aboard(a)).length;
    const tags = chosen.map((a) => {
      const t = this.tags.get(a.id);
      const full = this.loud.has(a.id);
      return {
        id: a.id,
        name: a.name,
        state: t?.state ?? ("up" as TagState),
        gauge: { px: t?.px ?? 0, colour: t?.red ? ("red-brown" as const) : ("ink" as const) },
        cap: t?.cap ?? null,
        hp: a.hp,
        life: kindOf(world, a).hp,
        full,
        why: full ? (this.inkWhy.get(a.id) ?? (crowd <= ALL_INK ? "few" : null)) : null,
      };
    });
    this.lastPlates = {
      named,
      heads,
      walls,
      plates: laid,
      looks,
      tags,
      monsters: monsters.filter((m) => !m.key.startsWith("c")).map((m) => m.box),
      ...(fit
        ? {
            column: {
              ...this.columnCover,
              stood: Math.max(0, ...this.underColumn.values()),
            },
          }
        : {}),
      leaders,
      ...(deck ? { deck } : {}),
    };
    this.plateHistory.push({
      tick: world.tick,
      named,
      heads,
      walls,
      plates: laid,
      ...(deck ? { deck } : {}),
    });
    if (this.plateHistory.length > 64) this.plateHistory.shift();
    const ms = performance.now() - start;
    this.stats.plateMs.push(ms);
    if (this.stats.plateMs.length > 600) this.stats.plateMs.shift();
  }

  /**
   * Where the deck's column stands on a landing, as points on the city, or null when it isn't up:
   * from legs-plant until the siege. It stands outside the city's feet on the side away from the
   * ramp (the west side when the ramp is north or south), or on `side` when that is given, its
   * top level with the far rail, with its one leader to the hull's rim on that side.
   */
  private deckPlace(world: World, side?: 1 | -1): DeckPlace | null {
    const cycle = world.cycle;
    const stand = this.stand;
    if (!cycle || !stand) return null;
    // On a landing from legs-plant to lift-off, and in transit (#978): from the siege, and in
    // transit outside a raid, those aboard are one bunch (`bunchAboard`).
    if (!this.transit && !landed(cycle, world.tick)) return null;
    const s: 1 | -1 = side ?? (stand.landing.rampSide === "west" ? 1 : -1);
    const { x: hx, y: hy } = stand.landing.city;
    // The city's points, through the one function that knows its plan (three/marks.ts).
    const marks = cityMarks(stand.size);
    const v = this.viewAt(0);
    // The foot pad furthest out on that side, as the camera has it now.
    let foot: [number, number, number] | null = null;
    let best = Number.NEGATIVE_INFINITY;
    for (const p of marks.feet) {
      const q: [number, number, number] = [hx + p.x + s * p.r, hy + p.y, 0];
      const [sx] = toScreen(v, q[0], q[1], q[2]);
      if (s * sx > best) {
        best = s * sx;
        foot = q;
      }
    }
    if (!foot) return null;
    const [rx, ry, rz] = marks.rail;
    return { foot, rail: [hx + rx, hy + ry, rz], side: s };
  }

  /**
   * Where the deck column's one leader meets the city on `side`: the hull's rim, or the
   * Sitter's terrace rim at its widest when the 3D renderer draws the frame. Worked out when it
   * is drawn, since a capture lays the column out on 2D frames and draws only its shot in 3D.
   */
  private deckRim(side: 1 | -1): [number, number, number] {
    const stand = this.stand as Stand;
    const { x: hx, y: hy } = stand.landing.city;
    const world = this.world;
    if (world && this.drawn3()) {
      const x = hx + shiftOf(stand.size) + CX + side * rOut(Z.rim);
      return [x, hy + CY, Z.rim + this.aboardLift(world, 0)];
    }
    const [CW, CH] = CITIES[stand.size].hull;
    return [side > 0 ? hx + CW : hx, hy + CH / 2, DECK_Z];
  }

  /**
   * Where the winch line runs from, in landing tiles and tiles up: the Sitter's hook block,
   * raised with its body, when the 3D renderer draws the frame, else the 2D crane's hook.
   */
  private winchPoint(): [number, number, number] {
    const stand = this.stand as Stand;
    const world = this.world;
    if (world && this.drawn3()) {
      const { x: hx, y: hy } = stand.landing.city;
      const [x, y, z] = winchAt(stand.size, this.aboardLift(world, 0));
      return [hx + x, hy + y, z];
    }
    const [x, y, z] = stand.winch;
    return [x, y, z];
  }

  /** Whether the 3D renderer draws the frame: on a landing, or in transit once there is land to lay. */
  private drawn3(): boolean {
    return !!this.three && (!this.transit || this.laid3());
  }

  /**
   * Whether those standing on the deck are named as one bunch in the deck's column (#978, the
   * brief on #978 and art.md section 11, "A bunch is named in a column"): from the siege to
   * lift-off, and in transit outside a raid. Everyone aboard is named then, not four at a time.
   */
  private bunchAboard(world: World): boolean {
    const cycle = world.cycle;
    if (!cycle) return false;
    if (this.transit) return this.raidOpen(world.tick) < 0.5;
    return world.tick >= siegeAt(cycle);
  }

  /** The deck column's anchor on screen, with the camera at `v`: its near top corner. */
  private deckAnchor(where: DeckPlace, v: View): [number, number] {
    const [fx] = toScreen(v, where.foot[0], where.foot[1], where.foot[2]);
    const [, ry] = toScreen(v, where.rail[0], where.rail[1], where.rail[2]);
    const y = ry + (where.shift ?? 0) * ROW;
    if (where.edge === undefined) return [fx + where.side * DECK_GAP, y];
    // Against the rule: the column's far edge on it, its near edge `edge` px in.
    return [where.side > 0 ? W - RULE - where.edge : RULE + where.edge, y];
  }

  /**
   * The deck's column for this tick, with plates `widths` wide on its lines: at the first of
   * `places` where it fits inside the rule with the camera at either end of the tick, clear of
   * `city` (the hull and legs) and of `keep` (a den's lettering, the corner slips), or null when
   * it fits at none. It stands level with the far rail, or as many lines lower as it takes to
   * keep clear, and keeps its place and drop while they stay clear. A new place is also taken
   * clear of `shore`, the citizens standing ashore, where there is one. When the place or drop
   * changes, the plates in the column are moved with the anchor so they stay where they are
   * drawn, and go to their new lines from there.
   *
   * It keeps clear of `monsters` too (art.md, section 11): a new place is taken where no plate,
   * with its shadow and MONSTER_CLEAR px round it, meets a monster's box. The place it holds it
   * keeps while a monster only walks under it, and leaves once one has stood under it for
   * MONSTER_UNDER layouts. Where no place is clear of monsters it takes the one with the least
   * monster under its plates and stays up, holding that place unless another has under half as
   * much.
   */
  private deckAt(
    places: readonly DeckPlace[],
    widths: number[],
    keep: readonly Box[],
    city: readonly Box[],
    shore: readonly Box[],
    monsters: readonly { key: string; box: Box }[] = [],
  ): { deck: Deck; where: DeckPlace } | null {
    const wide = Math.max(0, ...widths);
    const tall = Math.max(1, widths.length) * ROW;
    const walls = [...keep, ...city];
    const at = (
      w: DeckPlace,
      spare: number,
      figures: readonly Box[],
      pad = 4,
      against: readonly Box[] = walls,
    ): Deck | null => {
      const clear = figures.length ? [...against, ...figures] : against;
      const rule = RULE + spare;
      const [x, y] = this.deckAnchor(w, this.viewAt(0));
      const [ex, ey] = this.deckAnchor(w, this.viewAt(1));
      for (const [ax, ay] of [
        [x, y],
        [ex, ey],
      ] as const) {
        const left = w.side > 0 ? ax : ax - wide;
        if (left < rule || left + wide > W - rule || ay < rule || ay + tall > H - rule) return null;
        const box: Box = [left - pad, ay - pad, left + wide + pad, ay + tall + pad + spare];
        if (clear.some((k) => k[0] < box[2] && box[0] < k[2] && k[1] < box[3] && box[1] < k[3]))
          return null;
      }
      return this.deckOn(w);
    };
    const bodies = monsters.map((m) => m.box);
    const coverOf = (d: Deck): number =>
      Math.max(
        monsterCover(columnBoxes(d.x, d.y, d.side, widths), bodies),
        monsterCover(columnBoxes(d.ex, d.ey, d.side, widths), bodies),
      );
    const stood = [...this.underColumn.values()].some((n) => n >= MONSTER_UNDER);
    const was = this.deck;
    const settled = this.columnSettled();
    const same = (p: DeckPlace): boolean =>
      !!was && p.side === was.side && (p.edge === undefined) === (was.edge === undefined);
    // Its top is level with the far rail, or as many lines lower as it takes to clear a den's
    // lettering and the slips (`keep`): what else is in the way sends it to the next place
    // before it goes further down.
    const dropped = (p: DeckPlace): DeckPlace | null => {
      for (let shift = 0; shift <= DECK_DROPS; shift++)
        if (at({ ...p, shift }, 0, [], 4, keep)) return { ...p, shift };
      return null;
    };
    // It keeps its place while that stays clear, but goes back outside the feet, the first of
    // `places`, once that has a line's room to spare, so it doesn't flit between the two.
    const tries: [DeckPlace, number][] = [];
    const first = places[0] && dropped(places[0]);
    if (first && !same(first)) tries.push([first, ROW]);
    const order = [...places.filter(same), ...places.filter((q) => !same(q))];
    const level = order.map(dropped);
    for (const q of level) if (q) tries.push([q, 0]);
    // Only once no place at that height is clear does it drop further, and by at most
    // DECK_NUDGE lines, to keep off a citizen or a monster standing under it.
    for (let k = 1; k <= DECK_NUDGE; k++)
      for (const q of level) if (q) tries.push([{ ...q, shift: (q.shift ?? 0) + k }, 0]);
    // Where the city fills the frame, as in transit, no place level with the rail has room for
    // it under the frame's bottom or clear of the legs. Then, before it comes down, it stands as
    // few lines above the rail as clears them, against the frame's edge where the feet are near it.
    if (!tries.some(([p]) => at(p, 0, [])))
      for (const p of order)
        for (let shift = -1; shift >= -Math.ceil(H / ROW); shift--) {
          const q = { ...p, shift };
          if (at(q, 0, [])) {
            tries.push([q, 0]);
            break;
          }
        }
    // Clear of the citizens ashore if it can be, for a place it doesn't already stand in; past
    // that, clear of the walls alone. A new place is taken with a line's room to spare under it
    // where there is one, so a name joining doesn't move the column again straight away.
    const kept = (p: DeckPlace): boolean => same(p) && (p.shift ?? 0) === (was?.shift ?? 0);
    const room = (p: DeckPlace, spare: number): number => (kept(p) ? spare : Math.max(spare, ROW));
    const passes = [
      ...tries.map(([p, spare]) => [p, room(p, spare), kept(p) ? [] : shore] as const),
      ...tries.map(([p, spare]) => [p, room(p, spare), []] as const),
      ...tries.map(([p, spare]) => [p, spare, []] as const),
    ];
    const take = (deck: Deck, where: DeckPlace): { deck: Deck; where: DeckPlace } => {
      if (was) {
        // Moved with the anchor, so they are drawn where they were and glide to their lines.
        const v = this.viewAt(0);
        const [ox, oy] = this.deckAnchor(was, v);
        const [nx, ny] = this.deckAnchor(where, v);
        const mx = ox - nx;
        const my = oy - ny;
        if (mx !== 0 || my !== 0)
          for (const [id, p] of this.plates)
            if (p.anchored && p.draw) {
              const [x0, y0, x1, y1] = p.draw;
              this.plates.set(id, { ...p, draw: [x0 + mx, y0 + my, x1 + mx, y1 + my] });
            }
      }
      return { deck, where };
    };
    // While a plate in the column has been lifted within the last second, the column keeps its
    // place as long as nothing meets its plates there, or else drops on the same side, so no
    // name in it is lifted across the city twice in a second.
    if (was && !settled) {
      for (const [p] of [...tries.filter(([q]) => kept(q)), ...tries.filter(([q]) => same(q))]) {
        const deck = kept(p) ? at(p, 0, [], 0) : at(p, 0, []);
        if (!deck) continue;
        this.columnCover = { cover: coverOf(deck), fallback: false };
        return take(deck, p);
      }
    }
    // Past every place clear of monsters, the least covered of those clear of the rest.
    let least: { deck: Deck; where: DeckPlace; cover: number } | null = null;
    let held: { deck: Deck; where: DeckPlace; cover: number } | null = null;
    for (const [where, spare, figures] of passes) {
      const deck = at(where, spare, figures);
      if (!deck) continue;
      const cover = coverOf(deck);
      this.columnCover = { cover, fallback: false };
      if (cover === 0 || (kept(where) && !stood)) return take(deck, where);
      if (!least || cover < least.cover) least = { deck, where, cover };
      if (kept(where) && !held) held = { deck, where, cover };
    }
    const fallback = held && least && least.cover * 2 >= held.cover ? held : least;
    if (!fallback) return null;
    this.columnCover = { cover: fallback.cover, fallback: true };
    return take(fallback.deck, fallback.where);
  }

  /** Whether no plate in the deck's column was lifted within the last HOLD layouts. */
  private columnSettled(): boolean {
    for (const p of this.plates.values())
      if (p.anchored && p.slot !== undefined && !p.hidden && (p.still ?? HOLD) < HOLD) return false;
    return true;
  }

  /** The deck's column at `where` this tick: its anchor at either end of the tick, and its rim leader's end. */
  private deckOn(where: DeckPlace): Deck {
    const [x, y] = this.deckAnchor(where, this.viewAt(0));
    const [ex, ey] = this.deckAnchor(where, this.viewAt(1));
    const rim = toScreen(this.viewAt(0), ...this.deckRim(where.side));
    return { x, y, ex, ey, side: where.side, rim: [rim[0], rim[1]] };
  }

  /**
   * The horde's bodies drawn singly on screen at the tick (black.ts, `horde`), as boxes about their
   * feet, at most HORDE_DRAWINGS as the frame draws them; none before the sighting or in transit.
   */
  private hordeBoxes(world: World, v: View): { key: string; box: Box }[] {
    const cycle = world.cycle;
    if (!cycle) return [];
    const bodies = hordeOn(this.stand as Stand, !!this.transit, world.tick - cycle.start, v.tile);
    const out: { key: string; box: Box }[] = [];
    for (const [i, b] of bodies.entries()) {
      const [sx, sy] = toScreen(v, b.x, b.y);
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 80) continue;
      if (out.length >= HORDE_DRAWINGS) break;
      let box: Box;
      if (b.swarm === undefined) {
        const [x0, y0, x1, y1] = monsterBox(b.family, b.pose, b.facing, b.build ?? 0);
        box = [sx + x0, sy + y0, sx + x1, sy + y1];
      } else {
        const s = this.frames.swarm(b.swarm, b.facing, null, PX);
        box = [sx - s.ax, sy - s.ay, sx - s.ax + s.r.w, sy - s.ay + s.r.h];
      }
      out.push({ key: `h${b.id ?? -1 - i}`, box });
    }
    return out;
  }

  /** The hull's box on screen, from the houses' tops to the foot of its cutaway, with the camera at `v`. */
  private hullBox(v: View): Box {
    const stand = this.stand as Stand;
    const { x: hx, y: hy } = stand.landing.city;
    const marks = cityMarks(stand.size);
    const [CW, CH] = marks.hull;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [
      [hx, hy],
      [hx + CW, hy],
      [hx, hy + CH],
      [hx + CW, hy + CH],
    ] as const)
      for (const z of [marks.belly, marks.deck, marks.roofs]) {
        const [sx, sy] = toScreen(v, x, y, z);
        xs.push(sx);
        ys.push(sy);
      }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  /**
   * The city's legs on screen, with the camera at `v`: each run from hip to knee to ankle to foot
   * as boxes along it, as wide as the thigh, and each foot pad.
   */
  private legBoxes(v: View): Box[] {
    const stand = this.stand as Stand;
    const { x: hx, y: hy } = stand.landing.city;
    const [ox, oy] = toScreen(v, hx, hy, 0);
    const out: Box[] = [];
    const marks = cityMarks(stand.size);
    for (const [i, l] of marks.legs.entries()) {
      const pad = marks.feet[i]?.r ?? 0;
      // Half the thigh's width on screen, measured along the ground.
      const [wx, wy] = toScreen(v, hx + l.wide / 2 + 0.2, hy, 0);
      const r = Math.hypot(wx - ox, wy - oy);
      const pts = [l.hip, l.knee, l.ankle, [l.foot[0], l.foot[1], 0] as const].map(([x, y, z]) =>
        toScreen(v, hx + x, hy + y, z),
      );
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i] as [number, number];
        const [bx, by] = pts[i + 1] as [number, number];
        for (let k = 0; k < 3; k++) {
          const x0 = ax + ((bx - ax) * k) / 3;
          const y0 = ay + ((by - ay) * k) / 3;
          const x1 = ax + ((bx - ax) * (k + 1)) / 3;
          const y1 = ay + ((by - ay) * (k + 1)) / 3;
          out.push([
            Math.min(x0, x1) - r,
            Math.min(y0, y1) - r,
            Math.max(x0, x1) + r,
            Math.max(y0, y1) + r,
          ]);
        }
      }
      const xs: number[] = [];
      const ys: number[] = [];
      for (const [dx, dy] of [
        [-pad, -pad],
        [pad, -pad],
        [-pad, pad],
        [pad, pad],
      ] as const) {
        const [sx, sy] = toScreen(v, hx + l.foot[0] + dx, hy + l.foot[1] + dy, 0);
        xs.push(sx);
        ys.push(sy);
      }
      out.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    }
    return out;
  }

  /**
   * Who of those aboard is named in the deck's column (art.md, section 11): the called, anyone
   * fighting, and the rest four at a time, in turn every 5 seconds, longest without a tag first.
   * A place left by someone who steps off is taken straight away. One just come aboard with a
   * tag joins the turn even when it is full, so that tag glides into the column rather than going.
   */
  private deckChoice(aboard: Actor[], tick: number): Actor[] {
    const first = aboard.filter((a) => this.calls.has(a.id));
    const fighting = aboard.filter(
      (a) => !this.calls.has(a.id) && (this.mem.get(a.id)?.target ?? null) !== null,
    );
    const rest = aboard.filter((a) => !this.calls.has(a.id) && !fighting.includes(a));
    const longest = (p: Actor, q: Actor) =>
      (this.mem.get(p.id)?.namedAt ?? 0) - (this.mem.get(q.id)?.namedAt ?? 0) || p.id - q.id;
    const ids = new Set(rest.map((a) => a.id));
    // A turn waits up to a second for the column to settle, so it doesn't move a name that has
    // just been lifted.
    const due = tick - this.deckTurnAt;
    if (due >= 6 * TICKS_PER_SECOND || (due >= 5 * TICKS_PER_SECOND && this.columnSettled())) {
      // One resting after a down or the winch that is in the turn stays in it until its rest is
      // over (#938), so a tag that came up the line stays until it walks off.
      const resting = rest.filter(
        (a) => this.deckTurn.has(a.id) && this.tags.get(a.id)?.state === "rest",
      );
      const others = [...rest].filter((a) => !resting.includes(a)).sort(longest);
      this.deckTurn = new Set(
        [...resting.slice(0, 2 * MOST_ABOARD), ...others]
          .slice(0, Math.max(MOST_ABOARD, Math.min(resting.length, 2 * MOST_ABOARD)))
          .map((a) => a.id),
      );
      this.deckTurnAt = tick;
    } else {
      for (const id of this.deckTurn) if (!ids.has(id)) this.deckTurn.delete(id);
      const tagged = (a: Actor) => {
        const p = this.plates.get(a.id);
        return p && !p.hidden ? 0 : 1;
      };
      const waiting = rest
        .filter((a) => !this.deckTurn.has(a.id))
        .sort((p, q) => tagged(p) - tagged(q) || longest(p, q));
      // One come aboard with a tag joins even a full turn until the next, so the tag glides in,
      // up to twice the turn, past which the column could stand taller than the frame.
      for (const a of waiting) {
        const most = tagged(a) === 0 ? 2 * MOST_ABOARD : MOST_ABOARD;
        if (this.deckTurn.size < most) this.deckTurn.add(a.id);
      }
    }
    const turn = rest.filter((a) => this.deckTurn.has(a.id));
    return [...first, ...fighting, ...turn].slice(0, MOST_PLATES);
  }

  private widths = new Map<string, number>();
  private measure: CanvasRenderingContext2D | null = null;
  /** How wide `text` is set at `size` px in the face, in whole px. */
  private textW(text: string, size: number): number {
    const key = `${size}/${text}`;
    const hit = this.widths.get(key);
    if (hit !== undefined) return hit;
    this.measure ??= document.createElement("canvas").getContext("2d");
    const g = this.measure as CanvasRenderingContext2D;
    g.font = `500 ${size}px ${FACE}`;
    const w = Math.ceil(g.measureText(text).width);
    this.widths.set(key, w);
    return w;
  }

  /**
   * What a citizen's plate shows past its name this tick (#938): called, its cap, whether its
   * letters are at 60% ink, a called tag's drinks left and things carried, and the gauge's fill.
   */
  private lookOf(a: Actor): PlateLook & { called: boolean } {
    const called = this.calls.has(a.id);
    const t = this.tags.get(a.id);
    return {
      called,
      cap: t?.cap ?? null,
      quiet: !called && !this.loud.has(a.id),
      counts: called && !this.bare.has(a.id) ? [a.flask, a.haul.length] : null,
      gauge: t && t.px > 0 ? { px: t.px, red: t.red } : null,
    };
  }

  /** Where the parts of a citizen's plate go across it this tick (`plateLayout`). */
  private partsOf(a: Actor, tabLeft: boolean): PlateParts {
    const look = this.lookOf(a);
    const counts = look.counts
      ? ([
          this.textW(String(look.counts[0]), NAME_SIZE),
          this.textW(String(look.counts[1]), NAME_SIZE),
        ] as const)
      : null;
    return plateLayout(
      this.textW(a.name, look.called ? CALLED_SIZE : NAME_SIZE),
      look.called,
      tabLeft,
      !!look.cap,
      counts,
    );
  }

  /**
   * A plate's bitmap (art.md, section 11): the name on a flat plate with clipped corners and an ink
   * contour, the owner's two dyes on a tab at the end toward the owner (`tabLeft`), and its hard
   * shadow east and south; at the far end the gauge and the cap, if it has one. A called
   * plate is ink with the letters and a keyline in the plate's colour, 32 px tall, drawn
   * CALLED_PROUD px above its laid box. The gauge's fill is part of the bitmap, so a tag is one
   * sprite and a new fill is a new bitmap.
   */
  private plateSprite(a: Actor, tabLeft: boolean): Sprite {
    const look = this.lookOf(a);
    const { called } = look;
    const w = this.partsOf(a, tabLeft).w;
    const key = [
      "plate",
      called ? `c${look.counts?.join(",")}` : look.quiet ? "q" : "f",
      tabLeft ? "l" : "r",
      look.cap ?? "",
      look.gauge ? `${look.gauge.red ? "r" : "i"}${look.gauge.px}` : "",
      a.name,
      this.three ? "dim" : "",
    ].join("/");
    return this.frames.painted(key, true, () => {
      const canvas = document.createElement("canvas");
      canvas.width = w + SHADOW_DX;
      canvas.height = PLATE_H + (called ? 2 * CALLED_PROUD : 0) + SHADOW_DY;
      paintPlate(
        canvas.getContext("2d") as CanvasRenderingContext2D,
        a.name,
        called,
        tabLeft,
        look,
      );
      if (this.three) dimPaper(canvas);
      return { canvas, ax: 0, ay: called ? CALLED_PROUD : 0 };
    });
  }

  /**
   * Each den's lettering, `den A 28`, centred under the mouth: what a chatter types to send a
   * citizen there (art.md, section 11). It is set lighter than a name tag, with no plate, and a
   * citizen on it is drawn over it. `x`, `y` and the box are the sprite's top left and extent on
   * screen.
   */
  private denLabels(
    v: View,
  ): { s: Sprite; x: number; y: number; den: Landing["dens"][number]; box: Box }[] {
    const stand = this.stand;
    if (!stand || !this.lettering) return [];
    return stand.landing.dens.map((den) => {
      const s = this.denSprite(`den ${den.letter} ${den.level}`);
      const [sx, sy] = toScreen(v, den.x + 0.5, den.y + 0.62);
      const x = Math.round(sx - s.r.w / 2);
      const y = Math.round(sy + 4);
      return { s, x, y, den, box: [x, y, x + s.r.w, y + s.r.h] as Box };
    });
  }

  /** A den's lettering: DEN_SIZE px with a paper halo and no plate, the ink at DEN_INK. */
  private denSprite(text: string): Sprite {
    const dim = !!this.three;
    return this.frames.painted(`den/${DEN_SIZE}/${text}${dim ? "/dim" : ""}`, true, () => {
      const g0 = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
      g0.font = `500 ${DEN_SIZE}px ${FACE}`;
      const tw = Math.ceil(g0.measureText(text).width);
      const pad = 4;
      const canvas = document.createElement("canvas");
      canvas.width = tw + pad * 2;
      canvas.height = Math.ceil(DEN_SIZE * 1.45) + 2;
      const g = canvas.getContext("2d") as CanvasRenderingContext2D;
      g.font = `500 ${DEN_SIZE}px ${FACE}`;
      g.textBaseline = "alphabetic";
      const base = Math.round(DEN_SIZE * 1.05) + 2;
      g.strokeStyle = PLATE;
      g.lineWidth = 6;
      g.lineJoin = "round";
      g.strokeText(text, pad, base);
      g.globalAlpha = DEN_INK;
      g.fillStyle = INK;
      g.fillText(text, pad, base);
      g.globalAlpha = 1;
      if (dim) dimPaper(canvas);
      return { canvas, ax: 0, ay: 0 };
    });
  }

  /** Lines of lettering on one plate, right-aligned, in the plate face at `size`. */
  private linesSprite(lines: readonly string[], size: number): Sprite {
    const dim = !!this.three;
    return this.frames.painted(
      `lines/${size}/${lines.join("\n")}${dim ? "/dim" : ""}`,
      true,
      () => {
        const g0 = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
        g0.font = `500 ${size}px ${FACE}`;
        const tw = Math.ceil(Math.max(...lines.map((l) => g0.measureText(l).width)));
        const pad = 12;
        const row = Math.ceil(size * 1.3);
        const canvas = document.createElement("canvas");
        canvas.width = tw + pad * 2;
        canvas.height = row * lines.length + 12;
        const g = canvas.getContext("2d") as CanvasRenderingContext2D;
        g.fillStyle = PLATE;
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.strokeStyle = PLATE_EDGE;
        g.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
        g.font = `500 ${size}px ${FACE}`;
        g.textBaseline = "alphabetic";
        g.textAlign = "right";
        g.fillStyle = INK;
        for (const [i, l] of lines.entries())
          g.fillText(l, canvas.width - pad, 6 + row * i + Math.round(size * 1.05));
        if (dim) dimPaper(canvas);
        return { canvas, ax: 0, ay: 0 };
      },
    );
  }

  /** A lettered bitmap: text on a plate, or text with a pale edge for the numbers. */
  private textSprite(text: string, size: number, plate: boolean): Sprite {
    const dim = !!this.three;
    return this.frames.painted(
      `text/${plate ? 1 : 0}/${size}/${text}${dim ? "/dim" : ""}`,
      true,
      () => {
        const g0 = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
        g0.font = `500 ${size}px ${FACE}`;
        const tw = Math.ceil(g0.measureText(text).width);
        const pad = plate ? 12 : 3;
        const canvas = document.createElement("canvas");
        canvas.width = tw + pad * 2;
        canvas.height = Math.ceil(size * 1.45) + (plate ? 8 : 2);
        const g = canvas.getContext("2d") as CanvasRenderingContext2D;
        if (plate) {
          g.fillStyle = PLATE;
          g.fillRect(0, 0, canvas.width, canvas.height);
          g.strokeStyle = PLATE_EDGE;
          g.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
        }
        g.font = `500 ${size}px ${FACE}`;
        g.textBaseline = "alphabetic";
        const base = Math.round(size * 1.05) + (plate ? 4 : 1);
        if (!plate) {
          g.strokeStyle = PLATE;
          g.lineWidth = 3;
          g.lineJoin = "round";
          g.strokeText(text, pad, base);
        }
        g.fillStyle = INK;
        g.fillText(text, pad, base);
        if (dim) dimPaper(canvas);
        return { canvas, ax: plate ? 0 : canvas.width / 2, ay: plate ? 0 : canvas.height };
      },
    );
  }

  // -------------------------------------------------------------------------
  // Drawing

  /** Draws the landing `t` seconds on the sim's clock, with the corners if lettering is on. */
  draw(t: number, corners: Corners | null): void {
    if (this.lost || !this.ready) return;
    try {
      this.drawFrame(t, corners);
    } catch (error) {
      if (this.painter.kind !== "webgl") throw error;
      console.warn("WebGL 2 failed drawing the landing, going on with Canvas 2D", error);
      this.fallBack();
      this.drawFrame(t, corners);
    }
  }

  /** Waits for the frame to be drawn: one pixel read back. */
  finish(): void {
    if (!this.lost) this.painter.finish();
  }

  private drawFrame(t: number, corners: Corners | null): void {
    const world = this.world as World;
    const stand = this.stand as Stand;
    const p = this.painter;
    const frames = this.frames;
    frames.frame++;
    frames.deadline = performance.now() + BAKE_MS;
    const f = Math.max(0, Math.min(0.999, t / TICK - world.tick));
    // Under `?3d` the figure's height and the hull's ride go on every frame through a move.
    if (this.moves) this.frameAt(world.tick + f);
    const v = this.viewAt(f);
    const cycle = world.cycle;
    if (!cycle) return;
    const ct = world.tick - cycle.start;
    const transit = this.transit;
    // Past the country's bitmap is the ground's outside colour, held from the sighting: it goes
    // to dusk over the first quarter of the sweep, with the far country beside it (`duskOf`).
    // In transit the land fills the frame.
    const outside = transit ? transit.land.wash.open : stand.plan.wash.outside;
    const late = Math.max(0, Math.min(1, (ct + f - SIGHTING) / (SWEEP / 4)));
    const clear = !transit && ct >= SIGHTING ? dusked(outside, duskBy(late)) : outside;
    p.begin(clear);
    // In the default view, the 3D scene in place of the 2D frame, with the same lettering over it
    // (#946): on a landing, from the sighting with the dusk, the horde and the shield (#952), and
    // in transit once there is land to lay (#953).
    this.blowsShown = [];
    if (this.three && (!transit || this.laid3())) {
      try {
        this.drawThree(this.three, world, f, v, corners);
        return;
      } catch (error) {
        console.warn("the 3D landing failed, drawing it 2D", error);
        this.three = null;
        // Back to one buffer pixel a layout pixel, as the 2D view is drawn.
        this.resize(this.size);
        p.begin(clear);
      }
    }

    // The country past the map's edge, then the ground over it, each one quad at the camera's
    // scale. In transit, the land moving under the city, the shadows on it and the far legs.
    const ck = v.tile / stand.countryAt.tile;
    const k = v.tile / stand.bakedAt.tile;
    const walking = transit ? this.drawLand(world, f) : null;
    if (!transit) {
      p.ground(stand.country, v.ox - stand.countryAt.ox * ck, v.oy - stand.countryAt.oy * ck, ck);
      p.ground(stand.ground, v.ox - stand.bakedAt.ox * k, v.oy - stand.bakedAt.oy * k, k);
    }

    // The black, and the horde along it.
    const held = transit ? null : this.blackAt(ct);
    if (this.black) {
      // The rings are the open ground's; filled even-odd with the frame round them, the black is
      // everything else, the country past the map's edge with it.
      // The held land is the same ground at dusk, with nothing laid over it: the country and
      // the ground drawn again through a colour matrix, in three steps from the front in, each
      // a tile wide but the last (art.md, section 3).
      const frame = new Float32Array([-8, -8, W + 8, -8, W + 8, H + 8, -8, H + 8]);
      const toFrame = (ring: Float32Array): Float32Array => {
        const out = new Float32Array(ring.length);
        for (let i = 0; i < ring.length; i += 2) {
          out[i] = v.ox + ((ring[i] as number) - SHEAR * (ring[i + 1] as number)) * v.tile;
          out[i + 1] = v.oy + DEPTH * (ring[i + 1] as number) * v.tile;
        }
        return out;
      };
      const layers = [
        {
          img: stand.country,
          x: v.ox - stand.countryAt.ox * ck,
          y: v.oy - stand.countryAt.oy * ck,
          s: ck,
        },
        { img: stand.ground, x: v.ox - stand.bakedAt.ox * k, y: v.oy - stand.bakedAt.oy * k, s: k },
      ];
      // All the held land at dusk first, then each step as the band between the open ground and
      // the open ground grown, the outer step first, so the frame is drawn over once and the
      // steps only round the open ground.
      const [open, one, two] = this.black.steps.map((rings) => rings.map(toFrame)) as [
        Float32Array[],
        Float32Array[],
        Float32Array[],
      ];
      p.groundIn([frame, ...open], layers, DUSK_STEPS[2]);
      p.groundIn([...open, ...two], layers, DUSK_STEPS[1]);
      p.groundIn([...open, ...one], layers, DUSK_STEPS[0]);
    }
    // The horde: its bodies on the held land (black.ts, `horde`), at most HORDE_DRAWINGS.
    const hordeBodies: readonly HordeBody[] = held
      ? horde(hordeLanes(stand.landing, frontOf(stand.landing), stand.plan.grid), ct + f, v.tile)
      : [];

    // Trees and rocks stand on the ground, thinned as the camera widens.
    const keepShare = Math.max(0.3, Math.min(1, (v.tile - 8) / 18));
    // On held land they stand at dusk, in two tones, once the dusk has reached them.
    const b = transit ? null : this.black;
    const dusk = b ? duskOf(stand.landing, frontOf(stand.landing), stand.plan.grid) : null;
    const atDusk = (x: number, y: number): boolean => {
      if (!b || !dusk) return false;
      const i = duskIndex(dusk, x, y);
      return i < 0 || b.atDusk[i] === 1;
    };
    const scenery: { s: Standing; sx: number; sy: number; dusk: boolean }[] = [];
    for (const s of stand.scenery) {
      if (s.hash > keepShare) continue;
      const dusk = atDusk(s.x, s.y);
      const [sx, sy] = toScreen(v, s.x, s.y);
      if (sx < -80 || sx > W + 80 || sy < -20 || sy > H + 160) continue;
      scenery.push({ s, sx, sy, dusk });
    }
    const places: { kind: PlaceKind; build: number; sx: number; sy: number }[] = [];
    const opened = new Set(world.plate?.opened ?? []);
    for (const pl of stand.places) {
      if (held && held[(Math.floor(pl.y) + PAD) * stand.plan.grid.w + Math.floor(pl.x) + PAD] === 1)
        continue;
      const kind: PlaceKind = pl.kind === "chest" && opened.has(pl.chest) ? "chest-open" : pl.kind;
      const [sx, sy] = toScreen(v, pl.x, pl.y);
      if (sx < -150 || sx > W + 150 || sy < -50 || sy > H + 200) continue;
      places.push({ kind, build: pl.build, sx, sy });
    }
    const markers: { s: Sprite; sx: number; sy: number }[] = [];
    for (const drop of world.drops) {
      if (drop.bundle || !(MARKED as readonly string[]).includes(drop.kind)) continue;
      const kind = drop.kind as Marked;
      const name = kind === "unique" && drop.item && this.lettering ? itemName(drop.item) : "";
      const x = drop.x - leftOf(world) + 0.5;
      const y = drop.y - topOf(world) + 0.5;
      // In transit a drop lies on the deck, where its raider fell.
      const [sx, sy] = transit
        ? toScreen(v, ...this.drawnAt(x, y), this.zAt(x, y))
        : toScreen(v, x, y);
      markers.push({ s: frames.drawing(markerDrawing(kind, PX, name)), sx, sy });
    }
    const drawn = this.figures(world, f, v);
    const city = this.cityAt(v.tile, world);

    // Every cast shadow, in one flat layer on the ground under everything that stands (art.md,
    // section 4): rocks and places from their solids, the city from its parts, and each figure
    // and marker from its own bitmap laid along the ground. Woods and ridges have theirs in the
    // ground's bitmap.
    p.shadowsBegin(SHADOW_RGBA);
    for (const { s, sx, sy } of scenery) {
      if (s.kind !== "rock") continue;
      const sp = frames.drawing(placeShadow(s.kind, s.build, PX));
      p.shadow(sp.r, upright(sp, sx, sy));
    }
    for (const pl of places) {
      const sp = frames.drawing(placeShadow(pl.kind, pl.build, PX));
      p.shadow(sp.r, upright(sp, pl.sx, pl.sy));
    }
    // In transit the city's shadow is cast on the land with the legs where they are (`drawLand`).
    if (city && !transit)
      for (const poly of city.shadow) {
        const pts: number[] = [];
        for (let i = 0; i < poly.length; i += 2)
          pts.push(
            ...toScreen(
              v,
              stand.landing.city.x + (poly[i] as number),
              stand.landing.city.y + (poly[i + 1] as number),
            ),
          );
        p.shadowPolygon(pts);
      }
    for (const d of drawn) {
      if (d.lying || !d.shade) continue;
      p.shadow(d.s.r, castQuad(d.s.r.w, d.s.r.h, d.s.ax, d.s.ay, d.shade[0], d.shade[1]));
    }
    if (!transit)
      for (const m of markers)
        p.shadow(m.s.r, castQuad(m.s.r.w, m.s.r.h, m.s.ax, m.s.ay, m.sx, m.sy));
    p.shadowsEnd();

    // The country's trees, thinner and a value darker, at dusk once the dusk sweeps over them
    // from the sighting; then the map's trees and rocks.
    for (const s of stand.countryTrees) {
      const [sx, sy] = toScreen(v, s.x, s.y);
      if (sx < -60 || sx > W + 60 || sy < -10 || sy > H + 120) continue;
      const dark = darkDrawing(placeDrawing(s.kind, s.build, PX));
      const sp = frames.drawing(atDusk(s.x, s.y) ? duskDrawing(dark) : dark);
      p.sprite(sp.r, sx - sp.ax, sy - sp.ay);
    }
    for (const { s, sx, sy, dusk } of scenery) {
      const d = placeDrawing(s.kind, s.build, PX);
      const sp = frames.drawing(dusk ? duskDrawing(d) : d);
      p.sprite(sp.r, sx - sp.ax, sy - sp.ay);
    }

    // Lying bodies, then everything standing by the screen height of its ground anchor. What
    // isn't a citizen and stands north of the hull is drawn before the city, which stands in
    // front of it; everything else after, so nothing of the city is ever over a citizen, and
    // citizens after everything else, so no monster or place is either (art.md, section 4).
    const lying: { key: number; citizen: boolean; s: Sprite; x: number; y: number }[] = [];
    for (const b of this.bodies) {
      const pose = monsterPose({
        id: b.id,
        family: b.family,
        deadFor: world.tick - b.at,
        bit: false,
        struck: false,
        windup: 0,
        step: null,
        wake: 0,
        sentinel: false,
        near: false,
      });
      if (!pose) continue;
      const s = frames.monster(b.family, pose.pose, b.facing, this.px, "awake", b.build);
      // In transit a raider falls on the deck.
      const z = transit ? this.zAt(b.x, b.y) : 0;
      const [sx, sy] = toScreen(v, b.x, b.y, z);
      const key = z > 0 ? standKey(v, stand.landing.city, b.x, b.y, z) : sy;
      lying.push({ key, citizen: false, s, x: sx, y: sy });
    }
    for (const d of drawn)
      if (d.lying) lying.push({ key: d.sy, citizen: d.citizen, s: d.s, x: d.sx, y: d.sy });
    lying.sort((a, b) => a.key - b.key);

    type Item = { key: number; x: number; order: number; citizen: boolean; draw: () => void };
    const items: Item[] = [];
    for (const { kind, build, sx, sy } of places) {
      const sp = frames.drawing(placeDrawing(kind, build, PX));
      items.push({
        key: sy,
        x: sx,
        order: 0,
        citizen: false,
        draw: () => p.sprite(sp.r, sx - sp.ax, sy - sp.ay),
      });
    }
    for (const d of drawn) {
      if (d.lying) continue;
      items.push({
        key: d.key,
        x: d.sx,
        order: 10,
        citizen: d.citizen,
        draw: () => p.sprite(d.s.r, d.sx - d.s.ax, d.sy - d.s.ay),
      });
    }
    // A drop on the deck in transit is sorted as the deck's front row, so the hull never covers it.
    const deckFront = toScreen(v, 0, stand.landing.city.y + CITIES[stand.size].hull[1])[1];
    for (const { s: sp, sx, sy } of markers)
      items.push({
        key: transit ? Math.max(sy, deckFront) : sy,
        x: sx,
        order: 5,
        citizen: false,
        draw: () => p.sprite(sp.r, sx - sp.ax, sy - sp.ay),
      });
    let hordeDrawn = 0;
    for (const b of hordeBodies) {
      const [sx, sy] = toScreen(v, b.x, b.y);
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 80) continue;
      // The groups come clumps first, then packs, then walkers: past the cap, the furthest go.
      if (hordeDrawn >= HORDE_DRAWINGS) break;
      hordeDrawn++;
      const sp =
        b.swarm === undefined
          ? frames.monster(b.family, b.pose, b.facing, PX, "horde", b.build ?? 0)
          : frames.swarm(
              b.swarm,
              b.facing,
              b.pose.startsWith("walk") ? ((Number(b.pose.slice(4)) % 2) as 0 | 1) : null,
              PX,
            );
      const a = b.alpha ?? 1;
      items.push({
        key: sy,
        x: sx,
        order: 10,
        citizen: false,
        draw: () => p.sprite(sp.r, sx - sp.ax, sy - sp.ay, 1, a),
      });
    }
    items.sort((a, b) => a.key - b.key || a.order - b.order);
    const north = toScreen(v, 0, stand.landing.city.y)[1];
    const behind = (q: { key: number; citizen: boolean }): boolean =>
      city !== null && !q.citizen && q.key < north;
    // What isn't a citizen and stands east or west of the hull, north of the near feet, is drawn
    // before the near legs, which stand in front of it.
    const hx = stand.landing.city.x;
    const [CW] = CITIES[stand.size].hull;
    const nearFoot = legsOf(stand.size).find((l) => l.near && !l.middle)?.foot[1] ?? 0;
    const nearFeet = toScreen(v, 0, stand.landing.city.y + nearFoot)[1];
    const beside = (q: { key: number; x: number; citizen: boolean }): boolean => {
      if (city === null || q.citizen || q.key < north || q.key >= nearFeet) return false;
      const [tx] = toTile(v, q.x, q.key);
      return tx < hx || tx > hx + CW;
    };
    for (const l of lying) if (behind(l)) p.sprite(l.s.r, l.x - l.s.ax, l.y - l.s.ay);
    for (const it of items) if (behind(it)) it.draw();

    // The city, whole: the smoke and the flag at this beat, the parts that hold still, and the
    // dust on the ticks after the legs plant.
    if (city) {
      const ck = v.tile / city.tile;
      const [ox, oy] = toScreen(v, stand.landing.city.x, stand.landing.city.y);
      const put = (q: CityPiece): void => p.ground(q.canvas, ox - q.ax * ck, oy - q.ay * ck, ck);
      put(city.sky[((world.tick % 4) + 4) % 4] as CityPiece);
      const stage =
        !transit && world.cycle ? dustStage(world.tick - world.cycle.start - LEGS_PLANT) : null;
      const dust = stage === null ? null : city.dust[stage];
      for (const q of city.parts) {
        if (q.part === "near-legs") {
          for (const l of lying) if (beside(l)) p.sprite(l.s.r, l.x - l.s.ax, l.y - l.s.ay);
          for (const it of items) if (beside(it)) it.draw();
        }
        put(q);
        if (dust && q.part === "far-legs") put(dust[0]);
      }
      if (dust) put(dust[1]);
      // Walking, the near legs on this frame, in front of the hull.
      if (walking) {
        for (const l of lying) if (beside(l)) p.sprite(l.s.r, l.x - l.s.ax, l.y - l.s.ay);
        for (const it of items) if (beside(it)) it.draw();
        const g = this.transitViews(world.tick + f).ground;
        for (const [i, l] of walking.entries()) if (l.near) this.drawLeg(i, l, g);
      }
    }

    this.drawRings(drawn);
    this.drawWinchLines(world, f, v);

    // The rest, with every citizen over every monster and place it overlaps (`coverOrder`).
    const front = coverOrder(
      lying
        .filter((l) => !behind(l) && !beside(l))
        .map((l) => ({
          key: l.key,
          order: 0,
          citizen: l.citizen,
          draw: () => p.sprite(l.s.r, l.x - l.s.ax, l.y - l.s.ay),
        })),
      items.filter((it) => !behind(it) && !beside(it)),
    );
    // `coverOrder` puts every citizen after everything else; the dens' lettering goes between,
    // over the monsters at the mouth and under any citizen standing or lying on it (#874).
    for (const q of front) if (!q.citizen) q.draw();
    this.drawDenLabels(v, held);
    for (const q of front) if (q.citizen) q.draw();
    // The rig alongside stands south of everything aboard, so it is drawn over them.
    if (transit) this.drawRig(world, f, v);

    // The blows: a crescent on the contact tick, and the numbers.
    for (const d of drawn) {
      const m = this.mem.get(d.id);
      if (!d.citizen || !m || m.landedAt !== world.tick) continue;
      const cr = this.crescentSprite(m.facing);
      p.sprite(cr.r, d.sx - cr.ax, d.sy - this.px * 0.62 - cr.ay);
    }
    if (this.lettering) {
      this.drawNumbers(v);
      this.drawNames(world, f, v, drawn, corners);
    }
    p.end();
    this.stats.baked = frames.baked;
    this.stats.bakeMs = Math.round(frames.bakeMs);
    const st = frames.stats();
    const page = Math.min(2048, p.maxTexture);
    this.stats.atlasBytes =
      (st.citizenPages + st.thingPages) * page * page * 4 +
      st.textPages * Math.min(page, 2048) ** 2 * 4 +
      stand.ground.width * stand.ground.height * 4;
  }

  /** Whether the 3D renderer has land to draw transit on: the landing behind, or the one ahead. */
  private laid3(): boolean {
    return this.behind !== null || !!this.ahead?.stand;
  }

  /**
   * The landing as the 3D renderer draws it, put down whole, then the lettering over it. In
   * transit the raiders' rig is drawn over it in 2D. Through the camera's move the names, rings
   * and den labels are lifted and the corners stay (art.md, section 12).
   */
  private drawThree(
    three: Renderer3,
    world: World,
    f: number,
    v: View,
    corners: Corners | null,
  ): void {
    const p = this.painter;
    const figures = this.figures(world, f, v);
    const ct = world.tick - (world.cycle as Cycle).start;
    // In transit there is no black: the stand is the walking city's.
    const held = this.transit ? null : this.blackAt(ct);
    const stood = three.draw(this.frame3(world, f, v, figures, held));
    // Where the 3D scene stood each citizen against its 2D place, which the next layout of the
    // names starts from (#978): on the ground's height, and drawn apart from its neighbours.
    const off = new Map<number, readonly [number, number, number]>();
    if (!this.transit)
      for (const d of figures) {
        const s = d.citizen ? stood.get(d.id) : undefined;
        if (s) off.set(d.id, [s[0] - d.at[0], s[1] - d.at[1], s[2] - d.at[2]]);
      }
    this.stoodBy = off;
    p.refresh(three.canvas);
    // The 3D frame is at the buffer's size; put down over the whole layout.
    p.ground(three.canvas, 0, 0, W / three.canvas.width);
    if (three.close) {
      p.end();
      return;
    }
    // The 2D land's trees in front of the rig are the 2D frame's; a page that drew transit in 2D
    // before the land was laid in 3D would otherwise stamp its last ones over the 3D land.
    this.nearLand = [];
    if (this.transit) this.drawRig(world, f, v);
    const k = this.moveAt(world.tick + f);
    if (k !== null && k < 1) {
      if (this.lettering && corners) this.drawCorners(corners);
      p.end();
      return;
    }
    // On the landing, rings, leaders and plates follow each figure to where the 3D scene stood
    // it: drawn apart from its neighbours, and on the ground's height. In transit the 3D camera
    // is the ground's, not `v`, so they keep the 2D frame's places.
    const drawn = this.transit
      ? figures
      : figures.map((d) => {
          const at = stood.get(d.id);
          if (!at) return d;
          const [sx, sy] = toScreen(v, at[0], at[1], at[2]);
          return { ...d, sx, sy };
        });
    // The numbers go under any citizen they would cover (art.md, section 11): laid first, then
    // the 3D frame put down again inside each such citizen's outline. Only on the landing: in
    // transit the 2D trees in front of the rig are down by now and would be cut out with it. The
    // flat painter keeps one tinted copy a bitmap, which would be last frame's here.
    if (this.lettering) {
      const numbers = this.drawNumbers(v);
      if (numbers.length && p.kind === "webgl" && !this.transit) {
        const rings = [...(three.outlines?.() ?? new Map<number, Float32Array>()).values()].filter(
          (r) => numbers.some((b) => ringMeets(r, b)),
        );
        // One at a time: the rings fill even-odd, and two citizens' outlines may overlap.
        const layer = [{ img: three.canvas, x: 0, y: 0, s: W / three.canvas.width }];
        for (const r of rings) p.groundIn([r], layer, AS_IS);
      }
    }
    this.drawRings(drawn);
    if (!this.transit) {
      this.drawWinchLines(world, f, v);
      // A citizen standing on a den's lettering is drawn over it (art.md, section 11): in 3D the
      // figures are already down, so the lettering leaves out the pixels each one is drawn on.
      const under = drawn.filter((d) => d.citizen).map((d) => this.figureBox(d.sx, d.sy));
      this.drawDenLabels(v, held, under, three);
    }
    if (this.lettering) this.drawUniqueNames(world, three);
    if (this.lettering) this.drawNames(world, f, v, drawn, corners);
    p.end();
  }

  /**
   * From the sighting, what the 3D renderer needs for the dusk, the horde and the shield at `t`
   * ticks from the cycle's 0:00: the same bodies the 2D frame draws, within its frame and its cap.
   */
  private night3(world: World, v: View, t: number, held: Uint8Array | null): Night3 | null {
    const cycle = world.cycle;
    if (!cycle || !held || t < SIGHTING) return null;
    const stand = this.stand as Stand;
    const front = frontOf(stand.landing);
    const grid = stand.plan.grid;
    const bodies: Horde3[] = [];
    for (const b of horde(hordeLanes(stand.landing, front, grid), t, v.tile)) {
      const [sx, sy] = toScreen(v, b.x, b.y);
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 80) continue;
      if (bodies.length >= HORDE_DRAWINGS) break;
      bodies.push({
        id: b.id ?? 0,
        x: b.x,
        y: b.y,
        z: 0,
        family: b.family,
        pose: b.pose,
        facing: b.facing,
        build: b.build ?? 0,
        alpha: b.alpha ?? 1,
        ...(b.swarm === undefined ? {} : { swarm: b.swarm }),
      });
    }
    const siege = siegeAt(cycle);
    const broke = breakAt(cycle);
    return {
      ct: t,
      dusk: duskOf(stand.landing, front, grid),
      horde: bodies,
      held,
      march: front.march,
      siege: siege - cycle.start,
      broke: broke - cycle.start,
      // The stand-in pool (cycle.ts) runs down a point a tick from the siege to the break.
      strength: Math.max(0, Math.min(1, (broke - Math.max(world.tick, siege)) / (broke - siege))),
    };
  }

  /** A Stand as the 3D renderer is handed it, the same object every time. */
  private stand3Of(stand: Stand): Stand3 {
    let s = this.stands3.get(stand);
    if (!s) {
      s = {
        size: stand.size,
        landing: stand.landing,
        grid: stand.plan.grid,
        scenery: stand.scenery,
        places: stand.places,
        countryTrees: stand.countryTrees,
      };
      this.stands3.set(stand, s);
    }
    return s;
  }

  /**
   * In transit, the walking city and the land under it as the 3D renderer is handed them, at
   * `tick` (fractions allowed): the gait, the ride, the landings behind and ahead, and the frame
   * the camera holds on the plant's tick.
   */
  private transit3(tick: number): Transit3 {
    const t = this.transit as Transit;
    const wt = tick - t.plant;
    const legs = legsOf(t.size);
    const b = this.behind;
    return {
      city: this.stand3Of(this.stand as Stand),
      shift: landAt(t.walk, wt),
      settled: t.waiting === null,
      night: t.lift === null ? 0 : nightAfter(tick - t.lift),
      feet: legs.map((_, i) => footAt(t.walk, i, wt)),
      ride: rideAt(t.walk, wt),
      lastStep: legs.map((_, i) => lastStep(t.walk, i) - wt),
      behind: b ? { stand: this.stand3Of(b.stand), at: landAt(t.walk, b.lift - t.plant) } : null,
      ahead: this.ahead?.stand ? this.stand3Of(this.ahead.stand) : null,
      plant: viewOf(openAim(t.size, RIG_SOUTH, 0, W, H), W, H),
    };
  }

  /**
   * A citizen's height on screen for the 3D frame at `tick`: through the camera's move it goes
   * smoothly between its heights at the two ends, rather than in the 2D frame's steps.
   */
  private px3(tick: number): number {
    const m = this.move;
    const k = this.moveAt(tick);
    if (!m || k === null) return this.px;
    const to = this.transit
      ? transitPx(this.heldAim(tick).tile, (this.transit as Transit).aboard)
      : PX;
    return Math.exp(Math.log(m.px) + (Math.log(to) - Math.log(m.px)) * easeMove(k));
  }

  /** What the 3D renderer needs for this frame: everyone where the 2D frame would draw them. */
  private frame3(
    world: World,
    f: number,
    v: View,
    drawn: readonly Drawn[],
    held: Uint8Array | null,
  ): Frame3 {
    const stand = this.stand as Stand;
    const tick = world.tick + f;
    // In transit the camera is the ground's view, and everyone aboard rides with the hull.
    const transit = this.transit ? this.transit3(tick) : null;
    const lift = transit?.ride ?? 0;
    const view = this.transit ? this.transitViews(tick).ground : v;
    const leaders = new Set((world.plate?.packs ?? []).map((pk) => pk.leader));
    const actors = new Map(world.actors.map((a) => [a.id, a]));
    const citizens: Citizen3[] = [];
    const monsters: Monster3[] = [];
    const where = new Map<number, readonly [number, number, number]>();
    // Citizens a few pixels apart drawn apart (three/spread.ts): on the landing's ground, and
    // aboard, where each floor's citizens are set at their height so only those on one floor
    // are pushed apart. Then each floor's citizens are packed across the screen inside its walls
    // (`packRow`, `levelSpan`), so those pushed against a wall don't pile up there.
    const { x: hx, y: hy } = stand.landing.city;
    const aboardLift = transit ? bodyLift(transit.ride) - transit.ride : bodyLift(this.ride);
    const tall = this.px / view.tile;
    const apart = this.spread.of(
      drawn
        .filter((d) => d.citizen && (!this.transit || d.at[2] > 0.01))
        .map((d) => ({ id: d.id, x: d.at[0], y: d.at[1] - d.at[2] / DEPTH })),
      tall,
      tick,
    );
    const xOf = new Map<number, number>();
    for (const d of drawn) xOf.set(d.id, d.at[0] + (apart.get(d.id) ?? 0));
    const levels = new Map<number, { id: number; lean: number }[]>();
    for (const d of drawn) {
      if (!d.citizen || d.at[2] <= 0.01) continue;
      const [x, y, z] = d.at;
      const level = aboardLevel(stand.size, x - hx, y - hy, z - aboardLift);
      if (level === null) continue;
      const on = levels.get(level) ?? [];
      on.push({ id: d.id, lean: SHEAR * (y - hy) });
      levels.set(level, on);
    }
    for (const [level, on] of levels) {
      const packed = packRow(
        on.map(({ id, lean }) => (xOf.get(id) as number) - hx - lean),
        levelSpan(stand.size, level),
        APART * tall,
      );
      for (const [i, { id, lean }] of on.entries()) xOf.set(id, hx + (packed[i] as number) + lean);
    }
    for (const d of drawn) {
      const a = actors.get(d.id);
      if (!a) continue;
      const [, y, z0] = d.at;
      const x = xOf.get(d.id) as number;
      const z = z0 + lift;
      where.set(a.id, [x, y, z]);
      if (d.citizen) {
        const pose = d.pose as Citizen3["pose"];
        const facing = d.facing as Citizen3["facing"];
        citizens.push({
          id: a.id,
          x,
          y,
          z,
          dress: this.dressOf(a),
          pose,
          facing,
          load: this.loadFor(a),
        });
        continue;
      }
      const family = familyOf((kindOf(world, a).rank ?? "fodder") as Rank);
      const build = buildFor(family, a.id, leaders.has(a.id));
      const pose = d.pose as Monster3["pose"];
      monsters.push({
        id: a.id,
        x,
        y,
        z,
        family,
        pose,
        facing: d.facing as Monster3["facing"],
        build,
      });
    }
    for (const b of this.bodies) {
      const pose = monsterPose({
        id: b.id,
        family: b.family,
        deadFor: world.tick - b.at,
        bit: false,
        struck: false,
        windup: 0,
        step: null,
        wake: 0,
        sentinel: false,
        near: false,
      });
      if (!where.has(b.id)) where.set(b.id, [b.x, b.y, 0]);
      if (!pose) continue;
      const facing = b.facing;
      monsters.push({
        id: b.id,
        x: b.x,
        y: b.y,
        z: 0,
        family: b.family,
        pose: pose.pose,
        facing,
        build: b.build,
      });
    }
    // How high each one's chest is, in citizen heights: a monster's from its family's drawing.
    const up = new Map<number, number>();
    for (const m of monsters) up.set(m.id, chestOf(m.family, m.build));
    // Every blow in the message, an arc's from the monster it jumps from. Only the last blow on a
    // target that went this tick is its kill.
    const family = new Map<number, Family>();
    for (const m of monsters) family.set(m.id, m.family);
    const killing = killingBlows(this.tickBlows, (id) => {
      const t = actors.get(id);
      return !t || t.hp <= 0 || t.down?.at === world.tick;
    });
    const blows: Blow3[] = [];
    for (const [i, b] of this.tickBlows.entries()) {
      const source = b.arcFrom ?? b.by;
      const from = where.get(source);
      const to = where.get(b.target);
      const a = actors.get(b.by);
      if (!from || !to || !a) continue;
      const citizen = a.kind === ADVENTURER;
      const arc = b.arcFrom !== undefined;
      const weapon = citizen ? this.dressOf(a).gear.family : null;
      const shot = citizen && !arc && weapon === "bow";
      const kill = killing[i] === true;
      blows.push({
        weapon,
        bite: !citizen && family.get(b.by) !== "brute",
        from,
        to,
        fromUp: up.get(source) ?? CITIZEN_CHEST,
        toUp: up.get(b.target) ?? CITIZEN_CHEST,
        by: b.by,
        target: b.target,
        citizen,
        shot,
        arc,
        crit: b.crit,
        kill,
        type: b.type,
        // Each striker's blows swing from alternate sides.
        seed: b.by + (this.mem.get(b.by)?.blows ?? 0),
      });
    }
    const cycle = world.cycle;
    const settle = this.settle
      ? { legs: legsOf(stand.size).map((l) => walkingLeg(l, 0, 0, this.ride)), ride: this.ride }
      : null;
    // The kills of the last few ticks: monsters' bodies, and citizens down.
    const kills: Kill3[] = [];
    for (const b of this.bodies) {
      const age = world.tick - b.at;
      if (age < KILL_TICKS) kills.push({ x: b.x, y: b.y, age, citizen: false });
    }
    for (const c of citizens) {
      const at = this.mem.get(c.id)?.downAt;
      const age = at === null || at === undefined ? KILL_TICKS : world.tick - at;
      if (age >= 0 && age < KILL_TICKS) kills.push({ x: c.x, y: c.y, age, citizen: true });
    }
    const px = this.px3(tick);
    this.blowsShown = blowBoxes(view, px, blows, kills);
    this.view3 = { view, px };
    return {
      ...this.drops3(world, px, lift),
      stand: this.stand3Of(stand),
      tick: world.tick,
      f,
      view,
      px,
      citizens,
      monsters,
      blows,
      kills,
      opened: new Set(world.plate?.opened ?? []),
      night: this.transit
        ? null
        : this.night3(world, v, world.tick - (cycle as Cycle).start + f, held),
      transit,
      ramp: !!cycle && rampDown(cycle, world.tick),
      settle,
    };
  }

  /**
   * The drops' markers for the 3D frame, and the dust where one was planted or taken (#1001), at
   * the tile point the 2D frame plants them on: on the deck where its raider fell in transit,
   * riding `lift` with the hull.
   */
  private drops3(world: World, px: number, lift: number): { drops: Drop3[]; dust: Dust3[] } {
    const left = leftOf(world);
    const top = topOf(world);
    const at = (wx: number, wy: number): [number, number, number] => {
      const x = wx - left + 0.5;
      const y = wy - top + 0.5;
      return this.transit ? [...this.drawnAt(x, y), this.zAt(x, y) + lift] : [x, y, 0];
    };
    const drops: Drop3[] = [];
    const dust: Dust3[] = [];
    for (const p of plantedAt(world.drops, world.tick)) {
      const [x, y, z] = at(p.drop.x, p.drop.y);
      const d = p.drop as World["drops"][number];
      const name = p.kind === "unique" && d.item ? itemName(d.item) : "";
      drops.push({
        id: d.id,
        x,
        y,
        z,
        kind: p.kind,
        lean: p.lean,
        plate: p.kind === "unique" ? plateOf(name, px) : [0, 0],
      });
      if (p.dust !== null) dust.push({ x, y, z, age: p.dust });
    }
    for (const t of this.taken) {
      const [x, y, z] = at(t.x, t.y);
      dust.push({ x, y, z, age: world.tick - t.at });
    }
    return { drops, dust };
  }

  /**
   * The unique's name, lettered over the plate the 3D frame drew it on: centred on the plate's
   * middle where the 3D camera put it.
   */
  private drawUniqueNames(world: World, three: Renderer3): void {
    const plates = three.plates?.();
    if (!plates?.size || !this.view3) return;
    const { view: v, px } = this.view3;
    for (const d of world.drops) {
      if (d.kind !== "unique" || d.bundle || !d.item) continue;
      const at = plates.get(d.id);
      if (!at) continue;
      const [sx, sy] = toScreen(v, at[0], at[1], at[2]);
      if (sx < -200 || sx > W + 200 || sy < -40 || sy > H + 40) continue;
      const s = this.frames.drawing(nameDrawing(itemName(d.item), px));
      this.painter.sprite(s.r, Math.round(sx) - s.ax, Math.round(sy) - s.ay);
    }
  }

  /** The called citizens' rings, over the ground at their feet. */
  private drawRings(drawn: readonly Drawn[]): void {
    const p = this.painter;
    if (this.lettering)
      for (const d of drawn) {
        if (!d.citizen || !this.calls.has(d.id) || this.deck?.ids.has(d.id)) continue;
        const ring = this.ringSprite(this.firstDye(d.id));
        p.sprite(ring.r, d.sx - ring.ax, d.sy - ring.ay);
      }
  }

  /** The winch lines, from the drum to each body on one. */
  private drawWinchLines(world: World, f: number, v: View): void {
    const p = this.painter;
    const [bx, by] = toScreen(v, ...this.winchPoint());
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER || !a.winch || !onLine(a.winch, world.tick)) continue;
      const [x, y, z] = this.placeOf(a, f);
      const [ax, ay] = toScreen(v, x, y, z);
      line(p, ax, ay - 4, bx, by, 2, ROPE_RGBA);
    }
  }

  /**
   * The dens' lettering, but on held land. With `three`, it leaves out the pixels where the 3D
   * frame drew a citizen, for a label that one of `figures` (the citizens' boxes) touches, so a
   * figure standing on it shows whole and the letters round it are kept.
   */
  private drawDenLabels(
    v: View,
    held: Uint8Array | null,
    figures: readonly Box[] = [],
    three: Renderer3 | null = null,
  ): void {
    const p = this.painter;
    const stand = this.stand as Stand;
    if (!this.lettering) return;
    const labels = this.denLabels(v).filter((l) => {
      const i = (Math.floor(l.den.y) + PAD) * stand.plan.grid.w + Math.floor(l.den.x) + PAD;
      return !(held && held[i] === 1);
    });
    const touched = three?.covers
      ? labels.filter((l) =>
          figures.some(
            (f) => f[0] < l.box[2] && l.box[0] < f[2] && f[1] < l.box[3] && l.box[1] < f[3],
          ),
        )
      : [];
    const masks = new Map(
      (touched.length ? (three?.covers?.(touched.map((l) => l.box)) ?? []) : []).map((m, k) => [
        touched[k],
        m,
      ]),
    );
    for (const l of labels) {
      const r = l.s.r;
      const mask = masks.get(l);
      if (!mask?.includes(1)) {
        p.sprite(r, l.x, l.y);
        continue;
      }
      for (const [x0, y0, x1, y1] of uncovered(l.box, mask))
        p.sprite({ ...r, x: r.x + x0 - l.x, y: r.y + y0 - l.y, w: x1 - x0, h: y1 - y0 }, x0, y0);
    }
  }

  /** The blows' numbers. Returns where each was drawn. */
  private drawNumbers(v: View): Box[] {
    const p = this.painter;
    const out: Box[] = [];
    for (const n of this.numbers) {
      const s = this.textSprite(n.text, n.crit ? 22 : 18, false);
      const [sx, sy] = toScreen(v, n.x, n.y, n.z);
      p.sprite(s.r, sx + n.dx, sy + n.dy);
      out.push([sx + n.dx, sy + n.dy, sx + n.dx + s.r.w, sy + n.dy + s.r.h]);
    }
    return out;
  }

  /** The plates and their leaders, and the corners. */
  private drawNames(
    world: World,
    f: number,
    v: View,
    drawn: readonly Drawn[],
    corners: Corners | null,
  ): void {
    const p = this.painter;
    // The plates, following their owners as drawn: every leader first, then every plate, so a
    // leader that can't avoid a plate passes behind it rather than through its letters. Plates
    // gliding to a new spot go under those at rest, so a glide passes behind the names it
    // crosses.
    // A plate gliding, or in a column, is drawn between where it starts the tick and where it
    // ends it, and its leader's near end goes with it. A plate in the deck's column, or gliding
    // to or from it, is drawn from the column's anchor as the camera has it now.
    // Plates were laid `nameLift` above the feet, so they follow a point that far up.
    const lift = this.nameLift;
    const where = new Map(
      drawn.map((d) => [d.id, d.citizen && lift ? { ...d, sy: d.sy - lift } : d]),
    );
    const deck = this.deck;
    const anchor = deck ? this.deckAnchor(deck, v) : null;
    // A relocating owner's feet have jumped once they are drawn nearer where they end the tick.
    const landed = (plate: Plate, d: { sx: number; sy: number }): boolean =>
      Math.hypot(d.sx - plate.tx, d.sy - plate.ty) < Math.hypot(d.sx - plate.fx, d.sy - plate.fy);
    const at = (plate: Plate, d: { sx: number; sy: number }): [number, number] =>
      placeAt(plate, f, [d.sx, d.sy], anchor, landed(plate, d));
    // The called aboard: a ring round the head, in place of the one at the feet.
    if (deck)
      for (const d of drawn) {
        if (!d.citizen || !this.calls.has(d.id) || !deck.ids.has(d.id)) continue;
        const ring = this.headRingSprite(this.firstDye(d.id));
        p.sprite(ring.r, d.sx - ring.ax, d.sy - (HEAD_MID * this.px) / PX - ring.ay);
      }
    // A plate lifted this tick shows on its new spot only over the second half of the tick
    // (below), and only while its owner is drawn; until then neither leader starts from it.
    const t = Math.max(0, Math.min(1, f));
    const shown = (id: number, q: Plate): boolean =>
      !q.hidden && where.has(id) && (!q.lifted || t > 0.5);
    // Every leader at form weight in ink over a casing of the plate's colour, all the casings
    // first, stopping LEADER_SHORT px short of the figure it names.
    // A quiet tag's leader is at its letters' ink; the column's is at full ink while any name in
    // it is.
    const leaders: Segment[] = [];
    const quiet: boolean[] = [];
    // The deck column's one leader, from its near edge to the hull's rim, while names rest in it.
    if (deck && anchor) {
      const resting = [...this.plates].filter(([id, q]) => shown(id, q));
      const rows = columnRows(resting.map(([, q]) => q));
      if (rows.length) {
        // From the middle one of the lines with a name resting in it.
        const mid = (rows[(rows.length - 1) >> 1] as number) * ROW + PLATE_H / 2;
        const [rx, ry] = toScreen(v, ...this.deckRim(deck.side));
        leaders.push([anchor[0], anchor[1] + mid, rx, ry]);
        quiet.push(!resting.some(([id]) => deck.ids.has(id) && this.loud.has(id)));
      }
    }
    for (const [id, plate] of this.plates) {
      const d = where.get(id);
      if (!d || !plate.leader || !shown(id, plate)) continue;
      const [x0, y0, x1, y1] = plate.leader;
      const [px, py] = at(plate, d);
      leaders.push(short([px + x0 - plate.dx, py + y0 - plate.dy, d.sx + x1, d.sy + y1]));
      quiet.push(!this.calls.has(id) && !this.loud.has(id));
    }
    const casing = this.three ? PLATE_DIM_RGBA : PLATE_RGBA;
    for (const s of leaders) line(p, s[0], s[1], s[2], s[3], LEADER_W * 3, casing);
    for (const [i, s] of leaders.entries())
      line(p, s[0], s[1], s[2], s[3], LEADER_W, quiet[i] ? QUIET_RGBA : INK_RGBA);
    // A plate lifted this tick fades out where it was over the first half of the tick, under
    // every other plate, then fades in at its new spot over the second half. Lifted names that
    // swap lines never show on one line together. One that another plate is drawn over where it
    // was is taken away there at once instead (`Plate.gone`), so none of it shows past the
    // other's ends.
    for (const [id, plate] of this.plates) {
      const d = where.get(id);
      const a = world.actors.find((x) => x.id === id);
      const lift = plate.lifted;
      if (!d || !a || plate.hidden || !lift || plate.gone || t >= 0.5) continue;
      const base: readonly [number, number] | null = lift[2] ? anchor : [d.sx, d.sy];
      if (!base) continue;
      // Its tab where it was: toward the city if it left the column, else toward its owner.
      const left = lift[2] && deck ? deck.side > 0 : lift[0] >= 0;
      const s = this.plateSprite(a, left);
      const x = base[0] + lift[0];
      const y = base[1] + lift[1];
      p.sprite(s.r, x - s.ax, y - s.ay, 1, 1 - 2 * t);
    }
    // Gliding plates under those at rest, and called plates, which stand proud of their box,
    // over the rest.
    const rank = (q: Plate, id: number): number =>
      (q.gliding ? 0 : 2) + (this.calls.has(id) ? 1 : 0);
    const order = [...this.plates].sort(([ia, a], [ib, b]) => rank(a, ia) - rank(b, ib));
    for (const [id, plate] of order) {
      const d = where.get(id);
      const a = world.actors.find((x) => x.id === id);
      if (!d || !a || plate.hidden) continue;
      const left = tabOnLeft(plate, deck);
      const s = this.plateSprite(a, left);
      const [px, py] = at(plate, d);
      if (!plate.lifted) {
        p.sprite(s.r, px - s.ax, py - s.ay);
      } else if (t > 0.5) {
        p.sprite(s.r, px - s.ax, py - s.ay, 1, 2 * t - 1);
      }
    }
    if (corners) this.drawCorners(corners);
  }

  /**
   * Where each swarm's leader is drawn while its swarm rests: the sim has the leader on the post
   * in the middle of its spiders, so it is drawn moved out to the edge of the heap, facing out,
   * and slides back to its own place over a few ticks when it wakes. Only the drawing moves.
   */
  private swarmEdges(
    world: World,
    f: number,
  ): Map<number, { x: number; y: number; facing: MFacing }> {
    const out = new Map<number, { x: number; y: number; facing: MFacing }>();
    const now = world.tick + f;
    const byPack = new Map<number, Actor[]>();
    for (const a of world.actors)
      if (a.kind !== ADVENTURER && a.pack > 0)
        byPack.set(a.pack, [...(byPack.get(a.pack) ?? []), a]);
    const seen = new Set<number>();
    for (const pk of world.plate?.packs ?? []) {
      const members = byPack.get(pk.id) ?? [];
      const leader = members.find((a) => a.id === pk.leader);
      if (!leader || familyOf((kindOf(world, leader).rank ?? "fodder") as Rank) !== "hunter")
        continue;
      const spiders = members.filter(
        (a) => familyOf((kindOf(world, a).rank ?? "fodder") as Rank) === "fodder",
      );
      if (spiders.length < 3) continue;
      const m = this.mem.get(leader.id);
      if (!m) continue;
      seen.add(leader.id);
      const resting = m.pose === "rest" || m.pose === "rest-up" || m.pose === "rest-low";
      const was = this.edges.get(leader.id) ?? { w: resting ? 1 : 0, t: now };
      const dt = Math.max(0, Math.min(EDGE_TICKS, now - was.t));
      const w = resting
        ? Math.min(1, was.w + dt / EDGE_TICKS)
        : Math.max(0, was.w - dt / EDGE_TICKS);
      this.edges.set(leader.id, { w, t: now });
      if (w <= 0) continue;
      const [lx, ly] = this.placeOf(leader, f);
      const side = pk.id % 2 === 0 ? 1 : -1;
      const [ex, ey] = swarmEdge(
        [lx, ly],
        spiders.map((s) => this.placeOf(s, f)),
        side,
      );
      out.set(leader.id, {
        x: lx + (ex - lx) * w,
        y: ly + (ey - ly) * w,
        facing: w >= 0.5 ? (side > 0 ? "SE" : "SW") : (nearestDiagonal(m.facing) as MFacing),
      });
    }
    for (const id of this.edges.keys()) if (!seen.has(id)) this.edges.delete(id);
    return out;
  }

  /** Every actor as drawn this frame, its sprite and where. */
  private figures(world: World, f: number, v: View): Drawn[] {
    const stand = this.stand as Stand;
    const out: Drawn[] = [];
    // Each pack's leader, drawn in the hound's leader build.
    const leaders = new Set((world.plate?.packs ?? []).map((pk) => pk.leader));
    const edge = this.swarmEdges(world, f);
    let off = 0;
    for (const a of world.actors) {
      const m = this.mem.get(a.id);
      if (!m) continue;
      const placed = this.placeOf(a, f);
      const lead = edge.get(a.id);
      const [x, y, z] = lead ? [lead.x, lead.y, this.zAt(lead.x, lead.y)] : placed;
      const [sx, sy] = toScreen(v, x, y, z);
      if (a.kind === ADVENTURER && (sx < 12 || sx > W - 12 || sy - this.px < 0 || sy > H)) off++;
      // How far it moved since the last frame, outside relocations, in tiles.
      const was = this.prevDrawn.get(a.id);
      if (was) {
        const move = Math.hypot(x - was[0], y - was[1]);
        if (move < RELOCATE) this.stats.mostMove = Math.max(this.stats.mostMove, move);
      }
      this.prevDrawn.set(a.id, [x, y]);
      if (sx < -120 || sx > W + 120 || sy < -160 || sy > H + 160) continue;
      const shade = this.shadeOf(v, x, y, z, sx, sy);
      if (a.kind === ADVENTURER) {
        const dress = this.dressOf(a);
        const pose = m.pose as Pose;
        const facing = available(pose, m.facing);
        const load = this.loadFor(a);
        let s = this.frames.citizen(dress, pose, facing, this.px, load);
        // Past the frame's baking budget, a frame already baked stands in for one not baked yet,
        // which is baked on a later frame: the standing frame in the same facing, carrying if
        // that one is baked, else the bare one the landing baked for everyone at load. Only a
        // citizen with nothing baked at all (one who joined since, or whose page was reused)
        // is baked over the budget, once.
        if (!s) {
          const sf = available("stand", m.facing);
          s =
            (a.haul.length > 0
              ? this.frames.peek(dress, "carry-stand", sf, this.px, load)
              : null) ??
            this.frames.peek(dress, "stand", sf, this.px, 3) ??
            this.frames.citizen(dress, "stand", sf, this.px, 3, true);
        }
        const key = standKey(v, stand.landing.city, x, y, z > 0.01 ? z : 0);
        out.push({
          id: a.id,
          citizen: true,
          s: s as Sprite,
          sx,
          sy,
          key,
          lying: isLyingPose(pose),
          shade,
          at: [x, y, z],
          pose,
          facing,
        });
      } else {
        const fam = familyOf((kindOf(world, a).rank ?? "fodder") as Rank);
        const pose = m.pose as Parameters<FramesT["monster"]>[1];
        const lyingPose = pose === "rest" || pose === "rest-up" || pose === "rest-low";
        const facing = (lead?.facing ??
          (lyingPose ? nearestDiagonal(m.facing) : m.facing)) as MFacing;
        const build = buildFor(fam, a.id, leaders.has(a.id));
        const s = this.frames.monster(fam, pose, facing, this.px, "awake", build);
        // A raider aboard in transit sorts with the deck, as a citizen does.
        const key = this.transit && z > 0.01 ? standKey(v, stand.landing.city, x, y, z) : sy;
        out.push({
          id: a.id,
          citizen: false,
          s,
          sx,
          sy,
          key,
          lying: false,
          shade,
          at: [x, y, z],
          pose,
          facing,
        });
      }
    }
    this.stats.offScreen = Math.max(this.stats.offScreen, off);
    return out;
  }

  /**
   * Where a figure at (x, y), z tiles up, has its shadow anchored on screen: under its feet on
   * the ground, cast along the light from a figure off the ground (a body on the winch), and
   * none for one standing on the city, whose deck and ramp take no shadows yet.
   */
  private shadeOf(
    v: View,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
  ): readonly [number, number] | null {
    if (z <= 0.01) return [sx, sy];
    if (this.transit && this.inHull(x, y)) return null;
    const landing = (this.stand as Stand).landing;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx >= 0 && ty >= 0 && tx < landing.width && ty < landing.height) {
      const t = TERRAINS[landing.tiles[ty * landing.width + tx] as number] as string;
      if (TERRAIN_DRAWN[t as keyof typeof TERRAIN_DRAWN]?.startsWith("city:")) return null;
    }
    const [gx, gy] = castOf(x, y, z);
    return toScreen(v, gx, gy);
  }

  /**
   * The black at a cycle tick: the tiles it holds by the sim's front (returned, for the camera,
   * places and lettering), and the tiles drawn at dusk (`duskOf`), whose edge is traced as rings
   * in tiles with a broken edge.
   */
  private blackAt(ct: number): Uint8Array | null {
    const stand = this.stand as Stand;
    if (ct < SIGHTING) {
      this.black = null;
      return null;
    }
    if (this.black && this.black.tick === ct) return this.black.held;
    const grid = stand.plan.grid;
    const front = frontOf(stand.landing);
    const held = heldAt(stand.landing, front, grid, ct);
    const dusk = duskOf(stand.landing, front, grid);
    const atDusk = duskMask(dusk, ct);
    // Once the sweep is over the dusk is the black on the padded grid and all the country past
    // it, so the edge is traced from `held` on that grid, which is cheaper than the grown one.
    const swept = ct >= SIGHTING + SWEEP;
    const mask = swept ? held : atDusk;
    let count = 0;
    for (let i = 0; i < mask.length; i++) count += mask[i] as number;
    if (swept) count = -1 - count;
    if (this.black && this.black.count === count) {
      this.black = { ...this.black, tick: ct, held, atDusk };
      return held;
    }
    const wobble = noise(stand.landing.seed ^ 0xb1ac, 2.5);
    // The day ground's edge, as curves: the dusk is the frame less these (see `drawFrame`).
    // Grown by a tile and by two, the same edge bounds the held land's steps.
    const { w, h, padX, padY } = swept ? { w: grid.w, h: grid.h, padX: PAD, padY: PAD } : dusk;
    const open = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) open[i] = mask[i] === 1 ? 0 : 1;
    const grow = (from: Uint8Array): Uint8Array => {
      const out = from.slice();
      for (let gy = 0; gy < h; gy++)
        for (let gx = 0; gx < w; gx++) {
          const i = gy * w + gx;
          if (from[i]) continue;
          if (
            (gx > 0 && from[i - 1]) ||
            (gx < w - 1 && from[i + 1]) ||
            (gy > 0 && from[i - w]) ||
            (gy < h - 1 && from[i + w])
          )
            out[i] = 1;
        }
      return out;
    };
    const open1 = grow(open);
    const open2 = grow(open1);
    const traced = (mask: Uint8Array): Float32Array[] =>
      curves(mask, w, h, 2).map((r) => {
        const out = new Float32Array(r.length * 2);
        const n = r.length;
        r.forEach(([gx, gy], i) => {
          // The edge broken up: each point pushed along its normal by a noise over the plane.
          const [px, py] = r[(i + n - 1) % n] as [number, number];
          const [qx, qy] = r[(i + 1) % n] as [number, number];
          const tx = qx - px;
          const ty = qy - py;
          const len = Math.hypot(tx, ty) || 1;
          // The noise read in the padded grid's tiles, as it was before the grid was grown.
          const push = (wobble((gx - padX + PAD) * 1.7, (gy - padY + PAD) * 1.7) - 0.5) * 1.6;
          out[i * 2] = gx - padX + (ty / len) * push;
          out[i * 2 + 1] = gy - padY - (tx / len) * push;
        });
        return out;
      });
    const rings = traced(open);
    this.black = {
      tick: ct,
      count,
      rings,
      steps: [rings, traced(open1), traced(open2)],
      held,
      atDusk,
    };
    return held;
  }

  /**
   * The city's parts at the camera's scale: baked at a tile size and drawn smoothed at the
   * camera's, and baked again once the camera has widened past three quarters of that size.
   */
  private cityAt(tile: number, world: World): CityBake | null {
    const stand = this.stand as Stand;
    const side = world.cycle && rampDown(world.cycle, world.tick) ? stand.landing.rampSide : null;
    const c = this.city;
    const parked = !this.transit;
    if (
      c &&
      c.side === side &&
      c.parked === parked &&
      tile <= c.tile * 1.02 &&
      tile >= c.tile * 0.75
    )
      return c;
    const t = Math.min(64, Math.ceil(tile));
    const piece = (part: CityPlaced): CityPiece => {
      const b = bakeDrawing(part.drawing);
      return { part: part.part, canvas: b.canvas, ax: b.ax, ay: b.ay, x: part.x, y: part.y };
    };
    const next: CityBake = {
      tile: t,
      side,
      parked,
      parts: cityParts(stand.size, t, side, parked).map(piece),
      sky: [0, 1, 2, 3].map((beat) => piece(citySky(stand.size, t, beat))),
      dust: ([0, 1, 2] as const).map((stage) => {
        const [far, near] = cityDust(stand.size, t, stage);
        return [piece(far), piece(near)] as const;
      }),
      shadow: c?.shadow ?? cityShadow(stand.size),
    };
    // Bitmaps are kept by drawing, so a part the ramp doesn't change is the same bitmap again.
    if (c) {
      const kept = new Set([...next.parts, ...next.sky, ...next.dust.flat()].map((q) => q.canvas));
      for (const q of [...c.parts, ...c.sky, ...c.dust.flat()])
        if (!kept.has(q.canvas)) this.painter.forget(q.canvas);
    }
    this.city = next;
    return this.city;
  }

  /** A citizen's first dye in its base tone, the colour of its called ring, or ink if unknown. */
  private firstDye(id: number): string {
    const d = this.dresses.get(id);
    return d ? DYE_TONES[d.dress.look.first][1] : INK;
  }

  /** The ring round a called citizen's feet, at contour weight in `colour` (art.md, section 11). */
  private ringSprite(colour: string): Sprite {
    return this.frames.painted(`ring/${colour}`, false, () => {
      const canvas = document.createElement("canvas");
      canvas.width = 40;
      canvas.height = 18;
      const g = canvas.getContext("2d") as CanvasRenderingContext2D;
      paintOps(
        g,
        [{ k: "line", pts: ellipse(20, 9, 16, 6.5, 24), c: colour, w: 2.5, closed: true }],
        0,
        0,
      );
      return { canvas, ax: 20, ay: 9 };
    });
  }

  /** The ring round a called citizen's head aboard: 20 px across at contour weight (art.md, section 11). */
  private headRingSprite(colour: string): Sprite {
    return this.frames.painted(`head-ring/${colour}`, false, () => {
      const canvas = document.createElement("canvas");
      canvas.width = 26;
      canvas.height = 26;
      const g = canvas.getContext("2d") as CanvasRenderingContext2D;
      paintOps(
        g,
        [{ k: "line", pts: ellipse(13, 13, 10, 10, 24), c: colour, w: 2.5, closed: true }],
        0,
        0,
      );
      return { canvas, ax: 13, ay: 13 };
    });
  }

  /** One painted crescent along the blade's path, in the blade's light value with an ink edge. */
  private crescentSprite(facing: Facing): Sprite {
    return this.frames.painted(`crescent/${facing}`, false, () => {
      const size = 48;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const g = canvas.getContext("2d") as CanvasRenderingContext2D;
      const i = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"].indexOf(facing);
      // The way it faces on screen: north runs up and to the right in this projection.
      const wx = Math.cos((i * Math.PI) / 4);
      const wy = Math.sin((i * Math.PI) / 4);
      const sx = wx + SHEAR * wy;
      const sy = -DEPTH * wy;
      const a = Math.atan2(sy, sx);
      const pts: number[] = [];
      const c = size / 2;
      for (let k = 0; k <= 12; k++) {
        const t = a - 1.1 + (2.2 * k) / 12;
        pts.push(c + Math.cos(t) * 18, c + Math.sin(t) * 18 * 0.75);
      }
      for (let k = 12; k >= 0; k--) {
        const t = a - 1.1 + (2.2 * k) / 12;
        const r = 18 - 5 * Math.sin((Math.PI * k) / 12);
        pts.push(c + Math.cos(t) * r, c + Math.sin(t) * r * 0.75);
      }
      paintOps(
        g,
        [
          { k: "fill", pts, c: "#f3e5bc" },
          { k: "line", pts, c: INK, w: 1, closed: true },
        ],
        0,
        0,
      );
      return { canvas, ax: c, ay: c };
    });
  }

  /** The four corners, keeping the content the old landing showed, in the face on the plate. */
  private drawCorners(c: Corners): void {
    this.logWho = c.log?.who ?? null;
    const p = this.painter;
    const inset = 18;
    const boxes: Box[] = [];
    const put = (s: Sprite, x: number, y: number): void => {
      p.sprite(s.r, x, y);
      boxes.push([x, y, x + s.r.w, y + s.r.h]);
    };
    if (c.to !== null)
      put(this.textSprite(`${clockText(c.left)}  ${clockLabel(c.to)}`, 24, true), inset, inset);
    {
      const lines = [c.head, ...c.lines];
      let y = inset;
      for (const [i, l] of lines.entries()) {
        const s = this.textSprite(l, i === 0 ? 24 : 20, true);
        put(s, W - inset - s.r.w, y);
        y += s.r.h + 2;
      }
    }
    if (c.log) {
      const s = this.textSprite(`${c.log.who}  ${c.log.what}`, 22, true);
      put(s, inset, H - inset - s.r.h);
    }
    {
      // One fact a line (art.md, section 11), on one plate.
      const [o, b, k, n] = c.counts;
      const s = this.linesSprite([`${o} out`, `${b} aboard`, `${k} kills`, `${n} banked`], 22);
      put(s, W - inset - s.r.w, H - inset - s.r.h);
    }
    this.cornerBoxes = boxes;
  }

  /** Lets go of the GPU objects. */
  dispose(): void {
    this.painter.dispose();
  }
}

/** A drawing a value darker, for the country past the map's edge. */
const darkened = new Map<string, Drawing>();
function darkDrawing(d: Drawing): Drawing {
  const hit = darkened.get(d.key);
  if (hit) return hit;
  const tone = (c: string): string => darken(c.slice(0, 7)) + c.slice(7);
  const out: Drawing = {
    ...d,
    key: `${d.key}/dark`,
    ops: d.ops.map((op) => ({ ...op, c: tone(op.c) })),
  };
  darkened.set(d.key, out);
  return out;
}

/** Each standing tone's lit tone, folded into its base on held land: two tones at dusk. */
const LIT_TO_BASE = new Map<string, string>(
  [LEAF, LEAF_DRY, PINE, BARK, ROCK, ROCK_GREY, REED].flatMap((t) => [
    [t[2], t[1]],
    [darken(t[2]), darken(t[1])],
  ]),
);

/**
 * The ink line of a standing thing at dusk: near the dusk woods, so a forest on held land is a
 * quiet mass and not a tangle of dark outlines (#897's look pass).
 */
const DUSK_LINE = "#253129";
const DUSK_LINES = new Set([INK, darken(INK)]);

/** A drawing at dusk, for held land: the dusk matrix over its colours, its lit tone folded. */
const duskened = new Map<string, Drawing>();
function duskDrawing(d: Drawing): Drawing {
  const hit = duskened.get(d.key);
  if (hit) return hit;
  const tone = (c: string): string => {
    const hex = c.slice(0, 7);
    if (DUSK_LINES.has(hex)) return DUSK_LINE + c.slice(7);
    return dusked(LIT_TO_BASE.get(hex) ?? hex) + c.slice(7);
  };
  const out: Drawing = {
    ...d,
    key: `${d.key}/dusk`,
    ops: d.ops.map((op) => ({ ...op, c: tone(op.c) })),
  };
  duskened.set(d.key, out);
  return out;
}

/** The corners of a sprite put down as it is, with its ground anchor at (sx, sy). */
function upright(s: Sprite, sx: number, sy: number): number[] {
  const x0 = Math.round(sx) - s.ax;
  const y0 = Math.round(sy) - s.ay;
  return [x0, y0, x0 + s.r.w, y0, x0 + s.r.w, y0 + s.r.h, x0, y0 + s.r.h];
}

/** A thin line as a quad. */
function line(p: Painter, x0: number, y0: number, x1: number, y1: number, w: number, c: Rgb): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  p.quad([x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny], c);
}

/**
 * The order what lies and what stands in front of the city is drawn in: what isn't a citizen
 * first, lying then standing, then every citizen, lying then standing. Each run goes by the
 * screen height of its feet, `order` breaking a tie (a marker before a figure). So nothing but
 * another citizen is ever drawn over a citizen, wherever their feet are (art.md, section 4), and
 * the order between a citizen and a monster never changes from frame to frame.
 */
export function coverOrder<T extends { key: number; order: number; citizen: boolean }>(
  lying: readonly T[],
  standing: readonly T[],
): T[] {
  const byFoot = (a: T, b: T): number => a.key - b.key || a.order - b.order;
  const run = (list: readonly T[], citizen: boolean): T[] =>
    list.filter((t) => t.citizen === citizen).sort(byFoot);
  return [
    ...run(lying, false),
    ...run(standing, false),
    ...run(lying, true),
    ...run(standing, true),
  ];
}

/** The facing a pose is drawn in nearest to the one wanted. */
/**
 * Where a resting swarm's leader is drawn: on the edge of its spiders' heap, out to the east
 * (`side` 1) or west (-1) and a little toward the viewer, as far from the heap's middle as its
 * farthest spider, so it stays within the swarm's footprint. Positions in tiles.
 */
export function swarmEdge(
  leader: readonly [number, number],
  spiders: readonly (readonly [number, number, ...number[]])[],
  side: 1 | -1,
): [number, number] {
  if (spiders.length === 0) return [leader[0], leader[1]];
  let cx = 0;
  let cy = 0;
  for (const s of spiders) {
    cx += s[0];
    cy += s[1];
  }
  cx /= spiders.length;
  cy /= spiders.length;
  let r = 0;
  for (const s of spiders) r = Math.max(r, Math.hypot(s[0] - cx, s[1] - cy));
  // 32 degrees toward the viewer from straight east or west.
  return [cx + side * Math.cos(0.56) * r, cy + Math.sin(0.56) * r];
}

export function available(pose: Pose, want: Facing): Facing {
  const list = facingsOf(pose);
  if (list.includes(want)) return want;
  const order: Facing[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const i = order.indexOf(want);
  for (let d = 1; d <= 4; d++) {
    const cw = order[(i + d) % 8] as Facing;
    if (list.includes(cw)) return cw;
    const ccw = order[(i + 8 - d) % 8] as Facing;
    if (list.includes(ccw)) return ccw;
  }
  return list[0] as Facing;
}

/** The eight lying drawings at rest: two poses in four facings. */
const REST_DRAWINGS: readonly (readonly ["rest" | "rest-low", Facing])[] = (
  ["NE", "SE", "SW", "NW"] as const
).flatMap((f) => [["rest", f] as const, ["rest-low", f] as const]);

/**
 * A citizen's current or last blow, numbered by the blows it has landed: the next one's number
 * while it winds up, the last one's after, null before its first. It never reads the tick, so a
 * wind-up the sim holds still (a frozen citizen) keeps its number and its drawing.
 */
export function blowNumber(windup: number, landedAt: number | null, blows: number): number | null {
  if (windup > 0) return blows + 1;
  return landedAt === null ? null : blows;
}

/**
 * The lying drawing for the `index`th member of a pack, by id: the eight drawings in an order
 * of the pack's own, so a pack of up to eight has no two alike and packs differ from each
 * other. A monster in no pack takes one by its id.
 */
export function restDrawing(
  pack: number,
  index: number,
  id: number,
): ["rest" | "rest-low", Facing] {
  const n = REST_DRAWINGS.length;
  if (pack <= 0) return [...(REST_DRAWINGS[id % n] as ["rest" | "rest-low", Facing])];
  // A stride coprime with eight walks all eight before repeating.
  const start = Math.floor(tileHash(pack, 5, 978) * n);
  const stride = [1, 3, 5, 7][Math.floor(tileHash(pack, 6, 979) * 4)] as number;
  return [...(REST_DRAWINGS[(start + index * stride) % n] as ["rest" | "rest-low", Facing])];
}

/**
 * The horde's bodies at cycle tick `ct` (fractions allowed): none before the sighting, and none
 * in transit, where the stand is the deck's and has no front for the horde to come in from.
 */
export function hordeOn(
  stand: { landing: Landing; plan: { grid: GroundPlan["grid"] } },
  transit: boolean,
  ct: number,
  tile: number,
): HordeBody[] {
  if (transit || ct < SIGHTING) return [];
  return horde(hordeLanes(stand.landing, frontOf(stand.landing), stand.plan.grid), ct, tile);
}

/**
 * The landing of the stand the city walks on in transit: its hull at (0, 0), where the sim's
 * transit ground has the deck, and nothing else. Its front, dens and ramp are empty; what reads
 * them checks for transit first (`hordeOn`, the black, dens, sites, the winch).
 */
export function transitLanding(size: CitySize): Landing {
  const [CW, CH] = CITIES[size].hull;
  return {
    city: { x: 0, y: 0, width: CW, height: CH },
    // No ramp comes down in transit; the deck's column stands away from its stowed side.
    rampSide: "east",
    seed: 0,
    dens: [],
    width: 0,
    height: 0,
    tiles: [],
  } as unknown as Landing;
}

/** The stand the city walks on in transit, on `transitLanding`, with empty bitmaps. */
function transitStand(size: CitySize, biome: Biome): Stand {
  const blank = document.createElement("canvas");
  blank.width = 1;
  blank.height = 1;
  const landing = transitLanding(size);
  const plan = {
    grid: { w: 0, h: 0, at: [], inside: new Uint8Array(0) },
    wash: WASHES[biome],
    scenery: [],
    places: [],
    ridges: [],
  } as unknown as GroundPlan;
  const at: View = { tile: 1, ox: 0, oy: 0 };
  return {
    key: `transit:${size}`,
    size,
    landing,
    plan,
    sites: [],
    ground: blank,
    bakedAt: at,
    country: blank,
    countryAt: at,
    countryTrees: [],
    scenery: [],
    places: [],
    sitePlaces: [],
    winch: [0, 0, 0],
  };
}

const landingKey = (city: CitySize, start: number, input: LandingInput): string =>
  [
    city,
    start,
    input.seed,
    input.size,
    input.biome,
    input.level,
    input.far ?? "",
    input.extraDens ?? "",
    input.extraCaches ?? "",
  ].join("/");

function facingsFor(_family: Family, pose: string): readonly MFacing[] {
  return pose.startsWith("rest") || pose === "fall" || pose === "dead"
    ? ["NE", "SE", "SW", "NW"]
    : ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
}

/** A monster's bite anchor on its contact frame, in pixels from its ground anchor. */
function monsterBite(family: Family, facing: MFacing): [number, number] | null {
  const f = monsterFrame(family, "contact", facing, PX);
  return f?.bite ? [f.bite[0], f.bite[1]] : null;
}

const boxes = new Map<string, Box>();
/**
 * A monster's body as a box about its feet at the landing's scale: its drawing's bounds, taken
 * in by a tenth a side across and from the top, where legs, tails and horns leave room.
 */
function monsterBox(family: Family, pose: string, facing: MFacing, build: number): Box {
  const key = `${family}/${pose}/${facing}/${build}`;
  const had = boxes.get(key);
  if (had) return had;
  const p = pose as Parameters<typeof monsterFrame>[1];
  const f =
    monsterFrame(family, p, facing, PX, build) ??
    monsterFrame(family, "stand", facing, PX, build) ??
    monsterFrame(family, "stand", "E", PX, build);
  const [x0, y0, x1, y1] = f ? f.box : [-12, -24, 12, 0];
  const ix = (x1 - x0) / 10;
  const iy = (y1 - y0) / 10;
  const box: Box = [x0 + ix, y0 + iy, x1 - ix, y1];
  boxes.set(key, box);
  return box;
}

/**
 * One tick's move of a stand-off on screen, from `from` toward `to` (px from the citizen's feet),
 * at most STAND_STEP px: straight, or where that would take its figure into a body's room and
 * going along one axis first would take it less far in, along that axis first, so it goes round
 * a corner of a body rather than across it.
 */
function easeTo(
  f: Fighter,
  from: readonly [number, number],
  to: readonly [number, number],
  rooms: readonly Box[],
): [number, number] {
  const box = f.box ?? FIGURE;
  const over = (p: [number, number]): number => {
    const [x, y] = [f.x + p[0], f.y + p[1]];
    const b: Box = [x + box[0], y + box[1], x + box[2], y + box[3]];
    let s = 0;
    for (const r of rooms) s += overlap(b, r);
    return s;
  };
  const [gx, gy] = [to[0] - from[0], to[1] - from[1]];
  const far = Math.hypot(gx, gy);
  if (far <= STAND_STEP) return [to[0], to[1]];
  const k = STAND_STEP / far;
  const straight: [number, number] = [from[0] + gx * k, from[1] + gy * k];
  const onStraight = over(straight);
  if (onStraight === 0) return straight;
  // Along x first, then y with what is left of the step; and the other way about.
  const sx = Math.sign(gx) * Math.min(Math.abs(gx), STAND_STEP);
  const xFirst: [number, number] = [
    from[0] + sx,
    from[1] + Math.sign(gy) * Math.min(Math.abs(gy), STAND_STEP - Math.abs(sx)),
  ];
  const sy = Math.sign(gy) * Math.min(Math.abs(gy), STAND_STEP);
  const yFirst: [number, number] = [
    from[0] + Math.sign(gx) * Math.min(Math.abs(gx), STAND_STEP - Math.abs(sy)),
    from[1] + sy,
  ];
  // The one that leaves its figure least in a body's room, straight on a tie.
  const onY = over(yFirst);
  const onX = over(xFirst);
  if (onY < onStraight && onY <= onX) return yFirst;
  if (onX < onStraight) return xFirst;
  return straight;
}

/** A move on the ground in tiles as px on screen, and back. */
function toPx(v: View, d: readonly [number, number]): [number, number] {
  return [(d[0] - SHEAR * d[1]) * v.tile, DEPTH * d[1] * v.tile];
}
function toTiles(v: View, dx: number, dy: number): [number, number] {
  const ty = dy / (DEPTH * v.tile);
  return [dx / v.tile + SHEAR * ty, ty];
}

/** The point `u` of the way along a polyline (x0, y0, x1, y1, …), by its length. */
function along(pts: readonly number[], u: number): [number, number] {
  let total = 0;
  for (let i = 0; i + 3 < pts.length; i += 2)
    total += Math.hypot(
      (pts[i + 2] as number) - (pts[i] as number),
      (pts[i + 3] as number) - (pts[i + 1] as number),
    );
  let left = Math.max(0, Math.min(1, u)) * total;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i] as number;
    const y0 = pts[i + 1] as number;
    const x1 = pts[i + 2] as number;
    const y1 = pts[i + 3] as number;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (left <= len || i + 4 >= pts.length) {
      const k = len > 0 ? Math.min(1, left / len) : 0;
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    }
    left -= len;
  }
  return [pts[0] ?? 0, pts[1] ?? 0];
}

/**
 * Who is called after a tick's calls (art.md, section 11): each call stands CALLED_TICKS from the
 * tick it started, and at most MOST_CALLED stand at once. A call that comes while that many stand
 * waits in `queue`, oldest first, and starts once one of them ends; a repeat of a standing call
 * starts it again. `queue` is updated in place. While `hold` says so of a citizen, whose name in
 * the deck's column has just been lifted, its call neither starts nor ends, so the name isn't
 * lifted again for it within the second; a call due to start waits at the head of the queue.
 */
export function callsAfter(
  calls: ReadonlyMap<number, number>,
  queue: number[],
  fresh: readonly number[],
  tick: number,
  hold: (id: number) => boolean = () => false,
): Map<number, number> {
  const out = new Map(
    [...calls].filter(
      ([id, at]) => tick - at < CALLED_TICKS || (tick - at < CALLED_TICKS + HOLD && hold(id)),
    ),
  );
  for (let i = 0; out.size < MOST_CALLED && i < queue.length; ) {
    const id = queue[i] as number;
    if (hold(id)) i++;
    else {
      queue.splice(i, 1);
      out.set(id, tick);
    }
  }
  for (const id of fresh) {
    if (out.has(id) || (out.size < MOST_CALLED && !hold(id))) out.set(id, tick);
    else if (queue.includes(id)) continue;
    else if (hold(id)) queue.unshift(id);
    else queue.push(id);
  }
  return out;
}

/**
 * The parts of `box` (whole pixels) that `mask` leaves uncovered, as boxes: what of a den's
 * lettering shows round the citizens drawn on it (#978). `mask` has a byte per pixel of the box,
 * row by row, 1 where a citizen is drawn (`Renderer3.covers`). Each row's uncovered runs, with
 * rows that have the same runs as the row above joined into one box.
 */
export function uncovered(box: Box, mask: Uint8Array): Box[] {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0;
  const out: Box[] = [];
  let open: [number, number, number, number][] = [];
  let last = "";
  for (let y = y0; y < y1; y++) {
    const runs: [number, number][] = [];
    let from = -1;
    for (let i = 0; i <= w; i++) {
      const free = i < w && mask[(y - y0) * w + i] !== 1;
      if (free && from < 0) from = i;
      if (!free && from >= 0) {
        runs.push([x0 + from, x0 + i]);
        from = -1;
      }
    }
    const key = runs.join(";");
    if (key === last) {
      for (const b of open) b[3] = y + 1;
      continue;
    }
    out.push(...open);
    open = runs.map(([a, b]) => [a, y, b, y + 1]);
    last = key;
  }
  out.push(...open);
  return out;
}

/** The lines of the deck's column with a name resting on them, top first, which its rim leader leaves from the middle of. */
function columnRows(plates: Iterable<Plate>): number[] {
  const out: number[] = [];
  for (const q of plates)
    if (q.anchored && q.slot !== undefined && !q.gliding && !q.leader && !q.hidden)
      out.push(q.slot);
  return out.sort((a, b) => a - b);
}

/**
 * Paints a name's plate on `g` with its top left at the origin (art.md, section 11): the hard
 * shadow, the ink contour round a plate with clipped corners, the tab at the end `tabLeft` says
 * with the owner's first dye over its top two thirds and the second under it, the line between
 * the tab and the plate, and the letters with the x-height centred. At the far end, a line and the
 * gauge's channel, empty unless `look.gauge` fills it, then the cap if `look.cap` gives one; on a
 * called tag, the flask and the haul between the letters and the gauge (#938). Called, the plate
 * is ink with a keyline and letters in the plate's colour. Returns its size, the shadow left out.
 */
export function paintPlate(
  g: CanvasRenderingContext2D,
  name: string,
  called: boolean,
  tabLeft: boolean,
  plate: PlateLook = {},
): { w: number; h: number } {
  const size = called ? CALLED_SIZE : NAME_SIZE;
  const h = PLATE_H + (called ? 2 * CALLED_PROUD : 0);
  const counts = called && plate.counts ? plate.counts : null;
  g.font = `500 ${NAME_SIZE}px ${FACE}`;
  const countW = counts
    ? ([
        Math.ceil(g.measureText(String(counts[0])).width),
        Math.ceil(g.measureText(String(counts[1])).width),
      ] as const)
    : null;
  g.font = `500 ${size}px ${FACE}`;
  const lay = plateLayout(
    Math.ceil(g.measureText(name).width),
    called,
    tabLeft,
    !!plate.cap,
    countW,
  );
  const w = lay.w;
  const letters = called ? PLATE : plate.quiet ? QUIET_INK : INK;
  const clipped = (x: number, y: number, cw: number, ch: number, c: number): void => {
    g.beginPath();
    g.moveTo(x + c, y);
    g.lineTo(x + cw - c, y);
    g.lineTo(x + cw, y + c);
    g.lineTo(x + cw, y + ch - c);
    g.lineTo(x + cw - c, y + ch);
    g.lineTo(x + c, y + ch);
    g.lineTo(x, y + ch - c);
    g.lineTo(x, y + c);
    g.closePath();
  };
  // The shadow, then the contour, then the fill inside it.
  g.globalAlpha = SHADOW_ALPHA;
  g.fillStyle = SHADOW;
  clipped(SHADOW_DX, SHADOW_DY, w, h, PLATE_CUT);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = INK;
  clipped(0, 0, w, h, PLATE_CUT);
  g.fill();
  // A called plate's keyline: a ring of the plate's colour inside the contour.
  const e = PLATE_EDGE_W + (called ? PLATE_EDGE_W : 0);
  if (called) {
    g.fillStyle = PLATE;
    clipped(PLATE_EDGE_W, PLATE_EDGE_W, w - 2 * PLATE_EDGE_W, h - 2 * PLATE_EDGE_W, 2);
    g.fill();
  }
  g.fillStyle = called ? INK : PLATE;
  clipped(e, e, w - 2 * e, h - 2 * e, called ? 1 : 2);
  g.fill();
  // The tab, its two dyes meeting flat, then the line between it and the plate.
  const look = lookOf(name);
  const inner = h - 2 * e;
  const top = Math.round((inner * 2) / 3);
  g.save();
  clipped(e, e, w - 2 * e, inner, called ? 1 : 2);
  g.clip();
  g.fillStyle = DYE_TONES[look.first][1];
  g.fillRect(lay.tab, e, lay.tabW, top);
  g.fillStyle = DYE_TONES[look.second][1];
  g.fillRect(lay.tab, e + top, lay.tabW, inner - top);
  // The gauge's channel and its fill, then the cap's block. A called plate is a plain one
  // inverted, and so are these: the channel is ink and fills in the plate's colour, and an ink
  // cap is a block of the plate's colour with an ink icon, so it has an edge on the ink plate.
  // Red-brown stays red-brown.
  g.fillStyle = called ? INK : PLATE;
  g.fillRect(lay.gauge, e, GAUGE_W, inner);
  if (plate.gauge && plate.gauge.px > 0) {
    g.fillStyle = plate.gauge.red ? RED_BROWN : called ? PLATE : plate.quiet ? QUIET_INK : INK;
    g.fillRect(lay.gauge, e + inner - plate.gauge.px, GAUGE_W, plate.gauge.px);
  }
  const look0 = plate.cap ? CAP_LOOK[plate.cap] : null;
  const cap =
    look0 && called && look0.block !== "red"
      ? { ...look0, block: look0.block === "ink" ? ("plate" as const) : ("ink" as const) }
      : look0;
  if (cap && lay.cap !== null) {
    g.fillStyle = cap.block === "red" ? RED_BROWN : cap.block === "ink" ? INK : PLATE;
    g.fillRect(lay.cap, e, CAP_W, inner);
  }
  g.restore();
  // The lines: between the tab and the plate, before the gauge, and before the cap.
  const rules = called ? PLATE : INK;
  g.fillStyle = rules;
  g.fillRect(lay.rule, e, PLATE_EDGE_W, inner);
  g.fillRect(lay.line, e, PLATE_EDGE_W, inner);
  if (lay.capLine !== null) g.fillRect(lay.capLine, e, PLATE_EDGE_W, inner);
  // The cap's icon, centred in its block: in the plate's colour, or on the rest cap in the letters' ink.
  if (cap && lay.cap !== null) {
    const icon = ICONS[cap.icon];
    g.fillStyle = cap.block === "plate" ? (plate.quiet && !called ? QUIET_INK : INK) : PLATE;
    drawIcon(
      g,
      icon,
      lay.cap + Math.floor((CAP_W - icon.w) / 2),
      e + Math.floor((inner - icon.h) / 2),
    );
  }
  g.textBaseline = "alphabetic";
  const baseline = Math.round(h / 2 + (size * X_HEIGHT) / 2);
  // A called tag's counts: the flask and the drinks left, the sack and the things carried.
  if (counts && lay.counts) {
    const c = lay.counts;
    g.fillStyle = PLATE;
    drawIcon(g, ICONS.flask, c.flask, e + Math.floor((inner - ICONS.flask.h) / 2));
    drawIcon(g, ICONS.sack, c.sack, e + Math.floor((inner - ICONS.sack.h) / 2));
    g.font = `500 ${NAME_SIZE}px ${FACE}`;
    const numLine = Math.round(h / 2 + (NAME_SIZE * X_HEIGHT) / 2);
    g.fillText(String(counts[0]), c.flaskNum, numLine);
    g.fillText(String(counts[1]), c.sackNum, numLine);
    g.font = `500 ${size}px ${FACE}`;
  }
  g.fillStyle = letters;
  g.fillText(name, lay.text, baseline);
  return { w, h };
}

/** What a plate's bitmap shows past its name (`paintPlate`, #938). */
export interface PlateLook {
  /** Its cap, if it has one. */
  readonly cap?: CapKind | null;
  /** Its letters, an ink gauge and the rest cap's icon at 60% ink (art.md, section 11, Its ink). */
  readonly quiet?: boolean;
  /** A called tag's drinks left and things carried. */
  readonly counts?: readonly [number, number] | null;
  /** The gauge's fill, painted into the bitmap: the live viewer draws it over the plate instead. */
  readonly gauge?: { readonly px: number; readonly red: boolean } | null;
}

/**
 * The world's tile (0, 0) on the stand's tiles, negated, as the atlas's `left` and `top` have it
 * on a landing. The deck is at world (0, 0) on every ground, so off a landing, where the stand
 * has the hull at (0, 0), it is nought, even while a ramp still boarding after lift-off puts the
 * atlas's corner west or north of the deck.
 */
const leftOf = (world: World): number =>
  world.cycle && landed(world.cycle, world.tick) ? world.atlas.left : 0;
const topOf = (world: World): number =>
  world.cycle && landed(world.cycle, world.tick) ? world.atlas.top : 0;

/**
 * The uncalled of those on the deck, named as one bunch in the deck's column from the siege and
 * in transit outside a raid (#978), or null when the column isn't laid for them: fewer than three,
 * or more than its MOST_PLATES lines hold, when those aboard take turns as before the siege
 * (`nameTurn`). A called citizen is never in it: it keeps its called tag and ring at its figure.
 */
export function aboardBunch<T extends { id: number }>(
  onDeck: readonly T[],
  called: ReadonlyMap<number, unknown> | ReadonlySet<number>,
): T[] | null {
  const loose = onDeck.filter((a) => !called.has(a.id));
  return loose.length >= 3 && loose.length <= MOST_PLATES ? loose : null;
}

/**
 * Who of `candidates` takes a plate past ALL_NAMED: up to MOST_PLATES, by `rank`, then longest
 * since `namedAt`, then id. The deck is too small for every name (art.md, section 11), so with
 * no column at most MOST_ABOARD of those aboard take one at once, in turn with the rest, the
 * called besides. In transit everyone is aboard and stands at the figure's size, so the deck takes
 * MOST_PLATES as the ground does.
 */
export function nameTurn<T extends { id: number }>(
  candidates: readonly T[],
  rank: (a: T) => number,
  namedAt: (a: T) => number,
  aboard: (a: T) => boolean,
  called: ReadonlyMap<number, unknown> | ReadonlySet<number>,
  transit: boolean,
): number[] {
  const sorted = [...candidates].sort(
    (p, q) => rank(p) - rank(q) || namedAt(p) - namedAt(q) || p.id - q.id,
  );
  let onDeck = 0;
  const picked: number[] = [];
  for (const a of sorted) {
    if (picked.length >= MOST_PLATES) break;
    if (aboard(a) && !called.has(a.id) && !transit) {
      if (onDeck >= MOST_ABOARD) continue;
      onDeck++;
    }
    picked.push(a.id);
  }
  return picked;
}
