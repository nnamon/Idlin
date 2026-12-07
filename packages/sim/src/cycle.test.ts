// The city's cycle: its beats on their ticks, the landing set down at
// legs-plant and the deck again at lift-off, the next cycle's 0:00, the break
// by input while the shield is a stand-in, and what lift-off does to whoever
// is outside.
import { describe, expect, it } from "vitest";
import { joined, terrainOf, tileAt, walkable } from "./atlas.ts";
import { wayToRoom } from "./brain.ts";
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
import { NEIGHBOURS, placeConstants } from "./map.ts";
import { liftEta, NOT_SIGHTED } from "./orders.ts";
import { pocketsAt } from "./packs.ts";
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

  // At the default margin everyone is home and still well before the lift. At
  // margin 0 the crowd turns back at the last moment, so citizens are still
  // walking about the deck when it lifts. City seeds 5 and 12 land on the
  // first city's smallest landing. Before #522 seed 5 had three citizens
  // with no walk left on one ground tile on 4 tile-ticks at each margin: one
  // stepping onto a tile, or on the last step of its walk, was not counted
  // as stopping there, so a third walked in after it. Monsters can still
  // shut three in on one tile: one passes over a full tile with the next one
  // clear, and a pack steps onto both before it is through (decision 0044).
  // Which seeds have it moves with any change to who fights where. Since
  // monsters strike two tiles out and stand off a citizen two steps along
  // the grid (#534), four round one tile can leave each tile beside it in a
  // blow's way or beside a monster, and citizens walking through stop there
  // on "step out". Of city seeds 1 to 20, seeds 6, 9, 10, 12, 16, 18 and 20
  // have it at both margins, 1 and 4 at margin 0, and 11, 14 and 19 at the
  // default margin, where 14 and 19 have four on one tile in the second
  // landing; before #534 it was seeds 5 and 11 at both margins and 8, 9, 16
  // and 19 at the default, never more than three. Since citizens stand posts
  // aboard, muster at the ramp's head and line the rail (#595), seeds 5, 13,
  // 14 and 19 have it at both margins, 1, 9 and 18 at the default and 4 at
  // margin 0; 9 and 19 have four. The pinned seed was 5; it is 12. Since
  // citizens walk to drops (#601), seed 12 has three shut in on one tile at
  // tick 3,325 at both margins.
  // Under IDLIN_LONG=1 this runs city seeds 1 to 12 and checks that a third
  // stops by two others only where none of them can reach a tile with room.
  const PINNED = 12;
  const seeds = LONG ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [PINNED];
  // Through the transit, the landing, the lift and 600 ticks into the next
  // landing.
  const END = CYCLE_TICKS + LEGS_PLANT + 600;
  // Before the sighting lift_eta reads 9999, and Deckhand compares it with
  // margin * 10 + way_home (+ 8 tiles' walk to a pack or den). That comes out
  // the same at either margin unless a citizen has no way home (way_home
  // 9999) or one over 8,800 ticks long. On city seeds 1 to 12 none has, so
  // the citizens make the same moves at either margin until then. One run at
  // the default margin goes to the sighting, in parts so that no one test
  // holds the whole landing, and each margin carries on from a snapshot of it
  // there, margin 0 by setting the param on every citizen.
  // On city seeds 1 to 12, that makes the same moves on every tick to the
  // end as a run whose citizens were given !margin 0 as they joined; the two
  // differ only in the token the command cost.
  const PARTS = [2400, 3600, SIGHTING];
  const crowd = joins(BERTHS);

  interface Crowd {
    world: World;
    /** The next of `crowd` to join. */
    next: number;
    most: number;
    worst: number;
    // Citizens on a ground tile and not mid-step, walk or no walk. Those held
    // up with a walk left, most of them behind a monster on their next tile,
    // queue two to a tile and make way for each other (#472), but now and
    // then three or four are on one tile not stepping. This keeps that from
    // getting worse unseen. On city seed 3, when the first city's small
    // landing was 52 by 29, it was 13 at both margins without #460 and 11
    // without #472. On city seed 5 it was 5 at both margins, with or without
    // #522. On city seed 12 it is 5 at both margins.
    waiting: number;
    /** Tiles with more than two citizens with no walk left on the last tick. */
    piled: Set<number>;
    /** The ticks on which a third stopped by two with room to go. */
    loose: number[];
  }

  /** Runs `c` to `tick`, counting as it goes. */
  function crowdTo(c: Crowd, tick: number): void {
    const { world } = c;
    while (world.tick < tick) {
      // The other 50 join one every 7 ticks while the first are walking
      // about the deck.
      step(world, world.tick >= 200 && world.tick % 7 === 0 ? crowd.slice(c.next, ++c.next) : []);
      const perTile = new Map<number, Actor[]>();
      const onGround = new Map<number, number>();
      for (const a of world.actors) {
        if (a.kind !== ADVENTURER || a.moveTicksLeft > 0) continue;
        const tile = tileAt(world.atlas, a.x, a.y);
        if (world.atlas.floor[tile] !== 1) {
          const n = (onGround.get(tile) ?? 0) + 1;
          onGround.set(tile, n);
          c.waiting = Math.max(c.waiting, n);
        }
        if (a.path.length > 0) continue;
        // The deck's tiles and, on a landing, the ground's, where citizens
        // walking into a pack in a narrow way are held up by it (#460).
        const here = perTile.get(tile) ?? [];
        here.push(a);
        perTile.set(tile, here);
        if (here.length > c.most) [c.most, c.worst] = [here.length, world.tick];
      }
      const over = new Set<number>();
      for (const [tile, here] of perTile) {
        if (here.length <= 2) continue;
        over.add(tile);
        if (!c.piled.has(tile) && here.some((a) => wayToRoom(world, a).length > 0))
          c.loose.push(world.tick);
      }
      c.piled = over;
    }
  }

  // The run both margins share, for one seed at a time.
  let shared: { seed: number; crowd: Crowd } | undefined;
  const ends = new Map<string, string>();
  function sharedTo(seed: number, tick: number): Crowd {
    if (shared?.seed !== seed) {
      const world = city(seed);
      // 100 come aboard at once.
      step(world, crowd.slice(0, 100));
      const fresh = { world, next: 100, most: 0, worst: -1, waiting: 0, piled: new Set<number>() };
      shared = { seed, crowd: { ...fresh, loose: [] } };
    }
    crowdTo(shared.crowd, tick);
    return shared.crowd;
  }

  describe.each(seeds)(
    "through a cycle with a full deck and a landing's packs (city seed %i)",
    (seed) => {
      it.each(PARTS)(
        "has no more than two citizens with no walk left on a tile, deck or ground, unless monsters shut them in, to tick %i at either margin",
        (tick) => {
          expect(sharedTo(seed, tick).loose).toEqual([]);
        },
      );

      it.each(["", "0"])(
        "has no more than two citizens with no walk left on a tile, deck or ground, unless monsters shut them in, from the sighting on (margin %j)",
        (margin) => {
          const at = sharedTo(seed, SIGHTING);
          const c: Crowd = {
            ...at,
            world: restore(snapshot(at.world), null, CONTENT, BEASTS.kinds),
            piled: new Set(at.piled),
            loose: [...at.loose],
          };
          if (margin !== "") {
            const params = c.world.programs.deckhand?.params ?? [];
            const index = params.findIndex((p) => p.name === "margin");
            expect(index).toBeGreaterThanOrEqual(0);
            for (const a of c.world.actors)
              if (a.kind === ADVENTURER) a.params[index] = Number(margin);
          }
          crowdTo(c, END);
          // The margins part after the sighting on every seed checked, so the
          // same world at the end would mean margin 0 never took.
          const hash = hashWorld(c.world);
          const other = ends.get(`${seed}/${margin === "" ? "0" : ""}`);
          if (other !== undefined) expect(hash).not.toBe(other);
          ends.set(`${seed}/${margin}`, hash);
          expect(c.world.actors.filter((a) => a.kind === ADVENTURER)).toHaveLength(BERTHS);
          expect(c.loose).toEqual([]);
          if (seed !== PINNED) return;
          expect({ most: c.most, worst: c.most > 2 ? c.worst : -1 }).toEqual({
            most: 3,
            worst: 3325,
          });
          expect(c.waiting).toBe(5);
        },
      );
    },
  );
});

describe("the walk home at the default margin", () => {
  // City seed 10, one citizen. On the tick "turn back" first takes charge
  // (5,437) it is on the landing's ground, and four monsters that never move
  // or strike are put on the four tiles round it, so walk_to(hold) finds no
  // way out until it kills one. Seed 16 did this until citizens stood posts
  // aboard (#595): since then it has gone home at the sighting and stands its
  // post when "turn back" would fire. Seed 6 did it until citizens picked up
  // drops (#601): since then only three of the four tiles take a post. Of the
  // first 60 seeds, 7, 10, 12, 15, 20, 21, 23, 30, 32, 38, 43 and 45 have all
  // four tiles and cut through; of those, 15, 20, 21 and 45 also get home
  // without the cut, so they show nothing. Seed 155 had 27 citizens at a den with its pack on
  // every way out, until dens let their packs out away from citizens (#470)
  // and nothing barred them there any more.
  const DECKHAND = botSources().deckhand as string;
  const CUT =
    /when lift_eta[^\n]*stalled > 0[^"]*"cut a way home" ->\n {2}attack\(threat_x, threat_y\)\n/;
  const walledIn = (deckhand: string, seed = 10) => {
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
          NEIGHBOURS.map(([dx, dy], i) => ({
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
      walled: 5437,
      onGround: true,
      posts: 4,
      cut: true,
      stripped: 0,
    });
    // Without "cut a way home" it stands there on "turn back" and is hauled
    // aboard stripped, so the four do bar its way.
    expect(walledIn(DECKHAND.replace(CUT, ""))).toEqual({
      walled: 5437,
      onGround: true,
      posts: 4,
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
