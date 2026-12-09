import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adopt } from "./adopt.ts";
import { linked, terrainOf, walkable } from "./atlas.ts";
import { wayTo } from "./brain.ts";
import { RAMP_DOWN } from "./cycle.ts";
import { deckMap } from "./deck.ts";
import { putAt } from "./grid.ts";
import { bankHaul, slotsOf, strip } from "./haul.ts";
import { nearestWork, WORK_TRIES, workSites } from "./landing-work.ts";
import { PACK_KINDS } from "./laying.ts";
import { NEIGHBOURS, type Point, placeConstants } from "./map.ts";
import { FIRST_LANDING_NODE, LANDING_NODE_NAMES } from "./nodes.ts";
import { landingOf } from "./packs.ts";
import { compileBots, compileTactics } from "./tactics.ts";
import { crewCity, stepWithoutRaid } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  fallsOf,
  hashStateAs,
  hashWorld,
  printsOf,
  restore,
  snapshot,
  step,
  type World,
} from "./world.ts";

const programs = compileBots(
  {
    maker:
      "otherwise -> set away = node_distance(dig); set x = node_x(dig); set y = node_y(dig); work",
    still: "otherwise -> wait(600)",
    hostile: [
      "otherwise -> set low = node_distance(0 - 1); set high = node_distance(2147483647);",
      "  set beyond = node_distance(10); set x = node_x(2147483647); set y = node_y(0 - 1); work",
    ].join("\n"),
  },
  placeConstants(deckMap(1)),
);

function landing(citizens = 2): World {
  const world = crewCity({
    seed: 1,
    city: 1,
    size: "small",
    level: 8,
    tiers: [[8, citizens]],
    programs,
  });
  for (const actor of world.actors) stand(world, actor, actor, "still");
  while (world.tick <= RAMP_DOWN) stepWithoutRaid(world);
  return world;
}

const citizensOf = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);
function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("missing test fixture");
  return value;
}
const sitesOf = (world: World) => workSites(required(landingOf(world)).landing);

function stand(world: World, actor: Actor, at: Point, program: string): void {
  putAt(world, actor, at.x, at.y);
  if (actor.program !== program)
    actor.params = world.programs[program]?.params.map((p) => p.value) ?? [];
  Object.assign(actor, {
    program,
    wait: 0,
    path: [],
    moveTicksLeft: 0,
    work: null,
    rule: -1,
    stalled: 0,
  });
}

function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world);
}

function clear(world: World): void {
  world.actors = citizensOf(world);
  for (const den of required(world.plate).dens) den.queue.length = den.owed = 0;
}

function sensor(kind: (typeof LANDING_NODE_NAMES)[number]): number {
  return FIRST_LANDING_NODE + LANDING_NODE_NAMES.indexOf(kind);
}

describe("work on a landing", () => {
  it.each([
    ["pile", "salvage", 10],
    ["seam", "ore", 5],
  ] as const)("a %s pays once per citizen after five twelve-tick tries", (kind, good, count) => {
    const world = landing();
    clear(world);
    const [one, two] = citizensOf(world) as [Actor, Actor];
    const site = required(sitesOf(world).find((site) => site.kind === kind));
    const side = workSide(world, site);
    stand(world, two, site, "still");
    stand(world, one, side, "maker");
    expect(nearestWork(world, one, sensor(kind))).toEqual(side);
    advance(world, 1);
    expect(one.memory.slice(0, 3)).toEqual([0, side.x, side.y]);
    advance(world, 63);
    expect(one.haul).toEqual([]);
    advance(world, 1);
    expect(one).toMatchObject(side);
    expect(one.haul).toEqual([{ kind: good, count, item: null, owner: one.id }]);
    advance(world, 100);
    expect(one.haul[0]?.count).toBe(count);
    expect(nearestWork(world, one, sensor(kind))).not.toEqual(side);
    stand(world, one, { x: 0, y: 0 }, "still");
    stand(world, two, side, "maker");
    advance(world, 65);
    expect(two.haul[0]).toMatchObject({ kind: good, count });
  });

  it("posts the chest's four guards, and any living guard stops work", () => {
    const world = landing(1);
    const chest = required(sitesOf(world).find((site) => site.kind === "chest"));
    const guard = required(
      required(world.plate).packs.find(
        (p) => PACK_KINDS[p.kind] === "guard" && p.x === chest.x && p.y === chest.y,
      ),
    );
    const members = world.actors.filter((a) => a.pack === guard.id);
    expect(members.map((a) => a.kind)).toEqual(["brute", "pack", "pack", "pack"]);
    expect(
      members.every(
        (a) =>
          Math.max(Math.abs(a.x - chest.x), Math.abs(a.y - chest.y)) <= 2 &&
          a.level === chest.level,
      ),
    ).toBe(true);

    const one = required(citizensOf(world)[0]);
    const side = workSide(world, chest);
    world.actors = [one, required(members[0])];
    required(members[0]).wait = 900;
    const remote = { x: chest.x + 5, y: chest.y };
    putAt(world, required(members[0]), remote.x, remote.y);
    stand(world, one, side, "maker");
    advance(world, 90);
    expect(one.work).toBeNull();
    expect(required(world.plate).opened).toEqual([]);
    clear(world);
    advance(world, 85);
    expect(required(world.plate).opened).toEqual([chest.chest]);
    expect(world.actors).toEqual([one]);
  });

  it("opens after 80 ticks and leaves up to 20 shares at their owners' feet on the same tick", () => {
    const world = landing(23);
    clear(world);
    const people = citizensOf(world);
    const [worker, away, down] = people as [Actor, Actor, Actor];
    const chest = required(sitesOf(world).find((site) => site.kind === "chest"));
    const side = workSide(world, chest);
    const inRange: Point[] = [];
    for (let y = chest.y - 9; y <= chest.y + 9; y++)
      for (let x = chest.x - 9; x <= chest.x + 9; x++)
        if (walkable(world.atlas, x, y) && (x !== side.x || y !== side.y)) inRange.push({ x, y });
    people.slice(3).forEach((a, i) => {
      stand(world, a, required(inRange[i]), "still");
    });
    stand(world, worker, side, "maker");
    stand(world, down, required(inRange[20]), "still");
    down.wait = 150;
    down.rule = -1;
    expect(Math.max(Math.abs(away.x - chest.x), Math.abs(away.y - chest.y))).toBeGreaterThan(9);
    advance(world, 80);
    expect(required(world.plate).opened).toEqual([]);
    const events = step(world);
    expect(required(world.plate).opened).toEqual([chest.chest]);
    expect(world.actors).toEqual(people);
    expect(people.filter((a) => a.rolls > 0)).toHaveLength(20);
    expect([away.rolls, down.rolls]).toEqual([0, 0]);
    const drops = world.drops.filter((d) => d.kind === "rare");
    expect(drops).toHaveLength(20);
    expect(new Set(drops.map((d) => d.owner)).size).toBe(20);
    const byId = new Map(people.map((a) => [a.id, a]));
    for (const d of drops)
      expect(d).toMatchObject({
        x: required(byId.get(d.owner)).x,
        y: required(byId.get(d.owner)).y,
        tick: world.tick,
      });
    expect(
      fallsOf(events).filter((f) => f.chest === chest.chest && f.kind === "rare"),
    ).toHaveLength(20);
  });

  it("stacks ore ten to a slot, banks it on the ramp, and loses carried ore in a strip", () => {
    const world = landing(1);
    clear(world);
    const one = required(citizensOf(world)[0]);
    const seams = sitesOf(world)
      .filter((s) => s.kind === "seam")
      .slice(0, 3);
    seams.forEach((site, i) => {
      stand(world, one, workSide(world, site), "maker");
      advance(world, 65);
      expect(one.haul[0]).toMatchObject({ kind: "ore", count: 5 * (i + 1) });
      expect(slotsOf(one.haul)).toBe(i === 2 ? 2 : 1);
    });
    const { atlas } = world;
    const ramp = required(
      atlas.open.flatMap((_, i) => {
        const x = atlas.left + (i % atlas.width);
        const y = atlas.top + Math.floor(i / atlas.width);
        return terrainOf(atlas, x, y) === "ramp" ? [{ x, y }] : [];
      })[0],
    );
    stand(world, one, ramp, "still");
    expect(bankHaul(world, one, [])).toBe(true);
    expect(one.haul).toEqual([]);
    expect(one.banked.ore).toBe(15);
    one.haul.push({ kind: "ore", count: 5, item: null, owner: one.id });
    strip(world, one);
    expect(one.haul).toEqual([]);
    expect(one.banked.ore).toBe(15);
    expect(world.lost).toEqual([]);
  });

  it.each([23, 24])("keeps the same hash and resumes in-progress work from v%i", (version) => {
    function begun(): World {
      const world = landing(1);
      clear(world);
      const citizen = required(citizensOf(world)[0]);
      citizen.banked.ore = 5;
      required(world.plate).opened = [
        required(sitesOf(world).find((s) => s.kind === "chest")).chest,
      ];
      stand(
        world,
        citizen,
        workSide(world, required(sitesOf(world).find((s) => s.kind === "seam"))),
        "maker",
      );
      advance(world, 25);
      return world;
    }
    const a = begun();
    const b = begun();
    expect(a.actors[0]?.work).not.toBeNull();
    expect(hashWorld(a)).toBe(hashWorld(b));
    let saved = snapshot(a);
    if (version === 23) {
      const prior = JSON.parse(saved) as {
        version: number;
        map: string;
        hash: string;
        state: {
          raid?: unknown;
          holdSalvage?: number;
          actors: { banked: Record<string, unknown> }[];
        };
      };
      prior.version = 23;
      // v23 banked a list of items; nothing here has been stashed.
      for (const actor of prior.state.actors) {
        const { salvage, ore, reroll, add, acid, unopened = [] } = actor.banked;
        actor.banked = { salvage, ore, reroll, add, acid, items: unopened };
      }
      // The fingerprint of this landing as built by v23, before the raid hatch names.
      prior.map = "09cd750f5f376dfa";
      prior.hash = hashStateAs(a, { ...printsOf(a), map: prior.map });
      delete prior.state.raid;
      delete prior.state.holdSalvage;
      saved = JSON.stringify(prior);
    }
    const resumed = restore(saved, null, a.programs, a.kinds);
    const adopted = adopt(saved, null, a.programs, a.kinds);
    expect(adopted.changes).toEqual([]);
    expect(hashWorld(adopted.world)).toBe(hashWorld(a));
    expect(resumed.raid).toBeNull();
    expect(resumed.holdSalvage).toBe(0);
    expect(resumed.actors[0]?.banked.ore).toBe(5);
    expect(resumed.plate?.opened).toEqual(a.plate?.opened);
    expect(resumed.actors[0]?.work).toEqual(a.actors[0]?.work);
    expect(resumed.actors[0]?.worked).toEqual(a.actors[0]?.worked);
    advance(a, 100);
    advance(b, 100);
    advance(resumed, 100);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(hashWorld(a)).toBe(hashWorld(resumed));
  });

  it("verifies a version 22 hash and loads an unworked landing", () => {
    // Written by main at 3bf43f6, with a citizen on the first landing at tick 2400.
    const old = readFileSync(new URL("fixtures/landing-v22.json", import.meta.url), "utf8");
    const upgraded = restore(old, null, compileBots({ deckhand: "otherwise -> wait(600)" }));
    expect(upgraded.tick).toBe(2400);
    const { map } = JSON.parse(old) as { map: string };
    expect(hashStateAs(upgraded, { ...printsOf(upgraded), map })).toBe("b3b3c91fa8ddc70a");
    expect(upgraded.atlas.places.some((place) => place.name === "waist_hatch")).toBe(true);
    expect(upgraded.plate?.opened).toEqual([]);
    expect(upgraded.actors[0]).toMatchObject({ work: null, worked: [], banked: { ore: 0 } });
  });

  it("gives safe defaults for hostile kind numbers and rejects work away from a site", () => {
    expect(compileTactics("otherwise -> work(2147483647)").ok).toBe(false);
    const world = landing(1);
    const one = required(citizensOf(world)[0]);
    stand(world, one, one, "hostile");
    const at = { x: one.x, y: one.y };
    advance(world, 1);
    expect(one.memory.slice(0, 5)).toEqual([9999, 9999, 9999, at.x, at.y]);
    expect(one.fault).toBe(0);
    expect(one.work).toBeNull();
    expect(one.haul).toEqual([]);
  });
});

function workSide(world: World, site: Point): Point {
  for (const [dx, dy] of NEIGHBOURS) {
    const side = { x: site.x + dx, y: site.y + dy };
    if (linked(world.atlas, side.x, side.y, site.x, site.y)) return side;
  }
  throw new Error("work site has no linked side");
}

describe("Deckhand works a landing", () => {
  it("works the cleared pocket within twelve tiles before the next pack, then goes home when nothing remains", () => {
    const world = landing(1);
    const one = required(citizensOf(world)[0]);
    const sites = sitesOf(world);
    const pile = required(sites.find((s) => s.kind === "pile"));
    const far = required(
      world.actors.find((a) => a.pack > 0 && Math.abs(a.x - pile.x) + Math.abs(a.y - pile.y) > 20),
    );
    world.actors = [one, ...world.actors.filter((a) => a.pack === far.pack)];
    for (const den of required(world.plate).dens) den.queue.length = den.owed = 0;
    stand(world, one, workSide(world, pile), "deckhand");
    const events = step(world);
    expect(events).toContainEqual(
      expect.objectContaining({ type: "decide", actor: one.id, action: "work" }),
    );
    expect(one.work?.[0]).toBe(sites.indexOf(pile));
    clear(world);
    required(world.plate).opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
    one.work = null;
    one.worked = sites.flatMap((s, i) => (s.kind === "chest" ? [] : [[i, WORK_TRIES]]));
    step(world);
    expect(world.programs.deckhand?.rules[one.rule]).toBe("nothing left");
    expect(one.path.length).toBeGreaterThan(0);
  });

  it("finishes the quiet pile when the nearer pile's approach crosses a fight", () => {
    const world = landing(1);
    const one = required(citizensOf(world)[0]);
    const original = required(world.actors.find((a) => a.kind !== ADVENTURER));
    const guard = { ...original, pack: 0, level: 0 };
    clear(world);
    stand(world, guard, { x: 1, y: 17 }, "still");
    world.actors.push(guard);
    stand(world, one, { x: 1, y: 12 }, "deckhand");
    const sites = sitesOf(world);
    const guarded = required(sites[0]);
    const quiet = required(sites[1]);
    required(world.plate).opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
    one.worked = sites.flatMap((s, i) =>
      s === guarded || s === quiet || s.kind === "chest" ? [] : [[i, WORK_TRIES]],
    );
    const to = workSide(world, guarded);
    expect(nearestWork(world, one, sensor("take"))).toEqual(to);
    const fromGuard = (p: Point): number => Math.abs(p.x - guard.x) + Math.abs(p.y - guard.y);
    expect(fromGuard(to)).toBeGreaterThan(4);
    expect(wayTo(world, one, to).some((p) => fromGuard(p) <= 4)).toBe(true);

    step(world, [{ type: "param", account: one.account, name: "stance", value: "careful" }]);
    for (let i = 0; i < 350 && one.haul.length === 0; i++) step(world);
    expect(one.worked).toContainEqual([sites.indexOf(quiet), WORK_TRIES]);
    expect(one.worked.some(([i]) => i === sites.indexOf(guarded))).toBe(false);
    expect(one.haul).toEqual([{ kind: "salvage", count: 10, item: null, owner: one.id }]);
  });

  it("banks more ore and makes fewer kills on gather than on fight on the same seed", () => {
    function scout(stance: string): { ore: number; kills: number } {
      const world = crewCity({ seed: 1, city: 1, size: "small", level: 8, tiers: [[8, 6]] });
      step(
        world,
        citizensOf(world).map((a) => ({
          type: "param",
          account: a.account,
          name: "stance",
          value: stance,
        })),
      );
      advance(world, 5700 - world.tick);
      return {
        ore: citizensOf(world).reduce((sum, a) => sum + a.banked.ore, 0),
        kills: required(world.plate).kills,
      };
    }
    const gather = scout("gather");
    const fight = scout("fight");
    expect(gather.ore).toBeGreaterThan(fight.ore);
    expect(gather.kills).toBeLessThan(fight.kills);
  });
});
