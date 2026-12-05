import { describe, expect, it } from "vitest";
import { Draw, INK, PAPER } from "./draw.ts";
import { checkKind, type Pose, type Shape, shape } from "./model.ts";
import {
  CHESTS,
  DEN_LAND,
  DENS,
  drawPine,
  drawPlace,
  drawRock,
  PILE_LAND,
  PILES,
  PINE_LAND,
  PINES,
  PLACE_PALETTE,
  PLACES,
  type PlaceKind,
  ROCK_INK,
  ROCK_LAND,
  ROCKS,
  SEAMS,
  SHRINES,
  spanOf,
  TREE_INK,
  tallOf,
  WRECKS,
  wideOf,
} from "./place-sheet.ts";
import { recorder } from "./recorder.ts";
import { corners, laid, overlap, silhouette, thinParts } from "./sheet-pixels.ts";

/** A citizen at landing size is 40 px tall. */
const CITIZEN_PX = 40;

const pines: Record<string, Pose> = Object.fromEntries(PINES.map((p, i) => [`pine${i}`, p]));

/** Every kind whose drawings are builds that must differ in outline, with its landing scale. */
const FAMILIES: [string, Readonly<Record<string, Pose>>, number][] = [
  ["den", DENS, DEN_LAND],
  ["pile", PILES, PILE_LAND],
  ["seam", SEAMS, PILE_LAND],
  ["shrine", SHRINES, PLACES.shrine.land],
  ["wreck", WRECKS, PLACES.wreck.land],
  ["pine", pines, PINE_LAND],
  ["rock", ROCKS, ROCK_LAND],
];

describe("the place sheets", () => {
  it("has the builds the brief lists", () => {
    expect(Object.keys(DENS)).toHaveLength(3);
    expect(Object.keys(PILES)).toHaveLength(5);
    expect(Object.keys(SEAMS)).toHaveLength(5);
    expect(Object.keys(SHRINES)).toHaveLength(3);
    expect(Object.keys(WRECKS)).toHaveLength(3);
    expect(Object.keys(CHESTS)).toEqual(["shut", "open"]);
    expect(PINES).toHaveLength(8);
    expect(Object.keys(ROCKS)).toHaveLength(5);
  });

  it.each([...FAMILIES.map(([n, b]) => [n, b] as const), ["chest", CHESTS] as const])(
    "gives every %s build the same shapes with the same point counts",
    (name, builds) => {
      expect(() => checkKind(name, builds)).not.toThrow();
      // And the check would catch a build with one point more.
      const [first, second] = Object.values(builds) as [Pose, Pose];
      const bad: Pose = {
        ...second,
        shapes: second.shapes.map((s, i) =>
          i === 1 ? { ...s, pts: [...s.pts, 0, 0], corners: [...s.corners, false] } : s,
        ),
      };
      expect(() => checkKind(name, { first, bad })).toThrow();
    },
  );
});

describe("builds differ in outline", () => {
  /**
   * Two silhouettes, each scaled to the same size, share at most this much. A copy of a build
   * changed only in size shares all of it, and a mirrored copy is checked against the mirror.
   */
  const MOST = 0.85;

  it.each(FAMILIES)("%s: no two builds alike, nor one the mirror of another", (_n, builds) => {
    const list = Object.entries(builds);
    const worst: string[] = [];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [an, a] = list[i] as [string, Pose];
        const [bn, b] = list[j] as [string, Pose];
        const sa = silhouette(a.shapes);
        const same = overlap(sa, silhouette(b.shapes));
        const mirrored = overlap(sa, silhouette(b.shapes, 64, true));
        if (Math.max(same, mirrored) >= MOST)
          worst.push(`${an}/${bn} ${same.toFixed(2)} ${mirrored.toFixed(2)}`);
      }
    expect(worst).toEqual([]);
  });

  it("counts a build made bigger or mirrored as the same outline", () => {
    const den = DENS.barrow as Pose;
    const scaled = den.shapes.map((s): Shape => ({ ...s, pts: s.pts.map((v) => v * 1.3) }));
    const mirrored = den.shapes.map(
      (s): Shape => ({ ...s, pts: s.pts.map((v, i) => (i % 2 ? v : -v)) }),
    );
    const sil = silhouette(den.shapes);
    expect(overlap(sil, silhouette(scaled))).toBeGreaterThan(0.97);
    expect(overlap(sil, silhouette(mirrored, 64, true))).toBeGreaterThan(0.97);
  });
});

describe("sizes on the landing", () => {
  it("draws each den 80 to 100 px wide and no taller than two thirds of that", () => {
    for (const p of Object.values(DENS)) {
      const w = wideOf(p.shapes) / DEN_LAND;
      expect(w).toBeGreaterThanOrEqual(80);
      expect(w).toBeLessThanOrEqual(100);
      expect(tallOf(p.shapes) / DEN_LAND).toBeLessThanOrEqual((w * 2) / 3);
    }
  });

  it("keeps a pile or a seam no taller than a citizen, no wider than one and a half, wider than tall", () => {
    for (const p of [...Object.values(PILES), ...Object.values(SEAMS)]) {
      const w = wideOf(p.shapes) / PILE_LAND;
      const h = tallOf(p.shapes) / PILE_LAND;
      expect(h).toBeLessThanOrEqual(CITIZEN_PX);
      expect(w).toBeLessThanOrEqual(CITIZEN_PX * 1.5);
      expect(w).toBeGreaterThan(h);
    }
  });

  it("draws the pines 20 to 36 px tall, and both ends of that are used", () => {
    const px = PINES.map((p) => p.px);
    for (const p of PINES) expect(tallOf(p.shapes) / PINE_LAND).toBeCloseTo(p.px, 1);
    expect(Math.min(...px)).toBe(20);
    expect(Math.max(...px)).toBe(36);
  });

  it("draws a pine as tall as it is asked, whatever its build", () => {
    for (let b = 0; b < 8; b++)
      for (const px of [20, 28, 36]) {
        const s = recorder();
        drawPine(new Draw(s), b, 500, 500, px);
        let top = Infinity;
        for (const c of s.calls) {
          const xy = (c.split(" ")[3] ?? "").split(",").map(Number);
          for (let i = 1; i < xy.length; i += 2) top = Math.min(top, xy[i] as number);
        }
        // The top point, and the 2 px contour grown round its sharp corner.
        expect(500 - top).toBeGreaterThan(px);
        expect(500 - top).toBeLessThan(px + 4);
      }
  });
});

describe("pines", () => {
  it("has three tiers at most, and every notch 3 px deep or more at its pine's height", () => {
    const shallow: string[] = [];
    PINES.forEach((p, b) => {
      expect(p.tiers).toBeLessThanOrEqual(3);
      // Two notches a side, but none on a bare side.
      expect([2, 4]).toContain(p.cuts.length);
      const k = p.px / tallOf(p.shapes);
      for (const c of p.cuts) if (c * k < 3) shallow.push(`pine ${b}: ${(c * k).toFixed(1)} px`);
    });
    expect(shallow).toEqual([]);
  });

  it("puts each notch at a sharp corner of the crown, turning in", () => {
    for (const p of PINES) {
      const crown = p.shapes.find((s) => s.name === "crown") as Shape;
      const n = crown.pts.length / 2;
      let area = 0;
      for (let i = 0; i < n; i++)
        area +=
          (crown.pts[i * 2] as number) * (crown.pts[((i + 1) % n) * 2 + 1] as number) -
          (crown.pts[((i + 1) % n) * 2] as number) * (crown.pts[i * 2 + 1] as number);
      let inward = 0;
      for (let i = 0; i < n; i++) {
        if (!crown.corners[i]) continue;
        const a = (i + n - 1) % n;
        const c = (i + 1) % n;
        const [px, py] = [crown.pts[a * 2] as number, crown.pts[a * 2 + 1] as number];
        const [x, y] = [crown.pts[i * 2] as number, crown.pts[i * 2 + 1] as number];
        const [qx, qy] = [crown.pts[c * 2] as number, crown.pts[c * 2 + 1] as number];
        const cross = ((x - px) * (qy - y) - (y - py) * (qx - x)) * Math.sign(area);
        if (cross < -1) inward++;
      }
      // The notches, and the two corners of the bottom tier's underside; a bare side adds a few
      // corners where its straight edge meets the top and the underside.
      expect(inward).toBeGreaterThanOrEqual(p.cuts.length + 2);
    }
  });

  it("leans two of them, and gives one a bare side where its trunk shows", () => {
    const lean = PINES.map((p) => {
      const trunk = p.shapes.find((s) => s.name === "trunk") as Shape;
      const crown = p.shapes.find((s) => s.name === "crown") as Shape;
      const top = crown.pts.reduce(
        (m, v, i) => (i % 2 && v < (crown.pts[m + 1] as number) ? i - 1 : m),
        0,
      );
      const foot = ((trunk.pts[0] as number) + (trunk.pts[2] as number)) / 2;
      return ((crown.pts[top] as number) - foot) / tallOf(p.shapes);
    });
    expect(lean.filter((v) => Math.abs(v) > 0.1)).toHaveLength(2);
    expect(lean.some((v) => v > 0.1) && lean.some((v) => v < -0.1)).toBe(true);
    // A bare pine's trunk stands up past most of its crown.
    const bare = PINES.filter((p) => {
      const trunk = p.shapes.find((s) => s.name === "trunk") as Shape;
      const top = Math.min(...trunk.pts.filter((_, i) => i % 2 === 1));
      return top < -0.8 * tallOf(p.shapes);
    });
    expect(bare).toHaveLength(1);
  });
});

/** Every drawing at landing size, with its name, its shapes, how tall it is drawn and its ink. */
function landingCases(): [string, readonly Shape[], number, number, number][] {
  const out: [string, readonly Shape[], number, number, number][] = [];
  for (const [kind, { builds, land }] of Object.entries(PLACES) as [
    PlaceKind,
    { builds: Readonly<Record<string, Pose>>; land: number },
  ][])
    for (const [name, p] of Object.entries(builds)) {
      const tall = tallOf(p.shapes);
      out.push([`${kind} ${name}`, p.shapes, tall / land, tall, 1]);
    }
  PINES.forEach((p, b) => {
    const tall = tallOf(p.shapes);
    out.push([`pine ${b} at ${p.px} px`, p.shapes, p.px, tall, TREE_INK]);
    if (p.px !== 20) out.push([`pine ${b} at 20 px`, p.shapes, 20, tall, TREE_INK]);
    if (p.px !== 36) out.push([`pine ${b} at 36 px`, p.shapes, 36, tall, TREE_INK]);
  });
  for (const [name, p] of Object.entries(ROCKS)) {
    const tall = tallOf(p.shapes);
    out.push([`rock ${name}`, p.shapes, tall / ROCK_LAND, tall, ROCK_INK]);
  }
  return out;
}

describe("thickness at landing size", () => {
  const cases = landingCases();

  it("draws everything under 60 px tall there, so the 2 px rule holds for all of it", () => {
    for (const [name, , px] of cases) expect(px, name).toBeLessThan(60);
  });

  it.each(cases)("%s shows no colour under 2 px across", (_n, shapes, px, tall, line) => {
    const l = laid(shapes, px, tall, { palette: PLACE_PALETTE, line });
    expect(thinParts(l, corners(shapes, px, tall), 2)).toEqual([]);
  });

  it("finds a part 1.5 px wide on a sheet drawn at landing size", () => {
    const k = DEN_LAND;
    const box = (w: number): Shape[] => [
      shape("post", "fill", "stone", `0 0!, ${w * k} 0!, ${w * k} ${-10 * k}!, 0 ${-10 * k}!`),
    ];
    const thin = (w: number): string[] =>
      thinParts(laid(box(w), 10, 10 * k, { palette: PLACE_PALETTE }), [], 2);
    expect(thin(1.5)).not.toEqual([]);
    expect(thin(3)).toEqual([]);
  });
});

describe("light and shadow", () => {
  const all: [string, Pose][] = [
    ...(
      Object.entries(PLACES) as [PlaceKind, { builds: Readonly<Record<string, Pose>> }][]
    ).flatMap(([kind, { builds }]) =>
      Object.entries(builds).map(([n, p]): [string, Pose] => [`${kind} ${n}`, p]),
    ),
    ...PINES.map((p, i): [string, Pose] => [`pine ${i}`, p]),
    ...Object.entries(ROCKS).map(([n, p]): [string, Pose] => [`rock ${n}`, p]),
  ];
  const mean = (pts: readonly number[], o: number): number => {
    let s = 0;
    for (let i = o; i < pts.length; i += 2) s += pts[i] as number;
    return s / (pts.length / 2);
  };

  it.each(all)("%s has one hard-edged shadow at its foot, falling to the lower right", (_n, p) => {
    const shadows = p.shapes.filter((s) => s.role === "shadow");
    expect(shadows).toHaveLength(1);
    const sh = shadows[0] as Shape;
    const [x0, x1] = spanOf(p.shapes);
    expect(Math.max(...sh.pts.filter((_, i) => i % 2 === 1))).toBeGreaterThan(0);
    expect(mean(sh.pts, 0)).toBeGreaterThan((x0 + x1) / 2);
    // No wider than the body.
    const sx = sh.pts.filter((_, i) => i % 2 === 0);
    expect(Math.max(...sx) - Math.min(...sx)).toBeLessThanOrEqual((x1 - x0) * 1.3);
  });

  it.each(all)("%s has its shade on the lower right of what it shades", (_n, p) => {
    const isShade = (s: Shape): boolean => /^(shade\d?|riseShade)$/.test(s.name);
    let checked = 0;
    p.shapes.forEach((s, i) => {
      if (!isShade(s)) return;
      // What it lies on: the last filled shape before it that is not a shade.
      const under = p.shapes
        .slice(0, i)
        .reverse()
        .find((o) => o.role === "fill" && !isShade(o)) as Shape;
      expect(mean(s.pts, 0), s.name).toBeGreaterThan(mean(under.pts, 0));
      // A pine's three shades each lie on their own tier, so only a single shade is held to the
      // lower half of what it lies on.
      if (!/\d$/.test(s.name)) expect(mean(s.pts, 1), s.name).toBeGreaterThan(mean(under.pts, 1));
      checked++;
    });
    expect(checked).toBeGreaterThan(0);
  });

  it("keeps every colour on the ground under 35% saturation", () => {
    const sat = (rgb: number): number => {
      const c = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255].map((v) => v / 255);
      const hi = Math.max(...c);
      const lo = Math.min(...c);
      const l = (hi + lo) / 2;
      return hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l - 1));
    };
    // The den's eyes are left in paper, and ink and shadow are not washes.
    for (const [slot, rgb] of Object.entries(PLACE_PALETTE))
      if (slot !== "eyes" && slot !== "ink" && slot !== "shadow")
        expect(sat(rgb), slot).toBeLessThan(0.35);
    expect(PLACE_PALETTE.eyes).toBe(PAPER);
  });
});

describe("drawing", () => {
  const colours = (fn: (d: Draw) => void): Set<string> => {
    const s = recorder();
    fn(new Draw(s));
    return new Set(s.calls.map((c) => c.split(" ")[1] as string));
  };

  it("lays places at full ink, trees and rocks with the ground, and all of it in ink for black", () => {
    const ink = INK.toString(16);
    expect(colours((d) => drawPlace(d, "den", "barrow", 300, 300)).has(ink)).toBe(true);
    // A den's mouth is spot black whatever the line's strength.
    expect(
      colours((d) => drawPlace(d, "den", "barrow", 300, 300, 1, { line: 0.45 })).has(ink),
    ).toBe(true);
    expect(colours((d) => drawPine(d, 3, 300, 300, 30)).has(ink)).toBe(false);
    expect(colours((d) => drawRock(d, 1, 300, 300)).has(ink)).toBe(false);
    for (const fn of [
      (d: Draw) => drawPlace(d, "wreck", "leg", 300, 300, 1, { black: true }),
      (d: Draw) => drawPine(d, 4, 300, 300, 30, { black: true }),
      (d: Draw) => drawRock(d, 2, 300, 300, 1, { black: true }),
    ])
      expect(colours(fn)).toEqual(new Set([ink]));
  });

  it("draws a held place the same every frame under 60 px", () => {
    const one = recorder();
    drawPlace(new Draw(one), "pile", "c", 200, 300, 1, { id: 1 });
    const two = recorder();
    drawPlace(new Draw(two), "pile", "c", 200, 300, 1, { id: 9 });
    expect(one.calls.length).toBeGreaterThan(10);
    expect(two.calls).toEqual(one.calls);
  });
});
