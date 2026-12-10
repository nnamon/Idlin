// What lift-off leaves behind (#924): the monsters still on the landing fall
// back to the horde's gaps over ticks and leave the world there, and the
// citizens on the ramp walk to their berths, both as state the world steps and
// saves.
import { describe, expect, it } from "vitest";
import { terrainOf, tileAt } from "./atlas.ts";
import { type Cycle, LEGS_PLANT, liftAt, RAMP_DOWN } from "./cycle.ts";
import { boardingGround, deckGround, landingFor, rampTiles } from "./deck.ts";
import type { Landing } from "./landing.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { type Retreating, readRetreat, retreatStep } from "./retreat.ts";
import { slowed } from "./status.ts";
import { compileBots } from "./tactics.ts";
import { campMonsters, putMonster, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  createCity,
  hashWorld,
  type Input,
  restore,
  STEP_TICKS,
  snapshot,
  step,
  stepTicks,
  type World,
  type WorldEvent,
} from "./world.ts";

const PROGRAMS = shippedPrograms();
const BEASTS = campMonsters();
const STILL = compileBots({ still: 'otherwise as "stand" -> wait(100)' });
const CONTENT = { ...PROGRAMS, ...BEASTS.programs, ...STILL };

const cycleOf = (world: World): Cycle => world.cycle as Cycle;

function runTo(
  world: World,
  tick: number,
  inputs: ReadonlyMap<number, readonly Input[]> = new Map(),
): WorldEvent[] {
  const events: WorldEvent[] = [];
  while (world.tick < tick) events.push(...step(world, inputs.get(world.tick) ?? []));
  return events;
}

/** A landing tile in world coordinates. */
const toWorld = (world: World, p: Point): Point => ({
  x: p.x + world.atlas.left,
  y: p.y + world.atlas.top,
});

/** The gaps' tiles in world coordinates, as `x,y`. */
const gapKeys = (world: World, landing: Landing): Set<string> =>
  new Set(
    landing.entries.flatMap((e) =>
      e.gap.map((g) => {
        const w = toWorld(world, g);
        return `${w.x},${w.y}`;
      }),
    ),
  );

/** The steps from (x, y) to the nearest gap tile a monster may cross, by Manhattan distance. */
const gapDistance = (gaps: Set<string>, x: number, y: number): number => {
  let best = Number.POSITIVE_INFINITY;
  for (const key of gaps) {
    const [gx, gy] = key.split(",").map(Number) as [number, number];
    best = Math.min(best, Math.abs(gx - x) + Math.abs(gy - y));
  }
  return best;
};

/**
 * A city on seed 2 just before lift-off, with one citizen on the ramp's outer
 * tile, one out in the yard, and wolves on the landing: one on a gap, one a
 * long walk from every gap, and one beside the ramp. The break comes at 6599,
 * so lift-off is at 6900.
 */
function beforeLift() {
  const world = createCity(2, CONTENT, BEASTS.kinds);
  step(world, [
    { type: "spawn", name: "ramp", program: "still", x: 1, y: 1 },
    { type: "spawn", name: "out", program: "still", x: 2, y: 1 },
  ]);
  runTo(world, RAMP_DOWN + 1);
  const [onRamp, out] = world.actors as [Actor, Actor];
  const landing = landingFor(cycleOf(world).city, cycleOf(world).landing);
  const { city } = landing;
  // The ramp tile furthest from the hull, two steps from the deck.
  const outer = [...rampTiles(landing)].sort((a, b) => {
    const off = (p: Point) =>
      Math.max(city.x - p.x, p.x - (city.x + city.width - 1), 0) +
      Math.max(city.y - p.y, p.y - (city.y + city.height - 1), 0);
    return off(b) - off(a);
  })[0] as Point;
  const r = toWorld(world, outer);
  onRamp.x = onRamp.fromX = r.x;
  onRamp.y = onRamp.fromY = r.y;
  expect(terrainOf(world.atlas, r.x, r.y)).toBe("ramp");
  runTo(world, 6899, new Map([[6599, [{ type: "break" }]]]));
  expect(liftAt(cycleOf(world))).toBe(6900);
  // Still on the ramp, standing, at the tick before lift-off.
  onRamp.x = onRamp.fromX = r.x;
  onRamp.y = onRamp.fromY = r.y;
  onRamp.moveTicksLeft = 0;
  onRamp.path = [];
  const gaps = gapKeys(world, landing);
  const { atlas } = world;
  const open: Point[] = [];
  for (let y = 0; y < landing.height; y++)
    for (let x = 0; x < landing.width; x++) {
      const w = toWorld(world, { x, y });
      if (atlas.open[tileAt(atlas, w.x, w.y)] && terrainOf(atlas, w.x, w.y) === "grass")
        open.push(w);
    }
  // Out in the yard, where it is hauled aboard and stripped at lift-off.
  const yard = open.find((p) => gapDistance(gaps, p.x, p.y) > 12) as Point;
  out.x = out.fromX = yard.x;
  out.y = out.fromY = yard.y;
  out.path = [];
  out.moveTicksLeft = 0;
  const [gx, gy] = ([...gaps][0] as string).split(",").map(Number) as [number, number];
  const far = open
    .filter((p) => p.x !== yard.x || p.y !== yard.y)
    .reduce((a, b) => (gapDistance(gaps, b.x, b.y) > gapDistance(gaps, a.x, a.y) ? b : a));
  const nearRamp = open.reduce((a, b) =>
    Math.abs(b.x - r.x) + Math.abs(b.y - r.y) < Math.abs(a.x - r.x) + Math.abs(a.y - r.y) ? b : a,
  );
  putMonster(world, "wolf", { x: gx, y: gy });
  putMonster(world, "wolf", far);
  putMonster(world, "goblin", nearRamp);
  const monsters = world.actors.filter((a) => a.kind !== ADVENTURER);
  expect(monsters.length).toBe(3);
  return { world, onRamp, out, gaps, monsters, far, ramp: r };
}

/** The tiles beside (x, y). */
const besideOf = (x: number, y: number): Point[] =>
  NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));

/** Steps to `to`, saving and resuming on every tick: each save loads, with the world's hash. */
function savesEveryTick(world: World, to = 6912): void {
  while (world.tick < to) {
    step(world);
    let resumed: World;
    try {
      resumed = restore(snapshot(world), null, CONTENT, BEASTS.kinds);
    } catch (e) {
      throw new Error(`the save at tick ${world.tick} is refused: ${e}`);
    }
    expect(hashWorld(resumed), `tick ${world.tick}`).toBe(hashWorld(world));
  }
}

describe("saves round lift-off", () => {
  it("load on the lift-off tick and every tick after it", () => {
    const { world } = beforeLift();
    savesEveryTick(world);
  });

  it("load with a citizen stepping off the ramp onto the deck at lift-off, nobody else on the ramp", () => {
    const { world, onRamp, ramp } = beforeLift();
    const { atlas } = world;
    // The ramp tile beside the deck, and the deck tile beside it.
    const landing = landingFor(cycleOf(world).city, cycleOf(world).landing);
    const onDeck = (p: Point): Point | undefined =>
      besideOf(p.x, p.y).find((q) => terrainOf(atlas, q.x, q.y) === "deck");
    const inner = rampTiles(landing)
      .map((p) => toWorld(world, p))
      .find((p) => onDeck(p) !== undefined);
    if (!inner) throw new Error("the ramp beside the deck");
    const deck = onDeck(inner) as Point;
    expect(inner.x !== ramp.x || inner.y !== ramp.y).toBe(true);
    onRamp.fromX = inner.x;
    onRamp.fromY = inner.y;
    onRamp.x = deck.x;
    onRamp.y = deck.y;
    onRamp.moveTicksLeft = stepTicks(world, onRamp);
    step(world);
    // It finishes its step off the ramp, which stays under it until it has.
    expect(onRamp.moveTicksLeft).toBeGreaterThan(0);
    expect(terrainOf(world.atlas, onRamp.fromX, onRamp.fromY)).toBe("ramp");
    expect(cycleOf(world).boarding).toBeDefined();
    expect(hashWorld(restore(snapshot(world), null, CONTENT, BEASTS.kinds))).toBe(hashWorld(world));
    savesEveryTick(world);
    expect(cycleOf(world).boarding).toBeUndefined();
  });

  it("load with a citizen stepping from the ground onto the ramp at lift-off", () => {
    const { world, onRamp, ramp } = beforeLift();
    const { atlas } = world;
    const ground = besideOf(ramp.x, ramp.y).find(
      (p) =>
        atlas.open[tileAt(atlas, p.x, p.y)] &&
        !aboard(atlas, p.x, p.y) &&
        !world.actors.some((a) => a.x === p.x && a.y === p.y),
    );
    if (!ground) throw new Error("ground at the ramp's foot");
    onRamp.fromX = ground.x;
    onRamp.fromY = ground.y;
    onRamp.moveTicksLeft = stepTicks(world, onRamp);
    step(world);
    // Aboard, and walking on from the ramp.
    expect(aboard(world.atlas, onRamp.fromX, onRamp.fromY)).toBe(true);
    expect(hashWorld(restore(snapshot(world), null, CONTENT, BEASTS.kinds))).toBe(hashWorld(world));
    savesEveryTick(world);
  });

  it("load with a chilled monster mid-step at lift-off, which finishes its step at its pace", () => {
    const { world, monsters } = beforeLift();
    const wolf = monsters[1] as Actor;
    const { atlas } = world;
    const from = besideOf(wolf.x, wolf.y).find(
      (p) => atlas.open[tileAt(atlas, p.x, p.y)] && terrainOf(atlas, p.x, p.y) === "grass",
    );
    if (!from) throw new Error("grass beside the wolf");
    wolf.fromX = from.x;
    wolf.fromY = from.y;
    wolf.status.chill = 50;
    wolf.moveTicksLeft = stepTicks(world, wolf);
    expect(wolf.moveTicksLeft).toBe(slowed(retreatStep(world.kinds, wolf)));
    step(world);
    const out = world.retreat?.find((m) => m.id === wolf.id) as Retreating;
    expect(out.moveTicksLeft).toBeGreaterThan(retreatStep(world.kinds, out));
    expect(hashWorld(restore(snapshot(world), null, CONTENT, BEASTS.kinds))).toBe(hashWorld(world));
    savesEveryTick(world);
  });
});

describe("lift-off leaves the horde to fall back", () => {
  it("takes no monster from the world in one tick but at a gap, and walks the rest out", () => {
    const { world, gaps, monsters, far } = beforeLift();
    const ids = monsters.map((m) => m.id);
    let was: readonly Retreating[] = monsters.map((m) => ({
      id: m.id,
      kind: m.kind,
      level: m.level,
      x: m.x,
      y: m.y,
      fromX: m.fromX,
      fromY: m.fromY,
      moveTicksLeft: m.moveTicksLeft,
      path: [],
    }));
    const left: number[] = [];
    let farTicks = 0;
    for (let t = 0; t < 400 && was.length > 0; t++) {
      step(world);
      expect(world.actors.every((a) => a.kind === ADVENTURER)).toBe(true);
      const now = world.retreat ?? [];
      const byId = new Map(now.map((m) => [m.id, m]));
      for (const m of was) {
        const next = byId.get(m.id);
        if (next) {
          // One tile at a time, onto the tile beside the one it left.
          expect(Math.abs(next.x - m.x) + Math.abs(next.y - m.y)).toBeLessThanOrEqual(1);
          continue;
        }
        // Gone: only from a gap, with its walk and its step done.
        expect(gaps.has(`${m.x},${m.y}`), `monster ${m.id} left from ${m.x},${m.y}`).toBe(true);
        expect(m.path.length).toBe(0);
        expect(m.moveTicksLeft).toBeLessThanOrEqual(1);
        left.push(m.id);
      }
      if (byId.has(ids[1] as number)) farTicks++;
      was = now;
    }
    expect(left.sort((a, b) => a - b)).toEqual(ids);
    expect(world.retreat).toBeUndefined();
    // The far one walked out at its own step, the whole way.
    expect(farTicks).toBeGreaterThanOrEqual(gapDistance(gaps, far.x, far.y) * STEP_TICKS - 1);
    // All gone well before the city could set down again.
    expect(world.tick - 6900).toBeLessThan(LEGS_PLANT);
  });

  it("strips a citizen left outside, with the horde falling back round it", () => {
    const { world, out } = beforeLift();
    out.haul = [{ kind: "reroll", owner: out.id, item: null, count: 2 }];
    const events = step(world);
    expect(world.retreat?.length).toBeGreaterThan(0);
    expect(events).toContainEqual({ type: "winch", tick: 6900, actor: out.id });
    expect(out.haul).toEqual([]);
    expect(aboard(world.atlas, out.x, out.y)).toBe(true);
  });

  it("saves the horde falling back, and resumes to the same hash", () => {
    const { world } = beforeLift();
    runTo(world, 6905);
    expect(world.retreat?.length).toBeGreaterThan(0);
    const text = snapshot(world);
    expect(JSON.parse(text).state.retreat.length).toBe(world.retreat?.length);
    const resumed = restore(text, null, CONTENT, BEASTS.kinds);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
    runTo(world, 6960);
    runTo(resumed, 6960);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
    expect(resumed.retreat).toEqual(world.retreat);
  });

  it("hashes the horde falling back", () => {
    const { world } = beforeLift();
    runTo(world, 6905);
    const before = hashWorld(world);
    const m = world.retreat?.[0] as Retreating;
    world.retreat = [
      { ...m, moveTicksLeft: m.moveTicksLeft + 1 },
      ...(world.retreat ?? []).slice(1),
    ];
    expect(hashWorld(world)).not.toBe(before);
  });
});

describe("citizens on the ramp at lift-off", () => {
  it("walk to a berth over ticks, and the ramp goes when they are off it", () => {
    const { world, onRamp } = beforeLift();
    const start = { x: onRamp.x, y: onRamp.y };
    const landing = landingFor(cycleOf(world).city, cycleOf(world).landing);
    step(world);
    expect(world.tick).toBe(6900);
    // Not put on a berth: still on the ramp's ground, walking.
    expect(world.atlas).toBe(boardingGround(cycleOf(world).city, landing.rampSide));
    expect(cycleOf(world).boarding).toBe(landing.rampSide);
    expect(terrainOf(world.atlas, onRamp.fromX, onRamp.fromY)).toBe("ramp");
    expect(onRamp.fromX === start.x && onRamp.fromY === start.y).toBe(true);
    let at = { x: onRamp.x, y: onRamp.y };
    let ticks = 0;
    let tiles = 0;
    while (terrainOf(world.atlas, onRamp.x, onRamp.y) === "ramp" || onRamp.moveTicksLeft > 0) {
      step(world);
      ticks++;
      const d = Math.abs(onRamp.x - at.x) + Math.abs(onRamp.y - at.y);
      expect(d).toBeLessThanOrEqual(1);
      tiles += d;
      at = { x: onRamp.x, y: onRamp.y };
      expect(ticks).toBeLessThan(100);
    }
    // Two ramp tiles to the deck at the least, a step at a time.
    expect(Math.abs(onRamp.x - start.x) + Math.abs(onRamp.y - start.y)).toBeGreaterThanOrEqual(2);
    expect(tiles).toBeGreaterThanOrEqual(1);
    expect(ticks).toBeGreaterThanOrEqual(STEP_TICKS);
    expect(terrainOf(world.atlas, onRamp.x, onRamp.y)).toBe("deck");
    step(world);
    expect(cycleOf(world).boarding).toBeUndefined();
    expect(world.atlas).toBe(deckGround(cycleOf(world).city));
    expect(aboard(world.atlas, onRamp.x, onRamp.y)).toBe(true);
  });

  it("saves the ramp still boarding, and resumes to the same hash", () => {
    const { world } = beforeLift();
    runTo(world, 6901);
    expect(cycleOf(world).boarding).toBeDefined();
    const resumed = restore(snapshot(world), null, CONTENT, BEASTS.kinds);
    expect(resumed.atlas).toBe(world.atlas);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
    runTo(world, 6940);
    runTo(resumed, 6940);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });
});

describe("reading the horde falling back from a save", () => {
  const good = {
    id: 5,
    kind: "wolf",
    level: 0,
    x: 3,
    y: 4,
    fromX: 2,
    fromY: 4,
    moveTicksLeft: 1,
    path: [
      { x: 4, y: 4 },
      { x: 4, y: 5 },
    ],
  };
  const kinds = BEASTS.kinds;

  it("reads one a world could hold", () => {
    expect(readRetreat([good], 10, kinds)).toEqual([good]);
    // A step under way at lift-off, slowed by a chill.
    expect(readRetreat([{ ...good, moveTicksLeft: 6 }], 10, kinds)).toEqual([
      { ...good, moveTicksLeft: 6 },
    ]);
    expect(readRetreat([{ ...good, path: [], stays: true }], 10, kinds)).toEqual([
      { ...good, path: [], stays: true },
    ]);
  });

  it.each([
    ["not a list", { 0: good }],
    ["an empty list", []],
    ["an id at nextActorId", [{ ...good, id: 10 }]],
    ["ids out of order", [{ ...good, id: 6 }, good]],
    ["an unknown kind", [{ ...good, kind: "dragon" }]],
    ["an adventurer", [{ ...good, kind: ADVENTURER }]],
    ["a level on a content kind", [{ ...good, level: 2 }]],
    ["a fraction", [{ ...good, x: 3.5 }]],
    ["a step from a tile not beside it", [{ ...good, fromX: 0 }]],
    ["a step longer than its kind's", [{ ...good, moveTicksLeft: 1000 }]],
    // A wolf's step is 4, and 6 slowed by a chill.
    ["a step longer than its kind's chilled", [{ ...good, moveTicksLeft: 7 }]],
    ["a negative step", [{ ...good, moveTicksLeft: -1 }]],
    ["a walk that jumps", [{ ...good, path: [{ x: 9, y: 9 }] }]],
    ["a walk of garbage", [{ ...good, path: "east" }]],
    ["a point with extra keys", [{ ...good, path: [{ x: 4, y: 4, z: 1 }] }]],
    ["a stay with a walk", [{ ...good, stays: true }]],
    ["a stay that is not true", [{ ...good, path: [], stays: 1 }]],
    ["an extra field", [{ ...good, hp: 3 }]],
    ["null", null],
  ])("refuses %s", (_name, raw) => {
    expect(readRetreat(raw, 10, kinds)).toBeNull();
  });

  it("refuses a save whose horde falls back while the city is landed", () => {
    const { world } = beforeLift();
    runTo(world, 6905);
    const saved = JSON.parse(snapshot(world));
    const landed = createCity(2, CONTENT, BEASTS.kinds);
    runTo(landed, 3000);
    const other = JSON.parse(snapshot(landed));
    other.state.retreat = saved.state.retreat;
    other.state.nextActorId = Math.max(other.state.nextActorId, saved.state.nextActorId);
    expect(() => restore(JSON.stringify(other), null, CONTENT, BEASTS.kinds)).toThrow();
  });
});
