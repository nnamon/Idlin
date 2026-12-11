// What a kill drops, as docs/slice.md section 3.2 has it: the drop chance, the
// kind drawn by weight with its bonuses, tools, the ten-levels-under rule and
// an elite's personal rolls. The rules are pure functions of whole numbers;
// `dropLoot` puts their results on the ground of a world, and the ground's
// own upkeep (3.4) is here too. Integers only, the world's generator only.

import { isInt32 } from "./hash.ts";
import type { CarriedKind } from "./haul.ts";
import { FULL, type Rank } from "./hit.ts";
import {
  dropBase,
  familyBase,
  type Item,
  itemInts,
  itemName,
  MAX_ITEM_LEVEL,
  readItem,
  rollItem,
  rollUnique,
} from "./items.ts";
import { dropChance, dropsFor } from "./laying.ts";
import { packOf } from "./packs.ts";
import { isBoarder } from "./raid.ts";
import { nextInt, type Rng } from "./rng.ts";
import { siegePays } from "./siege.ts";
import {
  type Actor,
  ADVENTURER,
  armsOf,
  levelOf,
  mending,
  rankOf,
  type World,
  type WorldEvent,
} from "./world.ts";

/** What lies on the ground. Append only: a snapshot holds the name, and the hash its index. */
export const DROP_KINDS = ["salvage", "magic", "rare", "unique", "reroll", "add", "acid"] as const;
export type DropKind = (typeof DROP_KINDS)[number];

/** The kinds a drop is drawn among, in the order of KIND_WEIGHTS. */
export const ITEM_KINDS = ["salvage", "magic", "rare", "unique"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** The weights of salvage, magic, rare and unique before any bonus. */
export const KIND_WEIGHTS = [1_561, 360, 78, 1] as const;

/** A bonus of 1, in hundredths, and the most the bonuses come to: 20. */
export const NO_BONUS = 100;
export const MOST_BONUS = 2_000;
/** Each bonus, in hundredths. */
export const BRUTE_BONUS = 200;
export const ROLL_BONUS = 500;
export const HORDE_BONUS = 200;
export const SHRINE_BONUS = 150;

/** What multiplies a drop's rare and unique weights, in 3.2's order. */
export interface BonusFrom {
  /** The kill was a brute's. */
  readonly brute?: boolean;
  /** An elite's or a chest's roll. */
  readonly roll?: boolean;
  /** A scout killed more than 12 tiles from the bubble, or anything of the siege. */
  readonly horde?: boolean;
  /** Each modifier on the landing, in hundredths (140 to 160), in section 9's order. */
  readonly modifiers?: readonly number[];
  /** A lucky shrine's boon on the citizen the drop is for. */
  readonly shrine?: boolean;
  /** The "+N% rare and unique drops" on that citizen's charm, as N. */
  readonly fortune?: number;
}

/**
 * The bonus on a drop's rare and unique weights, in hundredths: each factor
 * multiplied in, in 3.2's order, rounded down after each step, and never more
 * than MOST_BONUS.
 */
export function dropBonus(from: BonusFrom = {}): number {
  let bonus = NO_BONUS;
  const by = (factor: number): void => {
    bonus = Math.floor((bonus * factor) / NO_BONUS);
  };
  if (from.brute) by(BRUTE_BONUS);
  if (from.roll) by(ROLL_BONUS);
  if (from.horde) by(HORDE_BONUS);
  for (const m of from.modifiers ?? []) by(m);
  if (from.shrine) by(SHRINE_BONUS);
  if (from.fortune) by(NO_BONUS + from.fortune);
  return Math.min(bonus, MOST_BONUS);
}

/**
 * The weights a drop is drawn by under `bonus`, in hundredths so that a bonus
 * like 1.4 is not rounded away: salvage and magic as written, rare and unique
 * times the bonus. The others are not topped back up.
 */
export const kindWeights = (bonus: number): readonly [number, number, number, number] => [
  KIND_WEIGHTS[0] * NO_BONUS,
  KIND_WEIGHTS[1] * NO_BONUS,
  KIND_WEIGHTS[2] * bonus,
  KIND_WEIGHTS[3] * bonus,
];

/** The kind a `roll` drawn below the sum of `weights` gives. */
export function kindFor(weights: readonly number[], roll: number): ItemKind {
  let left = roll;
  for (let i = 0; i < ITEM_KINDS.length; i++) {
    left -= weights[i] as number;
    if (left < 0) return ITEM_KINDS[i] as ItemKind;
  }
  return "salvage";
}

/** A drop's kind under `bonus`, drawn from `rng`. */
export function rollKind(rng: Rng, bonus: number): ItemKind {
  const weights = kindWeights(bonus);
  return kindFor(weights, nextInt(rng, weights[0] + weights[1] + weights[2] + weights[3]));
}

/** A tool's chance, in hundredths of a percent: 0.5% fodder, 2% pack, 6% brute, before pay. */
export const TOOL_CHANCE: Readonly<Record<Exclude<Rank, "elite">, number>> = Object.freeze({
  fodder: 50,
  pack: 200,
  brute: 600,
});
/** An elite's or a chest's roll, and a boarder's, bring a tool this often. */
export const ROLL_TOOL = 2_000;
export const BOARDER_TOOL = 400;

/** A kill's tool chance, in hundredths of a percent: the rank's times the monster's pay, rounded down. */
export const toolChance = (rank: Exclude<Rank, "elite">, pay: number, per: number): number =>
  Math.floor((TOOL_CHANCE[rank] * pay) / per);

/** The tool a `roll` drawn below 100 gives: 80 Rerolls, 17 Adds and 3 Acid in 100. */
export const toolFor = (roll: number): "reroll" | "add" | "acid" =>
  roll < 80 ? "reroll" : roll < 97 ? "add" : "acid";

/** The item a drop of `kind` at item `level` holds, rolled from `rng`; null for salvage. */
export function rollDropItem(rng: Rng, kind: ItemKind, level: number): Item | null {
  if (kind === "salvage") return null;
  if (kind === "unique") return rollUnique(rng, level);
  return rollItem(rng, dropBase(rng, level), level, kind);
}

/**
 * A citizen's first elite or chest roll: a rare weapon of the family it
 * holds, at the elite's item level but never more than twice its Arms, so it
 * can wear it.
 */
export function firstRoll(rng: Rng, citizen: Actor, level: number): Item {
  const at = Math.max(1, Math.min(level, 2 * armsOf(citizen), MAX_ITEM_LEVEL));
  const family = citizen.weapon === "" ? "blade" : citizen.weapon;
  return rollItem(rng, familyBase(family, at), at, "rare");
}

/** A drop on the ground. */
export interface Drop {
  readonly id: number;
  /** The tile it lies on. */
  readonly x: number;
  readonly y: number;
  /** The tick it fell. */
  readonly tick: number;
  /** The citizen it is for. */
  readonly owner: number;
  readonly kind: CarriedKind;
  /** What a magic, rare or unique drop holds, its lines rolled at the drop; null for the rest. */
  readonly item: Item | null;
  /** Entries of a fallen citizen's bundle share its first drop id and their carrier's id. */
  readonly bundle?: { readonly id: number; readonly by: number; readonly count: number };
}

/** Salvage and magic are gone from the ground after this long: 90 seconds of TICKS_PER_SECOND. */
export const DROP_TICKS = 900;

/**
 * Drops draw from a generator of their own (`World.loot`), seeded from the
 * world's seed with this mixed in, so a loot rule never changes how a fight
 * goes, and a fight's crits never change what drops.
 */
export const LOOT_SEED = 0x6c6f_6f74;
/** The ground holds this many drops; past that the oldest salvage goes first, then magic. */
export const MOST_DROPS = 400;
/** An elite's rolls go to the citizens this near it when it dies, and to this many at most. */
export const ROLL_REACH = 9;
export const MOST_ROLLS = 20;
/** No citizen's count of rolls goes past this, which is all a snapshot need hold. */
export const ROLLS_COUNTED = 9_999;
/** A laid monster this many levels or more under the citizen its drop is for drops salvage only. */
export const TOO_FAR_UNDER = 10;

const fades = (kind: CarriedKind): boolean => kind === "salvage" || kind === "magic";
const loose = (drop: Drop): boolean => !drop.bundle && fades(drop.kind);

function put(
  world: World,
  events: WorldEvent[],
  at: { x: number; y: number },
  owner: number,
  monster: number,
  kind: DropKind,
  item: Item | null,
  chest?: number,
): void {
  const drop: Drop = {
    id: world.nextDrop++,
    x: at.x,
    y: at.y,
    tick: world.tick,
    owner,
    kind,
    item,
  };
  world.drops.push(drop);
  events.push({
    type: "drop",
    tick: world.tick,
    actor: owner,
    monster,
    ...(chest === undefined ? {} : { chest }),
    drop: drop.id,
    kind,
    name: item ? itemName(item) : "",
    x: at.x,
    y: at.y,
  });
}

/** Tools for a roll at `chance`: one for each whole 100% and one more on what is left. */
function tools(
  world: World,
  events: WorldEvent[],
  at: { x: number; y: number },
  owner: number,
  monster: number,
  chance: number,
  chest?: number,
): void {
  const n = dropsFor(chance, nextInt(world.loot, FULL));
  for (let i = 0; i < n; i++)
    put(world, events, at, owner, monster, toolFor(nextInt(world.loot, 100)), null, chest);
}

/** The citizen a `roll` drawn below the sum of `[id, damage]` pairs gives, each by its damage. */
export function ownerFor(sharers: readonly (readonly [number, number])[], roll: number): number {
  let left = roll;
  for (const [id, amount] of sharers) {
    left -= amount;
    if (left < 0) return id;
  }
  return (sharers[sharers.length - 1] as readonly [number, number])[0];
}

/** Whose a kill's drop is: the one citizen that damaged it, or one drawn by the damage each did. */
function ownerOf(world: World, sharers: readonly (readonly [number, number])[]): number {
  if (sharers.length === 1) return (sharers[0] as readonly [number, number])[0];
  let total = 0;
  for (const [, amount] of sharers) total += amount;
  return ownerFor(sharers, nextInt(world.loot, total));
}

/**
 * Whether a kill drops salvage only and no tool: a laid monster (a pack's, a
 * den's or a guard's) ten or more levels under the citizen its drop is for.
 * Elites never come here: their rolls always pay.
 */
export const salvageOnly = (laid: boolean, level: number, arms: number): boolean =>
  laid && level + TOO_FAR_UNDER <= arms;

/**
 * The citizens an elite's rolls go to: those standing within ROLL_REACH of
 * it, up and not mending; with more than MOST_ROLLS there, that many drawn
 * from `rng`, those who have never had a roll first. In id order.
 */
function rollersOf(world: World, at: { x: number; y: number }): Actor[] {
  const near = world.actors.filter(
    (a) =>
      a.kind === ADVENTURER &&
      a.hp > 0 &&
      !mending(a) &&
      Math.max(Math.abs(a.x - at.x), Math.abs(a.y - at.y)) <= ROLL_REACH,
  );
  if (near.length <= MOST_ROLLS) return near;
  const chosen: Actor[] = [];
  for (const group of [near.filter((a) => a.rolls === 0), near.filter((a) => a.rolls > 0)]) {
    while (chosen.length < MOST_ROLLS && group.length > 0) {
      chosen.push(group.splice(nextInt(world.loot, group.length), 1)[0] as Actor);
    }
  }
  return chosen.sort((a, b) => a.id - b.id);
}

/** One elite or chest roll at each recipient's feet. Chest shares have no monster id. */
export function shareLoot(
  world: World,
  at: { x: number; y: number },
  level: number,
  monster: number,
  events: WorldEvent[],
  {
    chest,
    captainShares,
  }: { chest?: number; captainShares?: readonly (readonly [number, number])[] } = {},
): void {
  for (const citizen of rollersOf(world, at)) {
    const first = citizen.rolls === 0;
    const kind = first ? "rare" : rollKind(world.loot, dropBonus({ roll: true }));
    const item = first
      ? firstRoll(world.loot, citizen, level)
      : rollDropItem(world.loot, kind, level);
    citizen.rolls = Math.min(ROLLS_COUNTED, citizen.rolls + 1);
    put(world, events, citizen, citizen.id, monster, kind, item, chest);
    if (!captainShares) tools(world, events, citizen, citizen.id, monster, ROLL_TOOL, chest);
  }
  if (captainShares) put(world, events, at, ownerOf(world, captainShares), monster, "add", null);
  trim(world);
}

/**
 * What `monster`, killed this tick, drops. Nothing unless a citizen damaged
 * it. An elite gives each citizen near it one roll at its own feet. Anything
 * else drops at its tile, for its owner: at its rank's chance times its pay,
 * each drop's kind drawn with a brute's bonus for a brute, and tools rolled
 * apart; a laid monster ten or more levels under its owner drops salvage
 * only and no tool.
 */
export function dropLoot(
  world: World,
  monster: Actor,
  byId: ReadonlyMap<number, Actor>,
  events: WorldEvent[],
): void {
  const sharers = monster.dealt.filter(([id]) => byId.get(id)?.kind === ADVENTURER);
  if (sharers.length === 0) return;
  const rank = rankOf(world, monster);
  const level = levelOf(world, monster);
  const boarder = isBoarder(monster);
  if (rank === "elite") {
    shareLoot(world, monster, level, monster.id, events, boarder ? { captainShares: sharers } : {});
    return;
  }
  const owner = ownerOf(world, sharers);
  // Past its share's weight the siege drops nothing for a citizen.
  if (monster.siege && !siegePays(world, byId.get(owner) as Actor)) return;
  const pack = packOf(world, monster);
  const under = salvageOnly(pack !== undefined, level, armsOf(byId.get(owner) as Actor));
  const pay = pack?.pay ?? 1;
  const per = pack?.per ?? 1;
  const n = dropsFor(dropChance(rank, pay, per), nextInt(world.loot, FULL));
  const bonus = dropBonus({ brute: rank === "brute", horde: monster.siege === true });
  for (let i = 0; i < n; i++) {
    const kind = under ? "salvage" : rollKind(world.loot, bonus);
    put(world, events, monster, owner, monster.id, kind, rollDropItem(world.loot, kind, level));
  }
  if (!under)
    tools(
      world,
      events,
      monster,
      owner,
      monster.id,
      boarder ? BOARDER_TOOL : toolChance(rank, pay, per),
    );
  trim(world);
}

/** Past MOST_DROPS, the oldest salvage goes, then the oldest magic, until the ground holds that many or none of either is left. */
export function trim(world: World): void {
  let over = world.drops.length - MOST_DROPS;
  if (over <= 0) return;
  const gone = new Set<number>();
  for (const kind of ["salvage", "magic"] as const) {
    for (const drop of world.drops) {
      if (over === 0) break;
      if (drop.bundle || drop.kind !== kind) continue;
      gone.add(drop.id);
      over--;
    }
  }
  world.drops = world.drops.filter((d) => !gone.has(d.id));
}

/** Salvage and magic DROP_TICKS old are gone from the ground. */
export function fadeDrops(world: World): void {
  if (!world.drops.some((d) => loose(d) && world.tick - d.tick >= DROP_TICKS)) return;
  world.drops = world.drops.filter((d) => !loose(d) || world.tick - d.tick < DROP_TICKS);
}

/** The ground's drops as whole numbers, for the world's hash. */
export const dropsInts = (world: World): number[] => [
  world.loot.a,
  world.loot.b,
  world.loot.c,
  world.loot.d,
  world.nextDrop,
  world.drops.length,
  ...world.drops.flatMap((d) => [
    d.id,
    d.x,
    d.y,
    d.tick,
    d.owner,
    d.kind === "ore" ? DROP_KINDS.length : DROP_KINDS.indexOf(d.kind),
    ...(d.item ? [1, ...itemInts(d.item)] : [0]),
    ...(d.bundle ? [-1, d.bundle.id, d.bundle.by, d.bundle.count] : []),
  ]),
];

/** Longer lists than this are not read from a snapshot: far past what the ground's rules let lie. */
const MOST_READ = 20_000;

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype;
const field = (o: Record<string, unknown>, key: string): unknown =>
  Object.hasOwn(o, key) ? o[key] : undefined;
const isInt = isInt32;

/**
 * A copy of the ground's drops if `raw` lists them as a world at `tick`
 * could hold them, else null: ids rising and under `nextDrop`, each on
 * ground `walkable` allows, fallen by `tick` (salvage and magic within
 * DROP_TICKS of it), for a citizen in `citizens`, of a known kind, and
 * holding an item of its kind's rarity exactly when it is magic, rare or
 * unique. Over MOST_DROPS only if no salvage or magic is left to go.
 */
export function readDrops(
  raw: unknown,
  nextDrop: unknown,
  rawLoot: unknown,
  tick: number,
  citizens: ReadonlySet<number>,
  walkable: (x: number, y: number) => boolean,
): { drops: Drop[]; nextDrop: number; loot: Rng } | null {
  if (!isInt(nextDrop) || nextDrop < 1) return null;
  if (!isPlain(rawLoot)) return null;
  const loot = {
    a: field(rawLoot, "a"),
    b: field(rawLoot, "b"),
    c: field(rawLoot, "c"),
    d: field(rawLoot, "d"),
  };
  if (!isInt(loot.a) || !isInt(loot.b) || !isInt(loot.c) || !isInt(loot.d)) return null;
  if (!Array.isArray(raw) || raw.length > MOST_READ) return null;
  const drops: Drop[] = [];
  const bundles = new Map<number, Drop>();
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    if (!Object.hasOwn(raw, i)) return null;
    const item = raw[i] as unknown;
    if (!isPlain(item)) return null;
    const id = field(item, "id");
    const x = field(item, "x");
    const y = field(item, "y");
    const at = field(item, "tick");
    const owner = field(item, "owner");
    const kind = field(item, "kind");
    const held = field(item, "item");
    if (!isInt(id) || id <= last || id >= nextDrop) return null;
    last = id;
    if (!isInt(x) || !isInt(y) || !walkable(x, y)) return null;
    if (typeof at !== "number" || !Number.isSafeInteger(at) || at < 0 || at > tick) return null;
    if (!isInt(owner) || !citizens.has(owner)) return null;
    if (kind !== "ore" && !DROP_KINDS.includes(kind as DropKind)) return null;
    const k = kind as CarriedKind;
    let read: Item | null = null;
    if (k === "magic" || k === "rare" || k === "unique") {
      read = readItem(held);
      if (!read || read.rarity !== k) return null;
    } else if (held !== null) return null;
    const rawBundle = field(item, "bundle");
    let bundle: Drop["bundle"];
    if (rawBundle !== undefined) {
      if (!isPlain(rawBundle)) return null;
      const { id: first, by, count } = rawBundle;
      if (
        !isInt(first) ||
        first < 1 ||
        first > id ||
        !isInt(by) ||
        !citizens.has(by) ||
        !isInt(count) ||
        count < 1 ||
        count > (read ? 1 : k === "salvage" || k === "ore" ? 40 : 20)
      )
        return null;
      const earlier = bundles.get(first);
      if (
        earlier &&
        (earlier.x !== x || earlier.y !== y || earlier.tick !== at || earlier.bundle?.by !== by)
      )
        return null;
      bundle = { id: first, by, count };
    } else if (k === "ore" || (fades(k) && tick - at >= DROP_TICKS)) return null;
    const drop = { id, x, y, tick: at, owner, kind: k, item: read, ...(bundle ? { bundle } : {}) };
    if (bundle) bundles.set(bundle.id, drop);
    drops.push(drop);
  }
  if (drops.length > MOST_DROPS && drops.some(loose)) return null;
  return { drops, nextDrop, loot: { a: loot.a, b: loot.b, c: loot.c, d: loot.d } };
}
