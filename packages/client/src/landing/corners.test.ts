import {
  type Actor,
  createCity,
  LEGS_PLANT,
  MARCH,
  type PackState,
  readMessage,
  step,
  viewerMessage,
  type World,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { campMonsters, shippedPrograms } from "../../../sim/src/testing.ts";
import { CornerFeed, clockLabel, clockText, LOG_HOLD } from "./corners.ts";
import { ALERT, AWAKE, REST, wantWake } from "./poses.ts";

const monsters = campMonsters();
const programs = { ...shippedPrograms(), ...monsters.programs };

/** The first city with these chatters aboard. */
function cityWith(names: readonly string[]): World {
  const world = createCity(1, programs, monsters.kinds);
  step(
    world,
    names.map((name, k) => ({ type: "join", account: String(k + 1), name, role: "viewer" })),
  );
  return world;
}

const read = (world: World) =>
  readMessage(viewerMessage(world, []), null, programs, monsters.kinds);

describe("the corners", () => {
  it("counts everyone aboard, and nobody out, before the plant", () => {
    const world = cityWith(["goofguy", "pixelwitch", "mossy_dan"]);
    for (let i = 0; i < 30; i++) step(world);
    const feed = new CornerFeed();
    feed.take(read(world));
    expect(feed.counts()).toEqual([0, 3, 0, 0]);
  });

  it("logs a citizen struck down, and holds each line two seconds before the next", () => {
    const world = cityWith(["goofguy", "pixelwitch"]);
    const feed = new CornerFeed();
    const next = (downed: number | null): void => {
      step(world);
      const message = read(world);
      // A down as the sim records one: the citizen's count of downs goes up.
      if (downed !== null) {
        const actor = message.world.actors[downed];
        if (actor) actor.deaths++;
      }
      feed.take(message);
    };
    next(null);
    expect(feed.log).toBeNull();
    next(0);
    expect(feed.log).toEqual({ who: "goofguy", what: "down" });
    next(1);
    // Up for LOG_HOLD seconds (ten ticks a second) before the next waiting line.
    for (let i = 1; i < LOG_HOLD * 10 - 1; i++) {
      next(null);
      expect(feed.log?.who).toBe("goofguy");
    }
    next(null);
    expect(feed.log).toEqual({ who: "pixelwitch", what: "down" });
  });

  it("counts down to the plant in transit, then to the march once landed", () => {
    const world = cityWith(["goofguy"]);
    const feed = new CornerFeed();
    while (world.tick < 300) step(world);
    feed.take(read(world));
    const transit = feed.corners(world.tick / 10);
    expect(transit?.to).toBe("landing");
    expect(transit?.left).toBeCloseTo((LEGS_PLANT - world.tick) / 10, 9);
    expect(transit?.head).toMatch(/^(Small|Medium|Large) \d+–\d+$/);
    while (world.tick < LEGS_PLANT + 50) step(world);
    feed.take(read(world));
    const landed = feed.corners(world.tick / 10 + 0.5);
    expect(landed?.to).toBe("march");
    expect(landed?.left).toBeCloseTo((MARCH - world.tick) / 10 - 0.5, 9);
    expect(landed?.counts[1]).toBe(1);
  });

  it("letters the clock in minutes and seconds, rounded up, and what it counts to", () => {
    expect(clockText(150)).toBe("2:30");
    expect(clockText(59.2)).toBe("1:00");
    expect(clockText(0)).toBe("0:00");
    expect(clockText(-3)).toBe("0:00");
    expect(clockLabel("march")).toBe("to the march");
    expect(clockLabel("lift-off")).toBe("to lift-off");
  });
});

describe("how awake a monster is", () => {
  const monster = (o: Partial<Actor>): Actor =>
    ({ id: 9, x: 0, y: 0, windup: 0, recover: 0, moveTicksLeft: 0, ...o }) as Actor;
  const citizen = (id: number, x: number): Actor => ({ id, x, y: 0 }) as Actor;
  const pack = (o: Partial<PackState>): PackState => ({ leader: 1, target: 0, ...o }) as PackState;

  it("is awake winding up, recovering, or struck in the last two seconds", () => {
    expect(wantWake(monster({ windup: 1 }), undefined, [], undefined, 100)).toBe(AWAKE);
    expect(wantWake(monster({ recover: 1 }), undefined, [], undefined, 100)).toBe(AWAKE);
    expect(wantWake(monster({}), undefined, [], 81, 100)).toBe(AWAKE);
    expect(wantWake(monster({}), undefined, [], 80, 100)).toBe(REST);
  });

  it("goes by its pack's quarry, a citizen near, and its pack's lead", () => {
    const near = citizen(5, 4);
    const far = citizen(6, 40);
    expect(wantWake(monster({}), pack({ target: 5 }), [near], undefined, 0)).toBe(AWAKE);
    expect(wantWake(monster({}), pack({ target: 6 }), [far], undefined, 0)).toBe(ALERT);
    expect(wantWake(monster({}), undefined, [near], undefined, 0)).toBe(ALERT);
    expect(wantWake(monster({ moveTicksLeft: 2 }), undefined, [near], undefined, 0)).toBe(AWAKE);
    expect(wantWake(monster({}), pack({ leader: 9 }), [far], undefined, 0)).toBe(ALERT);
    expect(wantWake(monster({}), pack({}), [far], undefined, 0)).toBe(REST);
  });
});
