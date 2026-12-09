// A full deck of 150 through a cycle of the city and into the next landing:
// how many citizens stop on one tile, and for how long. It is a file of its
// own so that its runs go on beside the cycle's other tests.
import { describe, expect, it } from "vitest";
import { tileAt } from "./atlas.ts";
import { wayToRoom } from "./brain.ts";
import { CYCLE_TICKS, LEGS_PLANT, SIGHTING } from "./cycle.ts";
import { BERTHS } from "./deck.ts";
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
    // getting worse unseen. On city seed 16 it reaches 9 on a ramp tile,
    // where citizens walking out to packs wait their turn to step off the
    // ramp.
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

  it("lays a citizen downed in a raid as it steps onto a full deck tile on the tile it was leaving", () => {
    // In city seed 3's raid citizens go down among the boarders on the deck
    // and mend where they lie. One downed as it stepped onto a tile two
    // others stood still on lay a third there.
    const world = city(3);
    step(world, crowd.slice(0, 100));
    let next = 100;
    const standing = (x: number, y: number): number =>
      world.actors.filter(
        (a) => a.kind === ADVENTURER && !a.down && a.path.length === 0 && a.x === x && a.y === y,
      ).length;
    let downs = 0;
    let fellBack = 0;
    while (world.tick < 2000) {
      const events = step(
        world,
        world.tick >= 200 && world.tick % 7 === 0 ? crowd.slice(next, ++next) : [],
      );
      for (const e of events) {
        if (e.type !== "down" || e.kind !== ADVENTURER) continue;
        const me = world.actors.find((a) => a.id === e.actor) as Actor;
        if (world.atlas.floor[tileAt(world.atlas, me.x, me.y)] !== 1) continue;
        downs++;
        expect(mending(me)).toBe(true);
        expect(standing(me.x, me.y), `${me.name} at tick ${e.tick}`).toBeLessThanOrEqual(2);
        if (me.x !== e.x || me.y !== e.y) fellBack++;
      }
    }
    expect(downs).toBeGreaterThan(fellBack);
    expect(fellBack).toBeGreaterThan(0);
  });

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
        expect(c.waiting).toBeLessThanOrEqual(9);
      },
    );
  });
});
