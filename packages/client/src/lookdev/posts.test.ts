// The crew aboard as the city drawing stands them (#595): a citizen at its
// post is drawn at its station in the look target, one walking walks from
// tile to tile as the sim steps it, and a working part only works while its
// citizen stands at it.
import {
  cityOf,
  compileBots,
  createCity,
  postsOf,
  readMessage,
  step,
  tickMessage,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { lookOf } from "./figure.ts";
import { type AboardNow, MessageFeed } from "./message.ts";
import { BACK } from "./stage.ts";
import { heldAt, STATION, STATIONS, WORK_DRAWINGS, workedAt, workSpot } from "./topcity.ts";
import { crewOf, deckPlace, worksOf } from "./world.ts";

const { seats } = postsOf(1);
const seatOf = (name: string, k = 0): number =>
  seats.findIndex((s) => s.name === name && s.k === k);

/** One aboard, standing on (x, y) or stepping onto it from (fromX, fromY). */
function one(
  id: number,
  post: number,
  x: number,
  y: number,
  more: Partial<AboardNow> = {},
): AboardNow {
  return {
    id,
    look: lookOf(id),
    x,
    y,
    walking: false,
    resting: false,
    manning: false,
    face: 1,
    post,
    spot: -1,
    tileX: x,
    tileY: y,
    fromX: x,
    fromY: y,
    done: 1,
    ...more,
  };
}

describe("the crew at their posts", () => {
  it("stirs only while manning the galley post on its tile", () => {
    const galley = seatOf("galley");
    const { x, y } = seats[galley] as { x: number; y: number };
    const tending = one(1, galley, x, y, { manning: true });
    expect(crewOf([tending], 1, 0)[0]?.station.act).toBe("cook");
    for (const changes of [
      { manning: false },
      { post: -1 },
      { walking: true },
      { tileX: x - 1, x: x - 1 },
      { spot: galley },
    ]) {
      expect(crewOf([{ ...tending, ...changes }], 1, 0)[0]?.station.act).not.toBe("cook");
    }
  });

  it("reads the committed action even when the same rule alternates man and wait", () => {
    const programs = compileBots({ deckhand: 'bot "Cook"\notherwise -> man; wait(20); man' });
    const world = createCity(1, programs);
    step(world, [{ type: "join", account: "1", name: "Cook", role: "viewer" }]);
    const [cook] = world.actors;
    if (!cook) throw new Error("the cook did not join");
    const post = seatOf("galley");
    const { x, y } = seats[post] as { x: number; y: number };
    Object.assign(cook, {
      post,
      x,
      y,
      fromX: x,
      fromY: y,
      path: [],
      wait: 0,
      moveTicksLeft: 0,
      memory: cook.memory.map(() => 0),
    });
    const feed = new MessageFeed();
    const poses = [];
    for (let i = 0; i < 3; i++) {
      const events = step(world);
      feed.take(readMessage(tickMessage(world, events), null, programs), i * 3);
      poses.push(crewOf(feed.aboard(i * 3), 1, i * 3)[0]?.station.act);
      while (cook.wait > 0) step(world);
    }
    expect(poses).toEqual(["cook", "idle", "cook"]);
  });
  it("draws a citizen on its post's tile at the look target's station for it", () => {
    const bellows = seatOf("bellows");
    const wheel = seatOf("wheel");
    const s = seats[bellows] as { x: number; y: number };
    const w = seats[wheel] as { x: number; y: number };
    const [a, b] = crewOf([one(1, bellows, s.x, s.y), one(2, wheel, w.x, w.y)], 1, 0);
    expect(a?.station).toEqual(STATIONS[STATION.bellows]);
    expect(b?.station).toEqual(STATIONS[STATION.helm]);
  });

  it("draws a place off watch in its act: asleep in a bunk, at the rail leaning out", () => {
    const bunk = seats.findIndex((s) => s.name === "bunk");
    const rail = seats.findIndex((s) => s.name === "rail" && s.rank > 0);
    const [b, r] = crewOf(
      [
        one(1, bunk, seats[bunk]?.x ?? 0, seats[bunk]?.y ?? 0),
        one(2, rail, seats[rail]?.x ?? 0, seats[rail]?.y ?? 0),
      ],
      1,
      0,
    );
    expect(b?.station.act).toBe("sleep");
    expect(r?.station.act).toBe("rail");
  });

  it("walks a citizen from tile to tile, the last step ending at its station", () => {
    const forge = seatOf("forge");
    const s = seats[forge] as { x: number; y: number };
    const station = STATIONS[STATION.smith] as { x: number; y: number };
    const from = { fromX: s.x, fromY: s.y + 1, walking: true };
    const start = crewOf([one(1, forge, s.x, s.y, { ...from, done: 0 })], 1, 0)[0];
    const half = crewOf([one(1, forge, s.x, s.y, { ...from, done: 0.5 })], 1, 0)[0];
    const end = crewOf([one(1, forge, s.x, s.y, { ...from, done: 1 })], 1, 0)[0];
    const [fx, fy] = deckPlace(s.x, s.y + 1, cityOf(1), 0);
    expect([start?.station.x, start?.station.y]).toEqual([fx, fy]);
    expect([end?.station.x, end?.station.y]).toEqual([station.x, station.y]);
    expect(half?.station.x).toBeCloseTo((fx + station.x) / 2);
    // It is drawn walking, leaning into the step, not in the station's act.
    expect(half?.pose?.lean).toBeCloseTo(0.17);
  });

  it("stands a citizen off its post's tile on its own tile, not at the station", () => {
    const forge = seatOf("forge");
    const s = seats[forge] as { x: number; y: number };
    const [a] = crewOf([one(1, forge, s.x + 2, s.y + 2)], 1, 0);
    expect([a?.station.x, a?.station.y]).toEqual(deckPlace(s.x + 2, s.y + 2, cityOf(1), 0));
    expect(a?.station.act).toBe("idle");
  });

  type At = { x: number; y: number } | readonly [number, number] | undefined;
  const xy = (p: At): [number, number] =>
    Array.isArray(p) ? [p[0], p[1]] : [(p as { x: number })?.x ?? 0, (p as { y: number })?.y ?? 0];
  /**
   * Whether figures standing at `a` and `b` are drawn in each other's way, at the transit's 120 px
   * figure and 100 px tile: less than a figure's width with its arms out aside, and less than two
   * thirds of a figure's height before or behind, so the one behind is hidden below the shoulders.
   */
  const inTheWay = (a: At, b: At): boolean => {
    const [ax, ay] = xy(a);
    const [bx, by] = xy(b);
    return Math.abs(ax - bx) < 0.55 && Math.abs((ay - by) * BACK) < 0.8;
  };
  const apart = (a: At, b: At): number => {
    const [ax, ay] = xy(a);
    const [bx, by] = xy(b);
    return Math.hypot(ax - bx, (ay - by) * BACK);
  };

  it("stands a third citizen on a manned gun's tile clear of both its hands", () => {
    const gun = seatOf("fore_gun", 0);
    const hand = seatOf("fore_gun", 1);
    const s = seats[gun] as { x: number; y: number };
    const crew = crewOf(
      [
        one(1, gun, s.x, s.y),
        one(2, hand, s.x, s.y),
        // On a `!go` flag that stands on the gun's tile: its own post is elsewhere.
        one(3, seatOf("chart"), s.x, s.y),
      ],
      1,
      0,
    );
    const [layer, second, visitor] = crew.map((c) => c.station);
    expect(layer?.act).toBe("gunner");
    expect(second?.act).toBe("gunner");
    expect(visitor?.act).toBe("idle");
    expect(inTheWay(visitor, layer)).toBe(false);
    expect(inTheWay(visitor, second)).toBe(false);
    // And no farther than a little past its own tile's edge (a tile is 14/13 wide, 4.6/6 deep).
    const [cx, cy] = deckPlace(s.x, s.y, cityOf(1), 0);
    expect(Math.abs((visitor?.x ?? 0) - cx)).toBeLessThan(0.71);
    expect(Math.abs((visitor?.y ?? 0) - cy)).toBeLessThan(0.4);
  });

  it("stands one on the tile beside a gun clear of the second hand drawn on its ground", () => {
    // As in #623's 2:30 frame: brb_snacks on (12, 2), the fore gun's second hand on (12, 3) is
    // drawn behind the gun, on (12, 2)'s ground.
    const gun = seatOf("fore_gun", 0);
    const hand = seatOf("fore_gun", 1);
    const s = seats[gun] as { x: number; y: number };
    const crew = crewOf(
      [one(1, gun, s.x, s.y), one(2, hand, s.x, s.y), one(3, seatOf("chart"), s.x, s.y - 1)],
      1,
      0,
    ).map((c) => c.station);
    expect(inTheWay(crew[2], crew[1])).toBe(false);
    expect(inTheWay(crew[2], crew[0])).toBe(false);
  });

  /** How far along the deck `p` is drawn from the middle of tile column `x`, in tiles. */
  const tilesFrom = (p: At, x: number): number => {
    const city = cityOf(1);
    const along = 14 / city.width;
    return Math.abs(xy(p)[0] - (x + 0.5 - city.width / 2) * along) / along;
  };

  it("keeps one on the bow beside the fore gun on its own tile, clear of the wheel and the helmsman", () => {
    // As in #637's 2:30 frame: brb_snacks beside the fore gun was moved to the free side of its
    // tile, in front of the wheel, with the helmsman's hand on its hat.
    const gun = seatOf("fore_gun", 0);
    const hand = seatOf("fore_gun", 1);
    const wheel = seatOf("wheel");
    const s = seats[gun] as { x: number; y: number };
    const w = seats[wheel] as { x: number; y: number };
    for (const dy of [-1, 0, 1]) {
      const crew = crewOf(
        [
          one(1, gun, s.x, s.y),
          one(2, hand, s.x, s.y),
          one(3, wheel, w.x, w.y),
          one(4, seatOf("chart"), s.x, s.y + dy),
        ],
        1,
        0,
      ).map((c) => c.station);
      const [, , helm, visitor] = crew;
      expect(helm?.act).toBe("helm");
      const at = `on the tile ${dy} from the gun's`;
      expect(inTheWay(visitor, heldAt("helm") as readonly [number, number]), at).toBe(false);
      expect(inTheWay(visitor, helm), at).toBe(false);
      // Not aft past the wheel on the next tile (#648's review): the sim has it on the gun's.
      expect(tilesFrom(visitor, s.x), at).toBeLessThan(0.5);
    }
  });

  it("stands one on any tile on its own tile, clear of everyone at their post and what they work", () => {
    // The whole crew at their posts, and one more standing on each deck tile in turn.
    const crew = seats.flatMap((s, i) => (s.duty ? [one(i + 1, i, s.x, s.y)] : []));
    const { width, height } = cityOf(1);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const all = crewOf([...crew, one(999, -1, x, y)], 1, 0).map((c) => c.station);
        const visitor = all.pop();
        // Nearer its own tile's middle than any other's, along the deck.
        expect(tilesFrom(visitor, x), `on (${x}, ${y})`).toBeLessThan(0.5);
        for (const post of all) {
          // The lookout is up the mast.
          if (post.z > 0) continue;
          // At the two ends the hull is too narrow for a third beside a gun's two hands: there it
          // stands as clear as its tile allows, which is beside one of them.
          if ((x === 0 || x === width - 1) && post.act === "gunner") continue;
          const at = `on (${x}, ${y}), by the ${post.act}`;
          expect(inTheWay(visitor, post), at).toBe(false);
          for (const part of [workedAt(post.act), heldAt(post.act)])
            if (part) expect(inTheWay(visitor, part), at).toBe(false);
        }
      }
  });

  it("walks one between any two tiles over the tiles the sim steps it on, never going back", () => {
    // The whole crew at their posts, and one more stepping from each deck tile to each beside it.
    const crew = seats.flatMap((s, i) => (s.duty ? [one(i + 1, i, s.x, s.y)] : []));
    const { width, height } = cityOf(1);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        for (const [tx, ty] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ] as const) {
          if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
          let last: number | undefined;
          for (let i = 0; i <= 8; i++) {
            const done = i / 8;
            const step = { fromX: x, fromY: y, walking: true, done, face: tx < x ? -1 : 1 };
            const walker = crewOf([...crew, one(999, -1, tx, ty, step)], 1, 0).pop()?.station;
            const at = `(${x}, ${y}) to (${tx}, ${ty}) at ${done}`;
            expect(tilesFrom(walker, x + (tx - x) * done), at).toBeLessThan(1);
            const wx = walker?.x ?? 0;
            if (last !== undefined)
              expect((wx - last) * (tx - x), at).toBeGreaterThanOrEqual(-1e-9);
            last = wx;
          }
        }
  });

  it("gives two visitors on one manned tile two places, both clear of the one at work", () => {
    const chart = seatOf("chart");
    const s = seats[chart] as { x: number; y: number };
    const crew = crewOf(
      [one(1, chart, s.x, s.y), one(2, -1, s.x, s.y), one(3, -1, s.x, s.y)],
      1,
      0,
    ).map((c) => c.station);
    expect(inTheWay(crew[1], crew[0])).toBe(false);
    expect(inTheWay(crew[2], crew[0])).toBe(false);
    expect(apart(crew[1], crew[2])).toBeGreaterThan(0.3);
  });

  it("walks the carrier through a manned tile beside the one at work, not over them", () => {
    const chart = seatOf("chart");
    const hold = seatOf("hold");
    const s = seats[chart] as { x: number; y: number };
    const navigator = one(1, chart, s.x, s.y);
    const passing = (done: number) =>
      crewOf(
        [navigator, one(2, hold, s.x, s.y, { fromX: s.x - 1, fromY: s.y, walking: true, done })],
        1,
        0,
      ).map((c) => c.station);
    const [at, there] = passing(1);
    expect(inTheWay(there, at)).toBe(false);
    // Halfway in, it is already clear of the navigator, and the step ends where it would stand.
    expect(inTheWay(passing(0.5)[1], at)).toBe(false);
    const standing = crewOf([navigator, one(2, hold, s.x, s.y)], 1, 0)[1]?.station;
    expect(there?.x).toBeCloseTo(standing?.x ?? 0);
    expect(there?.y).toBeCloseTo(standing?.y ?? 0);
  });

  it("walks the carrier round the navigator, smoothly, coming in from the galley side", () => {
    // As in #623's 0:30 frame: the carrier steps onto the chart's tile from the tile forward of it,
    // and a straight line from there to its place on the tile runs through the navigator.
    const chart = seatOf("chart");
    const hold = seatOf("hold");
    const s = seats[chart] as { x: number; y: number };
    const navigator = one(1, chart, s.x, s.y);
    let last: { x: number; y: number } | undefined;
    for (let i = 0; i <= 20; i++) {
      const done = i / 20;
      const [at, walker] = crewOf(
        [navigator, one(2, hold, s.x, s.y, { fromX: s.x + 1, fromY: s.y, walking: true, done })],
        1,
        0,
      ).map((c) => c.station);
      expect(inTheWay(walker, at), `at ${done} of the step`).toBe(false);
      // A 20th of a step is a frame or two: never more than a fifth of a tile.
      if (last) expect(apart(walker, last)).toBeLessThan(0.2);
      last = walker;
    }
  });

  it("sets the carrier's load down at the forge clear of the smith and the anvil", () => {
    const forge = seatOf("forge");
    const hold = seatOf("hold");
    const f = seats[forge] as { x: number; y: number };
    const end = [...postsOf(1).carry].sort((p, q) => p.x - q.x)[0] as { x: number; y: number };
    const [smith, carrier] = crewOf([one(1, forge, f.x, f.y), one(2, hold, end.x, end.y)], 1, 0);
    expect(carrier?.pose?.haul).toBeGreaterThan(0);
    // Its face toward the forge, out of the way of the smith and the anvil.
    expect(carrier?.station.face).toBe(1);
    expect(inTheWay(carrier?.station, smith?.station)).toBe(false);
    expect(inTheWay(carrier?.station, workedAt("smith") as readonly [number, number])).toBe(false);
    // Walking up to it, the last step ends where it stands.
    const walked = crewOf(
      [one(2, hold, end.x, end.y, { fromX: end.x + 1, fromY: end.y, walking: true, done: 1 })],
      1,
      0,
    )[0];
    expect([walked?.station.x, walked?.station.y]).toEqual([
      carrier?.station.x,
      carrier?.station.y,
    ]);
  });

  it("keeps one standing on the smith's tile out of the way of the smith and the anvil", () => {
    const forge = seatOf("forge");
    const f = seats[forge] as { x: number; y: number };
    const [smith, visitor] = crewOf([one(1, forge, f.x, f.y), one(2, -1, f.x, f.y)], 1, 0);
    const anvil = workedAt("smith") as readonly [number, number];
    // The forge has no room clear of everyone: it may stand behind the anvil, which hides only
    // its feet, but never in front of it.
    const [, vy] = xy(visitor?.station);
    expect(inTheWay(visitor?.station, anvil) && vy > anvil[1]).toBe(false);
    expect(inTheWay(visitor?.station, smith?.station)).toBe(false);
  });

  it("leaves a tile with nobody at a station on it as it was", () => {
    const chart = seatOf("chart");
    const s = seats[chart] as { x: number; y: number };
    // The chart's holder is a tile away, so the two on the chart's tile stand as a pair.
    const crew = crewOf(
      [one(1, chart, s.x + 1, s.y), one(2, -1, s.x, s.y), one(3, -1, s.x, s.y)],
      1,
      0,
    ).map((c) => c.station);
    expect([crew[1]?.x, crew[1]?.y]).toEqual(deckPlace(s.x, s.y, cityOf(1), -1));
    expect([crew[2]?.x, crew[2]?.y]).toEqual(deckPlace(s.x, s.y, cityOf(1), 1));
  });

  it("puts the stoker's rod and the smith's hammer on their work at both transit sizes", () => {
    // Just through the firebox door and the anvil's face, from topcity.ts; the tool's end is TOOL_END from the feet.
    for (const size of [120, 76]) {
      const stoker = workSpot("stoke", -1, size, 100) as readonly [number, number];
      const smith = workSpot("smith", -1, size, 100) as readonly [number, number];
      // Facing the stern, each stands toward the prow of what it works, by its tool's reach.
      expect(stoker[0] - -5.15).toBeCloseTo((0.903 * size) / 100);
      expect(smith[0] - -2.45).toBeCloseTo((0.723 * size) / 100);
      // In front of the boiler, never in it.
      expect(stoker[1]).toBeGreaterThan(0.05);
    }
    expect(workSpot("helm", 1, 120, 100)).toBeNull();
    // The stations are the near size's spots, so a walk to the post ends where it is drawn.
    const station = STATIONS[STATION.stoker] as { x: number; y: number };
    expect([station.x, station.y]).toEqual(workSpot("stoke", -1, 120, 100));
  });

  it("draws a spot as waiting at the muster and at the rail on a landing", () => {
    const spot = seats.findIndex((s) => s.name === "deck" && s.rank > 0);
    const post = seatOf("chart");
    const s = seats[spot] as { x: number; y: number };
    const aboard = [one(1, post, s.x, s.y, { spot })];
    expect(crewOf(aboard, 1, 0, "muster")[0]?.station.act).toBe("idle");
    expect(crewOf(aboard, 1, 0, "landing")[0]?.station.act).toBe("rail");
  });
});

describe("the working parts", () => {
  const bellows = seatOf("bellows");
  const at = seats[bellows] as { x: number; y: number };

  it("hold their first drawing with nobody at them", () => {
    for (let tick = 0; tick < 60; tick++)
      expect(worksOf([], 1, tick)).toEqual({ bellows: 0, wheel: 0, crane: 0, engine: 0 });
  });

  it("change drawing on the ticks their citizen stands at them, and only those", () => {
    const seen = new Set<number>();
    for (let tick = 0; tick < 60; tick++)
      seen.add(worksOf([one(1, bellows, at.x, at.y)], 1, tick).bellows);
    expect(seen.size).toBe(WORK_DRAWINGS.bellows);
    // Walking to it, lying down by it, or on its tile holding another seat, nobody works it.
    const spare = seats.findIndex((s, i) => i !== bellows && s.x === at.x && s.y === at.y);
    for (let tick = 0; tick < 60; tick++) {
      const away = [
        one(1, bellows, at.x, at.y, { walking: true, done: 0.5, fromX: at.x + 1 }),
        one(2, bellows, at.x, at.y, { resting: true }),
        one(3, spare, at.x, at.y),
      ];
      for (const a of away) expect(worksOf([a], 1, tick).bellows).toBe(0);
    }
  });
});
