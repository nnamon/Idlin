import { describe, expect, it } from "vitest";
import { DEPTH, SHEAR } from "../landing/project.ts";
import {
  coveredShare,
  HIDE_UNDER,
  HOLD,
  type Laid,
  outlineOf,
  ROWS,
  ringMeets,
  ringOf,
  SHOW_AT,
  Through,
} from "./cover.ts";

/** A flat upright sheet facing the camera, `w` wide and one unit tall, in three's axes. */
function sheet(w: number): Float32Array {
  const [l, r] = [-w / 2, w / 2];
  // Two triangles: (l,0) (r,0) (r,1) and (l,0) (r,1) (l,1), at Z = 0.
  return new Float32Array([l, 0, 0, r, 0, 0, r, 1, 0, l, 0, 0, r, 1, 0, l, 1, 0]);
}

const at = (x: number, y: number, w = 0.4, k = 1): Laid => ({
  x,
  y,
  z: 0,
  k,
  outline: outlineOf(sheet(w)),
});

describe("outlineOf", () => {
  it("cuts an upright sheet into rows as wide as it is", () => {
    const o = outlineOf(sheet(0.4));
    // Up is screen-up: the top row's edge is a unit above the feet.
    expect(o.top).toBeCloseTo(-1, 5);
    expect(o.step).toBeCloseTo(1 / ROWS, 5);
    for (let r = 0; r < ROWS; r++) {
      expect(o.lo[r]).toBeCloseTo(-0.2, 2);
      expect(o.hi[r]).toBeCloseTo(0.2, 2);
    }
  });

  it("fills every row a long thin part crosses, though its corners are only at its ends", () => {
    // One sliver of a triangle from the feet to the top, like a spear's shaft.
    const o = outlineOf(new Float32Array([0, 0, 0, 0.01, 0, 0, 0.3, 1, 0]));
    for (let r = 0; r < ROWS; r++) expect(o.hi[r]).toBeGreaterThanOrEqual(o.lo[r] as number);
    // And leans as the shaft does: further right higher up.
    expect(o.hi[0]).toBeGreaterThan(o.hi[ROWS - 1] as number);
  });

  it("puts a point further south lower on screen and to the left, as the projection does", () => {
    const o = outlineOf(new Float32Array([0, 0, 1, 0.1, 0, 1, 0, 0.5, 1]));
    expect(o.top).toBeCloseTo(DEPTH - 0.5, 5);
    expect(o.lo[0]).toBeCloseTo(-SHEAR, 2);
  });

  it("indexed or not, the same", () => {
    const flat = sheet(0.4);
    const pos = new Float32Array([-0.2, 0, 0, 0.2, 0, 0, 0.2, 1, 0, -0.2, 1, 0]);
    const a = outlineOf(flat);
    const b = outlineOf(pos, [0, 1, 2, 0, 2, 3]);
    expect([...b.lo]).toEqual([...a.lo]);
    expect([...b.hi]).toEqual([...a.hi]);
  });
});

describe("coveredShare", () => {
  it("is nothing with no monster near", () => {
    expect(coveredShare(at(0, 0), [])).toBe(0);
    expect(coveredShare(at(0, 0), [at(5, 0.01)])).toBe(0);
  });

  it("is the whole figure under a monster in front of it, and none under one behind", () => {
    expect(coveredShare(at(0, 0), [at(0, 0.001, 1, 1.2)])).toBeCloseTo(1, 1);
    expect(coveredShare(at(0, 0), [at(0, -0.001, 1, 1.2)])).toBe(0);
  });

  it("is half the figure under a monster over its right half", () => {
    // 0.6 wide from x = 0 rightward, taller than the figure.
    expect(coveredShare(at(0, 0), [at(0.3, 0.001, 0.4, 1.5)])).toBeCloseTo(0.5, 1);
  });

  it("counts the bottom of a figure under a low body, by area", () => {
    // A body a third of the figure's height, wider than it, standing just in front.
    const low = at(0, 0.001, 1.5, 1 / 3);
    const share = coveredShare(at(0, 0), [low]);
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(0.4);
  });

  it("counts two monsters over the same part once", () => {
    const m = at(0.3, 0.001, 0.4, 1.5);
    expect(coveredShare(at(0, 0), [m, m])).toBeCloseTo(0.5, 1);
  });
});

/** Runs one citizen through shares a sixth of a tick apart, as the capture draws, from `t0`. */
function run(t: Through, id: number, shares: readonly number[], t0 = 0): boolean[] {
  return shares.map((s, i) => {
    t.begin();
    const on = t.show(id, s, t0 + i / 6);
    t.end();
    return on;
  });
}
/** Frames over HOLD ticks: one to start the wait, HOLD ticks of them, and one for rounding. */
const HELD = HOLD * 6 + 2;

describe("Through", () => {
  it("comes on at a fifth covered once that has held, and never under it", () => {
    const t = new Through();
    expect(run(t, 1, Array(30).fill(SHOW_AT - 0.01)).some(Boolean)).toBe(false);
    // Waiting from tick 5: still off a sixth of a tick short of HOLD, on once it has held.
    expect(run(t, 1, Array(HOLD * 6).fill(SHOW_AT), 5).some(Boolean)).toBe(false);
    t.begin();
    expect(t.show(1, SHOW_AT, 5 + HOLD)).toBe(true);
    t.end();
    expect(t.showing()).toEqual([1]);
  });

  it("starts a citizen first laid under cover showing, with no wait", () => {
    const t = new Through();
    expect(run(t, 4, [0.5])).toEqual([true]);
    expect(run(t, 5, [0.1])).toEqual([false]);
    expect(t.flips).toBe(0);
  });

  it("holds on while the share wobbles between the two marks, and goes off under the lower", () => {
    const t = new Through();
    run(t, 7, [0, ...Array(HELD).fill(0.3)]);
    const wobble = [0.19, 0.13, 0.18, 0.14, 0.19, 0.13, 0.17, 0.12, 0.19];
    expect(run(t, 7, wobble, 10).every(Boolean)).toBe(true);
    expect(t.flips).toBe(1);
    expect(run(t, 7, Array(HELD).fill(HIDE_UNDER - 0.01), 20).at(-1)).toBe(false);
    expect(t.flips).toBe(2);
    // And stays off through the same wobble.
    expect(run(t, 7, wobble, 30).some(Boolean)).toBe(false);
    expect(t.flips).toBe(2);
  });

  it("doesn't blink for a frame or two of cover, nor of none", () => {
    // The capture's two blinks: on for one frame, and off for two between frames on.
    const t = new Through();
    expect(run(t, 6, [0, 0, 0.6, 0, 0, 0]).some(Boolean)).toBe(false);
    run(t, 14, [0, ...Array(HELD).fill(0.4)], 1);
    expect(run(t, 14, [0.4, 0, 0, 0.4, 0.4], 10).every(Boolean)).toBe(true);
    expect(t.flips).toBe(1);
  });

  it("forgets a citizen that isn't laid, so it doesn't come back on by itself", () => {
    const t = new Through();
    run(t, 3, Array(HELD).fill(0.5));
    t.begin();
    t.end();
    expect(t.showing()).toEqual([]);
    t.begin();
    expect(t.show(3, 0.15, 10)).toBe(false);
    t.end();
  });

  it("starts the wait again when time runs back", () => {
    const t = new Through();
    run(t, 2, [0, ...Array(6).fill(0.5)], 100);
    // A page run on from an earlier tick: the wait starts there, not at 100.
    expect(run(t, 2, Array(6).fill(0.5), 40).some(Boolean)).toBe(false);
  });
});

describe("ringOf", () => {
  it("rings the figure on screen at the view's scale and origin", () => {
    const ring = ringOf(at(2, 0, 0.4, 1), { tile: 10, ox: 100, oy: 200 });
    const xs = [...ring].filter((_, i) => i % 2 === 0);
    const ys = [...ring].filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeCloseTo(118, 1);
    expect(Math.max(...xs)).toBeCloseTo(122, 1);
    expect(Math.min(...ys)).toBeCloseTo(190, 1);
    expect(Math.max(...ys)).toBeCloseTo(200, 1);
    // Down the left side, then up the right.
    expect(ring[0]).toBeCloseTo(118, 1);
    expect(ring[ring.length - 2]).toBeCloseTo(122, 1);
  });
});

describe("ringMeets", () => {
  const ring = new Float32Array([0, 0, 10, 0, 10, 20, 0, 20]);
  it("meets a box over it and misses one beside it", () => {
    expect(ringMeets(ring, [5, 5, 30, 8])).toBe(true);
    expect(ringMeets(ring, [11, 0, 30, 20])).toBe(false);
    expect(ringMeets(ring, [0, 21, 10, 30])).toBe(false);
  });
});
