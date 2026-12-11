import {
  BIOMES,
  CITIES,
  type CitySize,
  type Landing,
  landingFor,
  SIGHTING,
  SIZE_CLASSES,
  SIZES,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { SWEEP } from "../landing/black.ts";
import { HORDE_EYE, HORDE_EYES } from "./horde.ts";
import { LOOK, POOL_FEET } from "./look.ts";
import {
  duskShares,
  evening,
  hazeDusk,
  LAMP_EVENING,
  lampGain,
  pastBox,
  poolFeet,
  poolOf,
  SUNSET,
  TURN,
} from "./night.ts";
import { footOf, insideFoot } from "./shield.ts";

/** Relative luminance of a linear colour, as the bloom pass measures it. */
const lum = (c: { r: number; g: number; b: number }): number =>
  0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe("the dusk on the ground", () => {
  const dusk = {
    w: 4,
    h: 1,
    padX: 0,
    padY: 0,
    at: Float64Array.from([
      SIGHTING,
      SIGHTING + TURN,
      SIGHTING + 3 * TURN,
      Number.POSITIVE_INFINITY,
    ]),
  };
  const at = (ct: number): number[] => {
    const out = new Uint8Array(4);
    duskShares(dusk, ct, out);
    return [...out];
  };

  it("is day on a tile until its tick, and full dusk TURN ticks after", () => {
    expect(at(SIGHTING - 1)).toEqual([0, 0, 0, 0]);
    expect(at(SIGHTING + TURN)).toEqual([255, 0, 0, 0]);
    expect(at(SIGHTING + 2 * TURN)).toEqual([255, 255, 0, 0]);
    expect(at(SIGHTING + 1e6)).toEqual([255, 255, 255, 0]);
  });

  it("turns a little every sixth of a tick, never in one step", () => {
    let last = 0;
    for (let ct = SIGHTING; ct <= SIGHTING + TURN; ct += 1 / 6) {
      const now = at(ct)[0] as number;
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now - last).toBeLessThan(40);
      last = now;
    }
  });
});

describe("the evening and the lamps", () => {
  it("come over the sweep from the sighting", () => {
    expect(evening(SIGHTING - 100)).toBe(0);
    expect(evening(SIGHTING)).toBe(0);
    expect(evening(SIGHTING + SWEEP / 2)).toBeCloseTo(0.5);
    expect(evening(SIGHTING + SWEEP)).toBe(1);
    expect(lampGain(SIGHTING - 1)).toBe(1);
    expect(lampGain(SIGHTING + SWEEP)).toBe(LAMP_EVENING);
  });

  it("turn the haze with the farthest country, ahead of the evening", () => {
    expect(hazeDusk(SIGHTING)).toBe(0);
    expect(hazeDusk(SIGHTING + TURN)).toBe(1);
    for (let t = 1; t < SWEEP; t++)
      expect(hazeDusk(SIGHTING + t)).toBeGreaterThanOrEqual(evening(SIGHTING + t));
  });

  it("keep lit windows under the bloom threshold by day and over it at dusk", () => {
    for (const c of [LOOK.window, LOOK.lamp]) {
      expect(lum(c)).toBeLessThan(LOOK.bloom.threshold);
      expect(lum(c) * LAMP_EVENING).toBeGreaterThan(LOOK.bloom.threshold);
    }
  });
});

describe("the pool", () => {
  const landings = (): { what: string; size: CitySize; landing: Landing }[] => {
    const out: { what: string; size: CitySize; landing: Landing }[] = [];
    for (const size of [1, 2] as const)
      for (const cls of SIZE_CLASSES) {
        if (!SIZES[size][cls]) continue;
        for (const biome of BIOMES)
          out.push({
            what: `${size} ${cls} ${biome}`,
            size,
            landing: landingFor(size, { seed: 1, size: cls, biome, level: 5 }),
          });
      }
    return out;
  };

  it("steps out from the hull with its middle step inside the shield's foot", () => {
    for (const { what, size, landing } of landings()) {
      const [w, h] = CITIES[size].hull;
      const c = landing.city;
      const box = [c.x, c.y, c.x + w, c.y + h] as const;
      const foot = footOf(landing);
      const pool = poolOf(box, foot.pts);
      const [inner, mid] = pool.steps;
      expect(inner, what).toBeGreaterThan(0);
      expect(inner, what).toBeLessThan(mid);
      // Every tile centre within the middle step, past the hull, is in the yard on most landings'
      // every side; allow a few where the foot pinches in by the ramp.
      let within = 0;
      let yard = 0;
      for (let y = 0; y < landing.height; y++)
        for (let x = 0; x < landing.width; x++) {
          const d = pastBox(box, x + 0.5, y + 0.5);
          if (d === 0 || d > mid) continue;
          within++;
          if (insideFoot(foot, x + 0.5, y + 0.5)) yard++;
        }
      expect(within, what).toBeGreaterThan(0);
      expect(yard / within, what).toBeGreaterThan(0.9);
    }
  });

  it("puts a disc at the feet of each citizen out, nearest the city first, and none aboard", () => {
    const out = new Float32Array(2 * POOL_FEET);
    poolFeet(
      [
        { x: 10, y: 0, z: 0 },
        { x: 2, y: 0, z: 1.4 },
        { x: 3, y: 4, z: 0 },
      ],
      0,
      0,
      out,
    );
    expect([...out.slice(0, 4)]).toEqual([3, 4, 10, 0]);
    // The rest are parked off the map, where no ground is.
    for (let i = 4; i < out.length; i++) expect(Math.abs(out[i] as number)).toBeGreaterThan(1e4);
    const many = Array.from({ length: POOL_FEET + 10 }, (_, i) => ({ x: i, y: 0, z: 0 }));
    poolFeet(many.reverse(), 0, 0, out);
    expect(out[0]).toBe(0);
    expect(out[2 * (POOL_FEET - 1)]).toBe(POOL_FEET - 1);
  });

  it("is lit once the sun has set, and the sun leaves too little for a hard shadow", () => {
    expect(1 - SUNSET * evening(SIGHTING + SWEEP)).toBeLessThan(0.05);
    expect(1 - SUNSET * evening(SIGHTING - 1)).toBe(1);
  });
});

describe("the horde's eyes", () => {
  it("are the bible's red-orange and glow past the bloom threshold", () => {
    expect(HORDE_EYE.getHexString()).toBe("ff6a2a");
    expect(lum(HORDE_EYE) * HORDE_EYES).toBeGreaterThan(LOOK.bloom.threshold);
  });
});
