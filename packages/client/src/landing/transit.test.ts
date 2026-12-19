import { LEGS_PLANT, TICKS_PER_SECOND } from "@idlin/sim";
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
  blendAim,
  DAWN_SECONDS,
  easeMove,
  LIFT_SECONDS,
  lanternOf,
  movePx,
  NIGHT_SECONDS,
  nightAfter,
  openAim,
  openBy,
  PLANT_SECONDS,
  RIG_SOUTH,
  raidAim,
  screenAt,
  slips,
  transitAim,
  transitKeeps,
  transitPx,
} from "./transit.ts";
import { Field } from "./transit-land.ts";
import {
  firstStep,
  footAt,
  footfall,
  GAITS,
  goTicks,
  LIFT,
  landAt,
  landLeft,
  lastStep,
  rideAt,
  SETTLE,
  SINK_TICKS,
  settleWalk,
  sinceDown,
  standing,
  stopTicks,
  WALK_RISE,
  WALK_SPEED,
  type Walk,
} from "./walk.ts";

const SIZES = [1, 2] as const;
/** A frame a sixth of a tick apart, as the captures step. */
const FRAME = 1 / 6;

describe("the city's gait", () => {
  for (const size of SIZES) {
    const g = GAITS[size];
    const legs = legsOf(size);
    const w: Walk = { size, start: null };

    it(`city ${size}: every leg comes down once a cycle, in the order, spacing apart`, () => {
      const falls: [number, number][] = [];
      for (let t = -g.cycle + 1; t <= 0; t++) {
        const leg = footfall(w, t);
        if (leg >= 0) falls.push([t, leg]);
      }
      expect(falls.map(([, leg]) => leg)).toEqual(g.order);
      for (let i = 1; i < falls.length; i++)
        expect((falls[i] as [number, number])[0] - (falls[i - 1] as [number, number])[0]).toBe(
          g.spacing,
        );
      // The last in the order lands on the plant's own tick, and nothing comes down after it.
      expect(footfall(w, 0)).toBe(g.order.at(-1));
      for (let t = 1; t < 3 * g.cycle; t++) expect(footfall(w, t)).toBe(-1);
      expect(g.order.length).toBe(legs.length);
    });

    it(`city ${size}: a planted pad holds still on the land, through the stop as well`, () => {
      for (let leg = 0; leg < legs.length; leg++)
        for (let t = -3 * g.cycle; t < 2 * SETTLE; t += 0.25) {
          const a = footAt(w, leg, t);
          const b = footAt(w, leg, t + 0.25);
          if (a.z === 0 && b.z === 0)
            expect(b.dx + landAt(w, t + 0.25)).toBeCloseTo(a.dx + landAt(w, t), 9);
        }
    });

    it(`city ${size}: at least four pads are down on every tick, and a lifted one is up to LIFT`, () => {
      for (let t = -2 * g.cycle; t < 0; t++) {
        let down = 0;
        for (let leg = 0; leg < legs.length; leg++) {
          const f = footAt(w, leg, t);
          if (f.z === 0) down++;
          expect(f.z).toBeGreaterThanOrEqual(0);
          expect(f.z).toBeLessThanOrEqual(LIFT + 0.31);
        }
        expect(down).toBeGreaterThanOrEqual(4);
      }
    });

    it(`city ${size}: a pad moves on every frame and never jumps`, () => {
      for (let leg = 0; leg < legs.length; leg++) {
        let last = footAt(w, leg, -2 * g.cycle);
        for (let t = -2 * g.cycle + FRAME; t <= SETTLE; t += FRAME) {
          const f = footAt(w, leg, t);
          expect(Math.abs(f.dx - last.dx)).toBeLessThan(0.08);
          expect(Math.abs(f.z - last.z)).toBeLessThan(0.25);
          last = f;
        }
      }
    });

    it(`city ${size}: the land slows to a stop over the last three footfalls`, () => {
      const stop = stopTicks(size);
      expect(stop).toBe(3 * g.spacing);
      expect(landLeft(w, 0)).toBe(0);
      for (let t = 1; t < 100; t += 7) expect(landLeft(w, t)).toBe(0);
      // At speed before the stop, and the speed falls to nought on the plant with no step in it.
      const speed = (t: number): number => landLeft(w, t - 0.5) - landLeft(w, t + 0.5);
      expect(speed(-stop - 20)).toBeCloseTo(WALK_SPEED, 9);
      expect(speed(-stop)).toBeCloseTo(WALK_SPEED, 3);
      let was = Number.POSITIVE_INFINITY;
      for (let t = -stop; t <= -0.5; t += 0.5) {
        const v = speed(t);
        expect(v).toBeLessThanOrEqual(was + 1e-12);
        was = v;
      }
      expect(speed(-0.5)).toBeLessThan(WALK_SPEED * 0.05);
    });

    it(`city ${size}: each leg's last step comes down on its parked mark, the last on the plant`, () => {
      const last = legs.map((_, leg) => lastStep(w, leg));
      expect(Math.max(...last)).toBe(0);
      expect(new Set(last).size).toBe(legs.length);
      for (const [leg, at] of last.entries()) {
        expect(at).toBeGreaterThan(-g.cycle);
        // Coming down on it: in the air half a tick before, down on it, and not sliding after.
        expect(footAt(w, leg, at - 0.5).z).toBeGreaterThan(0);
        expect(footAt(w, leg, at).z).toBe(0);
        expect(footfall(w, at)).toBe(leg);
        for (let t = at; t <= SETTLE; t += 0.5) {
          const f = footAt(w, leg, t);
          expect(f.z).toBe(0);
          // Its place on the land: where the parked mark will be once the land stops.
          expect(f.dx + landAt(w, t)).toBeCloseTo(0, 9);
        }
        expect(footAt(w, leg, 0).dx).toBeCloseTo(0, 9);
      }
    });

    it(`city ${size}: the hull dips after each footfall walking, then settles over SETTLE ticks`, () => {
      const t0 = -10 * g.spacing;
      expect(footfall(w, t0)).toBeGreaterThanOrEqual(0);
      expect(rideAt(w, t0)).toBeCloseTo(WALK_RISE, 9);
      expect(rideAt(w, t0 + 1)).toBeCloseTo(WALK_RISE - 0.06, 9);
      expect(rideAt(w, t0 + 2)).toBeCloseTo(WALK_RISE - 0.02, 9);
      expect(rideAt(w, t0 + 3)).toBeCloseTo(WALK_RISE + 0.02, 9);
      expect(rideAt(w, t0 + 4)).toBeCloseTo(WALK_RISE, 9);
      expect(rideAt(w, t0 + 0.5)).toBeCloseTo(WALK_RISE - 0.03, 9);
      // From the plant: 0.4 of a tile down to parked over about two seconds, and no lower after.
      expect(WALK_RISE).toBe(0.4);
      expect(SETTLE).toBe(2 * TICKS_PER_SECOND);
      expect(rideAt(w, 0)).toBeCloseTo(WALK_RISE, 9);
      expect(rideAt(w, SETTLE)).toBe(0);
      for (let t = SETTLE; t < 3 * SETTLE; t += 5) expect(rideAt(w, t)).toBe(0);
      expect(rideAt(w, SETTLE / 2)).toBeCloseTo(WALK_RISE / 2, 9);
      let last = rideAt(w, -2 * g.cycle);
      for (let t = -2 * g.cycle + FRAME; t <= SETTLE; t += FRAME) {
        const r = rideAt(w, t);
        expect(Math.abs(r - last)).toBeLessThan(0.02);
        last = r;
      }
    });

    it(`city ${size}: a walking leg keeps its thigh and shin lengths`, () => {
      const len = (a: readonly number[], b: readonly number[]): number =>
        Math.hypot(...a.map((v, i) => v - (b[i] as number)));
      for (const [i, l] of legs.entries())
        for (let t = -g.cycle; t < SETTLE; t += 2) {
          const f = footAt(w, i, t);
          const k = walkingLeg(l, f.dx, f.z, rideAt(w, t));
          expect(len(k.knee, k.hip)).toBeCloseTo(len(l.knee, l.hip), 6);
          expect(len(k.ankle, k.knee)).toBeCloseTo(len(l.ankle, l.knee), 6);
          expect(k.hip[2]).toBeCloseTo(l.hip[2] + rideAt(w, t), 9);
          expect(k.lift).toBe(f.z);
        }
      // Parked, the leg is the one drawn parked.
      for (const l of legs) {
        const k = walkingLeg(l, 0, 0, 0);
        for (const [a, b] of [
          [k.knee, l.knee],
          [k.ankle, l.ankle],
        ] as const)
          for (let j = 0; j < 3; j++) expect(a[j] as number).toBeCloseTo(b[j] as number, 6);
      }
    });

    it(`city ${size}: after a lift-off the hull sinks and rises, one leg lifts first, and the land comes up to speed`, () => {
      const ready = -1500;
      const s = firstStep(size, ready);
      expect(s).toBeGreaterThanOrEqual(ready);
      expect(s - ready).toBeLessThan(g.spacing);
      const lw: Walk = { size, start: s };
      // Standing on its marks until the sink.
      for (let t = ready - 200; t < s - 2 * SINK_TICKS; t += 0.5) {
        expect(rideAt(lw, t)).toBe(0);
        expect(landAt(lw, t)).toBe(landAt(lw, s));
        for (let leg = 0; leg < legs.length; leg++)
          expect(footAt(lw, leg, t)).toEqual({ dx: 0, z: 0 });
      }
      // Down for five ticks, up for five, and at the walking height on the first step.
      expect(rideAt(lw, s - SINK_TICKS)).toBeCloseTo(-0.15, 9);
      expect(rideAt(lw, s)).toBeCloseTo(WALK_RISE, 9);
      // The first leg up is the one whose slot it is; the rest are still down a tick later.
      const first = legs
        .map((_, leg) => leg)
        .filter((leg) => sinceDown(size, leg, s) === g.planted);
      expect(first).toHaveLength(1);
      for (let leg = 0; leg < legs.length; leg++) {
        expect(footAt(lw, leg, s).z).toBe(0);
        if (leg === first[0]) expect(footAt(lw, leg, s + 1).z).toBeGreaterThan(0);
        else expect(footAt(lw, leg, s + 1).z).toBe(0);
      }
      // The land: still on the step, at speed a gait cycle later, easing between.
      const speed = (t: number): number => landLeft(lw, t - 0.5) - landLeft(lw, t + 0.5);
      expect(speed(s - 1)).toBe(0);
      expect(speed(s + 1)).toBeLessThan(WALK_SPEED * 0.05);
      expect(speed(s + goTicks(size) + 1)).toBeCloseTo(WALK_SPEED, 9);
      // And it joins the walk to the plant with no step.
      expect(landLeft(lw, -stopTicks(size) - 50)).toBeCloseTo(
        landLeft(w, -stopTicks(size) - 50),
        9,
      );
      let last = { r: rideAt(lw, s - 30), l: landAt(lw, s - 30) };
      for (let t = s - 30 + FRAME; t < s + 2 * g.cycle; t += FRAME) {
        const r = rideAt(lw, t);
        const l = landAt(lw, t);
        expect(Math.abs(r - last.r)).toBeLessThan(0.05);
        expect(Math.abs(l - last.l)).toBeLessThan(WALK_SPEED * FRAME * 1.01);
        last = { r, l };
      }
      for (let leg = 0; leg < legs.length; leg++) {
        let f = footAt(lw, leg, s - 30);
        for (let t = s - 30 + FRAME; t < s + 2 * g.cycle; t += FRAME) {
          const n = footAt(lw, leg, t);
          expect(Math.abs(n.dx - f.dx)).toBeLessThan(0.08);
          expect(Math.abs(n.z - f.z)).toBeLessThan(0.25);
          f = n;
        }
      }
    });

    // A first cycle whose siege breaks the shield 520 ticks in lifts off 2,330 ticks before the
    // next plant.
    for (const boarding of [0, 40, 400])
      it(`city ${size}: the 2D land stays put when boarding ends ${boarding} ticks after lift-off`, () => {
        const lift = -2330;
        const settles = lift + boarding;
        let walk = standing(size);
        let offset = 0;
        let jumped = 0;
        let last = landAt(walk, lift) + offset;
        for (let tick = lift; tick < 0; tick++) {
          if (tick === settles) {
            // As `startWalk` does: the ramp up, the sink and rise, then the first slot.
            const was = landAt(walk, tick);
            const settled = settleWalk(walk, firstStep(size, tick + 10 + 2 * SINK_TICKS), tick);
            walk = settled.walk;
            offset += settled.jump;
            jumped = Math.abs(landAt(walk, tick) - was);
          }
          for (let k = 0; k < 6; k++) {
            const drawn = landAt(walk, tick + k * FRAME) + offset;
            expect(Math.abs(drawn - last)).toBeLessThan(WALK_SPEED * FRAME * 1.01);
            last = drawn;
          }
        }
        // Without the offset the land would jump tens of tiles on the tick boarding ends.
        expect(jumped).toBeGreaterThan(50);
        // The walk itself still comes to rest on the plant, where the 3D land lines up.
        expect(landAt(walk, 0)).toBeCloseTo(0, 12);
      });
  }
});

describe("the camera's move between the stands", () => {
  const frames = (seconds: number): number => Math.round(seconds * TICKS_PER_SECOND) * 6;
  for (const [name, seconds, wider] of [
    ["after the first city's plant", PLANT_SECONDS[1], 5],
    ["after the second city's plant", PLANT_SECONDS[2], 5],
    ["after lift-off", LIFT_SECONDS, 3],
  ] as const)
    it(`${name}: the scale changes by under 1% a frame, and starts and ends still`, () => {
      expect(seconds).toBeGreaterThanOrEqual(4);
      expect(seconds).toBeLessThanOrEqual(9);
      // From the walking city's frame to a landing frame `wider` times as wide, and back.
      const a = transitAim(1);
      const b = { tile: a.tile / wider, x: a.x + 30, y: a.y + 20 };
      for (const [from, to] of [
        [a, b],
        [b, a],
      ] as const) {
        const n = frames(seconds);
        let was = blendAim(from, to, easeMove(0));
        expect(was).toEqual(from);
        for (let i = 1; i <= n; i++) {
          const aim = blendAim(from, to, easeMove(i / n));
          expect(Math.abs(Math.log(aim.tile / was.tile))).toBeLessThan(0.01);
          was = aim;
        }
        expect(was).toEqual(to);
        // No speed at either end, so the hand-over to the landing camera has no jump in it.
        const first = blendAim(from, to, easeMove(1 / n));
        const last = blendAim(from, to, easeMove(1 - 1 / n));
        expect(Math.abs(Math.log(first.tile / from.tile))).toBeLessThan(1e-4);
        expect(Math.abs(Math.log(last.tile / to.tile))).toBeLessThan(1e-4);
      }
    });

  it("grows a citizen from its transit height to 40 px, in steps of 2 px, never back", () => {
    expect(movePx(56, 40, 0)).toBe(56);
    expect(movePx(56, 40, 1)).toBe(40);
    let was = 56;
    for (let i = 0; i <= 540; i++) {
      const px = movePx(56, 40, easeMove(i / 540));
      expect(px % 2).toBe(0);
      expect(px).toBeLessThanOrEqual(was);
      expect(was - px).toBeLessThanOrEqual(2);
      was = px;
    }
  });
});

describe("the night after lift-off, under ?3d", () => {
  it("holds full on the lift-off, lifts with no step, and is gone well before the next plant", () => {
    const night = NIGHT_SECONDS * TICKS_PER_SECOND;
    const dawn = DAWN_SECONDS * TICKS_PER_SECOND;
    for (let t = 0; t <= night; t += FRAME) expect(nightAfter(t)).toBe(1);
    let was = 1;
    for (let t = night; t <= night + dawn + 10; t += FRAME) {
      const k = nightAfter(t);
      expect(k).toBeLessThanOrEqual(was);
      expect(was - k).toBeLessThan(0.001);
      was = k;
    }
    expect(nightAfter(night + dawn)).toBe(0);
    // The next plant is at least LEGS_PLANT after lift-off.
    expect(night + dawn).toBeLessThan(LEGS_PLANT / 2);
  });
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
        for (const b of slips()) expect(x > b[0] && x < b[2] && y > b[1] && y < b[3]).toBe(false);
      }
    });
    it(`city ${size}: keeps clear of the corner plates where they sit in other frames (#977)`, () => {
      for (const [w, h] of [
        [1920, 950],
        [2560, 1080],
        [1080, 1350],
      ] as const) {
        const a = transitAim(size, w, h);
        for (const p of transitKeeps(size)) {
          const [x, y] = screenAt(a, p, w, h);
          expect(x).toBeGreaterThanOrEqual(20);
          expect(x).toBeLessThanOrEqual(w - 20);
          expect(y).toBeGreaterThanOrEqual(20);
          expect(y).toBeLessThanOrEqual(h - 20);
          for (const b of slips(w, h))
            expect(x > b[0] && x < b[2] && y > b[1] && y < b[3], `${w}x${h}`).toBe(false);
        }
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
