// Ownership and the bag (docs/slice.md, sections 3.3 and 3.5, and section
// 11's row 12): the bag's slots and its slowing, who may pick up what before
// and after the break, `keep`, swapping, banking on the ramp and the
// carrier's pay, the strip at lift-off and the lost list, Deckhand's walk
// home and out again, hostile input to the new calls, and the bag through a
// snapshot.

import { describe, expect, it } from "vitest";
import { atlasOf, terrainOf, tileAt } from "./atlas.ts";
import { type Cycle, liftAt, RAMP_DOWN } from "./cycle.ts";
import { type Drop, type DropKind, MOST_DROPS } from "./drops.ts";
import { putAt } from "./grid.ts";
import {
  type Carried,
  dropSteps,
  emptyBanked,
  HAUL_SLOTS,
  keptItems,
  LOST_MOST,
  ladenStep,
  MINE,
  mayTake,
  NO_DROP,
  nearestDrop,
  OWNED_TICKS,
  readHaul,
  readLost,
  roomFor,
  STASH_SLOTS,
  slotsOf,
  UNOPENED_MOST,
} from "./haul.ts";
import { type Base, baseOf, familyBase, type Item, rollItem, rollUnique } from "./items.ts";
import { parseMap, type TileMap } from "./map.ts";
import { wayHome } from "./orders.ts";
import { createRng } from "./rng.ts";
import { compileBots } from "./tactics.ts";
import { shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  createCity,
  createWorld,
  hashWorld,
  readMessage,
  readState,
  restore,
  SnapshotError,
  snapshot,
  step,
  stepTicks,
  tickMessage,
  type World,
  type WorldEvent,
} from "./world.ts";

// --- Items and entries ---

let seed = 1;
const magic = (level = 10): Item =>
  rollItem(createRng(seed++), familyBase("blade", level), level, "magic");
const rare = (level = 10): Item =>
  rollItem(createRng(seed++), familyBase("blade", level), level, "rare");
const unique = (level = 10): Item => rollUnique(createRng(seed++), level);
const entry = (owner: number, item: Item): Carried => ({
  kind: item.rarity,
  owner,
  item,
  count: 1,
});
const stack = (owner: number, kind: DropKind, count: number): Carried => ({
  kind,
  owner,
  item: null,
  count,
});

// --- A world of one map ---

const PROGRAMS = compileBots({
  still: "param keep = any of any, magic, rare\notherwise -> wait(100)",
  picker: [
    "param keep = any of any, magic, rare",
    'when drop_distance(mine) == 0 or drop_distance(theirs) == 0 as "pick" -> pick_up',
    "otherwise -> wait(5)",
  ].join("\n"),
  // Every new call with arguments no rule expects: none may fault or crash.
  hostile: [
    "when drop_distance(-1) != 9999 or drop_distance(2) != 9999 or drop_distance(2147483647) != 9999 ->",
    "  wander",
    "when drop_x(-2147483647) != self_x or drop_y(99) != self_y or haul != 0 -> wander",
    'otherwise as "calm" -> pick_up',
  ].join("\n"),
});

/**
 * An open field, 20 by 9, with the camp in its corner and a ramp down the
 * column beside it, so a walk home crosses the ramp.
 */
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

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly program?: string;
}
/** A world on the field with a citizen at each spot, ids from 1 in that order. */
function withCitizens(spots: readonly Spot[]): World {
  const world = createWorld(field(), 1, PROGRAMS, {});
  step(
    world,
    spots.map(({ x, y, program = "still" }, i) => ({
      type: "spawn" as const,
      name: `c${i + 1}`,
      program,
      x,
      y,
    })),
  );
  return world;
}
const citizen = (world: World, id: number): Actor => world.actors.find((a) => a.id === id) as Actor;
/** Lays a drop on the ground of `world`, as a kill would. */
function lay(
  world: World,
  x: number,
  y: number,
  owner: number,
  kind: DropKind,
  item: Item | null = null,
): Drop {
  const drop: Drop = { id: world.nextDrop++, x, y, tick: world.tick, owner, kind, item };
  world.drops.push(drop);
  return drop;
}
const layItem = (world: World, x: number, y: number, owner: number, item: Item): Drop =>
  lay(world, x, y, owner, item.rarity, item);
/** Moves a standing citizen to (x, y), as a test may. */
const move = (world: World, actor: Actor, x: number, y: number): void => putAt(world, actor, x, y);
const steps = (world: World, n: number): WorldEvent[] => {
  const events: WorldEvent[] = [];
  for (let i = 0; i < n; i++) events.push(...step(world));
  return events;
};
const setKeep = (actor: Actor, keep: number): void => {
  actor.params[0] = keep;
};
const placeOf = (world: World, name: string): { x: number; y: number } =>
  world.atlas.places.find((p) => p.name === name) as { x: number; y: number };
/** The free open tile off the city nearest `near`, by steps: out on the landing. */
function groundNear(world: World, near: { x: number; y: number }): { x: number; y: number } {
  let at = { x: 0, y: 0 };
  let best = Number.MAX_SAFE_INTEGER;
  for (let y = world.atlas.top; y < world.atlas.top + world.atlas.height; y++)
    for (let x = world.atlas.left; x < world.atlas.left + world.atlas.width; x++) {
      const t = tileAt(world.atlas, x, y);
      const d = Math.abs(x - near.x) + Math.abs(y - near.y);
      if (d >= best || !world.atlas.open[t] || aboard(world.atlas, x, y)) continue;
      if (world.actors.some((a) => a.x === x && a.y === y)) continue;
      at = { x, y };
      best = d;
    }
  return at;
}

describe("the bag (3.5)", () => {
  it("takes one slot an item, five tools and ten salvage a slot, one stack to a kind and owner", () => {
    expect(slotsOf([])).toBe(0);
    expect(slotsOf([entry(1, magic()), entry(1, rare())])).toBe(2);
    expect(slotsOf([stack(1, "reroll", 5)])).toBe(1);
    expect(slotsOf([stack(1, "reroll", 6)])).toBe(2);
    expect(slotsOf([stack(1, "salvage", 10), stack(1, "add", 1)])).toBe(2);
    expect(slotsOf([stack(1, "salvage", 11)])).toBe(2);
    // A stack for another is a stack of its own.
    expect(slotsOf([stack(1, "add", 1), stack(2, "add", 1)])).toBe(2);
  });

  it("takes 4 ticks a step with up to 2 slots full, 5 at 3 and 6 at 4, and half as long again chilled", () => {
    expect([0, 1, 2, 3, 4].map((n) => ladenStep(4, n))).toEqual([4, 4, 4, 5, 6]);
    const world = withCitizens([{ x: 10, y: 4 }]);
    const ash = citizen(world, 1);
    expect(stepTicks(world, ash)).toBe(4);
    ash.haul = [entry(1, magic()), entry(1, magic()), entry(1, magic()), entry(1, magic())];
    expect(stepTicks(world, ash)).toBe(6);
    ash.status.chill = 10;
    expect(stepTicks(world, ash)).toBe(9);
  });

  it("lengthens way_home with a full bag, so the same margin turns a loaded citizen sooner", () => {
    const world = withCitizens([{ x: 15, y: 4 }]);
    const ash = citizen(world, 1);
    const empty = wayHome(world, ash);
    const tiles = empty / 4;
    expect(tiles).toBeGreaterThan(10);
    ash.haul = [entry(1, magic()), entry(1, magic()), entry(1, magic())];
    expect(wayHome(world, ash)).toBe(tiles * 5);
    ash.haul.push(stack(1, "salvage", 3));
    expect(wayHome(world, ash)).toBe(tiles * 6);
  });

  it("swaps its worst item of its own for a better drop, and puts it back on the ground", () => {
    const world = withCitizens([{ x: 10, y: 4, program: "picker" }]);
    const ash = citizen(world, 1);
    const worst = magic(10);
    ash.haul = [entry(1, magic(30)), entry(1, worst), entry(1, magic(40)), entry(1, magic(20))];
    const better = rare(5);
    layItem(world, 11, 4, 1, better);
    const events = steps(world, 10);
    expect(events.some((e) => e.type === "pickup")).toBe(true);
    expect(ash.haul.map((c) => c.item)).toContain(better);
    expect(ash.haul.map((c) => c.item)).not.toContain(worst);
    expect(ash.haul).toHaveLength(HAUL_SLOTS);
    // The magic it let go lies at its feet, still its own; it is no better
    // than anything left, so it stays there.
    expect(world.drops.map((d) => [d.x, d.y, d.owner, d.item])).toEqual([[10, 4, 1, worst]]);
  });

  it("lets the magic it swaps out go when the ground already holds MOST_DROPS, so the world still saves", () => {
    const world = withCitizens([{ x: 10, y: 4, program: "picker" }]);
    const ash = citizen(world, 1);
    const worst = magic(10);
    ash.haul = [entry(1, magic(30)), entry(1, worst), entry(1, magic(40)), entry(1, magic(20))];
    // A ground over MOST_DROPS with nothing on it that fades, which a kill's
    // trim leaves when it runs out of salvage and magic to take.
    for (let i = 0; i < MOST_DROPS; i++) lay(world, 15, 6, 1, "add");
    const better = rare(5);
    layItem(world, 11, 4, 1, better);
    expect(world.drops.length).toBe(MOST_DROPS + 1);
    const events = steps(world, 10);
    expect(events.some((e) => e.type === "pickup")).toBe(true);
    expect(ash.haul.map((c) => c.item)).toContain(better);
    // Still over MOST_DROPS, with no magic on the ground: a state readDrops takes.
    expect(world.drops.length).toBe(MOST_DROPS);
    expect(world.drops.some((d) => d.item === worst)).toBe(false);
    expect(hashWorld(restore(snapshot(world), field(), PROGRAMS, {}))).toBe(hashWorld(world));
  });

  it("never swaps out a unique or an item it carries for another, and leaves what is no better", () => {
    const full = [entry(2, rare(50)), entry(2, rare(50)), entry(2, rare(50)), entry(1, unique())];
    expect(roomFor(full, entry(1, rare(90)), 1)).toBeNull();
    const rares = [entry(1, rare(20)), entry(1, rare(30)), entry(1, rare(40)), entry(1, rare(50))];
    expect(roomFor(rares, entry(1, magic(99)), 1)).toBeNull();
    expect(roomFor(rares, entry(1, rare(20)), 1)).toBeNull();
    expect(roomFor(rares, entry(1, rare(21)), 1)).toBe(0);
    expect(roomFor(rares, entry(1, unique(1)), 1)).toBe(0);
    // Nor for another's item it would carry: a swap is only for its own.
    expect(roomFor(rares, entry(2, unique(1)), 1)).toBeNull();
    // Salvage and tools join a stack with room, and take a slot only if one is free.
    const three = [entry(1, magic()), entry(1, magic()), entry(1, magic())];
    expect(roomFor([...three, stack(1, "salvage", 7)], stack(1, "salvage", 3), 1)).toBe("add");
    expect(roomFor([...three, stack(1, "salvage", 9)], stack(1, "salvage", 3), 1)).toBeNull();
    expect(roomFor([...three, stack(1, "reroll", 4)], stack(1, "reroll", 1), 1)).toBe("add");
    expect(roomFor([...three, stack(1, "reroll", 5)], stack(1, "reroll", 1), 1)).toBeNull();
  });

  it("walks to its own drops at or above `keep`, and to tools whatever it is", () => {
    const world = withCitizens([{ x: 10, y: 4, program: "picker" }]);
    const ash = citizen(world, 1);
    lay(world, 12, 4, 1, "salvage");
    layItem(world, 13, 4, 1, magic());
    setKeep(ash, 2);
    steps(world, 30);
    // On `rare` it leaves salvage and magic where they lie.
    expect(world.drops.map((d) => d.kind).sort()).toEqual(["magic", "salvage"]);
    lay(world, 11, 4, 1, "reroll");
    steps(world, 10);
    expect(ash.haul.map((c) => c.kind)).toEqual(["reroll"]);
    setKeep(ash, 1);
    move(world, ash, 12, 5);
    steps(world, 10);
    // On `magic` it takes the magic beside it, and still not the salvage.
    expect(ash.haul.map((c) => c.kind).sort()).toEqual(["magic", "reroll"]);
    expect(world.drops.map((d) => d.kind)).toEqual(["salvage"]);
  });
});

describe("whose a drop is (3.3)", () => {
  it("lets nobody keep an owner's rare before the break, and lets another carry it home for its owner", () => {
    const world = withCitizens([
      { x: 6, y: 4 },
      { x: 10, y: 4, program: "picker" },
    ]);
    const owner = citizen(world, 1);
    const other = citizen(world, 2);
    const item = rare();
    const drop = layItem(world, 11, 4, 1, item);
    // Its owner is 5 steps off: the rare is its owner's, and stays on the ground.
    expect(mayTake(world, other, drop)).toBeNull();
    steps(world, 30);
    expect(world.drops).toHaveLength(1);
    expect(other.haul).toEqual([]);
    // Its owner gone more than 10 steps off, another may carry it, and it stays the owner's.
    move(world, owner, 1, 7);
    expect(mayTake(world, other, drop)).toBe("carry");
    steps(world, 10);
    expect(world.drops).toEqual([]);
    expect(other.haul).toEqual([entry(1, item)]);
  });

  it("lets another carry a rare, unique, Add or Acid while its owner is aboard or mending, and never its magic", () => {
    const world = withCitizens([
      { x: 9, y: 4 },
      { x: 10, y: 4 },
    ]);
    const owner = citizen(world, 1);
    const other = citizen(world, 2);
    const named = [
      layItem(world, 11, 4, 1, unique()),
      lay(world, 11, 5, 1, "add"),
      lay(world, 11, 3, 1, "acid"),
    ];
    const loose = layItem(world, 11, 4, 1, magic());
    for (const d of [...named, loose]) expect(mayTake(world, other, d)).toBeNull();
    // On the ramp it is aboard.
    move(world, owner, 2, 4);
    for (const d of named) expect(mayTake(world, other, d)).toBe("carry");
    expect(mayTake(world, other, loose)).toBeNull();
    // Mending after a down: a wait with no rule in charge.
    move(world, owner, 9, 4);
    owner.wait = 100;
    owner.rule = -1;
    owner.fault = 0;
    for (const d of named) expect(mayTake(world, other, d)).toBe("carry");
  });

  it("keeps another's magic, salvage and Rerolls only once they are 30 seconds old", () => {
    const world = withCitizens([
      { x: 9, y: 4 },
      { x: 10, y: 4, program: "picker" },
    ]);
    const other = citizen(world, 2);
    for (const kind of ["salvage", "reroll"] as const) lay(world, 11, 4, 1, kind);
    layItem(world, 11, 5, 1, magic());
    steps(world, OWNED_TICKS - 5);
    expect(other.haul).toEqual([]);
    steps(world, 40);
    // Kept as its own, owner and all.
    expect(other.haul.map((c) => [c.kind, c.owner]).sort()).toEqual([
      ["magic", 2],
      ["reroll", 2],
      ["salvage", 2],
    ]);
    expect(other.haul.find((c) => c.kind === "salvage")?.count).toBe(3);
  });

  it("makes anything on the ground anyone's to keep from the break", () => {
    const world = createCity(1, shippedPrograms(), {});
    step(world, [
      { type: "join", account: "1", name: "owner_1", role: "viewer" },
      { type: "join", account: "2", name: "other_2", role: "viewer" },
    ]);
    while (world.tick < RAMP_DOWN + 1) step(world);
    const [owner, other] = world.actors as [Actor, Actor];
    // The owner stands out on the landing by its drops, so before the break
    // another may neither carry its rare nor keep its fresh magic.
    const at = groundNear(world, placeOf(world, "hold"));
    move(world, owner, at.x, at.y);
    const named: Drop = {
      id: 1,
      x: at.x,
      y: at.y,
      tick: world.tick,
      owner: owner.id,
      kind: "rare",
      item: rare(),
    };
    const fresh: Drop = {
      id: 2,
      x: at.x,
      y: at.y,
      tick: world.tick,
      owner: owner.id,
      kind: "magic",
      item: magic(),
    };
    expect(mayTake(world, other, named)).toBeNull();
    expect(mayTake(world, other, fresh)).toBeNull();
    (world.cycle as { broke: number }).broke = world.tick;
    expect(mayTake(world, other, named)).toBe("keep");
    expect(mayTake(world, other, fresh)).toBe("keep");
  });
});

describe("banking on the ramp (3.5)", () => {
  it("banks the haul on the ramp, a carried item to its owner, pays the carrier a Reroll once, and stops the walk there", () => {
    const world = withCitizens([
      { x: 17, y: 7 },
      { x: 15, y: 4 },
    ]);
    const owner = citizen(world, 1);
    const carrier = citizen(world, 2);
    const mine = magic();
    const theirs = rare(2);
    carrier.haul = [entry(2, mine), entry(1, theirs), stack(2, "salvage", 6)];
    // It runs `still`, so it is walked home by hand, along row 4 to the camp's column.
    carrier.path = Array.from({ length: 13 }, (_, i) => ({ x: 14 - i, y: 4 }));
    carrier.wait = 0;
    const events = steps(world, 100);
    const banks = events.filter((e) => e.type === "bank");
    expect(
      banks.map((e) => (e.type === "bank" ? [e.actor, e.owner, e.kind, e.count] : [])),
    ).toEqual([
      [2, 2, "magic", 1],
      [2, 1, "rare", 1],
      [2, 2, "salvage", 6],
    ]);
    // On the ramp, the walk ended: it never reached the camp beyond.
    expect([carrier.x, carrier.y]).toEqual([2, 4]);
    expect(aboard(world.atlas, carrier.x, carrier.y)).toBe(true);
    expect(carrier.haul).toEqual([]);
    // Aboard, the carrier opens its own at once: a blade above its Arms, so stashed.
    expect(keptItems(carrier.banked)).toEqual([mine]);
    expect(carrier.banked.stash[0]?.item).toBe(mine);
    expect(carrier.banked.salvage).toBe(6);
    expect(carrier.banked.reroll).toBe(1);
    expect(carrier.paid).toBe(1);
    // The owner is out, so what was carried for it waits unopened.
    expect(owner.banked.unopened).toEqual([theirs]);
    expect(owner.equipped.weapon).toBeNull();
    // A second carry the same landing pays nothing more.
    carrier.haul = [entry(1, rare())];
    steps(world, 5);
    expect(carrier.banked.reroll).toBe(1);
    expect(owner.banked.unopened).toHaveLength(2);
    move(world, owner, 2, 6);
    step(world);
    expect(owner.equipped.weapon).toEqual(theirs);
    expect(carrier.equipped.weapon).toBeNull();
    expect(owner.banked.unopened).toEqual([]);
    expect(keptItems(owner.banked)).toHaveLength(1);
  });
});

describe("equipped items", () => {
  it.each([
    ["magic", "rare"],
    ["rare", "magic"],
  ] as const)(
    "wears a %s coat from the haul behind 64 unopened spares, and stashes or scraps the rest",
    (rarity, spareRarity) => {
      const world = withCitizens([{ x: 2, y: 4 }]);
      const me = citizen(world, 1);
      const coat = rollItem(createRng(1), baseOf("padded_coat") as Base, 1, rarity);
      const spares = Array.from({ length: UNOPENED_MOST }, (_, i) => rare(i + 3));
      spares[0] = rollItem(createRng(2), familyBase("bow", 1), 1, spareRarity);
      me.banked.unopened = [...spares];
      me.haul = [entry(me.id, coat)];

      const events = step(world);

      expect(me.haul).toEqual([]);
      expect(me.equipped.coat).toEqual(coat);
      expect(me.banked.unopened).toEqual([]);
      // Twelve kept in the stash, the other 52 scrapped as they came.
      expect(me.banked.stash.every((s) => s !== null)).toBe(true);
      expect(events.filter((e) => e.type === "scrap")).toHaveLength(UNOPENED_MOST - STASH_SLOTS);
      // The bow is the lowest and the base of nothing (the citizen holds a blade), so it goes.
      const kept = keptItems(me.banked);
      expect(kept).not.toContain(spares[0]);
      // The highest blade is a base and is kept whatever its worth.
      expect(kept).toContain(spares[UNOPENED_MOST - 1]);
    },
  );

  it.each([true, false])(
    "handles a rare coat delivered to a full bank (owner aboard: %s)",
    (aboard) => {
      const world = withCitizens([
        { x: aboard ? 2 : 8, y: 4 },
        { x: 2, y: 5 },
      ]);
      const owner = citizen(world, 1);
      const carrier = citizen(world, 2);
      const coat = rollItem(createRng(1), baseOf("padded_coat") as Base, 1, "rare");
      const spares = [
        magic(3),
        ...Array.from({ length: UNOPENED_MOST - 1 }, (_, i) => rare(i + 3)),
      ];
      owner.banked.unopened = [...spares];
      carrier.haul = [entry(owner.id, coat)];

      expect(step(world)).toContainEqual(
        expect.objectContaining({ type: "bank", actor: carrier.id, owner: owner.id }),
      );

      expect(carrier.equipped.coat).toBeNull();
      expect(keptItems(carrier.banked)).toEqual([]);
      if (aboard) {
        // Aboard, the owner opened its 64 on its own turn, before the carrier
        // banked; the coat waits a tick and is worn on the next.
        expect(owner.banked.unopened).toEqual([coat]);
        step(world);
        expect(owner.equipped.coat).toEqual(coat);
        expect(owner.banked.unopened).toEqual([]);
      } else {
        // Out on the ground, the oldest is put away unopened to make room.
        expect(owner.equipped.coat).toBeNull();
        expect(owner.banked.unopened).toEqual([...spares.slice(1), coat]);
        expect(owner.banked.stash[0]?.item).toBe(spares[0]);
      }
    },
  );

  it("opens a full bank the moment a busy owner aboard has more than 64 waiting", () => {
    const world = withCitizens([
      { x: 2, y: 4 },
      { x: 2, y: 5 },
    ]);
    const owner = citizen(world, 1);
    const carrier = citizen(world, 2);
    const coat = rollItem(createRng(1), baseOf("padded_coat") as Base, 1, "rare");
    // Mending, the owner opens nothing on its own turn.
    owner.banked.unopened = Array.from({ length: UNOPENED_MOST }, (_, i) => rare(i + 3));
    owner.wait = 50;
    owner.rule = -1;
    carrier.haul = [entry(owner.id, coat)];
    step(world);
    // Too many waiting, and the owner cannot open them: the oldest is put away unworn.
    expect(owner.banked.unopened).toHaveLength(UNOPENED_MOST);
    expect(owner.banked.unopened.at(-1)).toBe(coat);
    expect(owner.banked.stash[0]).not.toBeNull();
  });

  it("wears what it took and banked, and keeps that kit through the viewer message and a resume", () => {
    const world = withCitizens([{ x: 8, y: 4, program: "picker" }]);
    const me = citizen(world, 1);
    const weapon = rare(2);
    const coat = rollItem(createRng(3), baseOf("padded_coat") as Base, 2, "magic");
    const charm = rollItem(createRng(4), baseOf("charm") as Base, 2, "rare");
    for (const item of [weapon, coat, charm]) layItem(world, me.x, me.y, me.id, item);
    expect(steps(world, 25).filter((e) => e.type === "pickup")).toHaveLength(3);
    expect(me.equipped).toEqual({ weapon: null, coat: null, charm: null });
    expect(me.haul).toHaveLength(3);

    move(world, me, 2, 4);
    const events = step(world);
    expect(events.filter((e) => e.type === "bank")).toHaveLength(3);
    expect(me.haul).toEqual([]);
    expect(keptItems(me.banked)).toEqual([]);
    expect(me.equipped).toEqual({ weapon, coat, charm });

    const { world: seen } = readMessage(tickMessage(world, events), field(), PROGRAMS);
    expect(citizen(seen, 1).equipped).toEqual({ weapon, coat, charm });
    const back = restore(snapshot(world), field(), PROGRAMS);
    expect(citizen(back, 1).equipped).toEqual({ weapon, coat, charm });
    expect(hashWorld(back)).toBe(hashWorld(world));
    const hash = hashWorld(world);
    me.equipped.coat = null;
    expect(hashWorld(world)).not.toBe(hash);
    me.equipped.coat = coat;
    steps(back, 40);
    steps(world, 40);
    expect(hashWorld(back)).toBe(hashWorld(world));
  });

  it("keeps its weapon family, racks uniques, and stashes unusable items and replaced gear", () => {
    const world = withCitizens([{ x: 2, y: 4 }]);
    const me = citizen(world, 1);
    const first = magic(2);
    me.haul = [entry(me.id, first)];
    step(world);
    expect(me.equipped.weapon).toEqual(first);

    const upgrade = rare(1);
    const wrongFamily = rollItem(createRng(1), familyBase("bow", 1), 1, "rare");
    const tooHigh = rare(3);
    const named = rollUnique(createRng(2), 2, 0);
    me.haul = [upgrade, wrongFamily, tooHigh, named].map((item) => entry(me.id, item));
    step(world);
    expect(me.equipped.weapon).toEqual(upgrade);
    // In the order opened: the upgrade goes on and puts `first` away first.
    expect(me.banked.stash.slice(0, 4).map((s) => s?.item ?? null)).toEqual([
      first,
      wrongFamily,
      tooHigh,
      null,
    ]);
    expect(me.banked.rack).toEqual([named]);
  });

  it("refuses a save with an item in the wrong slot or above the Arms requirement", () => {
    const world = withCitizens([{ x: 2, y: 4 }]);
    const data = JSON.parse(snapshot(world)) as { state: { actors: Actor[] } };
    const actor = data.state.actors[0] as Actor;
    actor.equipped.coat = rare(2);
    expect(() => restore(JSON.stringify(data), field(), PROGRAMS)).toThrow(/contents are damaged/);
    actor.equipped.coat = null;
    actor.equipped.weapon = rare(3);
    expect(() => restore(JSON.stringify(data), field(), PROGRAMS)).toThrow(/contents are damaged/);
  });
});

describe("lift-off (section 8)", () => {
  /** A city at seed 1 with two chatters, stood on the landing just before lift-off. */
  function lastTicks(): { world: World; owner: Actor; carrier: Actor } {
    const programs = { ...shippedPrograms(), ...compileBots({ still: "otherwise -> wait(100)" }) };
    const world = createCity(1, programs, {});
    step(world, [{ type: "join", account: "1", name: "owner_1", role: "viewer" }]);
    const lift = liftAt(world.cycle as Cycle);
    while (world.tick < lift - 20) step(world);
    // A citizen who stays out on the ground, on the free tile off the city
    // nearest the hold: in the yard, clear of the packs.
    const at = groundNear(world, placeOf(world, "hold"));
    step(world, [{ type: "spawn", name: "carrier", program: "still", x: at.x, y: at.y }]);
    const owner = world.actors.find((a) => a.name === "owner_1") as Actor;
    const carrier = world.actors.find((a) => a.name === "carrier") as Actor;
    return { world, owner, carrier };
  }

  it("puts a carrier's item on the lost list under its owner, and its own rare under itself, when it is stripped", () => {
    const { world, owner, carrier } = lastTicks();
    const theirs = rare(40);
    const mine = rare(30);
    carrier.haul = [
      entry(carrier.id, magic()),
      entry(owner.id, theirs),
      entry(carrier.id, mine),
      stack(carrier.id, "reroll", 2),
    ];
    const events = steps(world, 40);
    expect(events.some((e) => e.type === "winch" && e.actor === carrier.id && e.stripped)).toBe(
      true,
    );
    expect(carrier.haul).toEqual([]);
    // Best first: the higher item level.
    expect(world.lost).toEqual([
      { owner: owner.id, item: theirs },
      { owner: carrier.id, item: mine },
    ]);
    expect(keptItems(carrier.banked)).toEqual([]);
  });

  it("strips worn gear outside at lift-off and dresses from the stash", () => {
    const { world, carrier } = lastTicks();
    const worn = rare(2);
    const spare = magic(1);
    carrier.equipped.weapon = worn;
    carrier.equipped.coat = rollItem(createRng(3), baseOf("padded_coat") as Base, 2, "magic");
    carrier.banked.stash[4] = { item: spare, at: 0, locked: false };
    carrier.banked.next = 1;
    expect(steps(world, 40)).toContainEqual(
      expect.objectContaining({ type: "winch", actor: carrier.id, stripped: true }),
    );
    expect(carrier.equipped).toEqual({ weapon: spare, coat: null, charm: null });
    expect(keptItems(carrier.banked)).toEqual([]);
    expect(world.lost).toContainEqual({ owner: carrier.id, item: worn });
    expect(world.lost.every(({ item }) => item.rarity !== "magic")).toBe(true);
  });

  it("leaves a drop on the ground behind at lift-off", () => {
    const { world, owner } = lastTicks();
    lay(world, owner.x, owner.y, owner.id, "rare", rare());
    lay(world, owner.x, owner.y, owner.id, "acid");
    steps(world, 40);
    expect(world.drops).toEqual([]);
    expect(owner.haul).toEqual([]);
  });

  it("keeps the 12 best on the lost list, uniques first", () => {
    const { world, owner, carrier } = lastTicks();
    const items = [unique(5), ...Array.from({ length: 14 }, (_, i) => rare(10 + i))];
    // More than a bag holds is never carried; the list is filled as many strips would fill it.
    carrier.haul = items.map((it) => entry(owner.id, it));
    steps(world, 40);
    expect(world.lost).toHaveLength(LOST_MOST);
    expect(world.lost[0]?.item).toBe(items[0]);
    expect(world.lost.slice(1).map((l) => l.item.level)).toEqual([
      23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13,
    ]);
  });
});

describe("Deckhand and the bag (section 2, the peace row)", () => {
  /** A city at seed 1 with one Deckhand chatter, out on its first landing. */
  function outOnTheLanding(): { world: World; me: Actor } {
    const world = createCity(1, shippedPrograms(), {});
    step(world, [{ type: "join", account: "1", name: "deckhand_1", role: "viewer" }]);
    const me = world.actors[0] as Actor;
    // A level-1 citizen that walks up to the landing's elite goes down to
    // one blow and is winched aboard; these tests want it out there.
    me.hp = 100_000;
    while (world.tick < RAMP_DOWN + 200 || aboard(world.atlas, me.x, me.y)) step(world);
    return { world, me };
  }

  it("walks home with a full bag, banks at the ramp, and goes out again", () => {
    const { world, me } = outOnTheLanding();
    // It finishes the fight it is in first. A down would carry it aboard
    // before it walked home, so it is given the life to win that fight.
    me.hp = 100_000;
    // Rares too good for a drop on this landing to be swapped in.
    const items = [rare(90), rare(91), rare(92), rare(93)];
    me.haul = items.map((it) => entry(me.id, it));
    const rules = world.programs.deckhand?.rules ?? [];
    let banked = -1;
    let bankRule = false;
    let out = -1;
    while (world.tick < RAMP_DOWN + 1500 && out < 0) {
      for (const e of step(world)) {
        if (e.type === "decide" && e.actor === me.id && rules[e.rule] === "bank") bankRule = true;
        if (e.type === "bank" && e.actor === me.id && banked < 0) {
          banked = world.tick;
          // Banked on the ramp, on its way in: not on the deck beyond it.
          expect(terrainOf(world.atlas, me.x, me.y)).toBe("ramp");
        }
      }
      if (banked >= 0 && !aboard(world.atlas, me.x, me.y)) out = world.tick;
    }
    expect(bankRule).toBe(true);
    expect(banked).toBeGreaterThan(0);
    expect(me.haul).toEqual([]);
    expect(keptItems(me.banked)).toEqual(items);
    // Out on the landing again within half a minute of banking.
    expect(out - banked).toBeGreaterThan(0);
    expect(out - banked).toBeLessThan(300);
  });

  it("walks to a drop of its own within 15 tiles and picks it up", () => {
    const { world, me } = outOnTheLanding();
    // The landing cleared of monsters, so no fight comes first and no kill
    // drops anything nearer.
    world.actors = world.actors.filter((a) => a.kind === ADVENTURER);
    // A tile 6 to 15 steps off, open, out on the landing.
    let at: { x: number; y: number } | undefined;
    for (let d = 6; d <= 15 && !at; d++)
      for (const [dx, dy] of [
        [d, 0],
        [-d, 0],
        [0, d],
        [0, -d],
      ] as const) {
        const x = me.x + dx;
        const y = me.y + dy;
        const t = tileAt(world.atlas, x, y);
        if (t >= 0 && world.atlas.open[t] && !aboard(world.atlas, x, y)) {
          at = { x, y };
          break;
        }
      }
    const spot = at as { x: number; y: number };
    const item = magic();
    const drop = layItem(world, spot.x, spot.y, me.id, item);
    let picked = false;
    for (let i = 0; i < 400 && !picked; i++)
      for (const e of step(world)) if (e.type === "pickup" && e.drop === drop.id) picked = true;
    expect(picked).toBe(true);
    expect(me.haul.some((c) => c.item === item)).toBe(true);
  });

  it("finds a drop with a monster standing on it, and takes it from beside the monster", () => {
    const programs = {
      ...shippedPrograms(),
      ...compileBots({ still: 'otherwise as "stand" -> wait(100)' }),
    };
    const kinds = { post: { hp: 20, damage: 0, windup: 1, recovery: 0, reach: 1 } };
    const world = createCity(1, programs, kinds);
    step(world, [{ type: "join", account: "1", name: "owner_1", role: "viewer" }]);
    while (world.tick < RAMP_DOWN + 1) step(world);
    const me = world.actors[0] as Actor;
    // A tile out on the landing with open ground all round it, nearest the hold.
    const hold = placeOf(world, "hold");
    const { atlas } = world;
    let spot = { x: 0, y: 0 };
    let best = Number.MAX_SAFE_INTEGER;
    for (let y = atlas.top + 1; y < atlas.top + atlas.height - 1; y++)
      for (let x = atlas.left + 1; x < atlas.left + atlas.width - 1; x++) {
        const d = Math.abs(x - hold.x) + Math.abs(y - hold.y);
        if (d >= best) continue;
        let clear = true;
        for (let dy = -2; dy <= 2 && clear; dy++)
          for (let dx = -2; dx <= 2 && clear; dx++)
            clear =
              !!atlas.open[tileAt(atlas, x + dx, y + dy)] &&
              !aboard(atlas, x + dx, y + dy) &&
              !world.actors.some((a) => a.x === x + dx && a.y === y + dy);
        if (clear) [spot, best] = [{ x, y }, d];
      }
    expect(best).toBeLessThan(Number.MAX_SAFE_INTEGER);
    move(world, me, spot.x - 2, spot.y);
    const drop = lay(world, spot.x, spot.y, me.id, "reroll");
    expect(nearestDrop(world, me, MINE)).toBe(drop);
    // A monster on the drop. A citizen may stand beside it, so the drop is
    // still within reach.
    step(world, [
      { type: "spawn", name: "Post", program: "still", kind: "post", x: spot.x, y: spot.y },
    ]);
    expect(world.actors.some((a) => a.name === "Post" && a.x === spot.x && a.y === spot.y)).toBe(
      true,
    );
    move(world, me, spot.x - 3, spot.y);
    expect(nearestDrop(world, me, MINE)).toBe(drop);
    expect(dropSteps(me, drop)).toBe(3);
    // Beside the monster, `pick_up` takes it.
    move(world, me, spot.x - 1, spot.y);
    expect(nearestDrop(world, me, MINE)).toBe(drop);
    expect(dropSteps(me, drop)).toBe(0);
  });

  const chases = (seed: number) => {
    const world = createCity(seed, shippedPrograms(), {});
    step(world, [{ type: "join", account: "1000", name: "chatter_0", role: "viewer" }]);
    const me = world.actors[0] as Actor;
    const rules = world.programs.deckhand?.rules ?? [];
    const walks = new Set(["a drop of its own", "another's drop"]);
    const lift = liftAt(world.cycle as Cycle);
    let chase: { from: number; to: number } | null = null;
    let longest = 0;
    // Walks to one tile with no blow and no pick-up since the first.
    let tried = { x: 0, y: 0, n: 0 };
    let most = 0;
    while (world.tick <= lift)
      for (const e of step(world)) {
        if (e.type === "pickup" && e.actor === me.id) {
          chase = null;
          tried = { x: 0, y: 0, n: 0 };
        } else if (e.type === "decide" && e.actor === me.id && e.action === "attack") {
          tried = { x: 0, y: 0, n: 0 };
        } else if (e.type === "decide" && e.actor === me.id && walks.has(rules[e.rule] ?? "")) {
          if (chase && e.tick - chase.to <= 50) chase.to = e.tick;
          else chase = { from: e.tick, to: e.tick };
          longest = Math.max(longest, chase.to - chase.from);
          const to = me.path[me.path.length - 1] ?? me;
          // The walk's end is beside the drop, not on it, so tiles within a
          // step of the last count as the same drop.
          const same = Math.abs(to.x - tried.x) <= 2 && Math.abs(to.y - tried.y) <= 2;
          tried = { x: to.x, y: to.y, n: same ? tried.n + 1 : 1 };
          most = Math.max(most, tried.n);
        }
      }
    return { most, longest };
  };

  it("gives a drop up after three walks to it with no pick-up and no blow struck", () => {
    // On city seed 40 the citizen walks to the same drop three times.
    // Each walk moves, so stalled does not count them. A chase is a run
    // of drop walks within 50 ticks of one another with no pickup between.
    // Here it strikes the monsters beside the drop between walks, which
    // starts its count again, and picks the drop up 134 ticks after its
    // first walk. Of seeds 1 to 240 it is the only one that walks to one
    // drop three times since monsters' blows were cut for side-by-side
    // fights (decision 0065).
    const { most, longest } = chases(40);
    expect(most).toBe(3);
    expect(longest).toBeLessThan(150);
  });
});

describe("the new calls, given hostile input", () => {
  it("reads 9999 and the actor's own tile for an argument that names nothing, and pick_up with nothing near does nothing", () => {
    const world = withCitizens([{ x: 10, y: 4, program: "hostile" }]);
    // Drops it may not take: another's, fresh, and its owner beside them.
    step(world, [{ type: "spawn", name: "owner", program: "still", x: 12, y: 4 }]);
    layItem(world, 11, 4, 2, rare());
    lay(world, 11, 5, 2, "salvage");
    const events = steps(world, 200);
    const decisions = events.filter((e) => e.type === "decide" && e.actor === 1);
    expect(decisions.length).toBeGreaterThan(10);
    const rules = world.programs.hostile?.rules ?? [];
    expect(decisions.every((e) => e.type === "decide" && rules[e.rule] === "calm")).toBe(true);
    expect(events.some((e) => e.type === "fault")).toBe(false);
    expect(world.drops).toHaveLength(2);
    expect(citizen(world, 1).haul).toEqual([]);
  });

  it("gives a monster no haul and no drop, whatever it asks", () => {
    const programs = compileBots({
      grabby: [
        'when haul == 0 and drop_distance(mine) == 9999 and drop_distance(theirs) == 9999 as "nothing" -> pick_up',
        "otherwise -> wander",
      ].join("\n"),
    });
    const kinds = { grabber: { hp: 10, damage: 0, windup: 5, recovery: 5, reach: 1 } };
    const world = createWorld(field(), 1, { ...PROGRAMS, ...programs }, kinds);
    step(world, [
      { type: "spawn", name: "Grab", program: "grabby", kind: "grabber", x: 10, y: 4 },
      { type: "spawn", name: "c1", program: "still", x: 15, y: 7 },
    ]);
    const grab = world.actors.find((a) => a.kind === "grabber") as Actor;
    lay(world, 10, 5, 2, "reroll");
    world.drops[0] = { ...(world.drops[0] as Drop), tick: -1000 };
    const events = steps(world, 100);
    const rules = world.programs.grabby?.rules ?? [];
    const mine = events.filter((e) => e.type === "decide" && e.actor === grab.id);
    expect(mine.length).toBeGreaterThan(5);
    expect(mine.every((e) => e.type === "decide" && rules[e.rule] === "nothing")).toBe(true);
    expect(grab.haul).toEqual([]);
    expect(world.drops).toHaveLength(1);
    expect(NO_DROP).toBe(9999);
  });
});

describe("the bag through a snapshot", () => {
  function loaded(): World {
    const world = withCitizens([
      { x: 10, y: 4 },
      { x: 12, y: 4 },
    ]);
    const [a, b] = world.actors as [Actor, Actor];
    a.haul = [entry(a.id, magic()), entry(b.id, rare()), stack(a.id, "salvage", 13)];
    b.banked = {
      ...emptyBanked(),
      salvage: 4,
      reroll: 2,
      add: 1,
      unopened: [rare(), unique()],
    };
    b.banked.stash[2] = { item: rare(20), at: 0, locked: true };
    b.banked.next = 1;
    b.banked.rack = [unique(4)];
    b.paid = 1;
    world.lost = [
      { owner: a.id, item: unique(3) },
      { owner: b.id, item: rare(50) },
    ];
    return world;
  }
  const saved = (world: World): { text: string; state: Record<string, unknown> } => {
    const text = snapshot(world);
    return { text, state: (JSON.parse(text) as { state: Record<string, unknown> }).state };
  };

  it("comes back the same, and goes on the same", () => {
    const world = loaded();
    const back = restore(snapshot(world), field(), PROGRAMS, {});
    expect(back.actors.map((a) => [a.haul, a.banked, a.paid])).toEqual(
      world.actors.map((a) => [a.haul, a.banked, a.paid]),
    );
    expect(back.lost).toEqual(world.lost);
    expect(hashWorld(back)).toBe(hashWorld(world));
    steps(world, 50);
    steps(back, 50);
    expect(hashWorld(back)).toBe(hashWorld(world));
  });

  it("resumes a landing of Deckhand chatters partway to the same hash at lift-off", () => {
    // Five chatters out on the first landing of city seed 8, picking up,
    // carrying and banking. Saved once a bag holds something and banking has
    // begun, restored, and both run to lift-off.
    const world = createCity(8, shippedPrograms(), {});
    step(
      world,
      Array.from({ length: 5 }, (_, i) => ({
        type: "join" as const,
        account: String(i + 1),
        name: `deckhand_${i + 1}`,
        role: "viewer" as const,
      })),
    );
    const lift = liftAt(world.cycle as Cycle);
    let banks = 0;
    while (
      world.tick < lift - 2000 &&
      (banks === 0 || !world.actors.some((a) => a.kind === ADVENTURER && a.haul.length > 0))
    )
      for (const e of step(world)) if (e.type === "bank") banks++;
    expect(banks).toBeGreaterThan(0);
    const back = restore(snapshot(world), null, shippedPrograms(), {});
    expect(hashWorld(back)).toBe(hashWorld(world));
    // What the run after the restore does with the bags, counted on the original.
    const after = { pickup: 0, bank: 0 };
    while (world.tick <= lift)
      for (const e of step(world)) if (e.type === "pickup" || e.type === "bank") after[e.type]++;
    while (back.tick <= lift) step(back);
    expect(after.pickup).toBeGreaterThan(0);
    expect(after.bank).toBeGreaterThan(0);
    expect(back.actors.map((a) => [a.haul, a.banked, a.paid])).toEqual(
      world.actors.map((a) => [a.haul, a.banked, a.paid]),
    );
    expect(back.lost).toEqual(world.lost);
    expect(hashWorld(back)).toBe(hashWorld(world));
  });

  it("hashes the bag, the banked loot, the pay and the lost list", () => {
    const base = hashWorld(loaded());
    const edits: ((w: World) => void)[] = [
      (w) => {
        ((w.actors[0] as Actor).haul[2] as Carried).count = 14;
      },
      (w) => {
        (w.actors[1] as Actor).banked.reroll = 3;
      },
      (w) => {
        (w.actors[1] as Actor).paid = 0;
      },
      (w) => {
        w.lost.pop();
      },
    ];
    for (const edit of edits) {
      const w = loaded();
      edit(w);
      expect(hashWorld(w)).not.toBe(base);
    }
  });

  it("refuses a state whose bag, banked loot, pay or lost list a world could not hold", () => {
    const world = loaded();
    const { state } = saved(world);
    const atlas = atlasOf(field());
    const read = (s: unknown) => readState(s, atlas, world.programs, world.kinds);
    // The state as saved reads back; each change below is all that differs.
    expect(read(structuredClone(state))).not.toBeNull();
    const forge = (change: (s: Record<string, unknown>) => void): unknown => {
      const s = structuredClone(state);
      change(s);
      return s;
    };
    const actor = (s: Record<string, unknown>, i: number) =>
      (s.actors as Record<string, unknown>[])[i] as Record<string, unknown>;
    const bad: ((s: Record<string, unknown>) => void)[] = [
      // A bag of another's magic, an unknown owner, a fifth slot, a count of 0, an item of the wrong rarity.
      (s) => {
        (actor(s, 0).haul as Record<string, unknown>[])[0] = {
          ...(actor(s, 0).haul as Record<string, unknown>[])[0],
          owner: 2,
        };
      },
      (s) => {
        (actor(s, 0).haul as Record<string, unknown>[])[1] = {
          ...(actor(s, 0).haul as Record<string, unknown>[])[1],
          owner: 99,
        };
      },
      (s) => {
        (actor(s, 0).haul as unknown[]).push(
          { kind: "magic", owner: 1, item: magic(), count: 1 },
          { kind: "magic", owner: 1, item: magic(), count: 1 },
        );
      },
      (s) => {
        (actor(s, 0).haul as Record<string, unknown>[])[2] = {
          kind: "salvage",
          owner: 1,
          item: null,
          count: 0,
        };
      },
      (s) => {
        (actor(s, 0).haul as Record<string, unknown>[])[0] = {
          kind: "magic",
          owner: 1,
          item: rare(),
          count: 1,
        };
      },
      (s) => {
        (actor(s, 0).haul as unknown[]).push({ kind: "salvage", owner: 1, item: null, count: 1 });
      },
      (s) => {
        actor(s, 0).haul = "lots";
      },
      // Banked loot below 0, a count that is not one, too many items, a missing field.
      (s) => {
        actor(s, 1).banked = { ...emptyBanked(), salvage: -1 };
      },
      (s) => {
        actor(s, 1).banked = { ...emptyBanked(), salvage: 1.5 };
      },
      (s) => {
        actor(s, 1).banked = {
          ...emptyBanked(),
          unopened: Array.from({ length: 65 }, () => rare()),
        };
      },
      (s) => {
        const { acid: _, ...rest } = emptyBanked();
        actor(s, 1).banked = rest;
      },
      // Pay that is not 0 or 1.
      (s) => {
        actor(s, 1).paid = 2;
      },
      // A lost list out of order, with magic, for nobody, or too long.
      (s) => {
        s.lost = [...(s.lost as unknown[])].reverse();
      },
      (s) => {
        s.lost = [{ owner: 1, item: magic() }];
      },
      (s) => {
        s.lost = [{ owner: 99, item: rare() }];
      },
      (s) => {
        s.lost = Array.from({ length: 13 }, () => ({ owner: 1, item: rare(10) }));
      },
    ];
    for (const [i, change] of bad.entries()) expect([i, read(forge(change))]).toEqual([i, null]);
    // A monster carries and banks nothing.
    const monsters = createWorld(
      field(),
      1,
      { ...PROGRAMS },
      { post: { hp: 5, damage: 0, windup: 5, recovery: 5, reach: 1 } },
    );
    step(monsters, [{ type: "spawn", name: "Post", program: "still", kind: "post", x: 10, y: 4 }]);
    const ms = saved(monsters).state;
    const readM = (s: unknown) => readState(s, atlas, monsters.programs, monsters.kinds);
    expect(readM(structuredClone(ms))).not.toBeNull();
    const post = (s: Record<string, unknown>) =>
      (s.actors as Record<string, unknown>[])[0] as Record<string, unknown>;
    for (const change of [
      (s: Record<string, unknown>) => {
        post(s).haul = [{ kind: "reroll", owner: post(s).id, item: null, count: 1 }];
      },
      (s: Record<string, unknown>) => {
        post(s).banked = { ...emptyBanked(), salvage: 1 };
      },
      (s: Record<string, unknown>) => {
        post(s).banked = { ...emptyBanked(), next: 1 };
      },
      (s: Record<string, unknown>) => {
        post(s).paid = 1;
      },
    ]) {
      const s = structuredClone(ms);
      change(s);
      expect(readM(s)).toBeNull();
    }
    // And a forged snapshot is refused whole.
    const text = JSON.stringify({
      ...JSON.parse(snapshot(world)),
      state: forge(bad[0] as (s: Record<string, unknown>) => void),
    });
    expect(() => restore(text, field(), PROGRAMS, {})).toThrow(SnapshotError);
  });

  it("reads bags and lost lists back, hostile ones refused without a throw", () => {
    expect(readHaul([], 1)).toEqual([]);
    for (const raw of [
      null,
      {},
      [null],
      [{}],
      [[]],
      new Array(1000).fill(0),
      [{ kind: "gold", owner: 1, item: null, count: 1 }],
    ])
      expect(readHaul(raw, 1)).toBeNull();
    expect(readLost([], new Set([1]))).toEqual([]);
    for (const raw of [null, {}, [null], [{ owner: 1 }], [{ owner: 1, item: "rare" }]])
      expect(readLost(raw, new Set([1]))).toBeNull();
  });

  it("refuses a version 20 snapshot, whose citizens carried nothing", () => {
    const data = JSON.parse(snapshot(loaded()));
    data.version = 20;
    expect(() => restore(JSON.stringify(data), field(), PROGRAMS, {})).toThrow(
      "snapshot version 20 is of a city whose citizens carried nothing home",
    );
  });
});
