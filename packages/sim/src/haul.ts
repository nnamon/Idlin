// What a citizen carries home and who may pick up what, as docs/slice.md
// sections 3.3 and 3.5 have it: the bag of HAUL_SLOTS slots and its slowing,
// ownership and carrying for another, `keep`, banking and equipping on the
// ramp, and the horde's lost list that a strip at lift-off adds to (section 8).
// Integers only; nothing here draws from a generator.

import { walkable } from "./atlas.ts";
import { DROP_KINDS, type Drop, type DropKind, trim } from "./drops.ts";
import { isInt32 } from "./hash.ts";
import {
  baseOf,
  canWear,
  type Item,
  itemInts,
  itemName,
  readItem,
  SLOTS,
  type Slot,
} from "./items.ts";
import { recordBank } from "./tally.ts";
import type { Family } from "./weapons.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  armsOf,
  mending,
  tooClose,
  type World,
  type WorldEvent,
} from "./world.ts";

/** The bag's slots. An item takes one; tools stack TOOL_STACK to a slot and salvage SALVAGE_STACK. */
export const HAUL_SLOTS = 4;
export const TOOL_STACK = 5;
export const SALVAGE_STACK = 10;
/** The salvage one salvage drop holds (section 3.2's table). */
export const SALVAGE_PER_DROP = 3;
/** A drop is picked up from its own tile or one beside it, a diagonal counting one. */
export const PICK_REACH = 1;
/** Another's rare, unique, Add or Acid may be carried for it once it is more than this many steps from the drop. */
export const CARRY_REACH = 10;
/** Another's magic, salvage and Rerolls may be kept once this old: 30 seconds. */
export const OWNED_TICKS = 300;
/** The horde's lost list holds this many: the best rares and uniques lost at lift-off. */
export const LOST_MOST = 12;
/** Banked items kept on hand; past this the oldest magic goes, then rare. */
export const BANKED_ITEMS = 64;
/** No banked count goes past this. */
export const BANKED_MOST = 1_000_000_000;
const PURSE_MOST = 40;
/** What `drop_distance` reads when there is none. */
export const NO_DROP = 9999;

/** `keep`'s values, as Deckhand declares them: `any`, `magic`, `rare`. */
export const KEEP_ANY = 0;
export const KEEP_MAGIC = 1;
export const KEEP_RARE = 2;

/** What `drop_distance(n)` looks for: its own drops, or another's it may carry or keep. */
export const MINE = 0;
export const THEIRS = 1;

export type CarriedKind = DropKind | "ore";
const isCarriedKind = (kind: unknown): kind is CarriedKind =>
  kind === "ore" || DROP_KINDS.includes(kind as DropKind);

/** One entry in a bag: an item, or a stack of ore, salvage or tools, for its owner. */
export interface Carried {
  readonly kind: CarriedKind;
  /** The citizen it is for: the carrier's own id, or the owner it is carried for. */
  readonly owner: number;
  /** The item a magic, rare or unique entry is; null for a stack. */
  readonly item: Item | null;
  /** 1 for an item; the salvage or tools in a stack. */
  count: number;
}

/** What a citizen has banked and has not equipped or spent. */
export interface Banked {
  salvage: number;
  ore: number;
  reroll: number;
  add: number;
  acid: number;
  /** Magic, rare and unique items, oldest first, BANKED_ITEMS at most. */
  items: Item[];
}

/** A rare or unique lost at lift-off, under the citizen it was for. */
export interface Lost {
  readonly owner: number;
  readonly item: Item;
}

export const emptyBanked = (): Banked => ({
  salvage: 0,
  ore: 0,
  reroll: 0,
  add: 0,
  acid: 0,
  items: [],
});

/** Loot in the worn slots. An empty weapon slot uses the issued level-1 weapon. */
export type Equipped = Record<Slot, Item | null>;
export const emptyEquipped = (): Equipped => ({ weapon: null, coat: null, charm: null });

const isItemKind = (kind: CarriedKind): boolean =>
  kind === "magic" || kind === "rare" || kind === "unique";
const isTool = (kind: CarriedKind): boolean =>
  kind === "reroll" || kind === "add" || kind === "acid";
/** The kinds that are their owner's for the whole landing, and may be carried for it. */
const isNamed = (kind: CarriedKind): boolean =>
  kind === "rare" || kind === "unique" || kind === "add" || kind === "acid";

/** How many of a kind one slot holds. */
export const stackOf = (kind: CarriedKind): number =>
  kind === "salvage" || kind === "ore" ? SALVAGE_STACK : isTool(kind) ? TOOL_STACK : 1;

/** How many a drop of `kind` puts in the bag. */
export const countOf = (kind: CarriedKind): number => (kind === "salvage" ? SALVAGE_PER_DROP : 1);

/** The slots a bag's entries fill. */
export const slotsOf = (haul: readonly Carried[]): number => {
  let slots = 0;
  for (const c of haul) slots += Math.ceil(c.count / stackOf(c.kind));
  return slots;
};

/**
 * Ticks a step takes with `slots` of the bag full: one more at the last but
 * one slot and two more at the last (section 3.5), before a chill's slowing.
 */
export const ladenStep = (step: number, slots: number): number =>
  step + Math.max(0, Math.min(2, slots - (HAUL_SLOTS - 2)));

/**
 * A saved bag's entries as far as their slots go, for adopt to time a step
 * before readState has judged the bag: an entry of an unknown kind or count
 * is left out, and nothing past HAUL_SLOTS slots is kept.
 */
export function looseHaul(raw: unknown): Carried[] {
  if (!Array.isArray(raw)) return [];
  const haul: Carried[] = [];
  for (const c of raw as unknown[]) {
    if (typeof c !== "object" || c === null) continue;
    const { kind, count } = c as Record<string, unknown>;
    if (!isCarriedKind(kind) || !isInt32(count) || count < 1) continue;
    const entry = { kind, owner: 0, item: null, count };
    if (slotsOf([...haul, entry]) > HAUL_SLOTS) break;
    haul.push(entry);
  }
  return haul;
}

/** How highly a drop of `kind` ranks against `keep`: salvage 0, magic 1, rare and unique 2. */
const keepRank = (kind: DropKind): number =>
  kind === "salvage" ? KEEP_ANY : kind === "magic" ? KEEP_MAGIC : KEEP_RARE;

/** The citizen's `keep`, read from its program's param of that name; `any` if it has none. */
export function keepOf(world: World, actor: Actor): number {
  const program = world.programs[actor.program];
  const index = program ? program.params.findIndex((p) => p.name === "keep") : -1;
  return index < 0 ? KEEP_ANY : (actor.params[index] as number);
}

/** Whether a citizen with `keep` walks to and keeps a drop of `kind`: at or above it, and tools always. */
export const wanted = (kind: CarriedKind, keep: number): boolean =>
  kind === "ore" || isTool(kind) || keepRank(kind) >= keep;

/** An item's worth for a swap: its rarity, then its item level. */
const worth = (item: Item): number =>
  (item.rarity === "unique" ? 3 : item.rarity === "rare" ? 2 : 1) * 1000 + item.level;

/** Whether the front has broken the shield, from which anything on the ground is anyone's to keep. */
const broken = (world: World): boolean => (world.cycle?.broke ?? 0) > 0;

/** Whether `owner` is away from `drop` as 3.3 has it: gone, mending, aboard, or more than CARRY_REACH steps off. */
function ownerAway(world: World, owner: number, drop: Drop): boolean {
  const o = world.actors.find((a) => a.id === owner);
  if (!o || mending(o) || aboard(world.atlas, o.x, o.y)) return true;
  return Math.abs(o.x - drop.x) + Math.abs(o.y - drop.y) > CARRY_REACH;
}

/**
 * How `actor` may take `drop`: "keep" it as its own, "carry" it home for its
 * owner, or null. Its own it keeps. From the break anything is anyone's.
 * Before it, another's rare, unique, Add or Acid is carried for its owner
 * while the owner is away, and another's magic, salvage or Reroll is kept
 * once OWNED_TICKS old.
 */
export function mayTake(world: World, actor: Actor, drop: Drop): "keep" | "carry" | null {
  if (drop.bundle) {
    if (drop.bundle.by !== actor.id) return null;
    return drop.owner === actor.id ? "keep" : "carry";
  }
  if (drop.owner === actor.id || broken(world)) return "keep";
  if (isNamed(drop.kind)) return ownerAway(world, drop.owner, drop) ? "carry" : null;
  return world.tick - drop.tick >= OWNED_TICKS ? "keep" : null;
}

/** The entry a drop taken as `how` becomes in `actor`'s bag. */
const entryOf = (actor: Actor, drop: Drop, how: "keep" | "carry"): Carried => ({
  kind: drop.kind,
  owner: how === "keep" ? actor.id : drop.owner,
  item: drop.item,
  count: drop.bundle?.count ?? countOf(drop.kind),
});

const ownDrop = (drop: Drop, actor: Actor): boolean => (drop.bundle?.by ?? drop.owner) === actor.id;

/**
 * Where `entry` would go in `haul`: "add" when it fits, the index of the
 * worst own item it would be swapped for when the bag is full and it is a
 * better item kept as one's own, or null. A swap never takes out a unique or
 * an item carried for another. Stacks are one per kind and owner.
 */
export function roomFor(
  haul: readonly Carried[],
  entry: Carried,
  self: number,
): "add" | number | null {
  const stack = haul.find(
    (c) => c.item === null && c.kind === entry.kind && c.owner === entry.owner,
  );
  const before = slotsOf(haul);
  const grows =
    entry.item !== null
      ? 1
      : stack
        ? Math.ceil((stack.count + entry.count) / stackOf(entry.kind)) -
          Math.ceil(stack.count / stackOf(entry.kind))
        : Math.ceil(entry.count / stackOf(entry.kind));
  if (before + grows <= HAUL_SLOTS) return "add";
  if (entry.item === null || entry.owner !== self) return null;
  let worst = -1;
  haul.forEach((c, i) => {
    if (c.item === null || c.owner !== self || c.item.rarity === "unique") return;
    if (worst < 0 || worth(c.item) < worth((haul[worst] as Carried).item as Item)) worst = i;
  });
  if (worst < 0) return null;
  return worth(entry.item) > worth((haul[worst] as Carried).item as Item) ? worst : null;
}

/** Whether `actor` would pick up `drop` and has room for it, and how it would take it. */
function takes(world: World, actor: Actor, drop: Drop, keep: number): "keep" | "carry" | null {
  const how = mayTake(world, actor, drop);
  if (how === null) return null;
  if (how === "keep" && !wanted(drop.kind, keep)) return null;
  return roomFor(actor.haul, entryOf(actor, drop, how), actor.id) === null ? null : how;
}

const reach = (actor: Actor, drop: Drop): number =>
  Math.max(Math.abs(actor.x - drop.x), Math.abs(actor.y - drop.y));

/**
 * Whether `actor` can get within PICK_REACH of `drop`: it is there already,
 * or a tile there can be walked on and is not one it stands off (`tooClose`).
 * Out on a landing a drop with a monster beside every tile round it is out
 * of reach until the monster moves or dies; a walk to it would end at the
 * stand-off ring with nothing to pick up.
 */
function inReachOf(world: World, actor: Actor, drop: Drop): boolean {
  if (reach(actor, drop) <= PICK_REACH) return true;
  for (let y = drop.y - PICK_REACH; y <= drop.y + PICK_REACH; y++)
    for (let x = drop.x - PICK_REACH; x <= drop.x + PICK_REACH; x++)
      if (walkable(world.atlas, x, y) && !tooClose(world, actor, x, y)) return true;
  return false;
}

/**
 * The drop `drop_distance(n)` finds: of its own drops (`n` MINE) or of
 * another's (THEIRS), one it would pick up, has room for and can get within
 * reach of (`inReachOf`), nearest in a straight grid line, the lower id on a
 * tie. Any other `n` finds none.
 */
export function nearestDrop(world: World, actor: Actor, n: number): Drop | undefined {
  if (actor.kind !== ADVENTURER || (n !== MINE && n !== THEIRS)) return undefined;
  const keep = keepOf(world, actor);
  let best: Drop | undefined;
  let bestSteps = 0;
  for (const drop of world.drops) {
    if (ownDrop(drop, actor) !== (n === MINE)) continue;
    const s = Math.abs(actor.x - drop.x) + Math.abs(actor.y - drop.y);
    if (best && s >= bestSteps) continue;
    if (takes(world, actor, drop, keep) === null || !inReachOf(world, actor, drop)) continue;
    best = drop;
    bestSteps = s;
  }
  return best;
}

/** `drop_distance`'s reading of `drop`: 0 within PICK_REACH, where `pick_up` takes it, else the steps to it. */
export const dropSteps = (actor: Actor, drop: Drop | undefined): number =>
  !drop
    ? NO_DROP
    : reach(actor, drop) <= PICK_REACH
      ? 0
      : Math.abs(actor.x - drop.x) + Math.abs(actor.y - drop.y);

/** `pick_up`'s order among several drops within reach, worst first. */
const PICK_ORDER: readonly CarriedKind[] = [
  "ore",
  "salvage",
  "reroll",
  "magic",
  "add",
  "acid",
  "rare",
  "unique",
];
const pickRank = (drop: Drop): number => PICK_ORDER.indexOf(drop.kind);

/**
 * Picks up one drop within PICK_REACH: its own before another's, the better
 * kind first, then the lower id. An item a full bag swaps out goes back on
 * the ground at its feet, still its owner's. False if there was none it
 * would take.
 */
export function pickUp(world: World, actor: Actor, events: WorldEvent[]): boolean {
  if (actor.kind !== ADVENTURER) return false;
  const keep = keepOf(world, actor);
  let best: { drop: Drop; how: "keep" | "carry" } | undefined;
  for (const drop of world.drops) {
    if (reach(actor, drop) > PICK_REACH) continue;
    const how = takes(world, actor, drop, keep);
    if (how === null) continue;
    if (best) {
      const mineNow = ownDrop(drop, actor);
      const mineBest = ownDrop(best.drop, actor);
      if (mineNow !== mineBest ? !mineNow : pickRank(drop) <= pickRank(best.drop)) continue;
    }
    best = { drop, how };
  }
  if (!best) return false;
  const { drop, how } = best;
  const entry = entryOf(actor, drop, how);
  const room = roomFor(actor.haul, entry, actor.id);
  world.drops = world.drops.filter((d) => d !== drop);
  if (typeof room === "number") {
    const item = (actor.haul.splice(room, 1)[0] as Carried).item as Item;
    world.drops.push({
      id: world.nextDrop++,
      x: actor.x,
      y: actor.y,
      tick: world.tick,
      owner: actor.id,
      kind: item.rarity,
      item,
    });
    // A ground over MOST_DROPS holds no salvage or magic, so a magic let go
    // there goes the way a kill's would.
    trim(world);
  }
  addToHaul(actor, entry);
  events.push({
    type: "pickup",
    tick: world.tick,
    actor: actor.id,
    drop: drop.id,
    kind: drop.kind,
    owner: entry.owner,
  });
  return true;
}

/** Adds an entry already checked with roomFor. */
export function addToHaul(actor: Actor, entry: Carried): void {
  const stack = actor.haul.find(
    (c) => c.item === null && c.kind === entry.kind && c.owner === entry.owner,
  );
  if (entry.item === null && stack) stack.count += entry.count;
  else actor.haul.push(entry);
}

/** Adds an entry to the bank: a stack to its count, an item to the list. */
function addBanked(banked: Banked, entry: Carried): void {
  if (entry.item === null) {
    const k = entry.kind as "salvage" | "ore" | "reroll" | "add" | "acid";
    banked[k] = Math.min(BANKED_MOST, banked[k] + entry.count);
    return;
  }
  banked.items.push(entry.item);
}

function bankEntry(world: World, owner: Actor, entry: Carried): void {
  if (world.cycle && entry.kind === "salvage") {
    const purse = Math.min(
      Math.floor(entry.count / 2),
      Math.max(0, PURSE_MOST - owner.banked.salvage),
    );
    owner.banked.salvage += purse;
    world.holdSalvage = Math.min(BANKED_MOST, world.holdSalvage + entry.count - purse);
  } else {
    addBanked(owner.banked, entry);
  }
}

/** Raid drops land on the deck and go straight to the owner's stash. */
export function bankDeckDrops(world: World, events: WorldEvent[]): void {
  if (world.drops.length === 0) return;
  const owners = new Map(world.actors.map((a) => [a.id, a]));
  for (const drop of world.drops) {
    const owner = owners.get(drop.owner);
    if (!owner) continue;
    const count = countOf(drop.kind);
    bankEntry(world, owner, { kind: drop.kind, count, owner: owner.id, item: drop.item });
    equipBanked(owner);
    trimBanked(owner.banked);
    events.push({
      type: "bank",
      tick: world.tick,
      actor: owner.id,
      owner: owner.id,
      kind: drop.kind,
      count,
    });
  }
  world.drops = [];
}

/** Keeps the bank within its cap, dropping the oldest item of the lowest rarity first. */
function trimBanked(banked: Banked): void {
  for (const rarity of ["magic", "rare", "unique"] as const) {
    while (banked.items.length > BANKED_ITEMS) {
      const i = banked.items.findIndex((item) => item.rarity === rarity);
      if (i < 0) break;
      banked.items.splice(i, 1);
    }
  }
}

/**
 * Banks `actor`'s haul if it stands on the ramp or aboard: its own to its
 * banked list, an item carried for another to the owner's (its own if the
 * owner has left the city). A carrier is paid a Reroll the first time a
 * landing it banks something for another. True if anything was banked.
 */
export function bankHaul(world: World, actor: Actor, events: WorldEvent[]): boolean {
  if (actor.haul.length === 0 || !aboard(world.atlas, actor.x, actor.y)) return false;
  let carried = false;
  const overflowing = new Set<Actor>();
  for (const entry of actor.haul) {
    const owner = entry.owner === actor.id ? actor : world.actors.find((a) => a.id === entry.owner);
    const to = owner ?? actor;
    if (to !== actor) carried = true;
    bankEntry(world, to, entry);
    if (world.plate) recordBank(actor, to, entry);
    if (to.banked.items.length > BANKED_ITEMS) overflowing.add(to);
    events.push({
      type: "bank",
      tick: world.tick,
      actor: actor.id,
      owner: to.id,
      kind: entry.kind,
      count: entry.count,
    });
  }
  // A wearer can make room before any spares have to go. Check the owner
  // here too: a carrier may bank after the owner's turn this tick.
  for (const owner of overflowing) {
    if (
      owner.kind === ADVENTURER &&
      !mending(owner) &&
      aboard(world.atlas, owner.x, owner.y) &&
      owner.status.freeze === 0 &&
      owner.windup === 0 &&
      owner.recover === 0 &&
      owner.moveTicksLeft <= 1
    )
      equipBanked(owner);
    trimBanked(owner.banked);
  }
  actor.haul = [];
  if (carried && actor.paid === 0) {
    actor.paid = 1;
    addBanked(actor.banked, { kind: "reroll", owner: actor.id, item: null, count: 1 });
  }
  return true;
}

/**
 * Equips improvements from the bank, leaving uniques, spare items and
 * replaced gear there. Until presets score item lines, use the bag's order
 * of rarity and item level. A tie keeps the item already worn.
 */
export function equipBanked(actor: Actor): void {
  const arms = armsOf(actor);
  const { items } = actor.banked;
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as Item;
    if (item.rarity === "unique" || !canWear(arms, item)) continue;
    const base = baseOf(item.base);
    if (!base || (base.slot === "weapon" && base.family !== actor.weapon)) continue;
    const worn = actor.equipped[base.slot];
    if (worn && worth(worn) >= worth(item)) continue;
    actor.equipped[base.slot] = item;
    if (worn) items[i] = worn;
    else {
      items.splice(i, 1);
      i--;
    }
  }
}

/** Whether `a` ranks above `b` on the lost list: a unique before a rare, then the higher item level. */
const lostBefore = (a: Lost, b: Lost): boolean =>
  (a.item.rarity === "unique") !== (b.item.rarity === "unique")
    ? a.item.rarity === "unique"
    : a.item.level > b.item.level;

/** Puts `item` on the lost list under `owner`, keeping the LOST_MOST best, an earlier one first on a tie. */
export function addLost(world: World, owner: number, item: Item): void {
  const entry = { owner, item };
  let at = world.lost.length;
  while (at > 0 && lostBefore(entry, world.lost[at - 1] as Lost)) at--;
  if (at >= LOST_MOST) return;
  world.lost.splice(at, 0, entry);
  if (world.lost.length > LOST_MOST) world.lost.length = LOST_MOST;
}

/**
 * A strip takes the haul and all worn gear. Rares and uniques go on the
 * lost list under the citizen they belonged to. Banked items can replace
 * the kit that was lost.
 */
export function strip(world: World, actor: Actor): void {
  for (const entry of actor.haul)
    if (entry.item && entry.item.rarity !== "magic") addLost(world, entry.owner, entry.item);
  actor.haul = [];
  for (const slot of SLOTS) {
    const item = actor.equipped[slot];
    if (item && item.rarity !== "magic") addLost(world, actor.id, item);
  }
  actor.equipped = emptyEquipped();
  equipBanked(actor);
}

/** A fallen citizen's bag lies where it fell, with each stack and its owner intact. */
export function leaveBundle(world: World, actor: Actor): void {
  const first = world.nextDrop;
  for (const entry of actor.haul) {
    const { count, kind, item, owner } = entry;
    world.drops.push({
      id: world.nextDrop++,
      x: actor.x,
      y: actor.y,
      tick: world.tick,
      owner,
      kind,
      item,
      bundle: { id: first, by: actor.id, count },
    });
  }
  actor.haul = [];
  trim(world);
}

/** The lift's tally names what was in the bag and what was being worn. */
export function lossOf(actor: Actor): string {
  const items = actor.haul.map((entry) =>
    entry.item ? itemName(entry.item) : `${entry.count} ${entry.kind}`,
  );
  for (const slot of SLOTS) {
    const worn = actor.equipped[slot];
    if (worn) items.push(itemName(worn));
  }
  return items.length === 0 ? "nothing lost" : `lost ${items.join(", ")}`;
}

/** How much loot `actor` has banked, as the corner's sack counts it: each item, tool and salvage. */
export const bankedCount = (actor: Pick<Actor, "banked">): number =>
  actor.banked.items.length +
  actor.banked.salvage +
  actor.banked.ore +
  actor.banked.reroll +
  actor.banked.add +
  actor.banked.acid;

/** A citizen's bag, banked loot and pay as whole numbers, for the world's hash. */
export const haulInts = (actor: Actor): number[] => [
  actor.haul.length,
  ...actor.haul.flatMap((c) => [
    c.kind === "ore" ? DROP_KINDS.length : DROP_KINDS.indexOf(c.kind),
    c.owner,
    c.count,
    ...(c.item ? [1, ...itemInts(c.item)] : [0]),
  ]),
  actor.banked.salvage,
  actor.banked.reroll,
  actor.banked.add,
  actor.banked.acid,
  actor.banked.items.length,
  ...actor.banked.items.flatMap(itemInts),
  actor.paid,
  ...(actor.banked.ore ? [-1, actor.banked.ore] : []),
];

/** Worn loot in slot order, with a presence flag before each item. */
export const equippedInts = (equipped: Equipped): number[] =>
  SLOTS.flatMap((slot) => {
    const item = equipped[slot];
    return item ? [1, ...itemInts(item)] : [0];
  });

/** The lost list as whole numbers, for the world's hash. */
export const lostInts = (world: World): number[] => [
  world.lost.length,
  ...world.lost.flatMap((l) => [l.owner, ...itemInts(l.item)]),
];

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype;
const field = (o: Record<string, unknown>, key: string): unknown =>
  Object.hasOwn(o, key) ? o[key] : undefined;

/** Reads the worn items, checking the slots, the weapon family and the Arms requirement. */
export function readEquipped(raw: unknown, family: Family | "", arms: number): Equipped | null {
  if (!isPlain(raw)) return null;
  const equipped = emptyEquipped();
  for (const slot of SLOTS) {
    const value = field(raw, slot);
    if (value === null) continue;
    const item = readItem(value);
    if (!family || !item || item.rarity === "unique" || !canWear(arms, item)) return null;
    const base = baseOf(item.base);
    if (base?.slot !== slot || (slot === "weapon" && base.family !== family)) return null;
    equipped[slot] = item;
  }
  return equipped;
}

/** A list read whole, or null if it is not a plain array of at most `most`. */
function list(raw: unknown, most: number): unknown[] | null {
  if (!Array.isArray(raw) || raw.length > most) return null;
  for (let i = 0; i < raw.length; i++) if (!Object.hasOwn(raw, i)) return null;
  return raw as unknown[];
}

/**
 * A copy of a citizen's bag if `raw` is one citizen `self` could carry,
 * else null: entries of a known kind, an item of its kind's rarity in each
 * magic, rare or unique one with a count of 1, a stack of salvage or tools
 * with none, one stack to a kind and owner, HAUL_SLOTS slots at most, and
 * only a rare, unique, Add or Acid for another. Owners are checked against
 * the world's citizens once all are read (`haulOwners`).
 */
export function readHaul(raw: unknown, self: number): Carried[] | null {
  const items = list(raw, HAUL_SLOTS * SALVAGE_STACK);
  if (!items) return null;
  const haul: Carried[] = [];
  for (const c of items) {
    if (!isPlain(c)) return null;
    const kind = field(c, "kind");
    const owner = field(c, "owner");
    const count = field(c, "count");
    const held = field(c, "item");
    if (!isCarriedKind(kind)) return null;
    const k = kind;
    if (!isInt32(owner) || owner < 1 || !isInt32(count) || count < 1) return null;
    if (owner !== self && !isNamed(k)) return null;
    let item: Item | null = null;
    if (isItemKind(k)) {
      item = readItem(held);
      if (!item || item.rarity !== k || count !== 1) return null;
    } else {
      if (held !== null) return null;
      if (haul.some((h) => h.kind === k && h.owner === owner)) return null;
    }
    haul.push({ kind: k, owner, item, count });
  }
  return slotsOf(haul) <= HAUL_SLOTS ? haul : null;
}

/** A copy of a citizen's banked loot if `raw` is one, else null. */
export function readBanked(raw: unknown): Banked | null {
  if (!isPlain(raw)) return null;
  const counts = (["salvage", "reroll", "add", "acid", "ore"] as const).map((k) => field(raw, k));
  if (!counts.every((n) => isInt32(n) && n >= 0 && n <= BANKED_MOST)) return null;
  const rawItems = list(field(raw, "items"), BANKED_ITEMS);
  if (!rawItems) return null;
  const items: Item[] = [];
  for (const r of rawItems) {
    const item = readItem(r);
    if (!item) return null;
    items.push(item);
  }
  const [salvage, reroll, add, acid, ore] = counts as number[];
  return {
    salvage: salvage as number,
    ore: ore as number,
    reroll: reroll as number,
    add: add as number,
    acid: acid as number,
    items,
  };
}

/** A copy of the lost list if `raw` is one: LOST_MOST at most, rares and uniques, best first. */
export function readLost(raw: unknown, citizens: ReadonlySet<number>): Lost[] | null {
  const items = list(raw, LOST_MOST);
  if (!items) return null;
  const lost: Lost[] = [];
  for (const l of items) {
    if (!isPlain(l)) return null;
    const owner = field(l, "owner");
    const item = readItem(field(l, "item"));
    if (!isInt32(owner) || !citizens.has(owner) || !item || item.rarity === "magic") return null;
    const entry = { owner, item };
    const last = lost.at(-1);
    if (last && lostBefore(entry, last)) return null;
    lost.push(entry);
  }
  return lost;
}
