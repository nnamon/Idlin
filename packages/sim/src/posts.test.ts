// Posts aboard (docs/slice.md, section 2; #595): every citizen on the deck
// stands a duty post or a place off watch, musters at the ramp's head while
// the legs plant, and lines the rail on a landing.

import { describe, expect, it } from "vitest";
import { breakAfter, type Cycle, LEGS_PLANT, liftAt, MARCH, RAID, RAMP_DOWN } from "./cycle.ts";
import { BERTHS, cityOf, deckMap, PER_TILE, postsOf } from "./deck.ts";
import type { CitySize } from "./landing.ts";
import { type Point, placeConstants } from "./map.ts";
import { headOf, onDeck, WATCH_CHANGE, WATCH_STEP } from "./posts.ts";
import { BOARDING } from "./raid.ts";
import { compileBots } from "./tactics.ts";
import { CROWDS, crewCity, firstLight } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  createWorld,
  hashWorld,
  type Programs,
  restore,
  SnapshotError,
  snapshot,
  step,
  type World,
  type WorldEvent,
} from "./world.ts";

const citizens = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);
const runTo = (world: World, tick: number, events: WorldEvent[] = []): WorldEvent[] => {
  while (world.tick < tick) events.push(...step(world));
  return events;
};
const walking = (a: Actor): boolean => a.moveTicksLeft > 0 || a.path.length > 0;
const cityAt = (city: CitySize, count: 15 | 150, seed = 3, programs: Programs = {}): World =>
  crewCity({
    seed,
    city,
    size: "medium",
    level: CROWDS[city].level,
    tiers: CROWDS[city][count],
    programs,
  });

describe("the deck's seats", () => {
  for (const size of [1, 2] as const) {
    it(`gives city ${size} fifteen duty posts, two at each gun, and places for every berth`, () => {
      const { width, height } = cityOf(size);
      const posts = postsOf(size);
      expect(posts.seats).toHaveLength(width * height * PER_TILE);
      expect(posts.duties).toHaveLength(15);
      const names = posts.duties.map((s) => posts.seats[s]?.name).sort();
      expect(names).toEqual(
        [
          "aft_gun",
          "aft_gun",
          "bellows",
          "bench",
          "bench",
          "chart",
          "crane",
          "engine",
          "fore_gun",
          "fore_gun",
          "forge",
          "galley",
          "hold",
          "lookout",
          "wheel",
        ].sort(),
      );
      // The two at a gun share its tile.
      for (const gun of ["aft_gun", "fore_gun"]) {
        const tiles = posts.duties
          .map((s) => posts.seats[s])
          .filter((s) => s?.name === gun)
          .map((s) => `${s?.x},${s?.y}`);
        expect(new Set(tiles).size).toBe(1);
      }
      // Every duty post is on the deck, and no two duty seats are the same seat.
      const deck = deckMap(size);
      for (const s of posts.duties) {
        const seat = posts.seats[s] as (typeof posts.seats)[number];
        expect(deck.tiles[seat.y * width + seat.x]).toBeDefined();
        expect(s).toBe((seat.y * width + seat.x) * PER_TILE + seat.k);
      }
      // The carrier's two ends are given to nobody, and everything else is.
      const given = new Set([...posts.duties, ...posts.offWatch]);
      expect(given.size).toBe(posts.duties.length + posts.offWatch.length);
      expect(given.size).toBe(width * height * PER_TILE - 2 * PER_TILE);
      expect(given.size).toBeGreaterThanOrEqual(BERTHS);
      for (const end of posts.carry)
        for (let k = 0; k < PER_TILE; k++)
          expect(given.has((end.y * width + end.x) * PER_TILE + k)).toBe(false);
      // Places off watch go out bunks first, and the spare seat beside a duty post last.
      expect(posts.seats[posts.offWatch[0] as number]?.name).toBe("bunk");
      const dutyTiles = new Set(posts.duties.map((s) => s >> 1));
      const last = posts.offWatch.slice(-dutyTiles.size + 2);
      for (const s of last) expect(dutyTiles.has(s >> 1)).toBe(true);
    });
  }
});

describe("standing posts in transit", () => {
  for (const size of [1, 2] as const) {
    it(`puts 15 aboard city ${size} on duty posts of their own by 0:20, and keeps them there until boarders arrive`, () => {
      const world = cityAt(size, 15);
      const posts = postsOf(size);
      const check = (): void => {
        const crew = citizens(world);
        expect(crew).toHaveLength(15);
        const held = crew.map((a) => a.post);
        expect(new Set(held).size).toBe(15);
        for (const a of crew) {
          const seat = posts.seats[a.post];
          expect(seat?.duty).toBe(true);
          if (seat?.name === "hold") {
            // The carrier walks its round between the hold and the forge or the galley.
            const route = [seat, ...posts.carry];
            if (!walking(a)) expect(route.some((p) => p.x === a.x && p.y === a.y)).toBe(true);
          } else {
            expect({ x: a.x, y: a.y, walking: walking(a) }).toEqual({
              x: seat?.x,
              y: seat?.y,
              walking: false,
            });
          }
        }
      };
      runTo(world, 200);
      check();
      const first = citizens(world).map((a) => a.post);
      runTo(world, BOARDING - 1);
      check();
      expect(citizens(world).map((a) => a.post)).toEqual(first);
    });
  }

  it("mans every duty post with 150 aboard, no seat twice and no tile over two", () => {
    for (const size of [1, 2] as const) {
      const world = cityAt(size, 150);
      const posts = postsOf(size);
      runTo(world, 600);
      const crew = citizens(world);
      expect(crew).toHaveLength(150);
      const held = new Set(crew.map((a) => a.post));
      expect(held.size).toBe(150);
      expect(held.has(-1)).toBe(false);
      for (const s of posts.duties) expect(held.has(s)).toBe(true);
      // Two to a tile at most, on every tick of a stretch of transit.
      for (let t = 0; t < 300; t++) {
        step(world);
        const onTile = new Map<string, number>();
        for (const a of citizens(world)) {
          if (walking(a)) continue;
          const key = `${a.x},${a.y}`;
          onTile.set(key, (onTile.get(key) ?? 0) + 1);
        }
        expect(Math.max(...onTile.values())).toBeLessThanOrEqual(PER_TILE);
      }
    }
  });

  it("keeps under a tenth walking after the first 30 seconds, every walk stopping at its place", () => {
    for (const size of [1, 2] as const)
      for (const count of [15, 150] as const) {
        const world = cityAt(size, count);
        const posts = postsOf(size);
        runTo(world, 300);
        const was = new Map(citizens(world).map((a) => [a.id, walking(a)]));
        let most = 0;
        let total = 0;
        let stops = 0;
        for (let t = 300; t < BOARDING - 1; t++) {
          step(world);
          const crew = citizens(world);
          const walkers = crew.filter(walking).length;
          most = Math.max(most, walkers / crew.length);
          total += walkers / crew.length;
          for (const a of crew) {
            const now = walking(a);
            if (was.get(a.id) && !now) {
              stops++;
              const seat = posts.seats[a.post];
              const ends = seat?.name === "hold" ? [seat, ...posts.carry] : [seat];
              expect(ends.some((p) => p?.x === a.x && p.y === a.y)).toBe(true);
            }
            was.set(a.id, now);
          }
        }
        console.log(
          `city ${size}, ${count} aboard: walking at most ${(most * 100).toFixed(1)}% of a tick's crew, ${((total / (BOARDING - 301)) * 100).toFixed(2)}% on average, ${stops} walks stopped, each at its place`,
        );
        expect(most).toBeLessThan(0.1);
        expect(stops).toBeGreaterThan(0);
      }
  });

  it("changes the watch from 1:30 a pair at a time, the longest off taking the posts of the longest on", () => {
    const world = cityAt(1, 150);
    const posts = postsOf(1);
    const start = (world.cycle as Cycle).start;
    // Run the change of watch with the crew at their stations.
    runTo(world, start + RAID);
    world.raid = null;
    // A step takes the world to its next tick and runs it.
    runTo(world, start + WATCH_CHANGE - 1);
    const before = new Map(citizens(world).map((a) => [a.id, a.post]));
    const onBefore = citizens(world).filter((a) => posts.seats[a.post]?.duty);
    expect(onBefore).toHaveLength(15);
    // One pair on the first tick of the change, and one more every WATCH_STEP.
    const changed = (): number => citizens(world).filter((a) => before.get(a.id) !== a.post).length;
    step(world);
    expect(changed()).toBe(2);
    runTo(world, start + WATCH_CHANGE + WATCH_STEP - 1);
    expect(changed()).toBe(2);
    step(world);
    expect(changed()).toBe(4);
    runTo(world, start + WATCH_CHANGE + 14 * WATCH_STEP);
    expect(changed()).toBe(30);
    // Everyone who was on is off, in a place nobody held, and each post went
    // to one of those who were off longest.
    for (const a of onBefore) {
      expect(posts.seats[a.post]?.duty).toBe(false);
      const relief = citizens(world).find((b) => b.post === before.get(a.id)) as Actor;
      expect(posts.seats[before.get(relief.id) as number]?.duty).toBe(false);
    }
    expect(new Set(citizens(world).map((a) => a.post)).size).toBe(150);
    // Every one of them is at its place by the end of the change.
    runTo(world, start + WATCH_CHANGE + 15 * WATCH_STEP + 100);
    for (const a of citizens(world)) {
      const s = posts.seats[a.post];
      if (s?.name !== "hold")
        expect({ id: a.id, x: a.x, y: a.y }).toEqual({ id: a.id, x: s?.x, y: s?.y });
    }
    // Nobody is relieved twice: nothing changes hands again before the legs plant.
    const settled = new Map(citizens(world).map((a) => [a.id, a.post]));
    runTo(world, LEGS_PLANT - 1);
    expect(new Map(citizens(world).map((a) => [a.id, a.post]))).toEqual(settled);
  });

  it("keeps the change of watch out of a crew no larger than the duty posts", () => {
    const world = cityAt(1, 15);
    runTo(world, WATCH_CHANGE - 1);
    const before = citizens(world).map((a) => a.post);
    runTo(world, LEGS_PLANT - 1);
    expect(citizens(world).map((a) => a.post)).toEqual(before);
  });

  it("has two citizens each on the other's post trade posts rather than wait for ever", () => {
    const world = cityAt(1, 150);
    const posts = postsOf(1);
    runTo(world, 600);
    // Two neighbours off watch, each put on the other's tile.
    const crew = citizens(world);
    const neighbour = (a: Actor): Actor | undefined =>
      crew.find((c) => {
        const s = posts.seats[c.post];
        const at = posts.seats[a.post] as { x: number; y: number };
        return c !== a && s?.duty === false && Math.abs(s.x - at.x) + Math.abs(s.y - at.y) === 1;
      });
    const a = crew.find((c) => posts.seats[c.post]?.duty === false && neighbour(c)) as Actor;
    const b = neighbour(a) as Actor;
    const seatA = posts.seats[a.post] as { x: number; y: number };
    const seatB = posts.seats[b.post] as { x: number; y: number };
    Object.assign(a, { x: seatB.x, y: seatB.y, fromX: seatB.x, fromY: seatB.y, path: [], wait: 0 });
    Object.assign(b, { x: seatA.x, y: seatA.y, fromX: seatA.x, fromY: seatA.y, path: [], wait: 0 });
    runTo(world, 700);
    for (const c of [a, b]) {
      const s = posts.seats[c.post];
      expect({ x: c.x, y: c.y }).toEqual({ x: s?.x, y: s?.y });
    }
    expect(new Set(citizens(world).map((c) => c.post)).size).toBe(150);
  });
});

describe("aboard on a landing", () => {
  it("has every citizen that goes out at the ramp within 3 tiles of its head by 3:15", () => {
    for (const seed of [3, 4, 5]) {
      const world = cityAt(1, 15, seed);
      runTo(world, LEGS_PLANT + 150);
      const head = headOf(world.cycle as Cycle);
      const at = new Map(citizens(world).map((a) => [a.id, { x: a.x, y: a.y }]));
      runTo(world, RAMP_DOWN + 100);
      const out = citizens(world).filter((a) => !onDeck(world, a.x, a.y));
      expect(out.length).toBeGreaterThan(0);
      for (const a of out) {
        const was = at.get(a.id) as { x: number; y: number };
        expect(Math.max(Math.abs(was.x - head.x), Math.abs(was.y - head.y))).toBeLessThanOrEqual(3);
      }
    }
  });

  it("keeps the post of a citizen called home through the muster", () => {
    const world = cityAt(1, 15);
    // Called home while the legs plant: a flag at home planted in transit
    // comes down as they plant (docs/chat.md, section 3.2).
    runTo(world, LEGS_PLANT + 50);
    const me = citizens(world)[0] as Actor;
    const post = me.post;
    step(world, [{ type: "go", account: "100000", words: "home" }]);
    runTo(world, RAMP_DOWN + 200);
    expect(me.post).toBe(post);
    const seat = postsOf(1).seats[post];
    expect({ x: me.x, y: me.y }).toEqual({ x: seat?.x, y: seat?.y });
  });

  it("lines the rail from the march to the lift with the 15 aboard, on 10 tiles or more", () => {
    // Only a citizen that walks back up the ramp is given a place at the rail.
    // One downed out there and winched aboard stands its post. On seed 3 six
    // fall together after the sighting with nobody left to help them up.
    for (const seed of [4, 6]) {
      const world = cityAt(1, 15, seed);
      // On `!board`, so they stay aboard through the siege, which breaks 520 ticks in.
      breakAfter(world.cycle as Cycle);
      step(
        world,
        citizens(world).map((c) => ({
          type: "param" as const,
          account: c.account,
          name: "ramp",
          value: "board",
        })),
      );
      const { width, height } = cityOf(1);
      const rail = (a: Actor): boolean =>
        a.x === 0 || a.y === 0 || a.x === width - 1 || a.y === height - 1;
      runTo(world, MARCH + 600);
      const lift = liftAt(world.cycle as Cycle);
      let least = Number.POSITIVE_INFINITY;
      for (let t = world.tick; t < lift - 1; t += 20) {
        runTo(world, t);
        const aboard = citizens(world).filter(
          (a) => onDeck(world, a.x, a.y) && !walking(a) && a.spot >= 0,
        );
        const tiles = new Set(aboard.filter(rail).map((a) => `${a.x},${a.y}`));
        least = Math.min(least, tiles.size);
      }
      expect(least).toBeGreaterThanOrEqual(10);
    }
  });

  it("lets go of every spot at lift-off and stands its post again", () => {
    const world = cityAt(1, 15);
    breakAfter(world.cycle as Cycle);
    const lift = liftAt(world.cycle as Cycle);
    runTo(world, lift + 1);
    for (const a of citizens(world)) expect(a.spot).toBe(-1);
    runTo(world, lift + 400);
    const posts = postsOf(1);
    for (const a of citizens(world)) {
      const seat = posts.seats[a.post];
      expect(seat?.duty).toBe(true);
      if (seat?.name !== "hold") expect({ x: a.x, y: a.y }).toEqual({ x: seat?.x, y: seat?.y });
    }
  });
});

describe("posts saved", () => {
  it("resumes posts, spots and the watch from a snapshot to the same hash", () => {
    const world = cityAt(1, 15);
    for (const tick of [WATCH_CHANGE + 1, LEGS_PLANT + 150, MARCH + 800]) {
      runTo(world, tick);
      expect(citizens(world).some((a) => a.post >= 0)).toBe(true);
      const copy = restore(snapshot(world), null, world.programs, world.kinds);
      expect(hashWorld(copy)).toBe(hashWorld(world));
      // The copy goes on as the world it was saved from does.
      runTo(copy, tick + 60);
      runTo(world, tick + 60);
      expect(hashWorld(copy)).toBe(hashWorld(world));
    }
  });

  it("refuses a post held twice, out of range, a spot in transit, or a post on a monster's state", () => {
    const world = cityAt(1, 15);
    runTo(world, 300);
    const text = snapshot(world);
    const tamper = (change: (actors: Record<string, unknown>[]) => void): string => {
      const data = JSON.parse(text);
      change(data.state.actors);
      // Hashed again, so each is refused for what it holds and not for a hash that no longer fits.
      try {
        data.hash = hashWorld({
          ...data.state,
          atlas: world.atlas,
          programs: world.programs,
          kinds: world.kinds,
        });
      } catch {
        // Not hashable; the saved hash stays.
      }
      return JSON.stringify(data);
    };
    const bad = [
      tamper((a) => {
        (a[1] as Record<string, unknown>).post = (a[0] as Record<string, unknown>).post;
      }),
      tamper((a) => {
        (a[0] as Record<string, unknown>).post = 100_000;
      }),
      tamper((a) => {
        (a[0] as Record<string, unknown>).post = -2;
      }),
      tamper((a) => {
        (a[0] as Record<string, unknown>).spot = 5;
      }),
      tamper((a) => {
        (a[0] as Record<string, unknown>).post = "3";
      }),
      tamper((a) => {
        (a[0] as Record<string, unknown>).watch = 1e12;
      }),
      // The carrier's ends are given to nobody.
      tamper((a) => {
        const end = postsOf(1).carry[0] as { x: number; y: number };
        (a[0] as Record<string, unknown>).post = (end.y * cityOf(1).width + end.x) * PER_TILE;
      }),
    ];
    for (const t of bad)
      expect(() => restore(t, null, world.programs, world.kinds)).toThrow(SnapshotError);
  });
});

describe("man in hostile programs", () => {
  const manyMen = `otherwise -> ${new Array(32).fill("man").join("; ")}`;

  it("is a pause on a world of one map, alone or many times a decision", () => {
    const map = firstLight();
    const programs = compileBots(
      { manner: "otherwise -> man", many: manyMen },
      placeConstants(map),
    );
    const world = createWorld(map, 7, programs);
    const one = map.places[0] as Point;
    const two = map.places[1] as Point;
    step(world, [
      { type: "spawn", name: "A", program: "manner", x: one.x, y: one.y },
      { type: "spawn", name: "B", program: "many", x: two.x, y: two.y },
    ]);
    expect(world.actors).toHaveLength(2);
    const at = world.actors.map((a) => ({ x: a.x, y: a.y }));
    const events = runTo(world, 1000);
    expect(world.actors.map((a) => ({ x: a.x, y: a.y }))).toEqual(at);
    expect(world.actors.map((a) => [a.post, a.spot])).toEqual([
      [-1, -1],
      [-1, -1],
    ]);
    expect(events.filter((e) => e.type === "fault")).toHaveLength(0);
    expect(events.filter((e) => e.type === "decide").length).toBeGreaterThan(100);
  });

  it("changes nothing for a citizen out on a landing, hundreds of decisions on", () => {
    const programs = compileBots({ many: manyMen }, placeConstants(deckMap(1)));
    const world = cityAt(1, 15, 3, programs);
    // Wait for Deckhand to take someone out on the landing.
    runTo(world, RAMP_DOWN + 1);
    let me: Actor | undefined;
    while (!me && world.tick < RAMP_DOWN + 1500) {
      step(world);
      me = citizens(world).find((a) => !onDeck(world, a.x, a.y) && !walking(a));
    }
    expect(me).toBeDefined();
    const out = me as Actor;
    Object.assign(out, { path: [], program: "many", wait: 0 });
    const post = out.post;
    const events: WorldEvent[] = [];
    let decisions = 0;
    // Until it is back aboard, which it only is if the city lifts with it left behind.
    while (decisions < 1000 && !onDeck(world, out.x, out.y)) {
      for (const e of step(world)) {
        events.push(e);
        if (e.type === "decide" && e.actor === out.id) decisions++;
      }
      if (!onDeck(world, out.x, out.y)) expect([out.post, out.spot]).toEqual([post, -1]);
    }
    expect(decisions).toBeGreaterThan(500);
    const mine = events.filter((e) => "actor" in e && e.actor === out.id);
    expect(mine.filter((e) => e.type === "decide" && e.action !== "man")).toHaveLength(0);
    expect(mine.filter((e) => e.type === "fault")).toHaveLength(0);
  });
});
