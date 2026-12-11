import { describe, expect, it } from "vitest";
import { gearAt, lookOf } from "../citizen/look.ts";
import type { Pose } from "../citizen/pose.ts";
import { Figures, figureCacheStats, glsl } from "./citizen.ts";
import type { Citizen3 } from "./frame.ts";

const citizen = (id: number, name: string, pose: Pose): Citizen3 => ({
  id,
  x: 0,
  y: 0,
  z: 0,
  dress: { look: lookOf(name), gear: gearAt(10, "blade") },
  pose,
  facing: "SE",
  load: 3,
});

describe("Figures", () => {
  it("draws a citizen in its last figure while the frame's budget is spent", () => {
    const figures = new Figures(0);
    figures.begin();
    const first = figures.mesh(citizen(1, "budget_a", "stand")).geometry;
    figures.end();
    const before = figureCacheStats();
    figures.begin();
    const next = figures.mesh(citizen(1, "budget_a", "walk-l-up")).geometry;
    figures.end();
    expect(next).toBe(first);
    const after = figureCacheStats();
    expect(after.held - before.held).toBe(1);
    expect(after.builds).toBe(before.builds);
  });

  it("builds a citizen with no figure yet whatever the budget", () => {
    const figures = new Figures(0);
    figures.begin();
    const m = figures.mesh(citizen(2, "budget_b", "stand"));
    figures.end();
    expect(m.geometry.getAttribute("position").count).toBeGreaterThan(0);
  });

  it("builds the new figure within the budget, and finds it again", () => {
    const figures = new Figures(1000);
    figures.begin();
    const a = figures.mesh(citizen(3, "budget_c", "stand")).geometry;
    const b = figures.mesh(citizen(3, "budget_c", "walk-l-up")).geometry;
    figures.end();
    expect(b).not.toBe(a);
    const before = figureCacheStats();
    figures.begin();
    expect(figures.mesh(citizen(3, "budget_c", "walk-l-up")).geometry).toBe(b);
    figures.end();
    expect(figureCacheStats().hits - before.hits).toBe(1);
  });

  it("marks a body on the ground for the covered pass", () => {
    const figures = new Figures();
    figures.begin();
    const down = figures.mesh(citizen(4, "budget_d", "down")).geometry.getAttribute("down");
    const up = figures.mesh(citizen(5, "budget_d", "stand")).geometry.getAttribute("down");
    figures.end();
    expect(down.getX(0)).toBe(1);
    expect(up.getX(0)).toBe(0);
  });
});

describe("glsl", () => {
  // `vec3 * 1` doesn't compile, and the covered pass went dark with it.
  it("writes whole numbers as floats", () => {
    expect(glsl(1)).toBe("1.0");
    expect(glsl(0.85)).toBe("0.85");
  });
});
