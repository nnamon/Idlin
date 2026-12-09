// What a citizen carries home and who may pick up what, as docs/slice.md
// sections 3.3 to 3.6 have it: the bag of HAUL_SLOTS slots and its slowing,
// ownership and carrying for another, `keep`, banking on the ramp, opening
// and wearing, the stash, the kits and the rack and the gear commands that
// work them, and the horde's lost list that a strip at lift-off adds to
// (section 8). Integers only; nothing here draws from a generator.

import { DROP_KINDS, type Drop, type DropKind, trim } from "./drops.ts";
import { isInt32 } from "./hash.ts";
import type { Element } from "./hit.ts";
import {
  baseOf,
  canWear,
  type Item,
  itemInts,
  itemName,
  readItem,
  SLOTS,
  type Slot,
  uniqueOf,
} from "./items.ts";
import { recordBank } from "./tally.ts";
import type { Family } from "./weapons.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  armsOf,
  mending,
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
/** Banked items waiting to be opened; past this the oldest is put away unopened, without being worn. */
export const UNOPENED_MOST = 64;
/** The stash's numbered slots (section 3.6), and how many of them can be locked at once. */
export const STASH_SLOTS = 12;
export const MOST_LOCKS = 8;
/** The kits, in the order a tie between two goes. */
export const ELEMENTS = ["fire", "cold", "lightning"] as const satisfies readonly Element[];
/** The slots a kit has a place for. */
export const KIT_SLOTS = ["coat", "charm"] as const satisfies readonly Slot[];
export type KitSlot = (typeof KIT_SLOTS)[number];
/** The rack has no limit; a saved one longer than this is refused, so a forged file cannot fill memory. */
export const RACK_READ_MOST = 100_000;
/** The salvage a scrapped item gives. */
export const SCRAP_SALVAGE: Readonly<Record<"magic" | "rare", number>> = { magic: 2, rare: 5 };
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

/** An item in a stash slot. */
export interface Stashed {
  readonly item: Item;
  /** Its place in the order things were stashed, from `Banked.next`: the lower, the older. */
  readonly at: number;
  locked: boolean;
}

/** A kit's coat and charm, or the coat and charm a worn kit set aside. */
export type Kit = Record<KitSlot, Item | null>;

/** What a citizen keeps in the city (section 3.6) and has not equipped or spent. */
export interface Banked {
  salvage: number;
  ore: number;
  reroll: number;
  add: number;
  acid: number;
  /** Magic, rare and unique items banked and not yet opened, oldest first, UNOPENED_MOST at most. */
  unopened: Item[];
  /** STASH_SLOTS slots; slot n is at index n - 1. Never a unique. */
  stash: (Stashed | null)[];
  /** The `at` the next stashed item takes. */
  next: number;
  /** The three kits. A worn kit's pieces stay in it and are worn too. */
  kits: Record<Element, Kit>;
  /** Every unique brought home and not worn, in the order it came. */
  rack: Item[];
  /** The kit being worn, or "". */
  kit: Element | "";
  /** The worn slots the kit covers, as slot bits (`slotBit`); 0 with no kit. */
  covers: number;
  /** What the kit's pieces displaced in the slots it covers; empty elsewhere. */
  aside: Kit;
  /** The worn slots its chatter set with `!wear`, as slot bits; the automatic swap leaves them alone. */
  chosen: number;
}

/** A worn slot's bit in `covers` and `chosen`: weapon 1, coat 2, charm 4. */
export const slotBit = (slot: Slot): number => 1 << SLOTS.indexOf(slot);

const emptyKit = (): Kit => ({ coat: null, charm: null });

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
  unopened: [],
  stash: new Array<Stashed | null>(STASH_SLOTS).fill(null),
  next: 0,
  kits: { fire: emptyKit(), cold: emptyKit(), lightning: emptyKit() },
  rack: [],
  kit: "",
  covers: 0,
  aside: emptyKit(),
  chosen: 0,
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
 * The drop `drop_distance(n)` finds: of its own drops (`n` MINE) or of
 * another's (THEIRS), one it would pick up and has room for, nearest in a
 * straight grid line, the lower id on a tie. Any other `n` finds none.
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
    if (takes(world, actor, drop, keep) === null) continue;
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

/** Adds an entry to the bank: a stack to its count, an item to what waits to be opened. */
function addBanked(banked: Banked, entry: Carried): void {
  if (entry.item === null) {
    const k = entry.kind as "salvage" | "ore" | "reroll" | "add" | "acid";
    banked[k] = Math.min(BANKED_MOST, banked[k] + entry.count);
    return;
  }
  banked.unopened.push(entry.item);
}

/**
 * Pays `count` salvage that is the citizen's own, as a scrapped item's is:
 * into its purse while the purse has room and the rest to the city's hold,
 * or all to the purse on a world with no city.
 */
function paySalvage(world: World, owner: Actor, count: number): void {
  if (!world.cycle) {
    owner.banked.salvage = Math.min(BANKED_MOST, owner.banked.salvage + count);
    return;
  }
  const purse = Math.min(count, Math.max(0, PURSE_MOST - owner.banked.salvage));
  owner.banked.salvage += purse;
  world.holdSalvage = Math.min(BANKED_MOST, world.holdSalvage + count - purse);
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

/** Raid drops land on the deck and go straight to the owner's bank, and are opened there. */
export function bankDeckDrops(world: World, events: WorldEvent[]): void {
  if (world.drops.length === 0) return;
  const owners = new Map(world.actors.map((a) => [a.id, a]));
  for (const drop of world.drops) {
    const owner = owners.get(drop.owner);
    if (!owner) continue;
    const count = countOf(drop.kind);
    bankEntry(world, owner, { kind: drop.kind, count, owner: owner.id, item: drop.item });
    openBanked(world, owner, events);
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

/** Keeps what waits to be opened within UNOPENED_MOST, putting the oldest away unworn. */
function trimUnopened(world: World, owner: Actor, events: WorldEvent[]): void {
  const { banked } = owner;
  while (banked.unopened.length > UNOPENED_MOST)
    place(world, owner, banked.unopened.shift() as Item, events);
}

/**
 * Banks `actor`'s haul if it stands on the ramp or aboard: its own to its
 * bank, an item carried for another to the owner's (its own if the owner
 * has left the city). A carrier is paid a Reroll the first time a landing it
 * banks something for another. True if anything was banked.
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
    if (to.banked.unopened.length > UNOPENED_MOST) overflowing.add(to);
    events.push({
      type: "bank",
      tick: world.tick,
      actor: actor.id,
      owner: to.id,
      kind: entry.kind,
      count: entry.count,
    });
  }
  // A wearer can open its items before any have to be put away unopened.
  // Check the owner here too: a carrier may bank after the owner's turn this tick.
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
      openBanked(world, owner, events);
    trimUnopened(world, owner, events);
  }
  actor.haul = [];
  if (carried && actor.paid === 0) {
    actor.paid = 1;
    addBanked(actor.banked, { kind: "reroll", owner: actor.id, item: null, count: 1 });
  }
  return true;
}

/** How much `item` resists `element`: its resist line's value, or 0. */
export function resistOf(item: Item | null, element: Element): number {
  if (!item) return 0;
  const id = `${element}_res`;
  return item.lines.find((l) => l.line === id)?.value ?? 0;
}

/** The slot an item is worn in. */
const slotOf = (item: Item): Slot =>
  (baseOf(item.base) as NonNullable<ReturnType<typeof baseOf>>).slot;

/**
 * The kit `item` goes into (section 3.6): one whose piece for its slot it
 * resists that kit's element by more than, the one it betters by most, and
 * the first of fire, cold and lightning on a tie. Null for a weapon, a unique
 * or an item that betters none.
 */
export function kitFor(kits: Readonly<Record<Element, Kit>>, item: Item): Element | null {
  if (item.rarity === "unique") return null;
  const slot = slotOf(item);
  if (slot === "weapon") return null;
  let best: Element | null = null;
  let margin = 0;
  for (const element of ELEMENTS) {
    const by = resistOf(item, element) - resistOf(kits[element][slot], element);
    if (by > margin) {
      best = element;
      margin = by;
    }
  }
  return best;
}

/**
 * Which item a full stash scraps when `item` comes in (section 3.6): of the
 * new item and the 12, the lowest worth, then the older, leaving out the
 * locked slots and the three bases. A base is the item of the highest item
 * level for the weapon family the citizen holds, for coats and for charms,
 * the older on a tie, the new item counting as the newest. Returns the slot's
 * index, or -1 for the new item.
 */
export function scrapPick(stash: readonly Stashed[], item: Item, family: string): number {
  const all = stash.map((s, i) => ({ item: s.item, i, locked: s.locked, at: s.at }));
  all.push({ item, i: -1, locked: false, at: Number.MAX_SAFE_INTEGER });
  const group = (it: Item): string => {
    const base = baseOf(it.base);
    if (!base) return "";
    if (base.slot !== "weapon") return base.slot;
    return base.family === family ? "weapon" : "";
  };
  const bases = new Set<number>();
  for (const g of ["weapon", "coat", "charm"]) {
    let best: (typeof all)[number] | undefined;
    for (const e of all) {
      if (group(e.item) !== g) continue;
      if (
        !best ||
        e.item.level > best.item.level ||
        (e.item.level === best.item.level && e.at < best.at)
      )
        best = e;
    }
    if (best) bases.add(best.i);
  }
  let pick: (typeof all)[number] | undefined;
  for (const e of all) {
    if (e.locked || bases.has(e.i)) continue;
    const w = worth(e.item);
    if (!pick || w < worth(pick.item) || (w === worth(pick.item) && e.at < pick.at)) pick = e;
  }
  // At most MOST_LOCKS locks and three bases among 13, so one is always left.
  return (pick as (typeof all)[number]).i;
}

/** The next stash order number, numbering the stash again from 0 in the unlikely case it has run out. */
function nextAt(banked: Banked): number {
  if (banked.next >= BANKED_MOST) {
    const order = banked.stash
      .map((s, i) => ({ s, i }))
      .filter((e): e is { s: Stashed; i: number } => e.s !== null)
      .sort((a, b) => a.s.at - b.s.at);
    order.forEach(({ s, i }, n) => {
      banked.stash[i] = { ...s, at: n };
    });
    banked.next = order.length;
  }
  return banked.next++;
}

/** Scraps `item` for its salvage, paid as the citizen's own. */
function scrapItem(
  world: World,
  owner: Actor,
  item: Item,
  by: "full" | "hand",
  events: WorldEvent[],
): void {
  const salvage = item.rarity === "rare" ? SCRAP_SALVAGE.rare : SCRAP_SALVAGE.magic;
  paySalvage(world, owner, salvage);
  events.push({ type: "scrap", tick: world.tick, actor: owner.id, item, salvage, by });
}

/** Stashes `item` in the first empty slot, or scraps by `scrapPick` when the stash is full. */
function stashItem(world: World, owner: Actor, item: Item, events: WorldEvent[]): void {
  const { banked } = owner;
  const free = banked.stash.indexOf(null);
  if (free >= 0) {
    banked.stash[free] = { item, at: nextAt(banked), locked: false };
    return;
  }
  const i = scrapPick(banked.stash as Stashed[], item, owner.weapon);
  if (i < 0) {
    scrapItem(world, owner, item, "full", events);
    return;
  }
  scrapItem(world, owner, (banked.stash[i] as Stashed).item, "full", events);
  banked.stash[i] = { item, at: nextAt(banked), locked: false };
}

/** Takes the worn kit off `slot`: its aside item goes back on. The kit's piece stays in the kit. */
function uncover(owner: Actor, slot: KitSlot): Item | null {
  const { banked } = owner;
  const aside = banked.aside[slot];
  banked.aside[slot] = null;
  banked.covers &= ~slotBit(slot);
  banked.chosen &= ~slotBit(slot);
  if (banked.covers === 0) banked.kit = "";
  return aside;
}

/** Takes the worn kit off, if any: what it set aside goes back on. */
function takeOffKit(owner: Actor): void {
  for (const slot of KIT_SLOTS)
    if (owner.banked.covers & slotBit(slot)) owner.equipped[slot] = uncover(owner, slot);
}

/**
 * Puts away an item that is not worn (section 3.6): a unique on the rack; a
 * coat or charm that betters a kit into it, and the piece it replaces put
 * away again; anything else into the stash. A piece that replaces one the
 * citizen is wearing in its kit goes on in its place if the citizen can wear
 * it; if not, the kit comes off that slot.
 */
export function place(world: World, owner: Actor, item: Item, events: WorldEvent[]): void {
  const { banked } = owner;
  let next: Item | null = item;
  while (next) {
    const it: Item = next;
    next = null;
    if (it.rarity === "unique") {
      banked.rack.push(it);
      return;
    }
    const element = kitFor(banked.kits, it);
    if (!element) {
      stashItem(world, owner, it, events);
      return;
    }
    const slot = slotOf(it) as KitSlot;
    next = banked.kits[element][slot];
    banked.kits[element][slot] = it;
    if (banked.kit === element && banked.covers & slotBit(slot)) {
      if (canWear(armsOf(owner), it)) owner.equipped[slot] = it;
      else owner.equipped[slot] = uncover(owner, slot);
    }
  }
}

/** The worn slot `item` could go into for `owner`, or null: it fits the slot, the weapon family and the Arms. */
function wearSlot(owner: Actor, item: Item): Slot | null {
  const base = baseOf(item.base);
  if (!base || !canWear(armsOf(owner), item)) return null;
  if (base.slot === "weapon" && base.family !== owner.weapon) return null;
  return base.slot;
}

/**
 * Opens what waits in the bank (section 3.5). An opened item that beats the
 * worn one is put on and the worn one put away, but never a unique, never
 * across weapon families, and never in a slot its chatter set with `!wear`.
 * Until presets score item lines, the score is rarity and item level, and a
 * tie keeps what is worn. Everything else is put away (`place`).
 */
export function openBanked(world: World, owner: Actor, events: WorldEvent[]): void {
  const { banked } = owner;
  const items = banked.unopened;
  banked.unopened = [];
  for (const item of items) {
    const slot = item.rarity === "unique" ? null : wearSlot(owner, item);
    const worn = slot ? owner.equipped[slot] : null;
    if (!slot || banked.chosen & slotBit(slot) || (worn && worth(worn) >= worth(item))) {
      place(world, owner, item, events);
      continue;
    }
    owner.equipped[slot] = item;
    if (worn) place(world, owner, worn, events);
  }
}

/** Fills each empty worn slot with the best item from an unlocked stash slot the citizen can wear, the older on a tie. */
function dressFromStash(owner: Actor): void {
  const { banked } = owner;
  for (const slot of SLOTS) {
    if (owner.equipped[slot]) continue;
    let best = -1;
    banked.stash.forEach((s, i) => {
      if (!s || s.locked || wearSlot(owner, s.item) !== slot) return;
      const b = banked.stash[best];
      if (!b || worth(s.item) > worth(b.item) || (worth(s.item) === worth(b.item) && s.at < b.at))
        best = i;
    });
    if (best < 0) continue;
    owner.equipped[slot] = (banked.stash[best] as Stashed).item;
    banked.stash[best] = null;
  }
}

// --- The gear commands (docs/chat.md, the gear rows; slice.md, sections 3.6 and 3.7) ---
//
// Each returns what the command would do as a function, or null when it is
// refused, having changed nothing. The caller checks and spends the token
// before running it, so a refused command never half-applies.

/** The stash slot a command names, 1 to STASH_SLOTS, or null. */
const slotIndex = (slot: unknown): number | null =>
  isInt32(slot) && slot >= 1 && slot <= STASH_SLOTS ? slot - 1 : null;

/** How a unique's name is matched: lower case, without a leading "the ". */
const uniqueKey = (name: string): string => {
  const lower = name.toLowerCase();
  return lower.startsWith("the ") ? lower.slice(4) : lower;
};
/** A unique's name matches when typed whole or by a prefix of at least this many letters. */
export const UNIQUE_PREFIX = 3;

/**
 * `!wear <words>`, aboard only, since the stash is in the city. Digits name a
 * stash slot, whose item goes on and the worn one into that slot; `fire`,
 * `cold` or `lightning` puts that kit on and sets the worn pieces aside;
 * `auto` takes a kit off and gives every slot back to the automatic swap;
 * anything else names a unique on the rack, whose best wearable copy goes on.
 * A slot taken by a stash slot or unique leaves the kit, and is the
 * chatter's choice until `!wear auto`.
 */
export function wearOrder(
  world: World,
  owner: Actor,
  typed: unknown,
  events: WorldEvent[],
): (() => void) | null {
  if (typeof typed !== "string" || typed.length > 64) return null;
  if (owner.kind !== ADVENTURER || !aboard(world.atlas, owner.x, owner.y)) return null;
  const word = typed.toLowerCase().replace(/\s+/g, " ").trim();
  const { banked } = owner;
  const arms = armsOf(owner);
  // What was worn in `slot` before this, for the item that replaces it: a worn kit's aside item.
  const displaced = (slot: Slot): Item | null =>
    slot !== "weapon" && banked.covers & slotBit(slot)
      ? uncover(owner, slot)
      : owner.equipped[slot];
  if (/^[0-9]+$/.test(word)) {
    const i = word.length <= 2 ? slotIndex(Number(word)) : null;
    const s = i === null ? null : banked.stash[i];
    if (i === null || !s) return null;
    const slot = wearSlot(owner, s.item);
    if (!slot) return null;
    return () => {
      const worn = displaced(slot);
      owner.equipped[slot] = s.item;
      banked.chosen |= slotBit(slot);
      if (worn && worn.rarity === "unique") banked.rack.push(worn);
      banked.stash[i] =
        worn && worn.rarity !== "unique"
          ? { item: worn, at: nextAt(banked), locked: s.locked }
          : null;
    };
  }
  const element = ELEMENTS.find((e) => e === word);
  if (element) {
    const kit = banked.kits[element];
    const pieces = KIT_SLOTS.filter((slot) => kit[slot] !== null);
    if (banked.kit === element || pieces.length === 0) return null;
    if (pieces.some((slot) => !canWear(arms, kit[slot] as Item))) return null;
    return () => {
      takeOffKit(owner);
      for (const slot of pieces) {
        banked.aside[slot] = owner.equipped[slot];
        owner.equipped[slot] = kit[slot];
        banked.covers |= slotBit(slot);
      }
      banked.kit = element;
      banked.chosen |= banked.covers;
    };
  }
  if (word === "auto") {
    if (banked.kit === "" && banked.chosen === 0) return null;
    return () => {
      takeOffKit(owner);
      banked.chosen = 0;
    };
  }
  const key = uniqueKey(word);
  if (key === "") return null;
  const named = (item: Item): boolean => {
    const name = uniqueKey(uniqueOf(item.unique)?.name ?? "");
    return name === key || (key.length >= UNIQUE_PREFIX && name.startsWith(key));
  };
  const matches = banked.rack.filter(named);
  if (matches.length === 0 || matches.some((m) => m.unique !== (matches[0] as Item).unique))
    return null;
  let best = -1;
  banked.rack.forEach((item, i) => {
    if (!named(item) || !wearSlot(owner, item)) return;
    const b = banked.rack[best];
    if (!b || item.level > b.level) best = i;
  });
  if (best < 0) return null;
  const chosen = banked.rack[best] as Item;
  const slot = wearSlot(owner, chosen) as Slot;
  return () => {
    banked.rack.splice(best, 1);
    const worn = displaced(slot);
    owner.equipped[slot] = chosen;
    banked.chosen |= slotBit(slot);
    if (worn) place(world, owner, worn, events);
  };
}

/** `!lock n` and `!unlock n`: refused for a slot out of range or empty, a ninth lock, or a slot already that way. */
export function lockOrder(owner: Actor, slot: unknown, on: unknown): (() => void) | null {
  const i = slotIndex(slot);
  const s = i === null ? null : owner.banked.stash[i];
  if (!s || typeof on !== "boolean" || s.locked === on) return null;
  if (on && owner.banked.stash.filter((e) => e?.locked).length >= MOST_LOCKS) return null;
  return () => {
    s.locked = on;
  };
}

/** `!scrap n`: scraps the item in an unlocked stash slot for its salvage. */
export function scrapOrder(
  world: World,
  owner: Actor,
  slot: unknown,
  events: WorldEvent[],
): (() => void) | null {
  const i = slotIndex(slot);
  const s = i === null ? null : owner.banked.stash[i];
  if (i === null || !s || s.locked) return null;
  return () => {
    owner.banked.stash[i] = null;
    scrapItem(world, owner, s.item, "hand", events);
  };
}

/**
 * `!stash` and `!stash n`: an event carrying what the card shows, the stash's
 * rows with their locks, the kits and the rack, and the slot asked for. False,
 * with nothing sent, for a slot out of range or empty. Drawing the card is
 * the viewer's.
 */
export function stashCard(
  world: World,
  owner: Actor,
  slot: unknown,
  events: WorldEvent[],
): boolean {
  if (slot !== null) {
    const i = slotIndex(slot);
    if (i === null || !owner.banked.stash[i]) return false;
  }
  const { banked } = owner;
  events.push({
    type: "stash",
    tick: world.tick,
    actor: owner.id,
    slot: slot as number | null,
    stash: banked.stash.map((s) => (s ? { item: s.item, locked: s.locked } : null)),
    kits: {
      fire: { ...banked.kits.fire },
      cold: { ...banked.kits.cold },
      lightning: { ...banked.kits.lightning },
    },
    rack: [...banked.rack],
  });
  return true;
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
 * A strip takes the haul and all worn gear, and nothing kept in the city
 * (section 3.6). Rares and uniques go on the lost list under the citizen
 * they belonged to. A worn kit's pieces were on the body and leave the kit;
 * what it set aside goes back on. Every slot is the automatic swap's again,
 * and an empty one takes the best item it can from an unlocked stash slot.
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
  const { banked } = actor;
  if (banked.kit !== "")
    for (const slot of KIT_SLOTS)
      if (banked.covers & slotBit(slot)) banked.kits[banked.kit][slot] = null;
  takeOffKit(actor);
  banked.chosen = 0;
  dressFromStash(actor);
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

/** The items a citizen keeps in the city and is not wearing: unopened, stashed, in kits and on the rack. */
export function keptItems(banked: Banked): Item[] {
  const items = [...banked.unopened];
  for (const s of banked.stash) if (s) items.push(s.item);
  for (const element of ELEMENTS)
    for (const slot of KIT_SLOTS) {
      const piece = banked.kits[element][slot];
      const worn = banked.kit === element && banked.covers & slotBit(slot);
      if (piece && !worn) items.push(piece);
    }
  items.push(...banked.rack);
  return items;
}

/** How much loot `actor` has banked, as the corner's sack counts it: each item kept, tool and salvage. */
export const bankedCount = (actor: Pick<Actor, "banked">): number =>
  keptItems(actor.banked).length +
  actor.banked.salvage +
  actor.banked.ore +
  actor.banked.reroll +
  actor.banked.add +
  actor.banked.acid;

/**
 * A citizen's bag, banked loot and pay as whole numbers, for the world's
 * hash. A saved state is hashed as it is written (`adopt` does), so a bank
 * may come with its empty places left out (`bankedIn`).
 */
export function haulInts(actor: Actor): number[] {
  const banked = bankedIn(actor.banked) as Banked;
  return [
    actor.haul.length,
    ...actor.haul.flatMap((c) => [
      c.kind === "ore" ? DROP_KINDS.length : DROP_KINDS.indexOf(c.kind),
      c.owner,
      c.count,
      ...(c.item ? [1, ...itemInts(c.item)] : [0]),
    ]),
    banked.salvage,
    banked.reroll,
    banked.add,
    banked.acid,
    banked.unopened.length,
    ...banked.unopened.flatMap(itemInts),
    actor.paid,
    ...(banked.ore ? [-1, banked.ore] : []),
    ...placesInts(banked),
  ];
}

const maybeItem = (item: Item | null): number[] => (item ? [1, ...itemInts(item)] : [0]);

/**
 * The stash, kits, rack and worn kit as whole numbers, after a -2, or
 * nothing while all are empty, so a bank saved before they were kept hashes
 * as it did.
 */
function placesInts(b: Banked): number[] {
  const kitsEmpty = ELEMENTS.every((e) => KIT_SLOTS.every((s) => b.kits[e][s] === null));
  if (
    b.next === 0 &&
    b.stash.every((s) => s === null) &&
    kitsEmpty &&
    b.rack.length === 0 &&
    b.kit === "" &&
    b.chosen === 0
  )
    return [];
  return [
    -2,
    ...b.stash.flatMap((s) => (s ? [1, s.at, s.locked ? 1 : 0, ...itemInts(s.item)] : [0])),
    b.next,
    ...ELEMENTS.flatMap((e) => KIT_SLOTS.flatMap((s) => maybeItem(b.kits[e][s]))),
    b.rack.length,
    ...b.rack.flatMap(itemInts),
    b.kit === "" ? -1 : ELEMENTS.indexOf(b.kit),
    b.covers,
    ...KIT_SLOTS.flatMap((s) => maybeItem(b.aside[s])),
    b.chosen,
  ];
}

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

/**
 * Reads the worn items, checking the slots, the weapon family and the Arms
 * requirement. A unique may be worn, since `!wear` puts one on.
 */
export function readEquipped(raw: unknown, family: Family | "", arms: number): Equipped | null {
  if (!isPlain(raw)) return null;
  const equipped = emptyEquipped();
  for (const slot of SLOTS) {
    const value = field(raw, slot);
    if (value === null) continue;
    const item = readItem(value);
    if (!family || !item || !canWear(arms, item)) return null;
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

/** Items read whole from a list of at most `most`, each passing `ok`; null if any does not. */
function readItems(raw: unknown, most: number, ok: (item: Item) => boolean): Item[] | null {
  const rawItems = list(raw, most);
  if (!rawItems) return null;
  const items: Item[] = [];
  for (const r of rawItems) {
    const item = readItem(r);
    if (!item || !ok(item)) return null;
    items.push(item);
  }
  return items;
}

/**
 * A coat and a charm, each null or an item of its slot. A kit's (`element`
 * set) are magic or rare and resist its element; what a worn kit set aside
 * (`arms` set) may be anything the citizen could wear.
 */
function readKit(raw: unknown, element: Element | null, arms = 0): Kit | null {
  if (!isPlain(raw)) return null;
  const kit = emptyKit();
  for (const slot of KIT_SLOTS) {
    const value = field(raw, slot);
    if (value === null) continue;
    const item = readItem(value);
    if (!item || slotOf(item) !== slot) return null;
    if (element ? item.rarity === "unique" || resistOf(item, element) <= 0 : !canWear(arms, item))
      return null;
    kit[slot] = item;
  }
  return kit;
}

const sameItem = (a: Item, b: Item): boolean => {
  const x = itemInts(a);
  const y = itemInts(b);
  return x.length === y.length && x.every((n, i) => n === y[i]);
};

const COVERABLE = slotBit("coat") | slotBit("charm");
const ALL_SLOTS = SLOTS.reduce((bits, slot) => bits | slotBit(slot), 0);

/**
 * A copy of a citizen's banked loot if `raw` is one a citizen wearing
 * `equipped` at `arms` could keep, else null: counts in range, at most
 * UNOPENED_MOST unopened, STASH_SLOTS stash slots with no unique, at most
 * MOST_LOCKS locks and each order number distinct and below `next`, kit
 * pieces of their slot that resist their element, only uniques on the rack,
 * and a worn kit whose covered slots are worn. A place left out is empty
 * (`bankedIn`). A worn kit piece is made the same object in `equipped` and
 * the kit.
 */
export function readBanked(saved: unknown, equipped: Equipped, arms: number): Banked | null {
  const raw = bankedIn(saved);
  if (!isPlain(raw)) return null;
  const counts = (["salvage", "reroll", "add", "acid", "ore"] as const).map((k) => field(raw, k));
  if (!counts.every((n) => isInt32(n) && n >= 0 && n <= BANKED_MOST)) return null;
  const unopened = readItems(field(raw, "unopened"), UNOPENED_MOST, () => true);
  const rack = readItems(field(raw, "rack"), RACK_READ_MOST, (i) => i.rarity === "unique");
  if (!unopened || !rack) return null;
  const next = field(raw, "next");
  if (!isInt32(next) || next < 0 || next > BANKED_MOST) return null;
  const rawStash = list(field(raw, "stash"), STASH_SLOTS);
  if (rawStash?.length !== STASH_SLOTS) return null;
  const stash: (Stashed | null)[] = [];
  const seen = new Set<number>();
  for (const s of rawStash) {
    if (s === null) {
      stash.push(null);
      continue;
    }
    if (!isPlain(s)) return null;
    const item = readItem(field(s, "item"));
    const at = field(s, "at");
    const locked = field(s, "locked");
    if (!item || item.rarity === "unique" || typeof locked !== "boolean") return null;
    if (!isInt32(at) || at < 0 || at >= next || seen.has(at)) return null;
    seen.add(at);
    stash.push({ item, at, locked });
  }
  if (stash.filter((s) => s?.locked).length > MOST_LOCKS) return null;
  const rawKits = field(raw, "kits");
  if (!isPlain(rawKits)) return null;
  const kits = {} as Record<Element, Kit>;
  for (const element of ELEMENTS) {
    const kit = readKit(field(rawKits, element), element);
    if (!kit) return null;
    kits[element] = kit;
  }
  const kit = field(raw, "kit");
  const covers = field(raw, "covers");
  const chosen = field(raw, "chosen");
  const aside = readKit(field(raw, "aside"), null, arms);
  if (kit !== "" && !ELEMENTS.includes(kit as Element)) return null;
  if (!isInt32(covers) || (covers & ~COVERABLE) !== 0 || (kit === "") !== (covers === 0))
    return null;
  if (!isInt32(chosen) || (chosen & ~ALL_SLOTS) !== 0 || (covers & ~chosen) !== 0) return null;
  if (!aside) return null;
  for (const slot of KIT_SLOTS) {
    if (!(covers & slotBit(slot))) {
      if (aside[slot] !== null) return null;
      continue;
    }
    const piece = kits[kit as Element][slot];
    const worn = equipped[slot];
    if (!piece || !worn || !sameItem(piece, worn)) return null;
    equipped[slot] = piece;
  }
  const [salvage, reroll, add, acid, ore] = counts as number[];
  return {
    salvage: salvage as number,
    ore: ore as number,
    reroll: reroll as number,
    add: add as number,
    acid: acid as number,
    unopened,
    stash,
    next,
    kits,
    rack,
    kit: kit as Element | "",
    covers,
    aside,
    chosen,
  };
}

/**
 * A bank as it is saved: the counts, and each of the other places only when
 * it holds something, since nearly every actor's are empty. `bankedIn` puts
 * them back.
 */
export function bankedOut(b: Banked): Record<string, unknown> {
  const out: Record<string, unknown> = {
    salvage: b.salvage,
    ore: b.ore,
    reroll: b.reroll,
    add: b.add,
    acid: b.acid,
  };
  if (b.unopened.length > 0) out.unopened = b.unopened;
  if (b.stash.some((s) => s !== null)) out.stash = b.stash;
  if (b.next !== 0) out.next = b.next;
  if (ELEMENTS.some((e) => KIT_SLOTS.some((s) => b.kits[e][s] !== null))) out.kits = b.kits;
  if (b.rack.length > 0) out.rack = b.rack;
  if (b.kit !== "") out.kit = b.kit;
  if (b.covers !== 0) out.covers = b.covers;
  if (KIT_SLOTS.some((s) => b.aside[s] !== null)) out.aside = b.aside;
  if (b.chosen !== 0) out.chosen = b.chosen;
  return out;
}

/** The places `bankedOut` leaves out while empty. */
const PLACES = [
  "unopened",
  "stash",
  "next",
  "kits",
  "rack",
  "kit",
  "covers",
  "aside",
  "chosen",
] as const satisfies readonly (keyof Banked)[];

/**
 * A saved bank with each place `bankedOut` left out put back, empty.
 * Anything else, a bank with every place among it, is passed on as it is.
 */
export function bankedIn(raw: unknown): unknown {
  if (!isPlain(raw) || PLACES.every((key) => Object.hasOwn(raw, key))) return raw;
  const empty = emptyBanked();
  const full: Record<string, unknown> = { ...raw };
  for (const key of PLACES) if (!Object.hasOwn(raw, key)) full[key] = empty[key];
  return full;
}

/**
 * A bank saved before the stash, kits and rack (snapshot versions 22 to
 * 26), with its items as unopened and the new places empty, which hashes as
 * it did. The items are opened when the citizen can next act aboard, as any
 * banked item is.
 */
export function withPlaces(raw: unknown): unknown {
  if (!isPlain(raw)) return raw;
  const { items, ...rest } = raw;
  return { ...rest, ...(bankedIn({}) as object), unopened: items };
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
