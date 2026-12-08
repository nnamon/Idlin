// What a kill drops (docs/slice.md, section 3.2, and section 11's row 11):
// the rules walked exactly over every roll, the worked cases to the unit, the
// three counts on a fixed seed, and the rules at work in a world: whose a drop
// is, the ten-levels-under rule, an elite's personal rolls and a newcomer's
// first, the ground's upkeep, and drops through a snapshot and the viewer's
// message, hostile ones refused.

import { describe, expect, it } from "vitest";
import { tileAt } from "./atlas.ts";
import { RAMP_DOWN } from "./cycle.ts";
import {
  DROP_TICKS,
  type Drop,
  dropBonus,
  dropLoot,
  ITEM_KINDS,
  type ItemKind,
  KIND_WEIGHTS,
  kindFor,
  kindWeights,
  MOST_DROPS,
  ownerFor,
  readDrops,
  rollKind,
  salvageOnly,
  TOOL_CHANCE,
  toolChance,
  toolFor,
} from "./drops.ts";
import { putAt } from "./grid.ts";
import type { Rank } from "./hit.ts";
import { baseOf, canWear, rollUnique, UNIQUES } from "./items.ts";
import { DROP_CHANCE, dropChance, dropsFor, PACK_KINDS } from "./laying.ts";
import { parseMap, type TileMap } from "./map.ts";
import { packOf, pocketsAt } from "./packs.ts";
import { createRng, nextInt } from "./rng.ts";
import { SKILLS, XP_TABLE } from "./skills.ts";
import { compileBots } from "./tactics.ts";
import { putMonster, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  aboard,
  addMonster,
  armsOf,
  createCity,
  createWorld,
  hashWorld,
  levelOf,
  rankOf,
  readMessage,
  restore,
  SnapshotError,
  snapshot,
  step,
  viewerMessage,
  type World,
  type WorldEvent,
} from "./world.ts";

const RANKS_THAT_DROP = ["fodder", "pack", "brute"] as const;
const BONUSES = [100, 200, 500, 1_000, 2_000] as const;

/** How many of each kind every roll below the weights' sum gives. */
function walkKinds(weights: readonly number[]): Record<ItemKind, number> {
  const counts = { salvage: 0, magic: 0, rare: 0, unique: 0 };
  const total = weights.reduce((a, b) => a + b, 0);
  for (let roll = 0; roll < total; roll++) counts[kindFor(weights, roll)]++;
  return counts;
}

describe("the drop chance, walked over every roll (3.2)", () => {
  it("drops at 4% for fodder, 15% for pack and 40% for a brute", () => {
    expect(DROP_CHANCE).toEqual({ fodder: 400, pack: 1_500, brute: 4_000 });
    for (const rank of RANKS_THAT_DROP) {
      let drops = 0;
      for (let roll = 0; roll < 10_000; roll++) drops += dropsFor(dropChance(rank, 1, 1), roll);
      expect(drops).toBe(DROP_CHANCE[rank]);
    }
  });

  it("multiplies the chance by the pay and then a high-risk landing, and past 100% drops more than one", () => {
    const cases: [Rank & keyof typeof DROP_CHANCE, number, number, boolean, number][] = [
      ["fodder", 3, 2, false, 600],
      ["pack", 5, 3, true, 3_000],
      ["brute", 5, 2, false, 10_000],
      ["brute", 5, 1, true, 24_000],
      // 400 * 7 / 3 is 933 rounded down, and 20% more is 1,119.
      ["fodder", 7, 3, true, 1_119],
    ];
    for (const [rank, pay, per, risk, chance] of cases) {
      expect(dropChance(rank, pay, per, risk)).toBe(chance);
      let drops = 0;
      const seen = new Set<number>();
      for (let roll = 0; roll < 10_000; roll++) {
        const n = dropsFor(chance, roll);
        seen.add(n);
        drops += n;
      }
      // Every whole 100% is a drop for every roll, and what is left is one more for that many rolls.
      expect(drops).toBe(chance);
      expect(Math.max(...seen)).toBe(Math.ceil(chance / 10_000));
    }
  });
});

describe("the kind, walked over every roll (3.2)", () => {
  it("gives each rank's kill its bonus: 2 for a brute, 1 for the others", () => {
    expect(RANKS_THAT_DROP.map((rank) => dropBonus({ brute: rank === "brute" }))).toEqual([
      100, 100, 200,
    ]);
  });

  it.each(BONUSES)(
    "draws salvage, magic, rare and unique by their weights at a bonus of %i hundredths",
    (bonus) => {
      const counts = walkKinds(kindWeights(bonus));
      expect(counts).toEqual({
        salvage: KIND_WEIGHTS[0] * 100,
        magic: KIND_WEIGHTS[1] * 100,
        rare: KIND_WEIGHTS[2] * bonus,
        unique: KIND_WEIGHTS[3] * bonus,
      });
    },
  );

  it("works a brute to the unit: weights 1,561, 360, 156 and 2 of 2,079", () => {
    const bonus = dropBonus({ brute: true });
    expect(bonus).toBe(200);
    const counts = walkKinds(kindWeights(bonus));
    expect(ITEM_KINDS.map((k) => counts[k] / 100)).toEqual([1_561, 360, 156, 2]);
    const total = counts.salvage + counts.magic + counts.rare + counts.unique;
    expect(total / 100).toBe(2_079);
  });

  it("works the largest case to the unit: 27.84 capped at 20, weights 1,561, 360, 1,560 and 20 of 3,501", () => {
    // A carrier, an elite of the siege, on a Stalked and All fire landing, for "+16% rare and unique drops".
    const steps = [
      dropBonus({ roll: true }),
      dropBonus({ roll: true, horde: true }),
      dropBonus({ roll: true, horde: true, modifiers: [160] }),
      dropBonus({ roll: true, horde: true, modifiers: [160, 150] }),
    ];
    expect(steps).toEqual([500, 1_000, 1_600, 2_000]);
    // Uncapped it would be 2,400 then 2,784; the cap holds it at 20.
    const bonus = dropBonus({ roll: true, horde: true, modifiers: [160, 150], fortune: 16 });
    expect(bonus).toBe(2_000);
    const counts = walkKinds(kindWeights(bonus));
    expect(ITEM_KINDS.map((k) => counts[k] / 100)).toEqual([1_561, 360, 1_560, 20]);
  });

  it("rounds the bonus down after each step, in 3.2's order", () => {
    // 1.4, then a lucky shrine's 1.5: 140, then 210. 1.04 more is 218.4, held as 218.
    expect(dropBonus({ modifiers: [140], shrine: true, fortune: 4 })).toBe(218);
    // 1.45 then 1.45: 145, 210.25 held as 210, then 1.07: 224.7 held as 224.
    expect(dropBonus({ modifiers: [145, 145], fortune: 7 })).toBe(224);
    expect(dropBonus()).toBe(100);
  });

  it("gives each unique for its forced roll", () => {
    const rng = createRng(1);
    const got = UNIQUES.map((_, roll) => rollUnique(rng, 30, roll).unique);
    expect(got).toEqual(UNIQUES.map((u) => u.id));
  });
});

describe("tools (3.2)", () => {
  it("rolls 0.5% for fodder, 2% for pack and 6% for a brute, times the pay", () => {
    expect(TOOL_CHANCE).toEqual({ fodder: 50, pack: 200, brute: 600 });
    expect(toolChance("brute", 5, 2)).toBe(1_500);
    for (const rank of RANKS_THAT_DROP) {
      let tools = 0;
      for (let roll = 0; roll < 10_000; roll++) tools += dropsFor(toolChance(rank, 1, 1), roll);
      expect(tools).toBe(TOOL_CHANCE[rank]);
    }
  });

  it("makes 80 of each 100 tools Rerolls, 17 Adds and 3 Acid", () => {
    const counts = { reroll: 0, add: 0, acid: 0 };
    for (let roll = 0; roll < 100; roll++) counts[toolFor(roll)]++;
    expect(counts).toEqual({ reroll: 80, add: 17, acid: 3 });
  });
});

describe("on a fixed seed (section 11, row 11)", () => {
  it("gives 40,000 drops from 1,000,000 fodder kills, within 784", () => {
    // n = 1,000,000 at p = 4%: the standard deviation is 196, and 4 of them is 784.
    const rng = createRng(600);
    const chance = dropChance("fodder", 1, 1);
    let drops = 0;
    for (let i = 0; i < 1_000_000; i++) drops += dropsFor(chance, nextInt(rng, 10_000));
    expect(Math.abs(drops - 40_000)).toBeLessThanOrEqual(784);
  });

  it("gives 16,839 rares from 100,000 elite rolls, within 473", () => {
    // A roll's bonus is 5: rare is 390 in 2,316, 16.839%; the standard deviation is 118.3, and 4 of them is 473.
    const rng = createRng(601);
    const bonus = dropBonus({ roll: true });
    let rares = 0;
    for (let i = 0; i < 100_000; i++) if (rollKind(rng, bonus) === "rare") rares++;
    expect(Math.abs(rares - 16_839)).toBeLessThanOrEqual(473);
  });
});

describe("whose a drop is, and too far under (3.2)", () => {
  it("draws the owner by the damage each citizen did, walking every roll", () => {
    const sharers: [number, number][] = [
      [3, 30],
      [7, 10],
      [9, 5],
    ];
    const counts = new Map<number, number>();
    for (let roll = 0; roll < 45; roll++) {
      const id = ownerFor(sharers, roll);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    expect([...counts]).toEqual(sharers);
  });

  it("drops salvage only from a laid monster ten or more levels under its owner", () => {
    expect(salvageOnly(true, 5, 14)).toBe(false);
    expect(salvageOnly(true, 5, 15)).toBe(true);
    expect(salvageOnly(true, 5, 40)).toBe(true);
    // A monster of a content kind is laid by nobody, so it always pays.
    expect(salvageOnly(false, 5, 40)).toBe(false);
  });
});

// --- In a world ---

const PROGRAMS = compileBots({
  still: "otherwise -> wait(100)",
  bite: "when threat_distance <= 1 -> attack(threat_x, threat_y)\notherwise -> wait(1)",
  reach: "when threat_distance <= weapon_reach -> attack(threat_x, threat_y)\notherwise -> wait(1)",
});
const KINDS = {
  elite: { hp: 1, damage: 0, windup: 30, recovery: 5, reach: 1, rank: "elite", level: 27 },
  brute: { hp: 1, damage: 0, windup: 30, recovery: 5, reach: 1, rank: "brute", level: 1 },
} as const;

/** An open field, 20 by 9, with the camp in a corner. */
function field(): TileMap {
  const rows = Array.from({ length: 9 }, (_, y) =>
    Array.from({ length: 20 }, (_, x) =>
      x === 0 || y === 0 || x === 19 || y === 8 ? "#" : x === 1 && y === 1 ? "c" : ".",
    ).join(""),
  );
  return parseMap({
    name: "field",
    width: 20,
    height: 9,
    legend: { ".": "grass", "#": "rock", c: "camp" },
    rows,
    places: { camp: { x: 1, y: 1 } },
  });
}

type Weapon = "blade" | "maul" | "spear" | "bow";
interface Spawn {
  readonly x: number;
  readonly y: number;
  readonly weapon?: Weapon;
  readonly program?: string;
}
/** A world on the field with a citizen at each spot, ids from 1 in that order. */
function withCitizens(spots: readonly Spawn[], seed = 1): World {
  const world = createWorld(field(), seed, PROGRAMS, KINDS);
  step(
    world,
    spots.map(({ x, y, weapon = "blade", program = "still" }, i) => ({
      type: "spawn" as const,
      name: `c${i + 1}`,
      program,
      x,
      y,
      weapon,
    })),
  );
  return world;
}
const setArms = (citizen: Actor, arms: number): void => {
  citizen.xp[SKILLS.indexOf("melee")] = XP_TABLE[arms] as number;
};
/** `monster` killed by citizens who did `dealt`; what it drops. It stays in the world, at 0 hitpoints. */
function kill(world: World, monster: Actor, dealt: [number, number][]): WorldEvent[] {
  monster.hp = 0;
  monster.dealt = dealt;
  const events: WorldEvent[] = [];
  dropLoot(world, monster, new Map(world.actors.map((a) => [a.id, a])), events);
  return events;
}
const dropsIn = (events: readonly WorldEvent[]) =>
  events.flatMap((e) => (e.type === "drop" ? [e] : []));
const put = (world: World, kind: string, x: number, y: number): Actor => {
  putMonster(world, kind, { x, y }, "still");
  return world.actors.at(-1) as Actor;
};
/** Takes the dead out, as the world does at the end of a tick. */
const clearDead = (world: World): void => {
  world.actors = world.actors.filter((a) => a.hp > 0);
};
/** A plate with one laid pack of `kind`, at `level` paying pay / per, and its monster. */
function laid(world: World, rank: Rank, level: number, pay: number, per: number): Actor {
  const kind = rank === "brute" ? "brutes" : rank === "elite" ? "elite" : "pack";
  world.plate = {
    packs: [
      {
        id: 1,
        kind: PACK_KINDS.indexOf(kind),
        x: 10,
        y: 4,
        pocket: 0,
        level,
        pay,
        per,
        owner: 0,
        den: -1,
        leader: world.nextActorId,
        target: 0,
        struck: [],
      },
    ],
    dens: [],
    nextPack: 2,
    opened: [],
    kills: 0,
  };
  addMonster(world, rank, level, 1, 10, 4);
  return world.actors.at(-1) as Actor;
}

describe("a kill's drops in the world", () => {
  it("drops nothing from a monster no citizen damaged", () => {
    const world = withCitizens([{ x: 5, y: 4 }]);
    expect(kill(world, put(world, "brute", 6, 4), [])).toEqual([]);
    expect(world.drops).toEqual([]);
  });

  it("gives a laid brute 10 levels under its owner salvage only and no tool, and one 9 under real drops", () => {
    const counts = (arms: number) => {
      const world = withCitizens([{ x: 5, y: 4 }]);
      const ash = world.actors[0] as Actor;
      setArms(ash, arms);
      // Pay 5 / 2 takes a brute's 40% to 100%: one drop a kill, and tools at 15%.
      const brute = laid(world, "brute", 5, 5, 2);
      const kinds = new Map<string, number>();
      for (let i = 0; i < 500; i++)
        for (const d of dropsIn(kill(world, brute, [[ash.id, 10]])))
          kinds.set(d.kind, (kinds.get(d.kind) ?? 0) + 1);
      return { kinds, world };
    };
    const under = counts(15);
    expect([...under.kinds]).toEqual([["salvage", 500]]);
    // The ground holds 400, and the oldest salvage went first.
    expect(under.world.drops).toHaveLength(MOST_DROPS);
    expect(under.world.drops[0]?.id).toBe(101);
    const fair = counts(14);
    const items = ["salvage", "magic", "rare", "unique"].reduce(
      (n, k) => n + (fair.kinds.get(k) ?? 0),
      0,
    );
    expect(items).toBe(500);
    expect(fair.kinds.get("magic")).toBeGreaterThan(0);
    expect(fair.kinds.get("rare")).toBeGreaterThan(0);
    const tools = ["reroll", "add", "acid"].reduce((n, k) => n + (fair.kinds.get(k) ?? 0), 0);
    // 15% of 500 is 75, with a standard deviation of 8; on this seed it lands inside 4 of them.
    expect(Math.abs(tools - 75)).toBeLessThanOrEqual(32);
  });

  it("measures ten levels under from the drop's owner, not from the citizen whose blow killed", () => {
    // Real fights on the first landing of a city at seed 1. The owner, aboard,
    // did nearly all the damage; the striker, beside a laid monster and in its
    // pocket, lands the killing blow. Each monster is ten levels under one of
    // the two and not under the other.
    const kinds = (ownerUnder: boolean): Map<string, number> => {
      const world = createCity(1, { ...shippedPrograms(), ...PROGRAMS }, {});
      while (world.tick < RAMP_DOWN + 10) step(world);
      const hold = world.atlas.places.find((p) => p.name === "hold") as { x: number; y: number };
      const free = (x: number, y: number): boolean =>
        world.atlas.open[tileAt(world.atlas, x, y)] === true &&
        !world.actors.some((a) => a.x === x && a.y === y);
      const nearHold = (ok: (x: number, y: number) => boolean): { x: number; y: number } => {
        let at = { x: 0, y: 0 };
        let best = Number.MAX_SAFE_INTEGER;
        for (let y = world.atlas.top; y < world.atlas.top + world.atlas.height; y++)
          for (let x = world.atlas.left; x < world.atlas.left + world.atlas.width; x++) {
            const d = Math.abs(x - hold.x) + Math.abs(y - hold.y);
            if (d < best && ok(x, y)) {
              at = { x, y };
              best = d;
            }
          }
        return at;
      };
      const deck = nearHold((x, y) => free(x, y) && aboard(world.atlas, x, y));
      // Two tiles apart in a row, as a citizen stands off a monster on a
      // landing, both out on it and the striker in a pocket.
      const spot = nearHold(
        (x, y) =>
          [0, 1, 2].every((dx) => free(x + dx, y) && !aboard(world.atlas, x + dx, y)) &&
          pocketsAt(world, x, y).length > 0,
      );
      step(world, [
        { type: "spawn", name: "owner", program: "still", x: deck.x, y: deck.y },
        { type: "spawn", name: "striker", program: "reach", x: spot.x, y: spot.y },
      ]);
      const owner = world.actors.find((a) => a.name === "owner") as Actor;
      const striker = world.actors.find((a) => a.name === "striker") as Actor;
      const pocket = pocketsAt(world, spot.x, spot.y)[0] as number;
      const got = new Map<string, number>();
      let kills = 0;
      for (let k = 0; k < 30; k++) {
        const monster = world.actors.find(
          (a) => a.pack > 0 && a.hp > 0 && rankOf(world, a) !== "elite",
        );
        if (!monster) break;
        // Its pack is moved to the striker's pocket, and paid well enough to
        // drop on every kill. It is held where it is put.
        Object.assign(packOf(world, monster) as object, { pocket, pay: 40, per: 1 });
        putAt(world, monster, spot.x + 2, spot.y);
        monster.path = [];
        monster.moveTicksLeft = 0;
        monster.wait = 60;
        if (striker.x !== spot.x || striker.y !== spot.y) putAt(world, striker, spot.x, spot.y);
        monster.hp = 1;
        monster.dealt = [[owner.id, 500]];
        const level = levelOf(world, monster);
        setArms(owner, ownerUnder ? level + 10 : 1);
        setArms(striker, ownerUnder ? 1 : level + 10);
        owner.hp = 100_000;
        striker.hp = 100_000;
        for (let i = 0; i < 60 && monster.hp > 0; i++)
          for (const d of dropsIn(step(world)))
            if (d.monster === monster.id) {
              const key = d.actor === owner.id ? d.kind : `striker's ${d.kind}`;
              got.set(key, (got.get(key) ?? 0) + 1);
            }
        if (monster.hp <= 0) kills++;
      }
      expect(kills).toBe(30);
      return got;
    };
    const ITEMS_AND_TOOLS = ["magic", "rare", "unique", "reroll", "add", "acid"];
    // Owned by Arms 1, struck down ten levels over: real drops.
    const fair = kinds(false);
    const owned = ["salvage", ...ITEMS_AND_TOOLS].reduce((n, k) => n + (fair.get(k) ?? 0), 0);
    expect(owned).toBeGreaterThanOrEqual(30);
    expect(ITEMS_AND_TOOLS.reduce((n, k) => n + (fair.get(k) ?? 0), 0)).toBeGreaterThan(0);
    // Owned ten levels over, struck down by Arms 1: salvage only, and no tool.
    const under = kinds(true);
    expect(under.get("salvage") ?? 0).toBeGreaterThanOrEqual(30);
    for (const k of ITEMS_AND_TOOLS) expect(under.get(k)).toBeUndefined();
  });

  it("puts a drop at the monster's tile, for the citizen that damaged it, with its item rolled", () => {
    const world = withCitizens([
      { x: 5, y: 4 },
      { x: 7, y: 4 },
    ]);
    const brute = laid(world, "brute", 30, 5, 2);
    const owners = new Map<number, number>();
    for (let i = 0; i < 400; i++) {
      for (const d of dropsIn(kill(world, brute, [[2, 7]]))) {
        expect([d.x, d.y]).toEqual([10, 4]);
        owners.set(d.actor, (owners.get(d.actor) ?? 0) + 1);
      }
    }
    expect([...owners.keys()]).toEqual([2]);
    for (const drop of world.drops) {
      expect(drop.owner).toBe(2);
      if (drop.kind === "magic" || drop.kind === "rare" || drop.kind === "unique") {
        expect(drop.item?.rarity).toBe(drop.kind);
        expect(drop.item?.level).toBe(30);
      } else expect(drop.item).toBeNull();
    }
  });
});

describe("an elite's personal rolls (3.2)", () => {
  it("gives a newcomer's first den a rare weapon of its family it can wear, at its feet", () => {
    for (const weapon of ["blade", "maul", "spear", "bow"] as const) {
      const world = withCitizens([{ x: 5, y: 4, weapon, program: "bite" }]);
      const ash = world.actors[0] as Actor;
      put(world, "elite", 6, 4);
      // A real fight: Ash, Arms 1, strikes the level-27 elite down.
      const events: WorldEvent[] = [];
      for (let i = 0; i < 40 && world.actors.length > 1; i++) events.push(...step(world));
      expect(world.actors).toHaveLength(1);
      const drops = dropsIn(events);
      const first = world.drops.find((d) => d.id === drops[0]?.drop) as Drop;
      expect(first.kind).toBe("rare");
      expect(first.owner).toBe(ash.id);
      expect([first.x, first.y]).toEqual([ash.x, ash.y]);
      const base = baseOf(first.item?.base ?? "");
      expect(base?.family).toBe(weapon);
      // Never more than twice its Arms, so it can wear it: Arms 1, item level 2.
      expect(first.item?.level).toBe(2);
      expect(canWear(armsOf(ash), first.item as { level: number })).toBe(true);
      expect(first.item?.lines.length).toBeGreaterThanOrEqual(3);
      expect(ash.rolls).toBe(1);
    }
  });

  it("gives a citizen's later rolls by the weights, with the bonus of 5, at the elite's level", () => {
    const world = withCitizens([{ x: 5, y: 4 }]);
    const ash = world.actors[0] as Actor;
    setArms(ash, 30);
    const elite = put(world, "elite", 6, 4);
    const first = dropsIn(kill(world, elite, [[ash.id, 1]]));
    expect(first[0]?.kind).toBe("rare");
    const kinds = new Map<string, number>();
    for (let i = 0; i < 2_000; i++)
      for (const d of dropsIn(kill(world, elite, [[ash.id, 1]])))
        kinds.set(d.kind, (kinds.get(d.kind) ?? 0) + 1);
    expect(ash.rolls).toBe(2_001);
    // 2,000 rolls at 16.84% rare is 337, with a standard deviation of 16.7.
    expect(Math.abs((kinds.get("rare") ?? 0) - 337)).toBeLessThanOrEqual(67);
    expect(kinds.get("salvage")).toBeGreaterThan(1_000);
    const tools = ["reroll", "add", "acid"].reduce((n, k) => n + (kinds.get(k) ?? 0), 0);
    // A 20% tool on each roll: 400, with a standard deviation of 17.9.
    expect(Math.abs(tools - 400)).toBeLessThanOrEqual(72);
    for (const d of world.drops) if (d.item) expect(d.item.level).toBe(27);
  });

  it("gives no roll to a citizen mending after a down, and keeps its first for the next elite", () => {
    const world = withCitizens([
      { x: 5, y: 4 },
      { x: 7, y: 4 },
    ]);
    const [ash, bo] = world.actors as [Actor, Actor];
    // Bo lies mending: waiting out a down, with no rule in charge and no fault.
    bo.wait = 100;
    bo.rule = -1;
    bo.fault = 0;
    const first = dropsIn(kill(world, put(world, "elite", 6, 4), [[ash.id, 1]]));
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((d) => d.actor === ash.id)).toBe(true);
    expect(bo.rolls).toBe(0);
    clearDead(world);
    // Up again: the next elite gives it the first roll it never spent.
    bo.wait = 0;
    bo.rule = 0;
    const second = dropsIn(kill(world, put(world, "elite", 6, 4), [[ash.id, 1]]));
    const its = second.filter((d) => d.actor === bo.id);
    expect(its[0]?.kind).toBe("rare");
    expect(bo.rolls).toBe(1);
  });

  it("always pays, however far under the citizen the elite is", () => {
    const world = withCitizens([{ x: 9, y: 4 }]);
    const ash = world.actors[0] as Actor;
    setArms(ash, 60);
    const elite = laid(world, "elite", 5, 1, 1);
    const drops = dropsIn(kill(world, elite, [[ash.id, 1]]));
    expect(drops[0]?.kind).toBe("rare");
  });

  it("gives a roll to each citizen within 9 tiles, whether it struck or not, and none farther", () => {
    const world = withCitizens([
      { x: 5, y: 4 },
      { x: 15, y: 7 },
      { x: 16, y: 4 },
    ]);
    const elite = put(world, "elite", 6, 4);
    const owners = dropsIn(kill(world, elite, [[1, 1]]))
      .filter((d) => d.kind === "rare")
      .map((d) => d.actor);
    expect(owners).toEqual([1, 2]);
  });

  it("gives 20 rolls at most, to those who never had one first", () => {
    const spots = Array.from({ length: 30 }, (_, i) => ({
      x: 3 + (i % 10),
      y: 2 + Math.floor(i / 10),
    }));
    const world = withCitizens(spots);
    const citizens = world.actors.slice();
    // Ten newcomers: ids 21 to 30. The rest have had a roll before.
    for (const c of citizens) if (c.id <= 20) c.rolls = 1;
    const elite = put(world, "elite", 7, 3);
    const owners = new Set(dropsIn(kill(world, elite, [[1, 1]])).map((d) => d.actor));
    expect(owners.size).toBe(20);
    for (let id = 21; id <= 30; id++) expect(owners.has(id)).toBe(true);
    // With twenty newcomers among 30, those twenty get the rolls.
    const again = withCitizens(spots, 2);
    for (const c of again.actors) if (c.id <= 10) c.rolls = 1;
    const second = put(again, "elite", 7, 3);
    const got = [...new Set(dropsIn(kill(again, second, [[1, 1]])).map((d) => d.actor))].sort(
      (a, b) => a - b,
    );
    expect(got).toEqual(Array.from({ length: 20 }, (_, i) => 11 + i));
  });
});

describe("the ground (3.4)", () => {
  it("lets salvage and magic go after 90 seconds, and keeps the rest", () => {
    const world = withCitizens([{ x: 5, y: 4 }]);
    const kinds = ["salvage", "magic", "reroll", "add", "acid"] as const;
    for (const kind of kinds)
      world.drops.push({
        id: world.nextDrop++,
        x: 6,
        y: 4,
        tick: world.tick,
        owner: 1,
        kind,
        item: null,
      });
    for (let i = 0; i < DROP_TICKS - 1; i++) step(world);
    expect(world.drops).toHaveLength(5);
    step(world);
    expect(world.drops.map((d) => d.kind)).toEqual(["reroll", "add", "acid"]);
  });
});

describe("drops through a snapshot and the viewer's message", () => {
  /** A world with drops of every kind an elite's rolls give on the ground. */
  function looted(): World {
    const world = withCitizens([
      { x: 5, y: 4 },
      { x: 6, y: 5, weapon: "bow" },
    ]);
    setArms(world.actors[0] as Actor, 40);
    const elite = put(world, "elite", 6, 4);
    for (let i = 0; i < 60; i++) kill(world, elite, [[1, 1]]);
    clearDead(world);
    return world;
  }

  it("comes back the same from a snapshot, and goes on the same", () => {
    const world = looted();
    expect(new Set(world.drops.map((d) => d.kind)).size).toBeGreaterThanOrEqual(4);
    const back = restore(snapshot(world), field(), PROGRAMS, KINDS);
    expect(back.drops).toEqual(world.drops);
    expect(back.nextDrop).toBe(world.nextDrop);
    expect(back.loot).toEqual(world.loot);
    expect(back.actors.map((a) => a.rolls)).toEqual([60, 60]);
    expect(hashWorld(back)).toBe(hashWorld(world));
    // Both draw the same drops from here.
    const a = put(world, "elite", 7, 4);
    const b = put(back, "elite", 7, 4);
    expect(kill(back, b, [[1, 1]])).toEqual(kill(world, a, [[1, 1]]));
    expect(back.drops).toEqual(world.drops);
  });

  it("hashes every drop, the loot generator and each citizen's rolls", () => {
    const world = looted();
    const before = hashWorld(world);
    const drop = world.drops[0] as Drop;
    world.drops[0] = { ...drop, owner: drop.owner === 1 ? 2 : 1 };
    expect(hashWorld(world)).not.toBe(before);
    world.drops[0] = drop;
    world.loot.d++;
    expect(hashWorld(world)).not.toBe(before);
    world.loot.d--;
    (world.actors[1] as Actor).rolls++;
    expect(hashWorld(world)).not.toBe(before);
  });

  it("is in the viewer's message", () => {
    const world = looted();
    const { world: seen } = readMessage(viewerMessage(world, []), field(), PROGRAMS, KINDS);
    expect(seen.drops).toEqual(world.drops);
  });

  it("refuses a snapshot whose drops were tampered with", () => {
    const world = looted();
    const text = snapshot(world);
    const saved = JSON.parse(text);
    saved.state.drops[0].kind = "unique";
    expect(() => restore(JSON.stringify(saved), field(), PROGRAMS, KINDS)).toThrow(SnapshotError);
  });

  it("refuses a version 18 snapshot, from before kills dropped anything", () => {
    const saved = JSON.parse(snapshot(looted()));
    saved.version = 18;
    expect(() => restore(JSON.stringify(saved), field(), PROGRAMS, KINDS)).toThrow(
      /before kills dropped anything/,
    );
  });
});

describe("reading drops back, hostile ones included", () => {
  const LOOT = { a: 1, b: 2, c: 3, d: 4 };
  const citizens = new Set([1, 2]);
  const open = (x: number, y: number): boolean => x >= 1 && x <= 18 && y >= 1 && y <= 7;
  const rare = {
    base: "long_blade",
    level: 31,
    rarity: "rare",
    unique: "",
    lines: [
      { line: "physical", tier: 4, value: 10 },
      { line: "fire", tier: 4, value: 12 },
      { line: "damage", tier: 5, value: 14 },
    ],
  };
  const good = [
    { id: 1, x: 3, y: 3, tick: 200, owner: 1, kind: "salvage", item: null },
    { id: 4, x: 4, y: 3, tick: 950, owner: 2, kind: "rare", item: rare },
    { id: 5, x: 4, y: 3, tick: 990, owner: 2, kind: "acid", item: null },
  ];
  const read = (drops: unknown, nextDrop: unknown = 6, loot: unknown = LOOT, tick = 1_000) =>
    readDrops(drops, nextDrop, loot, tick, citizens, open);
  const one = (change: Record<string, unknown>): unknown[] => [{ ...good[1], ...change }];

  it("reads good drops", () => {
    expect(read(good)?.drops).toEqual(good);
    expect(read([])?.drops).toEqual([]);
  });

  it.each([
    ["not a list", { 0: good[0] }],
    ["an entry that is not an object", [7]],
    ["ids that do not rise", [good[1], good[0]]],
    ["an id at nextDrop", one({ id: 6 })],
    ["an id under 1", one({ id: 0 })],
    ["a tile off the ground", one({ x: 0 })],
    ["a tile that is not whole", one({ x: 3.5 })],
    ["a tick after the world's", one({ tick: 1_001 })],
    ["a negative tick", one({ tick: -1 })],
    ["an owner who is not a citizen", one({ owner: 3 })],
    ["an unknown kind", one({ kind: "gold" })],
    ["salvage holding an item", [{ ...good[0], item: rare }]],
    ["a tool holding an item", [{ ...good[2], item: rare }]],
    ["a rare holding nothing", one({ item: null })],
    ["a rare holding a magic item", one({ item: { ...rare, rarity: "magic" } })],
    ["a magic drop holding a rare item", one({ kind: "magic" })],
    ["a bad item", one({ item: { ...rare, level: 5 } })],
    ["salvage 90 seconds old", [{ ...good[0], tick: 1_000 - DROP_TICKS }]],
    ["an item as a string", one({ item: JSON.stringify(rare) })],
  ])("refuses %s", (_what, drops) => {
    expect(read(drops)).toBeNull();
  });

  it("refuses a bad nextDrop or loot generator", () => {
    expect(read(good, 0)).toBeNull();
    expect(read(good, "6")).toBeNull();
    expect(read(good, 6, null)).toBeNull();
    expect(read(good, 6, { ...LOOT, d: 2 ** 40 })).toBeNull();
    expect(read(good, 6, { a: 1, b: 2, c: 3 })).toBeNull();
  });

  it("refuses more than 400 drops while salvage or magic is left, and allows them otherwise", () => {
    const tools = Array.from({ length: 401 }, (_, i) => ({ ...good[2], id: i + 1 }));
    expect(read(tools, 402)?.drops).toHaveLength(401);
    expect(read([...tools.slice(1), { ...good[0], id: 402 }], 403)).toBeNull();
  });

  it("refuses an absurdly long list without reading it", () => {
    const huge = new Array(1_000_000);
    expect(read(huge)).toBeNull();
  });
});
