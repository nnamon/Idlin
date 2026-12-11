import { describe, expect, it } from "vitest";
import { hashAtlas } from "./atlas.ts";
import { type Cycle, LEGS_PLANT, RAMP_DOWN } from "./cycle.ts";
import { forgetGrounds, landingAhead, landingFor, landingGround } from "./deck.ts";
import { generateLanding, hashLanding } from "./landing.ts";
import { CROWDS, crewCity } from "./testing.ts";
import {
  AHEAD_TICKS,
  crewLanding,
  hashWorld,
  nextLanding,
  prepareLanding,
  step,
  type World,
} from "./world.ts";

const runTo = (world: World, tick: number, prepare: boolean): number => {
  let pieces = 0;
  while (world.tick < tick) {
    step(world);
    if (prepare && !prepareLanding(world)) pieces++;
  }
  return pieces;
};

const city2 = (): World =>
  crewCity({ seed: 5, city: 2, size: "large", level: CROWDS[2].level, tiers: CROWDS[2][15] });

describe("making the landing ahead", { timeout: 120_000 }, () => {
  it("names the crew's landing only in the ticks before legs-plant", () => {
    const world = city2();
    // `crewLanding` names it from the cycle's 0:00, for the viewer to lay the land ahead early.
    const early = crewLanding(world);
    expect(early).toMatchObject({ ...(world.cycle as Cycle).landing, extraDens: 1 });
    runTo(world, LEGS_PLANT - AHEAD_TICKS - 1, false);
    expect(nextLanding(world)).toBeNull();
    expect(crewLanding(world)).toEqual(early);
    step(world);
    const input = nextLanding(world);
    expect(input).toMatchObject({ ...(world.cycle as Cycle).landing, extraDens: 1 });
    expect(input?.far).toBeGreaterThanOrEqual(CROWDS[2].level);
    expect(crewLanding(world)).toEqual(input);
    runTo(world, LEGS_PLANT, false);
    expect(nextLanding(world)).toBeNull();
    expect(crewLanding(world)).toBeNull();
  });

  it("makes what the legs-plant and ramp ticks would make, and changes nothing in the world", () => {
    forgetGrounds();
    const ahead = city2();
    const pieces = runTo(ahead, LEGS_PLANT - 1, true);
    // The base's 14 stages, the landing and both grounds, each on a tick of its own.
    expect(pieces).toBe(14 + 1 + 1 + 1);
    expect(prepareLanding(ahead)).toBe(true);
    const input = nextLanding(ahead);
    if (!input) throw new Error("no landing ahead");
    const made = landingFor(2, input);
    const grounds = [false, true].map((ramp) => hashAtlas(landingGround(2, input, ramp)));
    // The same as each made from nothing.
    forgetGrounds();
    expect(hashLanding(made)).toBe(hashLanding(generateLanding({ ...input, city: 2 })));
    expect([false, true].map((ramp) => hashAtlas(landingGround(2, input, ramp)))).toEqual(grounds);
    // The world plants on that landing, as one never made ahead does.
    forgetGrounds();
    const plain = city2();
    for (const tick of [LEGS_PLANT, RAMP_DOWN + 1]) {
      runTo(ahead, tick, true);
      runTo(plain, tick, false);
      expect(hashWorld(ahead)).toBe(hashWorld(plain));
    }
    expect((ahead.cycle as Cycle).landing).toEqual(input);
  });

  it("finishes a base made for one crew for another, and leaves a refused input to the tick", () => {
    forgetGrounds();
    const input = { seed: 77, size: "small", biome: "fen", level: 3 } as const;
    while (!landingAhead(1, { ...input, far: 20, extraDens: 1, extraCaches: 1 }));
    const other = { ...input, far: 40, extraDens: 3, extraCaches: 2 };
    expect(hashLanding(landingFor(1, other))).toBe(
      hashLanding(generateLanding({ ...other, city: 1 })),
    );
    const bad = { ...input, level: 0 };
    expect(landingAhead(1, bad)).toBe(true);
    expect(() => landingFor(1, bad)).toThrow("level must be a whole number");
  });
});
