// A live landing's feed: the world server's viewer messages (readMessage's
// Message, one each tick) turned into what landing.ts draws from. Citizens and
// monsters are keyed by their actor id. Between two messages an actor walking
// from one tile to the next is placed along the step, as the sim steps it.
// What has happened (hits, blows, shots, kills) is kept for as long as any of
// it can still be seen, and then forgotten, so a stream that runs for days
// keeps no more than a few seconds of it.
//
// Places are in tiles from the corner of the ground the world stands on (its
// atlas), so on a landing they are the landing map's own and in transit the
// deck's. Besides the feed it says who is aboard and where on the deck, the
// four counts of the corners, and the log's line. The ground's drops are its
// markers, and each citizen carries its bag and how much it slows its step.
// The message's falls and pickups start the log's loot lines, the dust where
// a pole leaves the ground and the pole raised on its taker's back
// (docs/art.md, section 10, Loot, rules 5 and 7). Across a gap in the ticks
// nothing is raised or logged, and what was waiting is dropped.
//
// Not here yet: burns, slams, thrusts and telegraphs, which the simulation
// does not have.

import {
  ABOARD,
  type Actor,
  ADVENTURER,
  type Atlas,
  bankedCount,
  beat,
  DIRECTIONS,
  type Drop,
  type DropKind,
  type Fall,
  frontOf,
  itemName,
  kindOf,
  LIFT_TALLY,
  LINE_SCALE,
  landed,
  landingFor,
  levelFor,
  type Message,
  mending,
  onLine,
  type PackState,
  SIGHTING,
  SKILLS,
  STEP_TICKS,
  slotsOf,
  stepTicks,
  type Terrain,
  TICKS_PER_SECOND,
  takenAt,
  terrainOf,
  WORK_TRIES,
  type WorkSite,
  type World,
  workSites,
} from "@idlin/sim";
import { restingMonsterLook } from "./beasts.ts";
import { fillOf, stepsOf } from "./citizen-sheet.ts";
import { INK } from "./draw.ts";
import {
  type CitizenNow,
  type Feed,
  firstFrom,
  type MonsterNow,
  type RestingLook,
} from "./feed.ts";
import { type Look, lookOf } from "./figure.ts";
import {
  ACID,
  ACT,
  ADD,
  ALERT,
  AWAKE,
  type Blow,
  type BodyAt,
  BRUTE,
  ELITE,
  type Fray,
  type Hit,
  HOUND,
  type Kill,
  MITE,
  REROLL,
  REST,
  type Shot,
  WAKE_DOWN,
  WAKE_UP,
  type Weapon,
} from "./fray.ts";
import { RARITY, SPILL_GONE } from "./fx.ts";
import { clamp, hash, lerp, mix } from "./geom.ts";

/** A tick, in seconds. */
const TICK = 1 / TICKS_PER_SECOND;
/** How long what has happened is kept: past the life of a kill's stain. */
const KEEP = SPILL_GONE + 2;
/** How a monster's rank is drawn. */
const DRAWN_AS = { fodder: MITE, pack: HOUND, brute: BRUTE, elite: ELITE } as const;
/**
 * Steps from the deck down to the ground: off the deck's edge onto the ramp, over its second tile,
 * and onto the ground. A citizen on the ramp is aboard, as the sim has it (`ABOARD`), and is drawn
 * the part of the way from its place on the drawn deck to its place on the ground that it has come.
 */
const RAMP_STEPS = 3;
/** How long a body knocked back is drawn thrown, in seconds. */
const THROWN = 0.7;
/** Each of the log's lines is up for this long, in seconds (docs/art.md, section 10, Loot, rule 5). */
const LOG_HOLD = 2;
/** The most lines that wait their turn behind the log's line. */
export const LOG_WAITING = 4;
/** Drawings a pole is raised on its taker after the pickup's: nine on the back, then its pennant. */
const RAISE_TICKS = 10;
/** A unique's pole is raised twice as long, with its slip. */
const UNIQUE_RAISE_TICKS = 20;
/** The log's ink for a label such as `down`. */
const LABEL_INK = 0x2f2621;
/** An item's name in the log: its rarity's colour, darkened to hold 4.5:1 on the paper (docs/art.md, section 11). */
const itemInk = (rarity: number): number => mix(RARITY[rarity] as number, INK, 0.38);
/** A drop's mark by its kind (fray.ts's Marker). */
const MARK: Readonly<Record<DropKind, number>> = {
  salvage: 0,
  magic: 1,
  rare: 2,
  unique: 3,
  reroll: REROLL,
  add: ADD,
  acid: ACID,
};
/** A monster with a citizen out this near, in tiles, is alert (docs/art.md, section 6). */
const ALERT_NEAR = 10;
/** Ticks a blow keeps a monster awake: two seconds. */
const STRUCK_TICKS = 2 * TICKS_PER_SECOND;
/** Brutes six columns apart can still read as one repeated pair across open ground. */
const REST_NEAR_X = 6;
const REST_NEAR_Y = 4;

interface RestingDrawing {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly look: RestingLook;
  readonly leader: boolean;
}

/** Start the search by id; give a neighbour a new silhouette first and a different facing too. */
function restingLook(
  id: number,
  kind: number,
  leader: boolean,
  neighbours: readonly RestingDrawing[],
): RestingLook {
  const builds = kind === HOUND ? 3 : 1;
  const count = builds * 4;
  const first = Math.floor(hash(id) * count);
  let best: RestingLook | undefined;
  let bestCost = Infinity;
  for (let i = 0; i < count; i++) {
    const variant = (first + i) % count;
    const look: RestingLook = {
      face: variant % 2 === 0 ? 1 : -1,
      pose: variant % 4 < 2 ? "lying" : "headUp",
      build: Math.floor(variant / 4),
    };
    const quiet = restingMonsterLook(look, leader ? ALERT : REST, leader);
    let cost = 0;
    for (const other of neighbours) {
      const sameBuild = other.look.build === look.build;
      const sameFace = other.look.face === look.face;
      const samePose = other.look.pose === look.pose;
      cost += (sameBuild && samePose ? 2 : 0) + (sameFace ? 1 : 0);
      // A sentinel's alert pose can copy a neighbour even when their assigned poses differ.
      const otherQuiet = restingMonsterLook(other.look, other.leader ? ALERT : REST, other.leader);
      if (sameBuild && sameFace && otherQuiet.pose === quiet.pose)
        cost += count * neighbours.length;
    }
    if (cost < bestCost) {
      best = look;
      bestCost = cost;
    }
  }
  return best as RestingLook;
}

/** How awake a monster's ink says it is, and since when it has been easing there. */
interface Wake {
  readonly from: number;
  readonly want: number;
  readonly since: number;
}

/** A wake at `t`: eased from `from` to `want`, up in WAKE_UP seconds and down in WAKE_DOWN. */
const wakeAt = (w: Wake, t: number): number => {
  const dt = Math.max(0, t - w.since);
  return w.want > w.from
    ? Math.min(w.want, w.from + (dt * AWAKE) / WAKE_UP)
    : Math.max(w.want, w.from - (dt * AWAKE) / WAKE_DOWN);
};

/**
 * How awake a monster is in the world as the sim has it (docs/art.md, section 6). Awake: it is
 * winding up or recovering from a blow, was struck in the last two seconds, or its pack is going
 * for a citizen within ten tiles. Alert: a citizen out is within ten tiles, its pack is going for
 * one farther off, or it leads its pack, which is the sentinel that shows one darker head. At
 * rest otherwise. A monster in no pack is awake walking with a citizen within ten tiles.
 */
export function wantWake(
  a: Actor,
  pack: PackState | undefined,
  out: readonly Actor[],
  struckTick: number | undefined,
  tick: number,
): number {
  if (a.windup > 0 || a.recover > 0) return AWAKE;
  if (struckTick !== undefined && tick - struckTick < STRUCK_TICKS) return AWAKE;
  const near = (c: Actor): boolean => Math.hypot(c.x - a.x, c.y - a.y) <= ALERT_NEAR;
  if (pack && pack.target !== 0) {
    const quarry = out.find((c) => c.id === pack.target);
    if (quarry) return near(quarry) ? AWAKE : ALERT;
  }
  const seen = out.some(near);
  if (seen && !pack && a.moveTicksLeft > 0) return AWAKE;
  if (seen || pack?.leader === a.id) return ALERT;
  return REST;
}

/** A citizen's look: the colours the game gives its id, and its chat username. */
export const lookFor = (actor: Actor): Look => ({ ...lookOf(actor.id), name: actor.name });

/** A citizen aboard at a moment, on the deck. */
export interface AboardNow {
  readonly id: number;
  readonly look: Look;
  /** Where on the deck, in tiles from its top-left tile's corner (a tile's middle is x + 0.5). */
  readonly x: number;
  readonly y: number;
  /** Walking from one deck tile to the next. */
  readonly walking: boolean;
  /** Lying aboard after a down, not up yet. */
  readonly resting: boolean;
  /** 1 facing the prow, -1 the stern. */
  readonly face: number;
  /** The seats it holds (deck.ts, `postsOf`): its post for the transit, and its spot on a landing; -1 for none. */
  readonly post: number;
  readonly spot: number;
  /** The tile it stands on or is stepping onto, the tile it steps from, and how much of the step it has done, 0 to 1. */
  readonly tileX: number;
  readonly tileY: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly done: number;
}

/** The log's one line: a username in its cloak colour, then what happened. */
export interface LogLine {
  readonly who: string;
  readonly rgb: number;
  readonly what: string;
  readonly whatRgb: number;
}

/**
 * A pole raised on its taker (docs/art.md, section 10, Loot, rule 7): the drop's id, its mark,
 * when it was planted (its drawings count from there), when it was taken and when it settles into
 * the bundle's pennant, on the viewer's clock; its kind, a unique's name, and which way the drop
 * lay from its taker (0 for its own tile).
 */
interface Raise {
  readonly seed: number;
  readonly rarity: number;
  readonly kind: DropKind;
  readonly fell: number;
  readonly from: number;
  readonly until: number;
  readonly name: string;
  readonly toward: number;
}

/** The marks that are raised when taken: rares, uniques, Adds and Acids. */
const RAISED: ReadonlySet<DropKind> = new Set(["rare", "unique", "add", "acid"]);
const LOOT_ORDER: readonly DropKind[] = [
  "salvage",
  "reroll",
  "magic",
  "add",
  "acid",
  "rare",
  "unique",
];
const STACK_NAME = { salvage: "Salvage", reroll: "Reroll", add: "Add", acid: "Acid" } as const;

export class MessageFeed implements Feed {
  readonly scripted = false;
  readonly hits: Hit[] = [];
  readonly blows: Blow[] = [];
  readonly shots: Shot[] = [];
  readonly kills: Kill[] = [];
  /** Monsters at the tick the black took them, at their last simulation footing. */
  private readonly drowned: { id: number; kind: number; x: number; y: number }[] = [];
  readonly markers: Fray["markers"] = [];
  bundles: NonNullable<Feed["bundles"]> = [];
  readonly burns: Fray["burns"] = [];
  readonly slams: Fray["slams"] = [];
  readonly thrusts: Fray["thrusts"] = [];
  readonly telegraphs: Fray["telegraphs"] = [];
  readonly chests: Feed["chests"] = [];
  worked: number[] = [];
  private sites: readonly WorkSite[] = [];
  private world: World | null = null;
  ramp: Message["ramp"];
  private tally: Message["tally"];
  /** When the last message came, on the viewer's clock in seconds. */
  private arrived = 0;
  /** Each actor's act as of the last message, and since when. */
  private readonly acts = new Map<number, { act: number; since: number }>();
  private readonly aidNames = new Map<number, number>();
  private readonly thrown = new Map<number, number>();
  private readonly looks = new Map<number, Look>();
  private readonly look: (actor: Actor) => Look;
  private citizensAt = Number.NaN;
  private citizensNow: CitizenNow[] = [];
  private monstersAt = Number.NaN;
  private monstersNow: MonsterNow[] = [];
  private readonly restingDrawings = new Map<number, RestingDrawing>();
  private readonly quarryFaces = new Map<number, 1 | -1>();
  /** The packs on the plate as of the last message, by id. */
  private packs = new Map<number, PackState>();
  /** Each monster's wake, and the tick each was last struck. */
  private readonly wakes = new Map<number, Wake>();
  private readonly struck = new Map<number, number>();
  private line: LogLine | null = null;
  private lineAt = Number.NEGATIVE_INFINITY;
  private raidLine = false;
  private lastOrdinaryLine: LogLine | null = null;
  private raidDrop: Fall | undefined;
  /** The lines waiting their turn, oldest first, uniques ahead of the rest. */
  private readonly waiting: { line: LogLine; unique: boolean; raid: boolean; drop?: Fall }[] = [];
  /** When each drop on the ground was planted, on the viewer's clock, by its id. */
  private readonly planted = new Map<number, { t: number; share?: 1 | -1 }>();
  /** The pole raised on each citizen, by its id. */
  private readonly raises = new Map<number, Raise>();
  private readonly calls = new Map<number, number>();
  /** Where a pole left the ground, for the one drawing of its dust. */
  readonly dusts: { t: number; x: number; y: number; seed: number }[] = [];
  /** Each citizen's bag and pace as of the last message, by id. */
  private readonly bags = new Map<number, Pick<CitizenNow, "bag" | "pace">>();
  /** How many ticks each citizen's ongoing step was given when it began. */
  private readonly stepLengths = new Map<number, number>();
  /**
   * Where the drawing of the city puts a citizen standing at (x, y) on the deck at `t` (world
   * tiles, as `aboard` gives them): the ground under it in tiles of the ground's map, and the
   * deck's height over that ground in tiles. Set by the scene that draws the city; without it, or
   * when it gives null, a citizen on the ramp is drawn on the ground.
   */
  deckSpot: ((x: number, y: number, t: number) => [number, number, number] | null) | null = null;

  constructor(look: (actor: Actor) => Look = lookFor) {
    this.look = look;
  }

  /** The world as the last message had it, or null before the first. */
  get latest(): World | null {
    return this.world;
  }

  /** When the last message came, on the viewer's clock. */
  get last(): number {
    return this.arrived;
  }

  drowning(t: number): readonly { id: number; kind: number; x: number; y: number }[] {
    return t + 1e-6 >= this.arrived && t + 1e-6 < this.arrived + TICK ? this.drowned : [];
  }

  called(t: number): number[] {
    return [...this.calls]
      .filter(([, since]) => t >= since && t < since + 6)
      .slice(0, 6)
      .map(([id]) => id);
  }

  /** The step's destination, then the tiles still in the simulation's path. */
  route(id: number): [number, number][] {
    const world = this.world;
    const actor = world?.actors.find((a) => a.id === id);
    if (!world || !actor || (actor.moveTicksLeft === 0 && actor.path.length === 0)) return [];
    const origin = corner(world.atlas);
    const path = actor.moveTicksLeft > 0 ? [actor, ...actor.path] : actor.path;
    return path.map(({ x, y }) => [x - origin.x + 0.5, y - origin.y + 0.5]);
  }

  /** Takes a message that came `at` seconds into the viewer's clock, which never runs backwards. */
  take(message: Message, at: number): void {
    const before = this.world;
    const world = message.world;
    const here = corner(world.atlas);
    const was = before ? corner(before.atlas) : here;
    const cycle = world.cycle;
    this.ramp = message.ramp;
    this.tally = message.tally;
    this.sites = world.plate && cycle ? workSites(landingFor(cycle.city, cycle.landing)) : [];
    const opened = new Set(world.plate?.opened);
    this.worked = this.sites.map((site) => Number(site.kind === "chest" && opened.has(site.chest)));
    const byId = new Map(world.actors.map((a) => [a.id, a]));
    for (const id of message.aidWalks ?? []) {
      const helper = byId.get(id);
      if (helper?.kind === ADVENTURER && (helper.path.length || helper.moveTicksLeft))
        this.aidNames.set(id, at + 2);
    }
    for (const [id, since] of this.calls)
      if (at >= since + 6 || byId.get(id)?.kind !== ADVENTURER) this.calls.delete(id);
    for (const id of message.calls ?? [])
      if (byId.get(id)?.kind === ADVENTURER) this.calls.set(id, at);
    const wasById = new Map((before?.actors ?? []).map((a) => [a.id, a]));
    const find = (id: number): Actor | undefined => byId.get(id) ?? wasById.get(id);
    // The message has an entry for each body struck. A striker deals one blow a tick, so its
    // entries are one blow: one number, the damage to everything it hit added up, and one stroke
    // (docs/art.md, section 10). Both go over the highest-ranked body struck, the first of those.
    const byStriker = new Map<number, Message["blows"][number][]>();
    for (const b of message.blows) {
      if (!find(b.target)) continue;
      const group = byStriker.get(b.by);
      if (group) group.push(b);
      else byStriker.set(b.by, [b]);
    }
    /** Each body struck this tick, and the way the blow that struck it went, for its kill. */
    const along = new Map<number, [number, number]>();
    for (const [by, group] of byStriker) {
      const striker = find(by);
      let main = find((group[0] as Message["blows"][number]).target) as Actor;
      let rank = Number.NEGATIVE_INFINITY;
      let value = 0;
      let crit = false;
      for (const b of group) {
        const target = find(b.target) as Actor;
        const r = target.kind === ADVENTURER ? -1 : drawnAs(world, target);
        if (r > rank) {
          rank = r;
          main = target;
        }
        value += b.amount;
        crit ||= b.crit;
        along.set(target.id, wayOf(striker, target));
      }
      const tx = main.x - here.x + 0.5;
      const ty = main.y - here.y + 0.5;
      const [dx, dy] = wayOf(striker, main);
      const citizen = striker?.kind === ADVENTURER;
      this.hits.push({
        t: at,
        x: tx,
        y: ty,
        dx,
        dy,
        value,
        crit,
        big: false,
        who: citizen && striker ? striker.id : -1,
        ax: tx,
        ay: ty,
        lift: main.kind === ADVENTURER ? 0.45 : 0.2,
      });
      if (citizen && striker)
        this.blows.push({
          who: striker.id,
          weapon: weaponOf(striker),
          start: at - TICK,
          contact: at,
          x: striker.x - here.x + 0.5,
          y: striker.y - here.y + 0.5,
          dx,
          dy,
          hits: group.length,
          value,
          crit,
          big: false,
        });
    }
    for (const k of message.knocks) this.thrown.set(k.target, at + THROWN);
    for (const b of message.blows) this.struck.set(b.target, world.tick);
    // The front takes monsters at their footing before anyone moves or strikes. A monster
    // gone on held ground joins the press. Other kills keep their combat stains.
    const lifted =
      before !== null && beat(before)?.beat === "break" && beat(world)?.beat === "transit";
    this.drowned.length = 0;
    if (before && world.tick === before.tick + 1 && !lifted) {
      const cycle = world.cycle;
      const tick = cycle ? world.tick - cycle.start : 0;
      const landing =
        cycle && world.plate && landed(cycle, world.tick) && tick >= SIGHTING
          ? landingFor(cycle.city, cycle.landing)
          : null;
      const front = landing && frontOf(landing);
      for (const a of before.actors) {
        if (a.kind === ADVENTURER || byId.has(a.id)) continue;
        const x = a.x - was.x + 0.5;
        const y = a.y - was.y + 0.5;
        const kind = drawnAs(before, a);
        if (landing && front && !a.siege) {
          const lx = a.x + landing.city.x;
          const ly = a.y + landing.city.y;
          if (lx >= 0 && ly >= 0 && lx < front.width && ly < front.height) {
            const broke = cycle?.broke ? cycle.broke - cycle.start : 0;
            if (takenAt(front, ly * front.width + lx, broke) <= tick) {
              if (a.hp > 0) this.drowned.push({ id: a.id, kind, x, y });
              continue;
            }
          }
        }
        const hit = this.hits.findLast((h) => h.x === x && h.y === y);
        const [dx, dy] = along.get(a.id) ?? [hit?.dx ?? 1, hit?.dy ?? 0];
        this.kills.push({
          t: at,
          x,
          y,
          dx,
          dy,
          kind,
          seed: a.id,
        });
      }
    }
    // Across a gap in the ticks, or a tick that went backwards (a restore), nothing that was
    // started is carried on: drop ids may have been used again.
    const next = before !== null && world.tick === before.tick + 1;
    if (!next) {
      this.planted.clear();
      this.raises.clear();
      this.dusts.length = 0;
      this.waiting.length = 0;
    }
    if (world.raid?.end !== 0 && before?.raid?.end === 0) {
      this.raidDrop = undefined;
      for (let i = this.waiting.length - 1; i >= 0; i--)
        if (this.waiting[i]?.raid) this.waiting.splice(i, 1);
      if (this.raidLine) {
        this.line = this.lastOrdinaryLine;
        this.raidLine = false;
      }
    }
    for (const id of message.boarded ?? []) {
      const actor = byId.get(id);
      if (actor)
        this.wait(
          { who: actor.name, rgb: this.lookOf(actor).cloak, what: "aboard", whatRgb: LABEL_INK },
          false,
        );
    }
    // A citizen struck down since the last message waits for the log.
    if (next)
      for (const a of world.actors) {
        const prior = wasById.get(a.id);
        if (a.kind === ADVENTURER && prior && a.deaths > prior.deaths) {
          const look = this.lookOf(a);
          this.wait({ who: a.name, rgb: look.cloak, what: "down", whatRgb: LABEL_INK }, false);
        } else if (a.down && a.winch && !prior?.winch) {
          this.wait(
            { who: a.name, rgb: this.lookOf(a).cloak, what: "on the winch", whatRgb: LABEL_INK },
            false,
          );
        } else if (prior?.down && !a.down && !prior.winch && !a.winch) {
          this.wait(
            { who: a.name, rgb: this.lookOf(a).cloak, what: "back up", whatRgb: LABEL_INK },
            false,
          );
        }
      }
    const falls = new Map(message.falls.map((f) => [f.drop, f]));
    if (next) {
      // A chest gets one line for its best share. Other rares and uniques queue as they fall.
      const best = new Map<number, Fall>();
      for (const f of message.falls) {
        if (f.chest === undefined) continue;
        const held = best.get(f.chest);
        if (!held || LOOT_ORDER.indexOf(f.kind) > LOOT_ORDER.indexOf(held.kind))
          best.set(f.chest, f);
      }
      for (const f of best.values()) {
        const owner = byId.get(f.owner);
        if (!owner) continue;
        const what = f.name || STACK_NAME[f.kind as keyof typeof STACK_NAME];
        if (what)
          this.wait(
            {
              who: owner.name,
              rgb: this.lookOf(owner).cloak,
              what,
              whatRgb: itemInk(MARK[f.kind]),
            },
            f.kind === "unique",
          );
      }
      for (const f of message.falls) {
        if (f.chest !== undefined) continue;
        const owner = byId.get(f.owner);
        const raid = f.kind !== "rare" && f.kind !== "unique";
        if (!owner || (world.raid?.end !== 0 && raid)) continue;
        const name = f.name || STACK_NAME[f.kind as keyof typeof STACK_NAME];
        if (!name) continue;
        const r = MARK[f.kind];
        this.wait(
          { who: owner.name, rgb: this.lookOf(owner).cloak, what: name, whatRgb: itemInk(r) },
          r === 3,
          raid,
          world.raid?.end === 0 ? f : undefined,
        );
      }
      // A pickup takes the pole out of the ground, leaving its dust for a drawing, and raises it
      // on its taker. A drop that fell and was taken this tick was never in the ground.
      const lay = new Map((before?.drops ?? []).map((d) => [d.id, d]));
      for (const tk of message.takes) {
        if (tk.kind === "ore") continue;
        const fall = falls.get(tk.drop);
        const lying = lay.get(tk.drop);
        const place = lying ?? fall;
        if (!place || lying?.bundle) continue;
        const x = place.x - here.x + 0.5;
        const y = place.y - here.y + 0.5;
        this.dusts.push({ t: at, x, y, seed: tk.drop });
        const taker = byId.get(tk.actor);
        if (!taker || !RAISED.has(tk.kind)) continue;
        const held = this.raises.get(taker.id);
        if (held && held.until > at && held.kind === "unique" && tk.kind === "rare") continue;
        const ticks = tk.kind === "unique" ? UNIQUE_RAISE_TICKS : RAISE_TICKS;
        const name =
          tk.kind === "unique"
            ? (fall?.name ?? (lying?.item ? itemName(lying.item) : ""))
            : (fall?.name ?? "");
        this.raises.set(taker.id, {
          seed: tk.drop,
          rarity: MARK[tk.kind],
          kind: tk.kind,
          fell: this.planted.get(tk.drop)?.t ?? at,
          from: at,
          until: at + ticks * TICK,
          name,
          toward: Math.sign(place.x - taker.x),
        });
      }
    }
    // A raise ends early when its citizen is gone, down or thrown, or the item has left its bag.
    const knocked = new Set(message.knocks.map((k) => k.target));
    for (const [id, r] of this.raises) {
      const a = byId.get(id);
      if (
        !a ||
        r.until <= at ||
        a.hp <= 0 ||
        knocked.has(id) ||
        !a.haul.some((c) => c.kind === r.kind)
      )
        this.raises.delete(id);
    }
    while (this.dusts.length > 0 && (this.dusts[0] as { t: number }).t < at - 1) this.dusts.shift();
    // The ground's drops, each planted where its monster died on the tick it fell. One already
    // down when the page opens, or across a gap in the messages, is drawn planted as long ago as
    // it fell.
    this.markers.length = 0;
    const onGround = new Set<number>();
    const bundles = new Map<number, Drop[]>();
    for (const drop of world.drops) {
      if (drop.bundle) {
        const id = drop.bundle.id;
        const entries = bundles.get(id);
        if (entries) entries.push(drop);
        else bundles.set(id, [drop]);
        continue;
      }
      if (drop.kind === "ore") continue;
      onGround.add(drop.id);
      let planted = this.planted.get(drop.id);
      if (!planted) {
        const chest = falls.get(drop.id)?.chest;
        const site =
          chest === undefined
            ? undefined
            : this.sites.find((s) => s.kind === "chest" && s.chest === chest);
        planted = {
          t: next ? at : at - Math.max(0, world.tick - drop.tick) * TICK,
          ...(site ? { share: drop.x < site.x ? -1 : 1 } : {}),
        };
        this.planted.set(drop.id, planted);
      }
      this.markers.push({
        ...planted,
        x: drop.x - here.x + 0.5 + (planted.share ?? 0) * 0.75,
        y: drop.y - here.y + (planted.share ? 0.9 : 0.5),
        rarity: MARK[drop.kind],
        seed: drop.id,
        ...(drop.kind === "unique" && drop.item ? { name: itemName(drop.item) } : {}),
      });
    }
    this.bundles = [...bundles].flatMap(([id, entries]) => {
      const first = entries[0] as Drop;
      const owner = byId.get(first.bundle?.by ?? 0);
      if (!owner) return [];
      return [
        {
          id,
          x: first.x - here.x + 0.5,
          y: first.y - here.y + 0.5,
          look: this.lookOf(owner),
          haul: {
            fill: fillOf(slotsOf(entries.map((e) => ({ ...e, count: e.bundle?.count ?? 1 })))),
            pennants: entries.flatMap((e) =>
              e.kind === "rare" || e.kind === "unique" ? [MARK[e.kind]] : [],
            ),
          },
        },
      ];
    });
    for (const id of [...this.planted.keys()]) if (!onGround.has(id)) this.planted.delete(id);
    const first = this.waiting[0];
    if (first && at - this.lineAt >= LOG_HOLD - 1e-6) {
      this.line = first.line;
      this.lineAt = at;
      this.raidDrop = world.raid?.end === 0 ? first.drop : undefined;
      this.raidLine = first.raid;
      if (!first.raid) this.lastOrdinaryLine = first.line;
      this.waiting.shift();
    }
    // What each citizen carries home, and how its step is slowed by it.
    const paces = new Map([...this.bags].map(([id, b]) => [id, b.pace ?? 1]));
    this.bags.clear();
    if (!next) this.stepLengths.clear();
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const paceTicks = stepTicks(world, a);
      const prior = wasById.get(a.id);
      if (a.moveTicksLeft === 0) this.stepLengths.delete(a.id);
      else if (
        !this.stepLengths.has(a.id) ||
        !prior ||
        a.moveTicksLeft > prior.moveTicksLeft ||
        a.fromX !== prior.fromX ||
        a.fromY !== prior.fromY ||
        a.x !== prior.x ||
        a.y !== prior.y
      ) {
        // A new step's countdown gives its full length. After a reconnect the viewer may
        // first see a step already in progress, so fall back to its current pace.
        const length = next && prior ? a.moveTicksLeft : Math.max(a.moveTicksLeft, paceTicks);
        this.stepLengths.set(a.id, length);
      }
      const pennants = a.haul.flatMap((c) =>
        c.kind === "rare" || c.kind === "unique" ? [MARK[c.kind]] : [],
      );
      for (const [site, tries] of a.worked)
        this.worked[site] = Math.max(this.worked[site] ?? 0, tries / WORK_TRIES);
      this.bags.set(a.id, {
        bag: {
          slots: slotsOf(a.haul),
          pennants,
          ...(a.haul.some((c) => c.kind === "ore") ? { ore: true } : {}),
        },
        pace: (kindOf(world, a).step ?? STEP_TICKS) / paceTicks,
      });
    }
    for (const id of this.stepLengths.keys()) if (!this.bags.has(id)) this.stepLengths.delete(id);
    // Arrows in flight, each across the tile it is over toward the next, over the tick.
    for (const arrow of world.arrows) {
      const [ax, ay] = DIRECTIONS[arrow.aim] ?? [1, 0];
      const by = find(arrow.by);
      this.shots.push({
        who: arrow.by,
        rgb: by ? this.lookOf(by).cloak : 0x2f2621,
        weapon: "bow",
        t0: at,
        t1: at + TICK,
        x0: arrow.x - here.x + 0.5,
        y0: arrow.y - here.y + 0.5,
        z0: 0.6,
        x1: arrow.x - here.x + 0.5 + ax,
        y1: arrow.y - here.y + 0.5 + ay,
      });
    }
    // What each is doing, and since when, so a swing or a step starts where it should.
    // A walk whose pace changes keeps its place in the cycle: its start moves so that the time
    // walked at the new pace comes to the same phase (citizenPose times the cycle from `since`).
    for (const a of world.actors) {
      const act = actOf(a, world);
      const held = this.acts.get(a.id);
      if (a.aid) this.aidNames.set(a.id, at + 2);
      if (!held || held.act !== act) this.acts.set(a.id, { act, since: at });
      else if (act === ACT.walk) {
        const was = paces.get(a.id) ?? 1;
        const now = this.bags.get(a.id)?.pace ?? 1;
        if (was !== now && now > 0)
          this.acts.set(a.id, { act, since: at - ((at - held.since) * was) / now });
      }
    }
    for (const id of [...this.acts.keys()]) if (!byId.has(id)) this.acts.delete(id);
    for (const [id, until] of this.aidNames)
      if (until <= at || !byId.has(id)) this.aidNames.delete(id);
    for (const [id, until] of this.thrown) if (until < at) this.thrown.delete(id);
    for (const id of [...this.looks.keys()]) if (!byId.has(id)) this.looks.delete(id);
    // How awake each monster is, from the world as it now is; one first seen starts there.
    this.packs = new Map((world.plate?.packs ?? []).map((p) => [p.id, p]));
    const out = world.actors.filter(
      (a) => a.kind === ADVENTURER && a.hp > 0 && actOf(a, world) !== ACT.aboard,
    );
    for (const id of this.restingDrawings.keys())
      if (!byId.has(id)) this.restingDrawings.delete(id);
    this.quarryFaces.clear();
    const newResters: Actor[] = [];
    for (const a of world.actors) {
      if (a.kind === ADVENTURER || a.hp <= 0) continue;
      const pack = a.pack > 0 ? this.packs.get(a.pack) : undefined;
      const want = wantWake(a, pack, out, this.struck.get(a.id), world.tick);
      if (drawnAs(world, a) !== MITE) {
        if (!this.restingDrawings.has(a.id)) newResters.push(a);
        if (want >= ALERT) {
          // Use the pack's target first. An alert monster without a target looks at the closest
          // citizen it sees. In the same column it can keep its resting facing.
          let quarry = pack?.target ? out.find((c) => c.id === pack.target) : undefined;
          if (!quarry) {
            let near = ALERT_NEAR;
            for (const c of out) {
              const distance = Math.hypot(c.x - a.x, c.y - a.y);
              if (distance > near) continue;
              near = distance;
              quarry = c;
            }
          }
          if (quarry && quarry.x !== a.x) this.quarryFaces.set(a.id, quarry.x > a.x ? 1 : -1);
        }
      }
      const held = this.wakes.get(a.id);
      if (!held) this.wakes.set(a.id, { from: want, want, since: at });
      else if (held.want !== want)
        this.wakes.set(a.id, { from: wakeAt(held, at), want, since: at });
    }
    // Compare the tiles where monsters first appeared. A fight can move or wake their neighbours
    // without changing an assigned drawing. Assign a new wave in id order before drawing it.
    newResters.sort((a, b) => a.id - b.id);
    for (const a of newResters) {
      const kind = drawnAs(world, a);
      const leader = a.pack > 0 && this.packs.get(a.pack)?.leader === a.id;
      const neighbours: RestingDrawing[] = [];
      for (const b of this.restingDrawings.values()) {
        if (
          kind === b.kind &&
          Math.abs(a.x - b.x) <= REST_NEAR_X &&
          Math.abs(a.y - b.y) <= REST_NEAR_Y
        )
          neighbours.push(b);
      }
      this.restingDrawings.set(a.id, {
        kind,
        x: a.x,
        y: a.y,
        leader,
        look: restingLook(a.id, kind, leader, neighbours),
      });
    }
    for (const id of [...this.wakes.keys()]) if (!byId.has(id)) this.wakes.delete(id);
    for (const [id, tick] of this.struck)
      if (!byId.has(id) || world.tick - tick >= STRUCK_TICKS) this.struck.delete(id);
    this.world = world;
    this.arrived = at;
    this.citizensAt = Number.NaN;
    this.monstersAt = Number.NaN;
    this.forget(at - KEEP);
  }

  /**
   * Puts a line in the log's queue (docs/art.md, section 10, Loot, rule 5): a unique ahead of
   * every rare and `down` waiting, the rest at the back. With four waiting a rare or a `down` is
   * not named, and a unique takes the place of the newest that is not a unique.
   */
  private wait(line: LogLine, unique: boolean, raid = false, drop?: Fall): void {
    const q = this.waiting;
    if (q.length >= LOG_WAITING) {
      const newest = unique ? q.findLastIndex((w) => !w.unique) : -1;
      if (newest < 0) return;
      q.splice(newest, 1);
    }
    const ahead = unique ? q.findIndex((w) => !w.unique) : -1;
    const entry = { line, unique, raid, ...(drop ? { drop } : {}) };
    if (ahead < 0) q.push(entry);
    else q.splice(ahead, 0, entry);
  }

  private forget(before: number): void {
    const drop = <T>(list: T[], at: (e: T) => number): void => {
      const n = firstFrom(list, before, at);
      if (n > 0) list.splice(0, n);
    };
    drop(this.hits, (h) => h.t);
    drop(this.blows, (b) => b.contact);
    drop(this.shots, (s) => s.t1);
    drop(this.kills, (k) => k.t);
  }

  private lookOf(actor: Actor): Look {
    const level = levelFor(actor.xp[HITPOINTS] ?? 0);
    const { coat, weapon } = actor.equipped;
    const sheetKit = {
      family: actor.weapon || null,
      ...stepsOf(level, coat?.level, weapon?.level ?? 1),
    };
    const held = this.looks.get(actor.id);
    if (
      held?.sheetKit?.head === sheetKit.head &&
      held.sheetKit.family === sheetKit.family &&
      held.sheetKit.coat === sheetKit.coat &&
      held.sheetKit.base === sheetKit.base
    )
      return held;
    const look = { ...(held ?? this.look(actor)), sheetKit };
    this.looks.set(actor.id, look);
    return look;
  }

  /** Where an actor stands at `t`, in world tiles from a tile's corner: along its step if it walks. */
  private placeOf(world: World, a: Actor, t: number, progress?: number): [number, number] {
    if (a.moveTicksLeft <= 0) return [a.x, a.y];
    const done = progress ?? this.doneOf(world, a, t);
    return [a.fromX + (a.x - a.fromX) * done, a.fromY + (a.y - a.fromY) * done];
  }

  /** How much of its step an actor walking has done at `t`, 0 to 1; 1 if it stands. */
  private doneOf(world: World, a: Actor, t: number): number {
    if (a.moveTicksLeft <= 0) return 1;
    const length = this.stepLengths.get(a.id) ?? stepTicks(world, a);
    const into = Math.min(0.99, Math.max(0, (t - this.arrived) / TICK));
    return Math.min(1, (length - a.moveTicksLeft + into) / length);
  }

  /**
   * How far down from the deck a citizen is at `t`, in steps: 0 on the deck, RAMP_STEPS on the
   * ground, and between those on the ramp or stepping onto it or off it.
   */
  private downOf(world: World, a: Actor, t: number): number {
    const depth = (x: number, y: number): number => {
      const ground = (dx: number, dy: number) => terrainOf(world.atlas, x + dx, y + dy) as Terrain;
      const here = ground(0, 0);
      if (here !== "ramp") return ABOARD.has(here) ? 0 : RAMP_STEPS;
      // The ramp's first tile is the one against the deck's edge.
      const deck = (dx: number, dy: number): boolean => {
        const there = ground(dx, dy);
        return there !== "ramp" && ABOARD.has(there);
      };
      return deck(1, 0) || deck(-1, 0) || deck(0, 1) || deck(0, -1) ? 1 : 2;
    };
    const to = depth(a.x, a.y);
    if (a.moveTicksLeft <= 0) return to;
    const from = depth(a.fromX, a.fromY);
    return from + (to - from) * this.doneOf(world, a, t);
  }

  /** Where an actor is at `t`, in tiles of the ground's map, and the body drawn there. */
  private bodyOf(world: World, a: Actor, t: number, progress?: number): BodyAt {
    const [x, y] = this.placeOf(world, a, t, progress);
    const origin = corner(world.atlas);
    const thrown = this.thrown.get(a.id);
    const held = this.acts.get(a.id);
    let act = held?.act ?? actOf(a, world);
    let since = t - (held?.since ?? this.arrived);
    if (act === ACT.down && a.down) since = (world.tick - a.down.at) * TICK + t - this.arrived;
    if (thrown !== undefined && t < thrown && act !== ACT.down && act !== ACT.kneel) {
      act = ACT.thrown;
      since = t - (thrown - THROWN);
    }
    const [fx] = DIRECTIONS[a.aim] ?? [1, 0];
    const site = a.work && this.sites[a.work[0]];
    const workFace = site ? Math.sign(site.x - a.x) || 1 : 0;
    const kind = a.kind === ADVENTURER ? null : kindOf(world, a);
    const down = kind === null ? this.downOf(world, a, t) : RAMP_STEPS;
    let bx = x - origin.x + 0.5;
    let by = y - origin.y + 0.5;
    let z = 0;
    // On the ramp, or stepping onto it or off it: out on the landing, drawn between its place on
    // the deck and its place on the ground by how far down it has come.
    const ramp = down > 0 && down < RAMP_STEPS;
    if (ramp) {
      if (act === ACT.aboard) act = a.moveTicksLeft > 0 ? ACT.walk : ACT.idle;
      const spot = this.deckSpot?.(x, y, t);
      if (spot) {
        const up = 1 - down / RAMP_STEPS;
        bx += (spot[0] - bx) * up;
        by += (spot[1] - by) * up;
        z = spot[2] * up;
      }
    }
    return {
      x: bx,
      y: by,
      z,
      ...(ramp ? { ramp } : {}),
      face: workFace || (act === ACT.kneel ? 0 : Math.sign(a.x - a.fromX)) || Math.sign(fx) || 1,
      act,
      since: Math.max(0, since),
      ink: kind ? Math.max(0, Math.min(1, a.hp / kind.hp)) : 1,
      wake: kind ? this.wakeOf(a.id, t) : AWAKE,
    };
  }

  /** How awake a monster is drawn at `t`, 0 at rest to 2 awake. */
  private wakeOf(id: number, t: number): number {
    const held = this.wakes.get(id);
    return held ? wakeAt(held, t) : AWAKE;
  }

  citizens(t: number): readonly CitizenNow[] {
    const world = this.world;
    if (!world) return [];
    if (t !== this.citizensAt) {
      this.citizensNow = world.actors
        .filter((a) => a.kind === ADVENTURER)
        .map((a) => {
          const stepProgress = this.doneOf(world, a, t);
          const site = a.work && this.sites[a.work[0]];
          const work =
            a.work && site
              ? { kind: site.kind, left: a.work[1], dy: site.y - a.y, site: a.work[0] }
              : null;
          return this.withRaise(a.id, t, {
            id: a.id,
            look: this.lookOf(a),
            weapon: weaponOf(a),
            body: this.bodyOf(world, a, t, stepProgress),
            chest: false,
            ...(work ? { work } : {}),
            windingUp: a.windup > 0,
            life: a.hp / kindOf(world, a).hp,
            stepProgress,
            ...(a.aid ? { aidTarget: a.aid.target } : {}),
            ...(a.down || a.safeUntil || this.aidNames.has(a.id) ? { rescue: true } : {}),
            ...(a.winch && onLine(a.winch, world.tick)
              ? {
                  line: {
                    x: a.winch.x,
                    y: a.winch.y,
                    done: lerp(
                      (a.winch.wound ?? 0) / LINE_SCALE,
                      1,
                      clamp((world.tick - a.winch.at) / a.winch.ticks),
                    ),
                  },
                }
              : {}),
            ...this.bags.get(a.id),
          });
        });
      this.citizensAt = t;
    }
    return this.citizensNow;
  }

  /**
   * A citizen with its raised pole at `t`, if it has one: on the pickup's drawing in its hand, and
   * on `take` turned to the drop if it was walking or standing; after it on its back. While the
   * pole is raised the bundle has no pennant for it.
   */
  private withRaise(id: number, t: number, c: CitizenNow): CitizenNow {
    const r = this.raises.get(id);
    if (!r || t < r.from || t >= r.until) return c;
    const inHand = t < r.from + TICK - 1e-6;
    let body = c.body;
    if (inHand && (body.act === ACT.walk || body.act === ACT.idle))
      body = { ...body, act: ACT.take, since: t - r.from, face: r.toward || body.face };
    let bag = c.bag;
    if (bag && (r.rarity === 2 || r.rarity === 3)) {
      const k = bag.pennants.indexOf(r.rarity);
      if (k >= 0) bag = { ...bag, pennants: bag.pennants.filter((_, i) => i !== k) };
    }
    return {
      ...c,
      body,
      ...(bag ? { bag } : {}),
      raise: { rarity: r.rarity, age: t - r.fell, inHand, seed: r.seed, name: r.name },
    };
  }

  citizen(id: number, t: number): CitizenNow | undefined {
    return this.citizens(t).find((c) => c.id === id);
  }

  monsters(t: number): readonly MonsterNow[] {
    const world = this.world;
    if (!world) return [];
    if (t !== this.monstersAt) {
      this.monstersNow = world.actors
        .filter((a) => a.kind !== ADVENTURER)
        .map((a) => ({
          id: a.id,
          kind: drawnAs(world, a),
          build: a.id % 3,
          leader: a.pack > 0 && this.packs.get(a.pack)?.leader === a.id,
          // A laid monster is drawn with its pack, and with its swarm if it is fodder; one in no
          // pack is a group of its own, numbered below every pack's.
          group: a.pack > 0 ? a.pack : -a.id,
          body: this.bodyOf(world, a, t),
          restingLook: this.restingDrawings.get(a.id)?.look,
          quarryFace: this.quarryFaces.get(a.id),
        }));
      this.monstersAt = t;
    }
    return this.monstersNow;
  }

  /** A pack's post on the ground's map, the middle of its tile; none for a monster in no pack. */
  home(group: number): readonly [number, number] | undefined {
    const pack = this.packs.get(group);
    const world = this.world;
    if (!pack || !world) return undefined;
    const origin = corner(world.atlas);
    return [pack.x - origin.x + 0.5, pack.y - origin.y + 0.5];
  }

  /**
   * Everyone on the deck at `t`, in id order, where they stand on it. The deck keeps its tiles'
   * world coordinates in transit and on a landing, with its top-left tile at (0, 0). Those on the
   * ramp, or stepping onto it or off it, are aboard but drawn with those out (`citizens`).
   */
  aboard(t: number, afterLift = false): AboardNow[] {
    const world = this.world;
    if (!world) return [];
    const out: AboardNow[] = [];
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      if (actOf(a, world) !== ACT.aboard && !(afterLift && a.winch?.loss !== undefined)) continue;
      if (this.downOf(world, a, t) > 0) continue;
      const [x, y] = this.placeOf(world, a, t);
      const [fx] = DIRECTIONS[a.aim] ?? [1, 0];
      out.push({
        id: a.id,
        look: this.lookOf(a),
        x,
        y,
        walking: a.moveTicksLeft > 0,
        resting: mending(a),
        face: Math.sign(a.x - a.fromX) || Math.sign(fx) || 1,
        post: a.post,
        spot: a.spot,
        tileX: a.x,
        tileY: a.y,
        fromX: a.fromX,
        fromY: a.fromY,
        done: this.doneOf(world, a, t),
      });
    }
    return out;
  }

  /** The counts in the lower right: citizens out, citizens aboard, kills this landing, loot banked. */
  counts(): [number, number, number, number] {
    const world = this.world;
    if (!world) return [0, 0, 0, 0];
    let out = 0;
    let aboard = 0;
    let banked = 0;
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      if (actOf(a, world) === ACT.aboard) aboard++;
      else out++;
      banked += bankedCount(a);
    }
    // Kills are the sim's count since legs-plant, so a page opened mid-landing counts them all.
    return [out, aboard, world.plate?.kills ?? 0, banked];
  }

  /** The log's line as of the last message, or null if nothing has happened worth one. */
  get log(): LogLine | null {
    return this.line;
  }

  /** The lift's tally takes turns in the log for twenty seconds. */
  liftLog(t: number): LogLine | null {
    const tally = this.tally;
    if (!tally) return null;
    const elapsed = t / TICK - tally.at;
    if (elapsed < 0 || elapsed >= LIFT_TALLY) return null;
    const line = tally.lines[Math.floor((elapsed * tally.lines.length) / LIFT_TALLY)];
    const actor = this.world?.actors.find((a) => a.id === line?.actor);
    if (!actor || !line) return null;
    const labels = {
      brought: "brought home",
      ore: "ore",
      revived: "revived",
      kills: "siege kills",
    };
    return {
      who: actor.name,
      rgb: this.lookOf(actor).cloak,
      what: "item" in line ? line.item : `${line.count} ${labels[line.kind]}`,
      whatRgb: LABEL_INK,
    };
  }

  /** The item whose credit is on screen, starting at the frame that names it. */
  raidLoot(t: number) {
    const drop = this.raidDrop;
    const age = t - this.lineAt;
    return drop && age >= 0 && age < LOG_HOLD
      ? { owner: drop.owner, rarity: MARK[drop.kind], seed: drop.drop, age }
      : null;
  }
}

const HITPOINTS = SKILLS.indexOf("hitpoints");

/** The world coordinates of a ground's top-left tile. */
const corner = (atlas: Atlas): { x: number; y: number } => ({ x: atlas.left, y: atlas.top });

const weaponOf = (a: Actor): Weapon => (a.weapon === "" ? "none" : a.weapon);

const drawnAs = (world: World, a: Actor): number => DRAWN_AS[kindOf(world, a).rank ?? "fodder"];

/** The way a blow from `striker` to `target` goes, as a unit step; along x with no striker. */
function wayOf(striker: Actor | undefined, target: Actor): [number, number] {
  const dx = striker ? target.x - striker.x : 0;
  const dy = striker ? target.y - striker.y : 0;
  const far = Math.hypot(dx, dy);
  return far > 0 ? [dx / far, dy / far] : [1, 0];
}

/** What an actor is doing as of its world's tick. */
function actOf(a: Actor, world: World): number {
  const citizen = a.kind === ADVENTURER;
  if (onLine(a.winch, world.tick)) return ACT.down;
  if (a.aid) return ACT.kneel;
  if (citizen && ABOARD.has(terrainOf(world.atlas, a.x, a.y) as Terrain)) return ACT.aboard;
  if (a.hp <= 0) return citizen ? ACT.down : ACT.dead;
  // A citizen's swing runs on through its recovery, so the stroke follows through; a monster
  // coils while it winds up and lunges as its blow lands.
  if (a.windup > 0) return citizen ? ACT.swing : ACT.coil;
  if (a.recover > 0) return citizen ? ACT.swing : ACT.lunge;
  if (a.moveTicksLeft > 0) return citizen ? ACT.walk : ACT.chase;
  if (a.work) return ACT.work;
  return ACT.idle;
}
