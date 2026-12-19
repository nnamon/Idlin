import {
  AHEAD_TICKS,
  type CitySize,
  type Cycle,
  LEGS_PLANT,
  landingFor,
  liftAt,
  nextStart,
  RAID,
  RAID_OVER,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { viewOf } from "../landing/camera.ts";
import { planGround } from "../landing/ground.ts";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { openAim, openBy, RIG_SOUTH, TICK } from "../landing/transit.ts";
import { firstStep, landAt, settleWalk, standing } from "../landing/walk.ts";
import type { Stand3 } from "./frame.ts";
import { fieldOf, levelBand } from "./ground.ts";
import { CLEAR, Cut, EASE, edgeOf, HALF, seamOf } from "./transit.ts";

const W = 1920;
const H = 1080;
const sx = (v: View, x: number, y: number): number => v.ox + (x - SHEAR * y) * v.tile;

describe("the transit land's seam", () => {
  const views: View[] = [
    { tile: 45.5, ox: 300, oy: 200 },
    { tile: 9, ox: -400, oy: 600 },
    { tile: 20, ox: 1200, oy: -300 },
  ];

  it("puts the frame's edges past every ground row that shows", () => {
    for (const v of views) {
      const top = -v.oy / (DEPTH * v.tile);
      const bottom = (H - v.oy) / (DEPTH * v.tile);
      for (let i = 0; i <= 20; i++) {
        const y = top + ((bottom - top) * i) / 20;
        expect(sx(v, edgeOf(v, true), y)).toBeGreaterThanOrEqual(W - 1e-6);
        expect(sx(v, edgeOf(v, false), y)).toBeLessThanOrEqual(1e-6);
      }
    }
  });

  it("lies east of the frame now and west of the plant's frame when both fit", () => {
    const now = views[0] as View;
    const plant: View = { tile: 9, ox: -2000, oy: 600 };
    const shift = -40;
    const seam = seamOf(now, shift, plant);
    expect(seam - shift).toBeGreaterThan(edgeOf(now, true));
    expect(seam).toBeLessThan(edgeOf(plant, false));
  });

  it("lies as far east as the plant's frame allows, for the landing ahead to arrive", () => {
    const now = views[0] as View;
    const plant: View = { tile: 9, ox: -2000, oy: 600 };
    expect(seamOf(now, -40, plant)).toBeCloseTo(edgeOf(plant, false) - HALF - EASE - CLEAR, 9);
    expect(seamOf(now, -60, plant)).toBe(seamOf(now, -40, plant));
  });

  it("keeps out of the frame now when it cannot also keep out of the plant's frame", () => {
    const now = views[0] as View;
    const plant: View = { tile: 9, ox: 400, oy: 600 };
    const seam = seamOf(now, 0, plant);
    expect(seam).toBeGreaterThan(edgeOf(now, true) + HALF + EASE);
  });
});

describe("the land in transit after a lift-off", () => {
  const plantView = (size: CitySize): View => viewOf(openAim(size, RIG_SOUTH, 0, W, H), W, H);
  const landing = { seed: 1, size: "large", biome: "crags", level: 5 } as const;
  /** The first cycle's lift-off on a break at 11:37, and the next plant, 2,330 ticks on. */
  const timing = (size: CitySize) => {
    const cycle: Cycle = { city: size, start: 0, count: 1, landing, broke: 6970 };
    const lift = liftAt(cycle);
    const next = nextStart(cycle);
    return { lift, next, plant: next + LEGS_PLANT };
  };
  /** Ticks the viewer takes to make the landing ahead from the cycle's 0:00: about 60, doubled. */
  const MAKE = 120;

  /**
   * Walks a transit from lift-off to the plant, the frame opening for the raid, with boarding
   * ending 40 ticks after lift-off and the landing ahead made at `aheadAt`; counts the land in
   * view that changes from one tick to the next, and says what the plant's frame shows.
   */
  function walkOver(size: CitySize, aheadAt: number, ahead2: number | null = null) {
    const { lift, next, plant } = timing(size);
    const settles = lift + 40;
    const cut = new Cut<string>();
    let walk = standing(size);
    let changed = 0;
    const raid = (tick: number): number =>
      openBy(tick * TICK, (next + RAID) * TICK, (next + RAID_OVER) * TICK);
    for (let tick = lift; tick <= plant; tick++) {
      if (tick === settles)
        walk = settleWalk(walk, firstStep(size, tick + 20 - plant), tick - plant).walk;
      const shift = landAt(walk, tick - plant);
      const view = viewOf(openAim(size, RIG_SOUTH, raid(tick), W, H), W, H);
      const xs: number[] = [];
      for (let x = edgeOf(view, false) + shift; x <= edgeOf(view, true) + shift; x += 0.25)
        xs.push(x);
      const before = xs.map((x) => cut.shown(x));
      const made =
        tick >= aheadAt ? (ahead2 !== null && tick >= ahead2 ? "ahead2" : "ahead") : null;
      cut.step(
        { behind: "behind", ahead: made, settled: tick >= settles, shift },
        view,
        plantView(size),
      );
      xs.forEach((x, i) => {
        const was = before[i];
        const now = cut.shown(x);
        if (was && (was.of !== now?.of || was.level !== now?.level)) changed++;
      });
    }
    const pv = plantView(size);
    const atPlant: (string | null)[] = [];
    for (let x = edgeOf(pv, false); x <= edgeOf(pv, true); x += 0.25) {
      const s = cut.shown(x);
      atPlant.push(s && s.level === null ? s.of : null);
    }
    return { changed, cut, atPlant };
  }

  for (const size of [1, 2] as const) {
    it(`city ${size}: nothing in view changes when the landing ahead is laid, and the plant's frame is all of it`, () => {
      const { next } = timing(size);
      const r = walkOver(size, next + MAKE);
      expect(r.changed).toBe(0);
      expect(r.cut.late).toBe(0);
      expect(r.atPlant.length).toBeGreaterThan(100);
      for (const s of r.atPlant) expect(s).toBe("ahead");
    });

    it(`city ${size}: the landing ahead made only AHEAD_TICKS before the plant would change the land in view`, () => {
      const { plant } = timing(size);
      const r = walkOver(size, plant - AHEAD_TICKS);
      expect(r.cut.late).toBe(1);
      expect(r.changed).toBeGreaterThan(0);
    });

    it(`city ${size}: lays nothing by the shift until the walk is settled`, () => {
      const { lift, plant } = timing(size);
      const cut = new Cut<string>();
      const view = plantView(size);
      const step = (settled: boolean, ahead: string | null) =>
        cut.step({ behind: "behind", ahead, settled, shift: -1.8 }, view, view);
      expect(step(false, "ahead")).toEqual({ behind: true, ahead: false });
      expect(cut.seam).toBeNull();
      expect(cut.ahead).toBeNull();
      // Settled at the real shift, the seam goes down and the landing ahead with it.
      const walk = settleWalk(
        standing(size),
        firstStep(size, lift + 60 - plant),
        lift + 40 - plant,
      );
      const shift = landAt(walk.walk, lift + 40 - plant);
      expect(
        cut.step({ behind: "behind", ahead: "ahead", settled: true, shift }, view, view),
      ).toEqual({
        behind: true,
        ahead: true,
      });
      expect(cut.seam).not.toBeNull();
      expect(cut.ahead).toBe("ahead");
    });

    it(`city ${size}: keeps the landing ahead while it is remade, and takes the new one`, () => {
      const { next } = timing(size);
      const cut = new Cut<string>();
      const view = plantView(size);
      const go = (ahead: string | null) =>
        cut.step({ behind: "behind", ahead, settled: true, shift: -80 }, view, view).ahead;
      go(null);
      expect(go("a")).toBe(true);
      expect(go(null)).toBe(false);
      expect(cut.ahead).toBe("a");
      expect(go("b")).toBe(true);
      expect(cut.ahead).toBe("b");
      // A crew change early in the walk, while the seam is still out of view, changes nothing seen.
      expect(walkOver(size, next + MAKE, next + MAKE + 100).changed).toBe(0);
    });
  }

  it("lays the landing ahead with no seam when there is no landing behind", () => {
    const cut = new Cut<string>();
    const view = plantView(1);
    cut.step({ behind: null, ahead: "ahead", settled: true, shift: -10 }, view, view);
    expect(cut.seam).toBeNull();
    expect(cut.shown(0)).toEqual({ of: "ahead", level: null });
  });
});

describe("levelBand", () => {
  const landing = landingFor(1, { seed: 1, size: "large", biome: "crags", level: 5 });
  const f = fieldOf({ landing, grid: planGround(landing).grid } as unknown as Stand3);
  const at = f.x0 + f.w / 2;
  const g = levelBand(f, at, 3, 4);

  it("lays plain grass across the band and leaves the land past its ease alone", () => {
    let inside = 0;
    let outside = 0;
    for (let i = 0; i < f.w; i++) {
      const d = Math.abs(f.x0 + i + 0.5 - at);
      for (let j = 0; j < f.h; j++) {
        const n = j * f.w + i;
        if (d < 3) {
          inside++;
          expect(g.flat[n]).toBe(0);
          expect(g.water[n]).toBe(0);
          expect(g.path[n]).toBe(0);
          expect(g.terrain[n]).toBe("grass");
          expect(g.walk[n]).toBe(1);
        } else if (d >= 7) {
          outside++;
          expect(g.flat[n]).toBe(f.flat[n]);
          expect(g.water[n]).toBe(f.water[n]);
          expect(g.terrain[n]).toBe(f.terrain[n]);
          expect(g.color[n * 3]).toBe(f.color[n * 3]);
        }
      }
    }
    expect(inside).toBeGreaterThan(0);
    expect(outside).toBeGreaterThan(0);
    // One colour across the band.
    const i0 = Math.floor(at - f.x0);
    const ref = [0, 1, 2].map((c) => g.color[i0 * 3 + c]);
    for (let j = 0; j < f.h; j++)
      for (let c = 0; c < 3; c++)
        expect(g.color[(j * f.w + i0) * 3 + c]).toBeCloseTo(ref[c] as number, 6);
  });

  it("leaves the field it was given untouched", () => {
    const again = fieldOf({ landing, grid: planGround(landing).grid } as unknown as Stand3);
    expect(f.flat).toEqual(again.flat);
    expect(f.terrain).toEqual(again.terrain);
  });
});
