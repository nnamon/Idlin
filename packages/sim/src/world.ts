// The world and the one function that advances it. Everything here is a pure
// function of the seed, the content and the inputs: integers only, no clock.
//
// A world is the walking city (`createCity`): its ground is the deck in
// transit and a landing once the legs plant, and its cycle (cycle.ts) runs on
// the ticks. A world can also be made on one fixed map (`createWorld`), with
// no cycle, which is what the tests of fighting, walking and programs use.

import {
  type Atlas,
  atlasOf,
  floorsJoin,
  hashAtlas,
  joined,
  linked,
  pointOf,
  terrainOf,
  tileAt,
  walkable,
} from "./atlas.ts";
import { BAG_SLOTS, emptyBag, emptyBank, GOODS, MAX_BANKED } from "./bag.ts";
import {
  attackAt,
  danger,
  full,
  MAX_STALLED,
  makeWay,
  settle,
  think,
  waitingOn,
  wayTo,
  wayToRoom,
} from "./brain.ts";
import {
  afterLift,
  type BEATS,
  type BeatSpan,
  beatOf,
  type Cycle,
  cycleInts,
  drawLanding,
  firstCycle,
  GUARD_LAST,
  halves,
  LEGS_PLANT,
  landed,
  liftAt,
  nextStart,
  RAMP_DOWN,
  rampDown,
  readCycle,
  SIGHTING,
  siegeAt,
} from "./cycle.ts";
import {
  BERTHS,
  boardingGround,
  deckGround,
  landingAhead,
  landingFor,
  landingGround,
  PER_TILE,
} from "./deck.ts";
import {
  AID_GRACE,
  AID_TICKS,
  type Aid,
  AWAY_TICKS,
  aiding,
  type Down,
  getUp,
  LIFT_TALLY,
  onLine,
  readRescue,
  rescueInts,
  SELF_UP,
  WINCH_REST,
  WINCH_WAIT,
  type Winch,
  winchFrom,
} from "./downs.ts";
import {
  DROP_KINDS,
  type Drop,
  type DropKind,
  dropLoot,
  dropsInts,
  fadeDrops,
  LOOT_SEED,
  ROLLS_COUNTED,
  readDrops,
  shareLoot,
} from "./drops.ts";
import {
  BLACK_GRACE,
  blackAt,
  blackClock,
  cutOff,
  keepsOff,
  pressed,
  runFront,
  wayOut,
} from "./front.ts";
import { fullNodes, type NodeState, regrowNodes } from "./gather.ts";
import {
  addMark,
  allAt,
  dropMarks,
  firstAt,
  type Grid,
  gridOf,
  holdGrid,
  putAt,
  releaseGrid,
  setPath,
  stepOff,
  stepOnto,
  tallyOf,
  tileOf,
} from "./grid.ts";
import { hashInts, isInt32, show, stringInts } from "./hash.ts";
import {
  BANKED_MOST,
  type Banked,
  bankDeckDrops,
  bankedCount,
  bankedOut,
  bankHaul,
  type Carried,
  type CarriedKind,
  type Equipped,
  emptyBanked,
  emptyEquipped,
  equippedInts,
  haulInts,
  type Kit,
  type Lost,
  ladenStep,
  leaveBundle,
  lossOf,
  lostInts,
  openBanked,
  readBanked,
  readEquipped,
  readHaul,
  readLost,
  slotsOf,
  strip,
  withPlaces,
} from "./haul.ts";
import {
  type Attacker,
  blow,
  DAMAGE_TYPES,
  type DamageType,
  type Defender,
  type Element,
  FAMILY_HIT,
  FULL,
  type Hit,
  hit,
  life,
  MOST_DAMAGE,
  type Modifier,
  monsterArmour,
  monsterBlow,
  monsterLife,
  RANKS,
  type Rank,
  rollCrit,
} from "./hit.ts";
import { ACCOUNT, type ChatInput, NEWCOMER_PROGRAM, ROLES, USERNAME } from "./inputs.ts";
import { gearDefence, gearModifiers, type Item } from "./items.ts";
import { type CitySize, FAR_STEP, RAMP_CLEAR, RAMP_WIDTH } from "./landing.ts";
import { readWork, readWorked, type WorkedSite, type WorkJob, workSites } from "./landing-work.ts";
import { ABOARD, MapError, NEIGHBOURS, type Point, type TileMap } from "./map.ts";
import { NODE_KINDS, type NodeKind } from "./nodes.ts";
import {
  applyOrder,
  citizenOf,
  FLAG_CITIZEN,
  FLAG_NONE,
  flagsHold,
  freshOrders,
  NO_PROGRAM,
  type Orders,
  ordersInts,
  readOrders,
  unsentOrders,
} from "./orders.ts";
import {
  blowCounts,
  ELITE,
  FODDER_PER_TILE,
  layLanding,
  mayStand,
  type Plate,
  packOf,
  packThink,
  plateFits,
  plateInts,
  readPlate,
  runPlate,
  struckBy,
} from "./packs.ts";
import { changeWatch, clearSpots, headOf, onDeck, postsFit, stepped } from "./posts.ts";
import {
  BOARDERS_PER_TILE,
  boarderThink,
  isBoarder,
  type Raid,
  type RaidCredit,
  raidCrews,
  raidInts,
  raidKill,
  readRaid,
  runRaid,
} from "./raid.ts";
import { cannotBoard, type RampPhase, rampBlocker, rampFoot, rampPhase } from "./ramp.ts";
import { type Retreating, readRetreat, retreatFrom, retreatInts, runRetreat } from "./retreat.ts";
import { createRng, type Rng } from "./rng.ts";
import {
  acrossBubble,
  cameIn,
  paySiege,
  readShield,
  runShield,
  type Shield,
  shieldInts,
  siegePays,
  swarmThink,
} from "./siege.ts";
import {
  gainXp,
  killXp,
  levelFor,
  MAX_LEVEL,
  MAX_XP,
  noXp,
  SKILLS,
  type Skill,
  splitByDamage,
} from "./skills.ts";
import {
  ARC_REACH,
  ARC_SHARE,
  BURN_JUMP_REACH,
  LANDING_RESIST,
  noStatus,
  passTick,
  SHATTER_REACH,
  SHOCK_MORE,
  STATUS_FIELDS,
  type Status,
  setBurn,
  slowed,
  statusFits,
  statusTicksFor,
  type Taker,
  takeHit,
} from "./status.ts";
import {
  type LandingRecord,
  type LiftTally,
  landingRecord,
  landingRecordInts,
  liftTally,
  readLandingRecord,
} from "./tally.ts";
import {
  FAULTS,
  MEMORY_SLOTS,
  PROGRAM_NAME,
  type Program,
  ProgramError,
  validateProgram,
} from "./vm.ts";
import {
  ARROW_RANGE,
  BLOW_TIMES_BEFORE_794,
  type BlowTimes,
  blowShape,
  blowTimes,
  DIRECTIONS,
  directionTo,
  FAMILIES,
  type Family,
  FLASK_DRINKS,
  isLine,
  KILLS_PER_DRINK,
  QUARTERS_PER_TILE,
  WEAPONS,
} from "./weapons.ts";

export const TICKS_PER_SECOND = 10;
/** Ticks an actor takes to walk from one tile to the next (plan.md, section 2.2). */
export const STEP_TICKS = 4;
/** Ticks an actor waits for a blocked tile to clear before giving up its path. */
export const BLOCKED_PATIENCE_TICKS = 10;
/** A chat username can be 25 characters, and a citizen is named by it. */
export const MAX_NAME_LENGTH = 25;
/** No actor's id reaches this; a world stops taking spawns first. */
export const MAX_ACTOR_ID = 0x7fffffff;
/** Ticks an adventurer rests aboard after being struck down, before its program runs again. */
export const DOWN_TICKS = 150;
/** An adventurer's death count stops here. */
export const MAX_DEATHS = 0x7fffffff;

/** What a kind of actor can take and deal in a fight. Content, like programs: fixed for the life of a world. */
export interface Kind {
  /** Hitpoints at full health. */
  readonly hp: number;
  /**
   * A monster's blow, from which `hit` in hit.ts works out what each of its
   * hits takes off. An adventurer's blow comes from its Melee level instead,
   * so ADVENTURER_KIND's is not read.
   */
  readonly damage: number;
  /** Ticks between starting an attack and the hit landing. The marked tiles show for this long. */
  readonly windup: number;
  /** Ticks after the hit before it can do anything else. */
  readonly recovery: number;
  /** How many tiles in a line its attack reaches, 1 to 3: the first tile out and the ones beyond it. */
  readonly reach: number;
  /** Ticks it takes to walk from one tile to the next, 2 to 30. STEP_TICKS when left out. */
  readonly step?: number;
  /**
   * A monster's rank and level, which set its armour, how long a status lasts
   * on it and what part of a hit sets one (slice.md, section 4). Fodder of
   * level 1 when left out. They are the kind's until monsters take their level
   * from the ground they stand on.
   */
  readonly rank?: Rank;
  readonly level?: number;
}
export type Kinds = Readonly<Record<string, Kind>>;
/** The highest level a monster kind can be. */
export const MOST_KIND_LEVEL = 99;

/** The kind every adventurer is. Any other kind is a monster, and the two are enemies. */
export const ADVENTURER = "adventurer";
/**
 * A citizen's numbers at Hitpoints level 1. Its hitpoints grow with its
 * Hitpoints level (`citizenKind`); its blow comes from its Arms and its
 * weapon, so `damage`, `windup` and `recovery` here are not read.
 */
export const ADVENTURER_KIND: Kind = Object.freeze({
  hp: life(1),
  damage: 4,
  windup: 6,
  recovery: 6,
  reach: 1,
  step: STEP_TICKS,
});

const citizenKinds: Kind[] = [];
/** A citizen's numbers at Hitpoints level `level`: plan.md's `40 + 10L + L*L/5` hitpoints. */
export function citizenKind(level: number): Kind {
  let kind = citizenKinds[level];
  if (!kind) {
    kind = Object.freeze({ ...ADVENTURER_KIND, hp: life(level) });
    citizenKinds[level] = kind;
  }
  return kind;
}

/**
 * The kinds of the monsters laid on a landing, one for each rank, at a level
 * each monster has of its own (`Actor.level`). A laid monster is told by its
 * pack (`Actor.pack`), not its kind's name, which a content kind may share.
 */
export const LAID_KINDS: readonly Rank[] = ["fodder", "pack", "brute", "elite"];
const laidKinds = new Map<number, Kind>();
/**
 * A laid monster's blow takes the tile beside it in a straight line along the
 * grid (docs/slice.md, section 3.1), as a citizen's melee blow takes only
 * tiles beside the citizen.
 */
export const LAID_REACH = 1;

/** A laid monster's numbers: hit.ts's formulas at its rank and level, a reach of LAID_REACH and a 4-tick step. */
export function laidKind(rank: Rank, level: number): Kind {
  const key = LAID_KINDS.indexOf(rank) * 128 + level;
  let kind = laidKinds.get(key);
  if (!kind) {
    const { windup, recovery } = RANKS[rank];
    kind = Object.freeze({
      hp: monsterLife(rank, level),
      damage: monsterBlow(rank, level),
      windup,
      recovery,
      reach: LAID_REACH,
      step: STEP_TICKS,
      rank,
      level,
    });
    laidKinds.set(key, kind);
  }
  return kind;
}
const isLaid = (kind: string): kind is Rank => (LAID_KINDS as readonly string[]).includes(kind);
/** The longest reach a monster's kind may have. */
export const MOST_REACH = 3;
const KIND_LIMITS: Readonly<Record<Exclude<keyof Kind, "rank">, readonly [number, number]>> = {
  hp: [1, 100_000],
  damage: [0, 100_000],
  windup: [1, 100],
  recovery: [0, 100],
  reach: [1, MOST_REACH],
  step: [2, 30],
  level: [1, MOST_KIND_LEVEL],
};
const RANK_NAMES = Object.keys(RANKS) as Rank[];

export class KindError extends Error {
  override name = "KindError";
}

/**
 * Validates a table of monster kinds and returns a frozen copy with no
 * prototype. Throws a KindError for a bad name or a number out of range.
 */
export function checkKinds(kinds: Kinds): Kinds {
  const table: Record<string, Kind> = Object.create(null);
  try {
    for (const name of Object.keys(kinds).sort()) {
      if (!PROGRAM_NAME.test(name) || name === ADVENTURER)
        throw new KindError(`"${name}" is not a valid kind name`);
      const raw: unknown = kinds[name];
      if (typeof raw !== "object" || raw === null)
        throw new KindError(`kind "${name}" is not an object`);
      const kind: Record<string, number | string> = {};
      const givenRank: unknown = (raw as Record<string, unknown>).rank;
      const rank = givenRank === undefined ? "fodder" : givenRank;
      if (!RANK_NAMES.includes(rank as Rank))
        throw new KindError(`kind "${name}": rank must be one of ${RANK_NAMES.join(", ")}`);
      kind.rank = rank as Rank;
      for (const field of Object.keys(KIND_LIMITS) as (keyof typeof KIND_LIMITS)[]) {
        const given: unknown = (raw as Record<string, unknown>)[field];
        // A kind that does not say how fast it walks walks as adventurers do,
        // and one that gives no level is level 1.
        const value =
          given === undefined && field === "step"
            ? STEP_TICKS
            : given === undefined && field === "level"
              ? 1
              : given;
        const [low, high] = KIND_LIMITS[field];
        if (!isInt32(value) || value < low || value > high)
          throw new KindError(
            `kind "${name}": ${field} must be a whole number from ${low} to ${high}`,
          );
        kind[field] = value;
      }
      table[name] = Object.freeze(kind as unknown as Kind);
    }
  } catch (error) {
    if (error instanceof KindError) throw error;
    throw new KindError("the kind table could not be read");
  }
  return Object.freeze(table);
}

/** A plain object, as JSON makes: not null, not a list, no prototype but Object's or none. */
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * A copy of a list with every entry read once, or null if it is not a list,
 * is longer than `most`, or has holes.
 */
export function plainList(value: unknown, most: number): unknown[] | null {
  if (!Array.isArray(value) || value.length > most) return null;
  const copy: unknown[] = [];
  for (let i = 0; i < value.length; i++) {
    if (!Object.hasOwn(value, i)) return null;
    copy.push(value[i]);
  }
  return copy;
}

/** `record[key]` if the record has it as its own property, else undefined. */
export const own = (record: object, key: string): unknown =>
  Object.hasOwn(record, key) ? (record as Record<string, unknown>)[key] : undefined;

/** Whether `actor` may stand on (x, y): anyone may stand on any walkable tile. */
export const walkableFor = (world: World, _actor: Actor, x: number, y: number): boolean =>
  walkable(world.atlas, x, y);

/** Whether (x, y) is the city's own ground, where a citizen is aboard. */
export const aboard = (atlas: Atlas, x: number, y: number): boolean => {
  const terrain = terrainOf(atlas, x, y);
  return terrain !== undefined && ABOARD.has(terrain);
};

/** Whether a monster may be put on (x, y): walkable, off the camp's ground and off the city's. */
const monsterGround = (atlas: Atlas, x: number, y: number): boolean =>
  walkable(atlas, x, y) && terrainOf(atlas, x, y) !== "camp" && !aboard(atlas, x, y);

/** Whether one step takes `actor` from (ax, ay) to (bx, by). */
export const canStep = (
  world: World,
  _actor: Actor,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean => linked(world.atlas, ax, ay, bx, by);

/** A tile an attack is about to land on. It lands when its attacker's wind-up runs out. */
export interface Mark {
  readonly x: number;
  readonly y: number;
  /** Id of the attacker. */
  readonly by: number;
}

/** Everything about one actor. Its `Orders` are what chat changes (see orders.ts). */
export interface Actor extends Orders {
  readonly id: number;
  readonly name: string;
  /** The tile the actor occupies. While it walks, this is already the tile it is stepping onto. */
  x: number;
  y: number;
  /** The tile it is stepping from, equal to (x, y) when standing still. */
  fromX: number;
  fromY: number;
  /** Ticks left in the current step; 0 when standing. */
  moveTicksLeft: number;
  /** Tiles still to step onto, in order. */
  path: Point[];
  /** Ticks left to stand still before the program is asked again. */
  wait: number;
  /**
   * Ticks spent waiting for the next tile on the path to clear. Below
   * BLOCKED_PATIENCE_TICKS the walk has not yet been re-routed; from there up to
   * twice that, it has, and the next hold-up ends the walk. A decision resets it.
   */
  blocked: number;
  /** Tick within the cycle when traffic first held this walker beside a clear ramp lane. */
  rampWaitSince?: number;
  /** A landed casualty, its helper's work, or a haul by the winch. */
  down?: Down;
  aid?: Aid;
  winch?: Winch;
  /** A siege monster that can cross the black and rush the ramp when the shield breaks. */
  siege?: true;
  /**
   * The place on the shield's foot where a citizen last came into the bubble
   * this landing (siege.ts, `sideOf`). Absent until it does.
   */
  side?: number;
  landingRecord?: LandingRecord;
  /** Last tick before a citizen just got up can be hurt again. */
  safeUntil?: number;
  /** Keeps an away citizen aboard until its chatter speaks again. */
  strippedAt?: number;
  /** Name of the program that decides for this actor; one of the world's. */
  readonly program: string;
  /** The program's memory slots, kept between decisions. */
  memory: number[];
  /**
   * Index of the rule that was running when the last decision ended (the rule
   * that chose the action, or the one that faulted), or -1 before its first
   * decision and after a down (see `mending`). For showing why an actor does
   * what it does.
   */
  rule: number;
  /** Index into FAULTS of how the last decision ended; 0 is no fault. A faulted actor stands confused. */
  fault: number;
  /** ADVENTURER, or the name of one of the world's monster kinds. */
  readonly kind: string;
  hp: number;
  /** Ticks until this actor's attack lands; 0 when it is not attacking. It cannot act meanwhile. */
  windup: number;
  /** Ticks left before it can act again after a hit. */
  recover: number;
  /**
   * Decisions in a row that chose to walk somewhere and found nowhere to go, up
   * to MAX_STALLED. Programs read it as `stalled`.
   */
  stalled: number;
  /** Experience in each skill, in SKILLS order. All 0 for a monster, which has no skills. */
  xp: number[];
  /** BAG_SLOTS slots, each 0 for empty or a good's id (see GOODS). Always empty for a monster. */
  bag: number[];
  /** How many of each good this actor has banked, in GOODS order. Always 0 for a monster. */
  bank: number[];
  /** Times this adventurer has been struck down, up to MAX_DEATHS. Always 0 for a monster, which leaves the world. */
  deaths: number;
  /** The weapon family an adventurer fights with. Empty for a monster, which strikes in its kind's line. */
  readonly weapon: Family | "";
  /** The way its blow faces, as an index into DIRECTIONS: the one being wound up, or else the last. */
  aim: number;
  /**
   * Knockback not yet come to a whole tile, in quarter tiles along each axis,
   * from -3 to 3. A step of its own puts it back to 0.
   */
  knockX: number;
  knockY: number;
  /** Drinks left in an adventurer's flask, up to FLASK_DRINKS. Always 0 for a monster. */
  flask: number;
  /**
   * Kills towards the next drink back, below KILLS_PER_DRINK. Only counted
   * while a drink is missing, so 0 with a full flask, and always 0 for a monster.
   */
  kills: number;
  /** The statuses hits have left on it, and their lockouts (status.ts). */
  status: Status;
  /** A laid monster's level, 1 to 99; 0 for a citizen and for a monster of a content kind, whose level is its kind's. */
  readonly level: number;
  /** The id of the laid pack a monster stands in (packs.ts); 0 for anyone else. */
  readonly pack: number;
  /**
   * A citizen's share between landings (docs/slice.md, section 1): the
   * hundredths of a pack it carries, 0 to 99, and its place in the order of
   * ten, 0 to 9. Both 0 for a monster.
   */
  carry: number;
  place: number;
  /**
   * The hundredths of a point of experience a citizen's parts of kills have
   * left over, 0 to 99 (`killShares`). One count for Melee and Hitpoints,
   * which always gain alike. Always 0 for a monster.
   */
  xpRest: number;
  /**
   * The hitpoints each citizen's blows and burns have taken off a monster, as
   * `[id, hitpoints]` in id order; its kill's experience is split by them
   * (`killShares`). Always empty for a citizen.
   */
  dealt: [number, number][];
  /**
   * The elite and chest rolls a citizen has had, up to ROLLS_COUNTED (drops.ts):
   * its first is a rare weapon it can wear. Always 0 for a monster.
   */
  rolls: number;
  /** A citizen's bag (haul.ts): what it carries and has not banked. Always empty for a monster. */
  haul: Carried[];
  /** A try or a chest opening in progress, and completed tries on this landing. */
  work: WorkJob | null;
  worked: WorkedSite[];
  /** What a citizen has banked on the ramp and has not equipped or spent (haul.ts). */
  banked: Banked;
  /** The loot a citizen is wearing. Always empty for a monster. */
  equipped: Equipped;
  /** 1 once a citizen has been paid its Reroll for carrying for another this landing, else 0. */
  paid: number;
  /**
   * Where a citizen stands aboard (posts.ts): the seat of the city's deck
   * (deck.ts, `postsOf`) it holds for the transit, a duty post or a place off
   * watch, and the seat it holds on a landing, at the ramp's head or the
   * rail; -1 for none. Always -1 for a monster and on a world of one map.
   */
  post: number;
  spot: number;
  /** The tick a citizen last came on or off watch, or came into the world. Always 0 for a monster. */
  watch: number;
}

/**
 * An arrow in flight. It moves a tile a tick in direction `aim` and stops in
 * the first enemy of its shooter it meets, at a wall or the edge of the
 * ground, or when it has flown ARROW_RANGE tiles.
 */
export interface Arrow {
  /** Id of the adventurer that loosed it. */
  readonly by: number;
  /** The tile it is over. */
  readonly x: number;
  readonly y: number;
  readonly aim: number;
  /** Tiles it has still to fly, 1 to ARROW_RANGE. */
  readonly left: number;
  /** The shooter's blow when it was loosed, and whether that swing crit. */
  readonly blow: number;
  readonly crit: boolean;
}

/** Validated programs by name. They are content: fixed for the life of a world. */
export type Programs = Readonly<Record<string, Program>>;

export interface World {
  /**
   * The ground everyone stands on now. A city's is worked out from its cycle,
   * and changes only when the legs plant, the ramp comes down and the city
   * lifts; a world made on one map keeps that map.
   */
  atlas: Atlas;
  readonly programs: Programs;
  readonly kinds: Kinds;
  tick: number;
  rng: Rng;
  nextActorId: number;
  /** In id order, which is also update order. */
  actors: Actor[];
  /** Tiles that attacks in wind-up are about to land on, in the order the attacks began. */
  marks: Mark[];
  /** What each of the ground's nodes has left, in the ground's order. */
  nodes: NodeState[];
  /** Arrows in flight, in the order they were loosed. */
  arrows: Arrow[];
  /** The walking city's cycle; null for a world on one fixed map. */
  cycle: Cycle | null;
  /** The packs and dens laid on the landing (packs.ts), from legs-plant to lift-off; null otherwise. */
  plate: Plate | null;
  /** The transit encounter, with its tally kept until lift-off. */
  raid: Raid | null;
  /** The city's salvage, available to the hold door. */
  holdSalvage: number;
  /** What kills dropped and lies on the ground (drops.ts), in id order. */
  drops: Drop[];
  /** The id the next drop takes. */
  nextDrop: number;
  /** The generator drops draw from, apart from `rng` (drops.ts, LOOT_SEED). */
  loot: Rng;
  /** The horde's lost list (haul.ts): the best rares and uniques lost at lift-off, best first. */
  lost: Lost[];
  /** The monsters falling back from the landing the city lifted off (retreat.ts), in id order; absent while there are none. */
  retreat?: Retreating[];
  /** The shield and its siege (siege.ts), from legs-plant to lift-off; absent otherwise. */
  shield?: Shield;
}

export type Input =
  | ({
      readonly type: "spawn";
      readonly name: string;
      /** The program to run; must be one of the world's. */
      readonly program: string;
      /** A monster kind from the world's table. Left out, the actor is an adventurer. */
      readonly kind?: string;
      /** A test siege survivor. Set only on a monster spawned during the siege. */
      readonly siege?: true;
      /** An adventurer's weapon family; left out, a blade. A monster takes none. */
      readonly weapon?: Family;
    } & Point)
  /**
   * Empties the shield's pool during the siege. Only tests send this.
   */
  | { readonly type: "break" }
  | ChatInput;

/**
 * Validates a program table and returns a frozen copy with no prototype, so a
 * name can never reach a built-in property and nothing can change a program
 * after it was checked. Throws a ProgramError for a bad name or program.
 */
export function checkPrograms(programs: Programs): Programs {
  const table: Record<string, Program> = Object.create(null);
  try {
    for (const name of Object.keys(programs).sort()) {
      if (!PROGRAM_NAME.test(name)) throw new ProgramError(`"${name}" is not a valid program name`);
      table[name] = validateProgram(programs[name]);
    }
  } catch (error) {
    // Whatever was passed in, the only thing that comes out is a ProgramError.
    if (error instanceof ProgramError) throw error;
    throw new ProgramError("the program table could not be read");
  }
  return Object.freeze(table);
}

/**
 * A world on one fixed map, with no cycle. Throws a ProgramError if
 * `programs` holds a bad name or an invalid program, a KindError if `kinds`
 * holds a bad monster kind, and a MapError if the map has no walkable tile or
 * walkable ground that cannot be walked to from the rest.
 */
export function createWorld(
  ground: TileMap | Atlas,
  seed: number,
  programs: Programs = {},
  kinds: Kinds = {},
): World {
  const atlas = atlasOf(ground);
  checkGround(atlas);
  return newWorld(atlas, seed, programs, kinds, () => null);
}

/** Throws a MapError for a fixed map that would strand anyone on it. */
function checkGround(atlas: Atlas): void {
  const first = atlas.open.indexOf(true);
  if (first < 0) throw new MapError(`map "${atlas.name}" has no ground that can be walked on`);
  const at = {
    x: atlas.left + (first % atlas.width),
    y: atlas.top + Math.floor(first / atlas.width),
  };
  if (!joined(atlas, at))
    throw new MapError(
      `map "${atlas.name}" has walkable ground that cannot be reached from the rest`,
    );
}

/**
 * The walking city: city 1 on its deck at the first cycle's 0:00, with no
 * citizens until chatters join. Throws a ProgramError or a KindError for bad
 * content, as `createWorld` does. `city` 2 starts as the second city, which
 * only tests and the landing metrics use until the works build it (piece
 * 32); the programs are still compiled with the first city's deck places.
 */
export function createCity(
  seed: number,
  programs: Programs = {},
  kinds: Kinds = {},
  city: CitySize = 1,
): World {
  return newWorld(deckGround(city), seed, programs, kinds, (rng) => firstCycle(city, rng));
}

function newWorld(
  atlas: Atlas,
  seed: number,
  programs: Programs,
  kinds: Kinds,
  cycle: (rng: Rng) => Cycle | null,
): World {
  const programTable = checkPrograms(programs);
  const kindTable = checkKinds(kinds);
  const rng = createRng(seed);
  return {
    atlas,
    programs: programTable,
    kinds: kindTable,
    tick: 0,
    rng,
    nextActorId: 1,
    actors: [],
    marks: [],
    nodes: fullNodes(atlas),
    arrows: [],
    cycle: cycle(rng),
    plate: null,
    raid: null,
    holdSalvage: 0,
    drops: [],
    nextDrop: 1,
    loot: createRng(seed ^ LOOT_SEED),
    lost: [],
  };
}

/**
 * The ground a city stands on at `tick`: its landing with the ramp up or
 * down, its deck with the last landing's ramp while citizens still walk off
 * it after lift-off, or its deck.
 */
export function groundOf(cycle: Cycle, tick: number): Atlas {
  if (landed(cycle, tick)) return landingGround(cycle.city, cycle.landing, rampDown(cycle, tick));
  return cycle.boarding ? boardingGround(cycle.city, cycle.boarding) : deckGround(cycle.city);
}

/** The beat a city is in, with the ticks it runs from and to; null for a world on one map. */
export const beat = (world: World): BeatSpan | null =>
  world.cycle ? beatOf(world.cycle, world.tick) : null;

/**
 * The numbers an actor fights with: a citizen's at its Hitpoints level, a
 * laid monster's at its rank and level, or its content kind's.
 */
export const kindOf = (world: World, actor: Actor): Kind =>
  actor.kind === ADVENTURER
    ? citizenKind(levelFor(actor.xp[HITPOINTS] as number))
    : actor.pack > 0
      ? laidKind(actor.kind as Rank, actor.level)
      : isBoarder(actor)
        ? boarderKind(actor.kind as "pack" | "elite", actor.level)
        : (world.kinds[actor.kind] as Kind);
const HITPOINTS = SKILLS.indexOf("hitpoints");

/**
 * The tiles an actor's attack lands on in one direction: a line out from it,
 * as long as its reach, cut short by anything that cannot be walked on.
 */
export function lineOfAttack(
  world: World,
  actor: Actor,
  sx: number,
  sy: number,
  from: Point = actor,
): Point[] {
  const { atlas } = world;
  const tiles: Point[] = [];
  for (let k = 1; k <= kindOf(world, actor).reach; k++) {
    const tile = { x: from.x + sx * k, y: from.y + sy * k };
    if (!walkable(atlas, tile.x, tile.y)) break;
    tiles.push(tile);
  }
  return tiles;
}

/**
 * The tiles an actor's blow facing `aim` (an index into DIRECTIONS) lands on,
 * swung from where it stands or from `from`. A monster strikes in its kind's
 * line. An adventurer's weapon gives the shape, without the tiles that cannot
 * be walked on; a spear's or a bow's line ends at the first of those.
 */
export function blowTiles(world: World, actor: Actor, aim: number, from: Point = actor): Point[] {
  const [sx, sy] = DIRECTIONS[aim] as readonly [number, number];
  const close =
    isBoarder(actor) ||
    (world.raid &&
      actor.weapon !== "" &&
      !isLine(actor.weapon) &&
      aboard(world.atlas, from.x, from.y))
      ? [{ x: from.x, y: from.y }]
      : [];
  if (actor.weapon === "") return [...close, ...lineOfAttack(world, actor, sx, sy, from)];
  const { atlas } = world;
  const tiles: Point[] = close;
  for (const offset of blowShape(actor.weapon, aim)) {
    const tile = { x: from.x + offset.x, y: from.y + offset.y };
    if (walkable(atlas, tile.x, tile.y)) tiles.push(tile);
    else if (isLine(actor.weapon)) break;
  }
  return tiles;
}

/**
 * The way a blow aimed (dx, dy) off faces, as an index into DIRECTIONS, or -1
 * at the actor's own tile. An adventurer turns to the nearest of the eight
 * directions; a monster to the nearer of up, down, left and right.
 */
export function aimToward(actor: Actor, dx: number, dy: number): number {
  if (dx === 0 && dy === 0) return -1;
  if (actor.weapon !== "") return directionTo(dx, dy);
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 4) : dy > 0 ? 2 : 6;
}

/** Whether `actor`'s blow, swung from `from` at tile `at`, lands on it, walls as they stand. */
export function strikesFrom(world: World, actor: Actor, from: Point, at: Point): boolean {
  const aim =
    from.x === at.x && from.y === at.y ? actor.aim : aimToward(actor, at.x - from.x, at.y - from.y);
  return aim >= 0 && blowTiles(world, actor, aim, from).some((t) => t.x === at.x && t.y === at.y);
}

const MELEE = SKILLS.indexOf("melee");

/** An adventurer's Arms, which its Melee level stands in for until the deck's citizens have Arms. */
export const armsOf = (actor: Actor): number => levelFor(actor.xp[MELEE] as number);

/**
 * An actor's wind-up and recovery: its weapon's at its Arms for an
 * adventurer, its kind's for a monster, and half as long again while it is chilled.
 */
export function blowTimesOf(world: World, actor: Actor): BlowTimes {
  const { windup, recovery } =
    actor.weapon === "" ? kindOf(world, actor) : blowTimes(actor.weapon, armsOf(actor));
  if (actor.status.chill === 0) return { windup, recovery, carry: 0 };
  return { windup: slowed(windup), recovery: slowed(recovery), carry: 0 };
}

/** A monster's rank and level; an adventurer has neither, and reads as level-1 fodder. */
export const rankOf = (world: World, actor: Actor): Rank => kindOf(world, actor).rank ?? "fodder";
export const levelOf = (world: World, actor: Actor): number =>
  actor.level > 0 ? actor.level : (kindOf(world, actor).level ?? 1);

/** The element of the landing the world stands on, if it has one. */
export function elementAt(world: World, _x: number, _y: number): Element | undefined {
  const { element } = world.atlas.map;
  return element === "none" ? undefined : element;
}

/** How far an actor's blow reaches, as `weapon_reach` reads it. */
export const reachOf = (world: World, actor: Actor): number =>
  actor.weapon === "" ? kindOf(world, actor).reach : WEAPONS[actor.weapon].reach;

/** Adventurers and monsters are enemies; nobody else is. */
export const enemies = (a: Actor, b: Actor): boolean =>
  (a.kind === ADVENTURER) !== (b.kind === ADVENTURER);

/**
 * Is `actor` a citizen lying aboard after a down, not yet up? A down leaves
 * it waiting with no rule in charge and no fault (rule -1, fault 0), which no
 * decision does, until the wait runs out. Blows pass it by, and monsters'
 * sensors leave it out.
 */
export const mending = (actor: Actor): boolean =>
  actor.down !== undefined ||
  (actor.kind === ADVENTURER && actor.wait > 0 && actor.rule === -1 && actor.fault === 0);

export const actorAt = (world: World, x: number, y: number): Actor | undefined =>
  firstAt(gridOf(world), x, y, () => true);

/**
 * Whether `a` and `b` get in each other's way. Adventurers walk through each
 * other, so no one can hold a narrow way against the rest. The outbound
 * ramp traffic keeps gaps during the first walk out (see `waitOffRamp`). Anything
 * involving a monster blocks, but fodder, up to three of which share a tile
 * (`blockerAt`), does not block fodder.
 */
export const blocks = (a: Actor, b: Actor): boolean =>
  a !== b &&
  !isBoarder(a) &&
  !isBoarder(b) &&
  (a.kind !== ADVENTURER || b.kind !== ADVENTURER) &&
  !(laidFodder(a) && laidFodder(b));

/** A laid monster of fodder rank, which shares its tile with up to two more. */
export const laidFodder = (a: Actor): boolean => a.pack > 0 && a.kind === "fodder";

/**
 * Someone on (x, y) who gets in `mover`'s way, if anyone does: for fodder,
 * anyone but fodder, or one of the fodder there when FODDER_PER_TILE stand on
 * it already.
 */
export function blockerAt(world: World, x: number, y: number, mover: Actor): Actor | undefined {
  const grid = gridOf(world);
  // Nobody on the tile, by the grid's tally: the pack's search asks this of
  // every tile it reaches, and most are empty.
  const inBox = x >= grid.left && y >= grid.top && x < grid.left + grid.width;
  if (inBox && y < grid.top + grid.height && tallyOf(grid).standing[tileOf(grid, x, y)] === 0)
    return undefined;
  const other = firstAt(grid, x, y, (a) => blocks(a, mover));
  if (other || !(laidFodder(mover) || isBoarder(mover))) return other;
  const fodder = allAt(
    grid,
    x,
    y,
    (a) => a !== mover && (isBoarder(mover) ? isBoarder(a) : laidFodder(a)),
  );
  return fodder.length >= (isBoarder(mover) ? BOARDERS_PER_TILE : FODDER_PER_TILE)
    ? fodder[0]
    : undefined;
}

/**
 * Something that happened during a tick, for whoever is watching: the ticker,
 * the spotlight, the metrics. Events are an output of `step`, not part of the
 * world's state; nothing in the simulation reads them back.
 */
export type WorldEvent =
  | {
      readonly type: "raidEnd";
      readonly tick: number;
      readonly credit: readonly RaidCredit[];
      readonly stolen: number;
    }
  | { readonly type: "call"; readonly tick: number; readonly actor: number }
  | { readonly type: "horn"; readonly tick: number }
  /** A shield post's condition ran out, and its lamp went dark. */
  | { readonly type: "dark"; readonly tick: number; readonly post: number }
  | { readonly type: "boarded"; readonly tick: number; readonly actor: number }
  | {
      readonly type: "decide";
      readonly tick: number;
      readonly actor: number;
      /** Index of the rule that chose the action, into the actor's program's rules. */
      readonly rule: number;
      /** Name of the action, as in the system call table. */
      readonly action: string;
    }
  | {
      readonly type: "fault";
      readonly tick: number;
      readonly actor: number;
      /** Name of the fault, as in FAULTS. */
      readonly fault: string;
    }
  | {
      /** An attack began: these tiles are marked until it lands. */
      readonly type: "attack";
      readonly tick: number;
      readonly actor: number;
      readonly tiles: readonly Point[];
      /** Ticks until it lands. */
      readonly lands: number;
    }
  | {
      readonly type: "hit";
      readonly tick: number;
      readonly actor: number;
      readonly target: number;
      /** What it took off, as `hit` in hit.ts works it out. */
      readonly damage: number;
      /** Whether the swing crit. A swing that lands on several crits on all or none. */
      readonly crit: boolean;
      /** The type that did most of it. */
      readonly damageType: DamageType;
      /** The target's hitpoints afterwards; 0 or less means it is out. */
      readonly hp: number;
      /** On an arc, the shocked monster it arced from; a blow has none. */
      readonly arcFrom?: number;
    }
  | {
      /**
       * A citizen's part of a kill's experience, which it gains in Melee and
       * again in Hitpoints (`killShares`). One for each citizen whose part is
       * more than 0, on the tick the monster goes down.
       */
      readonly type: "experience";
      readonly tick: number;
      readonly actor: number;
      /** The monster killed. */
      readonly monster: number;
      /** The whole points gained, which the part and the hundredths kept from before make; may be 0. */
      readonly xp: number;
      /** The part, in hundredths of a point. */
      readonly hundredths: number;
    }
  | {
      /** An attack landed on a tile with no enemy on it. */
      readonly type: "miss";
      readonly tick: number;
      readonly actor: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** An actor ran out of hitpoints. A monster is gone; an adventurer wakes at camp. */
      readonly type: "down";
      readonly tick: number;
      readonly actor: number;
      readonly name: string;
      readonly kind: string;
      /** Id of whoever struck the last blow. */
      readonly by: number;
      /** Where it fell. */
      readonly x: number;
      readonly y: number;
      /** A laid monster's level and pack (packs.ts); 0 for anyone else. */
      readonly level: number;
      readonly pack: number;
    }
  | {
      /** The landing's monsters were laid at legs-plant: how many stand, against its room. */
      readonly type: "laid";
      readonly tick: number;
      readonly monsters: number;
      readonly room: number;
    }
  | {
      /**
       * A den let its next pack out (`out`), or its clock owed it a turn
       * (`due`) and nothing came out, because the plate was at its room and
       * 50 (`cap`) or no post in the pack's reach was free (`post`).
       */
      readonly type: "den";
      readonly tick: number;
      /** The den, as an index into the landing's dens. */
      readonly den: number;
      /** What the plate held when the den took its turn, before the pack it let out, if any. */
      readonly monsters: number;
      /** Whether its clock owed it a turn on this tick. */
      readonly due: boolean;
      readonly out: boolean;
      readonly why: "" | "cap" | "post";
      /** The turns it still owes after this one. */
      readonly owed: number;
    }
  | {
      /** A monster went home because the part of the day it came out for is over. */
      readonly type: "leave";
      readonly tick: number;
      readonly actor: number;
      readonly name: string;
      readonly kind: string;
      /** Where it was last. */
      readonly x: number;
      readonly y: number;
    }
  | {
      /** An adventurer's experience in a skill reached a new level. */
      readonly type: "level";
      readonly tick: number;
      readonly actor: number;
      readonly skill: Skill;
      readonly level: number;
    }
  | {
      /** Goods went from an adventurer's bag into its bank, or out of the bank into the bag. */
      readonly type: "deposit" | "withdraw";
      readonly tick: number;
      readonly actor: number;
      /** A name from GOODS. */
      readonly good: string;
      readonly count: number;
    }
  | {
      /** An adventurer's `chop` or `fish` got a good from a node. */
      readonly type: "gather";
      readonly tick: number;
      readonly actor: number;
      /** Index of the node, into the atlas's nodes. */
      readonly node: number;
      /** A name from GOODS. */
      readonly good: string;
    }
  | {
      /** A node gave its last good (`deplete`), or stands again with its full yield (`regrow`). */
      readonly type: "deplete" | "regrow";
      readonly tick: number;
      readonly node: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** An adventurer cooked a fish at the fire; `good` is `cooked_fish` or `burnt_fish`. */
      readonly type: "cook";
      readonly tick: number;
      readonly actor: number;
      readonly good: string;
    }
  | {
      /** An adventurer ate a cooked fish. */
      readonly type: "eat";
      readonly tick: number;
      readonly actor: number;
      /** Its hitpoints afterwards. */
      readonly hp: number;
    }
  | {
      readonly type: "drink";
      readonly tick: number;
      readonly actor: number;
      /** Its hitpoints and the drinks left afterwards. */
      readonly hp: number;
      readonly flask: number;
    }
  | {
      /** A kill or chest dropped something at (x, y), for the citizen `actor` (drops.ts). */
      readonly type: "drop";
      readonly tick: number;
      readonly actor: number;
      /** The monster killed, or 0 for a chest. */
      readonly monster: number;
      readonly chest?: number;
      /** The drop's id on the ground. */
      readonly drop: number;
      readonly kind: DropKind;
      readonly name: string;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: "chest";
      readonly tick: number;
      readonly chest: number;
      readonly x: number;
      readonly y: number;
      readonly level: number;
    }
  | {
      /** A drink came back to the flask, for kills. */
      readonly type: "refill";
      readonly tick: number;
      readonly actor: number;
      readonly flask: number;
    }
  | {
      /** An arrow was loosed from (x, y). */
      readonly type: "shoot";
      readonly tick: number;
      readonly actor: number;
      readonly x: number;
      readonly y: number;
      readonly aim: number;
    }
  | {
      /**
       * A hit pushed a body back. It went from (fromX, fromY) to (x, y), which
       * is the same tile when the push was under a whole tile or a wall or
       * someone stood right behind it. `stopped` says it was stopped short.
       */
      readonly type: "knock";
      readonly tick: number;
      readonly actor: number;
      readonly by: number;
      readonly fromX: number;
      readonly fromY: number;
      readonly x: number;
      readonly y: number;
      readonly stopped: boolean;
    }
  | {
      /** A hit, a burn's jump or a shatter set a status on an actor (status.ts). */
      readonly type: "status";
      readonly tick: number;
      readonly actor: number;
      /** Who set it: the one who struck, the burn's setter, or the monster that shattered. */
      readonly by: number;
      readonly status: StatusName;
    }
  | {
      /** A second of a burn did its damage. */
      readonly type: "burn";
      readonly tick: number;
      readonly actor: number;
      /** Who set the burn, whose kill it is. */
      readonly by: number;
      readonly damage: number;
      /** Its hitpoints afterwards. */
      readonly hp: number;
    }
  | {
      /** A frozen monster went down and shattered at (x, y). */
      readonly type: "shatter";
      readonly tick: number;
      readonly actor: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** The city's cycle came to a beat (cycle.ts). */
      readonly type: "beat";
      readonly tick: number;
      readonly beat: (typeof BEATS)[number];
    }
  | {
      /** A citizen outside at lift-off was hauled aboard and stripped. One on the ramp walks aboard. */
      readonly type: "winch";
      readonly tick: number;
      readonly actor: number;
    }
  | {
      readonly type: "revive";
      readonly tick: number;
      readonly actor: number;
      readonly target: number;
    }
  | {
      /** The winch sent a line to bring aboard a citizen downed on the landing. */
      readonly type: "rescue";
      readonly tick: number;
      readonly actor: number;
    }
  | {
      /** A citizen picked up a drop (haul.ts), for `owner`: itself, or the one it carries it for. */
      readonly type: "pickup";
      readonly tick: number;
      readonly actor: number;
      readonly drop: number;
      readonly kind: CarriedKind;
      readonly owner: number;
    }
  | {
      /** A citizen on the ramp or aboard banked an entry of its haul (haul.ts), for `owner`. */
      readonly type: "bank";
      readonly tick: number;
      readonly actor: number;
      readonly owner: number;
      readonly kind: CarriedKind;
      readonly count: number;
    }
  | {
      /**
       * An item was scrapped for salvage: by `!scrap` (`hand`), or as the
       * lowest of a full stash and the item coming in (`full`).
       */
      readonly type: "scrap";
      readonly tick: number;
      readonly actor: number;
      readonly item: Item;
      readonly salvage: number;
      readonly by: "full" | "hand";
    }
  | {
      /**
       * `!stash` or `!stash n` asked for the stash card: the stash's rows in
       * slot order, the kits and the rack, and the slot asked for or null.
       */
      readonly type: "stash";
      readonly tick: number;
      readonly actor: number;
      readonly slot: number | null;
      readonly stash: readonly ({ readonly item: Item; readonly locked: boolean } | null)[];
      readonly kits: Readonly<Record<Element, Kit>>;
      readonly rack: readonly Item[];
    };

/**
 * Advances the world by one tick, and returns what happened in it. This is the
 * only way the world changes.
 */
export function step(world: World, inputs: readonly Input[] = []): WorldEvent[] {
  const events: WorldEvent[] = [];
  let emptyPool = false;
  for (const input of inputs) {
    if (applyInput(world, input, events)) emptyPool = true;
  }
  world.tick++;
  runCycle(world, events, emptyPool);
  runRetreat(world);
  runFront(world);
  runPlate(world, events);
  regrowNodes(world, events);
  fadeDrops(world);
  landAttacks(world, events);
  runRescues(world, events);
  const hadRaid = world.raid !== null;
  runRaid(world, events);
  if (!hadRaid && world.raid) {
    for (const actor of world.actors) if (actor.windup > 0) reaim(world, actor);
  }
  if (world.raid && !world.plate) bankDeckDrops(world, events);
  // Nobody joins or leaves the world while the actors update, and only a step
  // moves one, so one grid of who stands where serves the whole pass.
  holdGrid(world);
  try {
    for (const actor of world.actors) updateActor(world, actor, events);
  } finally {
    releaseGrid(world);
  }
  // Give each share at its recipient's final footing and leave it on the ground for this tick.
  for (const event of events)
    if (event.type === "chest")
      shareLoot(world, event, event.level, 0, events, { chest: event.chest });
  return events;
}

/** What a citizen's worn items put into its hits and in the way of hits on it. */
interface Gear {
  readonly weapon: Item | null;
  readonly coat: Item | null;
  readonly charm: Item | null;
  readonly lines: readonly Modifier[];
  readonly defence: Defender;
}
const NO_LINES: readonly Modifier[] = [];
const UNARMOURED: Defender = { armour: 0 };
const BARE: Gear = {
  weapon: null,
  coat: null,
  charm: null,
  lines: NO_LINES,
  defence: UNARMOURED,
};
/**
 * Each citizen's gear, worked out again only when one of its worn items is
 * swapped. Items are frozen where they are made (`made` in items.ts), so a
 * worn item that is the same object as last time puts in the same lines.
 * Nothing here is saved: a
 * resumed world works each citizen's out on its first blow.
 */
const gearCache = new WeakMap<Actor, Gear>();

/** The lines and defence `actor`'s worn items give it; a monster wears nothing. */
export function gearOf(actor: Actor): Gear {
  if (actor.kind !== ADVENTURER) return BARE;
  const { weapon, coat, charm } = actor.equipped;
  const held = gearCache.get(actor);
  if (held && held.weapon === weapon && held.coat === coat && held.charm === charm) return held;
  const worn = [weapon, coat, charm].filter((item): item is Item => item !== null);
  const gear: Gear =
    worn.length === 0
      ? BARE
      : { weapon, coat, charm, lines: gearModifiers(worn), defence: gearDefence(worn) };
  gearCache.set(actor, gear);
  return gear;
}
/** What a shocked target takes from every hit. */
const SHOCKED: Modifier = { kind: "more", pct: SHOCK_MORE };
/** A blow that does nothing: one on a laid monster from outside its pocket. */
const NO_HIT: Hit = Object.freeze({
  parts: [0, 0, 0, 0] as const,
  amount: 0,
  crit: false,
  type: "physical",
});

/** Adds `amount` to what `by` has taken off `monster`, keeping `dealt` in id order. */
function addDealt(monster: Actor, by: number, amount: number): void {
  if (amount <= 0) return;
  const { dealt } = monster;
  let i = 0;
  while (i < dealt.length && (dealt[i] as [number, number])[0] < by) i++;
  const here = dealt[i];
  if (here && here[0] === by) here[1] = Math.min(MOST_DAMAGE, here[1] + amount);
  else dealt.splice(i, 0, [by, amount]);
}

/**
 * Gives out the experience of a monster's kill (docs/plan.md, section 2.3),
 * in hundredths of a point: `weight * (40 + M) / 40` times 100, and for a
 * laid monster that times its pack's pay, rounded down, split among the
 * citizens who damaged it by the damage each did (`splitByDamage`). A laid
 * monster ten or more levels under a citizen gives that citizen a quarter
 * of its part, rounded down, but a den's elite always pays (docs/slice.md,
 * sections 1 and 3.2). Each part is added to the citizen's `xpRest`, and
 * every whole hundred of that is a point gained in Melee and again in
 * Hitpoints. A citizen no longer in the world has no part.
 */
export function killShares(
  world: World,
  monster: Actor,
  byId: ReadonlyMap<number, Actor>,
  events: WorldEvent[],
): void {
  const sharers = monster.dealt.filter(([id]) => byId.get(id)?.kind === ADVENTURER);
  if (sharers.length === 0) return;
  const pack = packOf(world, monster);
  const base = 100 * killXp(RANKS[rankOf(world, monster)].weight, levelOf(world, monster));
  const total = pack ? Math.floor((base * pack.pay) / pack.per) : base;
  const parts = splitByDamage(total, sharers);
  sharers.forEach(([id], i) => {
    const citizen = byId.get(id) as Actor;
    // A citizen the siege has paid its share's weight takes nothing more from it.
    if (monster.siege && !siegePays(world, citizen)) return;
    const part = parts[i] as number;
    const under = pack !== undefined && pack.kind !== ELITE && pack.level + 10 <= armsOf(citizen);
    const hundredths = under ? Math.floor(part / 4) : part;
    if (hundredths === 0) return;
    const held = citizen.xpRest + hundredths;
    const xp = Math.floor(held / 100);
    citizen.xpRest = held % 100;
    events.push({
      type: "experience",
      tick: world.tick,
      actor: id,
      monster: monster.id,
      xp,
      hundredths,
    });
    if (xp === 0) return;
    for (const skill of ["melee", "hitpoints"] as const) {
      const level = gainXp(citizen.xp, skill, xp);
      if (level > 0) events.push({ type: "level", tick: world.tick, actor: id, skill, level });
    }
  });
}

/**
 * What an actor swings with. An adventurer's blow is the base blow of its
 * Arms, with its weapon family's share of the hit. A monster's is its kind's
 * damage, half of it as the element of the landing it stands on.
 */
export function swingerOf(world: World, actor: Actor, kind: Kind): Attacker {
  if (actor.weapon === "") {
    const element = elementAt(world, actor.x, actor.y);
    return element === undefined
      ? { blow: kind.damage, family: FULL }
      : { blow: kind.damage, family: FULL, element };
  }
  return { blow: blow(armsOf(actor)), family: FAMILY_HIT[actor.weapon] };
}

/**
 * What a hit meets on `target`. A citizen meets its coat's armour and the
 * resist lines it wears (`gearOf`). A brute or an elite has armour of four
 * times its level, and a monster resists the element of the landing it
 * stands on by 40%.
 */
export function defenderOf(world: World, target: Actor): Defender {
  if (target.kind === ADVENTURER) return gearOf(target).defence;
  const armour = monsterArmour(rankOf(world, target), levelOf(world, target));
  const element = elementAt(world, target.x, target.y);
  return element === undefined ? { armour } : { armour, resist: { [element]: LANDING_RESIST } };
}

/** How long a status lasts on `actor`. */
const statusTicks = (world: World, actor: Actor): number =>
  statusTicksFor(actor.kind === ADVENTURER, rankOf(world, actor));

/** Who `takeHit` is told it sets statuses on. */
function takerOf(world: World, actor: Actor): Taker {
  const citizen = actor.kind === ADVENTURER;
  return {
    citizen,
    life: kindOf(world, actor).hp,
    level: citizen ? 1 : levelOf(world, actor),
    ticks: statusTicks(world, actor),
  };
}

/**
 * The living monster other than `from` that `fits`, nearest it within `reach`
 * steps (as a king moves); of those as near, the first in update order.
 */
function nearestOther(
  world: World,
  from: Actor,
  reach: number,
  fits: (other: Actor) => boolean,
): Actor | undefined {
  let best: Actor | undefined;
  let bestSteps = reach + 1;
  for (const other of world.actors) {
    if (other === from || other.hp <= 0 || other.kind === ADVENTURER || !fits(other)) continue;
    const steps = Math.max(Math.abs(other.x - from.x), Math.abs(other.y - from.y));
    if (steps < bestSteps) {
      best = other;
      bestSteps = steps;
    }
  }
  return best;
}

/**
 * One hit by `attacker` on `target`, worked out by `hit`, and what a citizen's
 * hit took added to the monster's `dealt`; `struck` records who struck the
 * target last. A target still
 * standing takes the hit's statuses: a stagger starts its wind-up again. A hit
 * on a shocked target takes 20% more, and on a shocked monster arcs to the
 * nearest other monster within 3 tiles for 30% of its lightning part, the
 * hit that downs it too. An arc is a hit that leaves no status and does not
 * arc again; `arcFrom` is the id of the shocked monster it came from, and its
 * event carries it. Returns the hit. `lines` are the attacker's: what its
 * worn items put in, unless the caller passes others. An arrow takes its
 * shooter's lines when it lands, not when it was loosed, which is the same
 * while nobody swaps gear during a landing.
 */
export function strike(
  world: World,
  attacker: Actor,
  target: Actor,
  swinger: Attacker,
  crit: boolean,
  events: WorldEvent[],
  struck: Map<number, number>,
  lines: readonly Modifier[] = gearOf(attacker).lines,
  arcFrom = 0,
): Hit {
  // A citizen's blow on a laid monster from outside its pocket does nothing at
  // all, and nor does any blow across the edge of the shield's bubble.
  if (
    (target.safeUntil ?? 0) > world.tick ||
    !blowCounts(world, attacker, target) ||
    acrossBubble(world, attacker, target)
  ) {
    events.push({ type: "miss", tick: world.tick, actor: attacker.id, x: target.x, y: target.y });
    return NO_HIT;
  }
  const shocked = target.status.shock > 0;
  const result = hit(
    swinger,
    defenderOf(world, target),
    shocked ? [...lines, SHOCKED] : lines,
    crit,
  );
  const { amount, type } = result;
  // A kill's experience is split by the hitpoints blows actually took, not what they would have.
  if (attacker.kind === ADVENTURER && target.kind !== ADVENTURER)
    addDealt(target, attacker.id, Math.min(amount, target.hp));
  target.hp -= amount;
  struck.set(target.id, attacker.id);
  struckBy(world, target, attacker);
  events.push({
    type: "hit",
    tick: world.tick,
    actor: attacker.id,
    target: target.id,
    damage: amount,
    crit,
    damageType: type,
    hp: target.hp,
    ...(arcFrom === 0 ? {} : { arcFrom }),
  });
  if (arcFrom !== 0) return result;
  // One downed takes no status, but a shocked monster's last hit still arcs.
  if (target.hp > 0) {
    const took = takeHit(target.status, result.parts, takerOf(world, target), attacker.id);
    // Broken off, the wind-up starts again from the beginning.
    if (took.stagger && target.windup > 0) target.windup = blowTimesOf(world, target).windup;
    for (const status of STATUS_NAMES)
      if (took[status])
        events.push({
          type: "status",
          tick: world.tick,
          actor: target.id,
          by: attacker.id,
          status,
        });
  }
  const lightning = result.parts[3];
  if (!shocked || target.kind === ADVENTURER || lightning === 0) return result;
  const share = (lightning * ARC_SHARE - ((lightning * ARC_SHARE) % FULL)) / FULL;
  const next = share > 0 && nearestOther(world, target, ARC_REACH, (o) => enemies(o, attacker));
  if (next) {
    const added: Modifier = { kind: "added", type: "lightning", amount: share };
    const swinger = { blow: 0, family: FULL };
    strike(world, attacker, next, swinger, false, events, struck, [added], target.id);
  }
  return result;
}

/** The statuses a hit can leave, as its events name them. */
const STATUS_NAMES = ["stagger", "burn", "chill", "freeze", "shock"] as const;
export type StatusName = (typeof STATUS_NAMES)[number];

/**
 * Counts every actor's statuses down a tick. A burn that has burnt a whole
 * second does its damage, which can down a body, and is its setter's blow; at
 * its first second a burn set by a hit jumps, at half strength, to the
 * nearest monster within a tile that is not burning, and that burn does not
 * jump. The jumps are set once every count is down, so a burn is never
 * counted on the tick it is set.
 */
function passStatuses(world: World, events: WorldEvent[], struck: Map<number, number>): void {
  const jumps: { from: Actor; strength: number; by: number }[] = [];
  for (const actor of world.actors) {
    if (actor.hp <= 0) continue;
    const { burnBy: by, burnDamage } = actor.status;
    const { burnt, jump } = passTick(actor.status);
    if (burnt > 0) {
      // A burn on a monster was set by a citizen's hit, or jumped from one that was. One whose
      // setter is no citizen in the world, as after `adopt` removed it, is counted for nobody.
      if (actor.kind !== ADVENTURER && gridOf(world).byId.get(by)?.kind === ADVENTURER)
        addDealt(actor, by, Math.min(burnt, actor.hp));
      actor.hp -= burnt;
      struck.set(actor.id, by);
      events.push({
        type: "burn",
        tick: world.tick,
        actor: actor.id,
        by,
        damage: burnt,
        hp: actor.hp,
      });
    }
    const strength = (burnDamage - (burnDamage % 2)) / 2;
    if (jump && strength > 0 && actor.kind !== ADVENTURER)
      jumps.push({ from: actor, strength, by });
  }
  for (const { from, strength, by } of jumps) {
    const next = nearestOther(world, from, BURN_JUMP_REACH, (o) => o.status.burn === 0);
    if (!next) continue;
    setBurn(next.status, strength, by, 0, statusTicks(world, next));
    events.push({ type: "status", tick: world.tick, actor: next.id, by, status: "burn" });
  }
}

/**
 * Whether a body knocked from where it stands one tile by (mx, my) can go
 * there: ground on a floor it can be pushed to (never off the deck's edge),
 * with nobody on it who blocks it, and for a
 * diagonal, no wall on either side of the corner it passes.
 */
function knockable(world: World, body: Actor, mx: number, my: number): boolean {
  const { atlas } = world;
  const x = body.x + mx;
  const y = body.y + my;
  if (!walkable(atlas, x, y) || !floorsJoin(atlas, body.x, body.y, x, y)) return false;
  if (terrainOf(atlas, x, y) === "ramp" && cannotBoard(world, body)) return false;
  // A laid monster is never pushed out of its pocket.
  if (!mayStand(world, body, x, y)) return false;
  if (mx !== 0 && my !== 0 && !(walkable(atlas, x, body.y) && walkable(atlas, body.x, y)))
    return false;
  // A citizen off the horde's black is not knocked onto it: the edge of the
  // black stops it as a wall does.
  if (body.kind === ADVENTURER && blackAt(world, x, y) && !blackAt(world, body.x, body.y))
    return false;
  return blockerAt(world, x, y, body) === undefined;
}

/**
 * Pushes `body` `quarters` quarter tiles in direction `aim`, on top of what
 * earlier pushes left. Each whole tile moves it a tile, until a tile it
 * cannot be knocked onto stops it; the rest of the push is then lost. Returns
 * whether it moved. One that moves stops walking where it lands. A frozen
 * body stands stock still and is not pushed at all.
 */
function knock(
  world: World,
  body: Actor,
  aim: number,
  quarters: number,
  by: number,
  events: WorldEvent[],
): boolean {
  if (quarters <= 0 || body.hp <= 0 || body.status.freeze > 0) return false;
  const [sx, sy] = DIRECTIONS[aim] as readonly [number, number];
  let kx = body.knockX + sx * quarters;
  let ky = body.knockY + sy * quarters;
  const fromX = body.x;
  const fromY = body.y;
  const whole = (n: number): number =>
    n >= QUARTERS_PER_TILE ? 1 : n <= -QUARTERS_PER_TILE ? -1 : 0;
  let stopped = false;
  for (;;) {
    const mx = whole(kx);
    const my = whole(ky);
    if (mx === 0 && my === 0) break;
    if (
      quarters >= QUARTERS_PER_TILE &&
      isBoarder(body) &&
      body.kind !== "elite" &&
      !walkable(world.atlas, body.x + mx, body.y + my)
    ) {
      body.hp = 0;
      kx = 0;
      ky = 0;
      break;
    }
    if (!knockable(world, body, mx, my)) {
      kx = 0;
      ky = 0;
      stopped = true;
      break;
    }
    putAt(world, body, body.x + mx, body.y + my);
    kx -= mx * QUARTERS_PER_TILE;
    ky -= my * QUARTERS_PER_TILE;
  }
  body.knockX = kx;
  body.knockY = ky;
  const moved = body.x !== fromX || body.y !== fromY;
  if (moved) {
    body.moveTicksLeft = 0;
    setPath(world, body, []);
    body.blocked = 0;
  }
  events.push({
    type: "knock",
    tick: world.tick,
    actor: body.id,
    by,
    fromX,
    fromY,
    x: body.x,
    y: body.y,
    stopped,
  });
  return moved;
}

/**
 * Moves the marks of `body`'s blow to where it now stands, facing the same
 * way, and returns them. A body knocked back in its wind-up takes its blow
 * with it; aimed at a wall, the blow lands on nothing.
 */
function reaim(world: World, body: Actor): Mark[] {
  dropMarks(world, body.id);
  const marks = blowTiles(world, body, body.aim).map((tile) => ({ ...tile, by: body.id }));
  for (const mark of marks) addMark(world, mark);
  return marks;
}

/**
 * Flies every arrow on a tile: into the first enemy of its shooter on that
 * tile, which it hits and stops in, or on, or out at a wall, at the ground's
 * edge or at the end of its range.
 */
function flyArrows(
  world: World,
  events: WorldEvent[],
  struck: Map<number, number>,
  push: (body: Actor, aim: number, quarters: number, by: number) => void,
): void {
  if (world.arrows.length === 0) return;
  const { atlas } = world;
  const grid = gridOf(world);
  const flying: Arrow[] = [];
  for (const arrow of world.arrows) {
    const [sx, sy] = DIRECTIONS[arrow.aim] as readonly [number, number];
    const x = arrow.x + sx;
    const y = arrow.y + sy;
    // Adventurers never leave the world, so the shooter is still in it.
    const shooter = grid.byId.get(arrow.by) as Actor;
    const inWay = (a: Actor): boolean => a.hp > 0 && enemies(a, shooter) && !mending(a);
    // An enemy that came onto the arrow's own tile since it got there is in its way too.
    const met = firstAt(grid, arrow.x, arrow.y, inWay);
    if (!met && !walkable(atlas, x, y)) {
      events.push({ type: "miss", tick: world.tick, actor: arrow.by, x: arrow.x, y: arrow.y });
      continue;
    }
    const target = met ?? firstAt(grid, x, y, inWay);
    if (target) {
      const swinger = { blow: arrow.blow, family: FAMILY_HIT.bow };
      const { parts } = strike(world, shooter, target, swinger, arrow.crit, events, struck);
      // Knockback is physical: a hit with no physical part pushes nobody.
      if (parts[0] > 0) push(target, arrow.aim, WEAPONS.bow.knockback, shooter.id);
      continue;
    }
    if (arrow.left <= 1) {
      events.push({ type: "miss", tick: world.tick, actor: arrow.by, x, y });
      continue;
    }
    flying.push({ ...arrow, x, y, left: arrow.left - 1 });
  }
  world.arrows = flying;
}

/**
 * Counts the statuses down and burns, flies the arrows, counts every wind-up
 * down but a frozen one, lands the blows that are due, and takes out whoever
 * has no hitpoints left. A frozen monster that goes down shatters and chills
 * every monster standing within 2 tiles.
 */
function landAttacks(world: World, events: WorldEvent[]): void {
  // Who struck each target last, which is who downs it.
  const struck = new Map<number, number>();
  // Each attacker's marks, in the order they were made.
  const marksBy = new Map<number, Mark[]>();
  for (const mark of world.marks) {
    const own = marksBy.get(mark.by);
    if (own) own.push(mark);
    else marksBy.set(mark.by, [mark]);
  }
  const push = (body: Actor, aim: number, quarters: number, by: number): void => {
    if (knock(world, body, aim, quarters, by, events) && body.windup > 0)
      marksBy.set(body.id, reaim(world, body));
  };
  const swung = new Set<number>();
  const pushes: { target: Actor; aim: number; quarters: number; by: number }[] = [];
  // Bodies are knocked back while blows land, so the grid is kept in step with them.
  holdGrid(world);
  try {
    passStatuses(world, events, struck);
    flyArrows(world, events, struck, push);
    const grid = gridOf(world);
    for (const attacker of world.actors) {
      if (attacker.windup === 0 || attacker.status.freeze > 0) continue;
      attacker.windup--;
      // Someone struck down earlier this tick does not get its own blow in.
      if (attacker.windup > 0 || attacker.hp <= 0) continue;
      const kind = kindOf(world, attacker);
      attacker.recover = blowTimesOf(world, attacker).recovery;
      swung.add(attacker.id);
      const citizen = attacker.kind === ADVENTURER;
      const swinger = swingerOf(world, attacker, kind);
      // One roll a swing, however many it lands on; monsters do not crit.
      const crit = citizen && rollCrit(world.rng, gearOf(attacker).lines);
      if (attacker.weapon === "bow") {
        // The arrow sets off from the bow and flies from the next tick on.
        const { id: by, x, y, aim } = attacker;
        world.arrows.push({ by, x, y, aim, left: ARROW_RANGE, blow: swinger.blow, crit });
        events.push({ type: "shoot", tick: world.tick, actor: by, x, y, aim });
        continue;
      }
      // Every enemy on the blow's tiles is hit before anyone is knocked back,
      // so nobody is hit twice by one blow. Adventurers can share a tile, so
      // a blow lands on every enemy standing there. One mending at camp after
      // a down is passed by.
      const targets: Actor[] = [];
      for (const mark of marksBy.get(attacker.id) ?? []) {
        const here = allAt(
          grid,
          mark.x,
          mark.y,
          (a) => a.hp > 0 && enemies(a, attacker) && !mending(a),
        );
        if (here.length === 0)
          events.push({ type: "miss", tick: world.tick, actor: attacker.id, x: mark.x, y: mark.y });
        targets.push(...here);
      }
      // Knockback is physical: one hit with no physical part is not pushed.
      // One an arc from this blow has downed already is passed by.
      const pushed = targets.filter(
        (target) =>
          target.hp > 0 &&
          strike(world, attacker, target, swinger, crit, events, struck).parts[0] > 0,
      );
      // The farthest along the blow is pushed first, so one in front is not
      // stopped by the one behind it a moment before that one moves. Bodies
      // as far along keep the order they were hit in.
      const quarters = attacker.weapon === "" ? 0 : WEAPONS[attacker.weapon].knockback;
      const [ax, ay] = DIRECTIONS[attacker.aim] as readonly [number, number];
      const along = (t: Actor): number => (t.x - attacker.x) * ax + (t.y - attacker.y) * ay;
      const order = pushed.map((target, i) => ({ target, i, far: along(target) }));
      order.sort((p, q) => q.far - p.far || p.i - q.i);
      for (const { target } of order)
        pushes.push({ target, aim: attacker.aim, quarters, by: attacker.id });
    }
    // Blows that land in one tick all land where their targets stood, and
    // the knockbacks follow in the order the blows were struck. Pushed one
    // by one, a body knocked by a blow earlier in the actor list slid out
    // from under every later blow of the same tick, and with several blades
    // on one monster the same citizen missed it on every swing.
    for (const p of pushes) push(p.target, p.aim, p.quarters, p.by);
  } finally {
    releaseGrid(world);
  }
  if (swung.size > 0) world.marks = world.marks.filter((mark) => !swung.has(mark.by));
  const out = world.actors.filter((actor) => actor.hp <= 0 && !actor.down);
  if (out.length === 0) return;
  const byId = new Map(world.actors.map((actor) => [actor.id, actor]));
  // A kill's drops and experience go to those who damaged it, while its pack is still on the
  // plate. The drops come first, so both rules see the Arms the citizen had before the kill.
  for (const actor of out) {
    if (actor.kind === ADVENTURER) continue;
    dropLoot(world, actor, byId, events);
    killShares(world, actor, byId, events);
    // The siege pays a citizen up to its share's weight a landing (`siegePays`): the kill counts to its killer.
    const killer = actor.siege ? byId.get(struck.get(actor.id) ?? 0) : undefined;
    if (killer?.kind === ADVENTURER) paySiege(world, killer, actor);
    if (isBoarder(actor)) raidKill(world, actor, struck.get(actor.id) ?? 0);
    if (world.plate) world.plate.kills++;
  }
  // A kill brings a drink back to a flask that is missing one, every KILLS_PER_DRINK kills.
  for (const actor of out) {
    const killer = byId.get(struck.get(actor.id) ?? 0);
    if (actor.kind === ADVENTURER || killer?.kind !== ADVENTURER) continue;
    if (actor.siege) landingRecord(killer).kills++;
    if (killer.flask >= FLASK_DRINKS) continue;
    killer.kills++;
    if (killer.kills < KILLS_PER_DRINK) continue;
    killer.kills = 0;
    killer.flask++;
    events.push({ type: "refill", tick: world.tick, actor: killer.id, flask: killer.flask });
  }
  const gone = new Set(out.map((actor) => actor.id));
  world.marks = world.marks.filter((mark) => !gone.has(mark.by));
  world.actors = world.actors.filter((actor) => actor.hp > 0 || actor.kind === ADVENTURER);
  for (const actor of out) {
    if (actor.kind === ADVENTURER || actor.status.freeze === 0) continue;
    events.push({ type: "shatter", tick: world.tick, actor: actor.id, x: actor.x, y: actor.y });
    // Citizens are passed over, so a kill never slows the one who made it.
    for (const other of world.actors) {
      const steps = Math.max(Math.abs(other.x - actor.x), Math.abs(other.y - actor.y));
      if (other.kind === ADVENTURER || other.hp <= 0 || steps > SHATTER_REACH) continue;
      other.status.chill = statusTicks(world, other);
      events.push({
        type: "status",
        tick: world.tick,
        actor: other.id,
        by: actor.id,
        status: "chill",
      });
    }
  }
  for (const actor of out) {
    events.push({
      type: "down",
      tick: world.tick,
      actor: actor.id,
      name: actor.name,
      kind: actor.kind,
      by: struck.get(actor.id) ?? 0,
      x: actor.x,
      y: actor.y,
      level: actor.level,
      pack: actor.pack,
    });
    if (actor.kind !== ADVENTURER) continue;
    // Downed mid-step onto a tile PER_TILE others stand still on, it falls
    // back on the tile it was leaving if there is room there, so it does not
    // lie a third on a full tile while it mends. A monster may have stepped
    // onto that tile as it left, and then there is no room.
    const back =
      actor.moveTicksLeft > 0 &&
      full(world, actor, actor.x, actor.y) &&
      !full(world, actor, actor.fromX, actor.fromY) &&
      !blockerAt(world, actor.fromX, actor.fromY, actor) &&
      aboard(world.atlas, actor.fromX, actor.fromY) === aboard(world.atlas, actor.x, actor.y);
    putAt(world, actor, back ? actor.fromX : actor.x, back ? actor.fromY : actor.y);
    actor.moveTicksLeft = 0;
    // With no room on either tile, one that mends aboard walks to the
    // nearest tile with room, as `settle` would send it, and does not lie a
    // third while it waits for its next turn to decide.
    const walksOff =
      world.cycle !== null &&
      aboard(world.atlas, actor.x, actor.y) &&
      full(world, actor, actor.x, actor.y);
    setPath(world, actor, walksOff ? wayToRoom(world, actor) : []);
    actor.blocked = 0;
    actor.windup = 0;
    actor.recover = 0;
    actor.knockX = 0;
    actor.knockY = 0;
    actor.work = null;
    delete actor.aid;
    delete actor.safeUntil;
    // No rule is in charge while it mends; see `mending`.
    actor.rule = -1;
    actor.fault = 0;
    actor.deaths = Math.min(MAX_DEATHS, actor.deaths + 1);
    const { cycle, tick } = world;
    if (cycle && landed(cycle, tick) && !aboard(world.atlas, actor.x, actor.y)) {
      actor.down = { at: tick, beforeBreak: cycle.broke === 0 };
      actor.hp = 0;
      actor.wait = 0;
      actor.status = noStatus();
      continue;
    }
    if ((cycle && landed(cycle, tick)) || world.raid?.end === 0) {
      getUp(world, actor);
      actor.wait = 100;
    } else {
      if (!cycle) {
        const bed = bedFor(world, actor);
        putAt(world, actor, bed.x, bed.y);
      }
      actor.hp = kindOf(world, actor).hp;
      actor.wait = DOWN_TICKS;
    }
    // Aboard, a flask fills again.
    actor.flask = FLASK_DRINKS;
    actor.kills = 0;
    actor.status = noStatus();
  }
}

/** Aid completes before the winch is called. A line underway takes its citizen all the way up. */
function runRescues(world: World, events: WorldEvent[]): void {
  const { cycle, tick } = world;
  if (!cycle) return;
  const tended = new Set<number>();
  const byId = world.actors.some((actor) => actor.aid) ? gridOf(world).byId : undefined;
  for (const actor of world.actors) {
    if (actor.safeUntil !== undefined && actor.safeUntil <= tick) delete actor.safeUntil;
    if (actor.strippedAt !== undefined && actor.heard >= actor.strippedAt) delete actor.strippedAt;
    if (actor.winch?.loss !== undefined && tick >= actor.winch.at + LIFT_TALLY) delete actor.winch;
    if (!actor.aid) continue;
    const body = byId?.get(actor.aid.target);
    if (!body || !aiding(world, actor, body)) {
      delete actor.aid;
      continue;
    }
    if (tick < actor.aid.at + AID_TICKS) {
      tended.add(body.id);
      continue;
    }
    getUp(world, body);
    body.safeUntil = tick + AID_GRACE;
    delete actor.aid;
    landingRecord(actor).revived++;
    events.push({ type: "revive", tick, actor: actor.id, target: body.id });
  }
  for (const actor of world.actors) {
    const down = actor.down;
    if (!down?.beforeBreak || tended.has(actor.id)) continue;
    if (actor.winch) {
      if (onLine(actor.winch, tick)) continue;
      const bed = bedFor(world, actor);
      putAt(world, actor, bed.x, bed.y);
      delete actor.winch;
      actor.hp = kindOf(world, actor).hp;
      delete actor.down;
      actor.wait = WINCH_REST;
      actor.flask = FLASK_DRINKS;
      actor.kills = 0;
      continue;
    }
    const noWinch = cycle.noWinch || actor.equipped.charm?.unique === "last_call";
    if (tick < down.at + (noWinch ? SELF_UP : WINCH_WAIT)) continue;
    if (!blackAt(world, actor.x, actor.y)) leaveBundle(world, actor);
    else actor.haul = [];
    if (noWinch) getUp(world, actor);
    else {
      actor.winch = winchFrom(world, actor);
      events.push({ type: "rescue", tick, actor: actor.id });
    }
  }
}

/**
 * The walkable tile nearest `from`, by walking, that nobody but `self` stands
 * on or is walking to, or null if there is none. Among tiles as near as each
 * other, `self`'s own tile comes first, so someone already as close as they can
 * get stays put. If every reachable tile is taken that way, the nearest one
 * nobody else stands on will do, as someone walking there may yet stop short.
 */
export function freeTileNear(world: World, from: Point, self?: Actor): Point | null {
  const { atlas } = world;
  if (!walkable(atlas, from.x, from.y)) return null;
  const standing = new Set<number>();
  const making = new Set<number>();
  for (const other of world.actors) {
    if (other === self) continue;
    standing.add(tileAt(atlas, other.x, other.y));
    const end = other.path[other.path.length - 1];
    if (end) making.add(tileAt(atlas, end.x, end.y));
  }
  return (
    nearestUntaken(world, from, self, (i) => standing.has(i) || making.has(i)) ??
    nearestUntaken(world, from, self, (i) => standing.has(i))
  );
}

function nearestUntaken(
  world: World,
  from: Point,
  self: Actor | undefined,
  taken: (index: number) => boolean,
): Point | null {
  const { atlas } = world;
  const seen = new Set<number>([tileAt(atlas, from.x, from.y)]);
  let ring: Point[] = [{ x: from.x, y: from.y }];
  while (ring.length > 0) {
    let found: Point | null = null;
    for (const at of ring) {
      if (taken(tileAt(atlas, at.x, at.y))) continue;
      if (self && self.x === at.x && self.y === at.y) return at;
      if (!found) found = at;
    }
    if (found) return found;
    const next: Point[] = [];
    for (const at of ring) {
      for (const [dx, dy] of NEIGHBOURS) {
        const x = at.x + dx;
        const y = at.y + dy;
        if (!linked(atlas, at.x, at.y, x, y) || seen.has(tileAt(atlas, x, y))) continue;
        seen.add(tileAt(atlas, x, y));
        next.push({ x, y });
      }
    }
    ring = next;
  }
  return null;
}

/** The inputs that come from a chatter's own messages, besides `join`. */
const HEARD_FROM = new Set<string>([
  "heard",
  "go",
  "free",
  "param",
  "run",
  "me",
  "stash",
  "wear",
  "lock",
  "scrap",
  "bench",
  "say",
] satisfies ChatInput["type"][]);

function applyInput(world: World, input: Input, events: WorldEvent[]): true | undefined {
  // An input that cannot be honoured is dropped; it never throws and never half-applies.
  // Inputs come from outside the simulation, so nothing about their shape is assumed.
  const raw: unknown = input;
  if (typeof raw !== "object" || raw === null) return;
  let fields: Record<string, unknown>;
  try {
    // Read every field once, before anything changes, so a property that throws changes nothing.
    const {
      type,
      name,
      x,
      y,
      program,
      kind,
      weapon,
      account,
      role,
      words,
      value,
      siege,
      slot,
      on,
    } = raw as Record<string, unknown>;
    fields = {
      type,
      name,
      x,
      y,
      program,
      kind,
      weapon,
      account,
      role,
      words,
      value,
      siege,
      slot,
      on,
    };
  } catch {
    return;
  }
  const { type, name } = fields;
  if (type === "break") return true;
  if (type === "join") {
    join(world, fields.account, name, fields.role);
    return;
  }
  // Accepted orders and !me also call attention to their citizen in the viewer.
  if (typeof type === "string" && HEARD_FROM.has(type)) {
    const actor = applyOrder(world, fields, events);
    if (actor !== undefined) events.push({ type: "call", tick: world.tick, actor });
    return;
  }
  if (type !== "spawn") return;
  if (typeof name !== "string" || name.length < 1 || name.length > MAX_NAME_LENGTH) return;
  if (!isInt32(fields.x) || !isInt32(fields.y)) return;
  // `| 0` turns a negative zero into zero, so the stored position is what a snapshot would hold.
  const x = fields.x | 0;
  const y = fields.y | 0;
  if (!walkable(world.atlas, x, y) || actorAt(world, x, y)) return;
  const { program } = fields;
  if (typeof program !== "string" || !Object.hasOwn(world.programs, program)) return;
  // Ids stay within 32 bits, so a world that has handed out every one takes no more actors.
  if (world.nextActorId >= MAX_ACTOR_ID) return;
  const kind = fields.kind ?? ADVENTURER;
  if (typeof kind !== "string") return;
  const weapon = fields.weapon ?? "blade";
  if (!FAMILIES.includes(weapon as Family) || (kind !== ADVENTURER && fields.weapon !== undefined))
    return;
  if (kind !== ADVENTURER) {
    if (!Object.hasOwn(world.kinds, kind) || !monsterGround(world.atlas, x, y)) return;
  }
  if (
    fields.siege !== undefined &&
    (fields.siege !== true ||
      kind === ADVENTURER ||
      !world.cycle ||
      world.tick + 1 < siegeAt(world.cycle) ||
      world.cycle.broke > 0)
  )
    return;
  addActor(world, name, x, y, program, kind, weapon as Family);
  if (fields.siege) (world.actors[world.actors.length - 1] as Actor).siege = true;
}

/**
 * Where a newcomer comes up and where a downed citizen is carried: on a city,
 * the deck's hatches and its hold; on a world of one map, its `camp` place if
 * it has one, else its first walkable tile.
 */
export function homeOf(world: World): Point {
  const { atlas } = world;
  const named = atlas.places.find((p) => p.name === (world.cycle ? "hold" : "camp"));
  if (named) return named;
  const first = atlas.open.indexOf(true);
  return { x: atlas.left + (first % atlas.width), y: atlas.top + Math.floor(first / atlas.width) };
}

/**
 * The deck tile nearest `from` by walking over the deck with room for one
 * more citizen (PER_TILE to a tile), or null if every one is full. A citizen
 * walking somewhere counts where its walk ends, as `wayTo` counts it, so a
 * newcomer does not take the room it is headed for. `self` is not counted.
 */
function berthNear(world: World, from: Point, self?: Actor): Point | null {
  const way = berthWay(world, from, self);
  return way === null ? null : (way[way.length - 1] ?? { x: from.x, y: from.y });
}

/**
 * The walk from `from` to the tile `berthNear` gives, without `from` itself:
 * [] when `from` is that tile, null when there is none.
 */
function berthWay(world: World, from: Point, self?: Actor): Point[] | null {
  const { atlas } = world;
  if (!aboard(atlas, from.x, from.y)) return null;
  const count = new Map<number, number>();
  for (const other of world.actors) {
    if (other === self) continue;
    const at = (other.kind === ADVENTURER && other.path[other.path.length - 1]) || other;
    const tile = tileAt(atlas, at.x, at.y);
    count.set(tile, (count.get(tile) ?? 0) + (other.kind === ADVENTURER ? 1 : PER_TILE));
  }
  const start = tileAt(atlas, from.x, from.y);
  const cameFrom = new Map<number, number>([[start, -1]]);
  const queue: Point[] = [{ x: from.x, y: from.y }];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head] as Point;
    const tile = tileAt(atlas, at.x, at.y);
    const deck = terrainOf(atlas, at.x, at.y) !== "ramp";
    if (deck && (count.get(tile) ?? 0) < PER_TILE) {
      const way: Point[] = [];
      for (let t = tile; t !== start; t = cameFrom.get(t) as number) way.push(pointOf(atlas, t));
      return way.reverse();
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = at.x + dx;
      const y = at.y + dy;
      const next = tileAt(atlas, x, y);
      if (cameFrom.has(next) || !linked(atlas, at.x, at.y, x, y) || !aboard(atlas, x, y)) continue;
      cameFrom.set(next, tile);
      queue.push({ x, y });
    }
  }
  return null;
}

/** Where a downed citizen rests: a berth by the hold on a city, the free tile nearest home on one map. */
function bedFor(world: World, actor: Actor): Point {
  const home = homeOf(world);
  if (world.cycle) return berthNear(world, home, actor) ?? home;
  return freeTileNear(world, home, actor) ?? actor;
}

/** How many citizens the world has. */
const citizens = (world: World): number =>
  world.actors.reduce((n, actor) => n + (actor.kind === ADVENTURER ? 1 : 0), 0);

/**
 * A chatter's first message makes their citizen: an adventurer named by their
 * username and kept under their account, on NEWCOMER_PROGRAM. On a city it
 * comes up through a hatch, the hatches taken in turn, onto the deck tile
 * with room nearest it, until the city's BERTHS are full. On a world of one
 * map it stands on the free tile nearest home. An account that has a citizen
 * already is only heard. A name another citizen has, in any capitals, is
 * refused, so `!go` never finds two. The queue under the hatch, the name rule
 * and colours from the account are C3's. Chat always joins with a blade; only
 * a capture's starting kit (kit.ts) passes another family.
 */
export function join(
  world: World,
  account: unknown,
  name: unknown,
  role: unknown,
  weapon: Family = "blade",
): void {
  if (typeof account !== "string" || !ACCOUNT.test(account)) return;
  if (typeof name !== "string" || !USERNAME.test(name)) return;
  if (!ROLES.some((each) => each === role)) return;
  const own = citizenOf(world, account);
  if (own) {
    own.heard = world.tick;
    return;
  }
  if (!Object.hasOwn(world.programs, NEWCOMER_PROGRAM)) return;
  if (world.nextActorId >= MAX_ACTOR_ID) return;
  const lower = name.toLowerCase();
  if (world.actors.some((actor) => actor.kind === ADVENTURER && actor.name.toLowerCase() === lower))
    return;
  let at: Point | null;
  if (world.cycle) {
    const count = citizens(world);
    if (count >= BERTHS) return;
    const hatches = world.atlas.places.filter((p) => terrainOf(world.atlas, p.x, p.y) === "hatch");
    at = berthNear(world, hatches[count % hatches.length] as Point);
  } else at = freeTileNear(world, homeOf(world));
  if (!at) return;
  addActor(world, name, at.x, at.y, NEWCOMER_PROGRAM, ADVENTURER, weapon, account);
}

/**
 * Moves the city's cycle on to the tick the world has just come to: sets the
 * landing down at legs-plant, lowers the ramp, lifts off once the siege has
 * broken the shield, and begins the next cycle.
 */
function runCycle(world: World, events: WorldEvent[], emptyPool: boolean): void {
  const { cycle, tick } = world;
  if (!cycle) return;
  if (cycle.lastLift !== undefined && tick >= cycle.lastLift + LIFT_TALLY) {
    delete cycle.lastLift;
    for (const actor of world.actors) delete actor.landingRecord;
  }
  const before = beatOf(cycle, tick - 1).beat;
  if (tick === cycle.start + LEGS_PLANT) {
    // What the last lift-off left is far behind by now. Nothing keeps a
    // citizen on the old ramp this long, but one that is still there is
    // put aboard before its tiles are gone.
    delete world.retreat;
    if (cycle.boarding) {
      for (const actor of world.actors)
        if (terrainOf(world.atlas, actor.x, actor.y) === "ramp") {
          setPath(world, actor, []);
          actor.moveTicksLeft = 0;
          const berth = berthNear(world, actor, actor) ?? homeOf(world);
          putAt(world, actor, berth.x, berth.y);
        }
      delete cycle.boarding;
    }
    cycle.landing = forCrew(world, cycle);
    setGround(world);
    layLanding(world, events);
    // A flag on a tile or at home comes down as the city sets down, since the
    // ground it was planted on is gone (docs/chat.md, section 3.2). A flag on
    // a citizen stays up until the lift.
    for (const actor of world.actors)
      if (actor.flag !== FLAG_NONE && actor.flag !== FLAG_CITIZEN)
        Object.assign(actor, {
          flag: FLAG_NONE,
          flagX: 0,
          flagY: 0,
          flagOn: 0,
          flagAt: 0,
          heed: 0,
        });
  }
  if (tick === cycle.start + RAMP_DOWN) {
    setGround(world);
    clearSpots(world);
  }
  if (tick === cycle.start + SIGHTING) {
    delete cycle.rampDeparture;
    for (const actor of world.actors) {
      delete actor.rampWaitSince;
      if (actor.kind !== ADVENTURER || actor.program !== "deckhand" || mending(actor)) continue;
      // An away Deckhand chooses a way home as soon as its current step or
      // blow ends. One whose chatter is here and that is walking decides
      // again then too, now that `lift_eta` and the black count: a walk_to
      // chosen before the sighting can run far out, or home by ground the
      // black cuts off first, and does not decide again until it ends.
      const away = tick - actor.heard >= AWAY_TICKS;
      const end = actor.path[actor.path.length - 1];
      if (!away && !end) continue;
      setPath(world, actor, []);
      actor.blocked = 0;
      actor.wait = 0;
      if (away) actor.work = null;
    }
  }
  runShield(world, events, emptyPool);
  const siege = siegeAt(cycle);
  // The shield breaks on the tick its pool is empty, and on no other.
  if (cycle.broke === 0 && tick >= siege && world.shield?.pool === 0) {
    cycle.broke = tick;
    events.push({ type: "horn", tick });
  }
  if (
    tick === siege ||
    tick === cycle.broke ||
    (cycle.broke > 0 && tick === liftAt(cycle) - GUARD_LAST)
  )
    redirectAtRamp(world);
  if (cycle.broke > 0 && tick === liftAt(cycle)) liftOff(world, events);
  board(world);
  if (cycle.broke > 0 && tick >= liftAt(cycle) && tick === nextStart(cycle)) {
    // A test's break on a set tick (`breakAfter`) comes as far into each siege.
    const after = cycle.breakBy === undefined ? undefined : cycle.breakBy - siege;
    cycle.start = tick;
    if (after !== undefined) cycle.breakBy = siegeAt(cycle) + after;
    cycle.count = Math.min(0x7fffffff, cycle.count + 1);
    cycle.broke = 0;
    delete cycle.noWinch;
    cycle.landing = drawLanding(world.rng);
  }
  changeWatch(world);
  const now = beatOf(cycle, tick).beat;
  if (now !== before) events.push({ type: "beat", tick, beat: now });
}

/** Finish the current step or blow, then take the ramp order instead of the old walk. */
function redirectAtRamp(world: World): void {
  for (const actor of world.actors) {
    if (mending(actor)) continue;
    if (!actor.siege && !world.programs[actor.program]?.params.some((p) => p.name === "ramp"))
      continue;
    setPath(world, actor, []);
    actor.work = null;
    actor.wait = 0;
    actor.blocked = 0;
  }
}

/**
 * The landing the cycle drew, made for the crew awake as the legs plant
 * (docs/slice.md, section 1): its far level the highest Arms awake, or its
 * level if that is higher, plus its class's step, and 99 at most; and one
 * den and one chest more for each 15 citizens awake, rounded up.
 */
function forCrew(world: World, cycle: Cycle): Cycle["landing"] {
  const { seed, size, biome, level } = cycle.landing;
  let strongest = level;
  let awake = 0;
  for (const actor of world.actors) {
    if (actor.kind !== ADVENTURER) continue;
    awake++;
    strongest = Math.max(strongest, armsOf(actor));
  }
  const extra = Math.ceil(awake / 15);
  const far = Math.min(MAX_LEVEL, strongest + FAR_STEP[size]);
  return { seed, size, biome, level, far, extraDens: extra, extraCaches: extra };
}

/** How many ticks before legs-plant the landing starts being made ahead (`prepareLanding`). */
export const AHEAD_TICKS = 300;

/**
 * The landing the city's legs would plant on if they planted now: its
 * cycle's, made for the crew awake (`forCrew`). Null outside the AHEAD_TICKS
 * before legs-plant.
 */
export function nextLanding(world: World): Cycle["landing"] | null {
  const cycle = world.cycle;
  if (!cycle) return null;
  const until = cycle.start + LEGS_PLANT - world.tick;
  return until > 0 && until <= AHEAD_TICKS ? forCrew(world, cycle) : null;
}

/**
 * The landing the city's legs would plant on if they planted now, at any
 * tick from the cycle's 0:00 to legs-plant, made for the crew awake
 * (`forCrew`), or null outside those ticks. The viewer reads it to lay the
 * land ahead early; it is `nextLanding` without the AHEAD_TICKS limit.
 */
export function crewLanding(world: World): Cycle["landing"] | null {
  const cycle = world.cycle;
  if (!cycle || world.tick >= cycle.start + LEGS_PLANT) return null;
  return forCrew(world, cycle);
}

/**
 * Makes the next piece of the landing and grounds the legs-plant and ramp
 * ticks will ask for, for the crew as it stands (`landingAhead` in deck.ts),
 * and says whether there is nothing left to make. The server and the viewer
 * call it once a tick. It reads the world and changes nothing in it. If the
 * crew changes before the legs plant, the landing for the new crew is made
 * on the tick as before, from the base made here.
 */
export function prepareLanding(world: World): boolean {
  const input = nextLanding(world);
  return input === null || landingAhead((world.cycle as Cycle).city, input);
}

/** Sets the city's ground to what its cycle has at this tick, with the nodes it holds. */
function setGround(world: World): void {
  const cycle = world.cycle as Cycle;
  world.atlas = groundOf(cycle, world.tick);
  world.nodes = fullNodes(world.atlas);
}

/**
 * Lift-off: the ramp goes up and the city takes to the road. Every monster
 * falls back from the city (retreat.ts), every blow in wind-up and arrow is
 * dropped, every flag comes down, and every citizen stops what it was doing.
 * Citizens on the ramp have boarded, and walk on to a berth with room while
 * the ramp waits for them (`board`). A citizen walking on the deck finishes
 * its step, and walks on to a berth with room if two already stand where it
 * stops. Those still on the ground are hauled aboard and stripped.
 */
function liftOff(world: World, events: WorldEvent[]): void {
  const { atlas } = world;
  const cycle = world.cycle as Cycle;
  cycle.lastLift = world.tick;
  const outside: Actor[] = [];
  const onRamp: Actor[] = [];
  const walking: Actor[] = [];
  const retreat = retreatFrom(world, landingFor(cycle.city, cycle.landing));
  if (retreat.length > 0) world.retreat = retreat;
  world.raid = null;
  world.marks = [];
  world.arrows = [];
  // What nobody picked up stays on the landing.
  world.drops = [];
  clearSpots(world);
  for (const actor of world.actors) {
    const terrain = terrainOf(atlas, actor.x, actor.y);
    const aboardNow = terrain === "deck" || terrain === "hatch" || terrain === "ramp";
    if (aboardNow && (actor.path.length > 0 || actor.moveTicksLeft > 0)) walking.push(actor);
    setPath(world, actor, []);
    // A step from the ground ends at once, onto the ramp or the ground it was
    // going to: the deck's ground has no tile of the landing's to step from.
    if (!aboardNow || !aboard(atlas, actor.fromX, actor.fromY)) {
      actor.moveTicksLeft = 0;
      putAt(world, actor, actor.x, actor.y);
    }
    actor.blocked = 0;
    actor.windup = 0;
    actor.knockX = 0;
    actor.knockY = 0;
    delete actor.aid;
    // A side belongs to one landing (siege.ts, `sideOf`).
    delete actor.side;
    Object.assign(actor, { flag: FLAG_NONE, flagX: 0, flagY: 0, flagOn: 0, flagAt: 0, heed: 0 });
    // The last tick's step may have reached the ramp before the bag update.
    bankHaul(world, actor, events);
    // One down aboard, on the ramp most likely, gets up as one aided would:
    // nobody is down off a landing.
    if (aboardNow && actor.down) getUp(world, actor);
    if (terrain === "ramp") onRamp.push(actor);
    else if (!aboardNow) outside.push(actor);
  }
  world.plate = null;
  delete world.shield;
  // The ramp stays under the citizens on it, or stepping off it, until they
  // are off it.
  const steppingOff = walking.some(
    (a) => a.moveTicksLeft > 0 && terrainOf(atlas, a.fromX, a.fromY) === "ramp",
  );
  if (onRamp.length > 0 || steppingOff)
    cycle.boarding = landingFor(cycle.city, cycle.landing).rampSide;
  setGround(world);
  // A citizen walking aboard may stop on a tile two already stand on; it
  // walks on to the nearest berth with room. One standing still stays put.
  for (const actor of new Set([...walking, ...onRamp])) {
    const way = berthWay(world, actor, actor);
    if (way && way.length > 0) setPath(world, actor, way);
  }
  const hold = homeOf(world);
  for (const actor of outside) {
    // Somewhere to stand, the hold itself if the deck is full: tiles hold two
    // citizens and the city berths no more than it has room for.
    const berth = berthNear(world, hold, actor) ?? hold;
    actor.winch = winchFrom(world, actor, lossOf(actor));
    strip(world, actor);
    if (world.tick - actor.heard >= AWAY_TICKS) actor.strippedAt = world.tick;
    if (actor.down) getUp(world, actor);
    actor.wait = 1;
    actor.rule = -1;
    actor.fault = 0;
    actor.recover = 0;
    actor.status = noStatus();
    actor.flask = FLASK_DRINKS;
    actor.kills = 0;
    putAt(world, actor, berth.x, berth.y);
    events.push({ type: "winch", tick: world.tick, actor: actor.id });
  }
  for (const actor of world.actors) {
    actor.paid = 0;
    actor.work = null;
    actor.worked = [];
  }
}

/**
 * The ramp after lift-off, while citizens are on it (`Cycle.boarding`): one
 * standing on it with no walk is given the walk to the nearest berth with
 * room, and on the first tick nobody stands on it or is stepping off it the
 * ground is the deck alone again.
 */
function board(world: World): void {
  const cycle = world.cycle as Cycle;
  if (!cycle.boarding) return;
  const { atlas } = world;
  const ramp = (x: number, y: number): boolean => terrainOf(atlas, x, y) === "ramp";
  let anyone = false;
  for (const actor of world.actors) {
    const on = ramp(actor.x, actor.y);
    if (on || (actor.moveTicksLeft > 0 && ramp(actor.fromX, actor.fromY))) anyone = true;
    if (on && actor.path.length === 0) setPath(world, actor, berthWay(world, actor, actor) ?? []);
  }
  if (anyone) return;
  delete cycle.boarding;
  setGround(world);
}

function addActor(
  world: World,
  name: string,
  x: number,
  y: number,
  program: string,
  kind: string,
  weapon: Family = "blade",
  account = "",
  laid: { readonly level: number; readonly pack: number } = { level: 0, pack: 0 },
): void {
  const adventurer = kind === ADVENTURER;
  const numbers = adventurer
    ? ADVENTURER_KIND
    : laid.pack > 0
      ? laidKind(kind as Rank, laid.level)
      : laid.level > 0
        ? boarderKind(kind as "pack" | "elite", laid.level)
        : (world.kinds[kind] as Kind);
  world.actors.push({
    ...freshOrders(world.programs[program] ?? NO_PROGRAM, account, world.tick),
    id: world.nextActorId++,
    name,
    x,
    y,
    fromX: x,
    fromY: y,
    moveTicksLeft: 0,
    path: [],
    wait: 0,
    blocked: 0,
    program,
    memory: new Array<number>(MEMORY_SLOTS).fill(0),
    rule: -1,
    fault: 0,
    kind,
    hp: numbers.hp,
    windup: 0,
    recover: 0,
    stalled: 0,
    xp: noXp(),
    bag: emptyBag(),
    bank: emptyBank(),
    deaths: 0,
    weapon: adventurer ? weapon : "",
    aim: 0,
    knockX: 0,
    knockY: 0,
    flask: adventurer ? FLASK_DRINKS : 0,
    kills: 0,
    status: noStatus(),
    level: laid.level,
    pack: laid.pack,
    carry: 0,
    place: adventurer ? placeOf(account) : 0,
    xpRest: 0,
    dealt: [],
    rolls: 0,
    haul: [],
    work: null,
    worked: [],
    banked: emptyBanked(),
    equipped: emptyEquipped(),
    paid: 0,
    post: -1,
    spot: -1,
    watch: adventurer ? world.tick : 0,
  });
}

/** A new citizen's place in the order of ten, drawn from its account (docs/slice.md, section 1). */
export function placeOf(account: string): number {
  let h = 0;
  for (let i = 0; i < account.length; i++) h = (Math.imul(h, 31) + account.charCodeAt(i)) | 0;
  return ((h % 10) + 10) % 10;
}

/**
 * Puts a laid monster of `rank` at `level`, in pack `pack`, on (x, y). Only
 * packs.ts lays them, at legs-plant and out of a den's mouth; no input can.
 */
export function addMonster(
  world: World,
  rank: Rank,
  level: number,
  pack: number,
  x: number,
  y: number,
): void {
  addActor(world, rank, x, y, "", rank, "blade", "", { level, pack });
}

const boarderKind = (rank: "pack" | "elite", level: number): Kind => {
  const kind = laidKind(rank, level);
  return {
    ...kind,
    hp: kind.hp * (rank === "elite" ? 64 : 18),
    damage: Math.max(1, Math.floor(kind.damage / 2)),
    reach: 1,
  };
};

export function addBoarder(world: World, rank: "pack" | "elite", level: number, at: Point): Actor {
  addActor(world, rank === "elite" ? "Captain" : "Boarder", at.x, at.y, "", rank, "blade", "", {
    level,
    pack: 0,
  });
  return world.actors[world.actors.length - 1] as Actor;
}

/**
 * One of the citizens waiting on the next tile of `actor`'s walk, standing
 * still or held up with a walk left (see `waitingOn`), if PER_TILE of them do
 * and `actor` could not walk on from there: its walk ends there, someone bars
 * the step after, or the tile after is full too and it could not walk on from
 * that one, looking no more than HELD_LOOK tiles on. Citizens pass through
 * each other, but one does not step onto a full tile to be held up on it, so
 * a crowd held at a monster queues PER_TILE to a tile (#460, #472).
 *
 * A citizen with an enemy's blow about to land on its own tile is not held
 * by a queue: stepping out of the blow (`step_clear`, or any walk) comes
 * first. It is still held where its walk ends on the full tile or a monster
 * stands on the step after it, where it would only wait there as a third
 * (#522). A `step_clear` does not end its walk on such a tile (`crowded`).
 * Past HELD_LOOK full tiles the look gives out and the walker steps onto the
 * nearest of them anyway. If the queue really is that long, it is held up
 * there as a third and makes way (brain.ts, makeWay).
 */
function heldAt(world: World, actor: Actor): Actor | undefined {
  const { path } = actor;
  const next = path[0];
  if (actor.kind !== ADVENTURER || !next) return undefined;
  const there = waitingOn(world, actor, next.x, next.y);
  if (there.length < PER_TILE) return undefined;
  const blow = danger(world, actor, actor.x, actor.y) > 0;
  for (let i = 1; i <= HELD_LOOK; i++) {
    const after = path[i];
    if (!after || blockerAt(world, after.x, after.y, actor)) return there[0];
    if (blow || waitingOn(world, actor, after.x, after.y).length < PER_TILE) return undefined;
  }
  return undefined;
}
/** How many full tiles on a citizen looks for what holds the walk up (see heldAt). */
const HELD_LOOK = 8;

/** Twice the usual three-step descent, for traffic in other lanes to clear the foot. */
const RAMP_CLEAR_TICKS = 6 * STEP_TICKS;

const rampHeads = new WeakMap<Atlas, Point>();

function rampHead(world: World, cycle: Cycle): Point {
  let head = rampHeads.get(world.atlas);
  if (!head) {
    head = headOf(cycle);
    rampHeads.set(world.atlas, head);
  }
  return head;
}

/** Skip the cell scan when the movement tally already shows no citizen here. */
function rampCitizenAt(
  grid: Grid,
  x: number,
  y: number,
  test: (other: Actor) => boolean,
): Actor | undefined {
  const tally = grid.tally;
  if (tally) {
    const tile = tileOf(grid, x, y);
    if (tally.standing[tile] === tally.monsters[tile]) return undefined;
  }
  return firstAt(grid, x, y, test);
}

/** A walker stepping out of this tile still occupies it until it is far enough along. */
function crossingFrom(
  world: World,
  grid: Grid,
  actor: Actor,
  to: Point,
  dx: number,
  dy: number,
  from: Point = actor,
): boolean {
  return (
    rampCitizenAt(
      grid,
      to.x + dx,
      to.y + dy,
      (other) =>
        other !== actor &&
        other.kind === ADVENTURER &&
        other.fromX === to.x &&
        other.fromY === to.y &&
        other.moveTicksLeft > 0 &&
        // A walker ahead in the same direction leaves room in the second half of its step.
        (dx !== to.x - from.x ||
          dy !== to.y - from.y ||
          2 * other.moveTicksLeft > stepTicks(world, other)),
    ) !== undefined
  );
}

/** An outbound step leaves the destination and any step through it to the citizen already using it. */
function rampTraffic(
  world: World,
  actor: Actor,
  to: Point,
): "clear" | "near" | "crossing" | "standing" {
  const grid = gridOf(world);
  const citizen = (other: Actor): boolean => other !== actor && other.kind === ADVENTURER;
  const occupants = allAt(grid, to.x, to.y, citizen);
  if (occupants.some((other) => other.moveTicksLeft > 0)) return "crossing";
  const onward = occupants.length === 1 ? occupants[0]?.path[0] : undefined;
  if (
    onward &&
    terrainOf(world.atlas, to.x, to.y) === "ramp" &&
    (onward.x !== actor.x || onward.y !== actor.y)
  )
    return "crossing";
  const leavingDeck = onDeck(world, actor.x, actor.y);
  let near = false;
  for (const [dx, dy] of NEIGHBOURS) {
    const x = to.x + dx;
    const y = to.y + dy;
    if (crossingFrom(world, grid, actor, to, dx, dy)) return "crossing";
    if (
      !onDeck(world, x, y) &&
      rampCitizenAt(
        grid,
        x,
        y,
        (other) => citizen(other) && (!leavingDeck || other.moveTicksLeft > 0),
      )
    )
      near = true;
  }
  if (occupants.length > 0) return "standing";
  if (leavingDeck && !near) {
    // Also leave room for a walker clearing the foot to either side.
    near = rampInUse(world, to, to.x - actor.x, to.y - actor.y, RAMP_WIDTH - 1);
  }
  return near ? "near" : "clear";
}

/** Movement across the ramp and its foot can hold a lane while a departure is clearing. */
function rampInUse(world: World, lip: Point, dx: number, dy: number, half: number): boolean {
  const { cycle, tick } = world;
  // Allow twice the usual three-step descent for a walker to clear the foot.
  // After that, only traffic at the next step can hold a walker.
  if (
    !cycle ||
    cycle.rampDeparture === undefined ||
    tick - cycle.start - cycle.rampDeparture >= RAMP_CLEAR_TICKS
  )
    return false;
  return outboundOnRamp(world, lip, dx, dy, half);
}

/** Outbound motion can leave a gap for the descent. Returning to the deck clears that hold. */
function outboundOnRamp(world: World, lip: Point, dx: number, dy: number, half: number): boolean {
  const grid = gridOf(world);
  const walking = (other: Actor): boolean => {
    const goal = other.path.at(-1) ?? other;
    return (
      other.kind === ADVENTURER && other.moveTicksLeft > 0 && !aboard(world.atlas, goal.x, goal.y)
    );
  };
  for (let ahead = 0; ahead < 3; ahead++) {
    for (let side = -half; side <= half; side++) {
      const x = lip.x + ahead * dx + side * dy;
      const y = lip.y + ahead * dy - side * dx;
      if (rampCitizenAt(grid, x, y, walking)) return true;
    }
  }
  return false;
}

/** Lanes with room through the first ground tile, including those with an empty deck lip. */
function rampLanes(world: World, actor: Actor, head: Point, next: Point) {
  const grid = gridOf(world);
  const dx = next.x - actor.x;
  const dy = next.y - actor.y;
  const citizen = (other: Actor): boolean => other !== actor && other.kind === ADVENTURER;
  const lane = (at: Point): number => (at.x - head.x) * dy - (at.y - head.y) * dx;
  const free: number[] = [];
  const emptyLip: number[] = [];
  const half = RAMP_WIDTH >> 1;
  for (let side = -half; side <= half; side++) {
    const deck = { x: head.x + side * dy, y: head.y - side * dx };
    let from = deck;
    for (let depth = 1; depth <= 3; depth++) {
      const to = { x: from.x + dx, y: from.y + dy };
      if (!linked(world.atlas, from.x, from.y, to.x, to.y)) break;
      // Check only this lane's tiles and the steps leaving them. Nearby traffic
      // can space departures, but only a citizen in the lane can close it.
      if (
        rampCitizenAt(grid, to.x, to.y, citizen) ||
        NEIGHBOURS.some(([sx, sy]) => crossingFrom(world, grid, actor, to, sx, sy, from))
      )
        break;
      if (depth === 3) {
        free.push(side);
        if (!firstAt(grid, deck.x, deck.y, (other) => other !== actor)) emptyLip.push(side);
      }
      from = to;
    }
  }
  return { free, emptyLip, lane };
}

/** A walker already moving across the lip gets to finish its approach. */
function approachingLane(world: World, actor: Actor, next: Point, offset: number): boolean {
  const dx = next.x - actor.x;
  const dy = next.y - actor.y;
  const x = actor.x + offset * dy;
  const y = actor.y - offset * dx;
  const grid = gridOf(world);
  const approaching = (other: Actor): boolean =>
    other !== actor &&
    other.kind === ADVENTURER &&
    other.moveTicksLeft > 0 &&
    other.path[0]?.x === x &&
    other.path[0].y === y &&
    other.path[1]?.x === x + dx &&
    other.path[1].y === y + dy;
  return !!(
    rampCitizenAt(grid, x - dy, y + dx, approaching) ||
    rampCitizenAt(grid, x + dy, y - dx, approaching)
  );
}

/** Keep the chosen lane through the whole ramp after a sideways step on deck. */
function rampRoute(
  world: World,
  actor: Actor,
  next: Point,
  goal: Point,
  lanes: number[],
  lane: (at: Point) => number,
): Point[] {
  if (lanes.length === 0) return [];
  if (lanes.includes(lane(next))) return actor.path;
  return wayTo(
    world,
    actor,
    goal,
    false,
    false,
    (at) => terrainOf(world.atlas, at.x, at.y) !== "ramp" || lanes.includes(lane(at)),
  );
}

function usableRampRoute(actor: Actor, route: Point[], goal: Point, extra: number): boolean {
  const end = route.at(-1);
  return end?.x === goal.x && end.y === goal.y && route.length <= actor.path.length + extra;
}

/** A clear lane still has a queue when an earlier walker on its lip is held for it. */
function waitingAhead(world: World, actor: Actor, next: Point): boolean {
  const since = actor.rampWaitSince;
  if (since === undefined) return false;
  return !!rampCitizenAt(
    gridOf(world),
    actor.x,
    actor.y,
    (other) =>
      other.rampWaitSince !== undefined &&
      (other.rampWaitSince < since || (other.rampWaitSince === since && other.id < actor.id)) &&
      other.path[0]?.x === next.x &&
      other.path[0].y === next.y,
  );
}

/** A walker in the next lane can turn across the foot as this walker starts down. */
function crossingRampFoot(world: World, actor: Actor, next: Point, until: number): boolean {
  const dx = next.x - actor.x;
  const dy = next.y - actor.y;
  const foot = { x: next.x + 2 * dx, y: next.y + 2 * dy };
  const grid = gridOf(world);
  const descent = until + 2 * stepTicks(world, actor);
  const crossing = (other: Actor): boolean => {
    if (other.kind !== ADVENTURER || other.moveTicksLeft === 0) return false;
    const pace = stepTicks(world, other);
    let enter = other.moveTicksLeft - Number(other.id > actor.id);
    for (const to of other.path) {
      if (enter > descent) return false;
      // Leave space for a turn just beyond the foot as well. A blocked
      // ground step there can send the walker sideways at the foot itself.
      const side = (to.x - foot.x) * dy - (to.y - foot.y) * dx;
      const depth = (to.x - foot.x) * dx + (to.y - foot.y) * dy;
      if (side === 0 && depth >= 0 && depth <= 2 && enter + pace > until) return true;
      enter += pace;
    }
    return false;
  };
  return [-1, 1].some((side) => {
    const x = foot.x + side * dy;
    const y = foot.y - side * dx;
    return rampCitizenAt(grid, x, y, crossing) || rampCitizenAt(grid, x - dx, y - dy, crossing);
  });
}

/** Hold a departure or find the inbound walker in the way. */
function rampHold(world: World, actor: Actor, next: Point): boolean | Actor {
  const { cycle, tick } = world;
  if (!cycle || actor.kind !== ADVENTURER || !rampDown(cycle, tick)) return false;
  const now = tick - cycle.start;
  const head = rampHead(world, cycle);
  const distance = (at: Point): number => Math.abs(at.x - head.x) + Math.abs(at.y - head.y);
  const goal = actor.path[actor.path.length - 1] as Point;
  if (distance(next) > RAMP_CLEAR) return false;
  if (
    onDeck(world, next.x, next.y) ||
    onDeck(world, goal.x, goal.y) ||
    distance(goal) < distance(actor)
  ) {
    if (
      terrainOf(world.atlas, next.x, next.y) !== "ramp" &&
      terrainOf(world.atlas, actor.x, actor.y) !== "ramp"
    )
      return false;
    const walker = rampCitizenAt(
      gridOf(world),
      next.x,
      next.y,
      (other) =>
        other.kind === ADVENTURER &&
        other.fromX === actor.x &&
        other.fromY === actor.y &&
        other.moveTicksLeft > 0 &&
        (now < SIGHTING || other.moveTicksLeft >= stepTicks(world, other)),
    );
    // On the return, stagger starts on the same edge and let the ordinary queue make room.
    if (!walker) return false;
    return now < SIGHTING ? true : walker;
  }
  if (now >= SIGHTING) return false;
  const onBoard = onDeck(world, actor.x, actor.y);
  const extra = onBoard ? 2 * (RAMP_WIDTH - 1) : 2;
  let lanes: ReturnType<typeof rampLanes> | undefined;
  if (onBoard) {
    const dx = next.x - actor.x;
    const dy = next.y - actor.y;
    const lip = { x: head.x + dx, y: head.y + dy };
    const clearing =
      rampInUse(world, lip, dx, dy, RAMP_WIDTH >> 1) &&
      !rampCitizenAt(
        gridOf(world),
        next.x,
        next.y,
        (a) => a.kind === ADVENTURER && a.moveTicksLeft === 0,
      );
    if (clearing || actor.rampWaitSince !== undefined) {
      lanes = rampLanes(world, actor, head, next);
      if (lanes.emptyLip.length === 0) {
        delete actor.rampWaitSince;
      } else {
        actor.rampWaitSince ??= now;
        const waited = now - actor.rampWaitSince;
        const current = lanes.lane(next);
        if (waited >= RAMP_CLEAR_TICKS) {
          // The walker can enter its own clear lane even from a shared deck tile.
          if (lanes.free.includes(current)) return false;
          const route = rampRoute(world, actor, next, goal, lanes.emptyLip, lanes.lane);
          if (usableRampRoute(actor, route, goal, extra)) {
            if (route !== actor.path) setPath(world, actor, route);
            return false;
          }
        } else {
          // Start the sideways steps early enough to reach the ramp by the deadline.
          const pace = stepTicks(world, actor);
          const remaining = RAMP_CLEAR_TICKS - waited;
          const open = lanes.free.includes(current);
          // Once ordinary passing has started, use only a detour around a
          // blocked lane that keeps the same destination.
          const clearingHold = actor.blocked === 0;
          for (const side of lanes.emptyLip) {
            const offset = side - current;
            const steps = Math.abs(offset);
            if (steps * pace < remaining) continue;
            if (approachingLane(world, actor, next, offset)) continue;
            if (
              open &&
              (!clearingHold ||
                (!waitingAhead(world, actor, next) &&
                  !crossingRampFoot(world, actor, next, remaining)))
            )
              continue;
            const route = rampRoute(world, actor, next, goal, [side], lanes.lane);
            const entry = route[steps];
            const end = route.at(-1);
            if (!end || !entry || terrainOf(world.atlas, entry.x, entry.y) !== "ramp") continue;
            if (end.x !== goal.x || end.y !== goal.y) {
              // A taken goal near the ramp can make wayTo stop one tile short.
              // Keep the last step for the ordinary passing rule on the ground.
              if (
                !clearingHold ||
                aboard(world.atlas, goal.x, goal.y) ||
                aboard(world.atlas, end.x, end.y) ||
                distance(goal) > RAMP_CLEAR ||
                !linked(world.atlas, end.x, end.y, goal.x, goal.y)
              )
                continue;
              route.push(goal);
            }
            if (route.length > actor.path.length + extra) continue;
            setPath(world, actor, route);
            return false;
          }
        }
      }
    }
    if (clearing) return true;
  }
  const traffic = rampTraffic(world, actor, next);
  if (traffic === "clear") return false;

  // A deck detour keeps the chosen lane in the path, including when it takes
  // two sideways steps to reach it. On the ground, only the first step needs room.
  let detour: Point[] = [];
  if (onBoard) {
    if (!aboard(world.atlas, goal.x, goal.y)) {
      const { free, emptyLip, lane } = lanes ?? rampLanes(world, actor, head, next);
      // Keep the current lane while it has room. When going round, prefer an
      // empty lip over one where a patrol can turn and step back onto the ramp.
      if (!free.includes(lane(next)))
        detour = rampRoute(world, actor, next, goal, emptyLip.length > 0 ? emptyLip : free, lane);
    }
  } else {
    const onward = (at: Point): boolean =>
      !onDeck(world, at.x, at.y) &&
      distance(at) >= distance(actor) &&
      rampTraffic(world, actor, at) === "clear";
    if (
      NEIGHBOURS.some(([dx, dy]) => {
        const at = { x: actor.x + dx, y: actor.y + dy };
        return linked(world.atlas, actor.x, actor.y, at.x, at.y) && onward(at);
      })
    )
      detour = wayTo(world, actor, goal, false, false, (at, steps) => steps !== 1 || onward(at));
  }
  if (usableRampRoute(actor, detour, goal, extra)) {
    setPath(world, actor, detour);
    actor.blocked = 0;
    return false;
  }
  // An occupied step has to clear. Give nearby or standing citizens time
  // to move, then let the ordinary passing rule keep the exit open.
  if (traffic === "crossing") return true;
  if (traffic === "near" && !onBoard) return false;
  if (actor.blocked >= BLOCKED_PATIENCE_TICKS - 1) return false;
  actor.blocked++;
  return true;
}

function updateActor(world: World, actor: Actor, events: WorldEvent[]): void {
  if (actor.down || actor.aid || actor.strippedAt !== undefined || onLine(actor.winch, world.tick))
    return;
  // Frozen stock still: nothing it was doing goes on.
  if (actor.status.freeze > 0) return;
  // Committed to an attack, or getting its balance back after one.
  if (actor.windup > 0) return;
  if (actor.recover > 0) {
    actor.recover--;
    return;
  }
  let retreat: Point[] | undefined;
  let previous: Point | undefined;
  if (actor.moveTicksLeft > 0) {
    actor.moveTicksLeft--;
    if (actor.moveTicksLeft > 0) return;
    // Pressed citizens reconsider each step. If the new walk would
    // immediately reverse, keep the onward route while it stays usable.
    if (actor.kind === ADVENTURER && actor.path.length > 0 && pressed(world, actor)) {
      retreat = actor.path;
      previous = { x: actor.fromX, y: actor.fromY };
      setPath(world, actor, []);
      actor.blocked = 0;
    }
    actor.fromX = actor.x;
    actor.fromY = actor.y;
  }
  // A haul is banked once its citizen is on the ramp or aboard. One walking
  // stops there and decides again, so it can turn and go out again.
  if (actor.kind === ADVENTURER && bankHaul(world, actor, events)) {
    retreat = undefined;
    if (actor.path.length > 0) {
      setPath(world, actor, []);
      actor.blocked = 0;
    }
  }
  // A carrier can bank gear for a citizen who reaches the ramp later.
  if (actor.banked.unopened.length > 0 && !mending(actor) && aboard(world.atlas, actor.x, actor.y))
    openBanked(world, actor, events);
  let asked = actor.path[0];
  if (!asked) {
    if (actor.siege && world.cycle?.broke) siegeRetreat(world, actor, events);
    else if (actor.siege && actor.pack > 0) swarmThink(world, actor, events);
    else if (actor.pack > 0) packThink(world, actor, events);
    else if (isBoarder(actor)) boarderThink(world, actor, events);
    else think(world, actor, events);
    // Not when the onward route steps onto the black: at the sighting that is
    // often a walk out to a pack, further into the rim it just took.
    const turn = actor.path[0];
    const onward = retreat?.[0];
    const black = onward ? blackClock(world) : null;
    if (
      retreat &&
      previous &&
      turn?.x === previous.x &&
      turn.y === previous.y &&
      !(onward && black && black(onward.x, onward.y) <= world.tick + stepTicks(world, actor))
    )
      setPath(world, actor, retreat);
    // From the sighting a citizen takes the first step of a walk it decided
    // on in the same tick. Pressed and away citizens decide again at every
    // step, and a tick lost to each decision walked them a tick a step slower
    // than the pace `cutOff` and `way_home` count: over 40 steps along a rim
    // that was 40 ticks, and the black took the corridor's end first (city 2
    // medium, seed 22). From the siege the ramp's guards and boarders keep
    // their own timing.
    asked = actor.path[0];
    if (!asked || actor.kind !== ADVENTURER || blackClock(world) === null || rampPhase(world) > 0)
      return;
  }
  // After lift-off nobody steps from the deck onto the ramp still waiting for those on it.
  const boarding =
    world.cycle?.boarding !== undefined && terrainOf(world.atlas, actor.x, actor.y) !== "ramp";
  if (
    terrainOf(world.atlas, asked.x, asked.y) === "ramp" &&
    (boarding || cannotBoard(world, actor))
  ) {
    setPath(world, actor, []);
    actor.stalled = Math.max(1, actor.stalled);
    think(world, actor, events);
    return;
  }
  const ramp = rampHold(world, actor, asked);
  if (ramp === true) return;
  const next = actor.path[0] as Point;
  const black = actor.kind === ADVENTURER ? blackClock(world) : null;
  // A citizen does not step onto ground the horde's black will hold before
  // the step is done unless it is already caught in the black. A barred
  // walk ends and the citizen decides again (front.ts, `keepsOff`).
  const by = world.tick + (black ? stepTicks(world, actor) : 0);
  const openExit =
    black !== null &&
    black(actor.x, actor.y) <= world.tick &&
    NEIGHBOURS.some(([dx, dy]) => {
      const x = actor.x + dx;
      const y = actor.y + dy;
      return (
        linked(world.atlas, actor.x, actor.y, x, y) &&
        wayOut(world, black, x, y, by, stepTicks(world, actor)) &&
        !blockerAt(world, x, y, actor)
      );
    });
  // One cut off from home but not yet on the black may step onto ground the
  // black took lately, which is the way `wayTo` gives it (brain.ts).
  const dash =
    black !== null &&
    black(actor.x, actor.y) > world.tick &&
    by + stepTicks(world, actor) - black(next.x, next.y) < BLACK_GRACE &&
    (cutOff(world, actor, stepTicks(world, actor)) ?? world.tick) < world.tick;
  if (black && !dash && keepsOff(black, actor, next, world.tick, by, openExit)) {
    setPath(world, actor, []);
    actor.blocked = 0;
    think(world, actor, events);
    return;
  }
  const blocker = blockerAt(world, next.x, next.y, actor);
  const ahead = blocker ?? (ramp || heldAt(world, actor));
  // A laid monster never steps out of its pocket, and one held up decides again.
  if ((actor.pack > 0 || isBoarder(actor)) && (ahead || !mayStand(world, actor, next.x, next.y))) {
    setPath(world, actor, []);
    actor.blocked = 0;
    actor.wait = ahead ? 2 : 0;
    return;
  }
  if (ahead) {
    // Someone stands where this actor wants to step. Wait a little, then look
    // once for a way round the people in the way, no more than a couple of
    // steps longer; if that walk is held up too, give it up so the program
    // decides again. Two walkers head to head: only the one that came later
    // turns aside, so the two do not both pick the same detour and meet again.
    // A citizen held up on a tile PER_TILE others stand still on does not wait
    // there: it makes for the nearest tile with room at once.
    if (settle(world, actor)) {
      actor.blocked = 0;
      return;
    }
    // A third held up here makes way, then comes back the same way and is
    // held where it stands until there is room ahead. Made way one step, it
    // is held on that tile and its patience runs on. Made way further, its
    // next step there is an ordinary one, which sets `blocked` back to 0, so
    // its patience starts again where it is held.
    const aside = makeWay(world, actor, ramp ? next : undefined);
    if (aside.length > 0) {
      const back = aside.slice(0, -1).reverse();
      setPath(world, actor, [...aside, ...back, { x: actor.x, y: actor.y }, ...actor.path]);
      walkOn(world, actor, aside[0] as Point);
      return;
    }
    // A citizen held back by two who stand still with nothing beyond them
    // (see heldAt) and giving its walk up got nowhere, as one whose walk_to
    // finds nowhere nearer does, so `stalled` counts it and its next walk goes
    // round however far. One held back by others held up with a walk left, or
    // by a queue, waits on a monster as they do, and does not count.
    const after = actor.path[1];
    const still =
      !blocker &&
      full(world, actor, next.x, next.y) &&
      (!after || blockerAt(world, after.x, after.y, actor) !== undefined);
    const giveUp = (): void => {
      setPath(world, actor, []);
      actor.blocked = 0;
      if (still) actor.stalled = Math.min(MAX_STALLED, actor.stalled + 1);
    };
    actor.blocked++;
    if (actor.blocked === BLOCKED_PATIENCE_TICKS) {
      const facing = ahead.path[0]?.x === actor.x && ahead.path[0]?.y === actor.y;
      if (facing && ahead.id > actor.id) {
        actor.blocked = 0;
        return;
      }
      const goal = actor.path[actor.path.length - 1] as Point;
      const detour = wayTo(world, actor, goal);
      const end = detour[detour.length - 1];
      if (end?.x === goal.x && end.y === goal.y && detour.length <= actor.path.length + 2) {
        setPath(world, actor, detour);
        return;
      }
      giveUp();
    } else if (actor.blocked >= 2 * BLOCKED_PATIENCE_TICKS) {
      giveUp();
    }
    return;
  }
  // A walk that has been re-routed once stays marked as such until the next decision.
  actor.blocked =
    actor.blocked >= BLOCKED_PATIENCE_TICKS && actor.path.length > 1 ? BLOCKED_PATIENCE_TICKS : 0;
  walkOn(world, actor, next);
  if (
    actor.kind === ADVENTURER &&
    world.cycle?.broke &&
    !aboard(world.atlas, actor.fromX, actor.fromY) &&
    terrainOf(world.atlas, actor.x, actor.y) === "ramp"
  )
    events.push({ type: "boarded", tick: world.tick, actor: actor.id });
}

function siegeRetreat(world: World, actor: Actor, events: WorldEvent[]): void {
  if (actor.wait > 0) {
    actor.wait--;
    return;
  }
  for (const citizen of world.actors) {
    if (
      citizen.kind === ADVENTURER &&
      citizen.hp > 0 &&
      !mending(citizen) &&
      strikesFrom(world, actor, actor, citizen) &&
      attackAt(world, actor, citizen.x, citizen.y, events)
    )
      return;
  }
  const foot = rampFoot(world);
  if (foot) {
    const path = wayTo(world, actor, foot, true, false, (p) => !onDeck(world, p.x, p.y));
    setPath(world, actor, path.slice(0, 1));
    actor.wait = actor.path.length === 0 ? 5 : 0;
  }
}

/** Takes the first step of `actor`'s walk, onto `next`. */
function walkOn(world: World, actor: Actor, next: Point): void {
  const { cycle, tick } = world;
  if (
    cycle &&
    actor.kind === ADVENTURER &&
    tick < cycle.start + SIGHTING &&
    onDeck(world, actor.x, actor.y) &&
    terrainOf(world.atlas, next.x, next.y) === "ramp"
  ) {
    delete actor.rampWaitSince;
    const goal = actor.path.at(-1);
    if (goal && !aboard(world.atlas, goal.x, goal.y)) {
      const dx = next.x - actor.x;
      const dy = next.y - actor.y;
      const head = rampHead(world, cycle);
      const lip = { x: head.x + dx, y: head.y + dy };
      // Departures share a window while it is open and for as long again
      // after it runs out, so the walkers it held go down together, and so
      // does one that overlaps a walker still going down. If the first of
      // them to start opened a window of its own, it would hold the rest
      // again, and a full deck would go down single file (#867).
      const since = tick - cycle.start;
      if (
        cycle.rampDeparture === undefined ||
        (since - cycle.rampDeparture >= 2 * RAMP_CLEAR_TICKS &&
          !outboundOnRamp(world, lip, dx, dy, RAMP_WIDTH >> 1))
      )
        cycle.rampDeparture = since;
    }
  }
  stepped(world, actor, actor, next);
  cameIn(world, actor, actor, next);
  stepOff(world, actor);
  if (actor.path.length === 0) delete actor.rampWaitSince;
  stepOnto(world, actor, next.x, next.y);
  // A step of its own leaves a knocked body square on its tile again.
  actor.knockX = 0;
  actor.knockY = 0;
  actor.moveTicksLeft = stepTicks(world, actor);
}

/**
 * Ticks `actor` takes to walk from one tile to the next: longer with the
 * last two slots of its bag full (haul.ts), and half as long again while it
 * is chilled.
 */
export function stepTicks(world: World, actor: Actor): number {
  const ticks = ladenStep(kindOf(world, actor).step ?? STEP_TICKS, slotsOf(actor.haul));
  return actor.status.chill > 0 ? slowed(ticks) : ticks;
}

/**
 * A program as its fingerprint takes it. One with params follows its labels
 * with -1 and the params; one without hashes as programs did before they had
 * params, so snapshots saved then still match. A label's length comes first
 * and is never -1, so the two forms never read the same.
 */
const programInts = (name: string, program: Program): number[] => [
  ...stringInts(name),
  program.version,
  program.code.length,
  ...program.code,
  program.rules.length,
  ...program.rules.flatMap(stringInts),
  ...(program.params.length === 0
    ? []
    : [
        -1,
        program.params.length,
        ...program.params.flatMap((p) => [
          ...stringInts(p.name),
          p.value,
          p.min,
          p.max,
          p.values.length,
          ...p.values.flatMap(stringInts),
        ]),
      ]),
];

/** A fingerprint of the program table: names in order, with each program's code, rule labels and params. */
export function hashPrograms(programs: Programs): string {
  return hashInts(
    Object.keys(programs)
      .sort()
      .flatMap((name) => programInts(name, programs[name] as Program)),
  );
}

/** A fingerprint of one program under its name, so a snapshot can say which programs it ran. */
export const hashProgram = (name: string, program: Program): string =>
  hashInts(programInts(name, program));

/**
 * A fingerprint of the monster kinds: names in order, with each one's numbers.
 * A kind that walks at STEP_TICKS hashes as kinds did before they had a
 * `step`, so snapshots saved then still match; any other step follows its
 * numbers as -1 and the step. Nothing else can stand there (the next kind's
 * name starts with its length), so the two forms never read the same. In the
 * same way, a kind that is not level-1 fodder adds -3, its rank's place in
 * RANKS and its level.
 */
export function hashKinds(kinds: Kinds): string {
  return hashInts(
    Object.keys(kinds)
      .sort()
      .flatMap((name) => {
        const kind = kinds[name] as Kind;
        const step = kind.step ?? STEP_TICKS;
        const rank = kind.rank ?? "fodder";
        const level = kind.level ?? 1;
        return [
          ...stringInts(name),
          kind.hp,
          kind.damage,
          kind.windup,
          kind.recovery,
          kind.reach,
          ...(step === STEP_TICKS ? [] : [-1, step]),
          ...(rank === "fodder" && level === 1 ? [] : [-3, RANK_NAMES.indexOf(rank), level]),
        ];
      }),
  );
}

/** A fingerprint of everything that decides the world's future. */
export function hashWorld(world: World): string {
  return hashStateAs(world, printsOf(world));
}

/** The fingerprints of a world's ground and content, as a snapshot of it stores them. */
export interface Prints {
  readonly map: string;
  readonly programs: string;
  readonly kinds: string;
}

export const printsOf = (world: World): Prints => ({
  map: hashAtlas(world.atlas),
  programs: hashPrograms(world.programs),
  kinds: hashKinds(world.kinds),
});

/**
 * The hash of a world's state with its ground and content given by their
 * fingerprints only. `adopt` uses it to check a snapshot taken with content it
 * no longer has; the world's own atlas, programs and kinds are not read.
 */
export function hashStateAs(world: World, prints: Prints): string {
  const { rng } = world;
  return hashInts([
    ...stringInts(prints.map),
    ...stringInts(prints.programs),
    ...stringInts(prints.kinds),
    // The tick outgrows 32 bits after some years of uptime, so both halves are hashed.
    ...halves(world.tick),
    rng.a,
    rng.b,
    rng.c,
    rng.d,
    world.nextActorId,
    world.actors.length,
    ...world.actors.flatMap((a) => [
      a.id,
      ...stringInts(a.name),
      a.x,
      a.y,
      a.fromX,
      a.fromY,
      a.moveTicksLeft,
      a.wait,
      a.blocked,
      a.path.length,
      ...a.path.flatMap((p) => [p.x, p.y]),
      ...stringInts(a.program),
      ...a.memory,
      a.rule,
      a.fault,
      ...stringInts(a.kind),
      a.hp,
      a.windup,
      a.recover,
      a.stalled,
      ...a.xp,
      ...a.bag,
      ...a.bank,
      a.deaths,
      FAMILIES.indexOf(a.weapon as Family),
      a.aim,
      a.knockX,
      a.knockY,
      a.flask,
      a.kills,
      ...STATUS_FIELDS.map((field) => a.status[field]),
      ...ordersInts(a),
      a.level,
      a.pack,
      a.carry,
      a.place,
      a.xpRest,
      a.dealt.length,
      ...a.dealt.flat(),
      a.rolls,
      a.post,
      a.spot,
      ...halves(a.watch),
      ...haulInts(a),
      ...(a.kind === ADVENTURER ? equippedInts(a.equipped) : []),
      ...(a.rampWaitSince === undefined ? [] : [-1, a.rampWaitSince]),
      ...(a.work ? [-2, ...a.work] : []),
      ...(a.worked.length ? [-3, a.worked.length, ...a.worked.flat()] : []),
      ...rescueInts(a),
      ...(a.siege ? [-9] : []),
      ...(a.side === undefined ? [] : [-11, a.side]),
      ...(a.landingRecord ? [-10, ...landingRecordInts(a.landingRecord)] : []),
    ]),
    world.marks.length,
    ...world.marks.flatMap((m) => [m.x, m.y, m.by]),
    world.nodes.length,
    ...world.nodes.flatMap((n) => [n.left, ...halves(n.back)]),
    world.arrows.length,
    ...world.arrows.flatMap((r) => [r.by, r.x, r.y, r.aim, r.left, r.blow, r.crit ? 1 : 0]),
    ...(world.cycle ? [1, ...cycleInts(world.cycle)] : [0]),
    ...(world.plate ? [1, ...plateInts(world.plate)] : [0]),
    ...dropsInts(world),
    ...lostInts(world),
    // Nothing while no monster is falling back, which leaves an older save's hash intact.
    ...retreatInts(world),
    // An empty hold leaves the hash of an older save intact.
    ...(world.holdSalvage === 0 ? [] : [-1, world.holdSalvage]),
    ...(world.raid ? raidInts(world.raid) : []),
    ...(world.shield ? [-2, ...shieldInts(world.shield)] : []),
  ]);
}

/**
 * Version 13 was the walking city's first: the deck, the cycle and the
 * landing. 14 has the monsters laid on a landing: each actor's level, pack,
 * carry and place, the plate, and the landing's far level and extra dens.
 * 15 has the damage each citizen has done a monster (`dealt`). 16 has the
 * turns each den owes (`owed`). 17 has the monsters killed on the landing
 * (`Plate.kills`). 18 has the hundredths of experience each citizen keeps
 * (`xpRest`). 19 has what kills dropped (`drops`, `nextDrop`), the generator
 * drops draw from (`loot`) and the elite rolls each citizen has had (`rolls`).
 * 20 has where each citizen stands aboard (`post`, `spot`, `watch`). 21 has
 * each citizen's bag, banked loot and pay for carrying (`haul`, `banked`,
 * `paid`) and the horde's lost list (`lost`). 22 has each citizen's worn
 * items (`equipped`). 23 adds landing work, opened chests and banked ore.
 * 24 has the transit raid and the city hold.
 * 25 records downs, aid, winch lines and their bundles.
 * 26 adds siege survivors and the landing's lift-off tally.
 * 27 replaces each citizen's banked item list with what is still unopened,
 * the stash, the kits, the rack and the worn kit (haul.ts), each left out
 * while empty (`bankedOut`). An older bank's items are read as unopened, and
 * opened when the citizen can next act aboard.
 * 28 has the larger hull (26 by 8, 30 by 8), its lee and the larger landings
 * (landing.ts). A city saved by 22 to 27 is refused; a world of one map from
 * those versions is read as before.
 * 29 has the shield and its siege (`shield`, siege.ts), each siege swarm on
 * the plate, and where each citizen last came into the bubble (`side`). A
 * city saved by 28 is refused, since its landing has no shield to resume.
 * Snapshots before 13 are of the camp world, and are refused.
 *
 * Some fields are saved and hashed only while they are set, so a save
 * without them reads back and hashes as before and the version stays: the
 * monsters falling back after a lift-off (`retreat`) and the ramp citizens
 * are still walking off (`Cycle.boarding`). An older build refuses a save
 * that has either, by its stored hash for `retreat` and its map's hash for
 * `boarding`.
 */
export const SNAPSHOT_VERSION = 29;

export class SnapshotError extends Error {
  override name = "SnapshotError";
}

/**
 * The world as text. The ground is not stored, only its fingerprint: a
 * city's is worked out again from its cycle. `byProgram` holds a fingerprint
 * of each program by name, so that `adopt` can tell which programs changed;
 * it is not part of the hash.
 *
 * Every object's keys are written sorted, so the text depends only on what
 * the world holds: a haul entry made by a pickup and the same entry read
 * back from a snapshot are written alike, and so is an actor whose optional
 * fields were set in a different order. Fields are read back by name, so
 * snapshots written before keys were sorted load the same.
 */
export function snapshot(world: World): string {
  return JSON.stringify(savedOf(world), keysSorted);
}

/** A `JSON.stringify` replacer that writes a plain object's keys in sorted order. */
function keysSorted(_key: string, value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const entries = Object.entries(value);
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries);
}

/** A blow as a viewer is sent it: what one frame needs to draw it, and nothing else. */
export interface Blow {
  /** Who struck, and whom. */
  readonly by: number;
  readonly target: number;
  /** The hitpoints it took off. */
  readonly amount: number;
  readonly crit: boolean;
  /** The damage type that did most of it. */
  readonly type: DamageType;
  /** An arc's shocked monster, which the arc is drawn from; a blow struck by `by` itself has none. */
  readonly arcFrom?: number;
}
/** The blows among a tick's events, in the order they landed, arcs among them. */
export const blowsOf = (events: readonly WorldEvent[]): Blow[] =>
  events.flatMap((e) =>
    e.type === "hit"
      ? [
          {
            by: e.actor,
            target: e.target,
            amount: e.damage,
            crit: e.crit,
            type: e.damageType,
            ...(e.arcFrom === undefined ? {} : { arcFrom: e.arcFrom }),
          },
        ]
      : [],
  );

/**
 * A knockback as a viewer is sent it: who was pushed, by whom, and the tiles
 * it went from and to, which are the same when it moved less than a tile or
 * was stopped at once. What is left under a tile is on the actor, as
 * `knockX` and `knockY`.
 */
export interface Knock {
  readonly by: number;
  readonly target: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly x: number;
  readonly y: number;
  /** A wall or a body stopped it short. */
  readonly stopped: boolean;
}

/** The knockbacks among a tick's events, in the order they happened. */
export const knocksOf = (events: readonly WorldEvent[]): Knock[] =>
  events.flatMap((e) =>
    e.type === "knock"
      ? [
          {
            by: e.by,
            target: e.actor,
            fromX: e.fromX,
            fromY: e.fromY,
            x: e.x,
            y: e.y,
            stopped: e.stopped,
          },
        ]
      : [],
  );

/**
 * A drop that fell this tick, as a viewer is sent it: where, what kind, whose,
 * and the item's name ("" for a stack). A drop taken on the tick it fell is
 * on no ground the viewer is sent, so this is all it ever learns of it.
 */
export interface Fall {
  readonly drop: number;
  readonly x: number;
  readonly y: number;
  readonly kind: DropKind;
  readonly owner: number;
  readonly name: string;
  readonly chest?: number;
}

/** A drop picked up this tick, as a viewer is sent it: by whom, and for whom. */
export interface Take {
  readonly actor: number;
  readonly drop: number;
  readonly kind: CarriedKind;
  readonly owner: number;
}

/** The drops that fell this tick, including items already picked up or banked. */
export const fallsOf = (events: readonly WorldEvent[]): Fall[] =>
  events.flatMap((e) =>
    e.type === "drop"
      ? [
          {
            drop: e.drop,
            x: e.x,
            y: e.y,
            kind: e.kind,
            owner: e.actor,
            name: e.name,
            ...(e.chest === undefined ? {} : { chest: e.chest }),
          },
        ]
      : [],
  );

/** The pickups among a tick's events, in the order they happened. */
export const takesOf = (events: readonly WorldEvent[]): Take[] =>
  events.flatMap((e) =>
    e.type === "pickup" ? [{ actor: e.actor, drop: e.drop, kind: e.kind, owner: e.owner }] : [],
  );

/**
 * What the world server sends a viewer after each tick: the snapshot, with the
 * tick's blows, knockbacks, falls and pickups beside it, and the beat the city is in (null
 * on a world of one map). The state holds the cycle: the city's size, the
 * landing it sets down on and the ticks of its beats, from which `readMessage`
 * works out the deck or the landing the world stands on. Arrows in flight are
 * in the world itself. The orders a viewer draws nothing from are left out
 * (`unsentOrders`): each citizen's account and tokens, the flag of a citizen
 * with none, and every monster's orders. The hash is that of the world with
 * those at the values `readMessage` puts back, so a message is checked as a
 * snapshot is, and `restore` refuses one.
 */
export function viewerMessage(
  world: World,
  blows: readonly Blow[],
  knocks: readonly Knock[] = [],
  falls: readonly Fall[] = [],
  takes: readonly Take[] = [],
  calls: readonly number[] = [],
  aidWalks: readonly number[] = [],
  boarded: readonly number[] = [],
): string {
  return JSON.stringify(
    viewerData(world, { blows, knocks, falls, takes, calls, aidWalks, boarded }),
  );
}

/** What a tick gave that a viewer message carries beside the world. */
export interface Happened {
  readonly blows: readonly Blow[];
  readonly knocks: readonly Knock[];
  readonly falls: readonly Fall[];
  readonly takes: readonly Take[];
  readonly calls: readonly number[];
  readonly aidWalks: readonly number[];
  readonly boarded: readonly number[];
}

/** The orders and laid fields a viewer is not sent for `a`, at the values `readMessage` puts back. */
export const unsentOf = (a: Actor, programs: Programs): Partial<Actor> => ({
  ...unsentOrders(a.kind === ADVENTURER, a.flag !== FLAG_NONE, programs[a.program]),
  ...(a.pack > 0 ? laidUnsent(a.kind) : {}),
});

/** The tick's happenings as a viewer message lists them: the lists left out while empty. */
export const happenedFields = (happened: Happened): Record<string, unknown> => {
  const { blows, knocks, falls, takes, calls, aidWalks, boarded } = happened;
  return {
    blows,
    knocks,
    falls,
    takes,
    ...(calls.length === 0 ? {} : { calls }),
    ...(aidWalks.length === 0 ? {} : { aidWalks }),
    ...(boarded.length === 0 ? {} : { boarded }),
  };
};

/** `viewerMessage` before it is written out. */
export function viewerData(world: World, happened: Happened): Record<string, unknown> {
  const unsent = world.actors.map((a) => unsentOf(a, world.programs));
  const seen = savedOf({
    ...world,
    actors: world.actors.map((a, i) => ({ ...a, ...unsent[i] })),
  });
  const actors = world.actors.map((a, i) => {
    const sent: Record<string, unknown> = { ...a };
    for (const key of Object.keys(unsent[i] as object)) delete sent[key];
    if (Object.hasOwn(sent, "banked")) sent.banked = bankedOut(a.banked);
    return sent;
  });
  const { blows, knocks, falls, takes, calls, aidWalks, boarded } = happenedFields(happened);
  return {
    ...seen,
    state: { ...seen.state, actors },
    beat: beat(world),
    blows,
    knocks,
    falls,
    takes,
    ...(world.raid ? { raidCrews: raidCrews(world) } : {}),
    ...(calls === undefined ? {} : { calls }),
    ...(aidWalks === undefined ? {} : { aidWalks }),
    ...(boarded === undefined ? {} : { boarded }),
    ramp: rampView(world),
    tally: liftTally(world),
  };
}

/** Ramp state and the break's cue, in simulation ticks. */
export interface RampView {
  readonly phase: RampPhase;
  readonly blocker: number | null;
  readonly breakAt: number | null;
  readonly liftAt: number | null;
  readonly horn: boolean;
}

function rampView(world: World): RampView | undefined {
  const phase = rampPhase(world);
  if (phase === 0 || !world.cycle) return undefined;
  const broke = world.cycle.broke;
  return {
    phase,
    blocker: rampBlocker(world)?.id ?? null,
    breakAt: broke || null,
    liftAt: broke > 0 ? liftAt(world.cycle) : null,
    horn: broke === world.tick,
  };
}

/** The viewer message for a tick that gave `events`: `viewerMessage` with everything from them. */
export const tickMessage = (world: World, events: readonly WorldEvent[]): string =>
  JSON.stringify(viewerData(world, happenedOf(events)));

/** What a viewer message carries from a tick's events. */
export const happenedOf = (events: readonly WorldEvent[]): Happened => ({
  blows: blowsOf(events),
  knocks: knocksOf(events),
  falls: fallsOf(events),
  takes: takesOf(events),
  calls: events.flatMap((event) => (event.type === "call" ? [event.actor] : [])),
  aidWalks: events.flatMap((event) =>
    event.type === "decide" && event.action === "revive" ? [event.actor] : [],
  ),
  boarded: events.flatMap((event) => (event.type === "boarded" ? [event.actor] : [])),
});

/**
 * The fields of a laid monster that never change from what `addMonster`
 * gives it, which a viewer message leaves out (`viewerMessage`): a landing
 * holds up to 700, and these are most of each one's size. Its statuses are
 * sent, since hits change them.
 */
function laidUnsent(kind: string): Partial<Actor> {
  return {
    name: kind,
    blocked: 0,
    program: "",
    memory: new Array<number>(MEMORY_SLOTS).fill(0),
    rule: -1,
    fault: 0,
    stalled: 0,
    xp: noXp(),
    bag: emptyBag(),
    bank: emptyBank(),
    deaths: 0,
    weapon: "",
    flask: 0,
    kills: 0,
    carry: 0,
    place: 0,
    xpRest: 0,
    rolls: 0,
    haul: [],
    work: null,
    worked: [],
    banked: emptyBanked(),
    equipped: emptyEquipped(),
    paid: 0,
    post: -1,
    spot: -1,
    watch: 0,
  };
}

/** A viewer message's actors with the orders it leaves out put back, as `viewerMessage` hashed them. */
function withUnsent(saved: Saved, programs: Programs): Saved {
  const { state } = saved;
  if (typeof state !== "object" || state === null) return saved;
  const { actors } = state as Record<string, unknown>;
  if (!Array.isArray(actors)) return saved;
  const filled = actors.map((item: unknown) => {
    if (typeof item !== "object" || item === null) return item;
    const { kind, program, pack } = item as Record<string, unknown>;
    const table =
      typeof program === "string" && Object.hasOwn(programs, program)
        ? programs[program]
        : undefined;
    // What the message has stands; a full snapshot has every field, and a
    // citizen with a flag is sent all of it.
    const laid = isInt32(pack) && pack > 0 && typeof kind === "string" ? laidUnsent(kind) : {};
    return { ...unsentOrders(kind === ADVENTURER, false, table), ...laid, ...item };
  });
  return { ...saved, state: { ...state, actors: filled } };
}

/** A viewer message read: the world, and the blows, knockbacks, falls and pickups of the tick that made it. */
export interface Message {
  readonly world: World;
  readonly blows: readonly Blow[];
  readonly knocks: readonly Knock[];
  readonly falls: readonly Fall[];
  readonly takes: readonly Take[];
  readonly raidCrews?: readonly (readonly number[])[];
  /** Citizens whose chatter asked for them or whose order was accepted on this tick. */
  readonly calls?: readonly number[];
  /** Citizens whose program tried to go to or help a fallen neighbour on this tick. */
  readonly aidWalks?: readonly number[];
  /** Citizens who reached the ramp on this break tick. */
  readonly boarded?: readonly number[];
  readonly ramp?: RampView;
  readonly tally?: LiftTally;
}

/**
 * Reads a viewer message as `restore` reads a snapshot, refusing the same
 * things, once the orders it leaves out are put back. Blows and knockbacks
 * that are not as `viewerMessage` writes them are left out; a plain snapshot
 * has none, and is read as it is. The beat is worked out from the world
 * (`beat`), so it is not read back.
 */
export function readMessage(
  text: string,
  ground: TileMap | Atlas | null,
  programs: Programs = {},
  kinds: Kinds = {},
): Message {
  return readMessageData(parseJson(text), ground, programs, kinds);
}

/** `readMessage` of a message already parsed from JSON. */
export function readMessageData(
  data: unknown,
  ground: TileMap | Atlas | null,
  programs: Programs = {},
  kinds: Kinds = {},
): Message {
  const saved = withUnsent(savedFrom(data), programs);
  return messageOf(restoreSaved(saved, ground, programs, kinds, true), data);
}

/**
 * A viewer message's world with the tick's happenings read from `data`, those
 * not as `viewerMessage` writes them left out, and what is worked out from
 * the world (the raid's crews, the ramp and the tally) beside them.
 */
export function messageOf(world: World, data: unknown): Message {
  const { blows, knocks, falls, takes, calls, aidWalks, boarded } = data as Record<string, unknown>;
  const ramp = rampView(world);
  const tally = liftTally(world);
  return {
    world,
    blows: Array.isArray(blows) ? blows.filter(isBlow) : [],
    knocks: Array.isArray(knocks) ? knocks.filter(isKnock) : [],
    falls: Array.isArray(falls) ? falls.filter(isFall) : [],
    takes: Array.isArray(takes) ? takes.filter(isTake) : [],
    ...(world.raid ? { raidCrews: raidCrews(world) } : {}),
    ...(Array.isArray(calls) ? { calls: calls.filter((id) => isInt32(id) && id >= 0) } : {}),
    ...(Array.isArray(aidWalks)
      ? { aidWalks: aidWalks.filter((id) => isInt32(id) && id > 0) }
      : {}),
    ...(Array.isArray(boarded) && ramp?.breakAt
      ? { boarded: boarded.filter((id) => isInt32(id) && id > 0) }
      : {}),
    ...(ramp ? { ramp } : {}),
    ...(tally ? { tally } : {}),
  };
}

const isDropKind = (raw: unknown): raw is DropKind => DROP_KINDS.includes(raw as DropKind);
const isFall = (raw: unknown): raw is Fall => {
  if (typeof raw !== "object" || raw === null) return false;
  const { drop, x, y, kind, owner, name, chest } = raw as Record<string, unknown>;
  return (
    [drop, x, y, owner].every(isInt32) &&
    isDropKind(kind) &&
    typeof name === "string" &&
    name.length <= 200 &&
    (chest === undefined || (isInt32(chest) && chest >= 0))
  );
};
const isTake = (raw: unknown): raw is Take => {
  if (typeof raw !== "object" || raw === null) return false;
  const { actor, drop, kind, owner } = raw as Record<string, unknown>;
  return [actor, drop, owner].every(isInt32) && (kind === "ore" || isDropKind(kind));
};

const isKnock = (raw: unknown): raw is Knock => {
  if (typeof raw !== "object" || raw === null) return false;
  const { by, target, fromX, fromY, x, y, stopped } = raw as Record<string, unknown>;
  return [by, target, fromX, fromY, x, y].every(isInt32) && typeof stopped === "boolean";
};
const isBlow = (raw: unknown): raw is Blow => {
  if (typeof raw !== "object" || raw === null) return false;
  const { by, target, amount, crit, type, arcFrom } = raw as Record<string, unknown>;
  return (
    isInt32(by) &&
    isInt32(target) &&
    isInt32(amount) &&
    typeof crit === "boolean" &&
    DAMAGE_TYPES.includes(type as DamageType) &&
    (arcFrom === undefined || isInt32(arcFrom))
  );
};

function savedOf(world: World) {
  const { atlas, programs, kinds, ...state } = world;
  return {
    version: SNAPSHOT_VERSION,
    map: hashAtlas(atlas),
    programs: hashPrograms(programs),
    byProgram: Object.fromEntries(
      Object.keys(programs)
        .sort()
        .map((name) => [name, hashProgram(name, programs[name] as Program)]),
    ),
    kinds: hashKinds(kinds),
    hash: hashWorld(world),
    state: { ...state, actors: state.actors.map((a) => ({ ...a, banked: bankedOut(a.banked) })) },
  };
}

/** A snapshot's text, parsed, with its version checked and nothing else. */
export interface Saved {
  readonly version: number;
  readonly map: unknown;
  readonly programs: unknown;
  readonly byProgram: unknown;
  readonly kinds: unknown;
  readonly hash: unknown;
  readonly state: unknown;
}

/** Parses a snapshot and checks its version. Throws a SnapshotError if either fails. */
export const parseSnapshot = (text: string): Saved => savedFrom(parseJson(text));

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new SnapshotError("snapshot is not valid JSON");
  }
}

function savedFrom(data: unknown): Saved {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new SnapshotError("snapshot is not an object");
  }
  const { version, map, programs, byProgram, kinds, hash, state } = data as Record<string, unknown>;
  // A city before 28 stood on the 13 by 6 or 15 by 6 hull, whose deck posts
  // and landings no longer exist (decision 0072). A world of one map is read
  // as before.
  if (
    typeof version === "number" &&
    version >= 22 &&
    version < SNAPSHOT_VERSION &&
    snapshotRecord(state) &&
    state.cycle !== null
  )
    throw new SnapshotError(
      version === 28
        ? "snapshot version 28 is of a city before the shield was built; a new city starts in its place"
        : `snapshot version ${version} is of a city on the smaller hull; a new city starts in its place`,
    );
  if (version === 22 || version === 23) {
    const previous = addPlaces(version === 22 ? addLandingWork(state) : state);
    return {
      version,
      map,
      programs,
      byProgram,
      kinds,
      hash,
      state: snapshotRecord(previous) ? { ...previous, raid: null, holdSalvage: 0 } : previous,
    };
  }
  // Fields added after v24 are optional and leave older hashes intact.
  if (version === 24 || version === 25 || version === 26)
    return { version, map, programs, byProgram, kinds, hash, state: addPlaces(state) };
  if (version === 27 || version === 28)
    return { version, map, programs, byProgram, kinds, hash, state };
  if (version !== SNAPSHOT_VERSION) {
    const old =
      typeof version === "number" && Number.isInteger(version) && version >= 1 && version < 13;
    // Version 13 cities have no laid monsters, and none may be laid mid-landing (decision 0041).
    // Version 14 monsters have no `dealt`, so their kills could not be split (decision 0043).
    // Version 15 dens keep no count of the turns they owe (decision 0045).
    // A version 16 landing kept no count of its kills (decision 0042).
    // Version 17 citizens kept no hundredths of experience (decision 0047).
    // Version 18 citizens had no count of their elite rolls, so a first roll could not be told.
    // Version 19 citizens held no place aboard.
    // Version 20 citizens carried nothing, so drops on the ground had nobody to take them home.
    throw new SnapshotError(
      old
        ? `snapshot version ${version} is of the camp world, which this build no longer runs; a new city starts in its place`
        : version === 13
          ? "snapshot version 13 is of a city before monsters were laid on its landings; a new city starts in its place"
          : version === 14
            ? "snapshot version 14 is of a city whose monsters kept no record of who damaged them; a new city starts in its place"
            : version === 15
              ? "snapshot version 15 is of a city whose dens kept no count of the turns they owed; a new city starts in its place"
              : version === 16
                ? "snapshot version 16 is of a city whose landings kept no count of their kills; a new city starts in its place"
                : version === 17
                  ? "snapshot version 17 is of a city whose citizens kept no hundredths of experience; a new city starts in its place"
                  : version === 18
                    ? "snapshot version 18 is of a city before kills dropped anything; a new city starts in its place"
                    : version === 19
                      ? "snapshot version 19 is of a city whose citizens held no posts aboard; a new city starts in its place"
                      : version === 20
                        ? "snapshot version 20 is of a city whose citizens carried nothing home; a new city starts in its place"
                        : version === 21
                          ? "snapshot version 21 is of a city whose citizens wore none of their loot; a new city starts in its place"
                          : `snapshot version ${show(version)} is not ${SNAPSHOT_VERSION}`,
    );
  }
  return { version, map, programs, byProgram, kinds, hash, state };
}

const snapshotRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A bank from before version 27 has its items as unopened and empty places (`withPlaces`), which leaves its hash intact. */
function addPlaces(raw: unknown): unknown {
  if (!snapshotRecord(raw) || !Array.isArray(raw.actors)) return raw;
  return {
    ...raw,
    actors: raw.actors.map((actor: unknown) =>
      snapshotRecord(actor) ? { ...actor, banked: withPlaces(actor.banked) } : actor,
    ),
  };
}

/** A version-22 landing has yet to be worked. The added empty fields leave its hash intact. */
function addLandingWork(raw: unknown): unknown {
  if (!snapshotRecord(raw) || !Array.isArray(raw.actors)) return raw;
  return {
    ...raw,
    plate: snapshotRecord(raw.plate) ? { ...raw.plate, opened: [] } : raw.plate,
    actors: raw.actors.map((actor: unknown) =>
      snapshotRecord(actor) && snapshotRecord(actor.banked)
        ? { ...actor, work: null, worked: [], banked: { ...actor.banked, ore: 0 } }
        : actor,
    ),
  };
}

/**
 * The ground a saved world stands on: a city's, worked out from the cycle in
 * its state, or the map passed in for a world of one map. Throws a
 * SnapshotError if the state is neither, or is of a world of one map and no
 * map is passed.
 */
export function savedGround(state: unknown, ground: TileMap | Atlas | null): Atlas {
  if (typeof state !== "object" || state === null)
    throw new SnapshotError("snapshot contents are damaged");
  const { cycle, tick } = state as Record<string, unknown>;
  if (cycle === null) {
    if (!ground) throw new SnapshotError("snapshot is of a world on one map, and no map was given");
    return atlasOf(ground);
  }
  if (typeof tick !== "number" || !Number.isSafeInteger(tick) || tick < 0)
    throw new SnapshotError("snapshot contents are damaged");
  const read = readCycle(cycle, tick);
  if (!read) throw new SnapshotError("snapshot contents are damaged");
  return groundOf(read, tick);
}

/** Whether a snapshot was taken on this ground. */
export const savedMapMatches = (saved: Saved, atlas: Atlas): boolean =>
  saved.map === hashAtlas(atlas);

/**
 * Rebuilds a world from a snapshot and the content it was taken with.
 * Refuses, with a SnapshotError, anything it cannot be sure it reads
 * correctly: another version, another map, other programs or monster kinds,
 * or contents that do not hash to what was saved. Throws a ProgramError or
 * KindError instead if the content passed in is itself invalid. A city's
 * ground comes from its own state, so `ground` is passed only for a world of
 * one map, and is null for a city. This is the strict path, which tests and
 * the viewer use; `adopt` carries a world over to content that has changed.
 */
export const restore = (
  text: string,
  ground: TileMap | Atlas | null,
  programs: Programs = {},
  kinds: Kinds = {},
): World => restoreSaved(parseSnapshot(text), ground, programs, kinds);

/** `seen`: a viewer message, whose citizens have no account (see `readOrders`). */
function restoreSaved(
  saved: Saved,
  ground: TileMap | Atlas | null,
  programs: Programs,
  kinds: Kinds,
  seen = false,
): World {
  const { map: mapHash, programs: programsHash, kinds: kindsHash, hash, state } = saved;
  const table = checkPrograms(programs);
  if (programsHash !== hashPrograms(table)) {
    throw new SnapshotError("snapshot was taken with different programs");
  }
  const kindTable = checkKinds(kinds);
  if (kindsHash !== hashKinds(kindTable)) {
    throw new SnapshotError("snapshot was taken with different monster kinds");
  }
  const atlas = savedGround(state, ground);
  if (typeof mapHash !== "string" || !savedMapMatches(saved, atlas))
    throw new SnapshotError("snapshot was taken on a different map");
  const world = readState(state, atlas, table, kindTable, seen);
  if (
    !world ||
    hashStateAs(world, { map: mapHash, programs: programsHash, kinds: kindsHash }) !== hash
  )
    throw new SnapshotError("snapshot contents are damaged");
  return world;
}

/** A copy of `value` if it is a list of `length` whole numbers from 0 to `most`, else null. */
function counts(value: unknown, length: number, most: number): number[] | null {
  const list = plainList(value, length);
  if (!list || list.length !== length) return null;
  if (!list.every((n) => isInt32(n) && n >= 0 && n <= most)) return null;
  return (list as number[]).map((n) => n | 0);
}

/**
 * A copy of the world's node states if `value` is one per node of the atlas,
 * each with between 0 and its kind's yield left, standing (`back` 0) while it
 * has any, and otherwise due back within its regrow time after `tick`; else null.
 */
function readNodes(value: unknown, atlas: Atlas, tick: number): NodeState[] | null {
  const list = plainList(value, atlas.nodes.length);
  if (!list || list.length !== atlas.nodes.length) return null;
  const nodes: NodeState[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!isPlainObject(item)) return null;
    const left = own(item, "left");
    const back = own(item, "back");
    const kind = NODE_KINDS[(atlas.nodes[i] as (typeof atlas.nodes)[number]).kind - 1] as NodeKind;
    if (!isInt32(left) || left < 0 || left > kind.yield) return null;
    if (typeof back !== "number" || !Number.isSafeInteger(back)) return null;
    if (left > 0 ? back !== 0 : back <= tick || back > tick + kind.regrow) return null;
    nodes.push({ left, back });
  }
  return nodes;
}

/**
 * A copy of a monster's `dealt` if `value` is `[id, hitpoints]` pairs with ids
 * rising from 1 and under `nextActorId`, and each at least 1; else null. That
 * each id is a citizen's is checked once every actor is read.
 */
function readDealt(value: unknown, nextActorId: number): [number, number][] | null {
  const list = plainList(value, nextActorId);
  if (!list) return null;
  const dealt: [number, number][] = [];
  let last = 0;
  for (const item of list) {
    const pair = plainList(item, 2);
    if (pair?.length !== 2) return null;
    const [id, amount] = pair;
    if (!isInt32(id) || id <= last || id >= nextActorId) return null;
    if (!isInt32(amount) || amount < 1) return null;
    dealt.push([id, amount]);
    last = id;
  }
  return dealt;
}

const MAX_WAIT_TICKS = 1_000_000;

/**
 * Rebuilds world state field by field, or returns null if anything is not what
 * a world could hold. The hash alone is not trusted for this: it folds every
 * value to 32 bits, so it cannot tell a number from a string that reads the same.
 * `atlas` is the ground the state stands on (`savedGround`).
 * `seen` reads a viewer message's world, whose citizens have no account.
 */
export function readState(
  raw: unknown,
  atlas: Atlas,
  programs: Programs,
  kinds: Kinds,
  seen = false,
): World | null {
  if (typeof raw !== "object" || raw === null) return null;
  const {
    tick,
    rng,
    nextActorId,
    actors,
    marks,
    nodes: rawNodes,
    arrows: rawArrows,
    cycle: rawCycle,
    plate: rawPlate,
    raid: rawRaid,
    holdSalvage,
    drops: rawDrops,
    nextDrop: rawNextDrop,
    loot: rawLoot,
    lost: rawLost,
    retreat: rawRetreat,
    shield: rawShield,
  } = raw as Record<string, unknown>;
  if (typeof tick !== "number" || !Number.isSafeInteger(tick) || tick < 0) return null;
  let cycle: Cycle | null = null;
  if (rawCycle !== null) {
    cycle = readCycle(rawCycle, tick);
    if (!cycle || hashAtlas(groundOf(cycle, tick)) !== hashAtlas(atlas)) return null;
  }
  if (!isInt32(holdSalvage) || holdSalvage < 0 || holdSalvage > (cycle ? BANKED_MOST : 0))
    return null;
  const nodes = readNodes(rawNodes, atlas, tick);
  if (!nodes) return null;
  // Ids are handed out in order and monsters leave, so ids rise and stay below the next one.
  if (!Array.isArray(actors) || !Array.isArray(marks)) return null;
  if (!isInt32(nextActorId) || nextActorId < 1) return null;
  if (typeof rng !== "object" || rng === null) return null;
  const { a, b, c, d } = rng as Record<string, unknown>;
  if (!isInt32(a) || !isInt32(b) || !isInt32(c) || !isInt32(d)) return null;
  // A plate stands on a landing from legs-plant to lift-off, and only then.
  let plate: Plate | null = null;
  let sites: ReturnType<typeof workSites> = [];
  const onLanding = cycle !== null && landed(cycle, tick);
  if (onLanding !== (rawPlate !== null)) return null;
  if (cycle && onLanding) {
    const landing = landingFor(cycle.city, cycle.landing);
    plate = readPlate(rawPlate, landing, nextActorId, tick, cycle.start + LEGS_PLANT);
    if (!plate) return null;
    sites = workSites(landing);
  }

  const world: World = {
    atlas,
    programs,
    kinds,
    tick,
    rng: { a, b, c, d },
    nextActorId,
    actors: [],
    marks: [],
    nodes,
    arrows: [],
    cycle,
    plate,
    raid: null,
    holdSalvage,
    drops: [],
    nextDrop: 1,
    loot: { a: 0, b: 0, c: 0, d: 0 },
    lost: [],
  };
  // The shield stands from legs-plant to lift-off, and only then.
  if (onLanding !== (rawShield !== undefined)) return null;
  if (cycle && onLanding) {
    const shield = readShield(rawShield, cycle, tick, nextActorId);
    if (!shield) return null;
    // The pool is empty from the break on, and only then.
    if (cycle.broke > 0 !== (shield.pool === 0)) return null;
    world.shield = shield;
  }
  let lastId = 0;
  for (const item of actors as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const {
      id,
      name,
      x,
      y,
      fromX,
      fromY,
      moveTicksLeft,
      path,
      wait,
      blocked,
      rampWaitSince,
      siege,
      side,
      landingRecord: rawRecord,
      program,
      memory,
      rule,
      fault,
      kind,
      hp,
      windup,
      recover,
      stalled,
      xp: rawXp,
      bag: rawBag,
      bank: rawBank,
      deaths,
      weapon,
      aim,
      knockX,
      knockY,
      flask,
      kills,
      status: rawStatus,
      level,
      pack,
      carry,
      place,
      xpRest,
      dealt: rawDealt,
      rolls,
      haul: rawHaul,
      work: rawWork,
      worked: rawWorked,
      banked: rawBanked,
      equipped: rawEquipped,
      paid,
      post,
      spot,
      watch,
    } = item as Record<string, unknown>;
    // An adventurer holds a weapon of one of the families, and a monster none.
    if (kind === ADVENTURER ? !FAMILIES.includes(weapon as Family) : weapon !== "") return null;
    // A monster strikes along the four axes only.
    if (!isInt32(aim) || aim < 0 || aim >= DIRECTIONS.length) return null;
    if (kind !== ADVENTURER && aim % 2 !== 0) return null;
    const under = (n: unknown): boolean => isInt32(n) && Math.abs(n) < QUARTERS_PER_TILE;
    if (!under(knockX) || !under(knockY)) return null;
    if (!isInt32(flask) || flask < 0 || flask > (kind === ADVENTURER ? FLASK_DRINKS : 0))
      return null;
    if (!isInt32(kills) || kills < 0 || kills >= KILLS_PER_DRINK) return null;
    if ((kind !== ADVENTURER || flask === FLASK_DRINKS) && kills !== 0) return null;
    const xp = counts(rawXp, SKILLS.length, MAX_XP);
    const bag = counts(rawBag, BAG_SLOTS, GOODS.length);
    const bank = counts(rawBank, GOODS.length, MAX_BANKED);
    if (!xp || !bag || !bank) return null;
    // A monster has no skills and carries and keeps nothing.
    if (kind !== ADVENTURER && [...xp, ...bag, ...bank].some((n) => n !== 0)) return null;
    // A monster that dies leaves the world, so only an adventurer counts deaths.
    if (!isInt32(deaths) || deaths < 0 || deaths > MAX_DEATHS) return null;
    if (kind !== ADVENTURER && deaths !== 0) return null;
    if (!isInt32(id) || id <= lastId || id >= nextActorId) return null;
    lastId = id;
    if (typeof kind !== "string") return null;
    if (!isInt32(level) || !isInt32(pack) || pack < 0) return null;
    // A laid monster is of a rank's kind, at a level of its own, in a pack on the plate.
    const laidOne = pack > 0;
    const boarder = isBoarder({ kind, pack, level });
    if (laidOne) {
      if (!isLaid(kind) || level < 1 || level > MOST_KIND_LEVEL) return null;
      if (!plate?.packs.some((p) => p.id === pack)) return null;
    } else if (boarder) {
      if (!cycle || landed(cycle, tick) || level > MOST_KIND_LEVEL) return null;
    } else {
      if (level !== 0) return null;
      if (kind !== ADVENTURER && !Object.hasOwn(kinds, kind)) return null;
    }
    const adventurer = kind === ADVENTURER;
    // Only a citizen has a share to carry between landings.
    if (!isInt32(carry) || !isInt32(place)) return null;
    if (adventurer ? carry < 0 || carry > 99 || place < 0 || place > 9 : carry !== 0 || place !== 0)
      return null;
    // Only a citizen keeps hundredths of experience, and never a whole point of them.
    if (!isInt32(xpRest) || (adventurer ? xpRest < 0 || xpRest > 99 : xpRest !== 0)) return null;
    // Only a citizen is given elite rolls.
    if (!isInt32(rolls) || (adventurer ? rolls < 0 || rolls > ROLLS_COUNTED : rolls !== 0))
      return null;
    // Only a citizen carries, wears or banks gear and is paid for carrying.
    if (!isInt32(id)) return null;
    const haul = readHaul(rawHaul, id);
    const arms = levelFor(xp[MELEE] as number);
    const equipped = readEquipped(rawEquipped, weapon as Family | "", arms);
    const banked = equipped ? readBanked(rawBanked, equipped, arms) : null;
    if (!haul || !banked || !equipped || (paid !== 0 && paid !== 1)) return null;
    const keepsNothing =
      haul.length === 0 &&
      paid === 0 &&
      bankedCount({ banked }) === 0 &&
      banked.next === 0 &&
      banked.chosen === 0;
    if (!adventurer && !keepsNothing) return null;
    // Which seats are held, and by whom, is checked once every actor is read (`postsFit`).
    if (!isInt32(post) || !isInt32(spot)) return null;
    if (typeof watch !== "number" || !Number.isSafeInteger(watch) || watch < 0 || watch > tick)
      return null;
    if (!adventurer && watch !== 0) return null;
    // Only a monster is damaged by citizens for a kill's experience.
    const dealt = readDealt(rawDealt, nextActorId);
    if (!dealt || (adventurer && dealt.length > 0)) return null;
    const ground = (px: number, py: number): boolean => walkable(atlas, px, py);
    const stepped = (p: Point, q: Point): boolean => linked(atlas, p.x, p.y, q.x, q.y);
    const numbers = adventurer
      ? citizenKind(levelFor(xp[HITPOINTS] as number))
      : laidOne
        ? laidKind(kind as Rank, level)
        : boarder
          ? boarderKind(kind as "pack" | "elite", level)
          : (kinds[kind] as Kind);
    const lasts = statusTicksFor(adventurer, numbers.rank);
    const status = readStatus(rawStatus, nextActorId, lasts, adventurer);
    if (!status) return null;
    // A blow takes longest at Arms 1, and half as long again begun chilled. A
    // citizen's save may hold a blow begun at the times before #794.
    const longest =
      kind === ADVENTURER
        ? {
            windup: Math.max(
              WEAPONS[weapon as Family].windup,
              BLOW_TIMES_BEFORE_794[weapon as Family].windup,
            ),
            recovery: Math.max(
              WEAPONS[weapon as Family].recovery,
              BLOW_TIMES_BEFORE_794[weapon as Family].recovery,
            ),
          }
        : numbers;
    if (!isInt32(hp) || hp < 0 || hp > numbers.hp) return null;
    if (!isInt32(windup) || windup < 0 || windup > slowed(longest.windup)) return null;
    if (!isInt32(recover) || recover < 0 || recover > slowed(longest.recovery)) return null;
    if (windup > 0 && recover > 0) return null;
    if (typeof name !== "string" || name.length < 1 || name.length > MAX_NAME_LENGTH) return null;
    if (!isInt32(x) || !isInt32(y) || !isInt32(fromX) || !isInt32(fromY)) return null;
    if (!ground(x, y) || !ground(fromX, fromY)) return null;
    const stepLength = slowed(ladenStep(numbers.step ?? STEP_TICKS, slotsOf(haul)));
    if (!isInt32(moveTicksLeft) || moveTicksLeft < 0 || moveTicksLeft > stepLength) return null;
    const here = { x, y };
    const worked = readWorked(rawWorked, adventurer ? sites : []);
    const work = adventurer ? readWork(rawWork, sites, world, here) : null;
    if (!worked || (rawWork !== null && !work)) return null;
    const from = { x: fromX, y: fromY };
    if (moveTicksLeft === 0 ? fromX !== x || fromY !== y : !stepped(from, here)) return null;
    if (!isInt32(wait) || wait < 0 || wait > MAX_WAIT_TICKS) return null;
    if (!isInt32(blocked) || blocked < 0 || blocked >= 2 * BLOCKED_PATIENCE_TICKS) return null;
    if (!isInt32(stalled) || stalled < 0 || stalled > MAX_STALLED) return null;
    if (!Array.isArray(path) || path.length > atlas.open.length) return null;
    if (work && (path.length || moveTicksLeft || windup || recover || wait)) return null;
    const steps: Point[] = [];
    let at: Point = here;
    for (const stepTo of path as unknown[]) {
      if (typeof stepTo !== "object" || stepTo === null) return null;
      const { x: sx, y: sy } = stepTo as Record<string, unknown>;
      if (!isInt32(sx) || !isInt32(sy) || !ground(sx, sy)) return null;
      const next = { x: sx, y: sy };
      if (!stepped(at, next)) return null;
      steps.push(next);
      at = next;
    }
    // The blocked count only runs while there is a path to wait on.
    if (steps.length === 0 && blocked !== 0) return null;
    if (
      rampWaitSince !== undefined &&
      (!adventurer ||
        !cycle ||
        !isInt32(rampWaitSince) ||
        rampWaitSince < RAMP_DOWN ||
        rampWaitSince > tick - cycle.start ||
        tick - cycle.start >= SIGHTING ||
        steps.length === 0 ||
        !onDeck(world, x, y))
    )
      return null;
    // An attack is only begun standing still with nowhere to go.
    if (windup > 0 && (steps.length > 0 || moveTicksLeft > 0)) return null;
    // A laid monster runs no program: its pack decides for it.
    if (typeof program !== "string") return null;
    if (laidOne || boarder ? program !== "" : !Object.hasOwn(programs, program)) return null;
    const table = laidOne || boarder ? NO_PROGRAM : (programs[program] as Program);
    if (!Array.isArray(memory) || memory.length !== MEMORY_SLOTS || !memory.every(isInt32))
      return null;
    if (!isInt32(rule) || rule < -1 || rule >= table.rules.length) {
      return null;
    }
    if (!isInt32(fault) || fault < 0 || fault >= FAULTS.length) return null;
    const orders = readOrders(
      item as Record<string, unknown>,
      adventurer,
      table,
      atlas,
      tick,
      seen,
    );
    if (!orders) return null;
    const actor: Actor = {
      ...orders,
      id,
      name,
      x,
      y,
      fromX,
      fromY,
      moveTicksLeft,
      path: steps,
      wait,
      blocked,
      ...(rampWaitSince === undefined ? {} : { rampWaitSince }),
      program,
      memory: [...memory],
      rule,
      fault,
      kind,
      hp,
      windup,
      recover,
      stalled,
      xp,
      bag,
      bank,
      deaths,
      weapon: weapon as Family | "",
      aim,
      knockX: knockX as number,
      knockY: knockY as number,
      flask,
      kills,
      status,
      level,
      pack,
      carry,
      place,
      xpRest,
      dealt,
      rolls,
      haul,
      work,
      worked,
      banked,
      equipped,
      paid: paid as number,
      post,
      spot,
      watch,
    };
    if (!readRescue(world, actor, item as Record<string, unknown>)) return null;
    if (siege !== undefined) {
      if (siege !== true || adventurer || !cycle || !onLanding || tick < siegeAt(cycle))
        return null;
      actor.siege = true;
    }
    if (side !== undefined) {
      if (!adventurer || !onLanding || !isInt32(side) || side < 0 || side > 0xffff) return null;
      actor.side = side;
    }
    if (rawRecord !== undefined) {
      if (!adventurer || !cycle || (!onLanding && cycle.lastLift === undefined)) return null;
      const record = readLandingRecord(rawRecord);
      if (!record) return null;
      actor.landingRecord = record;
    }
    world.actors.push(actor);
  }
  if (!postsFit(world)) return null;
  // A city berths no more citizens than it has room for.
  const citizens = new Set(world.actors.filter((a) => a.kind === ADVENTURER).map((a) => a.id));
  if (cycle && citizens.size > BERTHS) return null;
  // Only `adopt` takes a citizen out of the world, and it drops that citizen's parts first.
  if (world.actors.some((a) => a.dealt.some(([id]) => !citizens.has(id)))) return null;
  if (world.actors.some((a) => a.haul.some((c) => !citizens.has(c.owner)))) return null;
  const helping = new Set<number>();
  for (const helper of world.actors) {
    if (!helper.aid) continue;
    const body = world.actors.find((a) => a.id === helper.aid?.target);
    if (!body || !aiding(world, helper, body) || helping.has(body.id)) return null;
    helping.add(body.id);
  }
  const lost = readLost(rawLost, citizens);
  if (!lost) return null;
  world.lost = lost;
  // Monsters fall back from a lift-off to the next legs-plant, and none is an actor too.
  if (rawRetreat !== undefined) {
    const retreat =
      cycle && afterLift(cycle, tick) ? readRetreat(rawRetreat, nextActorId, kinds) : null;
    const ids = new Set(world.actors.map((a) => a.id));
    if (!retreat || retreat.some((m) => ids.has(m.id))) return null;
    world.retreat = retreat;
  }
  if (plate && !plateFits(plate, world.actors)) return null;
  if (rawRaid !== null) {
    world.raid = readRaid(rawRaid, world);
    if (!world.raid) return null;
  } else if (world.actors.some(isBoarder)) return null;
  if (
    cycle &&
    !landed(cycle, tick) &&
    world.actors.some((a) => a.kind !== ADVENTURER && !isBoarder(a))
  )
    return null;
  // Only adventurers share a tile, and up to three fodder; a laid monster stands in its pocket.
  const onTile = new Map<number, Actor[]>();
  for (const actor of world.actors) {
    if (!mayStand(world, actor, actor.x, actor.y)) return null;
    const key = (actor.y - atlas.top) * atlas.width + (actor.x - atlas.left);
    const here = onTile.get(key);
    if (here) here.push(actor);
    else onTile.set(key, [actor]);
  }
  for (const here of onTile.values()) {
    if (
      here.filter(laidFodder).length > FODDER_PER_TILE ||
      here.filter(isBoarder).length > BOARDERS_PER_TILE
    )
      return null;
    if (here.some((a) => here.some((b) => blocks(a, b)))) return null;
  }
  // Every mark belongs to an actor in wind-up, and an actor in wind-up has
  // exactly the marks of its blow, the way it aims, from where it stands.
  const marksOf = new Map<number, Point[]>();
  for (const item of marks as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const { x, y, by } = item as Record<string, unknown>;
    if (!isInt32(x) || !isInt32(y) || !isInt32(by)) return null;
    const attacker = world.actors.find((actor) => actor.id === by);
    if (!attacker || attacker.windup === 0) return null;
    // One attack's marks are stored together.
    const last = world.marks.at(-1);
    if (marksOf.has(by) && last?.by !== by) return null;
    marksOf.set(by, [...(marksOf.get(by) ?? []), { x, y }]);
    addMark(world, { x, y, by });
  }
  const same = (a: readonly Point[], b: readonly Point[]): boolean =>
    a.length === b.length && a.every((p, i) => p.x === b[i]?.x && p.y === b[i]?.y);
  // A blow is begun only where it reaches some tile, but one knocked back
  // against a wall in its wind-up may reach none and have no marks.
  for (const actor of world.actors) {
    if (actor.windup === 0) continue;
    if (!same(marksOf.get(actor.id) ?? [], blowTiles(world, actor, actor.aim))) return null;
  }
  if (!flagsHold(world.actors)) return null;
  // `join` gives an account one citizen, and an order goes to the first it finds.
  const owned = world.actors.filter((a) => a.account !== "").map((a) => a.account);
  if (new Set(owned).size !== owned.length) return null;
  const arrows = readArrows(rawArrows, world);
  if (!arrows) return null;
  world.arrows = arrows;
  const ground = readDrops(rawDrops, rawNextDrop, rawLoot, tick, citizens, (x, y) =>
    walkable(atlas, x, y),
  );
  if (!ground) return null;
  // Lift-off leaves whatever is on the landing behind, so in transit nothing lies on the deck.
  if (cycle && !landed(cycle, tick) && ground.drops.length > 0) return null;
  world.drops = ground.drops;
  world.nextDrop = ground.nextDrop;
  world.loot = ground.loot;
  return world;
}

/**
 * A copy of an actor's status if `value` is one a world could hold on an
 * actor whose statuses last `ticks`, else null: whole counts, none below 0,
 * a burn's numbers 0 while it does not burn, its setter an id handed out
 * already, and everything `statusFits` asks of it.
 */
function readStatus(
  value: unknown,
  nextActorId: number,
  ticks: number,
  citizen: boolean,
): Status | null {
  if (!isPlainObject(value)) return null;
  const status = noStatus();
  for (const field of STATUS_FIELDS) {
    const n = own(value, field);
    if (!isInt32(n) || n < 0) return null;
    status[field] = n;
  }
  if (status.burnDamage > MOST_DAMAGE || status.burnBy >= nextActorId) return null;
  if (
    status.burn === 0 &&
    (status.burnDamage !== 0 || status.burnBy !== 0 || status.burnJumps !== 0)
  )
    return null;
  if (status.burn > 0 && status.burnBy < 1) return null;
  return statusFits(status, ticks, citizen) ? status : null;
}

/** The base blow at the highest Arms, which no arrow is loosed harder than. */
const HARDEST_BLOW = blow(MAX_LEVEL);

/**
 * The arrows in flight if `value` lists them as a world could hold them, each
 * loosed by an adventurer in it who holds a bow, over ground, no harder than
 * the blow of the highest Arms. A shooter looses one at most every
 * SHORTEST_BLOW ticks and it flies ARROW_RANGE, so no more than that many are
 * in flight for each. A weapon is never changed, so whoever loosed an arrow
 * still holds the bow.
 */
function readArrows(value: unknown, world: World): Arrow[] | null {
  const shooters = new Set(
    world.actors.filter((a) => a.kind === ADVENTURER && a.weapon === "bow").map((a) => a.id),
  );
  const list = plainList(value, shooters.size * ARROW_RANGE);
  if (!list) return null;
  const arrows: Arrow[] = [];
  for (const item of list) {
    if (!isPlainObject(item)) return null;
    const by = own(item, "by");
    const x = own(item, "x");
    const y = own(item, "y");
    const aim = own(item, "aim");
    const left = own(item, "left");
    const blow = own(item, "blow");
    const crit = own(item, "crit");
    if (!isInt32(by) || !shooters.has(by)) return null;
    if (!isInt32(x) || !isInt32(y) || !walkable(world.atlas, x, y)) return null;
    if (!isInt32(aim) || aim < 0 || aim >= DIRECTIONS.length) return null;
    if (!isInt32(left) || left < 1 || left > ARROW_RANGE) return null;
    if (!isInt32(blow) || blow < 0 || blow > HARDEST_BLOW || typeof crit !== "boolean") return null;
    arrows.push({ by, x, y, aim, left, blow, crit });
  }
  return arrows;
}
