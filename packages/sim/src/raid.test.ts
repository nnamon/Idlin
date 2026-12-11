import { describe, expect, it } from "vitest";
import { adopt } from "./adopt.ts";
import { walkable } from "./atlas.ts";
import { attackAt } from "./brain.ts";
import { RAID_OVER } from "./cycle.ts";
import { postsOf } from "./deck.ts";
import { putAt, setPath } from "./grid.ts";
import { keptItems } from "./haul.ts";
import { itemName } from "./items.ts";
import { BOARDING, CUT_TICKS, raidCrews, raidTarget } from "./raid.ts";
import { compileBots } from "./tactics.ts";
import { crewCity, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  createCity,
  hashWorld,
  homeOf,
  readMessage,
  restore,
  snapshot,
  step,
  tickMessage,
  viewerMessage,
  type World,
} from "./world.ts";

const idle = compileBots({ deckhand: 'bot "Idle"\notherwise -> idle' });
const to = (world: World, tick: number): number => {
  let peak = world.actors.length;
  while (world.tick < tick) {
    step(world);
    peak = Math.max(peak, world.actors.length);
  }
  return peak;
};

function passive(awake: number, crew = 0, city: 1 | 2 = 1, seed = 1): World {
  const world = crewCity({
    seed,
    city,
    size: "small",
    level: 1,
    tiers: [
      [99, crew],
      [1, awake - crew],
    ],
    programs: idle,
  });
  to(world, 4);
  return world;
}

function seatGunners(world: World, city: 1 | 2): void {
  const { duties, seats } = postsOf(city);
  const guns = duties.filter((i) => seats[i]?.name.endsWith("_gun"));
  for (const [i, post] of guns.entries()) {
    const actor = world.actors[i] as Actor;
    const seat = seats[post];
    if (!seat) throw new Error("expected a gun seat");
    putAt(world, actor, seat.x, seat.y);
    actor.post = post;
  }
}

function checkCutDeadline(world: World, lines: number, roster: string): number {
  while (world.tick < 1200 && world.raid?.end !== 1) {
    step(world);
    if (raidCrews(world).some((crew) => crew.length !== 2)) {
      throw new Error(`${roster}: gun crew changed at tick ${world.tick}`);
    }
  }
  expect(
    world.raid?.lines.map((line) => line.cut),
    roster,
  ).toEqual(Array(lines).fill(CUT_TICKS));
  expect(world.raid?.end, roster).toBe(1);
  expect(
    world.raid?.credit.reduce((n, c) => n + c.cuts, 0),
    roster,
  ).toBe(2 * lines);
  return world.tick;
}

describe("saving through a raid", () => {
  const programs = { ...shippedPrograms(), ...idle };
  const TICKS = {
    uncrewed: [600, 1170, 1190, 1199, 1200, 1700, 1740, 1799, 1800, 1801],
    crewed: [1170, 1185, 1800],
  };
  // Pinned so that a change to how a raid runs shows up here. Re-pin only for
  // a change to the raid, the deck or the fights that is meant. The hashes at
  // 1800 and later hold the landing laid at legs-plant, and move with it, as
  // they did for the land's edge (#891) and the shield raised there (#608).
  const PINNED = {
    uncrewed: [
      "8cdd27c184644eb0",
      "e26b6e7e96938dc7",
      "dbeeea1926810280",
      "f8d2229f04b9c7be",
      "dc2ebeda407f0b27",
      "122d1c8ddf389014",
      "036904e1b07a47c8",
      "7c099b800e01ea1d",
      "04a8f5bcd515ec35",
      "99d5519baaa16022",
    ],
    crewed: ["451fd2e3b9c485d2", "5894447f84887486", "19ff1f96014ee7c7"],
  };
  function raided(crewed: boolean): World {
    const world = passive(15, crewed ? 4 : 0);
    if (crewed) {
      seatGunners(world, 1);
      for (const actor of world.actors.slice(4)) putAt(world, actor, 6, 5);
    }
    return world;
  }

  it.each([false, true])("runs the same raid every time (crewed: %s)", (crewed) => {
    const world = raided(crewed);
    const key = crewed ? "crewed" : "uncrewed";
    const hashes = TICKS[key].map((tick) => {
      to(world, tick);
      return hashWorld(world);
    });
    expect(hashes).toEqual(PINNED[key]);
  });

  it.each([false, true])(
    "resumes a raid saved at any of its ticks to the same end (crewed: %s)",
    (crewed) => {
      const key = crewed ? "crewed" : "uncrewed";
      const end = crewed ? 1800 : 1801;
      const straight = raided(crewed);
      to(straight, end);
      const world = raided(crewed);
      const extra = compileBots({ extra: 'bot "Extra"\notherwise -> idle' });
      for (const tick of TICKS[key].filter((t) => t < end)) {
        to(world, tick);
        const saved = snapshot(world);
        const resumed = restore(saved, null, programs);
        expect(hashWorld(resumed), `at tick ${tick}`).toBe(hashWorld(world));
        to(resumed, end);
        expect(hashWorld(resumed), `from tick ${tick}`).toBe(hashWorld(straight));
        const { world: adopted, changes } = adopt(saved, null, { ...programs, ...extra });
        expect(changes).toContain("the programs have changed");
        to(adopted, end);
        expect(adopted.raid?.end, `adopted at tick ${tick}`).toBe(straight.raid?.end);
      }
    },
  );
});

describe("raiders on the deck", () => {
  it("passes an empty city and casts off at 2:50 if nobody stops it", () => {
    const empty = createCity(1, shippedPrograms(), {});
    to(empty, RAID_OVER);
    expect(empty.raid).toBeNull();

    const world = passive(15);
    to(world, RAID_OVER - 1);
    expect(world.raid?.end).toBe(0);
    expect(world.raid?.boarders.length).toBeGreaterThan(0);
    expect(step(world)).toContainEqual(
      expect.objectContaining({ type: "raidEnd", tick: RAID_OVER }),
    );
    expect(world.raid?.end).toBe(3);
    expect(world.raid?.endedAt).toBe(RAID_OVER);
    expect(world.raid?.departed.length).toBeGreaterThan(0);
    expect(world.actors.every((a) => a.kind === ADVENTURER)).toBe(true);
  });

  const long = process.env.IDLIN_LONG === "1";
  const rosters = long
    ? Array.from({ length: 147 }, (_, i) => i + 4)
    : [4, 15, 40, 41, 60, 98, 150];
  it.each([1, 2] as const)(
    "on city %i, cuts all lines by 2:00 with both guns crewed and no hatch held",
    (city) => {
      let latestCastOff = 0;
      let linesCut = 0;
      for (const awake of rosters) {
        const world = passive(awake, 4, city);
        seatGunners(world, city);
        for (const actor of world.actors.slice(4)) putAt(world, actor, 6, city === 1 ? 5 : 0);
        const lines = Math.max(3, Math.ceil(awake / 20));
        const tick = checkCutDeadline(world, lines, `city ${city}, ${awake} awake`);
        if (awake === 15) {
          const raid = world.raid;
          expect(raid?.lines.some((line) => line.cutAt > 0 && line.riders.length > 0)).toBe(true);
          expect(restore(snapshot(world), null, world.programs).raid).toEqual(raid);
        }
        latestCastOff = Math.max(latestCastOff, tick);
        linesCut += lines;
      }
      if (long) {
        console.log(
          `City ${city}: ${linesCut} lines fully cut by 2:00 across ${rosters.length} rosters. Latest cast-off: tick ${latestCastOff}.`,
        );
      }
    },
    120_000,
  );

  it.each([
    [1, 1],
    [1, 7],
    [1, 19],
    [2, 1],
    [2, 7],
    [2, 19],
  ] as const)(
    "on city %i, cuts all lines by 2:00 with 15 awake left where they joined (seed %i)",
    (city, seed) => {
      const world = passive(15, 4, city, seed);
      seatGunners(world, city);
      checkCutDeadline(world, 3, `city ${city}, seed ${seed}`);
    },
  );

  it.each([
    ["standing on their flag", 0, "flag", [0, 1, 1]],
    ["a tile from their flag", 1, "flag", [1, 0, 1]],
    ["standing on their assigned seat", 0, "seat", [0, 1, 1]],
    ["standing on their assigned seat beside it", 1, "seat", [0, 1, 1]],
    ["standing there without a post", 0, "none", [1, 0, 1]],
  ] as const)("starts cutting with a citizen at the aft hatch %s", (_, offset, order, cuts) => {
    const world = passive(5, 4);
    const defender = world.actors[4] as Actor;
    to(world, BOARDING - 1);
    const aft = world.raid?.lines[0];
    if (!aft) throw new Error("expected an aft hatch");
    seatGunners(world, 1);
    putAt(world, defender, aft.x + offset, aft.y);
    if (order === "seat") {
      defender.post = postsOf(1).seats.findIndex(
        (seat) => seat.x === defender.x && seat.y === defender.y,
      );
    }
    step(
      world,
      order === "flag" ? [{ type: "go", account: defender.account, words: "aft hatch" }] : [],
    );
    expect(world.raid?.lines.map((line) => line.cut)).toEqual(cuts);
  });

  it.each(["winds up a blow", "has wounded a boarder"] as const)(
    "cuts the waist line first when a citizen at the aft hatch %s",
    (fighting) => {
      const world = passive(5, 4);
      const defender = world.actors[4] as Actor;
      to(world, BOARDING);
      const target = world.actors.find((actor) => actor.kind !== ADVENTURER);
      if (!target) throw new Error("expected a boarder at the aft hatch");
      seatGunners(world, 1);
      putAt(world, defender, target.x + 1, target.y);
      if (fighting === "winds up a blow") {
        expect(attackAt(world, defender, target.x, target.y, [])).toBe(true);
      } else {
        target.hp--;
        target.dealt = [[defender.id, 1]];
      }
      step(world);
      expect(world.raid?.lines.map((line) => line.cut)).toEqual([0, 1, 1]);
    },
  );

  it.each([false, true])(
    "holds the aft hatch through a bow shot (cut already started: %s)",
    (alreadyCutting) => {
      const world = passive(5, 4);
      const archer = world.actors[4] as Actor;
      to(world, BOARDING - 1);
      const raid = world.raid;
      const aft = raid?.lines[0];
      if (!raid || !aft) throw new Error("expected an aft hatch");
      putAt(world, archer, aft.x + 4, aft.y);
      archer.post = -1;
      Object.assign(archer, { weapon: "bow" });
      if (alreadyCutting) seatGunners(world, 1);
      step(world);
      const target = world.actors.find(
        (actor) => actor.kind !== ADVENTURER && actor.x === aft.x && actor.y === aft.y,
      );
      if (!target) throw new Error("expected a boarder at the aft hatch");
      world.actors = world.actors.filter((actor) => actor.kind === ADVENTURER || actor === target);
      raid.boarders = raid.boarders.filter((boarder) => boarder.id === target.id);
      setPath(world, target, []);
      target.wait = 10;
      const cut = alreadyCutting ? 1 : 0;
      expect(aft.cut).toBe(cut);
      expect(attackAt(world, archer, target.x, target.y, [])).toBe(true);

      to(world, BOARDING + 4);
      expect(aft.cut).toBe(cut);
      if (!alreadyCutting) seatGunners(world, 1);
      step(world);
      expect(archer).toMatchObject({ windup: 0, recover: 0 });
      expect(target.dealt).toEqual([]);
      expect(world.arrows).toEqual([
        expect.objectContaining({ by: archer.id, x: aft.x + 2, y: aft.y }),
      ]);
      expect(target).toMatchObject({ x: aft.x, y: aft.y });
      expect(aft.cut).toBe(cut);

      step(world);
      expect(step(world)).toContainEqual(
        expect.objectContaining({ type: "hit", actor: archer.id, target: target.id }),
      );
      expect(aft.cut).toBe(cut);
      if (alreadyCutting) {
        putAt(world, archer, 6, 5);
        step(world);
        expect(aft.cut).toBe(cut + 1);
      }
    },
  );

  it("takes no crates when only a citizen's purse contains salvage", () => {
    const world = passive(15);
    const owner = world.actors[0] as Actor;
    owner.banked.salvage = 40;
    to(world, RAID_OVER);
    expect(world.raid?.stolen).toBe(0);
    expect(owner.banked.salvage).toBe(40);
  });

  it.each([
    ["beside the door", 1, false, false],
    ["in the door with a citizen", 0, true, false],
    ["in the door alone", 0, false, true],
  ] as const)("takes a crate only alone in the hold door: a boarder %s", (_, off, guard, takes) => {
    const world = crewCity({
      seed: 1,
      city: 2,
      size: "small",
      level: 1,
      tiers: [[1, 1]],
      programs: idle,
    });
    to(world, BOARDING);
    const citizen = world.actors[0] as Actor;
    const target = world.actors.find((a) => a.kind !== ADVENTURER) as Actor;
    const raid = world.raid;
    if (!raid) throw new Error("expected a live raid");
    world.actors = [citizen, target];
    raid.boarders = raid.boarders.filter((boarder) => boarder.id === target.id);
    raid.lines.forEach((line, i) => {
      line.sent = i === 0 ? 2 : 1;
    });
    world.holdSalvage = 10;
    const hold = homeOf(world);
    const beside = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => ({ x: hold.x + (dx as number), y: hold.y + (dy as number) }))
      .find((p) => walkable(world.atlas, p.x, p.y));
    if (!beside) throw new Error("expected a tile beside the hold door");
    const at = off === 0 ? hold : beside;
    putAt(world, target, at.x, at.y);
    // The citizen stands in the door or across the deck from it.
    const away = raid.lines.reduce((far, line) =>
      Math.abs(line.x - hold.x) + Math.abs(line.y - hold.y) >
      Math.abs(far.x - hold.x) + Math.abs(far.y - hold.y)
        ? line
        : far,
    );
    putAt(world, citizen, guard ? hold.x : away.x, guard ? hold.y : away.y);
    Object.assign(target, { wait: 30, path: [], moveTicksLeft: 0, windup: 0, recover: 0 });
    step(world);
    expect(raid.boarders[0]?.crate).toBe(takes);
  });

  it.each(["spear", "bow"] as const)(
    "steps off a boarder's tile and lands a hit with a %s",
    (weapon) => {
      const world = crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 1]] });
      to(world, BOARDING);
      const citizen = world.actors[0] as Actor;
      const target = world.actors.find((a) => a.kind !== ADVENTURER) as Actor;
      // The boarder's own tile at its line, which it keeps to.
      const { x, y } = target;
      const raid = world.raid;
      if (!raid) throw new Error("expected a live raid");
      world.actors = [citizen, target];
      raid.boarders = raid.boarders.filter((boarder) => boarder.id === target.id);
      raid.lines.forEach((line, i) => {
        line.sent = i === 0 ? 2 : 1;
      });
      putAt(world, citizen, x, y);
      putAt(world, target, x, y);
      Object.assign(citizen, {
        weapon,
        post: -1,
        wait: 0,
        path: [],
        moveTicksLeft: 0,
        windup: 0,
        recover: 0,
      });
      // Keep the target still to isolate the walk out of the shared tile.
      target.wait = 30;
      expect(step(world)).toContainEqual(
        expect.objectContaining({ type: "decide", actor: citizen.id, action: "step_to" }),
      );
      const events = Array.from({ length: 29 }, () => step(world)).flat();
      expect(events).toContainEqual(
        expect.objectContaining({ type: "hit", actor: citizen.id, target: target.id }),
      );
    },
  );

  it("sends the name of each directly banked raid rare to the viewer", () => {
    const world = crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 150]] });
    to(world, BOARDING - 1);
    let found = 0;
    while (world.tick < RAID_OVER) {
      const events = step(world);
      const rares = events
        .filter((event) => event.type === "drop")
        .filter((drop) => drop.kind === "rare");
      if (rares.length === 0) continue;
      const { falls } = readMessage(tickMessage(world, events), null, world.programs);
      for (const rare of rares) {
        const owner = world.actors.find((a) => a.id === rare.actor) as Actor;
        const items = [...keptItems(owner.banked), ...Object.values(owner.equipped)];
        expect(world.drops.some((drop) => drop.id === rare.drop)).toBe(false);
        const fall = falls.find((each) => each.drop === rare.drop);
        expect(fall?.name).toBeTruthy();
        expect(items.flatMap((item) => (item ? [itemName(item)] : []))).toContain(fall?.name);
        found++;
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it("loses five salvage per escaped crate with nobody on posts", () => {
    const world = passive(15);
    const owner = world.actors[0] as Actor;
    owner.banked.salvage = 39;
    owner.haul = [{ kind: "salvage", owner: owner.id, count: 11, item: null }];
    step(world);
    expect(owner.banked.salvage).toBe(40);
    expect(world.holdSalvage).toBe(10);
    to(world, RAID_OVER);
    expect(world.actors.every((a) => a.post < 0)).toBe(true);
    expect(world.raid?.stolen).toBeGreaterThan(0);
    expect(world.raid?.stolen).toBe(10 - world.holdSalvage);
    expect(world.holdSalvage % 5).toBe(0);
    expect(owner.banked.salvage).toBe(40);
  });

  it("limits the live actors and carries the raid and its crews in the viewer message", () => {
    const world = crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 150]] });
    const peak = to(world, 1220);
    expect(peak).toBeGreaterThan(150);
    expect(Math.max(peak, to(world, 1240), to(world, RAID_OVER))).toBeLessThanOrEqual(600);

    const live = crewCity({ seed: 1, city: 2, size: "small", level: 1, tiers: [[1, 15]] });
    to(live, BOARDING);
    const { world: seen, raidCrews: crew } = readMessage(
      viewerMessage(live, []),
      null,
      live.programs,
    );
    expect(seen.raid).toEqual(live.raid);
    expect(crew).toEqual(raidCrews(live));
    expect(crew?.flat().length).toBeGreaterThan(0);
    expect(raidTarget(live, live.actors[0] as Actor)).toBeDefined();
  });

  it("repeats and resumes a raid to the same hash", () => {
    const setup = (): World => {
      const world = crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 15]] });
      world.holdSalvage = 10;
      return world;
    };
    const world = setup();
    const again = setup();
    to(world, BOARDING);
    expect(world.raid?.boarders.length).toBeGreaterThan(0);
    expect(world.raid?.lines.some((line) => line.cut > 0 && line.cut < CUT_TICKS)).toBe(true);
    expect(world.holdSalvage).toBeGreaterThan(0);
    const saved = restore(snapshot(world), null, world.programs);
    to(world, RAID_OVER);
    to(again, RAID_OVER);
    to(saved, RAID_OVER);
    expect(hashWorld(saved)).toBe(hashWorld(world));
    expect(hashWorld(again)).toBe(hashWorld(world));
  });

  it("restores working lines", () => {
    const world = passive(6, 4);
    seatGunners(world, 1);
    to(world, BOARDING);
    const loaded = restore(snapshot(world), null, world.programs);
    expect(loaded.raid?.cuttingLines).toEqual([0, 2]);
    step(loaded);
    step(world);
    expect(loaded.raid?.cuttingLines).toEqual(world.raid?.cuttingLines);
    expect(hashWorld(loaded)).toBe(hashWorld(world));
  });

  it("admits riders only during the boarding window", () => {
    const world = passive(15);
    to(world, BOARDING - 1);
    expect(world.raid?.lines.every((line) => line.riders.length === 0)).toBe(true);
    step(world);
    expect(world.raid?.lines.every((line) => line.riders[0] === 0)).toBe(true);
    expect(world.raid?.boarders).toHaveLength(3);
    to(world, 1601);
    expect(world.raid?.lines.every((line) => line.riders.length === 0)).toBe(true);
  });
});
