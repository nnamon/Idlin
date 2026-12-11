import { describe, expect, it } from "vitest";
import { atlasOf, linked, walkable } from "./atlas.ts";
import { RAMP_DOWN } from "./cycle.ts";
import { putAt, setPath } from "./grid.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { compileBots } from "./tactics.ts";
import { campMap, campPrograms, spawnsNearCamp } from "./testing.ts";
import {
  type Actor,
  aboard,
  blocks,
  createCity,
  createWorld,
  hashWorld,
  restore,
  SnapshotError,
  STEP_TICKS,
  snapshot,
  step,
  type World,
} from "./world.ts";

const NAMES = ["Ash", "Birch", "Cedar", "Dara", "Elm", "Fen"];
const PROGRAMS = campPrograms(campMap());
const KINDS = { wolf: { hp: 10, damage: 1, windup: 5, recovery: 5, reach: 1 } };
// For walking tests with a monster in them: the shipped programs fight when an
// enemy is near, so here everyone runs one that only stands.
const STILL = compileBots({ still: 'otherwise as "stand" -> wait(100)' });

const newWorld = (seed: number): World => {
  const world = createWorld(campMap(), seed, PROGRAMS);
  step(
    world,
    spawnsNearCamp(
      world,
      NAMES.map((name) => ({ name, program: "wanderer" })),
    ),
  );
  return world;
};

const run = (world: World, ticks: number): World => {
  for (let i = 0; i < ticks; i++) step(world);
  return world;
};

describe("world", () => {
  // The golden hash. It changes only when the simulation's behaviour or state
  // layout changes on purpose; say why in the commit that updates it.
  it("reaches the pinned state after 2000 ticks from a fixed seed", () => {
    // Changed by the weapons (#393): a blade's arc, times and knockback, the
    // wolf's hitpoints, and the fields snapshot version 10 hashes. With the
    // blade a 6 + 6 line of one tile with no knockback, the wolf's 42
    // hitpoints and the version 9 hash, it is c8b882d51c753024 again. Changed
    // by the statuses (#402) only through the fields snapshot version 11
    // hashes: hashed as version 10 it is e38225492ab9de5c again. Changed by
    // the orders version 12 hashes and Deckhand joining the program table
    // (#405): hashed as version 11 without Deckhand it is 861d9d19d967717c.
    // Changed by the deck (#432): the world is the camp's map alone, with no
    // regions, spawn table or clock, its program table the camp's with the
    // Deckhand as the camp ran it, hashed as version 13 hashes. Changed by a
    // resident's wander ending on the free tile nearest the one drawn, through
    // wayTo (#438), where it used to stop on that tile even with someone on it.
    // Changed by the monsters on a landing (#447): steps of 4 ticks where they
    // were 6, a citizen's hitpoints from its Hitpoints level (50 at level 1,
    // where they were 20), Deckhand's pack and den rules in the program table,
    // and the fields version 14 hashes (each actor's level, pack, carry and
    // place, and the plate). Experience by the kill (#454) changed only what
    // version 15 hashes, each monster's `dealt`: hashed as version 14 it is
    // 0cb197421a198b37 still. Experience in hundredths (#503) changed only
    // what version 18 hashes, each actor's `xpRest`: hashed as version 17 it
    // is 574d7392fb5c7137 still. Drops (#600) changed only what version 19
    // hashes: the ground's drops, the loot generator and each actor's
    // `rolls`. Hashed as version 18 it is fe65a6e293b21f87 still. Posts
    // aboard (#595) changed only what version 20 hashes, each actor's `post`,
    // `spot` and `watch`: hashed as version 19 it is cad82dc747bde852 still.
    // The bag (#601) changed only what version 21 hashes, each actor's bag,
    // `banked` and `paid`, and the lost list: hashed as version 20 it is
    // ab7e2797701c7482 still.
    // Equipped loot (#688) adds the three slot fields to the hash. Hashed
    // without them it is 9b793f977f70613e still. It was 5667d2a7b65de1ae
    // until residents' walks kept to their own lanes (#886), which picks
    // another walk of the same length.
    expect(hashWorld(run(newWorld(1), 2000))).toBe("c3fd8cdc8bbd67e5");
  });

  it("the city reaches the pinned state after 4000 ticks from a fixed seed, with chatters aboard", () => {
    const city = createCity(1, campPrograms(campMap()));
    step(
      city,
      NAMES.map((name, i) => ({ type: "join", account: String(100 + i), name, role: "viewer" })),
    );
    // Pinned with the deck (#432): six chatters aboard, the first landing set
    // down at 1,800 and its ramp down at 2,000. Changed by the landing
    // generator's city sizes (#415), and by the deck asking it for a landing
    // cut for the first city, so the footprint is the hull's own 13 by 6 with
    // no spare hull tiles round the deck: the ground and dens differ. Changed
    // again by the open yard and what pockets hold (#416): the landing's tiles
    // and its dens' places. Changed by the monsters on a landing (#447): the
    // landing is made at legs-plant with its far level and one den and chest
    // more for the six awake, its packs are laid and its dens let them out,
    // and the chatters go out for them; and by 4-tick steps, citizens'
    // hitpoints by level and the fields version 14 hashes. Changed by a
    // resident's wander ending on the free tile nearest the one drawn (#438),
    // and by the review of #447: a den's pack comes out by its mouth clear of
    // citizens, a citizen's threat is only a monster it can damage, and a
    // citizen mends to its own life. Changed by experience by the kill, split
    // by damage (#454): the chatters gain Melee and Hitpoints only when what
    // they struck goes down, so their Arms, and so their blows and the packs
    // they take on, are lower than when every hitpoint paid; and by `dealt` in
    // what version 15 hashes. Hashed as version 14 it is 494609818b45fdd4.
    // Changed by dens reaching every pocket at their packs' level (#470): a
    // pack comes up at its post on any tick a post in its reach is free, and
    // a turn it cannot take stays owed; and by each den's `owed` in what
    // version 16 hashes. Hashed without it it is 7cf3f8cac4694f03.
    // Changed by the landing's count of kills (#457) only through what version
    // 17 hashes: hashed as version 16 it is f4000feaff6594eb still.
    // Changed by packs keeping a citizen just out of their pocket while it is
    // within 6 tiles of them (#508): each pack's `target` holds where it used
    // to drop to 0, while its monsters walk back to their places a step at a
    // time and it turns on any citizen that comes into its pocket or strikes
    // it, and the fights that follow go differently. Nothing new is hashed.
    // Changed by a kill's experience held in hundredths (#503): a laid
    // monster paying over 1 pays its fraction, and a kill shared is split in
    // hundredths, so the chatters' Melee and Hitpoints differ; and by each
    // citizen's `xpRest` in what version 18 hashes. Hashed without it it is
    // a9f306e36bfd6e2e. It was 7398adc790911d02. Changed by the landings at
    // #523's sizes (#532): the first landing is cut at 112 by 63 to 144 by
    // 81 with a fifth of the dens, chests and piles a tile, its room is 15
    // for each 600 tiles, posts are 5 apart with brute packs 8 clear and
    // only on posts with room for their three brutes 3 apart, and a den's
    // pack comes up at the post nearest its mouth clear of the wake.
    // Nothing new is hashed. It was 0d6d4b69637ffc0c. Drops (#600) draw from
    // a generator of their own, so the fights go as they did, and changed
    // only what version 19 hashes: the drops on the ground, the loot
    // generator and each actor's `rolls`. Hashed as version 18 it is
    // cc4e04d8ea3a8841 still. Changed by the body distances at the landing's
    // scale (#534): a pack wakes and keeps a citizen at 9 tiles, a laid
    // monster strikes two tiles along its line, out on a landing nobody
    // stands beside an enemy (a walker sent to a monster stops two steps off
    // it, monsters close to two tiles out on a grid line, or beside a
    // citizen on the strip where neither tile is out on the landing, and one
    // put beside an enemy steps back first), and Deckhand strikes from two
    // steps off with a blade, leaves a far pack or den with no time to walk
    // there and back, and goes home once the front is sighted with nothing
    // left to go for. Nothing new is hashed. It was 9d6427942e781b1d. Posts
    // aboard (#595) changed only what version 20 hashes, each actor's `post`,
    // `spot` and `watch`: the camp programs never call `man`, and none walks
    // off the deck while the legs plant. Hashed as version 19 it is
    // 390fcdd28b075feb still. The bag (#601) changed only what version 21
    // hashes, each actor's bag, `banked` and `paid`, and the lost list:
    // hashed as version 20 it is f46cfae299f1e77b still. It was
    // e80b72b2cebee2df until #631 and #646 changed Deckhand, which the six
    // chatters run: it strikes back from a blow's reach after two steps out
    // with none of its own, its walk to a pack or den is counted round walls
    // and water (two new calls in the program table), and a full bag goes
    // home ahead of a flag's work. Blows that land in one tick all landing
    // before anyone is knocked back leaves this run as it was. Equipped loot
    // (#688) adds three slot fields to the hash, making it 35ea0db0dc5f376d.
    // At tick 2022 Birch waits at the ramp while Fen steps onto open ground
    // (#685). The cycle also hashes the most recent departure until the sighting.
    // With that spacing the hash was d62dbb36def1ddb7. At tick 2054 Elm starts
    // across the deck toward the clear east lane while Dara is crossing (#702).
    // The raid changes the actor IDs and what the crew brings to the landing.
    // Deckhand also works the landing, and the hash covers work and the city hold.
    // The city now keeps a casualty where it fell until it is helped or winched.
    // It was d7ad7ca61dacbecb until melee reached one tile and standing off
    // went (#760): fighters on the landing now stand side by side. It was
    // e0264c4150880a08 until monsters' blows were cut and melee blows made
    // quicker for those fights (#794). It was 64ad4a45a0f7c34c until the
    // hull grew to 26 by 8 with its lee and the landings grew with it (#840).
    // It was e490009f8c1b0376 until citizens' walks kept to their own lanes
    // (#886): those heading the same way spread across the ground. It was
    // 7ca0882614ee5187 until the land's edge of woods, water or rock ran in
    // from the rim (#891). It was e3e6ed1e4f103307 until the shield (#608)
    // joined the hash from legs-plant, with each citizen's side once it has
    // come in: hashed without those two, this run still gives e3e6ed1e4f103307.
    expect(hashWorld(run(city, 4000))).toBe("13ffa5d2aeb8ea8f");
  });

  it("two worlds from one seed stay identical; another seed diverges", () => {
    const a = newWorld(7);
    const b = newWorld(7);
    const other = newWorld(8);
    for (let i = 0; i < 100; i++) {
      run(a, 100);
      run(b, 100);
      expect(hashWorld(a)).toBe(hashWorld(b));
    }
    expect(a.tick).toBe(10_001);
    expect(hashWorld(run(other, 10_000))).not.toBe(hashWorld(a));
  });

  it("a world restored from a snapshot continues exactly as the original", () => {
    const straight = run(newWorld(3), 1500);
    const saved = snapshot(run(newWorld(3), 700));
    const resumed = restore(saved, campMap(), PROGRAMS);
    expect(hashWorld(run(resumed, 800))).toBe(hashWorld(straight));
  });

  it("refuses snapshots it cannot trust", () => {
    const map = campMap();
    const saved = snapshot(run(newWorld(3), 50));
    const edit = (change: (data: Record<string, unknown>) => void): string => {
      const data = JSON.parse(saved);
      change(data);
      return JSON.stringify(data);
    };
    expect(() => restore("not json", map, PROGRAMS)).toThrow(SnapshotError);
    expect(() => restore("null", map, PROGRAMS)).toThrow(SnapshotError);
    expect(() =>
      restore(
        edit((d) => (d.version = 999)),
        map,
        PROGRAMS,
      ),
    ).toThrow(/version 999/);
    expect(() =>
      restore(
        edit((d) => (d.version = 21)),
        map,
        PROGRAMS,
      ),
    ).toThrow(/version 21/);
    expect(() =>
      restore(
        edit((d) => (d.map = "0000000000000000")),
        map,
        PROGRAMS,
      ),
    ).toThrow(/different map/);
    expect(() =>
      restore(
        edit((d) => ((d.state as World).tick = 9999)),
        map,
        PROGRAMS,
      ),
    ).toThrow(/damaged/);
    expect(() =>
      restore(
        edit((d) => (d.state = { tick: 1 })),
        map,
        PROGRAMS,
      ),
    ).toThrow(/damaged/);
    expect(hashWorld(restore(saved, map, PROGRAMS))).toBe(JSON.parse(saved).hash);
    expect(() => restore('{"version":{"toString":null}}', map, PROGRAMS)).toThrow(SnapshotError);
    expect(() => restore("[]", map, PROGRAMS)).toThrow(SnapshotError);
  });

  it("refuses snapshots whose contents hash the same but are not a possible world", () => {
    const map = campMap();
    const world = createWorld(map, 3, PROGRAMS);
    step(world, [{ type: "spawn", name: "Ash", x: 11, y: 8, program: "wanderer" }]);
    const ash = world.actors[0];
    if (!ash) throw new Error("no actor");
    ash.wait = 0;
    ash.path = [{ x: 12, y: 8 }];
    const saved = snapshot(world);
    expect(hashWorld(restore(saved, map, PROGRAMS))).toBe(hashWorld(world));
    type Saved = {
      state: {
        tick: unknown;
        nextActorId: unknown;
        rng: { a: unknown };
        actors: Record<string, unknown>[];
      };
    };
    // A hostile snapshot can carry a correct hash for an impossible world, so
    // each forgery is tried twice: with the saved hash, and with its own.
    const forged = (change: (data: Saved) => void, rehash: boolean): string => {
      const data = JSON.parse(saved) as Saved & { hash: string };
      change(data);
      if (rehash) {
        try {
          data.hash = hashWorld({
            ...(data.state as unknown as World),
            atlas: atlasOf(map),
            programs: PROGRAMS,
            kinds: {},
            cycle: null,
          });
        } catch {
          // Not even hashable; the saved hash stays.
        }
      }
      return JSON.stringify(data);
    };
    const actor = (data: Saved): Record<string, unknown> =>
      data.state.actors[0] as Record<string, unknown>;
    const forgeries: [string, (data: Saved) => void][] = [
      // The hash folds values to 32 bits, so each of these keeps the saved hash.
      [
        "a step 2^32 tiles away",
        (d) => (((actor(d).path as { x: number }[])[0] as { x: number }).x += 2 ** 32),
      ],
      ["a position stored as text", (d) => (actor(d).x = "11")],
      ["a tick stored as text", (d) => (d.state.tick = String(d.state.tick))],
      [
        "a generator word outside 32 bits",
        (d) => (d.state.rng.a = (d.state.rng.a as number) + 2 ** 32),
      ],
      // These change the hash too; they are refused for what they are.
      [
        "an actor inside the lantern",
        (d) => Object.assign(actor(d), { x: 15, y: 8, fromX: 15, fromY: 8 }),
      ],
      ["a path that jumps", (d) => (actor(d).path = [{ x: 14, y: 8 }])],
      ["a step longer than a step", (d) => (actor(d).moveTicksLeft = 99)],
      ["a standing actor that came from elsewhere", (d) => (actor(d).fromX = 12)],
      [
        "a monster on an adventurer's tile",
        (d) => {
          d.state.actors.push({ ...actor(d), id: 2, kind: "wolf" });
          d.state.nextActorId = 3;
        },
      ],
      ["a missing name", (d) => delete actor(d).name],
      ["a blocked count with no path", (d) => Object.assign(actor(d), { path: [], blocked: 3 })],
      ["two actors with one id", (d) => (actor(d).id = 2)],
      ["a next id that is already in use", (d) => (d.state.nextActorId = 1)],
      ["a negative tick", (d) => (d.state.tick = -1)],
      ["an actor that is not an object", (d) => d.state.actors.push(null as never)],
    ];
    for (const [what, change] of forgeries) {
      expect(() => restore(forged(change, false), map, PROGRAMS), what).toThrow(/damaged/);
      expect(() => restore(forged(change, true), map, PROGRAMS), `${what}, rehashed`).toThrow(
        /damaged/,
      );
    }
  });

  it("keeps every actor on a walkable tile, and moves them", () => {
    const world = newWorld(5);
    const start = world.actors.map((a) => `${a.x},${a.y}`);
    const visited = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      step(world);
      for (const a of world.actors) {
        expect(walkable(world.atlas, a.x, a.y)).toBe(true);
        expect(Math.abs(a.x - a.fromX) + Math.abs(a.y - a.fromY)).toBeLessThanOrEqual(1);
        visited.add(`${a.x},${a.y}`);
      }
    }
    expect(world.actors.map((a) => `${a.x},${a.y}`)).not.toEqual(start);
    // Six wanderers over ten minutes should have covered a good part of the map.
    expect(visited.size).toBeGreaterThan(150);
  });

  it("takes exactly STEP_TICKS ticks per tile", () => {
    const world = createWorld(campMap(), 1, PROGRAMS);
    step(world, [{ type: "spawn", name: "Ash", x: 11, y: 8, program: "wanderer" }]);
    const actor = world.actors[0];
    if (!actor) throw new Error("no actor");
    actor.wait = 1000;
    actor.path = [12, 13, 14].map((x) => ({ x, y: 8 }));
    const arrivals: number[] = [];
    for (let i = 0; i < 20; i++) {
      const before = actor.x;
      step(world);
      if (actor.x !== before) arrivals.push(world.tick);
    }
    expect(STEP_TICKS).toBe(4);
    expect(arrivals).toEqual([2, 6, 10]);
    expect(actor.moveTicksLeft).toBe(0);
    expect([actor.x, actor.fromX]).toEqual([14, 14]);
  });

  it("adventurers walk through each other", () => {
    const world = createWorld(campMap(), 1, PROGRAMS);
    step(world, [
      { type: "spawn", name: "Ash", x: 11, y: 8, program: "wanderer" },
      { type: "spawn", name: "Birch", x: 12, y: 8, program: "wanderer" },
    ]);
    const [ash, birch] = world.actors;
    if (!ash || !birch) throw new Error("no actors");
    birch.wait = ash.wait = 1000;
    birch.path = [];
    ash.path = [
      { x: 12, y: 8 },
      { x: 13, y: 8 },
    ];
    run(world, 2);
    expect([ash.x, ash.y]).toEqual([birch.x, birch.y]);
    run(world, 6);
    expect([ash.x, ash.y]).toEqual([13, 8]);
  });

  it("an adventurer held up by a monster waits, then gives up its walk", () => {
    const world = createWorld(campMap(), 1, STILL, KINDS);
    step(world, [
      { type: "spawn", name: "Ash", x: 11, y: 13, program: "still" },
      { type: "spawn", name: "Birch", x: 12, y: 13, program: "still", kind: "wolf" },
    ]);
    const [ash, birch] = world.actors;
    if (!ash || !birch) throw new Error("no actors");
    birch.wait = 1000;
    birch.path = [];
    ash.wait = 1000;
    ash.path = [{ x: 12, y: 13 }];
    run(world, 9);
    expect([ash.x, ash.path.length]).toEqual([11, 1]);
    run(world, 1);
    expect([ash.x, ash.path.length, ash.blocked]).toEqual([11, 0, 0]);
  });

  it("of two walkers head to head, only the later one turns aside", () => {
    const world = createWorld(campMap(), 1, STILL, KINDS);
    step(world, [
      { type: "spawn", name: "Ash", x: 11, y: 11, program: "still" },
      { type: "spawn", name: "Birch", x: 12, y: 11, program: "still", kind: "wolf" },
    ]);
    const [ash, birch] = world.actors;
    if (!ash || !birch) throw new Error("no actors");
    ash.wait = birch.wait = 1000;
    ash.path = [
      { x: 12, y: 11 },
      { x: 13, y: 11 },
    ];
    birch.path = [
      { x: 11, y: 11 },
      { x: 10, y: 11 },
    ];
    run(world, 10);
    expect(ash.path.length).toBe(2);
    // Birch goes round Ash to where it was going, a couple of steps longer.
    expect(birch.path.some((p) => p.x === 11 && p.y === 11)).toBe(false);
    expect(birch.path[birch.path.length - 1]).toEqual({ x: 10, y: 11 });
    expect(birch.path.length).toBeLessThanOrEqual(4);
  });

  it("drops spawn inputs it cannot honour", () => {
    const world = createWorld(campMap(), 1, PROGRAMS);
    step(world, [
      { type: "spawn", name: "Ash", x: 14, y: 9, program: "wanderer" },
      { type: "spawn", name: "OnAsh", x: 14, y: 9, program: "wanderer" },
      { type: "spawn", name: "InLantern", x: 15, y: 8, program: "wanderer" },
      { type: "spawn", name: "Outside", x: -3, y: 400, program: "wanderer" },
      { type: "spawn", name: "", x: 13, y: 9, program: "wanderer" },
      { type: "spawn", name: "x".repeat(26), x: 13, y: 9, program: "wanderer" },
      { type: "spawn", name: "Half", x: 13.5, y: 9, program: "wanderer" },
      null as never,
      "spawn" as never,
      {
        type: "spawn",
        name: "Trap",
        get x(): number {
          throw new Error("no");
        },
        y: 9,
        program: "wanderer",
      },
      { type: "move", name: "Mover", x: 12, y: 9 } as never,
      { type: "spawn", name: 7, x: 12, y: 9 } as never,
      { type: "spawn", name: "Texty", x: "12", y: 9, program: "wanderer" } as never,
      { type: "spawn", name: "Birch", x: 13, y: 9, program: "wanderer" },
    ]);
    expect(world.tick).toBe(1);
    expect(world.actors.map((a) => [a.id, a.name])).toEqual([
      [1, "Ash"],
      [2, "Birch"],
    ]);
  });

  it("runs, hashes and resumes past the 32-bit tick boundary", () => {
    const map = campMap();
    const world = newWorld(4);
    world.tick = 2 ** 31 - 2;
    const before = hashWorld(world);
    run(world, 5);
    expect(world.tick).toBe(2 ** 31 + 3);
    expect(hashWorld(restore(snapshot(world), map, PROGRAMS))).toBe(hashWorld(world));
    const later = restore(snapshot(world), map, PROGRAMS);
    later.tick += 2 ** 32;
    expect(hashWorld(later)).not.toBe(hashWorld(world));
    expect(before).not.toBe(hashWorld(world));
  });

  it("stores a spawn at negative zero as zero, as a snapshot would", () => {
    const tiny = {
      name: "one",
      width: 1,
      height: 1,
      tiles: [0],
      places: [{ name: "camp", x: 0, y: 0 }],
    };
    const world = createWorld(tiny, 1, PROGRAMS);
    step(world, [{ type: "spawn", name: "Ash", x: -0, y: -0, program: "wanderer" }]);
    expect(Object.is(world.actors[0]?.x, 0)).toBe(true);
    expect(Object.is(world.actors[0]?.fromY, 0)).toBe(true);
  });
});

describe("a citizen downed mid-step", () => {
  it("does not fall back onto the tile it left once a monster has stepped onto it", () => {
    const programs = { ...PROGRAMS, ...STILL };
    const kinds = { rock: { hp: 100, damage: 0, windup: 1, recovery: 0, reach: 1 } };
    const world = createCity(1, programs, kinds);
    while (world.tick < RAMP_DOWN) step(world);
    const { atlas } = world;
    const free = (x: number, y: number): boolean =>
      walkable(atlas, x, y) &&
      !aboard(atlas, x, y) &&
      !world.actors.some((a) => a.x === x && a.y === y);
    // Two free ground tiles side by side: the citizen steps from `left` to `onto`.
    let pair: { left: Point; onto: Point } | undefined;
    for (let i = 0; i < atlas.open.length && !pair; i++) {
      const x = atlas.left + (i % atlas.width);
      const y = atlas.top + Math.floor(i / atlas.width);
      if (!free(x, y)) continue;
      const next = NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find(
        (p) => free(p.x, p.y) && linked(atlas, x, y, p.x, p.y),
      );
      if (next) pair = { left: { x, y }, onto: next };
    }
    if (!pair) throw new Error("no two free ground tiles side by side");
    const { left, onto } = pair;
    // A spawn takes only a free tile, so each is spawned on `onto` and moved
    // out of the way before the next.
    const named = (name: string): Actor => {
      const actor = world.actors.find((a) => a.name === name);
      if (!actor) throw new Error(`fixture could not spawn ${name}`);
      return actor;
    };
    const spawned = (name: string, kind?: string): Actor => {
      step(world, [{ type: "spawn", name, program: "still", ...onto, ...(kind ? { kind } : {}) }]);
      const actor = named(name);
      putAt(world, actor, left.x, left.y);
      return actor;
    };
    const [ash, birch, cedar] = ["Ash", "Birch", "Cedar"].map((name) => spawned(name)) as [
      Actor,
      Actor,
      Actor,
    ];
    const rock = spawned("Rock", "rock");
    // Ash and Birch stand still on `onto`. Cedar is a tick from the end of
    // its step there from `left`, and the rock has just stepped onto `left`.
    for (const citizen of [ash, birch, cedar]) {
      putAt(world, citizen, onto.x, onto.y);
      setPath(world, citizen, []);
      citizen.moveTicksLeft = 0;
      citizen.wait = 100;
    }
    cedar.fromX = left.x;
    cedar.fromY = left.y;
    cedar.moveTicksLeft = 1;
    cedar.hp = 0;
    const events = step(world);
    expect(events).toContainEqual(expect.objectContaining({ type: "down", actor: cedar.id }));
    // With room on `left` by the citizens alone, it would fall back there,
    // onto the rock, and the save would not read.
    expect({ x: cedar.x, y: cedar.y }).toEqual(onto);
    expect({ x: rock.x, y: rock.y }).toEqual(left);
    const sharing = world.actors.filter(
      (a) => blocks(a, cedar) && a.x === cedar.x && a.y === cedar.y,
    );
    expect(sharing).toEqual([]);
    const copy = restore(snapshot(world), null, programs, kinds);
    expect(hashWorld(copy)).toBe(hashWorld(world));
  });
});
