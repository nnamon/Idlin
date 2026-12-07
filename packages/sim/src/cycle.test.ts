// The city's cycle: its beats on their ticks, the landing set down at
// legs-plant and the deck again at lift-off, the next cycle's 0:00, the break
// by input while the shield is a stand-in, and what lift-off does to whoever
// is outside.
import { describe, expect, it } from "vitest";
import { joined, terrainOf, tileAt, walkable } from "./atlas.ts";
import {
  BEATS,
  beatOf,
  breakAt,
  CYCLE_TICKS,
  type Cycle,
  drawLanding,
  HELD_SIEGE,
  hold,
  LEGS_PLANT,
  LIFT_TICKS,
  liftAt,
  MARCH,
  MARCH_TICKS,
  nextStart,
  PLACEHOLDER_SIEGE,
  RAID,
  RAMP_DOWN,
  readCycle,
  SCOUTS,
  SIGHTING,
  siegeAt,
} from "./cycle.ts";
import {
  BERTHS,
  cityOf,
  deckGround,
  deckMap,
  landingFor,
  landingGround,
  rampTiles,
} from "./deck.ts";
import { BIOMES, SIZE_CLASSES, type SizeClass } from "./landing.ts";
import { AROUND } from "./laying.ts";
import { placeConstants } from "./map.ts";
import { liftEta, NOT_SIGHTED } from "./orders.ts";
import { pocketsAt } from "./packs.ts";
import { headOf, onDeck } from "./posts.ts";
import { createRng } from "./rng.ts";
import { compileBots } from "./tactics.ts";
import { botSources, CROWDS, campMonsters, crewCity, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  actorAt as actorOn,
  beat,
  createCity,
  groundOf,
  hashWorld,
  type Input,
  restore,
  SNAPSHOT_VERSION,
  SnapshotError,
  snapshot,
  step,
  type World,
  type WorldEvent,
} from "./world.ts";

const PROGRAMS = shippedPrograms();
const BEASTS = campMonsters();
const STILL = compileBots({ still: 'otherwise as "stand" -> wait(100)' });
const CONTENT = { ...PROGRAMS, ...BEASTS.programs, ...STILL };
const city = (seed = 1): World => createCity(seed, CONTENT, BEASTS.kinds);
// The long sweep: more seeds and more ticks than the gate has time for.
const LONG = process.env.IDLIN_LONG === "1";

/** Steps the world until its tick is `tick`, applying `inputs` at the tick each is keyed by. */
function runTo(
  world: World,
  tick: number,
  inputs: ReadonlyMap<number, readonly Input[]> = new Map(),
  events: WorldEvent[] = [],
): WorldEvent[] {
  while (world.tick < tick) events.push(...step(world, inputs.get(world.tick) ?? []));
  return events;
}

const joins = (count: number): Input[] =>
  Array.from({ length: count }, (_, i) => ({
    type: "join" as const,
    account: String(1000 + i),
    name: `chatter_${i}`,
    role: "viewer" as const,
  }));

const cycleOf = (world: World): Cycle => world.cycle as Cycle;

describe("the cycle's ticks", () => {
  const at = (start: number, broke = 0): Cycle => ({
    city: 1,
    start,
    count: 1,
    landing: { seed: 1, size: "medium", biome: "meadow", level: 1 },
    broke,
  });

  it("puts each beat on section 1's tick", () => {
    const cycle = at(0);
    const want: [number, string][] = [
      [0, "transit"],
      [RAID - 1, "transit"],
      [RAID, "raid"],
      [LEGS_PLANT - 1, "transit"],
      [LEGS_PLANT, "legs"],
      [RAMP_DOWN, "peace"],
      [SCOUTS, "scouts"],
      [SIGHTING, "sighting"],
      [MARCH, "march"],
      [MARCH + MARCH_TICKS, "siege"],
      [siegeAt(cycle) + PLACEHOLDER_SIEGE, "break"],
      [liftAt(cycle), "transit"],
    ];
    for (const [tick, name] of want) expect([tick, beatOf(cycle, tick).beat]).toEqual([tick, name]);
    expect(SIGHTING).toBe(4800);
    expect(MARCH + MARCH_TICKS).toBe(6450);
    expect(new Set(want.map(([, name]) => name))).toEqual(new Set(BEATS));
  });

  it("lifts 300 ticks after the break and starts the next cycle at 13:00 or at lift-off, the later", () => {
    expect(liftAt(at(0, 6600))).toBe(6900);
    expect(nextStart(at(0, 6600))).toBe(CYCLE_TICKS);
    expect(nextStart(at(0, 7700))).toBe(8000);
    expect(nextStart(at(0, 8600))).toBe(8900);
    // The stand-in breaks the shield 520 ticks into the siege, at 11:37, and
    // the cycle is 13:00 long.
    expect(breakAt(at(0))).toBe(6970);
    expect(liftAt(at(0))).toBe(7270);
    expect(nextStart(at(0))).toBe(CYCLE_TICKS);
    // A held cycle's stand-in breaks 2,400 ticks in, at 14:45.
    expect(breakAt({ ...at(0), held: true })).toBe(8850);
    expect(nextStart({ ...at(0), held: true })).toBe(9150);
    expect(nextStart(at(500, 7700 + 500))).toBe(8500);
  });

  it("reads back only a cycle a world could hold", () => {
    // The second cycle, its 0:00 100 ticks after the first's 13:00.
    const s = CYCLE_TICKS + 100;
    // After legs-plant, with the crew's landing fields.
    const crew = { far: 12, extraDens: 1, extraCaches: 1 };
    const good: Cycle = { ...at(s), count: 2, landing: { ...at(s).landing, ...crew } };
    const t = s + 3900;
    expect(readCycle(good, t)).toEqual(good);
    expect(readCycle(at(0), 0)).toEqual(at(0));
    // The crew's fields are set as the legs plant, and not before.
    expect(readCycle({ ...good, landing: at(s).landing }, t)).toBeNull();
    expect(readCycle(good, s + LEGS_PLANT - 1)).toBeNull();
    expect(readCycle({ ...good, landing: at(s).landing }, s + LEGS_PLANT - 1)).not.toBeNull();
    expect(readCycle(good, s + LEGS_PLANT)).not.toBeNull();
    // The generator's two cities, and no other.
    expect(readCycle({ ...good, city: 2 }, t)).toEqual({ ...good, city: 2 });
    expect(readCycle({ ...good, city: 0 }, t)).toBeNull();
    expect(readCycle({ ...good, city: 3 }, t)).toBeNull();
    expect(readCycle({ ...good, start: t + 1 }, t)).toBeNull();
    expect(readCycle({ ...good, broke: s + 6000 }, s + 6900)).toBeNull();
    expect(readCycle({ ...good, broke: s + 6600 }, s + 5900)).toBeNull();
    expect(readCycle({ ...good, broke: s + 6600 }, s + 6900)).not.toBeNull();
    // Past the next 0:00 a new cycle would have begun.
    expect(readCycle({ ...good, broke: s + 6600 }, s + CYCLE_TICKS)).toBeNull();
    expect(readCycle(good, s + 6450 + PLACEHOLDER_SIEGE)).toBeNull();
    expect(readCycle({ ...good, broke: s + 6450 + PLACEHOLDER_SIEGE + 1 }, s + 7000)).toBeNull();
    // A held cycle runs its stand-in to HELD_SIEGE, and keeps saying so.
    const held: Cycle = { ...good, held: true };
    expect(readCycle(held, s + 6450 + PLACEHOLDER_SIEGE)).toEqual(held);
    expect(readCycle({ ...held, broke: s + 8000 }, s + 8100)).toEqual({ ...held, broke: s + 8000 });
    expect(readCycle(held, s + 6450 + HELD_SIEGE)).toBeNull();
    expect(readCycle({ ...good, held: false }, t)).toBeNull();
    expect(readCycle({ ...good, held: 1 }, t)).toBeNull();
    // The count has to fit the 0:00: the first cycle starts at 0, and each
    // runs at least CYCLE_TICKS.
    expect(readCycle({ ...good, count: 1 }, t)).toBeNull();
    expect(readCycle({ ...good, count: 3 }, t)).toBeNull();
    expect(readCycle({ ...at(0), count: 2 }, 100)).toBeNull();
    expect(readCycle({ ...good, landing: { ...good.landing, size: "huge" } }, t)).toBeNull();
    expect(readCycle({ ...good, landing: { ...good.landing, extra: 1 } }, t)).toBeNull();
    expect(readCycle("cycle", t)).toBeNull();
  });
});

describe("the deck and the landing", () => {
  it("is the first city's 13 by 6 deck in transit, with two hatches", () => {
    const world = city();
    expect(world.atlas).toBe(deckGround(1));
    expect([world.atlas.width, world.atlas.height]).toEqual([13, 6]);
    expect(world.atlas.walkable).toBe(78);
    const hatches = deckMap(1).tiles.filter((t) => t === deckMap(1).tiles[3 * 13 + 2]);
    expect(hatches).toHaveLength(2);
    expect(cityOf(2).width).toBe(15);
  });

  it("sets the landing down at legs-plant with every deck tile where it was, the ramp up until 3:20", () => {
    const world = city(3);
    runTo(world, LEGS_PLANT - 1);
    const deck = world.atlas;
    step(world);
    const landing = world.atlas;
    expect(landing).not.toBe(deck);
    expect(landing.width * landing.height).toBeGreaterThan(1000);
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 13; x++) {
        expect(aboard(landing, x, y)).toBe(true);
        expect(walkable(landing, x, y)).toBe(true);
      }
    for (const p of world.atlas.places.filter((q) => deck.places.some((d) => d.name === q.name)))
      expect(deck.places.find((d) => d.name === p.name)).toEqual(p);
    const input = cycleOf(world).landing;
    const ramp = rampTiles(landingFor(1, input));
    const shift = (p: { x: number; y: number }) => ({
      x: p.x + landing.left,
      y: p.y + landing.top,
    });
    for (const p of ramp) expect(walkable(landing, shift(p).x, shift(p).y)).toBe(false);
    runTo(world, RAMP_DOWN);
    for (const p of ramp) expect(walkable(world.atlas, shift(p).x, shift(p).y)).toBe(true);
    const hold = world.atlas.places.find((p) => p.name === "hold") as { x: number; y: number };
    // Up, the ramp cuts the deck off from the ground; down, it joins them.
    expect(joined(landing, hold)).toBe(false);
    expect(joined(world.atlas, hold)).toBe(true);
    expect(beat(world)?.beat).toBe("peace");
  });

  it("gives two citizens leaving the same deck tile separate footing through the ramp", () => {
    const programs = {
      ...CONTENT,
      ...compileBots({
        west: "when distance(5, -6) > 0 -> walk_to(5, -6)\notherwise -> wait(100)",
        east: "when distance(7, -6) > 0 -> walk_to(7, -6)\notherwise -> wait(100)",
      }),
    };
    const world = createCity(1, programs, BEASTS.kinds);
    const head = headOf(cycleOf(world));
    step(world, [
      { type: "spawn", name: "West", program: "west", ...head },
      { type: "spawn", name: "East", program: "east", x: head.x - 1, y: head.y },
    ]);
    const [west, east] = world.actors;
    if (!west || !east) throw new Error("Two walkers needed");
    runTo(world, RAMP_DOWN - 1);
    // Two seats share this tile on the deck. Both citizens are ready for the ramp.
    for (const actor of [west, east]) {
      Object.assign(actor, head, {
        fromX: head.x,
        fromY: head.y,
        path: [],
        moveTicksLeft: 0,
        wait: 0,
      });
    }
    let resumed: World | undefined;
    let crossing = false;
    while (world.tick < RAMP_DOWN + 60) {
      step(world);
      if (resumed) {
        step(resumed);
        expect(hashWorld(resumed)).toBe(hashWorld(world));
      }
      if (onDeck(world, west.x, west.y) && onDeck(world, east.x, east.y)) continue;
      expect([west.x, west.y]).not.toEqual([east.x, east.y]);
      if (west.moveTicksLeft > 0 && east.moveTicksLeft > 0) {
        expect([west.fromX, west.fromY, west.x, west.y]).not.toEqual([
          east.x,
          east.y,
          east.fromX,
          east.fromY,
        ]);
      }
      if (
        !crossing &&
        west.moveTicksLeft > 0 &&
        terrainOf(world.atlas, west.x, west.y) === "ramp"
      ) {
        crossing = true;
        resumed = restore(snapshot(world), null, programs, BEASTS.kinds);
      }
    }
    expect(crossing).toBe(true);
    expect([west.x, west.y, east.x, east.y]).toEqual([5, -6, 7, -6]);
  });

  it("walks past two stationary citizens on a ramp tile with room beyond", () => {
    const programs = {
      ...CONTENT,
      ...compileBots({ stay: "otherwise -> wait(100)" }),
    };
    const world = createCity(1, programs, BEASTS.kinds);
    step(world, [
      { type: "spawn", name: "Walker", program: "stay", x: 6, y: 0 },
      { type: "spawn", name: "West", program: "stay", x: 5, y: 0 },
      { type: "spawn", name: "East", program: "stay", x: 7, y: 0 },
    ]);
    runTo(world, RAMP_DOWN + 1);
    const [walker, west, east] = world.actors;
    if (!walker || !west || !east) throw new Error("Three citizens needed");
    for (const actor of [west, east])
      Object.assign(actor, { x: 6, y: -1, fromX: 6, fromY: -1, moveTicksLeft: 0, path: [] });
    Object.assign(walker, {
      x: 6,
      y: 0,
      fromX: 6,
      fromY: 0,
      moveTicksLeft: 0,
      path: [1, 2, 3, 4].map((y) => ({ x: 6, y: -y })),
    });

    runTo(world, RAMP_DOWN + 31);
    expect([walker.x, walker.y]).toEqual([6, -4]);
  });

  it("leaves through a clear centre lane while citizens patrol both sides of the ramp", () => {
    const world = city();
    step(world, [
      { type: "spawn", name: "Walker", program: "still", x: 6, y: 0 },
      { type: "spawn", name: "West", program: "still", x: 5, y: 0 },
      { type: "spawn", name: "East", program: "still", x: 7, y: 0 },
    ]);
    runTo(world, RAMP_DOWN + 1);
    const [walker, west, east] = world.actors;
    if (!walker || !west || !east) throw new Error("Three citizens needed");
    Object.assign(walker, {
      x: 6,
      y: 0,
      fromX: 6,
      fromY: 0,
      moveTicksLeft: 0,
      path: [1, 2, 3, 4, 5].map((y) => ({ x: 6, y: -y })),
    });
    // Keep both patrols moving for the whole check, two ticks out of phase.
    for (const [actor, x, delay] of [
      [west, 5, 0],
      [east, 7, 2],
    ] as const) {
      Object.assign(actor, {
        x,
        y: -2,
        fromX: x,
        fromY: delay ? -3 : -2,
        moveTicksLeft: delay,
        path: Array.from({ length: 12 }, (_, i) => ({ x, y: i % 2 === 0 ? -3 : -2 })),
      });
    }

    let firstStep = 0;
    while (world.tick < RAMP_DOWN + 35) {
      step(world);
      expect([west.x, east.x]).toEqual([5, 7]);
      if (!firstStep && walker.y < 0) firstStep = world.tick;
    }
    expect(west.path.length).toBeLessThan(6);
    expect(east.path.length).toBeLessThan(6);
    expect(firstStep).toBe(RAMP_DOWN + 2);
    expect([walker.x, walker.y]).toEqual([6, -5]);
  });

  it("joins every walkable tile to the hold with the ramp down, on every size and biome", () => {
    for (const size of SIZE_CLASSES)
      for (const biome of BIOMES)
        for (const seed of [1, 2]) {
          const ground = landingGround(1, { seed, size, biome, level: 1 }, true);
          const hold = ground.places.find((p) => p.name === "hold") as { x: number; y: number };
          expect([size, biome, seed, joined(ground, hold)]).toEqual([size, biome, seed, true]);
        }
  });

  it("draws all three classes of landing, and cuts each for the second city to its 15 by 6 hull", () => {
    const rng = createRng(7);
    const drawn = new Set(Array.from({ length: 300 }, () => drawLanding(rng).size));
    expect(drawn).toEqual(new Set(SIZE_CLASSES));
    for (const size of SIZE_CLASSES) {
      const input = { seed: 4, size, biome: "meadow" as const, level: 1 };
      expect(landingFor(2, input).city).toMatchObject({ width: 15, height: 6 });
      expect(landingFor(1, input).city).toMatchObject({ width: 13, height: 6 });
      const ground = landingGround(2, input, true);
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 15; x++) expect([x, y, aboard(ground, x, y)]).toEqual([x, y, true]);
    }
  });

  it("is the same landing for the same seed, and another for another seed", () => {
    const a = city(5);
    const b = city(5);
    const c = city(6);
    for (const w of [a, b, c]) runTo(w, LEGS_PLANT);
    expect(a.atlas).toBe(b.atlas);
    expect(cycleOf(a).landing).not.toEqual(cycleOf(c).landing);
  });

  it("joins citizens aboard at the hatches, two to a tile, up to the berths", () => {
    const world = city();
    step(world, joins(BERTHS + 3));
    const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
    expect(citizens).toHaveLength(BERTHS);
    const perTile = new Map<number, number>();
    for (const a of citizens) {
      expect(aboard(world.atlas, a.x, a.y)).toBe(true);
      const tile = tileAt(world.atlas, a.x, a.y);
      perTile.set(tile, (perTile.get(tile) ?? 0) + 1);
    }
    expect(Math.max(...perTile.values())).toBe(2);
    // The first two came up at the two hatches.
    const hatches = world.atlas.places.filter((p) => p.name.endsWith("hatch"));
    expect(citizens.slice(0, 2).map((a) => ({ x: a.x, y: a.y }))).toEqual(
      expect.arrayContaining(hatches.map((h) => ({ x: h.x, y: h.y }))),
    );
  });
});

describe("the walk home at the default margin", () => {
  // City seed 60, one citizen. On the tick "turn back" first takes charge
  // (5,454) it is on the landing's ground, and monsters that never move or
  // strike are put on all eight tiles round it, so walk_to(hold) finds no way
  // out until it kills one. Until the horde's black (#599) four on the
  // straight sides were enough, and seed 8 showed this. Since then a citizen
  // within 9 steps of the black passes beside monsters, so it slips out
  // between four. Also since then a citizen turns back when the black would
  // cut its way off, which gives it time: the black takes a post's tile and
  // lets it out. Of the first 60 seeds, with a post on each open tile round
  // the citizen, 33 cut through, and only on seed 60 does a citizen without
  // the cut fail to get home. Seed 155 had 27 citizens at a den with its pack on every way out,
  // until dens let their packs out away from citizens (#470) and nothing
  // barred them there any more.
  const DECKHAND = botSources().deckhand as string;
  const CUT =
    /when \(lift_eta[^"]*stalled > 0[^"]*"cut a way home" ->\n {2}[^\n]*attack\(threat_x, threat_y\)\n/;
  const walledIn = (deckhand: string, seed = 60) => {
    const programs = {
      ...CONTENT,
      ...compileBots({ deckhand }, placeConstants(deckMap(1))),
    };
    const kinds = {
      ...BEASTS.kinds,
      post: { hp: 20, damage: 0, windup: 1, recovery: 0, reach: 1 },
    };
    const world = createCity(seed, programs, kinds);
    step(world, joins(1));
    const me = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    const rules = world.programs.deckhand?.rules ?? [];
    const back = rules.indexOf("turn back");
    const cut = rules.indexOf("cut a way home");
    let walled = -1;
    let onGround = false;
    let posts = 0;
    let cuts = 0;
    const winched: boolean[] = [];
    // Through the landing and lift-off, to two ticks into the next cycle.
    let lifted = -1;
    while (lifted < 0 || world.tick < lifted + 2) {
      if (lifted < 0 && cycleOf(world).count > 1) lifted = world.tick;
      for (const e of step(world)) {
        if (e.type === "winch") winched.push(e.stripped);
        if (e.type !== "decide" || e.actor !== me.id) continue;
        if (e.rule === cut) cuts++;
        if (e.rule !== back || walled >= 0) continue;
        walled = world.tick;
        onGround =
          me.moveTicksLeft === 0 && world.atlas.floor[tileAt(world.atlas, me.x, me.y)] !== 1;
        const before = world.actors.length;
        step(
          world,
          AROUND.map(([dx, dy], i) => ({
            type: "spawn" as const,
            name: `Post${i}`,
            program: "still",
            kind: "post",
            x: me.x + dx,
            y: me.y + dy,
          })),
        );
        posts = world.actors.length - before;
      }
    }
    return { walled, onGround, posts, cut: cuts > 0, stripped: winched.filter(Boolean).length };
  };

  it("gets a citizen whose way home monsters bar aboard before lift-off, by cutting through", () => {
    expect(DECKHAND).toMatch(CUT);
    expect(walledIn(DECKHAND)).toEqual({
      walled: 5454,
      onGround: true,
      posts: 8,
      cut: true,
      stripped: 0,
    });
    // Without "cut a way home" it stands there on "turn back" and is hauled
    // aboard stripped, so the eight do bar its way.
    expect(walledIn(DECKHAND.replace(CUT, ""))).toEqual({
      walled: 5454,
      onGround: true,
      posts: 8,
      cut: false,
      stripped: 1,
    });
  });
});

describe("the break and lift-off", () => {
  it("ignores a break outside the siege, and lifts 300 ticks after one inside it", () => {
    const world = city();
    const siege = siegeAt(cycleOf(world));
    const inputs = new Map<number, Input[]>([
      [LEGS_PLANT, [{ type: "break" }]],
      [siege - 2, [{ type: "break" }]],
      [6599, [{ type: "break" }]],
      [6700, [{ type: "break" }]],
    ]);
    const events = runTo(world, 7000, inputs);
    expect(cycleOf(world).broke).toBe(6600);
    const beats = events.filter((e) => e.type === "beat").map((e) => [e.tick, e.beat]);
    expect(beats).toEqual([
      [RAID, "raid"],
      [1700, "transit"],
      [LEGS_PLANT, "legs"],
      [RAMP_DOWN, "peace"],
      [SCOUTS, "scouts"],
      [SIGHTING, "sighting"],
      [MARCH, "march"],
      [6450, "siege"],
      [6600, "break"],
      [6900, "transit"],
    ]);
    expect(world.atlas).toBe(deckGround(1));
  });

  it("breaks 520 ticks into the siege with no input, starts the next cycle 7,800 ticks on and plants 1,800 after that", () => {
    const world = city();
    step(world, joins(15));
    runTo(world, 6969);
    expect(cycleOf(world).broke).toBe(0);
    // Snapshot and resume on the tick before the break and run across it.
    const copy = restore(snapshot(world), null, CONTENT, BEASTS.kinds);
    const events = runTo(world, 6970);
    expect(events.filter((e) => e.type === "beat").map((e) => [e.tick, e.beat])).toEqual([
      [6970, "break"],
    ]);
    expect(cycleOf(world).broke).toBe(siegeAt(cycleOf(world)) + 520);
    runTo(world, 6970 + LIFT_TICKS + 40);
    runTo(copy, world.tick);
    expect(hashWorld(copy)).toBe(hashWorld(world));
    runTo(world, CYCLE_TICKS - 1);
    expect(cycleOf(world).count).toBe(1);
    step(world);
    expect(cycleOf(world).start).toBe(CYCLE_TICKS);
    expect(cycleOf(world).count).toBe(2);
    runTo(world, CYCLE_TICKS + LEGS_PLANT - 1);
    expect(world.atlas).toBe(deckGround(1));
    step(world);
    expect(world.atlas).toBe(groundOf(cycleOf(world), world.tick));
    expect(beat(world)?.beat).toBe("legs");
  });

  it("plants the next landing at 3:00 of the next cycle after a lift at any tick of the siege", () => {
    // One held city runs to the tick before the siege, and each lift is run
    // from a snapshot of it there. The gate takes the siege's first and last
    // ticks and the three round a lift at 13:00; IDLIN_LONG=1 takes every
    // 97th tick of the siege.
    const held = city();
    hold(cycleOf(held));
    const siege = siegeAt(cycleOf(held));
    runTo(held, siege - 1);
    const saved = snapshot(held);
    const atThirteen = CYCLE_TICKS - LIFT_TICKS - siege;
    const afters = LONG
      ? Array.from({ length: Math.ceil(HELD_SIEGE / 97) }, (_, i) => i * 97)
      : [0, atThirteen - 1, atThirteen, atThirteen + 1, HELD_SIEGE - 1];
    for (const after of afters) {
      const world = restore(saved, null, CONTENT, BEASTS.kinds);
      const breakTick = siege + after;
      runTo(world, breakTick, new Map([[breakTick - 1, [{ type: "break" }]]]));
      expect(cycleOf(world).broke).toBe(breakTick);
      const lift = breakTick + LIFT_TICKS;
      const next = Math.max(CYCLE_TICKS, lift);
      runTo(world, next + LEGS_PLANT - 1);
      expect(cycleOf(world).start).toBe(next);
      expect(world.atlas).toBe(deckGround(1));
      step(world);
      expect(beat(world)?.beat).toBe("legs");
      // The transit after a lift is 3:00 at the least.
      expect(world.tick - lift).toBeGreaterThanOrEqual(LEGS_PLANT);
    }
    // The 25 lifts of IDLIN_LONG=1 take about four times as long as the
    // gate's five.
  }, 60_000);

  it("hauls aboard whoever is outside at lift-off, and leaves monsters, blows and flags behind", () => {
    const world = city(2);
    step(world, [
      { type: "spawn", name: "out", program: "still", x: 1, y: 1 },
      { type: "spawn", name: "ramp", program: "still", x: 2, y: 1 },
      { type: "spawn", name: "home", program: "still", x: 3, y: 1 },
      ...joins(1),
    ]);
    runTo(world, RAMP_DOWN + 1);
    const [out, onRamp, home, joined] = world.actors;
    if (!out || !onRamp || !home || !joined) throw new Error("four citizens");
    const { atlas } = world;
    // Out in the yard, and not beside a pocket, where no pack goes.
    const landing = landingFor(1, cycleOf(world).landing);
    const yard = landing.districtAt.findIndex((d, i) => {
      const x = (i % landing.width) + atlas.left;
      const y = Math.floor(i / landing.width) + atlas.top;
      return (
        d === 0 &&
        walkable(atlas, x, y) &&
        terrainOf(atlas, x, y) === "grass" &&
        pocketsAt(world, x, y).length === 0
      );
    });
    out.x = out.fromX = (yard % landing.width) + atlas.left;
    out.y = out.fromY = Math.floor(yard / landing.width) + atlas.top;
    const foot = rampTiles(landing)[0] as { x: number; y: number };
    onRamp.x = onRamp.fromX = foot.x + atlas.left;
    onRamp.y = onRamp.fromY = foot.y + atlas.top;
    expect(terrainOf(atlas, onRamp.x, onRamp.y)).toBe("ramp");
    step(world, [{ type: "go", account: joined.account, words: "guns" }]);
    expect(world.actors.some((x) => x.kind !== ADVENTURER)).toBe(true);
    expect(joined.flag).not.toBe(0);
    const events = runTo(world, 6900, new Map([[6599, [{ type: "break" }]]]));
    expect(world.actors.every((x) => x.kind === ADVENTURER)).toBe(true);
    expect(world.marks).toEqual([]);
    expect(world.arrows).toEqual([]);
    expect(world.atlas).toBe(deckGround(1));
    for (const x of world.actors) {
      expect(aboard(world.atlas, x.x, x.y)).toBe(true);
      expect(x.flag).toBe(0);
      // It may have set off again in the tick of the lift, but only over the deck.
      for (const p of x.path) expect(aboard(world.atlas, p.x, p.y)).toBe(true);
    }
    const winched = events.filter((e) => e.type === "winch");
    expect(winched).toEqual([
      { type: "winch", tick: 6900, actor: out.id, stripped: true },
      { type: "winch", tick: 6900, actor: onRamp.id, stripped: false },
    ]);
    // Snapshot and resume right after the lift: nothing of the landing is left in the state.
    expect(hashWorld(restore(snapshot(world), null, CONTENT, BEASTS.kinds))).toBe(hashWorld(world));
  });
});

describe("lift_eta", () => {
  it("reads 9999 until the sighting, then counts to the siege's start and 300 more", () => {
    const world = city();
    runTo(world, SIGHTING - 1);
    expect(liftEta(world)).toBe(NOT_SIGHTED);
    step(world);
    expect(liftEta(world)).toBe(6450 - SIGHTING + LIFT_TICKS);
    runTo(world, 6500);
    expect(liftEta(world)).toBe(LIFT_TICKS);
    runTo(world, 6601, new Map([[6599, [{ type: "break" }]]]));
    expect(liftEta(world)).toBe(299);
    runTo(world, 6900);
    expect(liftEta(world)).toBe(NOT_SIGHTED);
  });

  it("never reads past the real lift-off", () => {
    const world = city();
    hold(cycleOf(world));
    const inputs = new Map([[7000, [{ type: "break" } as Input]]]);
    for (; world.tick < 7301; ) {
      const eta = liftEta(world);
      if (eta !== NOT_SIGHTED) expect(world.tick + eta).toBeLessThanOrEqual(7301);
      step(world, inputs.get(world.tick) ?? []);
    }
  });
});

describe("saving the city", () => {
  it("resumes from a snapshot in every beat to the same hash", () => {
    const world = city(11);
    step(world, joins(20));
    const inputs = new Map<number, Input[]>([[6599, [{ type: "break" }]]]);
    const ticks = [
      300, 900, 1799, 1800, 1999, 2000, 2500, 4000, 5000, 5800, 6450, 6600, 6899, 6900, 7799, 7800,
    ];
    for (const tick of ticks) {
      runTo(world, tick, inputs);
      const copy = restore(snapshot(world), null, CONTENT, BEASTS.kinds);
      expect(hashWorld(copy)).toBe(hashWorld(world));
      expect(copy.atlas).toBe(world.atlas);
      const ahead = (w: World): string => {
        const runOn = restore(snapshot(w), null, CONTENT, BEASTS.kinds);
        runTo(runOn, tick + 40, inputs);
        return hashWorld(runOn);
      };
      expect(ahead(copy)).toBe(ahead(world));
    }
  });

  it("resumes the second city to the same hash in transit and on each of its landings", () => {
    const resumes = (world: World): void => {
      const copy = restore(snapshot(world), null, world.programs, world.kinds);
      expect(hashWorld(copy)).toBe(hashWorld(world));
      expect(copy.atlas).toBe(world.atlas);
      const end = world.tick + 40;
      runTo(copy, end);
      runTo(world, end);
      expect(hashWorld(copy)).toBe(hashWorld(world));
    };
    const crew = (size: SizeClass): World =>
      crewCity({ seed: 3, city: 2, size, level: CROWDS[2].level, tiers: CROWDS[2][15] });
    // In transit, with nothing on the ground.
    const transit = crew("small");
    runTo(transit, 10);
    expect(transit.atlas).toBe(deckGround(2));
    resumes(transit);
    for (const size of SIZE_CLASSES) {
      const world = crew(size);
      runTo(world, RAMP_DOWN + 200);
      expect(cycleOf(world).city).toBe(2);
      expect(cycleOf(world).landing.size).toBe(size);
      expect(world.plate).not.toBeNull();
      resumes(world);
    }
  });

  it("refuses a snapshot of the camp world with a message that says so", () => {
    const text = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":12');
    expect(() => restore(text, null, CONTENT, BEASTS.kinds)).toThrow(SnapshotError);
    expect(() => restore(text, null, CONTENT, BEASTS.kinds)).toThrow(/camp world/);
    // A city of version 13 had no monsters laid on its landings, and starts again too.
    const city13 = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":13');
    expect(() => restore(city13, null, CONTENT, BEASTS.kinds)).toThrow(
      /version 13 is of a city before monsters were laid.*a new city starts/,
    );
    // Nor did a city of version 14 keep who damaged a monster for how much.
    const city14 = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":14');
    expect(() => restore(city14, null, CONTENT, BEASTS.kinds)).toThrow(
      /version 14 is of a city whose monsters kept no record.*a new city starts/,
    );
    // Nor did a city of version 15 count the turns its dens owed.
    const city15 = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":15');
    expect(() => restore(city15, null, CONTENT, BEASTS.kinds)).toThrow(
      /version 15 is of a city whose dens kept no count.*a new city starts/,
    );
    // Nor did a city of version 16 count the kills on its landings.
    const city16 = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":16');
    expect(() => restore(city16, null, CONTENT, BEASTS.kinds)).toThrow(
      /version 16 is of a city whose landings kept no count.*a new city starts/,
    );
    // Nor did a city of version 17 keep its citizens' hundredths of experience.
    const city17 = snapshot(city()).replace(`"version":${SNAPSHOT_VERSION}`, '"version":17');
    expect(() => restore(city17, null, CONTENT, BEASTS.kinds)).toThrow(
      /version 17 is of a city whose citizens kept no hundredths.*a new city starts/,
    );
  });

  it("refuses a city whose cycle was tampered with", () => {
    const world = city();
    runTo(world, 100);
    // `snapshot` hashes the world as it is given, so the stored hash matches
    // and only the cycle's own check can refuse it.
    cycleOf(world).broke = 50;
    expect(() => restore(snapshot(world), null, CONTENT, BEASTS.kinds)).toThrow(SnapshotError);
  });

  it("refuses a monster on the deck in transit", () => {
    const world = city();
    runTo(world, RAMP_DOWN + 1);
    const { atlas } = world;
    let den: { x: number; y: number } | undefined;
    for (let y = atlas.top + atlas.height - 1; y >= atlas.top && !den; y--)
      for (let x = atlas.left; x < atlas.left + atlas.width && !den; x++)
        if (walkable(atlas, x, y) && terrainOf(atlas, x, y) === "grass" && !actorOn(world, x, y))
          den = { x, y };
    if (!den) throw new Error("a grass tile on the landing");
    step(world, [{ type: "spawn", name: "Wolf", program: "still", kind: "wolf", ...den }]);
    const wolf = world.actors.find((x) => x.kind === "wolf");
    if (!wolf) throw new Error("a wolf");
    runTo(world, 6900, new Map([[6599, [{ type: "break" }]]]));
    expect(world.atlas).toBe(deckGround(1));
    // The lifted city saves and restores; put the wolf back on an empty deck
    // tile and it no longer does.
    expect(() => restore(snapshot(world), null, CONTENT, BEASTS.kinds)).not.toThrow();
    Object.assign(wolf, { x: 6, y: 1, fromX: 6, fromY: 1, path: [] });
    world.actors.push(wolf);
    expect(() => restore(snapshot(world), null, CONTENT, BEASTS.kinds)).toThrow(SnapshotError);
  });
});
