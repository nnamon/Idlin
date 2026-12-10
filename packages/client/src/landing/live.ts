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
  CITIES,
  type CitySize,
  CUT_TICKS,
  type Cycle,
  DIRECTIONS,
  type Edge,
  frontOf,
  itemName,
  kindOf,
  type Landing,
  type LandingInput,
  LEGS_PLANT,
  landed,
  landingFor,
  liftAt,
  type Message,
  nextLanding,
  nextStart,
  onLine,
  prepareLanding,
  RAID,
  RAID_CAPTAIN_START,
  RAID_CAPTAIN_TICKS,
  RAID_OVER,
  RAMP_WIDTH,
  type Rank,
  raidCrossings,
  rampDown,
  retreatStep,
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
import { type Aim, between, type Cam, type Keep, step, viewOf } from "./camera.ts";
import {
  BELLY_Z,
  type CityPart,
  type Placed as CityPlaced,
  cityKeeps,
  cityParts,
  cityRamp,
  cityShadow,
  citySky,
  craneHook,
  DECK_Z,
  deckAt,
  PAD as FOOT_PAD,
  HOUSES_TOP,
  hullShadow,
  type Leg,
  legCracks,
  legOps,
  legShadow,
  legsOf,
  OPEN_ROW,
  padDust,
  rampAt,
  walkingLeg,
} from "./city.ts";
import { type Corners, clockLabel, clockText } from "./corners.ts";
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
import { MARKED, type Marked, markerDrawing } from "./drops.ts";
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
  placeAt,
  plateLayout,
  ROW,
  type Segment,
  SHADOW_DX,
  SHADOW_DY,
  tabOnLeft,
} from "./plates.ts";
import {
  AWAKE,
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
  wantWake,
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
  blendAim,
  CLOSE_SECONDS,
  easeMove,
  LIFT_SECONDS,
  movePx,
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
  GAITS,
  landAt,
  lastStep,
  rideAt,
  SETTLE,
  SINK_TICKS,
  type Walk,
} from "./walk.ts";

export const W = 1920;
export const H = 1080;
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
  /** Where its one leader meets the hull's rim. */
  readonly rim: readonly [number, number, number];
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
/** A leader is drawn at form weight over a casing of the plate's colour as wide again each side. */
const LEADER_W = 1.5;
/** A leader stops this far short of the figure it names. */
const LEADER_SHORT = 3;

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
 * each of their four beats, and the cracked ground round each foot.
 */
interface CityBake {
  readonly tile: number;
  readonly side: Edge | null;
  /** Parked, with its legs and cracked ground; walking, the legs are drawn on every frame. */
  readonly parked: boolean;
  readonly parts: readonly CityPiece[];
  readonly sky: readonly CityPiece[];
  /** The cracked ground round each foot, by its leg's index in `legsOf`. */
  readonly cracks: readonly CityPiece[];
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
  readonly land: TransitLand;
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
/** Ticks the landing ahead takes to fade in over the land in transit, and a newer one over it. */
const LAY_FADE = 60;
const RELAY_FADE = 30;
/** Ticks the ramp takes to go up once the sim has stowed it: it fades out over them. */
const RAMP_UP = 10;
/** Pixels the land left behind takes to fade out as its far edge nears the frame. */
const BEHIND_FADE = 160;
/** Ticks the horde behind fades over, ending on the next 0:00. */
const HORDE_FADE = 30;
/**
 * Ticks a monster standing in the frame on the plant's tick takes to be laid in: its contour,
 * form lines and wash two ticks apart (art.md, section 12), drawn here as a fade of the whole
 * sprite. Its shadow is laid with the wash, once it is in whole.
 */
const PACK_IN = 6;

/** The black's open ground at a cycle tick, traced, with its held land (`traceBlack`). */
interface Black {
  tick: number;
  count: number;
  rings: Float32Array[];
  steps: [Float32Array[], Float32Array[], Float32Array[]];
  held: Uint8Array;
  /** 1 for each tile of the grown grid (`duskOf`) drawn at dusk. */
  atDusk: Uint8Array;
}

/**
 * A landing laid on the land in transit: the one ahead, fading in under the city where the
 * plant will set it down, or the one left at lift-off, sliding away behind it.
 */
interface Laid {
  readonly stand: Stand;
  /**
   * The land's travel (`landAt`) at which the hull stands on the landing's city spot. Behind, it
   * is set again when the walk's first step is known (`startWalk`).
   */
  anchor: number;
  /** The tick it starts fading in and the ticks the fade takes; 0 for one shown whole at once. */
  readonly from: number;
  readonly fade: number;
  /**
   * For the landing left behind: its cycle's 0:00, the next 0:00, and its black as last traced,
   * which is drawn on it at that cycle's time until the next 0:00; and the packs' leaders and
   * each monster's facing as last drawn on it, for the monsters falling back (`world.retreat`).
   */
  readonly left: {
    start: number;
    next: number;
    black: Black | null;
    leaders: ReadonlySet<number>;
    facing: Map<number, MFacing>;
  } | null;
}

/**
 * The camera between the transit frame and the landing's: from an aim in the tiles of the stand
 * it ends on, starting on tick `at`, over `ticks`, with a citizen's height at its start.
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
  private stand: Stand | null = null;
  /** The city walking, while the stand is the transit one; null on a landing. */
  private transit: Transit | null = null;
  /** The rig's body as last baked, whose texture is let go when it is baked again. */
  private rigCanvas: HTMLCanvasElement | null = null;
  /** Trees and rocks south of the rig on this frame, drawn after it. */
  private nearLand: { sp: Sprite; sx: number; sy: number }[] = [];
  /** The horde behind south of the hull's north edge on this frame, drawn with the figures. */
  private behindFront: { key: number; x: number; draw: () => void }[] = [];
  /** A citizen's height in the frame: PX on a landing, from the camera in transit. */
  private px = PX;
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
  private black: Black | null = null;
  /** The landing ahead laid on the land in transit, and one a crew change replaced, under it. */
  private under: Laid | null = null;
  private underWas: Laid | null = null;
  /** The landing lifted off from, on the land behind the walking city. */
  private behind: Laid | null = null;
  /** The camera's move after the plant or after lift-off, while it runs. */
  private move: Move | null = null;
  /** Each leg's bitmap while the legs are drawn on every frame, by its index in `legsOf`. */
  private readonly legCanvases: HTMLCanvasElement[] = [];
  /**
   * The hull's height over its parked height on a landing, in tiles: while it settles after the
   * plant, everything aboard rides it (`zAt`). Set for the tick, then for each frame.
   */
  private ride = 0;
  /** The plant's tick and the walk that ended on it, while the hull settles. */
  private settle: { at: number; walk: Walk } | null = null;
  /**
   * The side the ramp was down on last tick (`rampSideOf`), and the ramp going up once the sim
   * has stowed it: its side, the tick it went, and its bitmap at a tile size once drawn.
   */
  private rampWas: Edge | null = null;
  private rampGone: { side: Edge; at: number; piece: CityPiece | null; tile: number } | null = null;
  /** This tick's events by actor id. */
  private struck = new Set<number>();
  private strikes = new Map<number, number>();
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
    c.width = W;
    c.height = H;
    c.style.position = "absolute";
    c.style.left = "0";
    c.style.top = "0";
    c.hidden = true;
    return c;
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
            this.painter = new GlPainter(this.canvas);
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

  /**
   * What the frame shows at `tick` (fractions allowed), for a capture's notes: the camera opening
   * out after the plant or closing in after lift-off, the landing, transit, or nothing yet.
   */
  shotAt(tick: number): "none" | "plant" | "landing" | "lift" | "transit" {
    if (!this.ready) return "none";
    const m = this.move;
    const moving = m !== null && tick >= m.at && tick < m.at + m.ticks;
    if (this.transit) return moving ? "lift" : "transit";
    return moving ? "plant" : "landing";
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
    this.rampTick(world, stand);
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
    for (const b of message.blows) this.strikes.set(b.by, b.target);
    this.took = new Map(message.takes.map((t) => [t.actor, t.drop]));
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
      // Keyed on the world's tiles, which stay put at the plant while the atlas's tiles move.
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
    if (this.lettering) this.layNames(world, at);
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
    // Landed, the deck is up by the hull's ride while it settles; in transit the city's view
    // carries the ride.
    if (rx >= 0 && rx <= CW && ry >= 0 && ry <= CH) return DECK_Z + (this.transit ? 0 : this.ride);
    const side = world ? rampSideOf(world, stand) : null;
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
      const [dx, dy, dz] = this.stand.winch;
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
      const side = world ? rampSideOf(world, stand) : null;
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
    const side = world ? rampSideOf(world, stand) : null;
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
   * goes, as `load` does going onto one, but the landing itself is kept as the land behind the
   * city, and the camera closes on the deck from where it was.
   */
  private walk(world: World, cycle: Cycle): void {
    const size = cycle.city;
    const plant =
      (world.tick < cycle.start + LEGS_PLANT ? cycle.start : nextStart(cycle)) + LEGS_PLANT;
    const key = `transit:${size}`;
    const input = nextLanding(world) ?? cycle.landing;
    // The tick the city lifted off, while the cycle it lifted off in is still the world's.
    const lift = cycle.broke > 0 && world.tick >= liftAt(cycle) ? liftAt(cycle) : null;
    let left: {
      stand: Stand;
      aim: Aim | null;
      leaders: ReadonlySet<number>;
      facing: Map<number, MFacing>;
    } | null = null;
    if (this.stand?.key !== key) {
      const was = this.stand;
      // The landing lifted off from stays on the land behind the city; any other isn't drawn
      // again, unless `prepare` has made it the next one. The monsters falling back on it keep
      // their packs' leaders' drawings and the way each last faced.
      const standing =
        was !== null && lift !== null && was.key === landingKey(size, cycle.start, cycle.landing);
      if (standing && was)
        left = {
          stand: was,
          aim: this.camTo ? this.landingAim(1) : null,
          leaders: new Set((this.world?.plate?.packs ?? []).map((pk) => pk.leader)),
          facing: new Map([...this.mem].map(([id, m]) => [id, m.facing as MFacing])),
        };
      else if (was && was !== this.ahead?.stand) {
        this.painter.forget(was.ground);
        this.painter.forget(was.country);
      }
      this.leaveTransit();
      this.forgetLaid();
      this.stand = transitStand(size, input.biome);
      // Lifting off, everyone aboard is carried with the hull onto the deck's tiles, as at the plant.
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
    }
    if (!this.transit || this.transit.size !== size || this.transit.plant !== plant) {
      this.leaveTransit();
      const tile = openAim(size, RIG_SOUTH, 0, W, H).tile;
      this.transit = {
        size,
        plant,
        walk: { size, start: lift === null ? null : Number.POSITIVE_INFINITY },
        waiting: lift,
        land: new TransitLand(input.seed, input.biome, tile),
        dust: [],
        aboard: 0,
        rig: null,
      };
    }
    const t = this.transit;
    if (left && lift !== null) {
      // The landing behind, where the hull stood on it, and the camera closing from its aim.
      const { x, y } = left.stand.landing.city;
      this.behind = {
        stand: left.stand,
        anchor: landAt(t.walk, lift - t.plant),
        from: lift,
        fade: 0,
        left: {
          start: cycle.start,
          next: nextStart(cycle),
          black: null,
          leaders: left.leaders,
          facing: left.facing,
        },
      };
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
      t.dust.push({ leg, at: world.tick, x: l.foot[0] + f.dx + landAt(t.walk, wt), y: l.foot[1] });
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
    const shift = landAt(t.walk, wt);
    for (const k of t.land.inFrame(v, shift + 2, W))
      if (!t.land.has(k)) {
        t.land.column(k);
        break;
      }
    this.layAhead(world, t);
    this.dropBehind(world);
  }

  /**
   * Settles the walk's first step after a lift-off, on the first tick nobody is left on the
   * ramp (`Cycle.boarding`): once the ramp has gone up and every lift line is wound in, and the
   * hull has sunk and risen (art.md, section 7). Until then the city stands on its marks. The
   * landing behind is laid again where the hull stands on it, which it still does.
   */
  private startWalk(world: World, t: Transit): void {
    const lift = t.waiting;
    if (lift === null || world.cycle?.boarding) return;
    let wound = lift;
    for (const a of world.actors)
      if (a.winch && a.winch.at >= lift) wound = Math.max(wound, a.winch.at + a.winch.ticks);
    const ready = Math.max(world.tick + RAMP_UP, wound) + 2 * SINK_TICKS;
    t.walk = { size: t.size, start: firstStep(t.size, ready - t.plant) };
    t.waiting = null;
    const b = this.behind;
    if (b?.left) b.anchor = landAt(t.walk, b.from - t.plant);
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

  /**
   * The landing ahead, laid on the land under the city where the plant will set it down, once
   * `prepare` has made it: faded in over LAY_FADE ticks, and over RELAY_FADE when a change of
   * crew makes a new one. It is finished on the spot if it would not otherwise be in whole
   * before the last gait cycle starts, or a new one before the plant.
   */
  private layAhead(world: World, t: Transit): void {
    const ahead = this.ahead;
    if (!ahead) return;
    const tick = world.tick;
    const last = t.plant - GAITS[t.size].cycle;
    const latest = this.under ? t.plant - RELAY_FADE : last - LAY_FADE;
    if (!ahead.stand && tick >= latest) {
      while (!ahead.stand && !ahead.steps.next().done) {
        // Made now: the rest of its pieces in one go.
      }
      if (!ahead.stand) ahead.done = true;
    }
    const stand = ahead.stand;
    if (!stand || stand === this.under?.stand) {
      // Once the newest is in whole, the one it replaced goes.
      const u = this.under;
      if (u && this.underWas && tick >= u.from + u.fade) {
        this.forgetLaidStand(this.underWas.stand);
        this.underWas = null;
      }
      return;
    }
    if (this.under) {
      if (this.underWas) this.forgetLaidStand(this.underWas.stand);
      this.underWas = this.under;
    }
    const fade = this.under
      ? Math.max(1, Math.min(RELAY_FADE, t.plant - tick))
      : Math.max(1, Math.min(LAY_FADE, last - tick));
    this.under = { stand, anchor: 0, from: tick, fade, left: null };
  }

  /** Lets go of the land behind once it has faded out of the frame, or the landing ahead covers it. */
  private dropBehind(world: World): void {
    const b = this.behind;
    if (!b) return;
    const covered = this.under !== null && world.tick >= this.under.from + this.under.fade;
    if (covered || this.laidAlpha(b, world.tick) <= 0) {
      this.forgetLaidStand(b.stand);
      this.behind = null;
    }
  }

  /** Lets go of a laid landing's textures, unless it is the one drawn or made ahead. */
  private forgetLaidStand(stand: Stand): void {
    if (stand === this.stand || stand === this.ahead?.stand || stand === this.under?.stand) return;
    this.painter.forget(stand.ground);
    this.painter.forget(stand.country);
  }

  /** Lets go of every laid landing. */
  private forgetLaid(): void {
    const laid = [this.underWas, this.under, this.behind];
    this.under = null;
    this.underWas = null;
    this.behind = null;
    for (const l of laid) if (l) this.forgetLaidStand(l.stand);
  }

  /** Lets go of the walking city's bitmaps. */
  private leaveTransit(): void {
    const t = this.transit;
    if (!t) return;
    for (const c of t.land.bitmaps()) this.painter.forget(c);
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
   * The landing camera as drawn `f` into the tick: the step-in's (camera.ts), or opening out to
   * it from the walking city's frame over the move after the plant. The step-in's camera runs
   * under the move from the plant on, so the move hands over to it with no jump.
   */
  private landingAim(f: number): Aim {
    const aim = between(this.camFrom as Cam, this.camTo as Cam, f);
    const m = this.move;
    if (!m) return aim;
    const tick = (this.world?.tick ?? m.at) + f;
    return blendAim(m.from, aim, easeMove((tick - m.at) / m.ticks));
  }

  /**
   * How much of the names, rings, numbers and den labels is drawn at `tick` (fractions allowed):
   * they lift over the tick before the plant or lift-off, while they are still laid out for the
   * stand they were on, stay off through the move, and set over its last tick.
   */
  private nameAlpha(tick: number): number {
    const clamp = (x: number): number => Math.max(0, Math.min(1, x));
    const m = this.move;
    if (m) return clamp(tick - m.at - (m.ticks - 1));
    const t = this.transit;
    if (t) return clamp(t.plant - tick);
    const cycle = this.world?.cycle;
    return cycle && cycle.broke > 0 ? clamp(liftAt(cycle) - tick) : 1;
  }

  /**
   * The figure's height and the hull's ride for a landed frame at `tick` (fractions allowed):
   * citizens grow from their transit height to PX over the move after the plant, and the hull
   * settles between its knees (`rideAt`). In transit `walk` sets the figure and the views carry
   * the ride.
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

  /** Notes the ramp going up on the tick the sim stows it, and lets it go once it has. */
  private rampTick(world: World, stand: Stand): void {
    const side = rampSideOf(world, stand);
    if (this.rampWas && !side) {
      this.forgetRampGone();
      this.rampGone = { side: this.rampWas, at: world.tick, piece: null, tile: 0 };
    } else if (side || (this.rampGone && world.tick - this.rampGone.at >= RAMP_UP))
      this.forgetRampGone();
    this.rampWas = side;
  }

  private forgetRampGone(): void {
    const piece = this.rampGone?.piece;
    if (piece) this.painter.forget(piece.canvas);
    this.rampGone = null;
  }

  /**
   * The ramp going up, at `f` into the tick, with the city baked at `tile`: faded out over
   * RAMP_UP ticks from the tick the sim stowed it, at its full opacity on that tick. Null once
   * it has gone.
   */
  private rampGoing(f: number, size: CitySize, tile: number): { q: CityPiece; a: number } | null {
    const g = this.rampGone;
    const world = this.world;
    if (!g || !world) return null;
    const a = 1 - (world.tick + f - g.at) / RAMP_UP;
    if (a <= 0) return null;
    if (!g.piece || g.tile !== tile) {
      if (g.piece) this.painter.forget(g.piece.canvas);
      const part = cityRamp(size, tile, g.side);
      const b = bakeDrawing(part.drawing);
      g.piece = { part: part.part, canvas: b.canvas, ax: b.ax, ay: b.ay, x: part.x, y: part.y };
      g.tile = tile;
    }
    return { q: g.piece, a: Math.min(1, a) };
  }

  /** Lets go of the move and the settle once they have run, on a landed tick. */
  private endMoves(tick: number): void {
    if (this.move && tick >= this.move.at + this.move.ticks) this.move = null;
    if (this.settle && tick >= this.settle.at + SETTLE) this.settle = null;
  }

  /** The legs on this frame while the hull settles after the plant, the hips up with the ride. */
  private settleLegs(): Leg[] {
    return legsOf((this.stand as Stand).size).map((l) => walkingLeg(l, 0, 0, this.ride));
  }

  /**
   * The last footfalls' dust, on the ticks after the plant: each leg's puffs where its pad came
   * down, from the tick it came down, in their three drawings, as in transit.
   */
  private drawPlantDust(world: World, v: View): void {
    const s = this.settle;
    const stand = this.stand;
    if (!s || !stand) return;
    const { x, y } = stand.landing.city;
    const since = world.tick - s.at;
    for (const [i, l] of legsOf(stand.size).entries()) {
      const age = since - lastStep(s.walk, i);
      if (age < 0 || age >= FOOT_DUST) continue;
      const stage = Math.min(2, Math.floor(age / 3)) as 0 | 1 | 2;
      const sp = this.frames.drawing(padDust(Math.round(v.tile), stage));
      const [sx, sy] = toScreen(v, x + l.foot[0], y + l.foot[1]);
      this.painter.sprite(sp.r, sx - sp.ax, sy - sp.ay);
    }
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

  /** The view a laid landing is drawn at in transit at `tick`, from the ground's view `g`. */
  private laidView(l: Laid, g: View, tick: number): View {
    const t = this.transit as Transit;
    const dx = l.anchor - landAt(t.walk, tick - t.plant);
    const { x, y } = l.stand.landing.city;
    return {
      tile: g.tile,
      ox: g.ox + (dx - x + SHEAR * y) * g.tile,
      oy: g.oy - DEPTH * y * g.tile,
    };
  }

  /**
   * How much of a laid landing is drawn at `tick`, 0 to 1. The landing ahead fades in over its
   * fade. The landing behind is whole until its far edge nears the frame, or the next 0:00, which
   * its black and horde are not known past, and fades out before either.
   */
  private laidAlpha(l: Laid, tick: number): number {
    if (!l.left) return l.fade <= 0 ? 1 : Math.max(0, Math.min(1, (tick - l.from) / l.fade));
    const g = viewOf(this.transitAim(tick), W, H);
    const lv = this.laidView(l, g, tick);
    const land = l.stand.landing;
    // The country's east edge at the frame's bottom row, where it comes in first.
    const row = toTile(lv, 0, H)[1];
    const edge = lv.ox + (land.width + COUNTRY_X - SHEAR * row) * lv.tile;
    const far = Math.max(0, Math.min(1, (edge - W) / BEHIND_FADE));
    const late = Math.max(0, Math.min(1, (l.left.next - tick) / LAY_FADE));
    return Math.min(far, late);
  }

  /**
   * The land, the shadows on it, the footfalls' dust and the far legs: what the transit frame
   * draws before the hull. A laid landing (the one ahead, or the one behind) is drawn over the
   * land, faded as `laidAlpha` says. Returns the walking legs on this frame, by their index in
   * `legsOf`.
   */
  private drawLand(world: World, f: number): Leg[] {
    const t = this.transit as Transit;
    const p = this.painter;
    const tick = world.tick + f;
    const wt = tick - t.plant;
    const { ground: g, ride } = this.transitViews(tick);
    const shift = landAt(t.walk, wt);
    const laid = [this.behind, this.underWas, this.under].flatMap((l) => {
      const a = l ? this.laidAlpha(l, tick) : 0;
      return l && a > 0 ? [{ l, a, v: this.laidView(l, g, tick) }] : [];
    });
    // A laid landing in whole covers the frame: its country runs 40 tiles past the map.
    const cover = laid.reduce((m, q) => Math.max(m, q.a), 0);
    // The land, a column at a time, and what stands on it once the shadows are down.
    const shown = cover >= 1 ? [] : t.land.inFrame(g, shift, W);
    for (const k of shown) {
      const c = t.land.column(k);
      const [x, y, s] = t.land.placeOf(k, g, shift);
      p.ground(c.canvas, x, y, s);
    }
    // The columns in frame are kept, and the one baked ahead east of them; the rest have left.
    const keep = cover >= 1 ? t.land.inFrame(g, shift, W) : shown;
    for (const c of t.land.forget(new Set([...keep, (keep.at(-1) ?? 0) + 1]))) p.forget(c);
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
    // The land's rocks' shadows, under any landing laid over it.
    const standing: { sp: Sprite; sx: number; sy: number; y: number }[] = [];
    p.shadowsBegin(SHADOW_RGBA);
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
    // Each laid landing's ground, then the shadows its rocks and places cast, at its opacity.
    const sprites: (() => void)[] = [];
    this.behindFront = [];
    for (const q of laid) this.drawLaid(q.l, world, f, q.v, q.a, sprites);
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
    p.shadowsEnd();
    // What stands on the land, faded out under a landing fading in over it. What stands south of
    // the rig's rows is nearer than the rig, so while the rig is in the frame it is held back and
    // drawn after it (`drawRig`).
    this.nearLand = [];
    const fade = 1 - cover;
    for (const s of standing) {
      if (rig && rx !== null && s.y > rig.plan.north) this.nearLand.push(s);
      else p.sprite(s.sp.r, s.sx - s.sp.ax, s.sy - s.sp.ay, 1, fade);
    }
    for (const draw of sprites) draw();
    // Each footfall's puffs, on the land where its pad came down, in their three drawings.
    for (const d of t.dust) {
      const stage = Math.min(2, Math.floor((world.tick - d.at) / 3)) as 0 | 1 | 2;
      const sp = this.frames.drawing(padDust(Math.round(g.tile), stage));
      const [sx, sy] = toScreen(g, d.x - shift, d.y);
      p.sprite(sp.r, sx - sp.ax, sy - sp.ay);
    }
    for (const [i, l] of legs.entries()) if (!l.near) this.drawLeg(i, l, g, [0, 0]);
    return legs;
  }

  /**
   * One laid landing in transit at view `v` and opacity `a`: its country and ground; for the one
   * behind, the black's held land at dusk at its cycle's time; the cracks round the feet it was
   * stood on or is about to be; and the shadows of its rocks and places. Its trees, rocks and
   * places, and the horde north of the hull, go into `sprites`, drawn after the hull's shadow;
   * the horde south of the hull's north edge goes into `behindFront`, drawn with the figures.
   */
  private drawLaid(
    l: Laid,
    world: World,
    f: number,
    v: View,
    a: number,
    sprites: (() => void)[],
  ): void {
    const p = this.painter;
    const t = this.transit as Transit;
    const stand = l.stand;
    const frames = this.frames;
    const ck = v.tile / stand.countryAt.tile;
    const k = v.tile / stand.bakedAt.tile;
    const layers = [
      {
        img: stand.country,
        x: v.ox - stand.countryAt.ox * ck,
        y: v.oy - stand.countryAt.oy * ck,
        s: ck,
        a,
      },
      {
        img: stand.ground,
        x: v.ox - stand.bakedAt.ox * k,
        y: v.oy - stand.bakedAt.oy * k,
        s: k,
        a,
      },
    ];
    for (const q of layers) p.ground(q.img, q.x, q.y, q.s, a);
    // Behind, the black as it stood at this cycle tick, until the next 0:00.
    const ct = l.left ? Math.min(world.tick, l.left.next - 1) - l.left.start : -1;
    const black = l.left ? this.behindBlack(l, ct) : null;
    const held = black?.held ?? null;
    if (black) {
      const land = stand.landing;
      // The black is everything of this landing's country but the open ground.
      const ring = (x0: number, y0: number, x1: number, y1: number): Float32Array => {
        const out: number[] = [];
        for (const [x, y] of [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ] as const)
          out.push(...toScreen(v, x, y));
        return new Float32Array(out);
      };
      const extent = ring(-COUNTRY_X, -COUNTRY_Y, land.width + COUNTRY_X, land.height + COUNTRY_Y);
      const toFrame = (r: Float32Array): Float32Array => {
        const out = new Float32Array(r.length);
        for (let i = 0; i < r.length; i += 2) {
          out[i] = v.ox + ((r[i] as number) - SHEAR * (r[i + 1] as number)) * v.tile;
          out[i + 1] = v.oy + DEPTH * (r[i + 1] as number) * v.tile;
        }
        return out;
      };
      const [open, one, two] = black.steps.map((rings) => rings.map(toFrame)) as [
        Float32Array[],
        Float32Array[],
        Float32Array[],
      ];
      p.groundIn([extent, ...open], layers, DUSK_STEPS[2]);
      p.groundIn([...open, ...two], layers, DUSK_STEPS[1]);
      p.groundIn([...open, ...one], layers, DUSK_STEPS[0]);
    }
    // The cracked ground round each foot: behind, round every foot it stood on; ahead, round each
    // pad from the tick its last step lands.
    const city = this.cityAt(v.tile, world);
    if (city) {
      const cv = city.tile;
      const s = v.tile / cv;
      const [ox, oy] = toScreen(v, stand.landing.city.x, stand.landing.city.y);
      for (const [i, q] of city.cracks.entries()) {
        if (!l.left && world.tick - t.plant < lastStep(t.walk, i)) continue;
        p.ground(q.canvas, ox - q.ax * s, oy - q.ay * s, s, a);
      }
    }
    // Shadows of its rocks and places, at its opacity.
    const keepShare = Math.max(0.3, Math.min(1, (v.tile - 8) / 18));
    const heldAtTile = (x: number, y: number): boolean =>
      held !== null && held[(Math.floor(y) + PAD) * stand.plan.grid.w + Math.floor(x) + PAD] === 1;
    const inFrame = (sx: number, sy: number, m: number): boolean =>
      sx > -m && sx < W + m && sy > -m && sy < H + 2 * m;
    p.shadowsBegin(rgba(SHADOW, SHADOW_ALPHA * a));
    for (const s of stand.scenery) {
      if (s.hash > keepShare || s.kind !== "rock") continue;
      const [sx, sy] = toScreen(v, s.x, s.y);
      if (!inFrame(sx, sy, 100)) continue;
      const sp = frames.drawing(placeShadow(s.kind, s.build, PX));
      p.shadow(sp.r, upright(sp, sx, sy));
    }
    const places: { kind: PlaceKind; build: number; sx: number; sy: number }[] = [];
    for (const pl of stand.places) {
      if (heldAtTile(pl.x, pl.y)) continue;
      const [sx, sy] = toScreen(v, pl.x, pl.y);
      if (!inFrame(sx, sy, 150)) continue;
      places.push({ kind: pl.kind, build: pl.build, sx, sy });
      const sp = frames.drawing(placeShadow(pl.kind, pl.build, PX));
      p.shadow(sp.r, upright(sp, sx, sy));
    }
    p.shadowsEnd();
    // Its country's trees, its trees and rocks, and its places, as the landing draws them.
    for (const s of stand.countryTrees) {
      const [sx, sy] = toScreen(v, s.x, s.y);
      if (!inFrame(sx, sy, 60)) continue;
      const dark = darkDrawing(placeDrawing(s.kind, s.build, PX));
      const sp = frames.drawing(held ? duskDrawing(dark) : dark);
      sprites.push(() => p.sprite(sp.r, sx - sp.ax, sy - sp.ay, 1, a));
    }
    for (const s of stand.scenery) {
      if (s.hash > keepShare) continue;
      const [sx, sy] = toScreen(v, s.x, s.y);
      if (!inFrame(sx, sy, 80)) continue;
      const d = placeDrawing(s.kind, s.build, PX);
      const sp = frames.drawing(heldAtTile(s.x, s.y) ? duskDrawing(d) : d);
      sprites.push(() => p.sprite(sp.r, sx - sp.ax, sy - sp.ay, 1, a));
    }
    for (const { kind, build, sx, sy } of places) {
      const sp = frames.drawing(placeDrawing(kind, build, PX));
      sprites.push(() => p.sprite(sp.r, sx - sp.ax, sy - sp.ay, 1, a));
    }
    // Behind, the monsters falling back from the city (`world.retreat`), as the sim walks each
    // to a gap in the landing's edge, faded out over the step that takes it out of the world.
    const north = toScreen(v, 0, stand.landing.city.y)[1];
    if (l.left && world.retreat) this.drawRetreat(world, l.left, f, v, a, north, sprites);
    // Behind, the horde along the black, faded out over HORDE_FADE ticks ending on the next 0:00.
    if (!l.left || !held) return;
    const ha = a * Math.max(0, Math.min(1, (l.left.next - (world.tick + f)) / HORDE_FADE));
    if (ha <= 0) return;
    const bodies = horde(
      hordeLanes(stand.landing, frontOf(stand.landing), stand.plan.grid),
      ct + f,
      v.tile,
    );
    let drawn = 0;
    for (const b of bodies) {
      const [sx, sy] = toScreen(v, b.x, b.y);
      if (!inFrame(sx, sy, 60)) continue;
      if (drawn >= HORDE_DRAWINGS) break;
      drawn++;
      const sp =
        b.swarm === undefined
          ? frames.monster(b.family, b.pose, b.facing, PX, "horde", b.build ?? 0)
          : frames.swarm(
              b.swarm,
              b.facing,
              b.pose.startsWith("walk") ? ((Number(b.pose.slice(4)) % 2) as 0 | 1) : null,
              PX,
            );
      const ba = ha * (b.alpha ?? 1);
      const draw = (): void => p.sprite(sp.r, sx - sp.ax, sy - sp.ay, 1, ba);
      if (sy < north) sprites.push(draw);
      else this.behindFront.push({ key: sy, x: sx, draw });
    }
  }

  /**
   * The monsters falling back on the landing behind, at view `v` and opacity `a`: each between
   * the tile it steps from and the one it steps onto, walking, at its own step. One on the step
   * onto its gap fades out over it, since the sim takes it out of the world when it gets there.
   * Those north of the hull's north edge go into `sprites`, the rest into `behindFront`.
   */
  private drawRetreat(
    world: World,
    left: NonNullable<Laid["left"]>,
    f: number,
    v: View,
    a: number,
    north: number,
    sprites: (() => void)[],
  ): void {
    const p = this.painter;
    const { x: cx, y: cy } = (this.behind as Laid).stand.landing.city;
    for (const r of world.retreat ?? []) {
      const n = retreatStep(world.kinds, r);
      const stepping = r.moveTicksLeft > 0;
      const k = stepping ? Math.max(0, Math.min(1, 1 - (r.moveTicksLeft - f) / n)) : 1;
      const x = cx + r.fromX + (r.x - r.fromX) * k + 0.5;
      const y = cy + r.fromY + (r.y - r.fromY) * k + 0.5;
      const [sx, sy] = toScreen(v, x, y);
      if (sx < -80 || sx > W + 80 || sy < -80 || sy > H + 160) continue;
      const out = !r.stays && stepping && r.path.length === 0;
      const ra = a * (out ? Math.max(0, Math.min(1, (r.moveTicksLeft - f) / n)) : 1);
      if (ra <= 0) continue;
      const rank = r.level > 0 ? r.kind : (world.kinds[r.kind]?.rank ?? "fodder");
      const family = familyOf(rank as Rank);
      const next = r.path[0];
      const was = left.facing.get(r.id) ?? "S";
      const facing = (
        stepping
          ? facingOf(r.x - r.fromX, r.y - r.fromY, was)
          : next
            ? facingOf(next.x - r.x, next.y - r.y, was)
            : was
      ) as MFacing;
      left.facing.set(r.id, facing);
      const pose = monsterPose({
        id: r.id,
        family,
        deadFor: null,
        bit: false,
        struck: false,
        windup: 0,
        step: stepping ? { k: n - r.moveTicksLeft, n } : null,
        wake: 2,
        sentinel: false,
        near: false,
      });
      if (!pose) continue;
      const build = buildFor(family, r.id, left.leaders.has(r.id));
      const s = this.frames.monster(family, pose.pose, facing, PX, "awake", build);
      const draw = (): void => p.sprite(s.r, sx - s.ax, sy - s.ay, 1, ra);
      if (sy < north) sprites.push(draw);
      else this.behindFront.push({ key: sy, x: sx, draw });
    }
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
    const rolled = landAt(t.walk, tick - t.plant) + rx;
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

  /**
   * One walking leg, painted into its own bitmap on this frame and drawn at the ground's view,
   * with the hull's north-west corner at `at` in its tiles.
   */
  private drawLeg(i: number, l: Leg, g: View, at: readonly [number, number]): void {
    while (this.legCanvases.length <= i) this.legCanvases.push(document.createElement("canvas"));
    const canvas = this.legCanvases[i] as HTMLCanvasElement;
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
    const [ox, oy] = toScreen(g, at[0], at[1]);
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
   */
  private prepare(world: World): void {
    const cycle = world.cycle;
    const input = cycle ? nextLanding(world) : null;
    if (!cycle || !input) return;
    // The sim's landing and grounds first: the landed tick's message reads them.
    if (!prepareLanding(world)) return;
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
    // Off the walk on the plant's tick, the camera opens out from the walking city's frame and
    // the hull settles; a page that first sees the city landed starts on the landing camera.
    const t = this.transit;
    const off = t !== null && t.plant === world.tick;
    const from = off ? this.transitAim(world.tick) : null;
    const px = this.px;
    // How far the hull moves from the walking city's stand to the landing's, in tiles.
    const was = this.stand?.landing.city;
    const shift: [number, number] | null =
      off && was ? [stand.landing.city.x - was.x, stand.landing.city.y - was.y] : null;
    if (this.stand) {
      this.painter.forget(this.stand.ground);
      this.painter.forget(this.stand.country);
    }
    this.leaveTransit();
    this.stand = stand;
    this.forgetLaid();
    this.forgetAhead();
    const { x, y } = stand.landing.city;
    this.move =
      t && from
        ? {
            from: { tile: from.tile, x: from.x + x, y: from.y + y },
            at: world.tick,
            ticks: Math.round(PLANT_SECONDS * TICKS_PER_SECOND),
            px,
          }
        : null;
    this.settle = t && off ? { at: world.tick, walk: t.walk } : null;
    this.ride = 0;
    // Off the walk everyone aboard is who they were a tick ago: their poses, facings and places
    // in the crowd are kept, carried with the hull onto the landing's tiles.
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

  /** Moves what is remembered at a place by (dx, dy) tiles; offsets from a place stay as they are. */
  private carryMemory(dx: number, dy: number): void {
    for (const m of this.mem.values()) {
      if (m.deckAt) m.deckAt = [m.deckAt[0] + dx, m.deckAt[1] + dy];
      if (m.deckTile >= 0) m.deckTile += dy * 4096 + dx;
      m.lastX += dx;
      m.lastY += dy;
    }
  }

  /** A Stand made a piece at a time: it yields after each slow piece and returns the Stand. */
  private *standSteps(key: string, size: CitySize, input: LandingInput): Generator<void, Stand> {
    const landing = landingFor(size, input);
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
    const onDeck = (a: Actor): boolean => {
      const p = at.get(a.id);
      return !!p && p[2] >= DECK_Z - 0.01 && this.inHull(p[0], p[1]);
    };
    const widths = new Map(
      citizens.map((a) => [a.id, this.plateWidth(a.name, this.calls.has(a.id))]),
    );
    // Where citizens ashore stand, which the column takes a new place clear of.
    const shore = citizens
      .filter((a) => !onDeck(a))
      .map((a) => {
        const p = at.get(a.id) as [number, number, number];
        const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
        return { key: `c${a.id}`, box: this.figureBox(sx, sy) };
      });
    // The horde's bodies drawn singly join the monsters the column keeps clear of, and so do the
    // citizens ashore: one that stands under a plate for a second moves it, as a monster does.
    const monsters = [...this.monsterBoxes, ...this.hordeBoxes(world, v), ...shore];
    // On a landing until the siege, those aboard are named in one column beside the city
    // (art.md, section 11), when it fits in the frame; the rest of them aren't named.
    const keep = [...this.cornerBoxes, ...this.denLabels(v).map((l) => l.box)];
    const placed = this.deckPlace(world);
    const column = placed ? this.deckChoice(citizens.filter(onDeck), tick) : [];
    // Outside the feet on the side away from the ramp; with those feet at the frame's edge,
    // against the rule on that side; failing both, outside the feet on the ramp's side.
    const widest = Math.max(0, ...citizens.map((a) => widths.get(a.id) as number));
    const other = placed ? this.deckPlace(world, placed.side > 0 ? -1 : 1) : null;
    const places = placed ? [placed, { ...placed, edge: widest }, ...(other ? [other] : [])] : [];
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
    const candidates = fit ? citizens.filter((a) => !onDeck(a)) : citizens;
    // Past ALL_NAMED out, MOST_PLATES by priority: called, fighting a brute or an elite, carrying
    // a rare or a unique, down or aiding, then whoever has gone longest without. The set changes
    // at most every 5 seconds, and everyone gets 5 seconds a minute.
    let chosen: Actor[];
    if (candidates.length <= ALL_NAMED) chosen = candidates;
    else {
      if (tick - this.namedSince >= 5 * TICKS_PER_SECOND || this.named.size === 0) {
        const rank = (a: Actor): number => {
          if (this.calls.has(a.id)) return 0;
          const t = this.mem.get(a.id)?.target;
          const foe =
            t !== null && t !== undefined ? world.actors.find((b) => b.id === t) : undefined;
          if (foe && foe.kind !== ADVENTURER) {
            const r = kindOf(world, foe).rank;
            if (r === "brute" || r === "elite") return 1;
          }
          if (a.haul.some((c) => c.kind === "rare" || c.kind === "unique")) return 2;
          if (a.down || a.aid) return 3;
          return 4;
        };
        const sorted = [...candidates].sort(
          (p, q) =>
            rank(p) - rank(q) ||
            (this.mem.get(p.id)?.namedAt ?? 0) - (this.mem.get(q.id)?.namedAt ?? 0) ||
            p.id - q.id,
        );
        // The deck is too small for every name (art.md, section 11): with no column, at most
        // MOST_ABOARD of those aboard take a plate at once, in turn with the rest.
        let onDeck = 0;
        const picked: number[] = [];
        for (const a of sorted) {
          if (picked.length >= MOST_PLATES) break;
          // In transit everyone is aboard and stands at the figure's size, so the deck takes
          // MOST_PLATES as the ground does.
          if (aboard(a) && !this.calls.has(a.id) && !this.transit) {
            if (onDeck >= MOST_ABOARD) continue;
            onDeck++;
          }
          picked.push(a.id);
        }
        this.named = new Set(picked);
        this.namedSince = tick;
      }
      for (const id of this.calls.keys()) this.named.add(id);
      chosen = candidates.filter((a) => this.named.has(a.id));
    }
    if (fit) chosen = [...chosen, ...column];
    // Plates keep off every figure, and off the corner plates as last drawn.
    const heads = citizens.map((a) => {
      const p = at.get(a.id) as [number, number, number];
      const [sx, sy] = toScreen(v, p[0], p[1], p[2]);
      return this.figureBox(sx, sy);
    });
    // With the column up, no name lies over the hull or the legs (art.md, section 11). No plate
    // stays over these, even one held there.
    const walls = fit ? [...keep, ...city] : keep;
    heads.push(...walls);
    // And off every blow on the ground: the striker's figure and its target's body (#900).
    heads.push(...this.blowBoxes);
    const lift = this.nameLift;
    const named = chosen.map((a): Named => {
      const p = at.get(a.id) as [number, number, number];
      const [sx, sy0] = toScreen(v, p[0], p[1], p[2]);
      const sy = sy0 - lift;
      // Where its feet are drawn at the end of the tick: the plate follows them there, so it is
      // laid clear of the others over the whole tick, not only at its start (#874).
      const e = this.placeOf(a, 1);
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
        ...(inColumn.has(a.id) ? { deck: true } : {}),
      };
    });
    const laid = layPlates(named, heads, this.plates, deck, walls);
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
    this.lastPlates = {
      named,
      heads,
      walls,
      plates: laid,
      looks,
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
    // In transit, while the frame is open for a raid (art.md, section 12).
    if (this.transit) {
      if (this.raidOpen(world.tick) < 0.5) return null;
    } else if (!landed(cycle, world.tick) || world.tick >= siegeAt(cycle)) return null;
    const s: 1 | -1 = side ?? (stand.landing.rampSide === "west" ? 1 : -1);
    const { x: hx, y: hy } = stand.landing.city;
    const [CW, CH] = CITIES[stand.size].hull;
    const v = this.viewAt(0);
    // The foot pad furthest out on that side, as the camera has it now.
    let foot: [number, number, number] | null = null;
    let best = Number.NEGATIVE_INFINITY;
    for (const l of legsOf(stand.size)) {
      const q: [number, number, number] = [hx + l.foot[0] + s * FOOT_PAD, hy + l.foot[1], 0];
      const [sx] = toScreen(v, q[0], q[1], q[2]);
      if (s * sx > best) {
        best = s * sx;
        foot = q;
      }
    }
    if (!foot) return null;
    return {
      foot,
      rail: [hx, hy, DECK_Z],
      rim: [s > 0 ? hx + CW : hx, hy + CH / 2, DECK_Z],
      side: s,
    };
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
    const at = (w: DeckPlace, spare: number, figures: readonly Box[], pad = 4): Deck | null => {
      const clear = figures.length ? [...walls, ...figures] : walls;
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
    const drops = Array.from({ length: DECK_DROPS + 1 }, (_, k) => k);
    // It keeps its place while that stays clear, but goes back outside the feet, the first of
    // `places`, once that has a line's room to spare, so it doesn't flit between the two.
    const tries: [DeckPlace, number][] = [];
    const first = places[0];
    if (first && !same(first)) for (const shift of drops) tries.push([{ ...first, shift }, ROW]);
    for (const p of [...places.filter(same), ...places.filter((q) => !same(q))])
      for (const shift of same(p) ? [was?.shift ?? 0, ...drops] : drops)
        tries.push([{ ...p, shift }, 0]);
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
    const rim = toScreen(this.viewAt(0), where.rim[0], where.rim[1], where.rim[2]);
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
    const [CW, CH] = CITIES[stand.size].hull;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [
      [hx, hy],
      [hx + CW, hy],
      [hx, hy + CH],
      [hx + CW, hy + CH],
    ] as const)
      for (const z of [BELLY_Z, DECK_Z, HOUSES_TOP]) {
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
    for (const l of legsOf(stand.size)) {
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
        [-FOOT_PAD, -FOOT_PAD],
        [FOOT_PAD, -FOOT_PAD],
        [-FOOT_PAD, FOOT_PAD],
        [FOOT_PAD, FOOT_PAD],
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
      this.deckTurn = new Set(
        [...rest]
          .sort(longest)
          .slice(0, MOST_ABOARD)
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
  /** A plate's width (`plateLayout`): wider when called, for its larger letters and tab. */
  private plateWidth(name: string, called = false): number {
    const key = `${called ? 1 : 0}/${name}`;
    const hit = this.widths.get(key);
    if (hit !== undefined) return hit;
    this.measure ??= document.createElement("canvas").getContext("2d");
    const g = this.measure as CanvasRenderingContext2D;
    g.font = `500 ${called ? CALLED_SIZE : NAME_SIZE}px ${FACE}`;
    const w = plateLayout(Math.ceil(g.measureText(name).width), called, true).w;
    this.widths.set(key, w);
    return w;
  }

  /**
   * A plate's bitmap (art.md, section 11): the name on a flat plate with clipped corners and an ink
   * contour, the owner's two dyes on a tab at the end toward the owner (`tabLeft`), and its hard
   * shadow east and south. A called plate is ink with the letters and a keyline in the plate's
   * colour, 32 px tall, drawn CALLED_PROUD px above its laid box.
   */
  private plateSprite(name: string, called: boolean, tabLeft: boolean): Sprite {
    const w = this.plateWidth(name, called);
    const key = `plate/${called ? 1 : 0}/${tabLeft ? "l" : "r"}/${name}`;
    return this.frames.painted(key, true, () => {
      const canvas = document.createElement("canvas");
      canvas.width = w + SHADOW_DX;
      canvas.height = PLATE_H + (called ? 2 * CALLED_PROUD : 0) + SHADOW_DY;
      paintPlate(canvas.getContext("2d") as CanvasRenderingContext2D, name, called, tabLeft);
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
    return this.frames.painted(`den/${DEN_SIZE}/${text}`, true, () => {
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
      return { canvas, ax: 0, ay: 0 };
    });
  }

  /** Lines of lettering on one plate, right-aligned, in the plate face at `size`. */
  private linesSprite(lines: readonly string[], size: number): Sprite {
    return this.frames.painted(`lines/${size}/${lines.join("\n")}`, true, () => {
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
      return { canvas, ax: 0, ay: 0 };
    });
  }

  /** A lettered bitmap: text on a plate, or text with a pale edge for the numbers. */
  private textSprite(text: string, size: number, plate: boolean): Sprite {
    return this.frames.painted(`text/${plate ? 1 : 0}/${size}/${text}`, true, () => {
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
      return { canvas, ax: plate ? 0 : canvas.width / 2, ay: plate ? 0 : canvas.height };
    });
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
    this.frameAt(world.tick + f);
    const v = this.viewAt(f);
    // The names, rings, numbers and den labels lift for the camera's move between the two stands.
    const na = this.nameAlpha(world.tick + f);
    const cycle = world.cycle;
    if (!cycle) return;
    const ct = world.tick - cycle.start;
    const transit = this.transit;
    // Past the country's bitmap is the ground's outside colour, held from the sighting: it goes
    // to dusk over the first quarter of the sweep, with the far country beside it (`duskOf`).
    // In transit the land fills the frame.
    const outside = transit ? transit.land.wash.open : stand.plan.wash.outside;
    const late = Math.max(0, Math.min(1, (ct + f - SIGHTING) / (SWEEP / 4)));
    p.begin(!transit && ct >= SIGHTING ? dusked(outside, duskBy(late)) : outside);
    // The monsters the sim places on the plant's tick, laid in over PACK_IN ticks.
    const packIn = transit ? 1 : Math.max(0, Math.min(1, (ct + f - LEGS_PLANT) / PACK_IN));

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
    // While the hull settles after the plant it is cast from where the hull is on the frame.
    const settling = !transit && this.settle !== null ? this.settleLegs() : null;
    if (city && !transit)
      for (const poly of settling
        ? [...hullShadow(stand.size, this.ride), ...settling.flatMap(legShadow)]
        : city.shadow) {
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
      if (d.lying || !d.shade || (!d.citizen && packIn < 1)) continue;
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
        draw: () => p.sprite(d.s.r, d.sx - d.s.ax, d.sy - d.s.ay, 1, d.citizen ? 1 : packIn),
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
    // The horde behind the walking city, south of its hull's north edge.
    if (transit) for (const q of this.behindFront) items.push({ ...q, order: 10, citizen: false });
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

    // The city, whole: the smoke and the flag at this beat, the cracked ground round the feet
    // and the parts that hold still. While the hull settles after the plant, what stands on it is
    // drawn its height up and the legs are drawn on this frame.
    if (city) {
      const ck = v.tile / city.tile;
      const { x: hx0, y: hy0 } = stand.landing.city;
      const [ox, oy] = toScreen(v, hx0, hy0);
      const up = transit ? 0 : this.ride * v.tile;
      const put = (q: CityPiece, lift = up): void =>
        p.ground(q.canvas, ox - q.ax * ck, oy - lift - q.ay * ck, ck);
      const besides = (): void => {
        for (const l of lying) if (beside(l)) p.sprite(l.s.r, l.x - l.s.ax, l.y - l.s.ay);
        for (const it of items) if (beside(it)) it.draw();
      };
      put(city.sky[((world.tick % 4) + 4) % 4] as CityPiece);
      for (const q of city.parts) {
        if (q.part === "ground") {
          for (const c of city.cracks) put(c, 0);
          this.drawPlantDust(world, v);
          continue;
        }
        if (settling && (q.part === "far-legs" || q.part === "near-legs")) {
          const near = q.part === "near-legs";
          if (near) besides();
          for (const [i, l] of settling.entries())
            if (l.near === near) this.drawLeg(i, l, v, [hx0, hy0]);
          continue;
        }
        if (q.part === "near-legs") besides();
        put(q);
      }
      // The ramp going up after the sim has stowed it, under the near legs.
      const going = this.rampGoing(f, stand.size, city.tile);
      if (going) {
        const { q, a } = going;
        p.ground(q.canvas, ox - q.ax * ck, oy - up - q.ay * ck, ck, a);
      }
      // Walking, the near legs on this frame, in front of the hull.
      if (walking) {
        besides();
        const g = this.transitViews(world.tick + f).ground;
        for (const [i, l] of walking.entries()) if (l.near) this.drawLeg(i, l, g, [0, 0]);
      }
    }

    // The called citizens' rings, over the ground at their feet.
    if (this.lettering && na > 0)
      for (const d of drawn) {
        if (!d.citizen || !this.calls.has(d.id) || this.deck?.ids.has(d.id)) continue;
        const ring = this.ringSprite(this.firstDye(d.id));
        p.sprite(ring.r, d.sx - ring.ax, d.sy - ring.ay, 1, na);
      }

    // The winch lines, from the drum to each body on one.
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER || !a.winch || !onLine(a.winch, world.tick)) continue;
      const [x, y, z] = this.placeOf(a, f);
      const [ax, ay] = toScreen(v, x, y, z);
      const [bx, by] = toScreen(v, stand.winch[0], stand.winch[1], stand.winch[2]);
      line(p, ax, ay - 4, bx, by, 2, ROPE_RGBA);
    }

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
    if (this.lettering && na > 0)
      for (const l of this.denLabels(v)) {
        const i = (Math.floor(l.den.y) + PAD) * stand.plan.grid.w + Math.floor(l.den.x) + PAD;
        if (held && held[i] === 1) continue;
        p.sprite(l.s.r, l.x, l.y, 1, na);
      }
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
      for (const n of this.numbers) {
        const s = this.textSprite(n.text, n.crit ? 22 : 18, false);
        const [sx, sy] = toScreen(v, n.x, n.y, n.z);
        p.sprite(s.r, sx + n.dx, sy + n.dy, 1, na);
      }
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
          p.sprite(ring.r, d.sx - ring.ax, d.sy - (HEAD_MID * this.px) / PX - ring.ay, 1, na);
        }
      // A plate lifted this tick shows on its new spot only over the second half of the tick
      // (below), and only while its owner is drawn; until then neither leader starts from it.
      const t = Math.max(0, Math.min(1, f));
      const shown = (id: number, q: Plate): boolean =>
        !q.hidden && where.has(id) && (!q.lifted || t > 0.5);
      // Every leader at form weight in ink over a casing of the plate's colour, all the casings
      // first, stopping LEADER_SHORT px short of the figure it names.
      const leaders: Segment[] = [];
      // The deck column's one leader, from its near edge to the hull's rim, while names rest in it.
      if (deck && anchor) {
        const rows = columnRows([...this.plates].flatMap(([id, q]) => (shown(id, q) ? [q] : [])));
        if (rows.length) {
          // From the middle one of the lines with a name resting in it.
          const mid = (rows[(rows.length - 1) >> 1] as number) * ROW + PLATE_H / 2;
          const [rx, ry] = toScreen(v, deck.rim[0], deck.rim[1], deck.rim[2]);
          leaders.push([anchor[0], anchor[1] + mid, rx, ry]);
        }
      }
      for (const [id, plate] of this.plates) {
        const d = where.get(id);
        if (!d || !plate.leader || !shown(id, plate)) continue;
        const [x0, y0, x1, y1] = plate.leader;
        const [px, py] = at(plate, d);
        leaders.push(short([px + x0 - plate.dx, py + y0 - plate.dy, d.sx + x1, d.sy + y1]));
      }
      for (const s of leaders) line(p, s[0], s[1], s[2], s[3], LEADER_W * 3, fade(PLATE_RGBA, na));
      for (const s of leaders) line(p, s[0], s[1], s[2], s[3], LEADER_W, fade(INK_RGBA, na));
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
        const s = this.plateSprite(a.name, this.calls.has(id), left);
        p.sprite(s.r, base[0] + lift[0] - s.ax, base[1] + lift[1] - s.ay, 1, (1 - 2 * t) * na);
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
        const s = this.plateSprite(a.name, this.calls.has(id), tabOnLeft(plate, deck));
        const [px, py] = at(plate, d);
        if (!plate.lifted) p.sprite(s.r, px - s.ax, py - s.ay, 1, na);
        else if (t > 0.5) p.sprite(s.r, px - s.ax, py - s.ay, 1, (2 * t - 1) * na);
      }
      if (corners) this.drawCorners(corners);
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
        out.push({ id: a.id, citizen: false, s, sx, sy, key, lying: false, shade });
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

  /** The black at a cycle tick on the landing stood on: its held land, kept in `black`. */
  private blackAt(ct: number): Uint8Array | null {
    this.black = traceBlack(this.stand as Stand, ct, this.black);
    return this.black?.held ?? null;
  }

  /** The laid landing behind's black at its cycle tick `ct`, kept on it. */
  private behindBlack(l: Laid, ct: number): Black | null {
    if (!l.left) return null;
    l.left.black = traceBlack(l.stand, ct, l.left.black);
    return l.left.black;
  }
  /**
   * The city's parts at the camera's scale: baked at a tile size and drawn smoothed at the
   * camera's, and baked again once the camera has widened past three quarters of that size.
   */
  private cityAt(tile: number, world: World): CityBake | null {
    const stand = this.stand as Stand;
    const side = rampSideOf(world, stand);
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
      cracks: legsOf(stand.size).map((_, i) => piece(legCracks(stand.size, t, i))),
      shadow: c?.shadow ?? cityShadow(stand.size),
    };
    // Bitmaps are kept by drawing, so a part the ramp doesn't change is the same bitmap again.
    if (c) {
      const kept = new Set([...next.parts, ...next.sky, ...next.cracks].map((q) => q.canvas));
      for (const q of [...c.parts, ...c.sky, ...c.cracks])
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
/** A premultiplied colour at `a` of its opacity. */
const fade = (c: Rgb, a: number): Rgb => (a >= 1 ? c : [c[0] * a, c[1] * a, c[2] * a, c[3] * a]);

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
 * The world's tile (0, 0) on the stand's tiles, negated, as the atlas's `left` and `top` have it
 * on a landing. The deck is at world (0, 0) on every ground, so off a landing, where the stand
 * has the hull at (0, 0), it is nought, even while a ramp still boarding after lift-off puts the
 * atlas's corner west or north of the deck (`boardingGround`).
 */
const leftOf = (world: World): number =>
  world.cycle && landed(world.cycle, world.tick) ? world.atlas.left : 0;
const topOf = (world: World): number =>
  world.cycle && landed(world.cycle, world.tick) ? world.atlas.top : 0;

/** The side a ramp is drawn down on at the world's tick: landed with it down, or still boarding. */
const rampSideOf = (world: World, stand: Stand): Edge | null => {
  const cycle = world.cycle;
  if (!cycle) return null;
  if (rampDown(cycle, world.tick)) return stand.landing.rampSide;
  return landed(cycle, world.tick) ? null : (cycle.boarding ?? null);
};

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
 * the tab and the plate, and the letters with the x-height centred. Called, the plate is ink with
 * a keyline and letters in the plate's colour. Returns its size, the shadow left out.
 */
export function paintPlate(
  g: CanvasRenderingContext2D,
  name: string,
  called: boolean,
  tabLeft: boolean,
): { w: number; h: number } {
  const size = called ? CALLED_SIZE : NAME_SIZE;
  const h = PLATE_H + (called ? 2 * CALLED_PROUD : 0);
  g.font = `500 ${size}px ${FACE}`;
  const lay = plateLayout(Math.ceil(g.measureText(name).width), called, tabLeft);
  const w = lay.w;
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
  g.restore();
  g.fillStyle = called ? PLATE : INK;
  g.fillRect(lay.rule, e, PLATE_EDGE_W, inner);
  g.fillStyle = called ? PLATE : INK;
  g.textBaseline = "alphabetic";
  g.fillText(name, lay.text, Math.round(h / 2 + (size * X_HEIGHT) / 2));
  return { w, h };
}

/**
 * The black on `stand` at cycle tick `ct`: the tiles it holds by the sim's front (`held`, for the
 * camera, places and lettering), and the tiles drawn at dusk (`duskOf`), whose edge is traced as
 * rings in tiles with a broken edge, grown by one tile and by two for the held land's steps.
 * What `was` traced is kept when the dusk has not changed.
 */
function traceBlack(stand: Stand, ct: number, was: Black | null): Black | null {
  if (ct < SIGHTING) return null;
  if (was && was.tick === ct) return was;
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
  if (was && was.count === count) return { ...was, tick: ct, held, atDusk };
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
  const traced = (from: Uint8Array): Float32Array[] =>
    curves(from, w, h, 2).map((r) => {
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
  return {
    tick: ct,
    count,
    rings,
    steps: [rings, traced(open1), traced(open2)],
    held,
    atDusk,
  };
}
