import { describe, expect, it } from "vitest";
import { coverOrder } from "./live.ts";

type Thing = { name: string; key: number; order: number; citizen: boolean };
const thing = (name: string, key: number, citizen: boolean, order = 10): Thing => ({
  name,
  key,
  order,
  citizen,
});
const names = (list: readonly Thing[]): string[] => list.map((t) => t.name);

describe("coverOrder", () => {
  it("draws a brute whose feet are south of a citizen's before the citizen", () => {
    const citizen = thing("citizen", 500, true);
    const brute = thing("brute", 512, false);
    expect(names(coverOrder([], [brute, citizen]))).toEqual(["brute", "citizen"]);
    expect(names(coverOrder([], [citizen, brute]))).toEqual(["brute", "citizen"]);
  });

  it("keeps the same order between a citizen and a monster as their feet cross", () => {
    // A citizen walking south past a brute: the order is the same on every frame.
    const brute = thing("brute", 500, false);
    for (let key = 480; key <= 520; key += 2) {
      const citizen = thing("citizen", key, true);
      expect(names(coverOrder([], [citizen, brute]))).toEqual(["brute", "citizen"]);
    }
  });

  it("keeps foot order among monsters, places and markers, and among citizens", () => {
    const standing = [
      thing("c-south", 700, true),
      thing("hound-south", 650, false),
      thing("den", 300, false, 0),
      thing("c-north", 400, true),
      thing("marker", 650, false, 5),
      thing("brute-north", 200, false),
    ];
    expect(names(coverOrder([], standing))).toEqual([
      "brute-north",
      "den",
      "marker",
      "hound-south",
      "c-north",
      "c-south",
    ]);
  });

  it("puts a downed citizen over standing monsters and under standing citizens", () => {
    const lying = [thing("down-citizen", 600, true, 0), thing("dead-hound", 610, false, 0)];
    const standing = [thing("brute", 620, false), thing("citizen", 590, true)];
    expect(names(coverOrder(lying, standing))).toEqual([
      "dead-hound",
      "brute",
      "down-citizen",
      "citizen",
    ]);
  });
});
