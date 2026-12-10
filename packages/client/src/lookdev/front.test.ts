// The live landing's black (front.ts): the ground it is drawn over on a tick
// is the ground the sim's front holds then, its edge goes round the black
// with the black on its right, and the city's own ground stays clear.
import { createCity, frontOf, landingFor, MARCH, MARCH_TICKS, NEVER, SIGHTING } from "@idlin/sim";
import { describe, expect, it, vi } from "vitest";
import { Draw, INK } from "./draw.ts";
import { frontLayer, heldOf, PAD, type Shown, shownOf } from "./front.ts";
import { drawPress, pressChance } from "./front-press.ts";
import { lanternEdge } from "./model.ts";
import { recorder } from "./recorder.ts";
import { citizenAt, siteLanding } from "./sitemap.ts";

/** A grid of `w` by `h` tiles, black from tick 0 on the tiles `black` says and never elsewhere. */
function grid(w: number, h: number, black: (x: number, y: number) => boolean): Shown {
  const at = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) at[y * w + x] = black(x, y) ? 0 : Number.POSITIVE_INFINITY;
  return { width: w, height: h, at };
}

/** Whether the black of `held` holds the padded grid's tile under a point in the map's tiles. */
const blackUnder = (held: ReturnType<typeof heldOf>, w: number, x: number, y: number): boolean =>
  held.black[(Math.floor(y) + PAD) * w + Math.floor(x) + PAD] === 1;

/** A straight south bank with clear ground around it, viewed at the given zoom. */
function pressGeometry(T: number, size: number): { fills: number[][]; bank: readonly number[] } {
  const edge = Array.from({ length: 31 }, (_, x) => [x, 0]).flat();
  edge.push(30, 20, 0, 20);
  const ox = 540;
  const oy = 300;
  const sx = (x: number): number => ox + x * T;
  const sy = (y: number): number => oy + y * T;
  const depthAt = (x: number, y: number): number => {
    const depth = Math.min(x, 30 - x, y, 20 - y);
    return depth > 0 ? Math.floor(depth) + 0.55 : 0;
  };
  const surface = recorder();
  let bank: readonly number[] = [];
  drawPress(
    new Draw(surface),
    { v: { T, ox, oy }, size, scale: T / 14.4, sx, sy },
    [edge],
    depthAt,
    sx(13),
    sy(-8),
    14.4,
    { x: 13, y: -8 },
    (_cuts, edges) => {
      bank = edges[0] as number[];
    },
  );
  const fills = surface.calls
    .filter((call) => call.startsWith(`poly ${INK.toString(16)} `))
    .map((call) =>
      (call.split(" ")[3] as string).split(",").map((v, i) => (+v - (i % 2 ? oy : ox)) / T),
    );
  return { fills, bank };
}

function liveBankInk(T: number): (tick: number) => number[][] {
  const { cycle } = createCity(1);
  if (!cycle) throw new Error("missing first cycle");
  const sim = landingFor(cycle.city, cycle.landing);
  const land = siteLanding(sim);
  const ox = 960 - land.city.x * T;
  const oy = 540 - land.city.y * T;
  const sx = (x: number): number => ox + x * T;
  const sy = (y: number): number => oy + y * T;
  const layer = frontLayer(
    sim,
    land,
    (t) => t,
    () => [],
    () => [sx(land.city.x), sy(land.city.y)],
  );
  return (tick) => {
    const surface = recorder();
    const draw = new Draw(surface);
    // The first outline is drawn after the ground fills and before any bodies.
    let groundCount: number | undefined;
    vi.spyOn(draw, "curve").mockImplementation(() => {
      groundCount ??= surface.calls.length;
    });
    layer.ground(draw, { v: { T, ox, oy }, size: citizenAt(T), scale: T / land.T, sx, sy }, tick);
    return surface.calls.slice(0, groundCount).flatMap((call) => {
      const [kind, color, alpha, xy] = call.split(" ");
      if (color !== INK.toString(16) || alpha !== "1" || !xy) return [];
      const points = xy.split(",").map((v, i) => (+v - (i % 2 ? oy : ox)) / T);
      if (kind === "poly") return [points];
      // Ground strips are rectangular runs of full cells, with two end stations.
      return [[...points.slice(0, 4), ...points.slice(6, 8), ...points.slice(4, 6)]];
    });
  };
}

function southSkyline(fills: readonly number[][], x: number, from: number): number {
  let top = Infinity;
  for (const fill of fills) {
    const crossings: number[] = [];
    for (let i = 0; i < fill.length; i += 2) {
      const j = (i + 2) % fill.length;
      const ax = fill[i] as number;
      const bx = fill[j] as number;
      if (ax > x === bx > x) continue;
      const ay = fill[i + 1] as number;
      const by = fill[j + 1] as number;
      crossings.push(ay + (by - ay) * ((x - ax) / (bx - ax)));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const y = crossings[i] as number;
      if (y >= from && (crossings[i + 1] as number) - y > 1e-6) top = Math.min(top, y);
    }
  }
  return top;
}

describe("the live south-bank ink", () => {
  it("keeps an unchanged stretch in place when the march admits a nearby hound", () => {
    const ink = liveBankInk(28.11);
    const before = ink(6256);
    const after = ink(6257);
    for (let i = 1; i < 10; i++) {
      const x = 59.5 + i / 10;
      const top = southSkyline(before, x, 62);
      expect(top).toBeLessThan(68);
      expect(southSkyline(after, x, 62), `x = ${x}`).toBeCloseTo(top, 3);
    }
  });

  it("clips the live ground fill behind the south-bank profiles", () => {
    const ink = liveBankInk(18)(5910);
    // The uncut bank lies at y = 79.92 and y = 78.08 at these two columns, south of the hull,
    // with hounds pressing it back by 1.51 and 1.66 tiles.
    for (const [x, lip, back] of [
      [61.875, 80.41, 82.01],
      [75.625, 78.57, 80.17],
    ] as const) {
      const top = southSkyline(ink, x, 59);
      expect(top, `x = ${x}`).toBeGreaterThan(lip);
      expect(top, `x = ${x}`).toBeLessThan(back);
    }
  });
});

describe("the black's edge", () => {
  it("keeps the press's whole body fills inside the straight south bank", () => {
    const { fills } = pressGeometry(14.4, 40);
    expect(fills.length).toBeGreaterThan(0);
    for (const fill of fills)
      for (let i = 0; i < fill.length; i += 2) {
        expect(fill[i]).toBeGreaterThanOrEqual(0);
        expect(fill[i]).toBeLessThanOrEqual(30);
        expect(fill[i + 1]).toBeGreaterThanOrEqual(0);
        expect(fill[i + 1]).toBeLessThanOrEqual(20);
      }
  });

  it("draws the same press bodies in landing coordinates as the camera closes", () => {
    // Each shape starts at the same point on its sheet, regardless of curve subdivision.
    const starts = (fills: number[][]): number[][] =>
      fills.map((fill) => fill.slice(0, 2).map((v) => Math.round(v * 10_000)));
    const wideView = pressGeometry(14.4, 40);
    const closeView = pressGeometry(20, 44);
    const wide = starts(wideView.fills);
    expect(wide.length).toBeGreaterThan(0);
    const close = starts(closeView.fills);
    expect(close.length).toBe(wide.length);
    expect(close.findIndex(([x, y], i) => x !== wide[i]?.[0] || y !== wide[i]?.[1])).toBe(-1);
    expect(closeView.bank).toEqual(wideView.bank);
  });

  it("dips behind the profiles of neighbouring animals on the south bank", () => {
    const { fills, bank } = pressGeometry(17, 40);
    const [start, end] = [2, 28];
    // Going down each column from open ground, record the first ink from
    // either the bank fill or one of the bodies in front of it.
    const skyline = Array.from({ length: (end - start) * 20 }, (_, i) => {
      const x = start + (i + 0.5) / 20;
      const tile = Math.floor(x);
      const y0 = bank[tile * 2 + 1] as number;
      const y1 = bank[tile * 2 + 3] as number;
      const ground = y0 + (y1 - y0) * (x - tile);
      let top = ground;
      for (const fill of fills)
        for (let k = 0; k < fill.length; k += 2) {
          const j = (k + 2) % fill.length;
          const ax = fill[k] as number;
          const bx = fill[j] as number;
          if (ax > x === bx > x) continue;
          const ay = fill[k + 1] as number;
          const by = fill[j + 1] as number;
          top = Math.min(top, ay + (by - ay) * ((x - ax) / (bx - ax)));
        }
      return { top, ground };
    });
    expect(skyline.every(({ top }) => top >= 0)).toBe(true);
    expect(
      skyline.some(({ top, ground }, i) => {
        const rises = (sample: (typeof skyline)[number]): boolean =>
          sample.top < Math.min(sample.ground, top) - 0.2;
        return (
          ground - top < 0.12 &&
          ground > 0.5 &&
          skyline.slice(Math.max(0, i - 30), i).some(rises) &&
          skyline.slice(i + 1, i + 31).some(rises)
        );
      }),
    ).toBe(true);
  });

  it("measures the bruise from held ground with a shorter path across a diagonal", () => {
    const held = heldOf(
      grid(9, 9, (x, y) => x === 4 && y === 4),
      0,
    );
    expect(held.clear[4 * 9 + 4]).toBe(0);
    expect(held.clear[4 * 9 + 5]).toBe(1);
    expect(held.clear[5 * 9 + 5]).toBeCloseTo(Math.SQRT2);
    expect(held.clear[6 * 9 + 4]).toBe(2);
  });

  it("packs more bodies at the edge than backs farther in", () => {
    const candidates = Array.from({ length: 100 }, (_, i) => i / 100);
    const count = (depth: number) => candidates.filter((r) => r < pressChance(depth)).length;
    expect(count(15)).toBeGreaterThan(count(60));
    expect(count(60)).toBeGreaterThan(count(110));
    expect(count(110)).toBeGreaterThan(count(160));
  });

  it("lights the contour toward the lantern from opposite banks and in either winding", () => {
    expect(lanternEdge(0, 10, 1, 1, 0)).toBe(true);
    expect(lanternEdge(0, 10, 1, -1, 0)).toBe(false);
    expect(lanternEdge(0, -10, 1, -1, 0)).toBe(true);
    expect(lanternEdge(0, -10, -1, 1, 0)).toBe(true);
    expect(lanternEdge(10, 0, 1, 0, -1)).toBe(true);
    expect(lanternEdge(10, 0, 1, 0, 1)).toBe(false);
  });

  it("goes round each black shape once, with the black on its right", () => {
    // A ring of black round the grid, and a 3 by 2 block in a clear middle.
    const w = 14;
    const h = 10;
    const shown = grid(
      w,
      h,
      (x, y) =>
        x === 0 || y === 0 || x === w - 1 || y === h - 1 || (x >= 5 && x < 8 && y >= 4 && y < 6),
    );
    const held = heldOf(shown, 0);
    // One edge inside the ring, one round the block.
    expect(held.edges).toHaveLength(2);
    for (const pts of held.edges) {
      const n = pts.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = pts[i * 2] as number;
        const ay = pts[i * 2 + 1] as number;
        const dx = (pts[j * 2] as number) - ax;
        const dy = (pts[j * 2 + 1] as number) - ay;
        const len = Math.hypot(dx, dy);
        expect(len).toBeGreaterThan(0);
        expect(len).toBeLessThan(1.5);
        // A step to the right of the middle of each piece is on the black, to the left off it.
        const mx = ax + dx / 2;
        const my = ay + dy / 2;
        const rx = -dy / len;
        const ry = dx / len;
        expect(blackUnder(held, w, mx + rx * 0.45, my + ry * 0.45)).toBe(true);
        expect(blackUnder(held, w, mx - rx * 0.45, my - ry * 0.45)).toBe(false);
      }
    }
    // A black tile next to a clear one is 1 deep, and a clear tile 0.
    expect(held.deep[5 * w + 6]).toBe(1);
    expect(held.deep[2 * w + 2]).toBe(0);
  });
});

describe("the black on a landing", () => {
  const sim = landingFor(1, { seed: 5, size: "small", biome: "meadow", level: 8 });
  const shown = shownOf(sim);
  const front = frontOf(sim, MARCH);
  const W = shown.width;
  it("is drawn over exactly the ground the front holds, and never over the strip or the yard", () => {
    for (const tick of [
      SIGHTING,
      SIGHTING + 450,
      MARCH,
      MARCH + 400,
      MARCH + MARCH_TICKS,
      99_999,
    ]) {
      const held = heldOf(shown, tick);
      let ground = 0;
      for (let y = 0; y < sim.height; y++)
        for (let x = 0; x < sim.width; x++) {
          const taken = front.taken[y * sim.width + x] as number;
          const drawn = held.black[(y + PAD) * W + x + PAD] === 1;
          if (taken !== NEVER) {
            expect(drawn, `(${x}, ${y}) at ${tick}`).toBe(taken <= tick);
            if (drawn) ground++;
          } else if (front.out[y * sim.width + x] === 0) expect(drawn).toBe(false);
        }
      expect(held.ground).toBeGreaterThanOrEqual(ground);
    }
  });

  it("holds the frame round the map from the sighting, and nothing before it", () => {
    expect(heldOf(shown, SIGHTING - 1).black.every((b) => b === 0)).toBe(true);
    const held = heldOf(shown, SIGHTING);
    expect(held.black[0]).toBe(1);
    expect(held.black[W * shown.height - 1]).toBe(1);
  });
});
