import { MEMBERS } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import {
  awakePoses,
  backAt,
  buildOf,
  EYE,
  FACINGS,
  FAMILIES,
  type Facing,
  type Family,
  type Frame,
  facesOf,
  forwardOf,
  framesOf,
  GILL,
  GILL_REDS,
  groupFamilies,
  jawShape,
  jawTipWorld,
  jointAngle,
  jointsOf,
  LYING_FACINGS,
  LYING_POSES,
  limbWidthPx,
  monsterFrame,
  nearSide,
  neckBand,
  PALETTE,
  type Pose,
  pawsAndHead,
  REST_POSES,
  SHEAR,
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

  it("stands each family within 2 px of the brief's table at close scale, against a 250-unit citizen", () => {
    for (const family of FAMILIES) {
      // The elite's drawing is topped by its plates, at 1.1 citizens.
      const back = family === "elite" ? 1.1 : SIZE[family].back;
      const off = Math.abs(standingHeight(family) - back * 250) * (270 / 250);
      expect(off, family).toBeLessThanOrEqual(2);
    }
    for (const family of ["fodder", "brute"] as const) {
      const want = SIZE[family].long * 250;
      expect(Math.abs(buildOf(family).length - want), family).toBeLessThanOrEqual(want / 10);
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

  it("curls every family's rest drawing to two thirds of the standing body's length", () => {
    // The standing length is the side-on drawing's width, and the curled length the rest
    // drawing's width. Its height is held by the test after this one.
    const long: string[] = [];
    for (const family of FAMILIES)
      for (const px of [40, 65]) {
        const e = monsterFrame(family, "stand", "E", px) as Frame;
        const length = e.box[2] - e.box[0];
        for (const facing of LYING_FACINGS) {
          const [rest] = drawnSize(monsterFrame(family, "rest", facing, px) as Frame);
          if (rest > (length * 2) / 3)
            long.push(
              `${family} ${facing} @${px}: ${rest.toFixed(1)} > 2/3 of ${length.toFixed(1)}`,
            );
        }
      }
    expect(long).toEqual([]);
  });

  it("stands a curled or head-up brute at least 1.2 times as tall as the tallest hunter in the same pose, in any facing", () => {
    // A pack lies in mixed facings, so the brute's shortest facing is held to the hunter's
    // tallest.
    const short: string[] = [];
    for (const pose of ["rest", "rest-up"] as const)
      for (const px of [40, 65]) {
        const tall = (family: Family): number[] =>
          LYING_FACINGS.map(
            (facing) => drawnSize(monsterFrame(family, pose, facing, px) as Frame)[1],
          );
        const brute = Math.min(...tall("brute"));
        const hunter = Math.max(...tall("hunter"));
        if (brute < hunter * 1.2)
          short.push(`${pose} @${px}: ${brute.toFixed(1)} < 1.2 x ${hunter.toFixed(1)}`);
      }
    expect(short).toEqual([]);
  });

  it("folds the fodder's legs against its sides in rest-low", () => {
    // Spread out, its legs crossed the bodies beside it in a heap.
    const b = buildOf("fodder");
    const half = Math.max(...b.stations.map((s) => s.w));
    const out: string[] = [];
    for (const facing of LYING_FACINGS) {
      const [fx, fy] = forwardOf("fodder", "rest-low", facing);
      const mid = torsoCentre("fodder", "rest-low", facing);
      const j = jointsOf("fodder", "rest-low", facing);
      for (const p of [...j.forePaws, ...j.hindFeet]) {
        const across = Math.abs((p[0] - mid[0]) * -fy + (p[1] - mid[1]) * fx);
        if (across > half * 1.25) out.push(`${facing}: a foot ${across.toFixed(0)} out`);
      }
    }
    expect(out).toEqual([]);
  });

  it("keeps the brute's head clear of its near forearm in contact, side on", () => {
    // Behind the forearm, facing W the head all but vanished at landing scale.
    const short: string[] = [];
    for (const px of [40, 65])
      for (const facing of ["E", "W"] as const) {
        const contact = headPixels(monsterFrame("brute", "contact", facing, px) as Frame);
        const stand = headPixels(monsterFrame("brute", "stand", facing, px) as Frame);
        if (contact < stand * 0.75) short.push(`${facing} @${px}: ${contact} of ${stand}`);
      }
    expect(short).toEqual([]);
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

  it("builds the brute front-heavy: long forelimbs, a high shoulder, and a back that falls to the hips", () => {
    const b = buildOf("brute");
    expect((b.fore.upper + b.fore.lower) / (b.hind.upper + b.hind.lower)).toBeGreaterThanOrEqual(
      1.5,
    );
    expect(b.fore.socket[2] / b.hind.socket[2]).toBeGreaterThanOrEqual(1.5);
    const tops = b.stations.map((s) => ({ x: s.x, z: s.z + s.h }));
    const hump = tops.reduce((a, c) => (c.z > a.z ? c : a));
    expect(hump.z).toBeCloseTo(237, 0);
    expect(hump.x).toBeGreaterThanOrEqual(20);
    expect(hump.x).toBeLessThanOrEqual(70);
    const hips = backAt("brute", b.hind.socket[0]);
    expect(hips).toBeLessThanOrEqual(Math.min(166, hump.z * 0.7));
    const fall = (Math.atan2(hump.z - hips, hump.x - b.hind.socket[0]) * 180) / Math.PI;
    expect(fall).toBeGreaterThanOrEqual(20);
    for (const t of tops) if (t.x < hump.x) expect(t.z).toBeLessThanOrEqual(hump.z);
  });

  it("stands the brute on fists wider than its wrists and shoulders, with the claws folded back and the skull hung low", () => {
    const b = buildOf("brute");
    for (const pose of ["stand", "contact"] as const) {
      const j = jointsOf("brute", pose, "E");
      expect(j.fists, pose).toEqual([true, true]);
      for (const p of j.forePaws) expect(Math.abs(p[2]), pose).toBeLessThanOrEqual(1);
    }
    const stand = facesOf("brute", "stand", "E");
    const fists = stand.filter((f) => f.tag.endsWith("-fist"));
    for (const side of ["foreL", "foreR"]) {
      const block = fists.filter((f) => f.tag.startsWith(side));
      expect(block.length, side).toBeGreaterThan(0);
      // Facing E the body's width runs north and south.
      const ys = block.flatMap((f) => f.pts.map((p) => p[1]));
      expect(Math.max(...ys) - Math.min(...ys), side).toBeGreaterThanOrEqual(
        b.fore.wrist * 2 * 1.3,
      );
      const front = Math.max(...block.flatMap((f) => f.pts.map((p) => p[0])));
      const claws = stand.filter((f) => f.group.startsWith(side) && f.tag === "claw");
      for (const c of claws) for (const p of c.pts) expect(p[0], side).toBeLessThan(front);
    }
    // From the front: 192 or more across the fists' outsides, and wider than the shoulders.
    const s = facesOf("brute", "stand", "S").filter((f) => f.tag.endsWith("-fist"));
    const xs = s.flatMap((f) => f.pts.map((p) => p[0]));
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(192);
    const shoulders = jointsOf("brute", "stand", "S").shoulders.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(Math.min(...shoulders));
    expect(Math.max(...xs)).toBeGreaterThan(Math.max(...shoulders));
    // The skull's top under 200, forward of the fists; each forearm within 15° of upright.
    const head = stand.filter((f) => f.kind === "head").flatMap((f) => f.pts.map((p) => p[2]));
    expect(Math.max(...head)).toBeLessThanOrEqual(200);
    const j = jointsOf("brute", "stand", "E");
    for (const p of j.forePaws) expect(j.skull[0]).toBeGreaterThan(p[0]);
    j.elbows.forEach((e, i) => {
      const w = j.wrists[i] as V3;
      const deg = (Math.atan2(Math.abs(w[0] - e[0]), e[2] - w[2]) * 180) / Math.PI;
      expect(deg, `forearm ${i}`).toBeLessThanOrEqual(15);
    });
    // A half fist between the two in `stand`.
    const along = j.forePaws.map((p) => p[0]);
    expect(Math.abs((along[0] as number) - (along[1] as number))).toBeGreaterThanOrEqual(10);
  });

  it("drops the brute's hump in the stalk, lifts a fist in the walk and the hit, and keeps the rear under two citizens", () => {
    const top = (pose: Pose, kind: string, low = false): number => {
      const z = facesOf("brute", pose, "E")
        .filter((f) => f.kind === kind)
        .flatMap((f) => f.pts.map((p) => p[2]));
      return low ? Math.min(...z) : Math.max(...z);
    };
    expect(top("stalk", "torso")).toBeLessThanOrEqual(top("stand", "torso") * 0.8);
    expect(top("stalk", "head", true)).toBeLessThanOrEqual(30);
    const lifted = (pose: Pose): number =>
      Math.max(...jointsOf("brute", pose, "E").forePaws.map((p) => p[2]));
    expect(lifted("stalk")).toBeGreaterThanOrEqual(12);
    for (const pose of ["walk0", "walk1", "walk2", "walk3"] as const)
      expect(lifted(pose), pose).toBeGreaterThanOrEqual(12);
    expect(lifted("hit")).toBeGreaterThanOrEqual(40);
    for (const facing of FACINGS) {
      const f = monsterFrame("brute", "windup", facing, 250) as Frame;
      expect(-f.box[1], facing).toBeLessThanOrEqual(500);
    }
    // The fists come down either side of the bite anchor.
    const bite = jawTipWorld("brute", "E");
    const ys = jointsOf("brute", "contact", "E").forePaws.map((p) => p[1] - bite[1]);
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.max(...ys)).toBeGreaterThan(0);
  });

  it("builds the fodder as a crawler: low, wide, legs splayed with knees above the back, a big jaw", () => {
    const b = buildOf("fodder");
    const halfWidth = Math.max(...b.stations.map((s) => s.w));
    for (const s of b.stations) expect(s.w, `ring at ${s.x}`).toBeGreaterThanOrEqual(s.h * 1.3);
    expect(backAt("fodder", b.hind.socket[0])).toBeLessThanOrEqual(55);
    expect((2 * b.skull.wd) / b.skull.ht).toBeGreaterThanOrEqual(1.5);
    expect(b.jaw).toBeGreaterThanOrEqual(b.length / 3);
    for (const pose of ["stand", "walk0", "walk1"] as const) {
      const torso = facesOf("fodder", pose, "E")
        .filter((f) => f.kind === "torso")
        .flatMap((f) => f.pts.map((p) => p[2]));
      expect(Math.min(...torso), `${pose} belly`).toBeLessThanOrEqual(12);
      const j = jointsOf("fodder", pose, "E");
      // A knee out past the chest or the rump is held to the back at that end of the body.
      const front = (b.stations[b.stations.length - 1] as { x: number }).x;
      const rump = (b.stations[0] as { x: number }).x;
      for (const k of [...j.elbows, ...j.knees]) {
        const beside = backAt("fodder", Math.min(front, Math.max(rump, k[0])));
        expect(k[2] - beside, `${pose} knee`).toBeGreaterThanOrEqual(8);
      }
      for (const p of [...j.forePaws, ...j.hindFeet])
        expect(Math.abs(p[1]), `${pose} foot out`).toBeGreaterThanOrEqual(halfWidth * 1.5);
    }
    // The wind-up raises the chest to 1.3 times its standing height.
    const chest = (pose: Pose): number =>
      Math.max(
        ...facesOf("fodder", pose, "E")
          .filter((f) => f.kind === "torso")
          .flatMap((f) => f.pts.map((p) => p[2])),
      );
    expect(chest("windup")).toBeGreaterThanOrEqual(chest("stand") * 1.3);
  });

  it("tells fodder, hunter and brute apart in flat black at 12 px tall, facing E and SE", () => {
    // A floor for each pair. Before the brute and the fodder had builds of their own the
    // pairs scored 0.434, 0.325 and 0.424 facing E, and 0.363, 0.410 and 0.259 facing SE.
    // Hunter against brute facing SE was the weakest pair at 0.335 and is held above that.
    const pair: Record<string, number> = {
      "E fodder/hunter": 0.64,
      "E fodder/brute": 0.51,
      "E hunter/brute": 0.61,
      "SE fodder/hunter": 0.54,
      "SE fodder/brute": 0.5,
      "SE hunter/brute": 0.36,
    };
    const fams = ["fodder", "hunter", "brute"] as const;
    const close: string[] = [];
    for (const facing of ["E", "SE"] as const) {
      const masks = fams.map((fam) => blackMask(at12(fam, "stand", facing)));
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++) {
          const a = masks[i] as Set<string>;
          const c = masks[j] as Set<string>;
          let both = 0;
          for (const k of a) if (c.has(k)) both++;
          const union = a.size + c.size - both;
          const apart = (union - both) / union;
          const name = `${facing} ${fams[i]}/${fams[j]}`;
          if (apart < (pair[name] as number)) close.push(`${name}: ${apart.toFixed(3)}`);
        }
    }
    expect(close).toEqual([]);
  });

  it("draws the near upper arm as its own outlined part over the chest, in every awake frame", () => {
    const bad: string[] = [];
    for (const family of FAMILIES)
      for (const pose of awakePoses(family))
        for (const facing of FACINGS) {
          const faces = facesOf(family, pose, facing);
          const upper = `fore${nearSide(facing)}-upper`;
          const at = faces.findIndex((f) => f.group === upper);
          const torso = faces.findIndex((f) => f.group === "torso");
          const lined = faces.filter((f) => f.group === upper && f.lined).length;
          const open = faces.filter((f) => f.group === upper && !f.lined).length;
          if (at < 0 || faces[at]?.kind !== "limb") bad.push(`${family} ${pose} ${facing}: none`);
          // Drawn after the torso, so it lies over the chest, with an outline down from the
          // shoulder and none across its top.
          else if (at < torso || lined === 0 || open === 0)
            bad.push(`${family} ${pose} ${facing}: at ${at}, torso ${torso}, ${lined}/${open}`);
        }
    expect(bad).toEqual([]);
  });

  it("draws the far upper arm behind the body with its outline all round, in every awake frame", () => {
    // Drawn over the body it covered the torso's outline, and its open top showed on the
    // paper where it rose past the back.
    const bad: string[] = [];
    for (const family of FAMILIES)
      for (const pose of awakePoses(family))
        for (const facing of FACINGS) {
          const faces = facesOf(family, pose, facing);
          const upper = `fore${nearSide(facing) === "L" ? "R" : "L"}-upper`;
          const last = faces.findLastIndex((f) => f.group === upper);
          const torso = faces.findIndex((f) => f.group === "torso");
          const open = faces.filter((f) => f.group === upper && !f.lined).length;
          if (last < 0) bad.push(`${family} ${pose} ${facing}: none`);
          else if (last > torso || open > 0)
            bad.push(`${family} ${pose} ${facing}: at ${last}, torso ${torso}, ${open} open`);
        }
    expect(bad).toEqual([]);
  });

  it("shows at least 10 units of neck between the near gill cover and the head in the six side facings", () => {
    const short: string[] = [];
    for (const family of FAMILIES)
      for (const pose of awakePoses(family))
        for (const facing of ["NE", "E", "SE", "SW", "W", "NW"] as const) {
          const band = neckBand(family, pose, facing);
          if (band < 10) short.push(`${family} ${pose} ${facing}: ${band.toFixed(1)}`);
        }
    expect(short).toEqual([]);
  });

  it("tapers the lower jaw to a chin no wider than 0.6 of the hinge, its sides bowed out", () => {
    for (const family of FAMILIES) {
      const j = jawShape(family);
      expect(j.chin / j.hinge, family).toBeLessThanOrEqual(0.6);
      expect(j.bow / j.len, family).toBeGreaterThanOrEqual(0.06);
      expect(j.bow / j.len, family).toBeLessThanOrEqual(0.1);
    }
  });

  it("raises the hunter's struck paw above its elbow, and turns every rest-up head across the line of sight", () => {
    for (const facing of ["E", "SE"] as const) {
      const j = jointsOf("hunter", "hit", facing);
      const i = (j.wrists[0] as V3)[2] > (j.wrists[1] as V3)[2] ? 0 : 1;
      expect((j.wrists[i] as V3)[2], facing).toBeGreaterThan((j.elbows[i] as V3)[2]);
    }
    // Towards the viewer on the ground is (SHEAR, -1).
    const vx = SHEAR / Math.hypot(SHEAR, 1);
    const vy = -1 / Math.hypot(SHEAR, 1);
    for (const family of FAMILIES)
      for (const facing of LYING_FACINGS) {
        const s = jointsOf(family, "rest-up", facing).snout;
        const cos = Math.abs(s[0] * vx + s[1] * vy) / Math.hypot(s[0], s[1]);
        expect((Math.acos(cos) * 180) / Math.PI, `${family} ${facing}`).toBeGreaterThanOrEqual(55);
      }
  });

  it("turns every end cap out of its tube, in every frame", () => {
    // A cap that faced into its tube was culled wherever it turned toward the viewer, and
    // paper showed through: at the brute's far shoulder and snout, and on the fodder. A cap
    // faces out when its normal points away from the middle of the side faces it borders.
    const key = (p: V3): string => p.join(",");
    const bad: string[] = [];
    let caps = 0;
    for (const family of FAMILIES)
      for (const { pose, facing } of framesOf(family)) {
        const faces = facesOf(family, pose, facing);
        for (const cap of faces.filter((f) => f.tag.endsWith("-cap"))) {
          caps++;
          const rim = new Set(cap.pts.map(key));
          const sides = faces.filter(
            (f) =>
              f.group === cap.group &&
              !f.tag.endsWith("-cap") &&
              f.pts.some((p) => rim.has(key(p))),
          );
          if (sides.length === 0) {
            bad.push(`${family} ${pose} ${facing}: ${cap.tag} borders no side face`);
            continue;
          }
          const c = meanOf(cap.pts);
          const mid = meanOf(sides.flatMap((f) => f.pts));
          const out =
            cap.n[0] * (c[0] - mid[0]) + cap.n[1] * (c[1] - mid[1]) + cap.n[2] * (c[2] - mid[2]);
          if (out <= 0) bad.push(`${family} ${pose} ${facing}: ${cap.tag} faces in`);
        }
      }
    expect(caps).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });

  it("shows the brute's tusked jaw facing S with ground between its fists in flat black", () => {
    // Holding its head up so ground shows between the fists, the brute showed the front of
    // a square head and the jaw went from view: 5 to 10 rows of jaw in a head 14 to 24 tall.
    // The gap between the fists came from 9 px at 40 and 13 at 65 before it held the head up.
    const bad: string[] = [];
    for (const pose of ["stand", "walk0", "walk1", "walk2", "walk3"] as const)
      for (const [px, gap] of [
        [40, 11],
        [65, 20],
      ] as const) {
        const f = monsterFrame("brute", pose, "S", px) as Frame;
        const head = headRows(f);
        if (head.jaw < head.all * 0.45)
          bad.push(`${pose} @${px}: ${head.jaw} rows of jaw in ${head.all}`);
        const arch = groundBetweenFists(f);
        if (arch < gap) bad.push(`${pose} @${px}: ${arch} px of ground between the fists`);
      }
    expect(bad).toEqual([]);
  });
});

/** The mean of some points. */
function meanOf(pts: readonly V3[]): V3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / pts.length, y / pts.length, z / pts.length];
}

/** How many pixel rows show the lower jaw, and how many the whole head spans. */
function headRows(f: Frame): { jaw: number; all: number } {
  const r = raster({
    ...f,
    paints: f.paints.map((p) => ({
      ...p,
      rgb: p.tag.startsWith("jaw") ? 1 : HEAD_TAGS.has(p.tag) ? 2 : 0,
    })),
  });
  const jaw = new Set<number>();
  let top = Number.POSITIVE_INFINITY;
  let bottom = -1;
  for (let i = 0; i < r.px.length; i++) {
    const c = r.px[i] as number;
    if (c < 1) continue;
    const y = Math.floor(i / r.w);
    if (c === 1) jaw.add(y);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { jaw: jaw.size, all: bottom - top + 1 };
}

/** The tallest run of bare ground up from the drawing's lowest row, in its middle two fifths. */
function groundBetweenFists(f: Frame): number {
  const r = raster(f);
  let low = 0;
  for (let i = 0; i < r.px.length; i++) if ((r.px[i] as number) >= 0) low = Math.floor(i / r.w);
  let best = 0;
  for (let x = Math.floor(r.w * 0.3); x < Math.ceil(r.w * 0.7); x++) {
    let run = 0;
    for (let y = low; y >= 0 && r.px[y * r.w + x] === -1; y--) run++;
    best = Math.max(best, run);
  }
  return best;
}

/** A family's drawing scaled until it is 12 px tall, as the silhouettes page does it. */
function at12(family: Family, pose: Pose, facing: Facing): Frame {
  const f0 = monsterFrame(family, pose, facing, 40) as Frame;
  const px = Math.round((40 * 12) / (f0.box[3] - f0.box[1] - 4)) || 40;
  return monsterFrame(family, pose, facing, px) as Frame;
}

/** The pixels a frame covers in flat black, without its shadow, keyed from the anchor. */
function blackMask(f: Frame): Set<string> {
  const r = raster(f);
  const out = new Set<string>();
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++)
      if ((r.px[y * r.w + x] as number) >= 0) out.add(`${x + r.x0},${y + r.y0}`);
  return out;
}

const HEAD_TAGS = new Set([
  "skull",
  "skull-cap",
  "jaw",
  "jaw-cap",
  "tooth",
  "mouth",
  "eye",
  "pupil",
]);

/** How many of a frame's pixels show the head on top, the eye socket and brow aside. */
function headPixels(f: Frame): number {
  // Rastered with the head's paints as 1 and every other paint as 0.
  const tagged: Frame = {
    ...f,
    paints: f.paints.map((p) => ({ ...p, rgb: HEAD_TAGS.has(p.tag) ? 1 : 0 })),
  };
  const r = raster(tagged);
  let n = 0;
  for (const c of r.px) if (c === 1) n++;
  return n;
}

/** The width and height of a frame's drawing, pixels, its shadow left out. */
function drawnSize(f: Frame): [number, number] {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of f.paints) {
    if (p.tag === "shadow") continue;
    for (let i = 0; i < p.pts.length; i += 2) {
      xs.push(p.pts[i] as number);
      ys.push(p.pts[i + 1] as number);
    }
  }
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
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
