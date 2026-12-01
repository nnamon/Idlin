import { describe, expect, it } from "vitest";
import { byMinute } from "../scripts/every-tick.ts";

describe("byMinute", () => {
  it("gives each minute's mean and lowest, the minute starting at its first count", () => {
    // A dip two ticks after the first minute's sample, as dens letting packs out on the minute make.
    expect(byMinute([42, 40, 31, 33, 50, 52, 48, 46], 4)).toEqual([
      { mean: 36.5, least: 31 },
      { mean: 49, least: 46 },
    ]);
  });

  it("keeps a short last minute and gives nothing for no counts", () => {
    expect(byMinute([5, 7, 9, 2, 4], 3)).toEqual([
      { mean: 7, least: 5 },
      { mean: 3, least: 2 },
    ]);
    expect(byMinute([], 600)).toEqual([]);
  });
});
