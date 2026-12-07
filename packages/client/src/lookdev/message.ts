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
  type DropKind,
  itemName,
  kindOf,
  type Message,
  mending,
  type PackState,
  STEP_TICKS,
  slotsOf,
  stepTicks,
  type Terrain,
  TICKS_PER_SECOND,
  terrainOf,
  type World,
} from "@idlin/sim";
import { INK } from "./draw.ts";
import type { CitizenNow, Feed, MonsterNow } from "./feed.ts";
import { firstFrom } from "./feed.ts";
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
import { mix } from "./geom.ts";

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
/** The log changes its line no sooner than this after the last (docs/art.md, section 11). */
const LOG_HOLD = 2;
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

export class MessageFeed implements Feed {
  readonly scripted = false;
  readonly hits: Hit[] = [];
  readonly blows: Blow[] = [];
  readonly shots: Shot[] = [];
  readonly kills: Kill[] = [];
  readonly markers: Fray["markers"] = [];
  readonly burns: Fray["burns"] = [];
  readonly slams: Fray["slams"] = [];
  readonly thrusts: Fray["thrusts"] = [];
  readonly telegraphs: Fray["telegraphs"] = [];
  readonly chests: Feed["chests"] = [];
  private world: World | null = null;
  /** When the last message came, on the viewer's clock in seconds. */
  private arrived = 0;
  /** Each actor's act as of the last message, and since when. */
  private readonly acts = new Map<number, { act: number; since: number }>();
  private readonly thrown = new Map<number, number>();
  private readonly looks = new Map<number, Look>();
  private readonly look: (actor: Actor) => Look;
  private citizensAt = Number.NaN;
  private citizensNow: CitizenNow[] = [];
  private monstersAt = Number.NaN;
  private monstersNow: MonsterNow[] = [];
  /** The packs on the plate as of the last message, by id. */
  private packs = new Map<number, PackState>();
  /** Each monster's wake, and the tick each was last struck. */
  private readonly wakes = new Map<number, Wake>();
  private readonly struck = new Map<number, number>();
  private line: LogLine | null = null;
  private lineAt = Number.NEGATIVE_INFINITY;
  private waiting: LogLine | null = null;
  /** Whether the line waiting names a unique, which nothing less bumps. */
  private waitingUnique = false;
  /** When each drop on the ground was planted, on the viewer's clock, by its id. */
  private readonly planted = new Map<number, number>();
  /** Each citizen's bag and pace as of the last message, by id. */
  private readonly bags = new Map<number, Pick<CitizenNow, "bag" | "pace">>();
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

  /** Takes a message that came `at` seconds into the viewer's clock, which never runs backwards. */
  take(message: Message, at: number): void {
    const before = this.world;
    const world = message.world;
    const here = corner(world.atlas);
    const was = before ? corner(before.atlas) : here;
    const byId = new Map(world.actors.map((a) => [a.id, a]));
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
    // A monster there one tick and gone the next was killed: its ink spills where it stood. Lift-off
    // leaves every monster behind, and across a gap in the messages (a reconnect) there is no
    // telling who was killed, so neither spills anything.
    const lifted =
      before !== null && beat(before)?.beat === "break" && beat(world)?.beat === "transit";
    if (before && world.tick === before.tick + 1 && !lifted)
      for (const a of before.actors) {
        if (a.kind === ADVENTURER || byId.has(a.id)) continue;
        const x = a.x - was.x + 0.5;
        const y = a.y - was.y + 0.5;
        const hit = this.hits.findLast((h) => h.x === x && h.y === y);
        const [dx, dy] = along.get(a.id) ?? [hit?.dx ?? 1, hit?.dy ?? 0];
        this.kills.push({
          t: at,
          x,
          y,
          dx,
          dy,
          kind: drawnAs(before, a),
          seed: a.id,
        });
      }
    // A citizen struck down since the last message is the log's line.
    if (before)
      for (const a of world.actors) {
        const prior = wasById.get(a.id);
        if (a.kind === ADVENTURER && prior && a.deaths > prior.deaths) {
          const look = this.lookOf(a);
          this.wait({ who: a.name, rgb: look.cloak, what: "down", whatRgb: LABEL_INK }, false);
        }
      }
    // The ground's drops, each planted where its monster died on the tick it fell. One already
    // down when the page opens, or across a gap in the messages, is drawn planted as long ago as
    // it fell. A rare or a unique that fell since the last message is the log's line.
    const next = before !== null && world.tick === before.tick + 1;
    this.markers.length = 0;
    const onGround = new Set<number>();
    for (const drop of world.drops) {
      onGround.add(drop.id);
      let t0 = this.planted.get(drop.id);
      if (t0 === undefined) {
        t0 = next ? at : at - Math.max(0, world.tick - drop.tick) * TICK;
        this.planted.set(drop.id, t0);
        const owner = byId.get(drop.owner);
        if (next && drop.item && owner && (drop.kind === "rare" || drop.kind === "unique")) {
          const r = MARK[drop.kind];
          const look = this.lookOf(owner);
          this.wait(
            { who: owner.name, rgb: look.cloak, what: itemName(drop.item), whatRgb: itemInk(r) },
            r === 3,
          );
        }
      }
      this.markers.push({
        t: t0,
        x: drop.x - here.x + 0.5,
        y: drop.y - here.y + 0.5,
        rarity: MARK[drop.kind],
        seed: drop.id,
        ...(drop.kind === "unique" && drop.item ? { name: itemName(drop.item) } : {}),
      });
    }
    for (const id of [...this.planted.keys()]) if (!onGround.has(id)) this.planted.delete(id);
    if (this.waiting && at - this.lineAt >= LOG_HOLD) {
      this.line = this.waiting;
      this.lineAt = at;
      this.waiting = null;
      this.waitingUnique = false;
    }
    // What each citizen carries home, and how its step is slowed by it.
    this.bags.clear();
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const pennants = a.haul.flatMap((c) =>
        c.kind === "rare" || c.kind === "unique" ? [MARK[c.kind]] : [],
      );
      this.bags.set(a.id, {
        bag: { slots: slotsOf(a.haul), pennants },
        pace: (kindOf(world, a).step ?? STEP_TICKS) / stepTicks(world, a),
      });
    }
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
    for (const a of world.actors) {
      const act = actOf(a, world);
      const held = this.acts.get(a.id);
      if (!held || held.act !== act) this.acts.set(a.id, { act, since: at });
    }
    for (const id of [...this.acts.keys()]) if (!byId.has(id)) this.acts.delete(id);
    for (const [id, until] of this.thrown) if (until < at) this.thrown.delete(id);
    for (const id of [...this.looks.keys()]) if (!byId.has(id)) this.looks.delete(id);
    // How awake each monster is, from the world as it now is; one first seen starts there.
    this.packs = new Map((world.plate?.packs ?? []).map((p) => [p.id, p]));
    const out = world.actors.filter(
      (a) => a.kind === ADVENTURER && a.hp > 0 && actOf(a, world) !== ACT.aboard,
    );
    for (const a of world.actors) {
      if (a.kind === ADVENTURER || a.hp <= 0) continue;
      const pack = a.pack > 0 ? this.packs.get(a.pack) : undefined;
      const want = wantWake(a, pack, out, this.struck.get(a.id), world.tick);
      const held = this.wakes.get(a.id);
      if (!held) this.wakes.set(a.id, { from: want, want, since: at });
      else if (held.want !== want)
        this.wakes.set(a.id, { from: wakeAt(held, at), want, since: at });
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

  /** Puts a line up next for the log, unless a unique is waiting and this is not one. */
  private wait(line: LogLine, unique: boolean): void {
    if (this.waiting && this.waitingUnique && !unique) return;
    this.waiting = line;
    this.waitingUnique = unique;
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
    let look = this.looks.get(actor.id);
    if (!look) {
      look = this.look(actor);
      this.looks.set(actor.id, look);
    }
    return look;
  }

  /** Where an actor stands at `t`, in world tiles from a tile's corner: along its step if it walks. */
  private placeOf(world: World, a: Actor, t: number): [number, number] {
    if (a.moveTicksLeft <= 0) return [a.x, a.y];
    const done = this.doneOf(world, a, t);
    return [a.fromX + (a.x - a.fromX) * done, a.fromY + (a.y - a.fromY) * done];
  }

  /** How much of its step an actor walking has done at `t`, 0 to 1; 1 if it stands. */
  private doneOf(world: World, a: Actor, t: number): number {
    if (a.moveTicksLeft <= 0) return 1;
    const length = stepTicks(world, a);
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
  private bodyOf(world: World, a: Actor, t: number): BodyAt {
    const [x, y] = this.placeOf(world, a, t);
    const origin = corner(world.atlas);
    const thrown = this.thrown.get(a.id);
    const held = this.acts.get(a.id);
    let act = held?.act ?? actOf(a, world);
    let since = t - (held?.since ?? this.arrived);
    if (thrown !== undefined && t < thrown) {
      act = ACT.thrown;
      since = t - (thrown - THROWN);
    }
    const [fx] = DIRECTIONS[a.aim] ?? [1, 0];
    const kind = a.kind === ADVENTURER ? null : kindOf(world, a);
    let bx = x - origin.x + 0.5;
    let by = y - origin.y + 0.5;
    let z = 0;
    // On the ramp, or stepping onto it or off it: out on the landing, drawn between its place on
    // the deck and its place on the ground by how far down it has come.
    const down = kind === null ? this.downOf(world, a, t) : RAMP_STEPS;
    if (down > 0 && down < RAMP_STEPS) {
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
      face: Math.sign(a.x - a.fromX) || Math.sign(fx) || 1,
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
        .map((a) => ({
          id: a.id,
          look: this.lookOf(a),
          weapon: weaponOf(a),
          body: this.bodyOf(world, a, t),
          chest: false,
          ...this.bags.get(a.id),
        }));
      this.citizensAt = t;
    }
    return this.citizensNow;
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
  aboard(t: number): AboardNow[] {
    const world = this.world;
    if (!world) return [];
    const out: AboardNow[] = [];
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER || actOf(a, world) !== ACT.aboard) continue;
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
}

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
  if (citizen && ABOARD.has(terrainOf(world.atlas, a.x, a.y) as Terrain)) return ACT.aboard;
  if (a.hp <= 0) return citizen ? ACT.down : ACT.dead;
  // A citizen's swing runs on through its recovery, so the stroke follows through; a monster
  // coils while it winds up and lunges as its blow lands.
  if (a.windup > 0) return citizen ? ACT.swing : ACT.coil;
  if (a.recover > 0) return citizen ? ACT.swing : ACT.lunge;
  if (a.moveTicksLeft > 0) return citizen ? ACT.walk : ACT.chase;
  return ACT.idle;
}
