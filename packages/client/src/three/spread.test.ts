import { describe, expect, it } from "vitest";
import { DEPTH, SHEAR } from "../landing/project.ts";
import { APART, EASE, type Footing, MOST, Spread, spreadOf } from "./spread.ts";

const TALL = 1.25;
const across = (f: Footing, dx: number): number => f.x + dx - SHEAR * f.y;

describe("spreadOf", () => {
  it("draws two citizens a few pixels apart a figure's width apart", () => {
    // goofguy and Ravenclaw_Rae at peace:3000: about 5 px apart at 32 px a tile.
    const pair: Footing[] = [
      { id: 7, x: 10, y: 10 },
      { id: 3, x: 10.15, y: 10.02 },
    ];
    const d = spreadOf(pair, TALL);
    const [a, b] = pair as [Footing, Footing];
    const gap = Math.abs(across(b, d.get(3) ?? 0) - across(a, d.get(7) ?? 0));
    expect(gap).toBeGreaterThan(APART * TALL * 0.95);
    // The one east stays east.
    expect(across(b, d.get(3) ?? 0)).toBeGreaterThan(across(a, d.get(7) ?? 0));
  });

  it("splits two on one spot by id, the same every time", () => {
    const one: Footing[] = [
      { id: 2, x: 5, y: 5 },
      { id: 9, x: 5, y: 5 },
    ];
    const d = spreadOf(one, TALL);
    expect(d.get(9)).toBeGreaterThan(0);
    expect(d.get(2)).toBeLessThan(0);
    expect(spreadOf([...one].reverse(), TALL)).toEqual(d);
  });

  it("leaves alone those already apart, across or in depth", () => {
    const d = spreadOf(
      [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: TALL, y: 0 },
        // Straight behind the first by more than a figure's height on screen.
        { id: 3, x: SHEAR * (TALL / DEPTH), y: TALL / DEPTH },
      ],
      TALL,
    );
    expect(d.size).toBe(0);
  });

  it("moves no one further than MOST in a knot", () => {
    const knot: Footing[] = [];
    for (let i = 0; i < 9; i++) knot.push({ id: i, x: 20 + (i % 3) * 0.1, y: 20 });
    const d = spreadOf(knot, TALL);
    for (const v of d.values()) expect(Math.abs(v)).toBeLessThanOrEqual(MOST + 1e-9);
    expect(d.size).toBe(9);
  });

  it("slides two citizens past each other with no jump when one walks across the other", () => {
    // The review's case on #975: 0.3 rows apart in depth, one walking east 0.02 tile a frame,
    // at 60 frames a second (a sixth of a tick a frame).
    const s = new Spread();
    const still = { id: 1, x: 10, y: 10 };
    let was: [number, number] | null = null;
    let most = 0;
    for (let k = 0; k <= 200; k++) {
      const walker = { id: 2, x: 8 + 0.02 * k, y: 10.3 };
      const d = s.of([still, walker], TALL, k / 6);
      const now: [number, number] = [still.x + (d.get(1) ?? 0), walker.x + (d.get(2) ?? 0)];
      if (was) most = Math.max(most, Math.abs(now[0] - was[0]), Math.abs(now[1] - was[1]));
      was = now;
    }
    expect(most).toBeLessThanOrEqual(0.02 + EASE / 6 + 1e-9);
    // Well past each other, neither is moved.
    expect(was?.[0]).toBe(10);
    expect(was?.[1]).toBeCloseTo(12, 9);
  });

  it("takes the spread whole on the first frame and after a jump in time", () => {
    const pair: Footing[] = [
      { id: 7, x: 10, y: 10 },
      { id: 3, x: 10.15, y: 10.02 },
    ];
    const s = new Spread();
    expect(s.of(pair, TALL, 100)).toEqual(spreadOf(pair, TALL));
    const apart: Footing[] = [
      { id: 7, x: 10, y: 10 },
      { id: 3, x: 14, y: 10 },
    ];
    expect(s.of(apart, TALL, 100 + 1 / 6).size).toBeGreaterThan(0);
    expect(s.of(apart, TALL, 200).size).toBe(0);
  });
});
