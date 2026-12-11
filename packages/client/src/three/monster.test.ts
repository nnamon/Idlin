import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FAMILIES, LEADER } from "../lookdev/c-monster.ts";
import { LOOK } from "./look.ts";
import { HIDE3D, varietyOf } from "./monster.ts";

const hsl = (hex: string): { h: number; s: number; l: number } =>
  new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);

describe("the monsters' hides", () => {
  it("run from near black to the lit step, darkest first, and stay dark", () => {
    for (const f of FAMILIES) {
      const ls = HIDE3D[f].map((c) => hsl(c).l);
      for (let i = 1; i < ls.length; i++) expect(ls[i]).toBeGreaterThan(ls[i - 1] as number);
      // A step above black at the bottom, and the body under the ground's values.
      expect(ls[0]).toBeGreaterThan(0.03);
      expect(ls[2]).toBeLessThan(hsl(LOOK.ground.grass?.[0] as string).l * 0.8);
    }
  });

  it("carry umber, slate and oxblood, apart from each other", () => {
    const hue = (f: (typeof FAMILIES)[number]): number => hsl(HIDE3D[f][2]).h * 360;
    expect(hue("fodder")).toBeGreaterThan(15);
    expect(hue("fodder")).toBeLessThan(40);
    expect(hue("hunter")).toBeGreaterThan(200);
    expect(hue("hunter")).toBeLessThan(230);
    expect(hue("brute") > 330 || hue("brute") < 5).toBe(true);
    for (const f of FAMILIES) expect(hsl(HIDE3D[f][2]).s).toBeGreaterThan(0.25);
  });
});

describe("a body's variety", () => {
  it("is the same for the same id", () => {
    expect(varietyOf(1234, "hunter", 1)).toEqual(varietyOf(1234, "hunter", 1));
  });

  it("stays in range, and no two bodies of a run of ids are drawn alike", () => {
    for (const f of FAMILIES) {
      const seen = new Set<string>();
      for (let id = 500; id < 506; id++) {
        const v = varietyOf(id, f, 0);
        expect(v.scale).toBeGreaterThanOrEqual(0.85);
        expect(v.scale).toBeLessThanOrEqual(1.15);
        expect(Math.abs(v.yaw)).toBeLessThanOrEqual(0.25);
        expect(v.value).toBeGreaterThanOrEqual(0.86);
        expect(v.value).toBeLessThanOrEqual(1.14);
        seen.add(`${v.scale.toFixed(3)} ${v.yaw.toFixed(3)}`);
      }
      expect(seen.size).toBe(6);
    }
  });

  it("never draws a pack's leader smaller than a hound of its pack", () => {
    let most = 0;
    let least = Infinity;
    for (let id = 1; id < 2000; id++) {
      most = Math.max(most, varietyOf(id, "hunter", id % 3).scale);
      least = Math.min(least, varietyOf(id, "hunter", LEADER).scale);
    }
    expect(least).toBeGreaterThanOrEqual(most - 1e-9);
  });
});
