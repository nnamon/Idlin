import { describe, expect, it } from "vitest";
import { legsOf, walkingLeg } from "./city.ts";
import { SHEAR } from "./project.ts";
import {
  KNOT_APART,
  knotAt,
  rigPlan,
  type Tower,
  towerHead,
  type Wagon,
  type Waiting,
  wheelsOf,
} from "./rig.ts";
import {
  lanternOf,
  openAim,
  openBy,
  RIG_SOUTH,
  raidAim,
  SLIPS,
  screenAt,
  transitAim,
  transitKeeps,
  transitPx,
} from "./transit.ts";
import { Field } from "./transit-land.ts";
import { footAt, footfall, GAITS, LIFT, landAt, rideAt, WALK_RISE, WALK_SPEED } from "./walk.ts";

const SIZES = [1, 2] as const;

describe("the city's gait", () => {
  for (const size of SIZES) {
    const g = GAITS[size];
    const legs = legsOf(size);

    it(`city ${size}: every leg comes down once a cycle, in the order, spacing apart`, () => {
      const falls: [number, number][] = [];
      for (let t = -g.cycle + 1; t <= 0; t++) {
        const leg = footfall(size, t);
        if (leg >= 0) falls.push([t, leg]);
      }
      expect(falls.map(([, leg]) => leg)).toEqual(g.order);
      for (let i = 1; i < falls.length; i++)
        expect((falls[i] as [number, number])[0] - (falls[i - 1] as [number, number])[0]).toBe(
          g.spacing,
        );
      // The last in the order lands on the plant's own tick.
      expect(footfall(size, 0)).toBe(g.order.at(-1));
      expect(g.order.length).toBe(legs.length);
    });

    it(`city ${size}: a planted pad holds still on the land`, () => {
      for (let leg = 0; leg < legs.length; leg++)
        for (let t = -3 * g.cycle; t < 0; t += 0.25) {
          const a = footAt(size, leg, t);
          const b = footAt(size, leg, t + 0.25);
          if (a.z === 0 && b.z === 0)
            expect(b.dx + landAt(t + 0.25)).toBeCloseTo(a.dx + landAt(t), 9);
        }
    });

    it(`city ${size}: at least four pads are down on every tick, and a lifted one is up to LIFT`, () => {
      for (let t = -2 * g.cycle; t < 0; t++) {
        let down = 0;
        for (let leg = 0; leg < legs.length; leg++) {
          const f = footAt(size, leg, t);
          if (f.z === 0) down++;
          expect(f.z).toBeGreaterThanOrEqual(0);
          expect(f.z).toBeLessThanOrEqual(LIFT + 0.31);
        }
        expect(down).toBeGreaterThanOrEqual(4);
      }
    });

    it(`city ${size}: a pad comes down where it would have been planted, and moves on every frame`, () => {
      for (let leg = 0; leg < legs.length; leg++) {
        let last = footAt(size, leg, -g.cycle);
        for (let t = -g.cycle + 1 / 6; t <= 0; t += 1 / 6) {
          const f = footAt(size, leg, t);
          // No pad jumps between frames a sixth of a tick apart.
          expect(Math.abs(f.dx - last.dx)).toBeLessThan(WALK_SPEED * g.cycle * 0.2);
          expect(Math.abs(f.z - last.z)).toBeLessThan(0.25);
          last = f;
        }
      }
    });

    it(`city ${size}: the hull dips after each footfall and rides WALK_RISE up`, () => {
      expect(rideAt(size, 0)).toBeCloseTo(WALK_RISE, 9);
      expect(rideAt(size, 1)).toBeCloseTo(WALK_RISE - 0.06, 9);
      expect(rideAt(size, 2)).toBeCloseTo(WALK_RISE - 0.02, 9);
      expect(rideAt(size, 3)).toBeCloseTo(WALK_RISE + 0.02, 9);
      expect(rideAt(size, 4)).toBeCloseTo(WALK_RISE, 9);
      expect(rideAt(size, 0.5)).toBeCloseTo(WALK_RISE - 0.03, 9);
      expect(rideAt(size, -g.spacing + 1)).toBeCloseTo(WALK_RISE - 0.06, 9);
    });

    it(`city ${size}: a walking leg keeps its thigh and shin lengths`, () => {
      const len = (a: readonly number[], b: readonly number[]): number =>
        Math.hypot(...a.map((v, i) => v - (b[i] as number)));
      for (const [i, l] of legs.entries())
        for (let t = -g.cycle; t < 0; t += 2) {
          const f = footAt(size, i, t);
          const w = walkingLeg(l, f.dx, f.z, rideAt(size, t));
          expect(len(w.knee, w.hip)).toBeCloseTo(len(l.knee, l.hip), 6);
          expect(len(w.ankle, w.knee)).toBeCloseTo(len(l.ankle, l.knee), 6);
          expect(w.hip[2]).toBeCloseTo(l.hip[2] + rideAt(size, t), 9);
          expect(w.lift).toBe(f.z);
        }
    });
  }
});

describe("the transit frame", () => {
  for (const size of SIZES) {
    it(`city ${size}: holds every keep inside the rule and clear of the corner plates`, () => {
      const a = transitAim(size);
      for (const p of transitKeeps(size)) {
        const [x, y] = screenAt(a, p);
        expect(x).toBeGreaterThanOrEqual(20);
        expect(x).toBeLessThanOrEqual(1900);
        expect(y).toBeGreaterThanOrEqual(20);
        expect(y).toBeLessThanOrEqual(1060);
        for (const b of SLIPS) expect(x > b[0] && x < b[2] && y > b[1] && y < b[3]).toBe(false);
      }
    });
  }

  it("draws the first city at about 45 px a tile", () => {
    const { tile } = transitAim(1);
    expect(tile).toBeGreaterThan(40);
    expect(tile).toBeLessThan(50);
  });

  it("opens for a raid round the lantern, down to the rig's far row", () => {
    const base = transitAim(1);
    const wide = raidAim(1, RIG_SOUTH);
    expect(wide.tile).toBeLessThan(base.tile);
    // The rig's south row stands inside the bottom rule, over the lower plates.
    const [, y] = screenAt(wide, [0, RIG_SOUTH, 0]);
    expect(y).toBeLessThanOrEqual(1080 - 20 - 70 + 0.5);
    // Halfway open, the scale is between, and the lantern has not moved.
    const half = openAim(1, RIG_SOUTH, 0.5);
    expect(half.tile).toBeGreaterThan(wide.tile);
    expect(half.tile).toBeLessThan(base.tile);
    const lantern = lanternOf(1);
    const [bx, by] = screenAt(base, lantern);
    for (const a of [half, wide]) {
      const [x, y] = screenAt(a, lantern);
      expect(x).toBeCloseTo(bx, 6);
      expect(y).toBeCloseTo(by, 6);
    }
  });

  it("eases open over seven seconds and closed over four", () => {
    expect(openBy(10, 10, null)).toBe(0);
    expect(openBy(13.5, 10, null)).toBeCloseTo(0.5, 9);
    expect(openBy(17, 10, null)).toBe(1);
    expect(openBy(30, 10, 28)).toBeCloseTo(0.5, 9);
    expect(openBy(32, 10, 28)).toBe(0);
  });
});

describe("transit figures", () => {
  it("follows section 5's heights by the camera", () => {
    expect(transitPx(17, 15)).toBe(40);
    expect(transitPx(23, 15)).toBe(46);
    expect(transitPx(47, 15)).toBe(76);
    expect(transitPx(100, 15)).toBe(120);
    expect(transitPx(10, 15)).toBe(40);
    expect(transitPx(39, 15)).toBe(67);
  });

  it("holds a crowd of over 40 at 0.85 of a tile, between 40 and 76 px", () => {
    expect(transitPx(60, 60)).toBe(51);
    expect(transitPx(30, 60)).toBe(40);
    expect(transitPx(120, 60)).toBe(76);
  });
});

describe("the land in transit", () => {
  const field = new Field(1);

  it("keeps the rows the feet stand in and the rig runs on open, with nothing standing", () => {
    const plan = rigPlan(1, [{ x: 10, y: 4 }]);
    const south = Math.max(...wheelsOf(plan, true).map(([, y, r]) => y + r));
    expect(south).toBeLessThan(20);
    for (let x = -400; x < 400; x++)
      for (let y = -7; y <= Math.floor(south); y++) {
        expect(["grass", "deep_grass", "shore"]).toContain(field.terrainAt(x, y));
        expect(field.standingAt(x, y)).toBeNull();
      }
  });

  it("lays the same paths whichever column asks", () => {
    const key = (line: [number, number][]): string => JSON.stringify(line.slice(0, 4));
    const a = field.paths(0, 16).slice(2).map(key);
    const b = field.paths(16, 32).slice(2).map(key);
    expect(a.some((k) => b.includes(k))).toBe(true);
    // The long paths agree where both columns lay them.
    const along = (x0: number): Map<number, number> =>
      new Map((field.paths(x0, x0 + 16)[0] as [number, number][]).map(([x, y]) => [x, y]));
    const l = along(0);
    const r = along(16);
    for (const x of [14, 15, 16, 17, 18]) expect(l.get(x)).toBe(r.get(x));
  });
});

describe("the raiders' rig", () => {
  for (const size of SIZES) {
    const hatches = [
      { x: 4, y: 4 },
      { x: 21, y: 4 },
      { x: 12, y: 6 },
      { x: 13, y: 5 },
      { x: 25, y: 4 },
    ];
    for (const n of [3, 5]) {
      it(`city ${size}, ${n} lines: wagons apart, lines in hatch order, clear of the feet`, () => {
        const lines = hatches.slice(0, n);
        const plan = rigPlan(size, lines);
        for (let i = 1; i < plan.wagons.length; i++)
          expect((plan.wagons[i] as Wagon).x0).toBeGreaterThan((plan.wagons[i - 1] as Wagon).x1);
        expect(plan.head[0]).toBeGreaterThan((plan.wagons.at(-1) as Wagon).x1);
        expect(plan.wagons.length).toBe(n > 3 ? Math.ceil(n / 2) : n);
        // Towers run west to east in the order their hatches do, so no two lines cross.
        const byHatch = lines.map((l, i) => ({ x: l.x, i })).sort((a, b) => a.x - b.x || a.i - b.i);
        const byTower = [...plan.towers].sort((a, b) => a.x - b.x).map((t) => t.line);
        expect(byTower).toEqual(byHatch.map((h) => h.i));
        // Two tiles of ground between the near pads and the far wheels; the near wheels in frame.
        const near = Math.max(
          ...legsOf(size)
            .filter((l) => l.near)
            .map((l) => l.foot[1]),
        );
        expect(plan.north).toBeCloseTo(near + 1 + 2, 6);
        for (const [, y] of wheelsOf(plan, true)) expect(y).toBeLessThan(RIG_SOUTH);
        for (const [i] of lines.entries()) expect(towerHead(plan, i)[2]).toBeGreaterThan(4.4);
      });
      it(`city ${size}, ${n} lines: each knot apart and its own`, () => {
        const plan = rigPlan(size, hatches.slice(0, n));
        const knots = plan.towers.map((t) => knotAt(plan, t.line, 20));
        const all = knots.flat();
        for (const k of knots) {
          expect(k.length).toBeGreaterThanOrEqual(2);
          expect(k.length).toBeLessThanOrEqual(3);
        }
        // Every hound, on any tower, stands clear of every other across the screen (the wagon's
        // yaw may turn a spot by a few hundredths of a tile).
        const across = (q: Waiting): number => q.at[0] - SHEAR * q.at[1];
        for (const [i, a] of all.entries())
          for (const b of all.slice(i + 1))
            expect(Math.abs(across(a) - across(b))).toBeGreaterThan(KNOT_APART - 0.1);
        // Facing the city, and no two knots drawn alike.
        for (const k of all) expect(["N", "NE", "NW"]).toContain(k.facing);
        const looks = knots.map((k) =>
          JSON.stringify(
            k.map((q) => [q.pose, q.facing, q.build, q.at[0] - (k[0] as Waiting).at[0]]),
          ),
        );
        expect(new Set(looks).size).toBe(looks.length);
        expect(knotAt(plan, (plan.towers[0] as Tower).line, 2)).toHaveLength(2);
      });
    }
  }
});
