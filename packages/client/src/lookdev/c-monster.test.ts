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
  pawsAndHead,
  REST_POSES,
  SIZE,
  standingHeight,
  tailOf,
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

  it("shows more red awake, from every side, than the family's smallest shut gill cover", () => {
    const short: string[] = [];
    for (const px of [40, 65])
      for (const family of FAMILIES) {
        const shut = Math.min(
          ...LYING_FACINGS.flatMap((facing) =>
            REST_POSES.map(
              (pose) => visibleRed(monsterFrame(family, pose, facing, px) as Frame).count,
            ),
          ),
        );
        for (const pose of awakePoses(family))
          for (const facing of FACINGS) {
            // Lunging straight away, the brute's and the elite's shoulders hide the neck,
            // so this one frame is held to the shut cover's area rather than half again.
            const big = family === "brute" || family === "elite";
            const least = big && pose === "contact" && facing === "N" ? 1 : 1.5;
            const red = visibleRed(monsterFrame(family, pose, facing, px) as Frame).count;
            if (red < shut * least)
              short.push(`${family} ${pose} ${facing} @${px}: ${red} < ${least} x ${shut}`);
          }
      }
    expect(short).toEqual([]);
  });

  it("gives each of the three rest drawings its own outline at landing scale", () => {
    const close: string[] = [];
    for (const family of FAMILIES)
      for (const facing of LYING_FACINGS) {
        const masks = REST_POSES.map((pose) =>
          blackMask(monsterFrame(family, pose, facing, 40) as Frame),
        );
        for (let i = 0; i < masks.length; i++)
          for (let j = i + 1; j < masks.length; j++) {
            const a = masks[i] as Set<string>;
            const b = masks[j] as Set<string>;
            let both = 0;
            for (const k of a) if (b.has(k)) both++;
            const union = a.size + b.size - both;
            const apart = (union - both) / union;
            if (apart < 0.1)
              close.push(
                `${family} ${facing} ${REST_POSES[i]}/${REST_POSES[j]}: ${apart.toFixed(3)}`,
              );
          }
      }
    expect(close).toEqual([]);
  });

  it("curls the hunter's and the elite's rest drawing to two thirds of the standing body's length", () => {
    // The standing length is the side-on drawing's width. The brute's and the
    // fodder's builds are redrawn in #774, which takes their curl with them.
    const long: string[] = [];
    for (const family of ["hunter", "elite"] as const)
      for (const px of [40, 65]) {
        const e = monsterFrame(family, "stand", "E", px) as Frame;
        const length = e.box[2] - e.box[0];
        for (const facing of LYING_FACINGS) {
          const rest = span(monsterFrame(family, "rest", facing, px) as Frame);
          if (rest > (length * 2) / 3)
            long.push(
              `${family} ${facing} @${px}: ${rest.toFixed(1)} > 2/3 of ${length.toFixed(1)}`,
            );
        }
      }
    expect(long).toEqual([]);
  });

  it("hangs no claw off the head in a wind-up or a hit, and shows ground between paw and head in the big rear side on", () => {
    const bad: string[] = [];
    for (const family of FAMILIES)
      for (const pose of ["windup", "hit"] as const)
        for (const facing of FACINGS) {
          const { paws, head } = pawsAndHead(family, pose, facing, 65);
          paws.forEach((paw, i) => {
            for (const claw of paw.claws) {
              if (!claw.shows) continue;
              // A tip ending on the outline reads as a tooth.
              const d = signedDistance(claw.tip, head);
              if (d > -3 && d < 1.5)
                bad.push(
                  `${family} ${pose} ${facing} paw ${i}: claw ${d.toFixed(1)} px from the head`,
                );
              // So does a claw coming out from under the head: the head drawn over the paw,
              // the tip showing, and the claw's root on or inside the head's outline, or
              // the wrist it hangs from inside it.
              const r = signedDistance(claw.root, head);
              const w = signedDistance(paw.wrist, head);
              if (claw.under && (r < 1.5 || w < 0))
                bad.push(
                  `${family} ${pose} ${facing} paw ${i}: claw root ${r.toFixed(1)} px and wrist ${w.toFixed(1)} px from the head, under it`,
                );
            }
            const sideOn = facing === "E" || facing === "W";
            if (pose === "windup" && sideOn && (family === "brute" || family === "elite")) {
              const least = Math.min(...paw.toes.map((q) => signedDistance(q, head)));
              if (least < 1.5)
                bad.push(`${family} ${pose} ${facing} paw ${i}: ${least.toFixed(1)} px of ground`);
            }
          });
        }
    expect(bad).toEqual([]);
  });

  it("turns the head off the body's line and sets one forefoot ahead, facing S and N", () => {
    const off: string[] = [];
    for (const family of FAMILIES)
      for (const pose of ["stand", "walk1", "windup", "hit"] as const)
        for (const facing of ["S", "N"] as const) {
          // The big families rear in the wind-up, the snout to the sky and both
          // forefeet in the air, so neither measure means anything there.
          const big = family === "brute" || family === "elite";
          if (pose === "windup" && big) continue;
          const [fx, fy] = forwardOf(family, "stand", facing);
          const { snout, wrists } = jointsOf(family, pose, facing);
          const deg = Math.abs(
            (Math.atan2(snout[1] * fx - snout[0] * fy, snout[0] * fx + snout[1] * fy) * 180) /
              Math.PI,
          );
          if (deg < 20 || deg > 30)
            off.push(`${family} ${pose} ${facing}: head ${deg.toFixed(1)}°`);
          const along = wrists.map((q) => q[0] * fx + q[1] * fy);
          const gap = Math.abs((along[0] as number) - (along[1] as number));
          if (gap < 15) off.push(`${family} ${pose} ${facing}: forefeet ${gap.toFixed(0)} apart`);
        }
    expect(off).toEqual([]);
  });

  it("keeps the elite's tail behind it on the ground in the wind-up", () => {
    for (const facing of FACINGS) {
      const [fx, fy] = forwardOf("elite", "stand", facing);
      const along = (p: V3): number => p[0] * fx + p[1] * fy;
      const tail = tailOf("elite", "windup", facing);
      const tip = tail[tail.length - 1] as V3;
      const feet = jointsOf("elite", "windup", facing).hindFeet;
      expect(along(tip), facing).toBeLessThan(Math.min(...feet.map(along)) - 40);
      expect(tip[2], facing).toBeLessThanOrEqual(10);
      for (const q of tail) expect(along(q), facing).toBeLessThan(Math.max(...feet.map(along)));
    }
  });
});

/** The pixels a frame covers in flat black, without its shadow, keyed from the anchor. */
function blackMask(f: Frame): Set<string> {
  const r = raster(f);
  const out = new Set<string>();
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      if ((r.px[y * r.w + x] as number) >= 0) out.add(`${x + r.x0},${y + r.y0}`);
  return out;
}

/** The longest distance across a frame's drawing, pixels, its shadow left out. */
function span(f: Frame): number {
  const pts: [number, number][] = [];
  for (const p of f.paints) {
    if (p.tag === "shadow") continue;
    for (let i = 0; i < p.pts.length; i += 2)
      pts.push([p.pts[i] as number, p.pts[i + 1] as number]);
  }
  let most = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i] as [number, number];
      const b = pts[j] as [number, number];
      most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
  return most;
}

/** A point's distance from a convex polygon's edge: positive outside, negative inside. */
function signedDistance(
  q: readonly [number, number],
  poly: readonly (readonly [number, number])[],
): number {
  let edge = Number.POSITIVE_INFINITY;
  let inside = true;
  let turn = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i] as readonly [number, number];
    const b = poly[(i + 1) % n] as readonly [number, number];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const t = Math.max(
      0,
      Math.min(1, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / (ex * ex + ey * ey || 1)),
    );
    edge = Math.min(edge, Math.hypot(q[0] - a[0] - ex * t, q[1] - a[1] - ey * t));
    const c = ex * (q[1] - a[1]) - ey * (q[0] - a[0]);
    if (turn === 0 && c !== 0) turn = Math.sign(c);
    else if (c !== 0 && Math.sign(c) !== turn) inside = false;
  }
  return inside ? -edge : edge;
}
