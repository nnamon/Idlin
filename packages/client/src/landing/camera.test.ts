import { describe, expect, it } from "vitest";
import {
  type Aim,
  along,
  between,
  type Cam,
  CLOSER,
  fit,
  GUARD,
  hermite,
  type Keep,
  LEAST_TILE,
  lengthOf,
  MARGIN,
  type Move,
  PAN_TICK,
  roomAt,
  SCALE_TICK,
  SIDE_TICK,
  step,
  viewOf,
} from "./camera.ts";
import { DEPTH, toScreen } from "./project.ts";

const W = 1920;
const H = 1080;

/** A small seeded generator, so the sweeps below are the same on every run. */
function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** The four corners of a parked city 12 by 8 tiles at (40, 40), as the live camera keeps them. */
const CITY: Keep[] = [
  [40, 40, 0],
  [52, 40, 0],
  [40, 48, 0],
  [52, 48, 0],
  [46, 44, 6],
];

/** Where an aim puts the frame's middle on screen, in pixels, for comparing two aims. */
const px = (a: Aim, b: Aim): number => {
  const v = viewOf(a, W, H);
  const u = viewOf(b, W, H);
  return Math.max(Math.abs(v.ox - u.ox), Math.abs(v.oy - u.oy), Math.abs(v.tile - u.tile) * 50);
};

describe("the landing's camera", () => {
  it("frames every citizen with the margin round its figure, at any spread that fits", () => {
    const r = rand(7);
    for (let n = 0; n < 200; n++) {
      const cx = r() * 200;
      const cy = r() * 200;
      const spreadX = 1 + r() * 120;
      const spreadY = 1 + r() * 120;
      const keep = Array.from({ length: 1 + Math.floor(r() * 40) }, () => {
        const z = r() < 0.3 ? 1.34 : 0;
        return [cx + r() * spreadX, cy + r() * spreadY, z] as const;
      });
      const aim = fit(keep, W, H);
      if (aim.tile <= LEAST_TILE) continue;
      const v = viewOf(aim, W, H);
      for (const [x, y, z] of keep) {
        const [sx, sy] = toScreen(v, x, y, z);
        expect(sx).toBeGreaterThanOrEqual(MARGIN - 1e-6);
        expect(sx).toBeLessThanOrEqual(W - MARGIN + 1e-6);
        // The feet, and the head 40 px above them.
        expect(sy).toBeLessThanOrEqual(H - MARGIN + 1e-6);
        expect(sy - 40).toBeGreaterThanOrEqual(MARGIN - 1e-6);
      }
      expect(roomAt(aim, keep, W, H)).toBeGreaterThanOrEqual(MARGIN - 1e-6);
    }
  });

  it("moves from rest to rest on a curve that builds up as gently as it settles", () => {
    const m: Move = {
      from: [0, 0, 0],
      speed: [0, 0, 0],
      accel: [0, 0, 0],
      to: [1, 10, -4],
      ticks: 30,
    };
    const [p0, v0, a0] = along(m, 0);
    const [p1, v1, a1] = along(m, 30);
    expect(p0).toEqual([0, 0, 0]);
    expect(p1[1]).toBeCloseTo(10, 9);
    for (const k of [0, 1, 2]) {
      expect(v0[k]).toBe(0);
      expect(a0[k]).toBe(0);
      expect(v1[k]).toBeCloseTo(0, 9);
      expect(a1[k]).toBeCloseTo(0, 9);
    }
    // Sampled a sixth of a tick apart: the step grows to the middle and shrinks after it in
    // mirror image, and the first frame's step is under a thousandth of the way.
    const steps: number[] = [];
    for (let i = 1; i <= 180; i++) steps.push(along(m, i / 6)[0][1] - along(m, (i - 1) / 6)[0][1]);
    expect(steps[0] as number).toBeLessThan(0.001 * 10);
    for (let i = 1; i < 90; i++) expect(steps[i] as number).toBeGreaterThan(steps[i - 1] as number);
    for (let i = 0; i < 90; i++)
      expect(steps[179 - i] as number).toBeCloseTo(steps[i] as number, 9);
    // Starting at a speed, it carries on at it: the place, speed and acceleration match.
    const n: Move = { ...m, speed: [0.01, 0.3, 0], accel: [0, -0.01, 0.002] };
    const [, v, a] = along(n, 0);
    expect(v).toEqual([0.01, 0.3, 0]);
    expect(a[1]).toBeCloseTo(-0.01, 12);
    expect(a[2]).toBeCloseTo(0.002, 12);
  });

  it("takes longer for a bigger move, so no frame changes the scale by over half a percent", () => {
    const at: Aim = { tile: 24, x: 46, y: 44 };
    let last = 0;
    for (const k of [1.1, 1.3, 1.75, 2.5, 4]) {
      const to: Aim = { tile: 24 / k, x: 50, y: 46 };
      const ticks = lengthOf(at, to, H, false);
      expect(ticks).toBeGreaterThanOrEqual(last);
      last = ticks;
      const m: Move = {
        from: [Math.log(24), 46, 44],
        speed: [0, 0, 0],
        accel: [0, 0, 0],
        to: [Math.log(24 / k), 50, 46],
        ticks,
      };
      for (let i = 1; i <= ticks * 6; i++) {
        const [p] = along(m, i / 6);
        const [q] = along(m, (i - 1) / 6);
        expect(Math.abs(p[0] - q[0])).toBeLessThanOrEqual(SCALE_TICK / 6 + 1e-9);
        const v = viewOf({ tile: Math.exp(p[0]), x: p[1], y: p[2] }, W, H);
        const u = viewOf({ tile: Math.exp(q[0]), x: q[1], y: q[2] }, W, H);
        // The frame's middle on the ground moves at most PAN_TICK a tick on screen.
        const mid = (w: typeof v): [number, number] => [
          (W / 2 - w.ox) / w.tile,
          (H / 2 - w.oy) / w.tile,
        ];
        const [a0, b0] = mid(v);
        const [a1, b1] = mid(u);
        expect(Math.hypot(a0 - a1, b0 - b1) * Math.max(v.tile, u.tile)).toBeLessThanOrEqual(
          PAN_TICK / 6 + 1e-6,
        );
      }
    }
    // The 1.75 times widen at the sighting takes about 3.5 seconds.
    expect(lengthOf(at, { tile: 24 / 1.75, x: 46, y: 44 }, H, false)).toBeGreaterThanOrEqual(30);
  });

  it("comes in with the black at no more than half a tile a second on each side", () => {
    const at: Aim = { tile: 14, x: 80, y: 45 };
    const to: Aim = { tile: 16, x: 80, y: 46 };
    const ticks = lengthOf(at, to, H, true);
    const m: Move = {
      from: [Math.log(14), 80, 45],
      speed: [0, 0, 0],
      accel: [0, 0, 0],
      to: [Math.log(16), 80, 46],
      ticks,
    };
    const sides = (t: number): [number, number] => {
      const [p] = along(m, t);
      // In tiles of the frame's depth, which is H / tile tiles deep (art.md section 12).
      const half = H / 2 / Math.exp(p[0]);
      return [DEPTH * p[2] - half, DEPTH * p[2] + half];
    };
    for (let t = 1; t <= ticks; t++) {
      const [a0, b0] = sides(t - 1);
      const [a1, b1] = sides(t);
      expect(Math.abs(a1 - a0)).toBeLessThanOrEqual(SIDE_TICK + 1e-3);
      expect(Math.abs(b1 - b0)).toBeLessThanOrEqual(SIDE_TICK + 1e-3);
    }
  });

  it("keeps up with the black through a march, within the pace on each side", () => {
    // Open ground 160 by 90 closing 0.3 tiles a second east and west and 0.17 north and south,
    // with the band of the black past it, for 75 seconds.
    const keepAt = (t: number): Keep[] => {
      const k = 8 + t * 0.03;
      return [
        [k - 2, k * 0.56 - 2, 0],
        [162 - k, k * 0.56 - 2, 0],
        [k - 2, 92 - k * 0.56, 0],
        [162 - k, 92 - k * 0.56, 0],
      ];
    };
    let cam = step(null, keepAt(0), W, H);
    let moves = 0;
    for (let t = 1; t < 750; t++) {
      const last = cam;
      cam = step(cam, keepAt(t), W, H, true);
      if (cam.goal !== last.goal) moves++;
      for (let s = 1; s <= 6; s++) {
        const a = between(last, cam, (s - 1) / 6);
        const b = between(last, cam, s / 6);
        const top = (x: Aim) => DEPTH * x.y - H / 2 / x.tile;
        const bottom = (x: Aim) => DEPTH * x.y + H / 2 / x.tile;
        // Within the pace a tick, measured a frame at a time.
        expect(Math.abs(top(b) - top(a))).toBeLessThanOrEqual(SIDE_TICK / 6 + 2e-3);
        expect(Math.abs(bottom(b) - bottom(a))).toBeLessThanOrEqual(SIDE_TICK / 6 + 2e-3);
      }
      // Never more than 6% wider than the black needs, once it has started.
      if (t > 100) expect(cam.aim.tile).toBeGreaterThan(fit(keepAt(t), W, H).tile / 1.06);
      expect(roomAt(cam.aim, keepAt(t), W, H)).toBeGreaterThan(GUARD);
    }
    expect(moves).toBeGreaterThan(5);
  });

  it("draws the frames between two ticks on a curve with no step in speed at a tick", () => {
    expect(hermite(2, 5, 7, -1, 0)).toBe(2);
    expect(hermite(2, 5, 7, -1, 1)).toBe(7);
    // The slope at each end is the speed given there.
    const d = 1e-6;
    expect((hermite(2, 5, 7, -1, d) - 2) / d).toBeCloseTo(5, 3);
    expect((7 - hermite(2, 5, 7, -1, 1 - d)) / d).toBeCloseTo(-1, 3);

    // A camera refitting to a citizen walking off: across every tick, the drawn speed just
    // before the tick and just after it is the same, and a sixth of a tick on either side close.
    let cam: Cam | null = null;
    const cams: Cam[] = [];
    for (let t = 0; t < 300; t++) {
      cam = step(cam, [...CITY, [46 + t * 0.25, 44 + t * 0.1, 0]], W, H);
      cams.push(cam);
    }
    let moved = false;
    for (let t = 1; t + 1 < cams.length; t++) {
      const a = cams[t - 1] as Cam;
      const b = cams[t] as Cam;
      const c = cams[t + 1] as Cam;
      const e = 1e-4;
      const justBefore = px(between(a, b, 1 - e), between(a, b, 1)) / e;
      const justAfter = px(between(b, c, 0), between(b, c, e)) / e;
      expect(Math.abs(justBefore - justAfter)).toBeLessThan(0.01 * justBefore + 0.01);
      const before = px(between(a, b, 5 / 6), between(a, b, 1));
      const after = px(between(b, c, 0), between(b, c, 1 / 6));
      if (before > 0.5) moved = true;
      // The ease's pull changes over a third of a tick, but by little: never a step.
      expect(Math.abs(before - after)).toBeLessThan(0.25 * Math.max(before, after) + 0.6);
    }
    expect(moved).toBe(true);
  });

  it("holds still while everyone stays inside the dead zone", () => {
    const r = rand(3);
    const keep = (t: number): Keep[] => [
      ...CITY,
      // Fifteen citizens milling within two tiles of a spot beside the city.
      ...Array.from(
        { length: 15 },
        (_, i): Keep => [55 + Math.sin(t / 7 + i) * 2, 44 + Math.cos(t / 5 + i * 2) * 2, 0],
      ),
    ];
    let cam = step(null, keep(0), W, H);
    const start = cam.aim;
    for (let t = 1; t < 300; t++) {
      cam = step(cam, keep(t + r() * 0.01), W, H);
      expect(cam.aim).toEqual(start);
      expect(cam.speed).toEqual([0, 0, 0]);
    }
  });

  it("holds still at the widest scale when the keep can't fit, rather than refitting every tick", () => {
    // A black band wider than the widest frame, and citizens milling at its edges.
    const keep = (t: number): Keep[] => [
      [0, 20, 0],
      [220, 20, 0],
      [0, 70, 0],
      [220, 70, 0],
      ...Array.from(
        { length: 6 },
        (_, i): Keep => [i < 3 ? 4 + Math.sin(t / 5 + i) : 216 + Math.cos(t / 7 + i), 45, 0],
      ),
    ];
    for (const closing of [false, true]) {
      let cam = step(null, keep(0), W, H);
      expect(cam.aim.tile).toBe(LEAST_TILE);
      for (let t = 1; t < 300; t++) {
        const last = cam;
        cam = step(cam, keep(t), W, H, closing);
        if (t > 1) expect(cam.goal).toBe(last.goal);
        expect(cam.pulled).toBe(false);
      }
    }
  });

  it("settles on its goal and stops, rather than creeping by fractions of a pixel", () => {
    let cam = step(null, CITY, W, H);
    // One citizen runs out east and stops; the camera refits once or twice and settles.
    let t = 0;
    for (; t < 40; t++) cam = step(cam, [...CITY, [52 + t * 0.4, 44, 0]], W, H);
    const there: Keep[] = [...CITY, [52 + 40 * 0.4, 44, 0]];
    let still = -1;
    for (; t < 200; t++) {
      const next = step(cam, there, W, H);
      if (still < 0 && next.aim === next.goal && next.move === null) still = t;
      if (still >= 0) expect(next.aim).toEqual(cam.aim);
      cam = next;
    }
    expect(still).toBeGreaterThan(0);
    expect(still).toBeLessThan(150);
  });

  it("only widens while landed, and comes in with the black only once it can come well in", () => {
    const wide: Keep[] = [...CITY, [80, 44, 0], [20, 44, 0]];
    let cam = step(null, wide, W, H);
    const tile = cam.goal.tile;
    // Everyone comes back aboard: landed, it stays wide.
    for (let t = 0; t < 100; t++) cam = step(cam, CITY, W, H);
    expect(cam.goal.tile).toBe(tile);
    // The black closing: a little smaller doesn't move it in, a lot smaller does.
    const little: Keep[] = [...CITY, [79.5, 44, 0], [20.5, 44, 0]];
    let closing = cam;
    for (let t = 0; t < 30; t++) closing = step(closing, little, W, H, true);
    expect(closing.goal.tile).toBe(tile);
    for (let t = 0; t < 30; t++) closing = step(closing, CITY, W, H, true);
    expect(closing.goal.tile).toBeGreaterThan(tile * CLOSER);
  });

  it("keeps every citizen on screen in every frame while they fan out, bunch and run off", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const r = rand(seed);
      // Fifteen citizens leave the city's ramp, each walking to a spot of its own up to 30 tiles
      // out, at a walk (a quarter tile a tick) or a run, with new spots every so often; one of
      // them runs a long way off; and later they all come back to the ramp.
      const at = Array.from({ length: 15 }, (): [number, number] => [46, 48]);
      const to = at.map((): [number, number] => [46, 48]);
      const pace = at.map(() => 0.25 + r() * 0.2);
      let cam: Cam | null = null;
      let prev: Keep[] | null = null;
      let worst = Number.POSITIVE_INFINITY;
      for (let t = 0; t < 900; t++) {
        for (let i = 0; i < at.length; i++) {
          if (t % 60 === i * 4) {
            const far = i === 0 && t > 300 && t < 600 ? 60 : 30 * r();
            const a = r() * Math.PI * 2;
            to[i] = t >= 700 ? [46, 48] : [46 + Math.cos(a) * far, 48 + Math.sin(a) * far];
          }
          const p = at[i] as [number, number];
          const q = to[i] as [number, number];
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const k = d > (pace[i] as number) ? (pace[i] as number) / d : 1;
          at[i] = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
        }
        const keep: Keep[] = [...CITY, ...at.map(([x, y]): Keep => [x, y, 0])];
        const last: Cam | null = cam;
        cam = step(cam, keep, W, H);
        if (!last || !prev) {
          prev = keep;
          continue;
        }
        // The page draws between the last tick and this one; the figures it draws then are
        // between their places on the two ticks.
        if (fit(keep, W, H).tile > LEAST_TILE && fit(prev, W, H).tile > LEAST_TILE) {
          for (let s = 0; s <= 6; s++) {
            const f = s / 6;
            const aim = between(last, cam, f);
            const p0 = prev;
            const between_ = keep.map((k, i): Keep => {
              const o = p0[i] as Keep;
              return [o[0] + (k[0] - o[0]) * f, o[1] + (k[1] - o[1]) * f, o[2] + (k[2] - o[2]) * f];
            });
            worst = Math.min(worst, roomAt(aim, between_, W, H));
          }
        }
        prev = keep;
      }
      // Heads and feet in frame, with room to spare, on every frame of every seed.
      expect(worst).toBeGreaterThan(12);
    }
  });

  it("keeps citizens walking out well clear of the edge, refitting a few times as they go", () => {
    for (const seed of [11, 12, 13, 14]) {
      const r = rand(seed);
      // Fifteen walk out from the ramp, a quarter tile a tick, to spots up to 35 tiles out.
      const at = Array.from({ length: 15 }, (): [number, number] => [46, 48]);
      const to = at.map((): [number, number] => {
        const a = r() * Math.PI * 2;
        const far = 10 + 25 * r();
        return [46 + Math.cos(a) * far, 48 + Math.sin(a) * far];
      });
      let cam: Cam | null = null;
      let worst = Number.POSITIVE_INFINITY;
      let moves = 0;
      for (let t = 0; t < 300; t++) {
        for (let i = 0; i < at.length; i++) {
          const p = at[i] as [number, number];
          const q = to[i] as [number, number];
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const k = d > 0.25 ? 0.25 / d : 1;
          at[i] = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
        }
        const keep: Keep[] = [...CITY, ...at.map(([x, y]): Keep => [x, y, 0])];
        const last: Cam | null = cam;
        cam = step(cam, keep, W, H);
        if (last && cam.goal !== last.goal) moves++;
        expect(cam.pulled).toBe(false);
        if (fit(keep, W, H).tile > LEAST_TILE) worst = Math.min(worst, roomAt(cam.aim, keep, W, H));
      }
      expect(moves).toBeGreaterThan(0);
      // About main's 120 px, where it refitted every tick.
      expect(worst).toBeGreaterThan(MARGIN);
    }
  });

  it("eases in after someone jumps far, without passing the goal and swinging back", () => {
    // A resync or a winch can put someone 40 tiles off in one tick.
    let cam = step(null, [...CITY, [50, 44, 0]], W, H);
    const xs: number[] = [];
    for (let t = 0; t < 200; t++) {
      const keep: Keep[] = [...CITY, [t < 10 ? 50 : 90, 44, 0]];
      const last = cam;
      cam = step(cam, keep, W, H);
      for (let s = 0; s <= 6; s++) {
        const aim = between(last, cam, s / 6);
        // The tick it jumps, the frames before the tick still show the camera from before it.
        if (t !== 10 || s === 6) expect(roomAt(aim, keep, W, H)).toBeGreaterThan(12);
        xs.push(aim.x);
      }
    }
    // Once it starts east it never comes back west by more than a hair.
    for (let i = 1; i < xs.length; i++)
      expect(xs[i] as number).toBeGreaterThanOrEqual((xs[i - 1] as number) - 1e-6);
    expect(cam.move).toBe(null);
  });
});
