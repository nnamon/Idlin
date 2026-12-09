import { MEMBERS } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import {
  awakePoses,
  EYE,
  FACINGS,
  FAMILIES,
  type Family,
  type Frame,
  forwardOf,
  framesOf,
  GILL,
  GILL_REDS,
  groupFamilies,
  jawTipWorld,
  jointAngle,
  jointsOf,
  LYING_FACINGS,
  LYING_POSES,
  limbWidthPx,
  monsterFrame,
  PALETTE,
  REST_POSES,
  SIZE,
  standingHeight,
  torsoCentre,
} from "./c-monster.ts";
import { packAtlas } from "./c-monster-atlas.ts";
import { groupBodies } from "./c-monster-pages.ts";

const SCALES = [40, 65, 270] as const;
type V3 = readonly [number, number, number];

/** The frame drawn into a grid of pixels, painter's order, sampling each pixel's centre. */
function raster(f: Frame): { w: number; h: number; px: Int32Array; x0: number; y0: number } {
  const x0 = Math.floor(f.box[0]);
  const y0 = Math.floor(f.box[1]);
  const w = Math.ceil(f.box[2]) - x0 + 1;
  const h = Math.ceil(f.box[3]) - y0 + 1;
  const px = new Int32Array(w * h).fill(-1);
  for (const p of f.paints) {
    if (p.alpha < 1) continue;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < p.pts.length; i += 2) {
      xs.push((p.pts[i] as number) - x0);
      ys.push((p.pts[i + 1] as number) - y0);
    }
    const n = xs.length;
    for (
      let y = Math.max(0, Math.floor(Math.min(...ys)));
      y <= Math.min(h - 1, Math.ceil(Math.max(...ys)));
      y++
    ) {
      for (
        let x = Math.max(0, Math.floor(Math.min(...xs)));
        x <= Math.min(w - 1, Math.ceil(Math.max(...xs)));
        x++
      ) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        let inside = false;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const xi = xs[i] as number;
          const yi = ys[i] as number;
          const xj = xs[j] as number;
          const yj = ys[j] as number;
          if (yi > cy !== yj > cy && cx < ((xj - xi) * (cy - yi)) / (yj - yi) + xi)
            inside = !inside;
        }
        if (inside) px[y * w + x] = p.rgb;
      }
    }
  }
  return { w, h, px, x0, y0 };
}

/** The visible red's pixel count and the width and height of its bounds. */
function visibleRed(f: Frame): { count: number; w: number; h: number } {
  const r = raster(f);
  let count = 0;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = -1;
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      if (!GILL_REDS.includes(r.px[y * r.w + x] as number)) continue;
      count++;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  return { count, w: count ? maxX - minX + 1 : 0, h: count ? maxY - minY + 1 : 0 };
}

describe("the C monster sheet", () => {
  it("has a frame for every family, facing and pose, at all three scales", () => {
    for (const family of FAMILIES) {
      const want = awakePoses(family).length * 8 + LYING_POSES.length * 4;
      expect(framesOf(family)).toHaveLength(want);
      for (const pose of awakePoses(family))
        for (const facing of FACINGS)
          for (const px of SCALES) {
            const f = monsterFrame(family, pose, facing, px);
            expect(f, `${family} ${pose} ${facing} @${px}`).not.toBeNull();
            expect(f?.paints.length).toBeGreaterThan(20);
            expect(f?.anchor).toEqual([0, 0]);
          }
      for (const pose of LYING_POSES)
        for (const facing of LYING_FACINGS)
          for (const px of SCALES) {
            const f = monsterFrame(family, pose, facing, px);
            expect(f, `${family} ${pose} ${facing} @${px}`).not.toBeNull();
            expect(f?.paints.length).toBeGreaterThan(20);
          }
    }
  });

  it("gives every family the walk, wind-up, contact and hit, and two waiting drawings to the hunter and brute", () => {
    expect(awakePoses("fodder")).toEqual(["stand", "walk0", "walk1", "windup", "contact", "hit"]);
    for (const f of ["hunter", "brute"] as const) expect(awakePoses(f)).toContain("stalk");
    for (const f of ["hunter", "brute", "elite"] as const)
      expect(awakePoses(f).filter((p) => p.startsWith("walk"))).toHaveLength(4);
  });

  it("draws no lying frame in the four straight facings", () => {
    for (const family of FAMILIES)
      for (const facing of ["N", "E", "S", "W"] as const)
        for (const pose of LYING_POSES) expect(monsterFrame(family, pose, facing, 65)).toBeNull();
  });

  it("uses only the brief's colours, and red only on the gill covers", () => {
    const bad: string[] = [];
    for (const family of FAMILIES)
      for (const { pose, facing } of framesOf(family))
        for (const px of SCALES) {
          const f = monsterFrame(family, pose, facing, px) as Frame;
          for (const p of f.paints) {
            if (
              !PALETTE.includes(p.rgb) ||
              (GILL_REDS.includes(p.rgb) && !p.tag.startsWith("gill"))
            )
              bad.push(`${family} ${pose} ${facing} @${px}: ${p.tag} #${p.rgb.toString(16)}`);
          }
        }
    expect(bad).toEqual([]);
  });

  it("opens the gill covers awake, shuts them at rest, and leaves a dead body only the darkest red", () => {
    for (const family of FAMILIES) {
      const reds = (pose: Parameters<typeof monsterFrame>[1], facing: (typeof FACINGS)[number]) =>
        new Set(
          (monsterFrame(family, pose, facing, 65) as Frame).paints
            .map((p) => p.rgb)
            .filter((c) => GILL_REDS.includes(c)),
        );
      // Open covers show their dark slits from any side, and the lit rim from at least one.
      for (const facing of FACINGS) {
        expect(reds("stand", facing).has(GILL.mid), `${family} ${facing}`).toBe(true);
        expect(reds("stand", facing).has(GILL.dark), `${family} ${facing}`).toBe(true);
      }
      expect(FACINGS.some((facing) => reds("stand", facing).has(GILL.light))).toBe(true);
      for (const facing of LYING_FACINGS) {
        for (const pose of REST_POSES) {
          expect(reds(pose, facing).has(GILL.light)).toBe(false);
          expect(reds(pose, facing).has(GILL.dark)).toBe(false);
          expect(reds(pose, facing).has(GILL.mid)).toBe(true);
        }
        expect([...reds("dead", facing)]).toEqual([GILL.dark]);
      }
    }
  });

  it("shows the shut gill cover at landing scale in every rest facing: 5 x 3 px on the elite, 3 x 2 on the hunter, a 2 px spot on fodder", () => {
    const least: Record<Family, [number, number]> = {
      elite: [5, 3],
      brute: [3, 2],
      hunter: [3, 2],
      fodder: [1, 1],
    };
    for (const family of FAMILIES)
      for (const facing of LYING_FACINGS)
        for (const pose of REST_POSES) {
          const red = visibleRed(monsterFrame(family, pose, facing, 40) as Frame);
          const [w, h] = least[family];
          expect(red.w, `${family} ${pose} ${facing}`).toBeGreaterThanOrEqual(w);
          expect(red.h, `${family} ${pose} ${facing}`).toBeGreaterThanOrEqual(h);
          expect(red.count, `${family} ${pose} ${facing}`).toBeGreaterThanOrEqual(
            family === "fodder" ? 2 : w * h,
          );
        }
  });

  it("stands each family as tall as the brief's table, against a 250-unit citizen", () => {
    for (const family of FAMILIES) {
      const back = family === "elite" ? 1.1 : SIZE[family].back;
      expect(standingHeight(family) / 250).toBeCloseTo(back, 1);
    }
    // The elite at the three scales: 295, 71 and 44 px, give or take a pixel and a half.
    for (const [px, want] of [
      [270, 295],
      [65, 71],
      [40, 44],
    ] as const)
      expect(Math.abs((standingHeight("elite") * px) / 250 - want)).toBeLessThanOrEqual(1.5);
  });

  it("puts every contact frame's bite anchor at the front of the head, along the facing", () => {
    for (const family of FAMILIES)
      for (const facing of FACINGS) {
        const tip = jawTipWorld(family, facing);
        const mid = torsoCentre(family, "contact", facing);
        const [fx, fy] = forwardOf(family, "contact", facing);
        expect((tip[0] - mid[0]) * fx + (tip[1] - mid[1]) * fy).toBeGreaterThan(50);
        const f = monsterFrame(family, "contact", facing, 65) as Frame;
        expect(f.bite).not.toBeNull();
      }
  });

  it("winds up away from the target: the body sits farther back than at contact", () => {
    for (const family of FAMILIES)
      for (const facing of FACINGS) {
        const [fx, fy] = forwardOf(family, "stand", facing);
        const along = (p: readonly number[]): number =>
          (p[0] as number) * fx + (p[1] as number) * fy;
        expect(along(torsoCentre(family, "windup", facing))).toBeLessThan(
          along(torsoCentre(family, "contact", facing)) - 20,
        );
      }
  });

  it("bends every foreleg at the elbow, in every frame", () => {
    const straight: string[] = [];
    for (const family of FAMILIES)
      for (const { pose, facing } of framesOf(family)) {
        const j = jointsOf(family, pose, facing);
        j.shoulders.forEach((s, i) => {
          const a = jointAngle(s, j.elbows[i] as V3, j.wrists[i] as V3);
          if (a > 155) straight.push(`${family} ${pose} ${facing} ${i}: ${a.toFixed(0)} degrees`);
        });
      }
    expect(straight).toEqual([]);
  });

  it("rears the brute and elite back past their hind feet, forelimbs up and out in front of the head", () => {
    for (const family of ["brute", "elite"] as const)
      for (const facing of FACINGS) {
        const [fx, fy] = forwardOf(family, "stand", facing);
        const along = (p: V3): number => p[0] * fx + p[1] * fy;
        const j = jointsOf(family, "windup", facing);
        const at = `${family} ${facing}`;
        for (const foot of j.hindFeet) expect(along(j.skull), at).toBeLessThan(along(foot));
        j.wrists.forEach((w, i) => {
          expect(w[2], at).toBeGreaterThan((j.shoulders[i] as V3)[2]);
          expect(along(w), at).toBeGreaterThan(along(j.skull) + 40);
        });
      }
  });

  it("draws an eye on each side of the head that faces the viewer, close up", () => {
    for (const family of FAMILIES)
      for (const facing of ["NE", "E", "SE", "SW", "W", "NW"] as const) {
        const f = monsterFrame(family, "stand", facing, 270) as Frame;
        expect(
          f.paints.some((p) => p.tag === "eye" && p.rgb === EYE),
          `${family} ${facing}`,
        ).toBe(true);
      }
  });

  it("keeps limbs at least 3 px wide at landing scale, 2 on fodder", () => {
    for (const family of FAMILIES)
      expect(limbWidthPx(family, 40)).toBeGreaterThanOrEqual(family === "fodder" ? 2 : 3);
  });

  it("packs every frame into the atlas at each scale, with no two cells overlapping", () => {
    for (const px of SCALES) {
      const atlas = packAtlas(px);
      const total = FAMILIES.reduce((n, f) => n + framesOf(f).length, 0);
      expect(atlas.cells.size).toBe(total);
      const cells = [...atlas.cells.values()];
      for (const c of cells) {
        expect(c.x + c.w).toBeLessThanOrEqual(atlas.width);
        expect(c.ax).toBeGreaterThan(0);
        expect(c.ay).toBeGreaterThan(0);
        if (c.pose === "contact") expect(c.bite).not.toBeNull();
      }
      for (let i = 0; i < cells.length; i++)
        for (let j = i + 1; j < cells.length; j++) {
          const a = cells[i] as (typeof cells)[number];
          const b = cells[j] as (typeof cells)[number];
          const apart =
            a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }
    }
  });

  it("builds the five groups the sim lays from the sheet, with no drawing used twice in a group", () => {
    for (const kind of Object.keys(MEMBERS) as (keyof typeof MEMBERS)[]) {
      const bodies = groupBodies(kind);
      expect(bodies.map((b) => b.fam)).toEqual(groupFamilies(kind));
      const seen = new Set(bodies.map((b) => `${b.fam}:${b.pose}:${b.facing}`));
      expect(seen.size).toBe(bodies.length);
    }
  });
});
