// A full deck of 150 through a cycle of the city and into the next landing:
// how many citizens stop on one tile, and for how long. It is a file of its
// own so that its runs go on beside the cycle's other tests.
import { describe, expect, it } from "vitest";
import { tileAt } from "./atlas.ts";
import { wayToRoom } from "./brain.ts";
import { CYCLE_TICKS, LEGS_PLANT, SIGHTING } from "./cycle.ts";
import { BERTHS } from "./deck.ts";
import { putAt, setPath } from "./grid.ts";
import { BOARDING } from "./raid.ts";
import { compileBots } from "./tactics.ts";
import { campMonsters, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  createCity,
  hashWorld,
  type Input,
  mending,
  restore,
  snapshot,
  step,
  type World,
} from "./world.ts";

const PROGRAMS = shippedPrograms();
const BEASTS = campMonsters();
const STILL = compileBots({ still: 'otherwise as "stand" -> wait(100)' });
const CONTENT = { ...PROGRAMS, ...BEASTS.programs, ...STILL };
const city = (seed: number): World => createCity(seed, CONTENT, BEASTS.kinds);
// The long sweep: more seeds than the gate has time for.
const LONG = process.env.IDLIN_LONG === "1";

const crowd: Input[] = Array.from({ length: BERTHS }, (_, i) => ({
  type: "join" as const,
  account: String(1000 + i),
  name: `chatter_${i}`,
  role: "viewer" as const,
}));

describe("a full deck through a cycle and a landing's packs", () => {
  // At the default margin everyone is home and still well before the lift. At
  // margin 0 the crowd turns back at the last moment, so citizens are still
  // walking about the deck when it lifts.
  //
  // Three or more citizens with no walk left on one tile still happen beside
  // fights, where monsters on the tiles round a tile shut in whoever stands
  // on it. A citizen held up there that can still walk somewhere goes to the
  // nearest tile with room, or failing that to the nearest that fewer than
  // two stop on (#617). One that cannot waits there until a monster falls or
  // moves. On seed 16 this can put three stopped citizens on a tile briefly
  // at either margin.
  //
  // The gate keeps the pinned seed at both margins. The long run takes seeds 1 to 20.
  const PINNED = 16;
  const seeds = LONG ? Array.from({ length: 20 }, (_, i) => i + 1) : [PINNED];
  // Through the transit, the landing, the lift and 600 ticks into the next
  // landing.
  const END = CYCLE_TICKS + LEGS_PLANT + 600;
  // The most ticks three or more may stand on one tile with no walk left.
  const LONGEST = 40;
  // Before the sighting lift_eta reads 9999, and Deckhand compares it with
  // margin * 10 + way_home (+ twice the walk to a pack or den). That comes out
  // the same at either margin unless those walks come to over 8,800 ticks
  // without being 9999 (no way), which would take walks of hundreds of tiles
  // on a landing of 80 by 45, so the citizens make the same moves at either
  // margin until then. One run at
  // the default margin goes to the sighting, in parts so that no one test
  // holds the whole landing, and each margin carries on from a snapshot of it
  // there, margin 0 by setting the param on every citizen.
  const PARTS = [2400, 3600, SIGHTING];

  interface Crowd {
    world: World;
    /** The next of `crowd` to join. */
    next: number;
    most: number;
    // Citizens on a ground tile and not mid-step, walk or no walk. Those held
    // up with a walk left, most of them behind a monster on their next tile,
    // queue two to a tile and make way for each other (#472), but now and
    // then three or four are on one tile not stepping. This keeps that from
    // getting worse unseen. On city seed 16 it reaches 11 on the path at the
    // ramp's foot as the second landing opens, where citizens walking out to
    // packs wait their turn to step off the ramp.
    waiting: number;
    /** Tiles with more than two citizens with no walk left on the last tick, and the tick each began. */
    piled: Map<number, number>;
    /** The most ticks in a row a tile has had more than two. */
    longest: number;
    /** The ticks on which a third stopped by two with somewhere to go. */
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
        if (a.kind !== ADVENTURER || a.down || a.moveTicksLeft > 0) continue;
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
        c.most = Math.max(c.most, here.length);
      }
      const over = new Map<number, number>();
      for (const [tile, here] of perTile) {
        if (here.length <= 2) continue;
        const since = c.piled.get(tile);
        over.set(tile, since ?? world.tick);
        c.longest = Math.max(c.longest, world.tick - (since ?? world.tick) + 1);
        if (since === undefined && here.some((a) => wayToRoom(world, a).length > 0))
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
      const fresh = { world, next: 100, most: 0, waiting: 0, longest: 0 };
      shared = { seed, crowd: { ...fresh, piled: new Map(), loose: [] } };
    }
    crowdTo(shared.crowd, tick);
    return shared.crowd;
  }

  it.each([false, true])(
    "lays a citizen downed in a raid as it steps onto a full deck tile on the tile it was leaving, if there is room, and otherwise walks it to a tile with room (leaving a full tile: %s)",
    (leavingFull) => {
      // 150 citizens spread over the 26 by 8 deck without filling a tile, so
      // the full tile is set up by hand: two stand still on (x, y), and a
      // third goes down mid-step onto it from the tile to the west.
      const world = city(3);
      step(world, crowd.slice(0, 5));
      while (world.tick < BOARDING) step(world);
      expect(world.raid?.end).toBe(0);
      const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
      const [one, two, four, five, me] = citizens as Actor[];
      if (!one || !two || !four || !five || !me) throw new Error("expected five");
      const x = 12;
      const y = 5;
      expect(world.actors.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) <= 1)).toBe(false);
      const still = (a: Actor, at: number) => {
        putAt(world, a, at, y);
        setPath(world, a, []);
        Object.assign(a, { wait: 100, moveTicksLeft: 0, post: -1 });
      };
      still(one, x);
      still(two, x);
      if (leavingFull) {
        still(four, x - 1);
        still(five, x - 1);
      }
      putAt(world, me, x, y);
      setPath(world, me, []);
      Object.assign(me, { fromX: x - 1, fromY: y, moveTicksLeft: 3, hp: 0, post: -1 });
      const events = step(world);
      expect(events).toContainEqual(expect.objectContaining({ type: "down", actor: me.id, x, y }));
      expect(mending(me)).toBe(true);
      expect(world.atlas.floor[tileAt(world.atlas, me.x, me.y)]).toBe(1);
      if (!leavingFull) {
        expect({ x: me.x, y: me.y }).toEqual({ x: x - 1, y });
        expect(me.path).toEqual([]);
        return;
      }
      // Both tiles are full, so it lies on (x, y) and sets off at once for
      // the nearest tile with room, rather than lie a third there (#803).
      expect({ x: me.fromX, y: me.fromY }).toEqual({ x, y });
      expect(me.moveTicksLeft).toBeGreaterThan(0);
      const end = me.path[me.path.length - 1] ?? { x: me.x, y: me.y };
      expect([x - 1, x]).not.toContain(end.y === y ? end.x : -1);
      expect(
        world.actors.filter(
          (a) =>
            a !== me &&
            a.kind === ADVENTURER &&
            a.path.length === 0 &&
            a.x === end.x &&
            a.y === end.y,
        ).length,
      ).toBeLessThan(2);
    },
  );

  describe.each(seeds)("city seed %i", (seed) => {
    it.each(PARTS)(
      "has no more than two citizens with no walk left on a tile, unless monsters shut them in, and none for long, to tick %i at either margin",
      (tick) => {
        const c = sharedTo(seed, tick);
        expect(c.loose).toEqual([]);
        expect(c.longest).toBeLessThanOrEqual(LONGEST);
      },
    );

    it.each(["", "0"])(
      "has no more than two citizens with no walk left on a tile, unless monsters shut them in, and none for long, from the sighting on (margin %j)",
      (margin) => {
        const at = sharedTo(seed, SIGHTING);
        const c: Crowd = {
          ...at,
          world: restore(snapshot(at.world), null, CONTENT, BEASTS.kinds),
          piled: new Map(at.piled),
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
        expect(c.longest).toBeLessThanOrEqual(LONGEST);
        expect(c.most).toBeLessThanOrEqual(4);
        if (seed !== PINNED) return;
        expect(c.most).toBeLessThanOrEqual(3);
        expect(c.waiting).toBeLessThanOrEqual(11);
      },
      // From the sighting a deck of 150 fights the whole siege to its break
      // and walks home through the swarm's retreat: about 10 s here, and up
      // to 40 s on a slow CI runner.
      120_000,
    );
  });
});
