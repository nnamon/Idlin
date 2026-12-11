import { describe, expect, it } from "vitest";
import { blinks, throughFlips } from "./flicker.ts";

describe("the silhouettes' flicker count", () => {
  it("counts each citizen coming on or going off", () => {
    expect(throughFlips([[], [1], [1, 2], [2], [2]])).toBe(3);
    expect(throughFlips([[4], [4], [4]])).toBe(0);
  });

  it("calls a run shorter than a tick between two of the other state a blink", () => {
    const on = [1];
    const off: number[] = [];
    // Off, on for two frames, off: a blink. On for six frames: not one.
    expect(blinks([off, on, on, off, off])).toBe(1);
    expect(blinks([off, on, on, on, on, on, on, off])).toBe(0);
    // Off for one frame between two on: a blink.
    expect(blinks([on, on, off, on])).toBe(1);
    // A run at either end isn't bounded on both sides.
    expect(blinks([on, off, off])).toBe(0);
  });
});
