import { describe, expect, it } from "vitest";
import { changedPixels, flickerIndex, worstCut } from "./flicker.ts";

describe("the flicker index", () => {
  it("is the largest share of blocks that changed sharply between two frames", () => {
    expect(
      flickerIndex([
        [0, 0, 0, 0],
        [0, 0, 0, 30],
        [0, 0, 100, 100],
      ]),
    ).toBe(0.5);
    expect(
      flickerIndex([
        [0, 0, 0, 0],
        [10, 10, 10, 10],
      ]),
    ).toBe(0);
    expect(() => flickerIndex([[0], [0, 0]])).toThrow(RangeError);
  });
});

describe("cuts", () => {
  it("counts the pixels that differ in colour, not in alpha", () => {
    const a = [1, 2, 3, 255, 9, 9, 9, 255, 0, 0, 0, 255];
    expect(changedPixels(a, [1, 2, 3, 0, 9, 9, 8, 255, 1, 0, 0, 255])).toBe(2);
    expect(changedPixels(a, a)).toBe(0);
    expect(() => changedPixels(a, [0, 0, 0, 0])).toThrow(RangeError);
  });

  it("finds the frame that changes far more than the twelve round it", () => {
    const steady = Array.from({ length: 30 }, (_, i) => 1000 + (i % 3) * 10);
    expect(worstCut(steady).ratio).toBeLessThan(1.1);
    const cut = [...steady];
    cut[17] = 2_073_600;
    expect(worstCut(cut)).toEqual({ ratio: 2_073_600 / 1010, at: 17 });
    // A still clip has nothing changing; one frame that moves stands out against the floor of 1.
    expect(worstCut([0, 0, 0, 500, 0, 0])).toEqual({ ratio: 500, at: 3 });
    expect(worstCut([7])).toEqual({ ratio: 0, at: -1 });
  });
});
