import { describe, expect, it } from "vitest";
import { RAID_OVER } from "./cycle.ts";
import { postsOf } from "./deck.ts";
import { putAt } from "./grid.ts";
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

function passive(awake: number, crew = 0, city: 1 | 2 = 1): World {
  const world = crewCity({
    seed: 1,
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
    expect(world.actors.every((a) => a.kind === ADVENTURER)).toBe(true);
  });

  it.each([
    [1, 4, 3],
    [1, 15, 3],
    [1, 60, 3],
    [1, 150, 8],
    [2, 4, 3],
    [2, 15, 3],
    [2, 60, 3],
    [2, 150, 8],
  ] as const)(
    "on city %i, cuts all lines by 2:00 with %i awake and both guns crewed",
    (city, awake, lines) => {
      const world = passive(awake, 4, city);
      const { duties, seats } = postsOf(city);
      const guns = duties.filter((i) => seats[i]?.name.endsWith("_gun"));
      world.actors.forEach((a, i) => {
        const post = guns[i] ?? -1;
        const seat = seats[post] ?? { x: 6, y: city === 1 ? 5 : 0 };
        Object.assign(a, { post, x: seat.x, y: seat.y, fromX: seat.x, fromY: seat.y });
      });
      while (world.tick < 1200 && world.raid?.end !== 1) {
        step(world);
        expect(raidCrews(world).map((crew) => crew.length)).toEqual([2, 2]);
      }
      expect(world.raid?.lines.map((line) => line.cut)).toEqual(Array(lines).fill(CUT_TICKS));
      expect(world.raid?.end).toBe(1);
      expect(world.raid?.credit.reduce((n, c) => n + c.cuts, 0)).toBe(2 * lines);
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

  it.each(["spear", "bow"] as const)(
    "steps off a boarder's tile and lands a hit with a %s",
    (weapon) => {
      const world = crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 1]] });
      to(world, BOARDING);
      const citizen = world.actors[0] as Actor;
      const target = world.actors.find((a) => a.kind !== ADVENTURER) as Actor;
      const { x, y } = homeOf(world);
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
        const items = [...owner.banked.items, ...Object.values(owner.equipped)];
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
    const setup = (): World =>
      crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, 15]] });
    const world = setup();
    const again = setup();
    to(world, 1230);
    expect(world.raid?.boarders.length).toBeGreaterThan(0);
    expect(world.holdSalvage).toBeGreaterThan(0);
    const saved = restore(snapshot(world), null, world.programs);
    to(world, RAID_OVER);
    to(again, RAID_OVER);
    to(saved, RAID_OVER);
    expect(hashWorld(saved)).toBe(hashWorld(world));
    expect(hashWorld(again)).toBe(hashWorld(world));
  });
});
