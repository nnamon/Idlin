// A transit raid (slice.md, section 7). Riders become actors at the hatch.

import { walkable } from "./atlas.ts";
import { attackAt, wayTo } from "./brain.ts";
import { LEGS_PLANT, RAID, RAID_OVER } from "./cycle.ts";
import { BERTHS, postsOf, raidHatches } from "./deck.ts";
import { dropLoot } from "./drops.ts";
import { gridOf, setPath } from "./grid.ts";
import { isInt32 } from "./hash.ts";
import type { Point } from "./map.ts";
import { FLAG_TILE } from "./orders.ts";
import { DIRECTIONS } from "./weapons.ts";
import {
  type Actor,
  ADVENTURER,
  type Arrow,
  addBoarder,
  homeOf,
  killShares,
  MAX_ACTOR_ID,
  mending,
  plainList,
  strikesFrom,
  type World,
  type WorldEvent,
} from "./world.ts";

export const BOARDING = 800;
const BOARDING_LAST = 1600;
const CAPTAINS = 1200;
const CROSS_TICKS = 60;
export const RAID_CAPTAIN_TICKS = 30;
export const RAID_CAPTAIN_START = CAPTAINS - RAID_CAPTAIN_TICKS;
const RIDERS_PER_LINE = 4;
const ABOARD_LIMIT = 450;
export const BOARDERS_PER_TILE = 3;
const SHOT_TICKS = 60;
export const CUT_TICKS = 150;
const LIGHT_GRAPPLES_ABOVE = 40;
const HATCH_REACH = 4;
const CRATE = 5;
const AWAKE_TICKS = 12000;

type Gun = 0 | 1;
const GUN_NAMES = ["aft_gun", "fore_gun"] as const;
const LINE_GUNS = [0, 0, 1, 1, 0, 1, 0, 1] as const;
const POST_NAMES = new Set<string>(GUN_NAMES);

interface Line {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly gun: Gun;
  sent: number;
  cut: number;
  /** Thousandths along the line, from the hatch back. Frozen when the line parts. */
  riders: number[];
  /** Cycle tick at which the line parted, freezing the riders' positions. */
  cutAt: number;
  captainFell: boolean;
  shot: { tick: number; progress: number; rider: number } | null;
  /** 0 before admission, 1 pending, 2 aboard, 3 lost. */
  captain: number;
}

interface Boarder {
  readonly id: number;
  readonly line: number;
  crate: boolean;
}

export interface RaidCredit {
  readonly id: number;
  hatchKills: number;
  shots: number;
  cuts: number;
  crates: number;
  captains: number;
}

export interface Raid {
  readonly awake: number;
  lines: Line[];
  boarders: Boarder[];
  guns: [number, number];
  /** Line index advanced this tick by the aft and fore guns, or null. */
  cuttingLines: [number | null, number | null];
  credit: RaidCredit[];
  stolen: number;
  /** 0 while alongside, 1 for cut lines, 2 for slain captains, 3 at cast-off. */
  end: number;
  endedAt: number;
  /** The boarders thrown off the deck at cast-off. */
  departed: { id: number; x: number; y: number; captain: boolean }[];
}

const steps = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const citizens = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);
const crews = (world: World): [Actor[], Actor[]] => {
  const guns: [Actor[], Actor[]] = [[], []];
  if (!world.cycle) return guns;
  const { seats } = postsOf(world.cycle.city);
  for (const actor of world.actors) {
    if (actor.kind !== ADVENTURER || mending(actor) || actor.moveTicksLeft > 0) continue;
    const seat = seats[actor.post];
    if (!seat || steps(actor, seat) !== 0) continue;
    if (seat.name === GUN_NAMES[0]) guns[0].push(actor);
    if (seat.name === GUN_NAMES[1]) guns[1].push(actor);
  }
  return guns;
};

export const raidCrews = (world: World): number[][] =>
  crews(world).map((gun) => gun.map((a) => a.id));

export function gunPost(world: World, actor: Actor): boolean {
  if (!world.cycle || actor.kind !== ADVENTURER) return false;
  return POST_NAMES.has(postsOf(world.cycle.city).seats[actor.post]?.name ?? "");
}

export function isBoarder(actor: Pick<Actor, "kind" | "pack" | "level">): boolean {
  return actor.pack === 0 && actor.level > 0 && (actor.kind === "pack" || actor.kind === "elite");
}

function newRaid(awake: number, city: 1 | 2): Raid {
  const hatches = raidHatches(city).slice(0, Math.max(3, Math.min(8, Math.ceil(awake / 20))));
  return {
    awake,
    lines: hatches.map((hatch, i) => ({
      ...hatch,
      gun: LINE_GUNS[i] as Gun,
      sent: 0,
      cut: 0,
      riders: [],
      cutAt: 0,
      captainFell: false,
      shot: null,
      captain: 0,
    })),
    boarders: [],
    guns: [0, 0],
    cuttingLines: [null, null],
    credit: [],
    stolen: 0,
    end: 0,
    endedAt: 0,
    departed: [],
  };
}

function tally(raid: Raid, id: number, field: Exclude<keyof RaidCredit, "id">): void {
  let entry = raid.credit.find((each) => each.id === id);
  if (!entry) {
    entry = { id, hatchKills: 0, shots: 0, cuts: 0, crates: 0, captains: 0 };
    raid.credit.push(entry);
  }
  entry[field]++;
}

/** The total crossings on this line, before shots or a cut. */
export function raidCrossings(raid: Raid, index: number): number {
  return Math.floor((raid.awake * 4 + raid.lines.length - 1 - index) / raid.lines.length);
}

const due = (raid: Raid, index: number, rider: number): number => {
  const total = raidCrossings(raid, index);
  if (rider >= total) return Number.POSITIVE_INFINITY;
  return BOARDING + Math.floor((rider * (BOARDING_LAST - BOARDING)) / Math.max(1, total - 1));
};

const riderStart = (arrival: number): number => Math.max(BOARDING, arrival - CROSS_TICKS);

/** Riders held at the hatch leave space in file. */
function riderProgress(time: number, arrival: number, place: number): number {
  const start = riderStart(arrival);
  const progress = time >= arrival ? 1000 : Math.floor(((time - start) * 1000) / (arrival - start));
  return Math.max(0, Math.min(960 - place * 170, progress));
}

function readyRiders(raid: Raid, i: number, time: number): number[] {
  if (time > BOARDING_LAST) return [];
  const line = raid.lines[i] as Line;
  const riders: number[] = [];
  for (let n = line.sent; n < line.sent + RIDERS_PER_LINE; n++) {
    const arrival = due(raid, i, n);
    if (riderStart(arrival) > time) break;
    riders.push(riderProgress(time, arrival, n - line.sent));
  }
  return riders;
}

/** On deck: contest a hatch first, but stop a crate ahead of other boarders. */
export function raidTarget(world: World, actor: Actor): Actor | undefined {
  const raid = world.raid;
  if (raid?.end !== 0 || actor.kind !== ADVENTURER) return undefined;
  let best: Actor | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  const { byId } = gridOf(world);
  for (const boarder of raid.boarders) {
    const other = byId.get(boarder.id);
    if (!other || other.hp <= 0) continue;
    const hatch = raid.lines[boarder.line] as Line;
    const priority = boarder.crate
      ? 0
      : strikesFrom(world, actor, actor, other)
        ? 1
        : steps(other, hatch) <= 1
          ? 2
          : 3;
    const score = 100 * priority + steps(other, actor);
    if (score >= bestScore) continue;
    bestScore = score;
    best = other;
  }
  return best;
}

/** Boarders go for the hold, fight someone in their way and return by their own line. */
export function boarderThink(world: World, actor: Actor, events: WorldEvent[]): void {
  if (actor.wait > 0) {
    actor.wait--;
    return;
  }
  const raid = world.raid as Raid;
  const boarder = raid.boarders.find((each) => each.id === actor.id) as Boarder;
  const goal = boarder.crate ? (raid.lines[boarder.line] as Line) : homeOf(world);
  // Every third boarder presses for the hold through the fighting; the
  // others stop to hold the approach. With no way forward, both fight.
  if (!boarder.crate && actor.id % 3 !== 0) {
    const target = world.actors.find(
      (a) => a.kind === ADVENTURER && !mending(a) && steps(actor, a) <= 1,
    );
    if (target && attackAt(world, actor, target.x, target.y, events)) return;
  }
  setPath(world, actor, wayTo(world, actor, goal, true, true));
  if (actor.path.length === 0) {
    const target = world.actors.find(
      (a) => a.kind === ADVENTURER && !mending(a) && strikesFrom(world, actor, actor, a),
    );
    if (target && attackAt(world, actor, target.x, target.y, events)) return;
    actor.wait = 2;
  }
}

/** A deck kill counts at a hatch, for a recovered crate, and for a captain. */
export function raidKill(world: World, monster: Actor, killer: number): void {
  const raid = world.raid as Raid;
  const i = raid.boarders.findIndex((each) => each.id === monster.id);
  const boarder = raid.boarders[i] as Boarder;
  const line = raid.lines[boarder.line] as Line;
  raid.boarders.splice(i, 1);
  if (monster.kind === "elite") line.captain = 3;
  if (killer === 0) return;
  if (raid.lines.some((hatch) => steps(hatch, monster) <= 1)) tally(raid, killer, "hatchKills");
  if (boarder.crate) tally(raid, killer, "crates");
  if (monster.kind === "elite") tally(raid, killer, "captains");
}

function castOff(world: World, raid: Raid, end: number, events: WorldEvent[]): void {
  raid.end = end;
  raid.cuttingLines = [null, null];
  raid.endedAt = world.tick - (world.cycle?.start as number);
  const byId = new Map(world.actors.map((actor) => [actor.id, actor]));
  for (const boarder of raid.boarders) {
    const actor = byId.get(boarder.id) as Actor;
    raid.departed.push({ id: actor.id, x: actor.x, y: actor.y, captain: actor.kind === "elite" });
    events.push({
      type: "down",
      tick: world.tick,
      actor: actor.id,
      name: actor.name,
      kind: actor.kind,
      by: 0,
      x: actor.x,
      y: actor.y,
      level: actor.level,
      pack: 0,
    });
  }
  const gone = new Set(raid.boarders.map((b) => b.id));
  world.actors = world.actors.filter((a) => !gone.has(a.id));
  world.marks = world.marks.filter((m) => !gone.has(m.by));
  raid.boarders = [];
  events.push({ type: "raidEnd", tick: world.tick, credit: raid.credit, stolen: raid.stolen });
}

function fliesToward(world: World, arrow: Arrow, target: Point): boolean {
  const [dx, dy] = DIRECTIONS[arrow.aim] as readonly [number, number];
  const distance = Math.max(Math.abs(target.x - arrow.x), Math.abs(target.y - arrow.y));
  if (
    distance > arrow.left ||
    arrow.x + distance * dx !== target.x ||
    arrow.y + distance * dy !== target.y
  ) {
    return false;
  }
  for (let i = 1; i <= distance; i++) {
    if (!walkable(world.atlas, arrow.x + i * dx, arrow.y + i * dy)) return false;
  }
  return true;
}

function runGuns(
  world: World,
  raid: Raid,
  crew: Actor[],
  gunners: ReadonlySet<Actor>,
  gun: Gun,
  time: number,
  events: WorldEvent[],
): void {
  raid.cuttingLines[gun] = null;
  if (crew.length !== 2 || !world.cycle) return;
  const { seats } = postsOf(world.cycle.city);
  const available = raid.lines.filter((line) => line.gun === gun && line.cut < CUT_TICKS);
  const canCut = (line: Line): boolean => {
    const nearbyCitizens: Actor[] = [];
    const nearbyBoarders: Actor[] = [];
    for (const actor of world.actors) {
      if (steps(line, actor) > HATCH_REACH || mending(actor) || gunners.has(actor)) continue;
      if (actor.kind === ADVENTURER) nearbyCitizens.push(actor);
      else nearbyBoarders.push(actor);
    }
    let defenders = 0;
    for (const actor of nearbyCitizens) {
      const seat = seats[actor.post];
      const atFlag =
        actor.flag === FLAG_TILE &&
        actor.flagX === line.x &&
        actor.flagY === line.y &&
        steps(line, actor) === 0;
      const atPost = seat !== undefined && steps(line, seat) <= 1 && steps(seat, actor) === 0;
      const posted = actor.moveTicksLeft === 0 && (atFlag || atPost);
      const fighting =
        actor.windup > 0 ||
        actor.recover > 0 ||
        nearbyBoarders.some(
          (boarder) =>
            (boarder.dealt.some(([id]) => id === actor.id) &&
              strikesFrom(world, actor, actor, boarder)) ||
            world.arrows.some(
              (arrow) => arrow.by === actor.id && fliesToward(world, arrow, boarder),
            ),
        );
      if (posted || fighting) defenders++;
    }
    return defenders === 0 || nearbyBoarders.length > defenders;
  };
  const cutting =
    available.find((line) => line.cut > 0 && canCut(line)) ??
    available.find((line) => line.cut === 0 && canCut(line));
  if (cutting) {
    const i = raid.lines.indexOf(cutting);
    raid.cuttingLines[gun] = i;
    const rate = raid.awake > LIGHT_GRAPPLES_ABOVE ? 3 : 1;
    cutting.cut = Math.min(CUT_TICKS, cutting.cut + rate);
    if (cutting.cut === CUT_TICKS) {
      cutting.riders = readyRiders(raid, i, time - 1);
      cutting.cutAt = time;
      cutting.captainFell =
        cutting.captain === 1 ||
        (time > RAID_CAPTAIN_START && time <= CAPTAINS && i % 3 === 0 && i + 2 < raid.lines.length);
      for (const actor of crew) tally(raid, actor.id, "cuts");
    }
    return;
  }
  if (time < raid.guns[gun]) return;
  const line = available.find(
    (each) => due(raid, raid.lines.indexOf(each), each.sent) <= time + SHOT_TICKS,
  );
  if (!line) return;
  const arrival = due(raid, raid.lines.indexOf(line), line.sent);
  line.shot = { tick: time, progress: riderProgress(time, arrival, 0), rider: line.sent };
  line.sent++;
  raid.guns[gun] = time + SHOT_TICKS;
  for (const actor of crew) tally(raid, actor.id, "shots");
  const level = world.cycle?.landing.level as number;
  // The shot happened over the line. A temporary victim pays both crew
  // through the same experience and loot rules as a kill on the deck.
  if (world.nextActorId >= MAX_ACTOR_ID) return;
  const dead = addBoarder(world, "pack", level, line);
  world.actors.pop();
  dead.dealt = crew.map((a) => [a.id, 1]);
  const byId = new Map(crew.map((a) => [a.id, a]));
  dropLoot(world, dead, byId, events);
  killShares(world, dead, byId, events);
}

export function runRaid(world: World, events: WorldEvent[]): void {
  const { cycle, tick } = world;
  if (!cycle) return;
  const time = tick - cycle.start;
  if (time === RAID) {
    const awake = citizens(world).filter((a) => tick - a.heard < AWAKE_TICKS).length;
    if (awake > 0) world.raid = newRaid(awake, cycle.city);
  }
  const { raid } = world;
  if (raid && time === LEGS_PLANT) {
    raid.endedAt = 0;
    raid.departed = [];
    for (const line of raid.lines) {
      line.riders = [];
      line.cutAt = 0;
      line.captainFell = false;
      line.shot = null;
    }
  }
  if (raid?.end !== 0) return;
  if (time >= RAID_OVER) {
    castOff(world, raid, 3, events);
    return;
  }
  if (raid.lines.every((line) => line.cut === CUT_TICKS)) {
    castOff(world, raid, 1, events);
    return;
  }
  if (
    time > CAPTAINS &&
    raid.lines
      .filter((_, i) => i % 3 === 0 && i + 2 < raid.lines.length)
      .every((line) => line.captain === 3)
  ) {
    castOff(world, raid, 2, events);
    return;
  }
  if (time < BOARDING) return;
  const byId = new Map(world.actors.map((a) => [a.id, a]));
  const hold = homeOf(world);
  const escaped = new Set<number>();
  let available = world.holdSalvage - CRATE * raid.boarders.filter((b) => b.crate).length;
  // A boarder takes a crate standing in the hold door, and not while a
  // citizen stands in it too. With blows that reach only the tiles beside,
  // most of the crowd round the hold cannot strike a boarder beside the
  // door, and taking crates from there stole most of the hold (#803). A
  // citizen mid-step already has the door as its tile, so only one standing
  // in it counts.
  const guarded = world.actors.some(
    (a) =>
      a.kind === ADVENTURER &&
      !mending(a) &&
      a.moveTicksLeft === 0 &&
      a.x === hold.x &&
      a.y === hold.y,
  );
  for (const boarder of raid.boarders) {
    const actor = byId.get(boarder.id) as Actor;
    if (actor.moveTicksLeft > 0) continue;
    const line = raid.lines[boarder.line] as Line;
    if (
      boarder.crate &&
      line.cut < CUT_TICKS &&
      steps(actor, line) <= 1 &&
      world.holdSalvage >= CRATE
    ) {
      world.holdSalvage -= CRATE;
      raid.stolen += CRATE;
      escaped.add(actor.id);
      if (actor.kind === "elite") line.captain = 3;
    } else if (
      !boarder.crate &&
      actor.kind !== "elite" &&
      available >= CRATE &&
      !guarded &&
      steps(actor, hold) === 0
    ) {
      boarder.crate = true;
      available -= CRATE;
      setPath(world, actor, []);
      actor.blocked = 0;
      actor.wait = 0;
    }
  }
  if (escaped.size > 0) {
    raid.boarders = raid.boarders.filter((b) => !escaped.has(b.id));
    world.actors = world.actors.filter((a) => !escaped.has(a.id));
    world.marks = world.marks.filter((m) => !escaped.has(m.by));
  }
  const [aft, fore] = crews(world);
  const gunners = new Set([...aft, ...fore]);
  runGuns(world, raid, aft, gunners, 0, time, events);
  runGuns(world, raid, fore, gunners, 1, time, events);
  const crowd = new Map<number, number>();
  const tile = (a: Point): number => a.y * world.atlas.width + a.x;
  for (const a of world.actors) if (isBoarder(a)) crowd.set(tile(a), (crowd.get(tile(a)) ?? 0) + 1);
  for (const [i, line] of raid.lines.entries()) {
    if (time === CAPTAINS && i % 3 === 0 && i + 2 < raid.lines.length)
      line.captain = line.cut === CUT_TICKS ? 3 : 1;
    if (line.cut === CUT_TICKS) {
      if (line.captain === 1) line.captain = 3;
      continue;
    }
    const captain = line.captain === 1;
    if (!captain && (time > BOARDING_LAST || due(raid, i, line.sent) > time)) continue;
    if (world.actors.length >= ABOARD_LIMIT || world.nextActorId >= MAX_ACTOR_ID) continue;
    const at = [
      line,
      ...[
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ].map(([x, y]) => ({
        x: line.x + (x as number),
        y: line.y + (y as number),
      })),
    ].find((p) => walkable(world.atlas, p.x, p.y) && (crowd.get(tile(p)) ?? 0) < BOARDERS_PER_TILE);
    if (!at) continue;
    if (captain) line.captain = 2;
    else line.sent++;
    const actor = addBoarder(world, captain ? "elite" : "pack", cycle.landing.level, at);
    raid.boarders.push({ id: actor.id, line: i, crate: false });
    crowd.set(tile(at), (crowd.get(tile(at)) ?? 0) + 1);
  }
  for (const [i, line] of raid.lines.entries())
    if (line.cut < CUT_TICKS) line.riders = readyRiders(raid, i, time);
}

/** The raid's simulation state. Drawing state can be absent in an older save. */
export const raidInts = (raid: Raid): number[] => [
  raid.awake,
  raid.end,
  raid.stolen,
  ...raid.guns,
  raid.lines.length,
  ...raid.lines.flatMap((l) => [l.x, l.y, l.gun, l.sent, l.cut, l.captain]),
  raid.boarders.length,
  ...raid.boarders.flatMap((b) => [b.id, b.line, b.crate ? 1 : 0]),
  raid.credit.length,
  ...raid.credit.flatMap((c) => [c.id, c.hatchKills, c.shots, c.cuts, c.crates, c.captains]),
];

/** Read bounded lists and rederive the line layout from the city's deck. */
export function readRaid(raw: unknown, world: World): Raid | null {
  if (!world.cycle || typeof raw !== "object" || raw === null) return null;
  const age = world.tick - world.cycle.start;
  if (age < RAID) return null;
  const { awake, end, stolen, guns, lines, boarders, credit } = raw as Record<string, unknown>;
  const count = (n: unknown, max: number): n is number => isInt32(n) && n >= 0 && n <= max;
  if (!count(awake, BERTHS) || awake === 0 || !count(end, 3) || !count(stolen, 4 * awake * CRATE))
    return null;
  if (stolen % CRATE !== 0 || (end === 0 && age >= RAID_OVER)) return null;
  const raid = newRaid(awake, world.cycle.city);
  const incoming = plainList(lines, raid.lines.length);
  const cooldowns = plainList(guns, 2);
  const members = plainList(boarders, ABOARD_LIMIT);
  const credited = plainList(credit, BERTHS);
  if (incoming?.length !== raid.lines.length || cooldowns?.length !== 2 || !members || !credited)
    return null;
  if (!count(cooldowns[0], RAID_OVER + SHOT_TICKS) || !count(cooldowns[1], RAID_OVER + SHOT_TICKS))
    return null;
  raid.guns = [cooldowns[0], cooldowns[1]];
  raid.end = end;
  raid.stolen = stolen;
  const {
    endedAt = 0,
    departed = [],
    cuttingLines = [null, null],
  } = raw as Record<string, unknown>;
  const bodies = plainList(departed, ABOARD_LIMIT);
  if (
    !count(endedAt, age) ||
    (endedAt !== 0 && (end === 0 || endedAt < BOARDING || endedAt > RAID_OVER)) ||
    !bodies ||
    (bodies.length > 0 && endedAt === 0)
  )
    return null;
  raid.endedAt = endedAt;
  const departedIds = new Set<number>();
  for (const body of bodies) {
    if (typeof body !== "object" || body === null) return null;
    const { id, x, y, captain } = body as Record<string, unknown>;
    if (
      !count(id, world.nextActorId - 1) ||
      id === 0 ||
      departedIds.has(id) ||
      !count(x, world.atlas.width - 1) ||
      !count(y, world.atlas.height - 1) ||
      typeof captain !== "boolean"
    )
      return null;
    departedIds.add(id);
    raid.departed.push({ id, x, y, captain });
  }
  for (const [i, line] of raid.lines.entries()) {
    const entry = incoming[i];
    if (typeof entry !== "object" || entry === null) return null;
    const {
      x,
      y,
      name,
      gun,
      sent,
      cut,
      captain,
      riders = [],
      cutAt = 0,
      captainFell = false,
      shot = null,
    } = entry as Record<string, unknown>;
    if (
      x !== line.x ||
      y !== line.y ||
      name !== line.name ||
      gun !== line.gun ||
      !count(sent, raidCrossings(raid, i)) ||
      !count(cut, CUT_TICKS) ||
      !count(captain, 3) ||
      !count(cutAt, age) ||
      (cutAt !== 0 && (cut !== CUT_TICKS || cutAt < BOARDING)) ||
      typeof captainFell !== "boolean" ||
      (captainFell && (cutAt <= RAID_CAPTAIN_START || i % 3 !== 0 || i + 2 >= raid.lines.length))
    )
      return null;
    if (captain !== 0 && (age < CAPTAINS || i % 3 !== 0 || i + 2 >= raid.lines.length)) return null;
    const active = plainList(riders, Math.min(RIDERS_PER_LINE, raidCrossings(raid, i) - sent));
    if (!active) return null;
    for (const [j, progress] of active.entries()) {
      if (
        !count(progress, 960 - j * 170) ||
        progress > (line.riders.at(-1) ?? 960) ||
        age < BOARDING
      )
        return null;
      line.riders.push(progress);
    }
    if (shot !== null) {
      if (typeof shot !== "object") return null;
      const { tick, progress, rider } = shot as Record<string, unknown>;
      if (
        !count(tick, Math.min(cutAt || age, RAID_OVER - 1)) ||
        tick < BOARDING ||
        !count(progress, 960) ||
        !count(rider, sent - 1)
      )
        return null;
      line.shot = { tick, progress, rider };
    }
    Object.assign(line, { sent, cut, captain, cutAt, captainFell });
  }
  const cutting = plainList(cuttingLines, 2);
  if (cutting?.length !== 2) return null;
  for (const gun of [0, 1] as const) {
    const index = cutting[gun];
    if (index === null) continue;
    if (!count(index, raid.lines.length - 1)) return null;
    const line = raid.lines[index] as Line;
    if (
      end !== 0 ||
      age < BOARDING ||
      line.gun !== gun ||
      line.cut === 0 ||
      (line.cut === CUT_TICKS && line.cutAt !== age)
    )
      return null;
    raid.cuttingLines[gun] = index;
  }
  if (end !== 0 && members.length !== 0) return null;
  const actors = world.actors.filter(isBoarder);
  if (actors.length !== members.length) return null;
  const captains = new Set<number>();
  for (const [i, entry] of members.entries()) {
    if (typeof entry !== "object" || entry === null) return null;
    const { id, line, crate } = entry as Record<string, unknown>;
    const actor = actors[i] as Actor;
    if (
      id !== actor.id ||
      !count(line, raid.lines.length - 1) ||
      typeof crate !== "boolean" ||
      actor.level !== world.cycle.landing.level ||
      age < BOARDING
    )
      return null;
    if (actor.kind === "elite") {
      if (crate || captains.has(line) || raid.lines[line]?.captain !== 2) return null;
      captains.add(line);
    }
    raid.boarders.push({ id, line, crate });
  }
  if (end === 0 && raid.lines.some((line, i) => line.captain === 2 && !captains.has(i)))
    return null;
  const ids = new Set<number>();
  for (const entry of credited) {
    if (typeof entry !== "object" || entry === null) return null;
    const { id, hatchKills, shots, cuts, crates, captains } = entry as Record<string, unknown>;
    if (
      !count(id, world.nextActorId - 1) ||
      id === 0 ||
      ids.has(id) ||
      !count(hatchKills, 4 * awake + 2) ||
      !count(shots, 4 * awake) ||
      !count(cuts, raid.lines.length) ||
      !count(crates, 4 * awake) ||
      !count(captains, 2)
    )
      return null;
    ids.add(id);
    raid.credit.push({ id, hatchKills, shots, cuts, crates, captains });
  }
  return raid;
}
