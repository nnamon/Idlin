import { describe, expect, it } from "vitest";
import { killingBlows } from "./blows3d.ts";

describe("which of a tick's blows killed", () => {
  it("gives the kill to the last blow on a target that went, and none to the hits before it", () => {
    // Two citizens hit hound 7 on the tick it dies; hound 8 is hit and lives; citizen 3 goes down.
    const blows = [{ target: 7 }, { target: 8 }, { target: 7 }, { target: 3 }];
    const went = new Set([7, 3]);
    expect(killingBlows(blows, (t) => went.has(t))).toEqual([false, false, true, true]);
  });

  it("gives no kill when nothing went", () => {
    expect(killingBlows([{ target: 1 }, { target: 1 }], () => false)).toEqual([false, false]);
    expect(killingBlows([], () => true)).toEqual([]);
  });
});
