import { describe, expect, it } from "vitest";
import { Draw } from "./draw.ts";
import { checkKind, drawBodies, drawPose, type Pose, SHADOW, type Shape } from "./model.ts";
import {
  BRUTE,
  BRUTE_CREST_HIGH,
  BRUTE_POSES,
  BRUTE_TALL,
  type BrutePose,
  bruteShapes,
  CREST_PROFILE,
  drawMonster,
  HEAP,
  HOUND,
  HOUND_BUILDS,
  HOUND_CREST_HIGH,
  HOUND_EARS,
  HOUND_MANES,
  HOUND_POSES,
  HOUND_SHOULDER,
  HOUND_TAILS,
  HOUND_TALL,
  type HoundPose,
  heapBodies,
  houndShapes,
  MITE,
  MITE_LONG,
  MITE_POSES,
  MONSTER_PALETTE,
  miteShapes,
  RIDGE,
} from "./monster-sheet.ts";
import {
  BRUTE_ELITE_PX,
  BRUTE_PX,
  HOUND_ELITE_PX,
  HOUND_PX,
  LEADER,
  MITE_PX,
} from "./monster-sheets.ts";
import { recorder } from "./recorder.ts";
import { box, corners, dist2, laid, laidBodies, thinParts, winding } from "./sheet-pixels.ts";

const by = (shapes: readonly Shape[], n: string): Shape =>
  shapes.find((s) => s.name === n) as Shape;

describe("the monsters' sheets", () => {
  it("has every pose by name, with the same shapes and point counts in each kind", () => {
    expect(Object.keys(HOUND).sort()).toEqual([...HOUND_POSES].sort());
    expect(Object.keys(BRUTE).sort()).toEqual([...BRUTE_POSES].sort());
    expect(Object.keys(MITE).sort()).toEqual([...MITE_POSES].sort());
    for (const [kind, poses] of [
      ["hound", HOUND],
      ["brute", BRUTE],
      ["mite", MITE],
      ["tail", HOUND_TAILS],
      ["mane", HOUND_MANES],
    ] as const)
      expect(() => checkKind(kind, poses as Readonly<Record<string, Pose>>)).not.toThrow();
    // The ears come in pairs, the far one and the near one, with the same points in each build.
    const ears = Object.values(HOUND_EARS).map(([f, n]) => `${f.pts.length}:${n.pts.length}`);
    expect(new Set(ears).size).toBe(1);
  });

  it("gives each hound and brute pose its cut points, two and three", () => {
    for (const p of HOUND_POSES)
      expect(Object.keys(HOUND[p].anchors).filter((k) => k.startsWith("cut")).length, p).toBe(2);
    for (const p of BRUTE_POSES)
      expect(Object.keys(BRUTE[p].anchors).filter((k) => k.startsWith("cut")).length, p).toBe(3);
  });
});

describe("the shade and the shadow", () => {
  const cases: [string, readonly Shape[], string][] = [
    ...HOUND_POSES.map((p): [string, readonly Shape[], string] => [
      `hound ${p}`,
      HOUND[p].shapes,
      "torso",
    ]),
    ...BRUTE_POSES.map((p): [string, readonly Shape[], string] => [
      `brute ${p}`,
      BRUTE[p].shapes,
      "torso",
    ]),
    ...MITE_POSES.map((p): [string, readonly Shape[], string] => [
      `mite ${p}`,
      MITE[p].shapes,
      "body",
    ]),
  ];

  it.each(cases)(
    "%s keeps its shade inside its body, on the lower right in both facings",
    (_n, shapes, body) => {
      const b = by(shapes, body);
      const [cx, cy] = mid(b.pts);
      for (const [n, face] of [
        ["shade", 1],
        ["shadeBack", -1],
      ] as const) {
        const s = by(shapes, n);
        expect(s.face).toBe(face);
        const [sx, sy] = mid(s.pts);
        // Each point inside the body, or on its edge and pushed at most 4 units past it (hug).
        for (let i = 0; i < s.pts.length; i += 2) {
          const x = (s.pts[i] as number) + (sx - (s.pts[i] as number)) * 0.05;
          const y = (s.pts[i + 1] as number) + (sy - (s.pts[i + 1] as number)) * 0.05;
          const ok = inside(b.pts, x, y) || gapTo(b.pts, x, y) <= 4.5;
          expect(ok, `${n} point ${i / 2}`).toBe(true);
        }
        expect(face * (sx - cx), n).toBeGreaterThan(0);
        expect(sy - cy, n).toBeGreaterThan(0);
      }
    },
  );

  it.each(cases)("%s lays one shadow at 24%, to the lower right in both facings", (_n, shapes) => {
    for (const face of [1, -1] as const) {
      const s = recorder();
      drawPose(new Draw(s), shapes, 0, 0, 30, 100, face, 1, { palette: MONSTER_PALETTE, wake: 2 });
      const shadows = s.calls.filter((c) => c.split(" ")[2] === String(SHADOW));
      expect(shadows.length).toBe(1);
      const [kind, rgb, , xy = ""] = (shadows[0] as string).split(" ");
      expect([kind, rgb]).toEqual(["poly", (0x4a4038).toString(16)]);
      const pts = xy.split(",").map(Number);
      const xs = pts.filter((_, i) => i % 2 === 0);
      const ys = pts.filter((_, i) => i % 2 === 1);
      const my = mean(ys);
      const low = mean(xs.filter((_, i) => (ys[i] as number) > my));
      const high = mean(xs.filter((_, i) => (ys[i] as number) <= my));
      expect(low - high).toBeGreaterThan(0.5);
    }
    const s = recorder();
    drawPose(new Draw(s), shapes, 0, 0, 30, 100, 1, 1, { palette: MONSTER_PALETTE, black: true });
    expect(s.calls.some((c) => c.split(" ")[2] === String(SHADOW))).toBe(false);
  });

  it("lays one shadow under the whole heap", () => {
    const s = recorder();
    drawBodies(
      new Draw(s),
      heapBodies(0, 0, MITE_PX),
      { palette: MONSTER_PALETTE, wake: 2 },
      MITE_PX,
    );
    expect(s.calls.filter((c) => c.split(" ")[2] === String(SHADOW)).length).toBe(1);
    expect(heapBodies(0, 0, MITE_PX).length).toBe(HEAP.length + 1);
  });
});

describe("held drawings", () => {
  it("draws an unchanged pose the same under 60 px, for any id", () => {
    const calls = (id: number): string[] => {
      const s = recorder();
      drawMonster(
        new Draw(s),
        houndShapes("stand", 1),
        10,
        20,
        HOUND_PX,
        HOUND_TALL,
        1,
        id,
        "stand",
        { wake: 2 },
      );
      return s.calls;
    };
    expect(calls(4)).toEqual(calls(4));
    expect(calls(4)).toEqual(calls(91));
  });

  it("from 100 px draws a pose the same for one id and differently for another", () => {
    const calls = (id: number): string[] => {
      const s = recorder();
      drawMonster(new Draw(s), bruteShapes("rear"), 0, 0, 200, BRUTE_TALL, 1, id, "rear", {
        wake: 2,
      });
      return s.calls;
    };
    expect(calls(4)).toEqual(calls(4));
    expect(calls(4)).not.toEqual(calls(5));
  });
});

describe("the hound's builds", () => {
  /** The drawing in black, `px` tall to its top, on a grid of samples with the feet at its middle. */
  const silhouette = (shapes: readonly Shape[]): Uint8Array => {
    const polys: number[][] = [];
    const surface = {
      ...recorder(),
      poly(xy: ArrayLike<number>, n: number, _rgb: number, alpha: number): void {
        if (alpha >= 1) polys.push(Array.from(xy).slice(0, n * 2));
      },
      strip(xy: ArrayLike<number>, n: number, _rgb: number, alpha: number): void {
        if (alpha < 1) return;
        for (let i = 0; i + 1 < n; i++) {
          const a = i * 4;
          const b = a + 4;
          polys.push([
            xy[a],
            xy[a + 1],
            xy[b],
            xy[b + 1],
            xy[b + 2],
            xy[b + 3],
            xy[a + 2],
            xy[a + 3],
          ] as number[]);
        }
      },
    };
    // Drawn at a size, then measured by its own height, so a copy at another size comes out the same.
    drawPose(new Draw(surface), shapes, 0, 0, 200, HOUND_TALL, 1, 0, {
      palette: MONSTER_PALETTE,
      black: true,
    });
    const all = polys.flat();
    const ys = all.filter((_, i) => i % 2 === 1);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const k = 100 / (bottom - top);
    const G = 240;
    const grid = new Uint8Array(G * G);
    for (const xy of polys) {
      const n = xy.length / 2;
      const sx = xy.map((v, i) => (i % 2 === 0 ? v * k + G / 2 : (v - bottom) * k + G * 0.75));
      const [x0, y0, x1, y1] = box(sx);
      for (let j = Math.max(0, Math.floor(y0)); j < Math.min(G, Math.ceil(y1)); j++)
        for (let i = Math.max(0, Math.floor(x0)); i < Math.min(G, Math.ceil(x1)); i++)
          if (winding(sx, n, i + 0.5, j + 0.5) !== 0) grid[j * G + i] = 1;
    }
    return grid;
  };
  const differ = (a: Uint8Array, b: Uint8Array): number => {
    let xor = 0;
    let or = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] || b[i]) or++;
      if (a[i] !== b[i]) xor++;
    }
    return xor / or;
  };
  const scaled = (shapes: readonly Shape[], k: number): Shape[] =>
    shapes.map((s) => ({ ...s, pts: s.pts.map((v) => v * k) }));

  it("differ from each other in outline, in every pose, where a copy at another size does not", () => {
    expect(HOUND_BUILDS.length).toBe(3);
    for (const p of HOUND_POSES) {
      const s = [0, 1, 2].map((b) => silhouette(houndShapes(p, b)));
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [0, 2],
      ] as const)
        expect(
          differ(s[a] as Uint8Array, s[b] as Uint8Array),
          `${p} ${a} and ${b}`,
        ).toBeGreaterThan(0.08);
      // The control: build A at 1.07 of its size, measured the same way.
      const copy = silhouette(scaled(houndShapes(p, 0), 1.07));
      expect(differ(s[0] as Uint8Array, copy), `${p} copy`).toBeLessThan(0.04);
    }
  });

  it("lays the brush and the whip along the ground behind the rump lying, and raises the whip on head-up", () => {
    /** The tail's tip, its point furthest from its root, less the root. */
    const tip = (p: HoundPose, b: number): [number, number] => {
      const root = HOUND[p].anchors.tail;
      const t = by(houndShapes(p, b), "tail").pts;
      let best: [number, number] = [0, 0];
      for (let i = 0; i < t.length; i += 2) {
        const d: [number, number] = [
          (t[i] as number) - (root?.x ?? 0),
          (t[i + 1] as number) - (root?.y ?? 0),
        ];
        if (Math.hypot(...d) > Math.hypot(...best)) best = d;
      }
      return best;
    };
    for (const b of [0, 1]) {
      const [x, y] = tip("lying", b);
      expect(x, `build ${b}`).toBeLessThan(-60);
      expect(y, `build ${b}`).toBeGreaterThanOrEqual(0);
    }
    expect(tip("headUp", 1)[1]).toBeLessThan(-40);
  });

  it("draws the leader's ridge and the elite's crest only where asked", () => {
    const names = (x: { leader?: boolean; elite?: boolean }) =>
      houndShapes("stand", 0, x).map((s) => s.name);
    expect(names({})).not.toContain("ridge");
    expect(names({})).not.toContain("sail");
    expect(names({ leader: true })).toContain("ridge");
    expect(names({ elite: true })).toContain("sail");
    expect(bruteShapes("stand", { elite: true }).map((s) => s.name)).toContain("sail");
    expect(RIDGE.length).toBe(1);
  });
});

describe("the elite's crest", () => {
  it("has a ragged top edge: tallest over the shoulder, three to five notches, none over a third deep", () => {
    const p = CREST_PROFILE;
    expect(p.indexOf(Math.max(...p)) / (p.length - 1)).toBeGreaterThan(0.6);
    let notches = 0;
    for (let i = 1; i + 1 < p.length; i++) {
      const h = p[i] as number;
      if (h < (p[i - 1] as number) && h < (p[i + 1] as number)) {
        notches++;
        // Measured from the lower of the two peaks either side of it.
        expect(Math.min(p[i - 1] as number, p[i + 1] as number) - h).toBeLessThanOrEqual(1 / 3);
      }
    }
    expect(notches).toBeGreaterThanOrEqual(3);
    expect(notches).toBeLessThanOrEqual(5);
  });

  // The body's height, which the sail is a quarter of at most: the hound's 160 units to the top
  // of its head standing, the brute's 210 to its mane.
  type Case = [string, Shape[], Shape, number, number];
  const cases: Case[] = [
    ...HOUND_POSES.map(
      (p): Case => [
        `hound ${p}`,
        houndShapes(p, 0, { elite: true }),
        by(HOUND[p].shapes, "torso"),
        HOUND_CREST_HIGH,
        160,
      ],
    ),
    ...BRUTE_POSES.map(
      (p): Case => [
        `brute ${p}`,
        bruteShapes(p, { elite: true }),
        by(BRUTE[p].shapes, "torso"),
        BRUTE_CREST_HIGH,
        BRUTE_TALL,
      ],
    ),
  ];
  it.each(cases)(
    "%s: one sail on the back, long and low, with ribs, in the accent",
    (_n, shapes, torso, high, tall) => {
      const sail = by(shapes, "sail");
      expect(sail.slot).toBe("crest");
      expect(MONSTER_PALETTE.crest).toBe(0x9c3b22);
      expect(high).toBeLessThanOrEqual(tall / 4);
      // Every point of it within its height of the body, and its foot inside the body.
      let far = 0;
      for (let i = 0; i < sail.pts.length; i += 2) {
        const x = sail.pts[i] as number;
        const y = sail.pts[i + 1] as number;
        far = Math.max(far, inside(torso.pts, x, y) ? 0 : gapTo(torso.pts, x, y));
      }
      expect(far).toBeLessThanOrEqual(high + 1);
      expect(far).toBeGreaterThan(high * 0.7);
      // Two and a half times as long as it is tall, or longer: its first and last top points.
      const a = [sail.pts[0] as number, sail.pts[1] as number];
      const b = [sail.pts[20] as number, sail.pts[21] as number];
      expect(
        Math.hypot((b[0] as number) - (a[0] as number), (b[1] as number) - (a[1] as number)),
      ).toBeGreaterThanOrEqual(far * 2.5);
      const ribs = shapes.filter((s) => /^rib\d$/.test(s.name));
      expect(ribs.length).toBeGreaterThanOrEqual(4);
      expect(ribs.length).toBeLessThanOrEqual(6);
      for (const r of ribs) expect(r.role).toBe("form");
    },
  );
});

describe("the poses #543 asked for", () => {
  const legOf = (shapes: readonly Shape[], n: string) => by(shapes, n).pts;
  /** A limb's direction from its top's middle to its foot's middle. */
  const dir = (pts: readonly number[]): number => {
    const tx = ((pts[0] as number) + (pts[2] as number)) / 2;
    const ty = ((pts[1] as number) + (pts[3] as number)) / 2;
    const fx = ((pts[10] as number) + (pts[12] as number)) / 2;
    const fy = ((pts[11] as number) + (pts[13] as number)) / 2;
    return Math.atan2(fy - ty, fx - tx);
  };

  it("lunges with the forelegs together reaching, the hind legs together trailing, off the ground", () => {
    const s = HOUND.lunge.shapes;
    const ff = dir(legOf(s, "farFore"));
    const nf = dir(legOf(s, "nearFore"));
    const fh = dir(legOf(s, "farHind"));
    const nh = dir(legOf(s, "nearHind"));
    // Each pair within 10 degrees of the other: one limb shape, not four sticks.
    expect(Math.abs(ff - nf)).toBeLessThan(0.18);
    expect(Math.abs(fh - nh)).toBeLessThan(0.18);
    // Forward and down, and back and down.
    expect(Math.cos(nf)).toBeGreaterThan(0.5);
    expect(Math.cos(nh)).toBeLessThan(-0.5);
    for (const n of ["farFore", "nearFore", "farHind", "nearHind"])
      expect(Math.max(...legOf(s, n).filter((_, i) => i % 2 === 1)), n).toBeLessThan(-20);
  });

  it("opens the lunge's jaw as a notch wide enough for paper at landing size", () => {
    const s = HOUND.lunge.shapes;
    const head = by(s, "head").pts;
    const jaw = by(s, "jaw").pts;
    // The front of the upper jaw's underside and of the lower jaw's top, 6 px apart at 17 px a
    // shoulder: 2 px of paper between two 2 px contours.
    const unitPx = 17 / HOUND_SHOULDER;
    const gap = Math.hypot(
      (head[10] as number) - (jaw[2] as number),
      (head[11] as number) - (jaw[3] as number),
    );
    expect(gap * unitPx).toBeGreaterThanOrEqual(6);
  });

  it("lays the lunge's ears back along the neck", () => {
    const shapes = houndShapes("lunge", 0);
    const ear = by(shapes, "nearEar").pts;
    const a = HOUND.lunge.anchors.nearEar;
    // The ear's tip (its middle point) is behind its base, and lower than it is long.
    const tip: [number, number] = [ear[2] as number, ear[3] as number];
    expect(tip[0]).toBeLessThan((a?.x ?? 0) - 15);
    expect(Math.abs(tip[1] - (a?.y ?? 0))).toBeLessThan(Math.abs(tip[0] - (a?.x ?? 0)));
  });

  it("rears with its hind legs planted, the spine tipped back 50 degrees, both arms over the head", () => {
    const spine = (p: BrutePose): number => {
      const t = by(BRUTE[p].shapes, "torso").pts;
      // The hips (the torso's first point) to the shoulders (its highest point).
      let hi = 0;
      for (let i = 0; i < t.length; i += 2)
        if ((t[i + 1] as number) < (t[hi + 1] as number)) hi = i;
      return Math.atan2(
        (t[1] as number) - (t[hi + 1] as number),
        (t[hi] as number) - (t[0] as number),
      );
    };
    const back = ((spine("rear") - spine("stand")) * 180) / Math.PI;
    expect(back).toBeGreaterThanOrEqual(50);
    const s = BRUTE.rear.shapes;
    for (const n of ["farHind", "nearHind"])
      expect(Math.max(...by(s, n).pts.filter((_, i) => i % 2 === 1)), n).toBeGreaterThanOrEqual(0);
    const headTop = Math.min(...by(s, "head").pts.filter((_, i) => i % 2 === 1));
    for (const n of ["farFore", "nearFore"])
      expect(Math.min(...by(s, n).pts.filter((_, i) => i % 2 === 1)), n).toBeLessThan(headTop - 20);
  });

  it("keeps paper between the rear's arms and between each arm and the head at landing size", () => {
    const s = BRUTE.rear.shapes;
    // 6 px at 59 px tall: 2 px of paper between two 2 px contours.
    const need = 6 / (BRUTE_PX / BRUTE_TALL);
    const arms = { near: ["nearUpper", "nearFore"], far: ["farUpper", "farFore"] };
    const head = ["head", "jaw"].map((n) => by(s, n).pts);
    for (const side of Object.values(arms))
      for (const n of side)
        for (const h of head) expect(apart(by(s, n).pts, h), `${n} to head`).toBeGreaterThan(need);
    expect(apart(by(s, "nearFore").pts, by(s, "farFore").pts)).toBeGreaterThan(need);
    expect(apart(by(s, "nearUpper").pts, by(s, "farUpper").pts)).toBeGreaterThan(need);
  });

  it("stands the brute on legs, its belly a fifth of its height off the ground", () => {
    for (const p of ["stand", "walkContact", "walkDown", "walkPassing", "walkUp"] as const) {
      const low = Math.max(...by(BRUTE[p].shapes, "torso").pts.filter((_, i) => i % 2 === 1));
      expect(-low, p).toBeGreaterThanOrEqual(BRUTE_TALL / 5);
    }
  });
});

describe("the kill's cuts", () => {
  const cases: [string, Pose][] = [
    ...HOUND_POSES.map((p): [string, Pose] => [`hound ${p}`, HOUND[p]]),
    ...BRUTE_POSES.map((p): [string, Pose] => [`brute ${p}`, BRUTE[p]]),
  ];
  it.each(cases)("%s: each cut starts on the back and crosses the body into pieces", (_n, pose) => {
    const t = by(pose.shapes, "torso").pts;
    const cuts = Object.entries(pose.anchors).filter(([k]) => k.startsWith("cut"));
    // Sample the torso and give each point the piece it falls in: which side of each cut.
    const [x0, y0, x1, y1] = box(t);
    const pieces = new Map<string, number>();
    let total = 0;
    for (let y = y0; y <= y1; y += 2)
      for (let x = x0; x <= x1; x += 2) {
        if (!inside(t, x, y)) continue;
        total++;
        const key = cuts
          .map(([, a]) => {
            const ux = Math.cos(a?.turn ?? 0);
            const uy = Math.sin(a?.turn ?? 0);
            return (x - (a?.x ?? 0)) * uy - (y - (a?.y ?? 0)) * ux > 0 ? 1 : 0;
          })
          .join("");
        pieces.set(key, (pieces.get(key) ?? 0) + 1);
      }
    const big = [...pieces.values()].filter((v) => v / total >= 0.1);
    expect(big.length).toBe(cuts.length + 1);
    for (const [k, a] of cuts) {
      // On the contour: within 6 units of the torso's edge.
      expect(gapTo(t, a?.x ?? 0, a?.y ?? 0), k).toBeLessThan(6);
    }
  });
});

describe("the ring's bridge", () => {
  type Case = [string, Shape[], number, number];
  const cases: Case[] = [];
  for (const p of HOUND_POSES)
    for (let b = 0; b < 3; b++) {
      cases.push([`hound ${p}, build ${b}`, houndShapes(p, b), HOUND_PX, HOUND_TALL]);
      const leader = houndShapes(p, b, { leader: true });
      cases.push([`hound leader ${p}, build ${b}`, leader, HOUND_PX * LEADER, HOUND_TALL]);
      const elite = houndShapes(p, b, { elite: true });
      cases.push([`hound elite ${p}, build ${b}`, elite, HOUND_ELITE_PX, HOUND_TALL]);
    }
  for (const p of BRUTE_POSES) {
    cases.push([`brute ${p}`, bruteShapes(p), BRUTE_PX, BRUTE_TALL]);
    cases.push([`brute elite ${p}`, bruteShapes(p, { elite: true }), BRUTE_ELITE_PX, BRUTE_TALL]);
    // And at the sheet's full size, where a patch shows on the paper too.
    cases.push([`brute ${p} at full size`, bruteShapes(p), BRUTE_TALL, BRUTE_TALL]);
  }

  // The ring lays paper over a bridge (docs/art.md, 6), so a bridge in open ground shows as a
  // pale patch on any wash. Outside the body's own shapes it may only fill a gap under 6 px: no
  // point of it there is more than 3 px from the body.
  it.each(cases)("%s: the bridge fills no gap 6 px or wider", (_n, shapes, px, tall) => {
    expect(bridgeSpill(shapes, px / tall)).toBeLessThanOrEqual(3);
  });
});

describe("thickness at landing size", () => {
  type Case = [string, Shape[], number, number];
  const cases: Case[] = [];
  for (const p of HOUND_POSES)
    for (let b = 0; b < 3; b++)
      cases.push([`hound ${p}, build ${b}`, houndShapes(p, b), HOUND_PX, HOUND_TALL]);
  for (const p of HOUND_POSES)
    for (let b = 0; b < 3; b++) {
      cases.push([
        `hound leader ${p}, build ${b}`,
        houndShapes(p, b, { leader: true }),
        HOUND_PX * LEADER,
        HOUND_TALL,
      ]);
      cases.push([
        `hound elite ${p}, build ${b}`,
        houndShapes(p, b, { elite: true }),
        HOUND_ELITE_PX,
        HOUND_TALL,
      ]);
    }
  // The brute's elite stands 80 px tall on a landing, over the 60 px the rule is for, and takes
  // some of the pen's pressure on its lines there (docs/art.md, 2).
  for (const p of BRUTE_POSES) cases.push([`brute ${p}`, bruteShapes(p), BRUTE_PX, BRUTE_TALL]);
  for (const p of MITE_POSES)
    for (let b = 0; b < 3; b++)
      cases.push([`mite ${p}, build ${b}`, miteShapes(p as "walkA", b), MITE_PX, MITE_LONG]);

  it("covers every pose, build, leader and elite under 60 px", () => {
    expect(BRUTE_ELITE_PX).toBeGreaterThan(60);
    expect(HOUND_ELITE_PX).toBeLessThanOrEqual(60);
    expect(cases.length).toBe(10 * 3 + 10 * 3 * 2 + 10 + 2 * 3);
  });

  it.each(cases)(
    "%s shows no colour under 2 px across, in the ink it is drawn in",
    (n, shapes, px, tall) => {
      // Lying is drawn at rest and head up alert (docs/art.md, 6); every other pose awake.
      const wake = n.includes("lying") ? 0 : n.includes("headUp") ? 1 : 2;
      const look = { palette: MONSTER_PALETTE, wake };
      expect(thinParts(laid(shapes, px, tall, look), corners(shapes, px, tall), 2)).toEqual([]);
    },
  );

  it("finds nothing thin in the heap of nine's outline", () => {
    // The heap shares one outline (docs/art.md, 6), so inside it a body in front leaves slivers
    // of the one behind; what has to hold at 2 px is the shape it makes, in black.
    const bodies = heapBodies(0, 0, MITE_PX);
    const sharp = bodies.flatMap((b) =>
      corners(b.shapes, b.k, 1).map((v, i) => (i % 2 === 0 ? b.x + v * b.face : b.y + v)),
    );
    const thin = thinParts(
      laidBodies(bodies, MITE_PX, { palette: MONSTER_PALETTE, black: true }),
      sharp,
      2,
    );
    expect(thin).toEqual([]);
  });
});

// ---------------------------------------------------------------- measures

function mean(v: readonly number[]): number {
  return v.reduce((a, b) => a + b, 0) / v.length;
}

function mid(pts: readonly number[]): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 0; i < pts.length; i += 2) {
    x += pts[i] as number;
    y += pts[i + 1] as number;
  }
  return [x / (pts.length / 2), y / (pts.length / 2)];
}

function inside(pts: readonly number[], x: number, y: number): boolean {
  let hit = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2] as number;
    const yi = pts[i * 2 + 1] as number;
    const xj = pts[j * 2] as number;
    const yj = pts[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** How far (x, y) is from the nearest edge of a closed polygon. */
function gapTo(pts: readonly number[], x: number, y: number): number {
  let best = Infinity;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = pts[i * 2] as number;
    const y0 = pts[i * 2 + 1] as number;
    const dx = (pts[j * 2] as number) - x0;
    const dy = (pts[j * 2 + 1] as number) - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  return best;
}

/** The least distance between two closed polygons that do not overlap; 0 where they do. */
function apart(a: readonly number[], b: readonly number[]): number {
  let best = Infinity;
  for (let i = 0; i < a.length; i += 2) {
    if (inside(b, a[i] as number, a[i + 1] as number)) return 0;
    best = Math.min(best, gapTo(b, a[i] as number, a[i + 1] as number));
  }
  for (let i = 0; i < b.length; i += 2) {
    if (inside(a, b[i] as number, b[i + 1] as number)) return 0;
    best = Math.min(best, gapTo(a, b[i] as number, b[i + 1] as number));
  }
  return best;
}

/**
 * How far a drawing's bridges reach past its own shapes, facing right, `k` px a unit: the most
 * any sample of a bridge outside the body's filled, spot and eye shapes is from the nearest of
 * them, in px. Only the bridges' box and 8 px round it are sampled, so a reach of 8 px or more
 * comes out as 8 px or more but not exactly.
 */
function bridgeSpill(shapes: readonly Shape[], k: number): number {
  const body: number[][] = [];
  const bridge: number[][] = [];
  for (const s of shapes) {
    if (s.face === -1) continue;
    const xy = s.pts.map((v) => v * k);
    if (s.role === "bridge") bridge.push(xy);
    else if (s.role === "fill" || s.role === "spot" || s.role === "eye") body.push(xy);
  }
  if (bridge.length === 0) return 0;
  // Fewer samples at the sheet's full size, where a pixel is a unit.
  const S = k >= 0.5 ? 2 : 8;
  const [x0, y0, x1, y1] = box(bridge.flat());
  const ox = Math.floor(x0) - 8;
  const oy = Math.floor(y0) - 8;
  const W = (Math.ceil(x1) + 8 - ox) * S;
  const H = (Math.ceil(y1) + 8 - oy) * S;
  const fill = (polys: number[][]): Uint8Array => {
    const g = new Uint8Array(W * H);
    for (const xy of polys) {
      const [bx0, by0, bx1, by1] = box(xy);
      for (let j = Math.max(0, Math.floor((by0 - oy) * S)); j < Math.min(H, (by1 - oy) * S); j++)
        for (let i = Math.max(0, Math.floor((bx0 - ox) * S)); i < Math.min(W, (bx1 - ox) * S); i++)
          if (winding(xy, xy.length / 2, ox + (i + 0.5) / S, oy + (j + 0.5) / S) !== 0)
            g[j * W + i] = 1;
    }
    return g;
  };
  const inBody = fill(body);
  const inBridge = fill(bridge);
  const toBody = dist2(inBody, W, H, 1);
  let far = 0;
  for (let q = 0; q < W * H; q++)
    if (inBridge[q] && !inBody[q]) far = Math.max(far, toBody[q] as number);
  return Math.sqrt(far) / S;
}

export type { HoundPose };
