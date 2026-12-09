// The stash, the kits and the rack (docs/slice.md, section 3.6) and the gear
// commands that work them (docs/chat.md, the gear rows): placement, full-stash
// scrapping, opening, `!stash`, `!wear`, `!lock`, `!unlock` and `!scrap` with
// every refusal, hostile input, the strip, an away citizen, determinism and
// snapshots, old ones included.

import { describe, expect, it } from "vitest";
import { adopt } from "./adopt.ts";
import { atlasOf } from "./atlas.ts";
import { type Cycle, liftAt } from "./cycle.ts";
import { AWAY_TICKS } from "./downs.ts";
import { putAt } from "./grid.ts";
import {
  type Banked,
  ELEMENTS,
  emptyBanked,
  type Kit,
  keptItems,
  kitFor,
  MOST_LOCKS,
  openBanked,
  place,
  SCRAP_SALVAGE,
  STASH_SLOTS,
  type Stashed,
  scrapPick,
  slotBit,
  strip,
} from "./haul.ts";
import type { Element } from "./hit.ts";
import {
  baseOf,
  dropBase,
  familyBase,
  type Item,
  type ItemLine,
  rollItem,
  rollUnique,
  UNIQUES,
} from "./items.ts";
import { parseMap, type TileMap } from "./map.ts";
import { createRng, nextInt } from "./rng.ts";
import { SKILLS, XP_TABLE } from "./skills.ts";
import { compileBots } from "./tactics.ts";
import { shippedPrograms } from "./testing.ts";
import {
  type Actor,
  createCity,
  createWorld,
  hashWorld,
  type Input,
  readMessage,
  readState,
  restore,
  snapshot,
  step,
  viewerMessage,
  type World,
  type WorldEvent,
} from "./world.ts";

// --- Items made to order ---

/** The tier a resist of `value` is in, and the item level it needs. */
const RESIST_TIERS: readonly [number, number, number][] = [
  [6, 10, 1],
  [11, 15, 10],
  [16, 20, 22],
  [21, 26, 36],
  [27, 33, 50],
  [34, 40, 65],
];
const resistLine = (element: Element, value: number): [ItemLine, number] => {
  const i = RESIST_TIERS.findIndex(([lo, hi]) => value >= lo && value <= hi);
  if (i < 0) throw new Error(`no tier holds ${value}`);
  return [
    { line: `${element}_res`, tier: 6 - i, value },
    (RESIST_TIERS[i] as number[])[2] as number,
  ];
};

/**
 * A coat or charm resisting each element by the value given. One resist is
 * magic; more are rare, made up to three lines with a life line and an
 * armour or damage line, as a roll could make them.
 */
function gear(
  slot: "coat" | "charm",
  res: Partial<Record<Element, number>>,
  level = 1,
  rarity?: "magic" | "rare",
): Item {
  const lines: ItemLine[] = [];
  let at = level;
  for (const element of ELEMENTS) {
    const value = res[element];
    if (value === undefined) continue;
    const [line, needs] = resistLine(element, value);
    lines.push(line);
    at = Math.max(at, needs);
  }
  const kind = rarity ?? (lines.length > 1 ? "rare" : "magic");
  // Prefixes, so a rare's three suffixes stay free for resists.
  const padding: ItemLine[] =
    slot === "coat"
      ? [
          { line: "life", tier: 6, value: 5 },
          { line: "armour", tier: 6, value: 10 },
          { line: "bag", tier: 6, value: 1 },
        ]
      : [
          { line: "life", tier: 6, value: 5 },
          { line: "damage", tier: 6, value: 8 },
          { line: "fire", tier: 6, value: 1 },
        ];
  for (const pad of padding) if (lines.length < (kind === "rare" ? 3 : 1)) lines.push(pad);
  return {
    base: slot === "coat" ? "padded_coat" : "charm",
    level: at,
    rarity: kind,
    unique: "",
    lines,
  };
}

let seed = 1;
const blade = (level: number, rarity: "magic" | "rare" = "rare"): Item =>
  rollItem(createRng(seed++), familyBase("blade", level), level, rarity);
const bow = (level: number): Item =>
  rollItem(createRng(seed++), familyBase("bow", level), level, "rare");
/** The unique of that id at `level`. */
const uniqueNamed = (id: string, level = 1): Item =>
  rollUnique(
    createRng(seed++),
    level,
    UNIQUES.findIndex((u) => u.id === id),
  );
const stashed = (item: Item, at: number, locked = false): Stashed => ({ item, at, locked });

// --- A world of one map with a chatter ---

const PROGRAMS = compileBots({
  // `join` makes citizens on the newcomer program; this one only waits.
  deckhand: "otherwise -> wait(100)",
  still: "otherwise -> wait(100)",
});

/** An open field with the camp in its corner and a ramp down column 2, which is aboard. */
function field(): TileMap {
  const rows = Array.from({ length: 9 }, (_, y) =>
    Array.from({ length: 20 }, (_, x) =>
      x === 0 || y === 0 || x === 19 || y === 8
        ? "#"
        : x === 1 && y === 1
          ? "c"
          : x === 2
            ? "="
            : ".",
    ).join(""),
  );
  return parseMap({
    name: "field",
    width: 20,
    height: 9,
    legend: { ".": "grass", "#": "rock", c: "camp", "=": "ramp" },
    rows,
    places: { camp: { x: 1, y: 1 } },
  });
}

const MELEE = SKILLS.indexOf("melee");
const setArms = (actor: Actor, arms: number): void => {
  actor.xp[MELEE] = XP_TABLE[arms] as number;
};

/** A world on the field with chatter `a1` aboard on the ramp, at Arms 20. */
function aboardWorld(): { world: World; me: Actor } {
  const world = createWorld(field(), 1, PROGRAMS, {});
  step(world, [{ type: "join", account: "a1", name: "goofguy", role: "viewer" }]);
  const me = world.actors[0] as Actor;
  putAt(world, me, 2, 4);
  setArms(me, 20);
  return { world, me };
}

/** Steps once with `input` from `a1`, with a full set of tokens first. */
function order(world: World, input: Record<string, unknown>): WorldEvent[] {
  const me = world.actors.find((a) => a.account === "a1") as Actor;
  me.tokens = 2;
  me.tokenAt = 0;
  return step(world, [{ account: "a1", ...input } as unknown as Input]);
}

/** Everything a gear command can change on the citizen and the world, to compare before and after. */
const gearState = (world: World, me: Actor): string =>
  JSON.stringify([me.banked, me.equipped, me.tokens, me.tokenAt, world.holdSalvage]);

/** A refused command changes nothing but `heard`, spends no token and calls no attention. */
function expectRefused(world: World, me: Actor, input: Record<string, unknown>): void {
  me.tokens = 2;
  me.tokenAt = 0;
  const before = gearState(world, me);
  const events = step(world, [{ account: "a1", ...input } as unknown as Input]);
  expect([input, gearState(world, me)]).toEqual([input, before]);
  expect(
    events.filter((e) => e.type === "call" || e.type === "stash" || e.type === "scrap"),
  ).toEqual([]);
}

// --- Placement ---

describe("placement (3.6)", () => {
  it("puts a coat or charm into the kit it betters by most, fire first on a tie, and never a weapon or unique", () => {
    const kits = emptyBanked().kits;
    expect(kitFor(kits, gear("coat", { fire: 8 }))).toBe("fire");
    expect(kitFor(kits, gear("charm", { lightning: 6 }))).toBe("lightning");
    expect(kitFor(kits, gear("coat", { fire: 8, cold: 12 }))).toBe("cold");
    expect(kitFor(kits, gear("coat", { fire: 9, cold: 9, lightning: 9 }))).toBe("fire");
    expect(kitFor(kits, gear("coat", { cold: 9, lightning: 9 }))).toBe("cold");
    expect(kitFor(kits, gear("coat", {}))).toBeNull();
    expect(kitFor(kits, blade(5))).toBeNull();
    expect(kitFor(kits, uniqueNamed("hoist"))).toBeNull();
    // Against the pieces already there: the margin over each kit's piece for its slot.
    kits.fire.coat = gear("coat", { fire: 10 });
    expect(kitFor(kits, gear("coat", { fire: 10 }))).toBeNull();
    expect(kitFor(kits, gear("coat", { fire: 12, cold: 6 }))).toBe("cold");
    expect(kitFor(kits, gear("coat", { fire: 18, cold: 6 }))).toBe("fire");
    // A charm is measured against the charm, not the coat.
    expect(kitFor(kits, gear("charm", { fire: 6 }))).toBe("fire");
  });

  it("racks a unique, kits what betters a kit and places the piece it replaces again, and stashes the rest in order", () => {
    const { world, me } = aboardWorld();
    const events: WorldEvent[] = [];
    const a = gear("coat", { fire: 8, cold: 7 });
    const b = gear("coat", { fire: 12 });
    const c = gear("coat", { fire: 6 });
    const sword = blade(5);
    const named = uniqueNamed("blot");
    for (const item of [a, b, c, sword, named]) place(world, me, item, events);
    // b took a's place in the fire kit, and a, placed again, went to the cold kit.
    expect(me.banked.kits.fire.coat).toBe(b);
    expect(me.banked.kits.cold.coat).toBe(a);
    expect(me.banked.kits.lightning).toEqual({ coat: null, charm: null });
    // c betters no kit, so it is stashed, in the first slot, before the blade.
    expect(me.banked.stash[0]).toEqual({ item: c, at: 0, locked: false });
    expect(me.banked.stash[1]).toEqual({ item: sword, at: 1, locked: false });
    expect(me.banked.stash.slice(2)).toEqual(new Array(STASH_SLOTS - 2).fill(null));
    expect(me.banked.next).toBe(2);
    expect(me.banked.rack).toEqual([named]);
    expect(events).toEqual([]);
    // A free slot is the lowest one empty.
    me.banked.stash[0] = null;
    place(world, me, blade(6), events);
    expect(me.banked.stash.at(0)?.at).toBe(2);
  });
});

describe("a full stash (3.6)", () => {
  /** A stash of 12 rare blades of levels 5 to 16, oldest first. */
  const full = (): Stashed[] => Array.from({ length: 12 }, (_, i) => stashed(blade(5 + i), i));

  it("scraps the new item when it is the lowest, else the lowest slot that is neither locked nor a base", () => {
    const stash = full();
    expect(scrapPick(stash, blade(4), "blade")).toBe(-1);
    expect(scrapPick(stash, blade(30), "blade")).toBe(0);
    (stash[0] as Stashed).locked = true;
    expect(scrapPick(stash, blade(30), "blade")).toBe(1);
    // The base for the citizen's weapon family is the highest item level: the new item here.
    // So the level-16 blade is no base, and it goes before a lower magic one if it is lower.
    const magicLow = blade(3, "magic");
    stash[5] = stashed(magicLow, 5);
    expect(scrapPick(stash, blade(30), "blade")).toBe(5);
    // A magic coat of the highest coat level is that slot's base and is kept, low as it is.
    const coat = gear("coat", { fire: 8 }, 40);
    stash[5] = stashed(coat, 5);
    expect(scrapPick(stash, blade(30), "blade")).toBe(1);
    // With the citizen on bows, the highest blade is no base, and the bow is.
    stash[11] = stashed(bow(2), 11);
    expect(scrapPick(stash, blade(30), "bow")).toBe(1);
  });

  it("goes for the older of two of the same worth, and keeps the older of two bases of the same level", () => {
    const same = blade(10);
    const stash = Array.from({ length: 12 }, (_, i) => stashed(same, 100 - i));
    // All alike: the highest `at` is newest; the oldest is the base, and the next oldest goes.
    expect(scrapPick(stash, blade(10), "blade")).toBe(10);
  });

  it("never takes a locked slot or a base, and takes the lowest of the rest, over many stashes", () => {
    const rng = createRng(7);
    for (let n = 0; n < 300; n++) {
      const roll = (): Item => {
        const level = 1 + nextInt(rng, 70);
        return rollItem(rng, dropBase(rng, level), level, nextInt(rng, 2) ? "rare" : "magic");
      };
      const stash = Array.from({ length: 12 }, (_, i) => stashed(roll(), i, false));
      const locks = nextInt(rng, MOST_LOCKS + 1);
      for (let l = 0; l < locks; l++) (stash[nextInt(rng, 12)] as Stashed).locked = true;
      const incoming = roll();
      const family = (["blade", "maul", "spear", "bow"] as const)[nextInt(rng, 4)] as string;
      const pick = scrapPick(stash, incoming, family);
      const all = [
        ...stash.map((s, i) => ({ ...s, i })),
        { item: incoming, at: 99, locked: false, i: -1 },
      ];
      const groupOf = (item: Item): string => {
        const base = baseOf(item.base);
        return base?.slot === "weapon"
          ? base.family === family
            ? "weapon"
            : ""
          : (base?.slot ?? "");
      };
      const bases = new Set<number>();
      for (const g of ["weapon", "coat", "charm"]) {
        const inGroup = all.filter((e) => groupOf(e.item) === g);
        if (inGroup.length === 0) continue;
        const top = Math.max(...inGroup.map((e) => e.item.level));
        bases.add((inGroup.find((e) => e.item.level === top) as { i: number }).i);
      }
      const chosen = all.find((e) => e.i === pick) as (typeof all)[number];
      expect(chosen.locked).toBe(false);
      expect(bases.has(pick)).toBe(false);
      const worth = (item: Item): number => (item.rarity === "rare" ? 2000 : 1000) + item.level;
      for (const e of all)
        if (!e.locked && !bases.has(e.i))
          expect(worth(e.item)).toBeGreaterThanOrEqual(worth(chosen.item));
    }
  });

  it("pays 2 salvage for magic and 5 for rare, to the purse, with a scrap event", () => {
    const { world, me } = aboardWorld();
    me.banked.stash = full();
    me.banked.next = 12;
    const events: WorldEvent[] = [];
    place(world, me, blade(4, "magic"), events);
    place(world, me, blade(40), events);
    expect(events).toMatchObject([
      { type: "scrap", actor: me.id, salvage: SCRAP_SALVAGE.magic, by: "full" },
      { type: "scrap", actor: me.id, salvage: SCRAP_SALVAGE.rare, by: "full" },
    ]);
    expect(me.banked.salvage).toBe(7);
    // The level-5 blade went, and the new one took its slot as the newest.
    expect(me.banked.stash[0]).toMatchObject({ at: 12 });
    expect(me.banked.stash[0]?.item.level).toBe(40);
  });

  it("pays scrap salvage on a city into the purse up to 40, and the rest to the hold", () => {
    const world = createCity(1, shippedPrograms(), {});
    step(world, [{ type: "join", account: "a1", name: "goofguy", role: "viewer" }]);
    const me = world.actors[0] as Actor;
    me.banked.salvage = 38;
    me.banked.stash = full();
    me.banked.next = 12;
    const hold = world.holdSalvage;
    place(world, me, blade(40), []);
    expect(me.banked.salvage).toBe(40);
    expect(world.holdSalvage - hold).toBe(3);
  });
});

// --- Opening and wearing automatically ---

describe("opening (3.5)", () => {
  it("wears a better item but never in a slot set with !wear, never a unique, never across families", () => {
    const { world, me } = aboardWorld();
    const first = blade(5);
    me.banked.unopened = [first, uniqueNamed("blot"), bow(5)];
    openBanked(world, me, []);
    expect(me.equipped.weapon).toBe(first);
    expect(me.banked.rack).toHaveLength(1);
    expect(me.banked.stash[0]?.item.base).toBe("short_bow");
    me.banked.chosen = slotBit("weapon");
    const better = blade(10);
    me.banked.unopened = [better];
    openBanked(world, me, []);
    expect(me.equipped.weapon).toBe(first);
    expect(me.banked.stash[1]?.item).toBe(better);
  });

  it("puts the piece of a worn kit on when a better one replaces it, or takes the kit off that slot if it cannot be worn", () => {
    const { world, me } = aboardWorld();
    const old = gear("coat", { fire: 8 });
    const worn = gear("coat", {}, 2);
    me.equipped.coat = worn;
    me.banked.kits.fire.coat = old;
    order(world, { type: "wear", words: "fire" });
    expect(me.equipped.coat).toBe(old);
    const better = gear("coat", { fire: 12 });
    place(world, me, better, []);
    expect(me.banked.kits.fire.coat).toBe(better);
    expect(me.equipped.coat).toBe(better);
    expect(me.banked.stash[0]?.item).toBe(old);
    // One above the citizen's Arms goes into the kit, and the kit comes off the coat.
    const heavy = gear("coat", { fire: 34 }, 65);
    place(world, me, heavy, []);
    expect(me.banked.kits.fire.coat).toBe(heavy);
    expect(me.equipped.coat).toBe(worn);
    expect(me.banked.kit).toBe("");
  });
});

// --- The commands ---

describe("!stash", () => {
  it("sends the stash's rows, kits and rack, or one slot, free of tokens, and refuses a slot it does not hold", () => {
    const { world, me } = aboardWorld();
    const sword = blade(5);
    me.banked.stash[2] = stashed(sword, 0, true);
    me.banked.next = 1;
    me.banked.kits.cold.charm = gear("charm", { cold: 7 });
    me.banked.rack = [uniqueNamed("rally")];
    me.tokens = 0;
    me.tokenAt = world.tick + 100;
    const events = step(world, [{ type: "stash", account: "a1", slot: null }]);
    const card = events.find((e) => e.type === "stash");
    expect(card).toMatchObject({
      actor: me.id,
      slot: null,
      kits: me.banked.kits,
      rack: me.banked.rack,
    });
    expect(card?.type === "stash" && card.stash[2]).toEqual({ item: sword, locked: true });
    expect(card?.type === "stash" && card.stash).toHaveLength(STASH_SLOTS);
    expect(me.tokens).toBe(0);
    const one = step(world, [{ type: "stash", account: "a1", slot: 3 }]);
    expect(one.find((e) => e.type === "stash")).toMatchObject({ slot: 3 });
    for (const slot of [0, 1, 13, -1, 2 ** 31, 2.5, "3", Number.NaN, true, undefined, {}])
      expectRefused(world, me, { type: "stash", slot });
  });
});

describe("!lock and !unlock", () => {
  it("locks and unlocks a slot for a token, refusing an empty slot, a slot out of range, a repeat and a ninth lock", () => {
    const { world, me } = aboardWorld();
    for (let i = 0; i < 10; i++) me.banked.stash[i] = stashed(blade(5 + i), i);
    me.banked.next = 10;
    me.tokens = 2;
    me.tokenAt = 0;
    const events = step(world, [{ type: "lock", account: "a1", slot: 1, on: true }]);
    expect(me.banked.stash[0]?.locked).toBe(true);
    expect(me.tokens).toBe(1);
    // Inputs apply at the start of the tick, before it counts on.
    expect(events).toContainEqual({ type: "call", tick: world.tick - 1, actor: me.id });
    expectRefused(world, me, { type: "lock", slot: 1, on: true });
    expectRefused(world, me, { type: "lock", slot: 2, on: false });
    for (let slot = 2; slot <= MOST_LOCKS; slot++) order(world, { type: "lock", slot, on: true });
    expect(me.banked.stash.filter((s) => s?.locked)).toHaveLength(MOST_LOCKS);
    expectRefused(world, me, { type: "lock", slot: 9, on: true });
    expectRefused(world, me, { type: "lock", slot: 11, on: true });
    for (const slot of [0, 13, -3, 1e12, 1.5, "4", null])
      expectRefused(world, me, { type: "lock", slot, on: true });
    expectRefused(world, me, { type: "lock", slot: 3, on: "yes" });
    order(world, { type: "lock", slot: 3, on: false });
    expect(me.banked.stash[2]?.locked).toBe(false);
    order(world, { type: "lock", slot: 9, on: true });
    expect(me.banked.stash[8]?.locked).toBe(true);
  });

  it("refuses without a token, and spends one when it takes", () => {
    const { world, me } = aboardWorld();
    me.banked.stash[0] = stashed(blade(5), 0);
    me.banked.next = 1;
    me.tokens = 0;
    me.tokenAt = world.tick + 150;
    step(world, [{ type: "lock", account: "a1", slot: 1, on: true }]);
    expect(me.banked.stash[0]?.locked).toBe(false);
  });
});

describe("!scrap", () => {
  it("scraps an unlocked slot for its salvage and a token, and refuses a locked, empty or out-of-range one", () => {
    const { world, me } = aboardWorld();
    const sword = blade(5);
    me.banked.stash[2] = stashed(sword, 0);
    me.banked.stash[3] = stashed(blade(6, "magic"), 1, true);
    me.banked.next = 2;
    const events = order(world, { type: "scrap", slot: 3 });
    expect(me.banked.stash[2]).toBeNull();
    expect(me.banked.salvage).toBe(SCRAP_SALVAGE.rare);
    expect(me.tokens).toBe(1);
    expect(events).toContainEqual({
      type: "scrap",
      tick: world.tick - 1,
      actor: me.id,
      item: sword,
      salvage: SCRAP_SALVAGE.rare,
      by: "hand",
    });
    expectRefused(world, me, { type: "scrap", slot: 4 });
    expectRefused(world, me, { type: "scrap", slot: 3 });
    for (const slot of [0, 13, -1, 99999999999, 3.5, "3", null, [3]])
      expectRefused(world, me, { type: "scrap", slot });
  });
});

describe("!wear", () => {
  it("puts on a stash slot, swaps the worn item into it with the slot's lock, and keeps that slot from the swap", () => {
    const { world, me } = aboardWorld();
    const worn = blade(5);
    const pick = blade(8, "magic");
    me.equipped.weapon = worn;
    me.banked.stash[2] = stashed(pick, 0, true);
    me.banked.next = 1;
    order(world, { type: "wear", words: "3" });
    expect(me.equipped.weapon).toBe(pick);
    expect(me.banked.stash[2]).toEqual({ item: worn, at: 1, locked: true });
    expect(me.banked.chosen).toBe(slotBit("weapon"));
    expect(me.tokens).toBe(1);
    // A better blade opened later is stashed, not worn.
    const better = blade(30);
    me.banked.unopened = [better];
    step(world);
    expect(me.equipped.weapon).toBe(pick);
    expect(keptItems(me.banked)).toContain(better);
    // !wear auto gives the slot back, and the next opening swaps again.
    order(world, { type: "wear", words: "auto" });
    expect(me.banked.chosen).toBe(0);
    const best = blade(35);
    me.banked.unopened = [best];
    step(world);
    expect(me.equipped.weapon).toBe(best);
  });

  it("empties the slot when nothing was worn, losing its lock", () => {
    const { world, me } = aboardWorld();
    const charm = gear("charm", {}, 1);
    me.banked.stash[0] = stashed(charm, 0, true);
    me.banked.next = 1;
    order(world, { type: "wear", words: " 1 " });
    expect(me.equipped.charm).toBe(charm);
    expect(me.banked.stash[0]).toBeNull();
  });

  it("refuses a slot out of range or empty, another family, an item above the citizen's Arms, and anywhere off the city", () => {
    const { world, me } = aboardWorld();
    me.banked.stash[0] = stashed(bow(5), 0);
    me.banked.stash[1] = stashed(blade(45), 1);
    me.banked.stash[2] = stashed(blade(5), 2);
    me.banked.next = 3;
    for (const words of ["1", "2", "4", "0", "13", "99", "999999999999", "-1", "1.5", "+3", "3 3"])
      expectRefused(world, me, { type: "wear", words });
    putAt(world, me, 8, 4);
    expectRefused(world, me, { type: "wear", words: "3" });
    putAt(world, me, 2, 4);
    order(world, { type: "wear", words: "3" });
    expect(me.equipped.weapon?.level).toBe(5);
  });

  it("puts a kit on with !wear fire, and !wear auto puts back exactly what was worn", () => {
    const { world, me } = aboardWorld();
    const coat = gear("coat", {}, 3);
    const charm = gear("charm", {}, 4, "rare");
    const weapon = blade(5);
    me.equipped = { weapon, coat, charm };
    const fireCoat = gear("coat", { fire: 9 });
    const fireCharm = gear("charm", { fire: 7 });
    me.banked.kits.fire = { coat: fireCoat, charm: fireCharm };
    const before = structuredClone(me.equipped);
    order(world, { type: "wear", words: "FIRE" });
    expect(me.equipped).toEqual({ weapon, coat: fireCoat, charm: fireCharm });
    expect(me.banked.kits.fire).toEqual({ coat: fireCoat, charm: fireCharm });
    expect(me.banked.kit).toBe("fire");
    expect(me.banked.aside).toEqual({ coat, charm });
    expect(me.banked.chosen).toBe(slotBit("coat") | slotBit("charm"));
    // The kit's pieces are not counted twice in what the city keeps.
    expect(keptItems(me.banked)).toEqual([]);
    order(world, { type: "wear", words: "auto" });
    expect(me.equipped).toEqual(before);
    expect(me.equipped.coat).toBe(coat);
    expect(me.banked.kits.fire).toEqual({ coat: fireCoat, charm: fireCharm });
    expect(me.banked).toMatchObject({ kit: "", covers: 0, chosen: 0 });
    expect(me.banked.aside).toEqual({ coat: null, charm: null });
    expectRefused(world, me, { type: "wear", words: "auto" });
  });

  it("changes kits without losing what was worn, and covers only the slots a kit has pieces for", () => {
    const { world, me } = aboardWorld();
    const coat = gear("coat", {}, 3);
    const charm = gear("charm", {}, 4);
    me.equipped = { weapon: null, coat, charm };
    me.banked.kits.fire = { coat: gear("coat", { fire: 9 }), charm: gear("charm", { fire: 7 }) };
    const coldCoat = gear("coat", { cold: 9 });
    me.banked.kits.cold = { coat: coldCoat, charm: null };
    order(world, { type: "wear", words: "fire" });
    order(world, { type: "wear", words: "cold" });
    expect(me.equipped).toEqual({ weapon: null, coat: coldCoat, charm });
    expect(me.banked.covers).toBe(slotBit("coat"));
    order(world, { type: "wear", words: "auto" });
    expect(me.equipped).toEqual({ weapon: null, coat, charm });
  });

  it("refuses an empty kit, the kit already on, and a kit with a piece above the citizen's Arms", () => {
    const { world, me } = aboardWorld();
    me.banked.kits.fire.coat = gear("coat", { fire: 9 });
    me.banked.kits.lightning.charm = gear("charm", { lightning: 34 }, 65);
    expectRefused(world, me, { type: "wear", words: "cold" });
    expectRefused(world, me, { type: "wear", words: "lightning" });
    order(world, { type: "wear", words: "fire" });
    expectRefused(world, me, { type: "wear", words: "fire" });
  });

  it("puts a stash slot on over a worn kit's piece, which stays in its kit", () => {
    const { world, me } = aboardWorld();
    const coat = gear("coat", {}, 3);
    me.equipped.coat = coat;
    const fireCoat = gear("coat", { fire: 9 });
    me.banked.kits.fire.coat = fireCoat;
    const other = gear("coat", {}, 6, "rare");
    me.banked.stash[4] = stashed(other, 0);
    me.banked.next = 1;
    order(world, { type: "wear", words: "fire" });
    order(world, { type: "wear", words: "5" });
    expect(me.equipped.coat).toBe(other);
    expect(me.banked.kits.fire.coat).toBe(fireCoat);
    expect(me.banked.stash[4]?.item).toBe(coat);
    expect(me.banked).toMatchObject({ kit: "", covers: 0 });
  });

  it("puts on a unique from the rack by a prefix of its name, and places what it replaces", () => {
    const { world, me } = aboardWorld();
    const worn = blade(5);
    me.equipped.weapon = worn;
    const low = uniqueNamed("blot", 2);
    const high = uniqueNamed("blot", 30);
    const tooHigh = uniqueNamed("blot", 60);
    me.banked.rack = [low, uniqueNamed("heave_ho", 2), high, tooHigh];
    order(world, { type: "wear", words: "blo" });
    // The best copy the citizen can wear.
    expect(me.equipped.weapon).toBe(high);
    expect(me.banked.rack).not.toContain(high);
    expect(me.banked.stash[0]?.item).toBe(worn);
    expect(me.banked.chosen).toBe(slotBit("weapon"));
    // Another unique on the same slot sends the worn one back to the rack.
    order(world, { type: "wear", words: "The Blot" });
    expect(me.equipped.weapon).toBe(low);
    expect(me.banked.rack).toContain(high);
  });

  it("refuses an unknown name, a prefix under 3 letters, a unique of another family and one above the citizen's Arms", () => {
    const { world, me } = aboardWorld();
    me.banked.rack = [
      uniqueNamed("blot", 2),
      uniqueNamed("heave_ho", 2),
      uniqueNamed("rattle", 70),
    ];
    for (const words of [
      "zzz",
      "bl",
      "b",
      "the",
      "",
      "  ",
      "heave",
      "rattle",
      "blots",
      "x".repeat(65),
    ])
      expectRefused(world, me, { type: "wear", words });
  });

  it("refuses words of the wrong type, and anything when the citizen has no tokens", () => {
    const { world, me } = aboardWorld();
    me.banked.stash[0] = stashed(blade(5), 0);
    me.banked.next = 1;
    for (const words of [3, null, undefined, ["1"], { toString: () => "1" }, true])
      expectRefused(world, me, { type: "wear", words });
    me.tokens = 0;
    me.tokenAt = world.tick + 150;
    step(world, [{ type: "wear", account: "a1", words: "1" }]);
    expect(me.equipped.weapon).toBeNull();
  });
});

describe("hostile gear input", () => {
  it("changes nothing and never throws, whatever the fields hold", () => {
    const build = (): World => {
      // The same items in both worlds.
      seed = 500;
      const { world, me } = aboardWorld();
      for (let i = 0; i < 12; i++) me.banked.stash[i] = stashed(blade(3 + i), i, i < 3);
      me.banked.next = 12;
      me.banked.kits.fire.coat = gear("coat", { fire: 9 });
      me.banked.rack = [uniqueNamed("blot", 2)];
      return world;
    };
    const baseline = build();
    const hostile = build();
    const throwing = {
      type: "wear",
      account: "a1",
      get words(): string {
        throw new Error("boom");
      },
    };
    const inputs: unknown[] = [
      { type: "stash", account: "a1", slot: 2 ** 53 },
      { type: "stash", account: "a1", slot: -0.5 },
      { type: "lock", account: "a1", slot: Number.POSITIVE_INFINITY, on: true },
      { type: "lock", account: "a1", slot: 4, on: 1 },
      { type: "lock", account: "a1", slot: { valueOf: () => 4 }, on: true },
      { type: "scrap", account: "a1", slot: 2 },
      { type: "scrap", account: "a1", slot: "7" },
      { type: "scrap", account: "a1", slot: Number.NaN },
      { type: "wear", account: "a1", words: "\u0000\u0000" },
      { type: "wear", account: "a1", words: "9".repeat(64) },
      { type: "wear", account: "a1", words: "fire; drop table" },
      { type: "wear", account: "a1", words: "Fire!" },
      { type: "wear", account: "a1", words: "1e3" },
      { type: "wear", account: "a1", words: "0x3" },
      { type: "wear", account: "nobody", words: "fire" },
      { type: "wear", words: "fire" },
      { type: "scrap", account: 7, slot: 4 },
      throwing,
      null,
      42,
      "wear fire",
    ];
    step(baseline, [{ type: "heard", account: "a1" }]);
    expect(() => step(hostile, inputs as Input[])).not.toThrow();
    expect(hashWorld(hostile)).toBe(hashWorld(baseline));
  });
});

// --- The strip and an away citizen ---

describe("what a strip takes (3.6, section 8)", () => {
  it("takes what is worn and the haul, leaves the stash, kits and rack, and pulls a worn kit's pieces from it", () => {
    const { world, me } = aboardWorld();
    const coat = gear("coat", {}, 3);
    me.equipped = { weapon: blade(5), coat, charm: null };
    const fireCoat = gear("coat", { fire: 9 });
    const fireCharm = gear("charm", { fire: 7 });
    const coldCoat = gear("coat", { cold: 7 });
    me.banked.kits.fire = { coat: fireCoat, charm: fireCharm };
    me.banked.kits.cold.coat = coldCoat;
    me.banked.rack = [uniqueNamed("hoist")];
    const locked = blade(8);
    const spare = blade(6, "magic");
    me.banked.stash[0] = stashed(locked, 0, true);
    me.banked.stash[1] = stashed(spare, 1);
    me.banked.next = 2;
    order(world, { type: "wear", words: "fire" });
    strip(world, me);
    // The fire kit's pieces were on the body; what the kit set aside goes back on.
    expect(me.banked.kits.fire).toEqual({ coat: null, charm: null });
    expect(me.banked.kits.cold.coat).toBe(coldCoat);
    expect(me.equipped.coat).toBe(coat);
    expect(me.equipped.charm).toBeNull();
    // An empty weapon slot takes the best unlocked stash item it can wear.
    expect(me.equipped.weapon).toBe(spare);
    expect(me.banked.stash[0]).toEqual({ item: locked, at: 0, locked: true });
    expect(me.banked.stash[1]).toBeNull();
    expect(me.banked.rack).toHaveLength(1);
    expect(me.banked).toMatchObject({ kit: "", covers: 0, chosen: 0 });
  });
});

describe("an away citizen (3.6)", () => {
  it("opens and scraps by the same rules, and keeps its locks, bases, kits and uniques", () => {
    const { world, me } = aboardWorld();
    world.tick += AWAY_TICKS + 10;
    const locked = Array.from({ length: MOST_LOCKS }, (_, i) => blade(2 + i, "magic"));
    locked.forEach((item, i) => {
      me.banked.stash[i] = stashed(item, i, true);
    });
    const topCoat = gear("coat", {}, 50);
    me.banked.stash[8] = stashed(topCoat, 8);
    for (let i = 9; i < 12; i++) me.banked.stash[i] = stashed(blade(20 + i), i);
    me.banked.next = 12;
    const kits = structuredClone(me.banked.kits);
    kits.fire.coat = gear("coat", { fire: 30 }, 50);
    me.banked.kits = structuredClone(kits);
    me.banked.unopened = [
      ...Array.from({ length: 30 }, (_, i) => blade(10 + i)),
      uniqueNamed("rally"),
      gear("coat", { fire: 9 }),
    ];
    const salvage = me.banked.salvage;
    const events = step(world);
    expect(me.banked.unopened).toEqual([]);
    for (let i = 0; i < MOST_LOCKS; i++) expect(me.banked.stash[i]?.item).toBe(locked[i]);
    expect(keptItems(me.banked)).toContain(topCoat);
    expect(me.banked.kits).toEqual(kits);
    expect(me.banked.rack).toHaveLength(1);
    expect(me.tokens).toBe(2);
    const scraps = events.filter((e) => e.type === "scrap");
    expect(scraps.length).toBeGreaterThan(0);
    expect(me.banked.salvage - salvage).toBe(
      scraps.reduce((n, e) => n + (e.type === "scrap" ? e.salvage : 0), 0),
    );
  });
});

// --- Determinism and snapshots ---

/** Fills a citizen's stash, kits, rack and locks, and puts a kit on. */
function fill(me: Actor, rng = createRng(3)): void {
  setArms(me, 40);
  const roll = (): Item => {
    const level = 1 + nextInt(rng, 60);
    return rollItem(rng, dropBase(rng, level), level, nextInt(rng, 2) ? "rare" : "magic");
  };
  const b: Banked = emptyBanked();
  for (let i = 0; i < STASH_SLOTS; i++) b.stash[i] = { item: roll(), at: i, locked: i % 3 === 0 };
  b.next = STASH_SLOTS;
  b.kits.fire = { coat: gear("coat", { fire: 12 }), charm: gear("charm", { fire: 8, cold: 7 }) };
  b.kits.lightning.coat = gear("coat", { lightning: 7 });
  const id = (name: string): number => UNIQUES.findIndex((u) => u.id === name);
  b.rack = [rollUnique(rng, 3, id("blot")), rollUnique(rng, 3, id("hoist"))];
  me.banked = b;
  me.equipped.coat = gear("coat", {}, 2);
}

describe("the stash through determinism and snapshots", () => {
  /**
   * Five chatters on city seed 8, each with a full stash and eight blades
   * waiting to be opened into it, sending gear commands as the run goes.
   */
  const seen = { hand: 0, full: 0, card: 0 };
  function run(until: number, from?: World): World {
    const world =
      from ??
      (() => {
        const w = createCity(8, shippedPrograms(), {});
        step(
          w,
          Array.from({ length: 5 }, (_, i) => ({
            type: "join" as const,
            account: `c${i}`,
            name: `chatter_${i}`,
            role: "viewer" as const,
          })),
        );
        w.actors
          .filter((a) => a.account !== "")
          .forEach((a, i) => {
            const rng = createRng(10 + i);
            fill(a, rng);
            a.banked.unopened = Array.from({ length: 8 }, (_, n) =>
              rollItem(rng, familyBase("blade", 60 + n), 60 + n, "magic"),
            );
          });
        return w;
      })();
    const words = ["fire", "auto", "2", "lightning", "blot", "3", "auto", "hoist"];
    while (world.tick < until) {
      const t = world.tick;
      const inputs: Input[] =
        t % 97 === 0
          ? world.actors
              .filter((a) => a.account !== "")
              .map((a, i) => {
                const k = (t / 97 + i) % 4;
                const account = a.account;
                if (k === 0)
                  return { type: "wear", account, words: words[(t + i) % words.length] as string };
                if (k === 1)
                  return { type: "lock", account, slot: 1 + ((t + i) % 12), on: t % 2 === 0 };
                if (k === 2) return { type: "scrap", account, slot: 1 + ((t * 7 + i) % 12) };
                return { type: "stash", account, slot: null };
              })
          : [];
      for (const e of step(world, inputs)) {
        if (e.type === "scrap") seen[e.by]++;
        if (e.type === "stash") seen.card++;
      }
    }
    return world;
  }

  it("gives the same hash from the same seed, and the same after a snapshot and resume", () => {
    const lift = liftAt(createCity(8, shippedPrograms(), {}).cycle as Cycle);
    const end = Math.min(lift + 50, 4000);
    const a = run(end);
    // Slots were scrapped by hand and by a full stash, and cards sent, along the way.
    expect(seen.hand).toBeGreaterThan(0);
    expect(seen.full).toBeGreaterThan(0);
    expect(seen.card).toBeGreaterThan(0);
    const b = run(end);
    expect(hashWorld(a)).toBe(hashWorld(b));
    // Something was worn, locked and scrapped by command along the way.
    expect(a.actors.some((x) => x.banked.chosen !== 0 || x.banked.kit !== "")).toBe(true);
    const half = run(Math.floor(end / 2));
    const resumed = run(end, restore(snapshot(half), null, shippedPrograms(), {}));
    const straight = run(end, half);
    expect(hashWorld(resumed)).toBe(hashWorld(straight));
    expect(resumed.actors.map((x) => [x.banked, x.equipped])).toEqual(
      straight.actors.map((x) => [x.banked, x.equipped]),
    );
  });

  it("saves, hashes and restores full stashes, locks, kits, the rack and a worn kit", () => {
    const { world, me } = aboardWorld();
    fill(me);
    order(world, { type: "wear", words: "fire" });
    expect(me.banked.kit).toBe("fire");
    const back = restore(snapshot(world), field(), PROGRAMS, {});
    const them = back.actors[0] as Actor;
    expect(them.banked).toEqual(me.banked);
    expect(them.equipped).toEqual(me.equipped);
    // The worn kit's coat is one object in the kit and on the body.
    expect(them.equipped.coat).toBe(them.banked.kits.fire.coat);
    expect(hashWorld(back)).toBe(hashWorld(world));
    order(back, { type: "wear", words: "auto" });
    order(world, { type: "wear", words: "auto" });
    expect(hashWorld(back)).toBe(hashWorld(world));
    // Each place is in the hash.
    const base = hashWorld(world);
    const edits: ((b: Banked) => void)[] = [
      (b) => {
        (b.stash[1] as Stashed).locked = !(b.stash[1] as Stashed).locked;
      },
      (b) => {
        b.stash[4] = null;
      },
      (b) => {
        b.next++;
      },
      (b) => {
        b.kits.lightning.coat = null;
      },
      (b) => {
        b.rack.pop();
      },
      (b) => {
        b.chosen = slotBit("weapon");
      },
    ];
    for (const edit of edits) {
      const before = structuredClone(me.banked);
      edit(me.banked);
      expect(hashWorld(world)).not.toBe(base);
      me.banked = before;
    }
    expect(hashWorld(world)).toBe(base);
  });

  it("refuses a saved bank a citizen could not hold", () => {
    const { world, me } = aboardWorld();
    fill(me);
    // The fire kit with a coat only, so the charm slot is not covered.
    me.banked.kits.fire.charm = null;
    order(world, { type: "wear", words: "fire" });
    expect(me.banked.covers).toBe(slotBit("coat"));
    const state = (JSON.parse(snapshot(world)) as { state: Record<string, unknown> }).state;
    const atlas = atlasOf(field());
    const read = (s: unknown) => readState(s, atlas, world.programs, world.kinds);
    expect(read(structuredClone(state))).not.toBeNull();
    const bankOf = (s: Record<string, unknown>) =>
      ((s.actors as Record<string, unknown>[])[0] as { banked: Record<string, unknown> }).banked;
    const equippedOf = (s: Record<string, unknown>) =>
      ((s.actors as Record<string, unknown>[])[0] as { equipped: Record<string, unknown> })
        .equipped;
    const stashOf = (s: Record<string, unknown>) =>
      bankOf(s).stash as (Record<string, unknown> | null)[];
    const kitsOf = (s: Record<string, unknown>) => bankOf(s).kits as Record<Element, Kit>;
    const bad: ((s: Record<string, unknown>) => void)[] = [
      (s) => {
        stashOf(s).pop();
      },
      (s) => {
        stashOf(s).push(null);
      },
      (s) => {
        for (const e of stashOf(s)) if (e) e.locked = true;
      },
      (s) => {
        (stashOf(s)[1] as Record<string, unknown>).at = 0;
      },
      (s) => {
        (stashOf(s)[1] as Record<string, unknown>).at = 12;
      },
      (s) => {
        (stashOf(s)[1] as Record<string, unknown>).item = uniqueNamed("blot");
      },
      (s) => {
        (stashOf(s)[1] as Record<string, unknown>).locked = 1;
      },
      (s) => {
        bankOf(s).next = -1;
      },
      // A kit piece that does not resist its element, of the wrong slot, or a unique.
      (s) => {
        kitsOf(s).cold.coat = gear("coat", { fire: 9 });
      },
      (s) => {
        kitsOf(s).lightning.charm = gear("coat", { lightning: 9 });
      },
      (s) => {
        kitsOf(s).cold.coat = uniqueNamed("hoist");
      },
      (s) => {
        delete (kitsOf(s) as Partial<Record<Element, Kit>>).lightning;
      },
      (s) => {
        (bankOf(s).rack as unknown[]).push(blade(3));
      },
      (s) => {
        bankOf(s).rack = Array.from({ length: 100_001 }, () => null);
      },
      // A worn kit that is not what is worn, or none with slots covered.
      (s) => {
        equippedOf(s).coat = gear("coat", { fire: 11 });
      },
      (s) => {
        bankOf(s).kit = "";
      },
      (s) => {
        bankOf(s).kit = "acid";
      },
      (s) => {
        bankOf(s).covers = 0;
      },
      (s) => {
        bankOf(s).covers = slotBit("weapon");
      },
      (s) => {
        bankOf(s).kit = "lightning";
      },
      (s) => {
        bankOf(s).chosen = 0;
      },
      (s) => {
        bankOf(s).chosen = 8;
      },
      // Something set aside in a slot the kit does not cover, or of the wrong slot.
      (s) => {
        (bankOf(s).aside as Record<string, unknown>).charm = gear("charm", {});
      },
      (s) => {
        (bankOf(s).aside as Record<string, unknown>).coat = blade(3);
      },
      (s) => {
        bankOf(s).unopened = "lots";
      },
    ];
    for (const [i, change] of bad.entries()) {
      const s = structuredClone(state);
      change(s);
      expect([i, read(s)]).toEqual([i, null]);
    }
  });
});

describe("an old snapshot's bank", () => {
  /** A version-26 save of `world`, its citizens' unopened items written as an old bank's `items`. */
  function asOld(world: World): string {
    const data = JSON.parse(snapshot(world));
    data.version = 26;
    for (const actor of data.state.actors) {
      const { salvage, ore, reroll, add, acid, unopened = [] } = actor.banked;
      actor.banked = { salvage, ore, reroll, add, acid, items: unopened };
    }
    return JSON.stringify(data);
  }

  /** A version-26 save of a world whose citizen, ashore, had `items` in its old bank. */
  function oldSave(items: Item[]): { text: string; world: World } {
    const { world, me } = aboardWorld();
    putAt(world, me, 8, 4);
    me.banked.unopened = items;
    return { text: asOld(world), world };
  }

  it("is read as unopened and hashes as it was saved, then is opened aboard as a new bank is", () => {
    const blades = Array.from({ length: 14 }, (_, i) => blade(3 + i));
    const fireCoat = gear("coat", { fire: 9 });
    const named = uniqueNamed("rattle");
    const items = [...blades, fireCoat, named];
    const { text, world } = oldSave(items);
    const back = restore(text, field(), PROGRAMS, {});
    const me = back.actors[0] as Actor;
    expect(me.banked.unopened).toEqual(items);
    expect(hashWorld(back)).toBe(JSON.parse(text).hash);
    // The same world saved as version 27 is the same world.
    const twin = restore(snapshot(world), field(), PROGRAMS, {});
    expect(hashWorld(twin)).toBe(hashWorld(back));
    // Nothing is opened while its citizen is ashore.
    for (let i = 0; i < 5; i++) step(back);
    expect(me.banked.unopened).toEqual(items);
    putAt(back, me, 2, 4);
    step(back);
    expect(me.banked.unopened).toEqual([]);
    // The best blade and the coat are worn, the unique racked, and the stash
    // took twelve of the other thirteen blades, scrapping the lowest.
    expect(me.equipped.weapon).toEqual(blades[13]);
    expect(me.equipped.coat).toEqual(fireCoat);
    expect(me.banked.stash.map((s) => s?.item)).not.toContainEqual(blades[0]);
    expect(me.banked.rack).toEqual([named]);
    expect(me.banked.stash.every((s) => s !== null)).toBe(true);
    expect(me.banked.salvage).toBe(SCRAP_SALVAGE.rare);
    // And it is what the version-27 save does on the same ticks.
    const them = twin.actors[0] as Actor;
    for (let i = 0; i < 5; i++) step(twin);
    putAt(twin, them, 2, 4);
    step(twin);
    expect(hashWorld(twin)).toBe(hashWorld(back));
    const again = restore(snapshot(back), field(), PROGRAMS, {});
    expect(hashWorld(again)).toBe(hashWorld(back));
  });

  it("wears an item banked for a citizen still ashore once the citizen can act aboard", () => {
    const { world, me } = aboardWorld();
    putAt(world, me, 8, 4);
    const worn = blade(3);
    const banked = blade(9);
    me.equipped.weapon = worn;
    // A carrier banked a better blade for it while it was out.
    me.banked.unopened = [banked];
    const back = restore(asOld(world), field(), PROGRAMS, {});
    const them = back.actors[0] as Actor;
    for (let i = 0; i < 5; i++) step(back);
    expect(them.equipped.weapon).toEqual(worn);
    putAt(back, them, 2, 4);
    step(back);
    expect(them.equipped.weapon).toEqual(banked);
    expect(them.banked.stash[0]).toEqual(stashed(worn, 0));
    expect(them.banked.unopened).toEqual([]);
  });

  it("puts spares that do not beat what is worn into the first stash slots, in their order", () => {
    const { world, me } = aboardWorld();
    me.equipped = { weapon: blade(20), coat: gear("coat", {}, 20), charm: gear("charm", {}, 20) };
    const coat = gear("coat", {}, 9);
    const charm = gear("charm", {}, 9);
    const sword = blade(9);
    me.banked.unopened = [sword, coat, charm];
    const back = restore(asOld(world), field(), PROGRAMS, {});
    step(back);
    const them = back.actors[0] as Actor;
    expect(them.equipped).toEqual(me.equipped);
    expect(them.banked.stash.slice(0, 4)).toEqual([
      stashed(sword, 0),
      stashed(coat, 1),
      stashed(charm, 2),
      null,
    ]);
  });

  it("is refused if its hash does not match, and read the same way through adopt with changed programs", () => {
    const blades = [blade(3), blade(4)];
    const { text } = oldSave(blades);
    const damaged = JSON.parse(text);
    damaged.state.actors[0].banked.items.pop();
    expect(() => restore(JSON.stringify(damaged), field(), PROGRAMS, {})).toThrow(/damaged/);
    const changed = { ...PROGRAMS, ...compileBots({ still: "otherwise -> wait(50)" }) };
    const { world } = adopt(text, field(), changed, {});
    const me = world.actors[0] as Actor;
    expect(me.banked.unopened).toEqual(blades);
    putAt(world, me, 2, 4);
    step(world);
    expect(me.equipped.weapon).toEqual(blades[1]);
    expect(me.banked.stash[0]?.item).toEqual(blades[0]);
  });
});

describe("a bank as it is saved", () => {
  it("leaves out the places that are empty, and reads them back as empty", () => {
    const { world, me } = aboardWorld();
    const empty = JSON.parse(snapshot(world)).state.actors[0].banked;
    expect(Object.keys(empty).sort()).toEqual(["acid", "add", "ore", "reroll", "salvage"]);
    expect((restore(snapshot(world), field(), PROGRAMS, {}).actors[0] as Actor).banked).toEqual(
      emptyBanked(),
    );
    // A full bank writes every place.
    fill(me);
    order(world, { type: "wear", words: "fire" });
    me.banked.unopened = [blade(4)];
    const full = JSON.parse(snapshot(world)).state.actors[0].banked;
    expect(Object.keys(full).sort()).toEqual(Object.keys(emptyBanked()).sort());
    // One place at a time: each is written only while it holds something.
    const { world: w, me: one } = aboardWorld();
    place(w, one, blade(5), []);
    expect(Object.keys(JSON.parse(snapshot(w)).state.actors[0].banked).sort()).toEqual([
      "acid",
      "add",
      "next",
      "ore",
      "reroll",
      "salvage",
      "stash",
    ]);
    one.banked.stash[0] = null;
    expect(Object.keys(JSON.parse(snapshot(w)).state.actors[0].banked)).toContain("next");
    const back = restore(snapshot(w), field(), PROGRAMS, {});
    expect((back.actors[0] as Actor).banked).toEqual(one.banked);
    expect(hashWorld(back)).toBe(hashWorld(w));
  });

  it("reads the full form too, as an earlier version 27 wrote it", () => {
    const { world, me } = aboardWorld();
    place(world, me, blade(5), []);
    const data = JSON.parse(snapshot(world));
    data.state.actors[0].banked = structuredClone(me.banked);
    const back = restore(JSON.stringify(data), field(), PROGRAMS, {});
    expect((back.actors[0] as Actor).banked).toEqual(me.banked);
    expect(hashWorld(back)).toBe(hashWorld(world));
  });

  it("refuses a bank whose left-out places do not fit what it holds", () => {
    const { world, me } = aboardWorld();
    fill(me);
    order(world, { type: "wear", words: "fire" });
    const data = JSON.parse(snapshot(world));
    const atlas = atlasOf(field());
    const read = (s: unknown) => readState(s, atlas, world.programs, world.kinds);
    expect(read(structuredClone(data.state))).not.toBeNull();
    // Without `next`, the stash's order numbers are not below it; without
    // the kits or `covers`, a worn kit has nothing to wear or covers nothing.
    for (const key of ["next", "kits", "covers", "kit", "chosen"]) {
      const s = structuredClone(data.state);
      delete s.actors[0].banked[key];
      expect([key, read(s)]).toEqual([key, null]);
    }
  });

  it("leaves a viewer message's empty places out too, and the viewer reads it", () => {
    const { world } = aboardWorld();
    const text = viewerMessage(world, []);
    expect(Object.keys(JSON.parse(text).state.actors[0].banked)).toEqual([
      "salvage",
      "ore",
      "reroll",
      "add",
      "acid",
    ]);
    expect((readMessage(text, field(), PROGRAMS, {}).world.actors[0] as Actor).banked).toEqual(
      emptyBanked(),
    );
  });
});
