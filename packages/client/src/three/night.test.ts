import { SIGHTING } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { SWEEP } from "../landing/black.ts";
import { LOOK } from "./look.ts";
import { duskShares, evening, hazeDusk, LAMP_EVENING, lampGain, TURN } from "./night.ts";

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
