import { CITIES, type CitySize } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { legsOf } from "../landing/city.ts";
import { SHEAR } from "../landing/project.ts";
import { footAt, rideAt, type Walk } from "../landing/walk.ts";
import {
  aboardLevel,
  aboardSpot,
  bodyLift,
  CUT,
  CX,
  galleryUp,
  kneeTop,
  LEVELS,
  legsAt,
  levelSpan,
  packRow,
  parkedLegs,
  ROWS,
  rIn,
  rOut,
  rowSpan,
  type SitterLeg,
  shiftOf,
  WALK_LIFT,
  walkIndex,
  Z,
} from "./sitter.ts";

/** The Sitter's legs through a real walk of a city of `size`: every tick from well into it to parked. */
function* walking(size: CitySize): Generator<{ t: number; lift: number; legs: SitterLeg[] }> {
  const w: Walk = { size, start: -1200 };
  const walk = walkIndex(size);
  for (let t = -1100; t <= 30; t++) {
    const feet = walk.map((i) => footAt(w, i, t));
    const lift = bodyLift(rideAt(w, t));
    yield { t, lift, legs: legsAt(feet, lift) };
  }
}

const dist = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(
    (a[0] as number) - (b[0] as number),
    (a[1] as number) - (b[1] as number),
    (a[2] as number) - (b[2] as number),
  );

describe("the Sitter's legs", () => {
  it("keeps every knee's hub under the lantern's gallery on screen, parked", () => {
    const g = galleryUp(0);
    for (const l of parkedLegs()) expect(kneeTop(l), `knee at ${l.knee}`).toBeLessThanOrEqual(g);
  });

  for (const size of [1, 2] as const)
    it(`keeps every knee's hub under the gallery on screen through city ${size}'s walk`, () => {
      let n = 0;
      for (const { t, lift, legs } of walking(size)) {
        const g = galleryUp(lift);
        for (const [i, l] of legs.entries()) {
          expect(kneeTop(l), `tick ${t} leg ${i}`).toBeLessThanOrEqual(g);
          n++;
        }
      }
      expect(n).toBeGreaterThan(6000);
    });

  it("keeps each thigh's length from parked to walking", () => {
    const rest = parkedLegs().map((l) => dist(l.hip, l.knee));
    for (const { t, legs } of walking(1))
      for (const [i, l] of legs.entries())
        expect(dist(l.hip, l.knee), `tick ${t} leg ${i}`).toBeCloseTo(rest[i] as number, 6);
  });

  it("walks with the belly at 4 and every knee at least 4 over its hip, the feet 5.5 out", () => {
    const legs = legsAt([], WALK_LIFT);
    for (const l of legs) {
      expect(l.hip[2]).toBeCloseTo(Z.waist + WALK_LIFT, 6);
      expect(l.knee[2] - l.hip[2]).toBeGreaterThanOrEqual(4 - 1e-9);
      const out = Math.hypot(l.foot[0] - CX, l.foot[1] - 4) - rOut(Z.waist);
      expect(out).toBeCloseTo(5.5, 6);
    }
    expect(Z.belly + WALK_LIFT).toBe(4);
    // Parked, the feet stand 7 out.
    for (const l of parkedLegs())
      expect(Math.hypot(l.foot[0] - CX, l.foot[1] - 4) - rOut(Z.waist)).toBeCloseTo(7, 6);
  });

  it("parks its knees 5 out at 12.5, 11.5 and 8 from the front pair back", () => {
    const legs = parkedLegs();
    const knee = (i: number): readonly [number, number, number] => (legs[i] as SitterLeg).knee;
    for (const [i, z] of [
      [2, 12.5],
      [1, 11.5],
      [0, 8],
      [5, 12.5],
      [4, 11.5],
      [3, 8],
    ] as const)
      expect(knee(i)[2]).toBeCloseTo(z, 6);
  });

  it("stands no leg in front of the cut", () => {
    // Along each leg from hip to knee to ankle: anything level with or south of the cut's chord
    // is past the drum's end, outside the chord's span on that side by more than a thigh's half.
    const check = (legs: readonly SitterLeg[]): void => {
      for (const l of legs)
        for (const [a, b] of [
          [l.hip, l.knee],
          [l.knee, l.ankle],
        ] as const)
          for (let s = 0; s <= 20; s++) {
            const p = a.map((v, j) => v + ((b[j] as number) - v) * (s / 20));
            const [x, y] = p as [number, number];
            if (y < CUT - 0.3) continue;
            const half = Math.sqrt(rIn(Z.f1) ** 2 - (CUT - 4) ** 2);
            expect(Math.abs(x - CX), `(${x.toFixed(2)}, ${y.toFixed(2)})`).toBeGreaterThan(half);
          }
    };
    check(parkedLegs());
    for (const { legs } of walking(1)) check(legs);
  });

  it("follows the walk's legs: the second city's eight give their six from both ends and the middle", () => {
    expect(walkIndex(1)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const size of [1, 2] as const) {
      const n = legsOf(size).length;
      for (const i of walkIndex(size)) expect(i).toBeLessThan(n);
    }
  });
});

describe("citizens aboard the Sitter", () => {
  const ROWS_Y: readonly [number, number] = [CUT - 2, CUT];

  for (const size of [1, 2] as const)
    it(`stands everyone on city ${size}'s deck on a floor's or the terrace's front two tiles, inside the walls`, () => {
      const [W, H] = CITIES[size].hull;
      const sx = shiftOf(size);
      for (let y = 0.01; y < H; y += 0.1)
        for (let x = 0.01; x < W; x += 0.1) {
          const p = aboardSpot(size, "south", x, y, 4) as [number, number, number];
          expect(p).not.toBeNull();
          const [px, py, pz] = p;
          expect(LEVELS).toContain(pz);
          expect(py).toBeGreaterThan(ROWS_Y[0]);
          expect(py).toBeLessThan(ROWS_Y[1]);
          // Inside the drum's wall at the citizen's middle, or the terrace's rail.
          const r = pz === Z.f3 ? rOut(Z.rim) - 0.25 : rIn(pz + 1);
          expect(Math.hypot(px - sx - CX, py - 4)).toBeLessThan(r);
        }
    });

  it("puts at most two of the first city's deck tiles on any one floor tile", () => {
    const [W, H] = CITIES[1].hull;
    const count = new Map<string, number>();
    for (let ty = 0; ty < H; ty++)
      for (let tx = 0; tx < W; tx++) {
        const [x, y, z] = aboardSpot(1, null, tx + 0.5, ty + 0.5, 4) as [number, number, number];
        const key = `${Math.floor(x)},${Math.floor(y)},${z}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
    expect(Math.max(...count.values())).toBeLessThanOrEqual(2);
    // Every one of the deck's tiles has a place: none left over, none doubled up past two.
    expect([...count.values()].reduce((a, b) => a + b, 0)).toBe(W * H);
  });

  it("gives each deck row its level, the north rows the highest, and keeps a column's order", () => {
    const [W] = CITIES[1].hull;
    for (let ty = 0; ty < 8; ty++) {
      const z = (aboardSpot(1, null, 3.5, ty + 0.5, 4) as number[])[2];
      expect(z).toBe(LEVELS[3 - Math.floor(ty / 2)]);
    }
    let last = Number.NEGATIVE_INFINITY;
    for (let tx = 0; tx < W; tx++) {
      const x = (aboardSpot(1, null, tx + 0.5, 6.5, 4) as number[])[0] as number;
      expect(x).toBeGreaterThan(last);
      last = x;
    }
  });

  it("walks the ramp from the door's sill at the bottom floor down to the ground at its foot", () => {
    const [W, H] = CITIES[1].hull;
    for (const side of ["east", "west"] as const) {
      const along = (a: number): number => (side === "east" ? W + a : -a);
      const top = aboardSpot(1, side, along(0.01), H / 2, 4) as number[];
      const foot = aboardSpot(1, side, along(1.99), H / 2, 0.05) as number[];
      expect(top[2]).toBeCloseTo(Z.f0, 1);
      expect(foot[2]).toBeLessThan(0.3);
      // Out from the drum's wall to past the old hull's end, where the sim's ramp ends.
      expect(Math.hypot((top[0] as number) - CX, (top[1] as number) - 4)).toBeLessThan(
        rOut(Z.f0) + 0.2,
      );
      expect(side === "east" ? (foot[0] as number) > W : (foot[0] as number) < 0).toBe(true);
    }
    const s0 = aboardSpot(1, "south", 13.5, H + 0.01, 4) as number[];
    const s1 = aboardSpot(1, "south", 13.5, H + 1.99, 0.05) as number[];
    expect(s0[1]).toBeCloseTo(CUT, 1);
    expect(s0[2]).toBeCloseTo(Z.f0, 1);
    expect(s1[2]).toBeLessThan(0.05);
    // Off the deck and the ramp, or on the ground, no one is aboard.
    expect(aboardSpot(1, "south", 5, 5, 0)).toBeNull();
    expect(aboardSpot(1, null, 30, 4, 2)).toBeNull();
  });
});

describe("each floor's row drawn apart", () => {
  const span = [2, 10] as const;

  it("leaves a row whose citizens are a gap apart where they are", () => {
    expect(packRow([3, 5, 8], span, 1)).toEqual([3, 5, 8]);
  });

  it("keeps a crowd pushed against the wall a gap apart and inside it", () => {
    const xs = packRow([10.4, 10.2, 9.9, 10.6], span, 1);
    const sorted = [...xs].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      expect((sorted[i] as number) - (sorted[i - 1] as number)).toBeGreaterThanOrEqual(1 - 1e-9);
    }
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...xs)).toBeLessThanOrEqual(10);
    // West to east in the order they stood.
    expect(xs[2]).toBeLessThan(xs[1] as number);
    expect(xs[1]).toBeLessThan(xs[0] as number);
    expect(xs[0]).toBeLessThan(xs[3] as number);
  });

  it("shares a row too full for the gap out evenly from wall to wall", () => {
    const xs = packRow([6, 6, 6, 6, 6], span, 5);
    expect([...xs].sort((a, b) => a - b)).toEqual([2, 4, 6, 8, 10]);
  });

  it("finds the level of everyone the deck stands on a floor, and none on the ramp", () => {
    for (const size of [1, 2] as const) {
      const [W, H] = CITIES[size].hull;
      for (let ry = 0; ry < H; ry += 0.5) {
        for (let x = 0; x <= W; x += 0.5) {
          const s = aboardSpot(size, null, x, ry, 4) as number[];
          const level = aboardLevel(size, s[0] as number, s[1] as number, (s[2] as number) + 0.3);
          expect(LEVELS[level as number]).toBe(s[2]);
        }
      }
      for (const side of ["east", "west"] as const) {
        for (let along = 0.05; along < 2.2; along += 0.1) {
          const x = side === "east" ? W + along : -along;
          for (const y of [H / 2 - 1, H / 2, H / 2 + 1]) {
            const s = aboardSpot(size, side, x, y, 1) as number[];
            expect(aboardLevel(size, s[0] as number, s[1] as number, s[2] as number)).toBeNull();
          }
        }
      }
    }
  });

  it("packs a level across the screen only where both its rows are inside the walls", () => {
    for (const size of [1, 2] as const) {
      const sx = shiftOf(size);
      for (let level = 0; level < LEVELS.length; level++) {
        const [u0, u1] = levelSpan(size, level);
        expect(u1 - u0).toBeGreaterThan(10);
        for (const [row, y0] of ROWS.entries()) {
          const [a, b] = rowSpan(level, row);
          // Anywhere in its row's quarter tile of depth.
          for (const y of [y0 - 0.25, y0 + 0.25]) {
            expect(u0 + SHEAR * y).toBeGreaterThanOrEqual(a + sx - 0.05);
            expect(u1 + SHEAR * y).toBeLessThanOrEqual(b + sx + 0.05);
          }
        }
      }
    }
  });
});
