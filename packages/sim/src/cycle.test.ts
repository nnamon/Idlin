// The city's cycle: its beats on their ticks, the landing set down at
// legs-plant and the deck again at lift-off, the next cycle's 0:00, the break
// when the shield's pool runs out or by a test's input, and what lift-off does to whoever
// is outside.
import { describe, expect, it } from "vitest";
import { joined, terrainOf, tileAt, walkable } from "./atlas.ts";
import { wayTo } from "./brain.ts";
import {
  BEATS,
  beatOf,
  breakAt,
  CYCLE_TICKS,
  type Cycle,
  drawLanding,
  hold,
  LEGS_PLANT,
  LIFT_TICKS,
  liftAt,
  MARCH,
  MARCH_TICKS,
  nextStart,
  OPEN_SIEGE,
  RAID,
  RAMP_DOWN,
  readCycle,
  SCOUTS,
  SIGHTING,
  siegeAt,
} from "./cycle.ts";
import {
  BERTHS,
  boardingGround,
  cityOf,
  deckGround,
  deckMap,
  landingFor,
  landingGround,
  rampTiles,
} from "./deck.ts";
import { blackClock, hordeDistance, PRESS } from "./front.ts";
import { BIOMES, SIZE_CLASSES, type SizeClass } from "./landing.ts";
import { AROUND } from "./laying.ts";
import { NEIGHBOURS, type Point, placeConstants } from "./map.ts";
import { frontEta, liftEta, NOT_SIGHTED, wayHome } from "./orders.ts";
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
  homeOf,
  type Input,
  restore,
  SNAPSHOT_VERSION,
  SnapshotError,
  STEP_TICKS,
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
/** Longer than any siege section 1 works out (356 seconds): a held cycle's break by input goes anywhere in it. */
const LONGEST_SIEGE = 2400;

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

const PATROL_PHASES = {
  standing: [0, 0],
  foot: [0, 2],
  turning: [1, 4],
  ground: [0, 0],
} as const;
type RampTraffic = keyof typeof PATROL_PHASES;

const WALK_OUT_ORDERS = [
  [
    [0, "centre_walker"],
    [1, "west_far"],
    [0, "centre_far"],
    [1, "walker"],
  ],
  [
    [1, "centre_far"],
    [0, "centre_walker"],
    [0, "west_far"],
  ],
  [
    [1, "centre_walker"],
    [1, "walker"],
    [0, "walker"],
    [0, "walker"],
  ],
  [
    [0, "west_far"],
    [1, "walker"],
    [1, "centre_far"],
    [0, "centre_walker"],
  ],
  [
    [0, "centre_walker"],
    [0, "walker"],
    [1, "west_far"],
  ],
] as const;

/**
 * Tiles about the ramp's head on the deck: `depth` steps out along the ramp
 * and `lane` steps across it, lane 1 on the left looking out.
 */
function rampFrame(cycle: Cycle) {
  const head = headOf(cycle);
  const atlas = landingGround(cycle.city, cycle.landing, true);
  const outward = NEIGHBOURS.find(
    ([dx, dy]) => terrainOf(atlas, head.x + dx, head.y + dy) === "ramp",
  );
  if (!outward) throw new Error("Ramp needs a connection to the deck");
  const [dx, dy] = outward;
  const at = (lane: number, depth: number): Point => ({
    x: head.x + depth * dx + lane * dy,
    y: head.y + depth * dy - lane * dx,
  });
  return { head, atlas, dx, dy, at };
}

/** Two busy lanes and a clear one, with the rest of the crowd away from the lip. */
function rampPatrols(seed: number, count: number) {
  const cycle = cycleOf(city(seed));
  const { atlas, dx, dy, at } = rampFrame(cycle);
  const { width, height } = cityOf(cycle.city);
  const berths: Point[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (terrainOf(atlas, x + dx, y + dy) !== "ramp") berths.push({ x, y });

  const place = (actor: Actor, point: Point, program: string, wait: number): void => {
    delete actor.rampWaitSince;
    Object.assign(actor, point, {
      fromX: point.x,
      fromY: point.y,
      path: [],
      moveTicksLeft: 0,
      blocked: 0,
      program,
      params: [],
      rule: -1,
      wait,
    });
  };
  const patrol = (lane: number, depth: number): string => {
    const inner = at(lane, 0);
    const outer = at(lane, depth);
    return `when distance(${inner.x}, ${inner.y}) == 0 -> walk_to(${outer.x}, ${outer.y})\notherwise -> walk_to(${inner.x}, ${inner.y})`;
  };
  const goal = at(1, 5);
  const centreGoal = at(0, 5);
  const walk = ({ x, y }: Point): string =>
    `when distance(${x}, ${y}) > 0 -> walk_to(${x}, ${y})\notherwise -> wait(100)`;
  const programs = {
    ...CONTENT,
    ...compileBots({
      west: patrol(1, 1),
      west_ground: patrol(1, 3),
      centre: patrol(0, 1),
      walker: walk(goal),
      centre_walker: walk(centreGoal),
      west_far: walk(at(1, 6)),
      centre_far: walk(at(0, 7)),
    }),
  };
  const initial = createCity(seed, programs, BEASTS.kinds);
  step(initial, joins(count));
  runTo(initial, RAMP_DOWN + 1);
  const saved = snapshot(initial);
  const start = (
    traffic: RampTraffic,
    delays: readonly [number, number] = PATROL_PHASES[traffic],
  ) => {
    const world = restore(saved, null, programs, BEASTS.kinds);
    const [west, centre, walker, ...crowd] = world.actors.filter((a) => a.kind === ADVENTURER);
    if (!west || !centre || !walker || crowd.length !== count - 3)
      throw new Error("Incomplete crowd");
    // Whoever opened a departure window before the snapshot is moved back
    // aboard below, so the scenario starts with the ramp's window closed.
    delete cycleOf(world).rampDeparture;
    place(walker, at(1, 0), "walker", 0);
    switch (traffic) {
      case "standing":
        place(west, at(0, 1), "still", 100);
        place(centre, at(0, 1), "still", 100);
        place(walker, at(0, 0), "centre_walker", 0);
        walker.path = Array.from({ length: 5 }, (_, i) => at(0, i + 1));
        break;
      case "foot":
        place(walker, at(0, 0), "centre_walker", 0);
        walker.path = Array.from({ length: 5 }, (_, i) => at(0, i + 1));
        for (const [actor, lane, delay] of [
          [west, 1, delays[0]],
          [centre, -1, delays[1]],
        ] as const) {
          place(actor, at(lane, 2), "still", 0);
          const from = at(lane, delay ? 3 : 2);
          Object.assign(actor, {
            fromX: from.x,
            fromY: from.y,
            moveTicksLeft: delay,
            path: Array.from({ length: 16 }, (_, i) => at(lane, i % 2 === 0 ? 3 : 2)),
          });
        }
        break;
      case "turning":
        place(west, at(1, 1), "west", delays[0]);
        place(centre, at(0, 0), "centre", delays[1]);
        break;
      case "ground":
        place(west, at(1, 0), "west_ground", delays[0]);
        place(centre, at(0, 0), "centre", delays[1]);
        break;
    }
    for (const [i, actor] of crowd.entries()) place(actor, berths[i >> 1] as Point, "still", 100);
    const clearLane = Array.from({ length: 4 }, (_, depth) =>
      at(traffic === "foot" ? 0 : -1, depth),
    );
    return { world, west, centre, walker, clearLane };
  };
  const wave = (
    orders: (typeof WALK_OUT_ORDERS)[number] = WALK_OUT_ORDERS[0],
    delays: readonly number[] = [],
    direction = 1,
  ) => {
    const fixture = start("ground");
    const citizens = fixture.world.actors.filter((actor) => actor.kind === ADVENTURER);
    const walkers = orders.map(([lane, program], i) => {
      const actor = citizens[i];
      if (!actor) throw new Error("Incomplete wave");
      place(actor, at(direction * lane, 0), program, delays[i] ?? 0);
      return actor;
    });
    return {
      ...fixture,
      walker: walkers[walkers.length - 1] as Actor,
      walkers,
      clearLane: Array.from({ length: 4 }, (_, depth) => at(-direction, depth)),
    };
  };
  return { start, wave, at, goal, programs };
}

function rampDeparture(
  { world, walker, clearLane }: ReturnType<ReturnType<typeof rampPatrols>["start"]>,
  until: number,
  scenario: string,
  afterStep?: () => void,
): number {
  while (world.tick < until) {
    const occupied = world.actors.some(
      (other) =>
        other !== walker &&
        other.kind === ADVENTURER &&
        clearLane.some(
          ({ x, y }) =>
            (other.x === x && other.y === y) ||
            (other.moveTicksLeft > 0 && other.fromX === x && other.fromY === y),
        ),
    );
    expect(occupied, `${scenario}, tick ${world.tick}`).toBe(false);
    step(world);
    afterStep?.();
    if (!onDeck(world, walker.x, walker.y)) return world.tick;
  }
  return Infinity;
}

describe("the cycle's ticks", () => {
  const at = (start: number, broke = 0): Cycle => ({
    city: 1,
    start,
    count: 1,
    landing: { seed: 1, size: "medium", biome: "meadow", level: 1 },
    broke,
  });

  it("puts each beat on section 1's tick", () => {
    const cycle = at(0, 6970);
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
      [6969, "siege"],
      [6970, "break"],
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
    // While the shield stands nothing knows the break ahead: the siege runs
    // on until its pool is empty.
    expect(breakAt(at(0))).toBe(6450 + OPEN_SIEGE);
    expect(beatOf(at(0), 6450 + 20_000).beat).toBe("siege");
    expect(nextStart(at(0))).toBe(6450 + OPEN_SIEGE + LIFT_TICKS);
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
    // A shield may stand any length of siege, and break on any tick of it.
    expect(readCycle(good, s + 6450 + 20_000)).toEqual(good);
    expect(readCycle({ ...good, broke: s + 6450 + 3000 }, s + 6450 + 3100)).not.toBeNull();
    expect(readCycle({ ...good, broke: s + 6449 }, s + 7000)).toBeNull();
    // A held cycle keeps saying so.
    const held: Cycle = { ...good, held: true };
    expect(readCycle(held, s + 6450 + 20_000)).toEqual(held);
    expect(readCycle({ ...held, broke: s + 8000 }, s + 8100)).toEqual({ ...held, broke: s + 8000 });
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
  const patrolFixtures = new Map<number, ReturnType<typeof rampPatrols>>();
  // The focused tests use the same run up to ramp-down. Each start or wave restores it afresh.
  const patrolFixture = (count: number) => {
    const cached = patrolFixtures.get(count);
    if (cached) return cached;
    const fixture = rampPatrols(1, count);
    patrolFixtures.set(count, fixture);
    return fixture;
  };

  it("is the first city's 26 by 8 deck in transit, with two hatches", () => {
    const world = city();
    expect(world.atlas).toBe(deckGround(1));
    expect([world.atlas.width, world.atlas.height]).toEqual([26, 8]);
    expect(world.atlas.walkable).toBe(208);
    const hatches = deckMap(1).tiles.filter((t) => t === deckMap(1).tiles[4 * 26 + 4]);
    expect(hatches).toHaveLength(2);
    expect([cityOf(2).width, cityOf(2).height]).toEqual([30, 8]);
  });

  it("sets the landing down at legs-plant with every deck tile where it was, the ramp up until 3:20", () => {
    const world = city(3);
    runTo(world, LEGS_PLANT - 1);
    const deck = world.atlas;
    step(world);
    const landing = world.atlas;
    expect(landing).not.toBe(deck);
    expect(landing.width * landing.height).toBeGreaterThan(1000);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 26; x++) {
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
    const { at } = rampFrame(cycleOf(city(1)));
    const left = at(1, 6);
    const right = at(-1, 6);
    const walk = ({ x, y }: Point) =>
      `when distance(${x}, ${y}) > 0 -> walk_to(${x}, ${y})\notherwise -> wait(100)`;
    const programs = {
      ...CONTENT,
      ...compileBots({ west: walk(left), east: walk(right) }),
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
    expect([west.x, west.y, east.x, east.y]).toEqual([left.x, left.y, right.x, right.y]);
  });

  it("walks past two stationary citizens on a ramp tile with room beyond", () => {
    const programs = {
      ...CONTENT,
      ...compileBots({ stay: "otherwise -> wait(100)" }),
    };
    const world = createCity(1, programs, BEASTS.kinds);
    const { at } = rampFrame(cycleOf(world));
    step(world, [
      { type: "spawn", name: "Walker", program: "stay", ...at(0, 0) },
      { type: "spawn", name: "West", program: "stay", ...at(1, 0) },
      { type: "spawn", name: "East", program: "stay", ...at(-1, 0) },
    ]);
    runTo(world, RAMP_DOWN + 1);
    const [walker, west, east] = world.actors;
    if (!walker || !west || !east) throw new Error("Three citizens needed");
    const first = at(0, 1);
    expect(terrainOf(world.atlas, first.x, first.y)).toBe("ramp");
    for (const actor of [west, east])
      Object.assign(actor, {
        ...first,
        fromX: first.x,
        fromY: first.y,
        moveTicksLeft: 0,
        path: [],
      });
    const start = at(0, 0);
    Object.assign(walker, {
      ...start,
      fromX: start.x,
      fromY: start.y,
      moveTicksLeft: 0,
      path: [1, 2, 3, 4].map((depth) => at(0, depth)),
    });

    runTo(world, RAMP_DOWN + 31);
    expect({ x: walker.x, y: walker.y }).toEqual(at(0, 4));
  });

  it("spaces returning citizens who share a ground-to-ramp edge after the sighting", () => {
    const world = crewCity({
      seed: 1,
      city: 1,
      size: "small",
      level: 8,
      tiers: [[8, 2]],
      programs: compileBots({ deckhand: "otherwise -> idle" }),
    });
    runTo(world, SIGHTING);
    const [leading, following] = world.actors;
    if (!leading || !following) throw new Error("Two citizens needed");
    // Ground beside the ramp's first tile, and that tile.
    const { at } = rampFrame(cycleOf(world));
    const from = at(2, 1);
    const next = at(1, 1);
    for (const actor of [leading, following]) {
      Object.assign(actor, {
        ...from,
        fromX: from.x,
        fromY: from.y,
        moveTicksLeft: 0,
        path: [next],
      });
    }
    expect(cycleOf(world).rampDeparture).toBeUndefined();
    expect(walkable(world.atlas, from.x, from.y)).toBe(true);
    expect(onDeck(world, from.x, from.y)).toBe(false);
    expect(terrainOf(world.atlas, from.x, from.y)).not.toBe("ramp");
    expect(terrainOf(world.atlas, next.x, next.y)).toBe("ramp");
    step(world);
    const stepped = { ...next, fromX: from.x, fromY: from.y, moveTicksLeft: STEP_TICKS };
    expect(leading).toMatchObject(stepped);
    expect(following).toMatchObject({ ...from, moveTicksLeft: 0 });
    expect(following.path[0]).toEqual(next);
    step(world);
    expect(following).toMatchObject(stepped);
  });

  it("leaves through a clear centre lane while citizens patrol both sides of the ramp", () => {
    const world = city();
    const { at } = rampFrame(cycleOf(world));
    step(world, [
      { type: "spawn", name: "Walker", program: "still", ...at(0, 0) },
      { type: "spawn", name: "West", program: "still", ...at(1, 0) },
      { type: "spawn", name: "East", program: "still", ...at(-1, 0) },
    ]);
    runTo(world, RAMP_DOWN + 1);
    const [walker, west, east] = world.actors;
    if (!walker || !west || !east) throw new Error("Three citizens needed");
    const start = at(0, 0);
    Object.assign(walker, {
      ...start,
      fromX: start.x,
      fromY: start.y,
      moveTicksLeft: 0,
      path: [1, 2, 3, 4, 5].map((depth) => at(0, depth)),
    });
    // Keep both patrols moving for the whole check, two ticks out of phase,
    // between the ramp's far tile and the ground past it.
    for (const [actor, lane, delay] of [
      [west, 1, 0],
      [east, -1, 2],
    ] as const) {
      const from = at(lane, delay ? 3 : 2);
      Object.assign(actor, {
        ...at(lane, 2),
        fromX: from.x,
        fromY: from.y,
        moveTicksLeft: delay,
        path: Array.from({ length: 12 }, (_, i) => at(lane, i % 2 === 0 ? 3 : 2)),
      });
    }
    const lane = (actor: Actor, n: number) =>
      [at(n, 2), at(n, 3)].some((p) => p.x === actor.x && p.y === actor.y);

    let firstStep = 0;
    while (world.tick < RAMP_DOWN + 35) {
      step(world);
      expect([lane(west, 1), lane(east, -1)]).toEqual([true, true]);
      if (!firstStep && (walker.x !== start.x || walker.y !== start.y)) firstStep = world.tick;
    }
    expect(west.path.length).toBeLessThan(6);
    expect(east.path.length).toBeLessThan(6);
    expect(firstStep).toBe(RAMP_DOWN + 2);
    expect({ x: walker.x, y: walker.y }).toEqual(at(0, 5));
  });

  it.each([15, 150])("finds the open lane past two turning patrols with %i citizens", (count) => {
    const { start, at, goal, programs } = patrolFixture(count);
    const { world, west, centre, walker } = start("turning");
    const patrolTiles = [new Set<string>(), new Set<string>()] as const;
    let departure = 0;
    let resumed: World | undefined;
    while (world.tick < RAMP_DOWN + 60) {
      step(world);
      if (resumed) {
        step(resumed);
        expect(hashWorld(resumed)).toBe(hashWorld(world));
      } else if (world.tick === RAMP_DOWN + 4) {
        resumed = restore(snapshot(world), null, programs, BEASTS.kinds);
      }
      for (const [i, patrol, lane] of [
        [0, west, 1],
        [1, centre, 0],
      ] as const) {
        const deck = at(lane, 0);
        const lip = at(lane, 1);
        expect([deck, lip]).toContainEqual({ x: patrol.x, y: patrol.y });
        if (world.tick > RAMP_DOWN + 25) patrolTiles[i].add(`${patrol.x},${patrol.y}`);
      }
      if (!departure && !onDeck(world, walker.x, walker.y)) departure = world.tick;
    }
    expect(patrolTiles.map((tiles) => tiles.size)).toEqual([2, 2]);
    expect(departure).toBeGreaterThan(RAMP_DOWN);
    expect(departure).toBeLessThanOrEqual(RAMP_DOWN + 25);
    expect(walker).toMatchObject(goal);
  });

  it.each([15, 150])(
    "a patrol reaching open ground cannot hold the free lane with %i citizens",
    (count) => {
      const { start, at, goal } = patrolFixture(count);
      const fixture = start("ground");
      const { world, west, walker } = fixture;
      const departure = rampDeparture(fixture, RAMP_DOWN + 60, `${count} citizens, ground patrol`);
      expect(departure).toBe(RAMP_DOWN + 23);
      const ground = at(1, 3);
      let groundVisits = Number(west.x === ground.x && west.y === ground.y);
      while (world.tick < RAMP_DOWN + 85) {
        step(world);
        if (west.x === ground.x && west.y === ground.y && west.moveTicksLeft === STEP_TICKS)
          groundVisits++;
      }
      expect(groundVisits).toBeGreaterThanOrEqual(2);
      expect(walker).toMatchObject(goal);
    },
  );

  it.each([15, 150])("admits the fourth of four walkers with %i citizens", (count) => {
    const { wave, programs } = patrolFixture(count);
    const fixture = wave();
    const { world, walkers } = fixture;
    const departed: number[] = [];
    let resumed: World | undefined;
    const deadline = RAMP_DOWN + 3 + 24;
    const departure = rampDeparture(fixture, deadline, `${count} citizens, four walkers`, () => {
      for (const [i, walker] of walkers.entries()) {
        if (!onDeck(world, walker.x, walker.y)) departed[i] ??= world.tick;
      }
      if (resumed) {
        step(resumed);
        expect(hashWorld(resumed)).toBe(hashWorld(world));
      } else if (world.tick === RAMP_DOWN + 20) {
        resumed = restore(snapshot(world), null, programs, BEASTS.kinds);
      }
    });
    expect(departure).toBeLessThanOrEqual(deadline);
    expect(departed).toEqual([2003, 2015, 2027, 2027]);
  });

  // In orders 1 and 2 the last walker's way to its goal crosses the lip into
  // lane 1 before the ramp, so it is held once it gets there; in order 4 it
  // is held where it starts and steps across to the clear lane.
  it.each([
    [15, 1, 7, [2003, 2015, 2027], [1]],
    [150, 1, 7, [2003, 2015, 2027], [1]],
    [15, 2, 7, [2003, 2015, 2031, 2031], [1, 0]],
    [150, 2, 7, [2003, 2015, 2031, 2031], [1, 0]],
    [15, 4, 3, [2003, 2015, 2027], [0, -1]],
    [150, 4, 3, [2003, 2015, 2027], [0, -1]],
  ] as const)(
    "admits the last walker from %i citizens in order %i",
    (count, order, hold, entries, lips) => {
      const { wave, programs, at } = patrolFixture(count);
      const { world, walkers, walker, clearLane } = wave(WALK_OUT_ORDERS[order]);
      let firstHold: number | undefined;
      let destination: Point | undefined;
      const departed = new Map<number, number>();
      const lipSteps: Point[] = [];
      let resumed: World | undefined;
      while (world.tick < RAMP_DOWN + 62) {
        step(world);
        if (firstHold === undefined && walker.rampWaitSince !== undefined) {
          firstHold = walker.rampWaitSince;
          destination = walker.path.at(-1);
        }
        if (resumed) {
          step(resumed);
          expect(hashWorld(resumed)).toBe(hashWorld(world));
        } else if (world.tick === RAMP_DOWN + 24) {
          resumed = restore(snapshot(world), null, programs, BEASTS.kinds);
        }
        const ramp = new Set<string>();
        for (const citizen of walkers) {
          const { id, x, y, fromX, fromY, moveTicksLeft } = citizen;
          if (onDeck(world, x, y)) {
            if (citizen === walker && moveTicksLeft === STEP_TICKS && onDeck(world, fromX, fromY)) {
              lipSteps.push({ x, y });
              // A step across the lip keeps the walk's end.
              destination ??= walker.path.at(-1);
              expect(walker.path.at(-1)).toEqual(destination);
            }
            continue;
          }
          if (!departed.has(id)) departed.set(id, world.tick);
          if (terrainOf(world.atlas, x, y) !== "ramp") continue;
          const tile = `${x},${y}`;
          expect(ramp.has(tile), `tick ${world.tick}, ramp tile ${tile}`).toBe(false);
          ramp.add(tile);
        }
      }
      expect(firstHold).toBe(RAMP_DOWN + hold);
      expect((departed.get(walker.id) ?? Infinity) - (firstHold ?? 0)).toBeLessThanOrEqual(24);
      expect(walkers.map(({ id }) => departed.get(id))).toEqual(entries);
      expect(lipSteps).toEqual(lips.map((lane) => at(lane, 0)));
      expect(clearLane[0]).toEqual(at(-1, 0));
      expect(walkers.every(({ x, y }) => !aboard(world.atlas, x, y))).toBe(true);
    },
  );

  it.each([15, 150])(
    "starts the sideways approach while a chilled patrol clears with %i citizens",
    (count) => {
      const fixture = patrolFixture(count).start("ground");
      fixture.west.status.chill = 90;
      const deadline = RAMP_DOWN + 3 + 24;
      const departure = rampDeparture(fixture, deadline, `${count} citizens, chilled patrol`);
      expect(departure).toBeLessThanOrEqual(deadline);
    },
  );

  const sweepSeeds = LONG ? Array.from({ length: 12 }, (_, i) => i + 1) : [1, 8];
  it.each(sweepSeeds)(
    "admits waiting walkers while a ramp lane stays clear, seed %i",
    (seed) => {
      const counts = LONG ? [3, 15, 75, 150] : [15, 150];
      const phases = Array.from({ length: 25 }, (_, i) => [Math.floor(i / 5), i % 5] as const);
      const patterns = Object.keys(PATROL_PHASES) as RampTraffic[];
      for (const count of counts) {
        const { start, wave } = seed === 1 ? patrolFixture(count) : rampPatrols(seed, count);
        for (const pattern of patterns) {
          for (const phase of LONG && pattern !== "standing" ? phases : [PATROL_PHASES[pattern]]) {
            const scenario = `seed ${seed}, ${count} citizens, ${pattern}, waits ${phase}`;
            const departure = rampDeparture(start(pattern, phase), RAMP_DOWN + 25, scenario);
            expect(departure, scenario).toBeLessThanOrEqual(RAMP_DOWN + 25);
          }
        }
        for (const [index, phase] of (LONG
          ? phases
          : [[0, 4] as const, [0, 0] as const]
        ).entries()) {
          const orders =
            count < 4
              ? WALK_OUT_ORDERS[1]
              : (WALK_OUT_ORDERS[index % WALK_OUT_ORDERS.length] ?? WALK_OUT_ORDERS[0]);
          const waits = [0, 0, ...phase];
          const { world, walkers } = wave(orders, waits, index % 2 === 0 ? 1 : -1);
          const departed: number[] = [];
          const held: number[] = [];
          // A walker can reach the lip after its first decision. Time its
          // first hold there and let the sweep observe the resulting deadline.
          while (world.tick < RAMP_DOWN + 62 && departed.filter(Boolean).length < walkers.length) {
            step(world);
            for (const [i, walker] of walkers.entries()) {
              if (walker.rampWaitSince !== undefined) held[i] ??= walker.rampWaitSince;
              if (!onDeck(world, walker.x, walker.y)) departed[i] ??= world.tick;
            }
          }
          for (const [i] of walkers.entries()) {
            const scenario = `seed ${seed}, ${count} citizens, group ${index}, waits ${phase}, walker ${i + 1}`;
            expect(departed[i] ?? Infinity, scenario).toBeLessThanOrEqual(
              (held[i] ?? RAMP_DOWN + 3 + (waits[i] ?? 0)) + 24,
            );
          }
        }
      }
    },
    LONG ? 120_000 : 10_000,
  );

  it("keeps the wait on a clear lane through a second departure and a snapshot", () => {
    const { start, at, programs } = patrolFixture(15);
    const fixture = start("ground");
    const { world, west, centre, walker } = fixture;
    for (const [actor, lane] of [
      [west, 1],
      [centre, 0],
      [walker, -1],
    ] as const) {
      const lip = at(lane, 0);
      Object.assign(actor, lip, {
        fromX: lip.x,
        fromY: lip.y,
        path: Array.from({ length: 5 }, (_, i) => at(lane, i + 1)),
      });
    }
    centre.status.chill = 50;
    runTo(world, RAMP_DOWN + 19);
    expect(onDeck(world, centre.x, centre.y)).toBe(false);
    expect(onDeck(world, walker.x, walker.y)).toBe(true);
    // The chilled centre walker starts down inside west's window and shares it.
    expect(cycleOf(world).rampDeparture).toBe(RAMP_DOWN + 2);
    expect(walker.rampWaitSince).toBe(RAMP_DOWN + 2);
    const resumed = restore(snapshot(world), null, programs, BEASTS.kinds);
    const departure = rampDeparture(fixture, RAMP_DOWN + 40, "staggered departures");
    expect(departure).toBe(RAMP_DOWN + 26);
    // Resuming a wait must preserve the original departure deadline.
    runTo(resumed, departure);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });

  it("starts six walkers down three lanes together, not one after another", () => {
    const world = city(1);
    const { at } = rampFrame(cycleOf(world));
    const lanes = [-1, 0, 1, -1, 0, 1];
    step(
      world,
      lanes.map((lane, i) => ({
        type: "spawn" as const,
        name: `Walker${i}`,
        program: "still",
        ...at(lane, i < 3 ? 0 : -1),
      })),
    );
    runTo(world, RAMP_DOWN + 1);
    const walkers = world.actors.filter((actor) => actor.kind === ADVENTURER);
    expect(walkers).toHaveLength(6);
    const goals = lanes.map((lane, i) => at(lane, i < 3 ? 6 : 5));
    for (const [i, walker] of walkers.entries()) {
      const lane = lanes[i] as number;
      const goal = goals[i] as Point;
      expect(walkable(world.atlas, goal.x, goal.y)).toBe(true);
      const start = at(lane, 0);
      Object.assign(walker, {
        ...start,
        fromX: start.x,
        fromY: start.y,
        moveTicksLeft: 0,
        wait: 100,
        path: Array.from({ length: i < 3 ? 6 : 5 }, (_, depth) => at(lane, depth + 1)),
      });
    }
    const started: number[] = [];
    while (world.tick < RAMP_DOWN + 80) {
      step(world);
      const ramp = new Set<string>();
      for (const [i, walker] of walkers.entries()) {
        if (!onDeck(world, walker.x, walker.y)) started[i] ??= world.tick;
        if (terrainOf(world.atlas, walker.x, walker.y) !== "ramp") continue;
        const tile = `${walker.x},${walker.y}`;
        expect(ramp.has(tile), `tick ${world.tick}, ramp tile ${tile}`).toBe(false);
        ramp.add(tile);
      }
    }
    // The first walker's window holds the other lanes while it and the one
    // behind it go down. Once it runs out, the walkers it held start together
    // rather than each opening a window over the rest (#867), which took them
    // down one every 12 ticks, the last at RAMP_DOWN + 62.
    expect(started).toEqual([2, 14, 26, 26, 30, 38].map((t) => RAMP_DOWN + t));
    expect(walkers.map(({ x, y }) => ({ x, y }))).toEqual(goals);
  });

  // Seed 1 used to drain the lip single file and run past the scouts with 9
  // aboard (#867). The long sweep takes 40 seeds.
  const fullDeckSeeds = LONG ? Array.from({ length: 40 }, (_, i) => i + 1) : [1];
  it.each(fullDeckSeeds)(
    "keeps a full deck leaving in separate ramp steps through the scouts, seed %i",
    (seed) => {
      const world = city(seed);
      step(world, joins(150));
      runTo(world, RAMP_DOWN - 1);
      const departed = new Set<number>();
      let mostSharing = 0;
      while (world.tick < SCOUTS) {
        step(world);
        const moving = new Map<string, number>();
        for (const actor of world.actors) {
          if (actor.kind !== ADVENTURER || actor.moveTicksLeft === 0) continue;
          const { x, y, fromX, fromY, moveTicksLeft, id } = actor;
          const from = terrainOf(world.atlas, fromX, fromY);
          const to = terrainOf(world.atlas, x, y);
          if (to === "ramp" && onDeck(world, fromX, fromY)) departed.add(id);
          if (from !== "ramp" && to !== "ramp") continue;
          const edge = `${fromX},${fromY}:${x},${y}:${moveTicksLeft}`;
          const sharing = (moving.get(edge) ?? 0) + 1;
          moving.set(edge, sharing);
          mostSharing = Math.max(mostSharing, sharing);
        }
      }
      expect(mostSharing).toBe(1);
      expect(departed.size).toBe(150);
    },
    60_000,
  );

  it("joins every walkable tile to the hold with the ramp down, on every size and biome", () => {
    for (const size of SIZE_CLASSES)
      for (const biome of BIOMES)
        for (const seed of [1, 2]) {
          const ground = landingGround(1, { seed, size, biome, level: 1 }, true);
          const hold = ground.places.find((p) => p.name === "hold") as { x: number; y: number };
          expect([size, biome, seed, joined(ground, hold)]).toEqual([size, biome, seed, true]);
        }
  });

  it("draws all three classes of landing, and cuts each for the second city to its 30 by 8 hull", () => {
    const rng = createRng(7);
    const drawn = new Set(Array.from({ length: 300 }, () => drawLanding(rng).size));
    expect(drawn).toEqual(new Set(SIZE_CLASSES));
    for (const size of SIZE_CLASSES) {
      const input = { seed: 4, size, biome: "meadow" as const, level: 1 };
      expect(landingFor(2, input).city).toMatchObject({ width: 30, height: 8 });
      expect(landingFor(1, input).city).toMatchObject({ width: 26, height: 8 });
      const ground = landingGround(2, input, true);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 30; x++) expect([x, y, aboard(ground, x, y)]).toEqual([x, y, true]);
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
    const hatches = world.atlas.places.filter((p) => terrainOf(world.atlas, p.x, p.y) === "hatch");
    expect(citizens.slice(0, 2).map((a) => ({ x: a.x, y: a.y }))).toEqual(
      expect.arrayContaining(hatches.map((h) => ({ x: h.x, y: h.y }))),
    );
  });
});

describe("the walk home at a margin of 110", () => {
  // On seed 8 (seed 10 before the land's edge, #891), as the citizen turns
  // back with no monster within 5 tiles and
  // the black more than 9 away, stationary monsters fill the eight tiles
  // around it. It cuts through, or waits until the black takes the ground
  // under them and walks home across the black. Two rules cut through: one
  // strikes the monster on its way home, the other the nearest monster after
  // a walk home got nowhere.
  const DECKHAND = botSources().deckhand as string;
  const CUT =
    /when [^"]*stalled > 0[^"]*"cut a way home" ->\n {2}[^\n]*attack\(threat_x, threat_y\)\n/;
  const CLEAR =
    /when [^"]*bar_distance == 1 as "clear the way home" ->\n {2}attack\(bar_x, bar_y\)\n/;
  const walledIn = (deckhand: string) => {
    const programs = {
      ...CONTENT,
      ...compileBots({ deckhand }, placeConstants(deckMap(1))),
    };
    const kinds = {
      ...BEASTS.kinds,
      post: { hp: 20, damage: 0, windup: 1, recovery: 0, reach: 1 },
    };
    const world = createCity(8, programs, kinds);
    step(world, joins(1));
    const me = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    // At a margin of 110 it turns back at tick 4927 with no monster within 5
    // tiles and the black far off; at 30 a monster stood 2 tiles away.
    step(world, [{ type: "param", account: me.account, name: "margin", value: "110" }]);
    const rules = world.programs.deckhand?.rules ?? [];
    const back = rules.indexOf("turn back");
    const cut = [rules.indexOf("cut a way home"), rules.indexOf("clear the way home")];
    let walled = -1;
    let onGround = false;
    let posts = 0;
    let walls = 0;
    let cuts = 0;
    let downs = 0;
    let onBlack = false;
    const winched: boolean[] = [];
    // Through the landing and lift-off, to two ticks into the next cycle.
    let lifted = -1;
    while (lifted < 0 || world.tick < lifted + 2) {
      if (lifted < 0 && cycleOf(world).count > 1) lifted = world.tick;
      for (const e of step(world)) {
        if (e.type === "winch") winched.push(true);
        if (e.type === "down" && e.actor === me.id && walled >= 0) downs++;
        if (e.type !== "decide" || e.actor !== me.id) continue;
        if (cut.includes(e.rule)) cuts++;
        if (e.rule !== back || walled >= 0 || hordeDistance(world, me) < PRESS) continue;
        const near = world.actors.some(
          (a) =>
            a.kind !== ADVENTURER &&
            a.hp > 0 &&
            Math.max(Math.abs(a.x - me.x), Math.abs(a.y - me.y)) <= 5,
        );
        if (near) continue;
        walled = world.tick;
        // It takes its first step home on the tick it turns back, so it may
        // be partway into a step; its tile is already the one it steps onto.
        onGround = world.atlas.floor[tileAt(world.atlas, me.x, me.y)] !== 1;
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
        // A tile round it that no post could go on is rock or water, and
        // walls it in as well as a post would.
        walls = AROUND.filter(([dx, dy]) => {
          const x = me.x + dx;
          const y = me.y + dy;
          return !walkable(world.atlas, x, y) || actorOn(world, x, y)?.kind === "post";
        }).length;
      }
      const black = walled >= 0 && lifted < 0 ? blackClock(world) : null;
      if (black && black(me.x, me.y) <= world.tick) onBlack = true;
    }
    return {
      walled,
      onGround,
      posts,
      walls,
      cut: cuts > 0,
      onBlack,
      downs,
      stripped: winched.filter(Boolean).length,
    };
  };

  it("gets a citizen whose way home monsters bar aboard before lift-off by cutting through, off the black", () => {
    expect(DECKHAND).toMatch(CUT);
    expect(DECKHAND).toMatch(CLEAR);
    const withCut = walledIn(DECKHAND);
    expect(withCut).toMatchObject({
      onGround: true,
      cut: true,
      onBlack: false,
      downs: 0,
      stripped: 0,
    });
    expect(withCut.posts).toBeGreaterThan(0);
    expect(withCut.walls).toBe(AROUND.length);
    // Both runs reach the same trap. Without the rules it waits for the
    // black, which may put it down before it walks home across it.
    const without = walledIn(DECKHAND.replace(CUT, "").replace(CLEAR, ""));
    expect({ ...without, downs: 0 }).toEqual({ ...withCut, cut: false, onBlack: true });
  });
});

describe("the walk home through a ring of monsters (#860)", () => {
  // The trap above, on seed 8: as the citizen turns back, posts that stand
  // still and never strike fill the eight tiles round it. The first post,
  // the nearest enemy (`threat_x`), stands behind it; another stands on the
  // next step of its way home. Two rules used to undo each other here: "cut
  // a way home" struck once, which set `stalled` back to 0, so "turn back"
  // walked again, got nowhere and stood for a pause, and "cut a way home"
  // struck again, at the nearest post rather than the one in the way. A blow
  // knocks a post back, which opens the way.
  const DECKHAND = botSources().deckhand as string;
  const CLEAR =
    /when [^"]*bar_distance == 1 as "clear the way home" ->\n {2}attack\(bar_x, bar_y\)\n/;
  const ringed = (deckhand: string) => {
    const programs = {
      ...CONTENT,
      ...compileBots({ deckhand }, placeConstants(deckMap(1))),
    };
    const kinds = {
      ...BEASTS.kinds,
      post: { hp: 100_000, damage: 0, windup: 1, recovery: 0, reach: 1 },
    };
    const world = createCity(8, programs, kinds);
    step(world, joins(1));
    const me = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    // The margin of the trap above.
    step(world, [{ type: "param", account: me.account, name: "margin", value: "110" }]);
    const rules = world.programs.deckhand?.rules ?? [];
    const named = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") ?? -1;
    const margin = me.params[named] as number;
    let walled = -1;
    let held = -1;
    let walls = 0;
    let at: Point = me;
    let way: Point = me;
    let behind: Point = me;
    const decided: string[] = [];
    const blows: (readonly Point[])[] = [];
    // Deckhand turns back once `front_eta` comes under its margin and the walk
    // home. The walk home gets shorter as it goes, so one that turns back on
    // that line can step back over it; then it is not going home, and strikes
    // the nearest post as any citizen would until the line comes round again.
    // Only what it does on its way home counts.
    const homeward = (): boolean => frontEta(world) < 10 * margin + wayHome(world, me);
    // From the tick it is ringed until it steps off its tile, or 600 ticks.
    while (held < 0 && (walled < 0 || world.tick < walled + 600) && world.tick < 2 * CYCLE_TICKS) {
      for (const e of step(world)) {
        if (held >= 0) continue;
        if (e.type === "attack" && e.actor === me.id && walled >= 0 && homeward())
          blows.push(e.tiles);
        if (e.type !== "decide" || e.actor !== me.id) continue;
        if (walled >= 0 && homeward()) decided.push(rules[e.rule] ?? "");
        if (rules[e.rule] !== "turn back" || walled >= 0 || hordeDistance(world, me) < PRESS)
          continue;
        if (world.atlas.floor[tileAt(world.atlas, me.x, me.y)] === 1) continue;
        const near = world.actors.some(
          (a) =>
            a.kind !== ADVENTURER &&
            a.hp > 0 &&
            Math.max(Math.abs(a.x - me.x), Math.abs(a.y - me.y)) <= 5,
        );
        if (near) continue;
        walled = world.tick;
        at = { x: me.x, y: me.y };
        way = wayTo(world, me, homeOf(world))[0] as Point;
        behind = { x: 2 * me.x - way.x, y: 2 * me.y - way.y };
        const ring = AROUND.map(([dx, dy]) => ({ x: me.x + dx, y: me.y + dy })).filter(
          (p) => p.x !== behind.x || p.y !== behind.y,
        );
        step(
          world,
          [behind, ...ring].map((p, i) => ({
            type: "spawn" as const,
            name: `Post${i}`,
            program: "still",
            kind: "post",
            x: p.x,
            y: p.y,
          })),
        );
        // Rock or water where no post could go walls it in as well.
        walls = AROUND.filter(([dx, dy]) => {
          const x = me.x + dx;
          const y = me.y + dy;
          return !walkable(world.atlas, x, y) || actorOn(world, x, y)?.kind === "post";
        }).length;
      }
      if (walled >= 0 && (me.x !== at.x || me.y !== at.y)) held = world.tick - walled;
    }
    const on = (p: Point) => (tiles: readonly Point[]) =>
      tiles.some((t) => t.x === p.x && t.y === p.y);
    return {
      walled,
      held,
      posts: world.actors.filter((a) => a.kind === "post").length,
      walls,
      // The decisions while it stood ringed, less the walk that took it out.
      decided: decided.slice(0, -1),
      blows: blows.length,
      atWay: blows.filter(on(way)).length,
      atBehind: blows.filter(on(behind)).length,
    };
  };

  it("strikes the monster on its way home, blow after blow, and not the nearest one beside it", () => {
    expect(DECKHAND).toMatch(CLEAR);
    const fixed = ringed(DECKHAND);
    expect(fixed.walled).toBeGreaterThan(0);
    expect(fixed.posts).toBeGreaterThan(0);
    expect(fixed.walls).toBe(AROUND.length);
    expect(fixed.held).toBeGreaterThan(0);
    expect(fixed.blows).toBeGreaterThan(0);
    expect(new Set(fixed.decided)).toEqual(new Set(["clear the way home"]));
    expect(fixed.atWay).toBe(fixed.blows);
    expect(fixed.atBehind).toBe(0);
    // Without the rule, the walk and the blow at the nearest post take turns,
    // and it stands ringed for longer.
    const before = ringed(DECKHAND.replace(CLEAR, ""));
    expect(before.walled).toBe(fixed.walled);
    expect(before.decided).toContain("turn back");
    expect(before.decided).toContain("cut a way home");
    expect(before.atBehind).toBeGreaterThan(0);
    expect(before.held < 0 || before.held > fixed.held).toBe(true);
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

  it("breaks on the tick the shield's pool runs out with no input, starts the next cycle at 13:00 or lift-off and plants 1,800 after that", () => {
    const world = city();
    step(world, joins(15));
    const siege = siegeAt(cycleOf(world));
    runTo(world, siege + 100);
    expect(cycleOf(world).broke).toBe(0);
    // Snapshot and resume mid-siege and run across the break.
    const copy = restore(snapshot(world), null, CONTENT, BEASTS.kinds);
    let breaks: [number, string][] = [];
    let before = world.shield?.pool ?? 0;
    while (cycleOf(world).broke === 0 && world.tick < siege + LONGEST_SIEGE) {
      before = world.shield?.pool ?? 0;
      breaks = runTo(world, world.tick + 1)
        .filter((e) => e.type === "beat")
        .map((e) => [e.tick, e.beat]);
    }
    const broke = cycleOf(world).broke;
    expect(broke).toBeGreaterThan(siege + 100);
    expect(breaks).toEqual([[broke, "break"]]);
    expect(before).toBeGreaterThan(0);
    expect(world.shield?.pool).toBe(0);
    runTo(world, broke + LIFT_TICKS + 40);
    runTo(copy, world.tick);
    expect(hashWorld(copy)).toBe(hashWorld(world));
    const next = Math.max(CYCLE_TICKS, broke + LIFT_TICKS);
    runTo(world, next - 1);
    expect(cycleOf(world).count).toBe(1);
    step(world);
    expect(cycleOf(world).start).toBe(next);
    expect(cycleOf(world).count).toBe(2);
    runTo(world, next + LEGS_PLANT - 1);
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
      ? Array.from({ length: Math.ceil(LONGEST_SIEGE / 97) }, (_, i) => i * 97)
      : [0, atThirteen - 1, atThirteen, atThirteen + 1, LONGEST_SIEGE - 1];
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
    // The ramp stays under the citizen on it, who walks aboard.
    expect(world.atlas).toBe(boardingGround(1, landing.rampSide));
    // On the lift-off tick it takes its first step off the ramp.
    expect(terrainOf(world.atlas, onRamp.fromX, onRamp.fromY)).toBe("ramp");
    expect(onRamp.moveTicksLeft).toBeGreaterThan(0);
    for (const x of world.actors) {
      expect(aboard(world.atlas, x.x, x.y)).toBe(true);
      expect(x.flag).toBe(0);
      // It may have set off again in the tick of the lift, but only over the deck.
      for (const p of x.path) expect(aboard(world.atlas, p.x, p.y)).toBe(true);
    }
    const winched = events.filter((e) => e.type === "winch" && e.tick === 6900);
    expect(winched).toEqual([{ type: "winch", tick: 6900, actor: out.id }]);
    // Snapshot and resume with the lift-off lines out.
    expect(hashWorld(restore(snapshot(world), null, CONTENT, BEASTS.kinds))).toBe(hashWorld(world));
    runTo(world, 6930);
    expect(world.atlas).toBe(deckGround(1));
    expect(terrainOf(world.atlas, onRamp.x, onRamp.y)).toBe("deck");
  });
});

describe("lift_eta", () => {
  it("reads 9999 until the sighting, then past the siege's start and 300 more, and counts down from the break", () => {
    const world = city();
    runTo(world, SIGHTING - 1);
    expect(liftEta(world)).toBe(NOT_SIGHTED);
    step(world);
    // From the sighting it runs the siege forward from a full pool.
    expect(liftEta(world)).toBeGreaterThan(6450 - SIGHTING + LIFT_TICKS);
    expect(liftEta(world)).toBeLessThan(NOT_SIGHTED);
    runTo(world, 6500);
    expect(liftEta(world)).toBeGreaterThan(LIFT_TICKS);
    runTo(world, 6601, new Map([[6599, [{ type: "break" }]]]));
    expect(liftEta(world)).toBe(299);
    runTo(world, 6900);
    expect(liftEta(world)).toBe(NOT_SIGHTED);
  });

  it("never reads past the real lift-off", () => {
    const world = city();
    const cycle = cycleOf(world);
    const reads: [number, number][] = [];
    while (cycle.broke === 0 || world.tick < liftAt(cycle)) {
      const eta = liftEta(world);
      if (eta !== NOT_SIGHTED) reads.push([world.tick, eta]);
      step(world);
    }
    expect(reads.length).toBeGreaterThan(2000);
    for (const [tick, eta] of reads)
      expect(tick + eta, `tick ${tick}`).toBeLessThanOrEqual(liftAt(cycle));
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
