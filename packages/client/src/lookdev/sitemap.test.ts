// The sim's generated landings as the renderer's map: every place the sim
// puts on a landing is drawn where it is, and the drawing keeps to the tiles.
import { isWalkable, type landingFor as LandingFor, landingFor, TERRAINS } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { BIOMES } from "../../../sim/src/landing.ts";
import { Draw, PAPER } from "./draw.ts";
import { mix } from "./geom.ts";
import { drawGround, viewOf } from "./land.ts";
import { drawRidgeInk, type RidgeInk } from "./ridge.ts";
import { citizenAt, type SimLanding, siteLanding } from "./sitemap.ts";
import { FRAME, inside } from "./stage.ts";
import type { Surface } from "./surface.ts";
import { TIMBER } from "./topcity.ts";
import { VALE_COLOURS } from "./vale.ts";

const SMALL_MEADOW = landingFor(1, { seed: 1, size: "small", biome: "meadow", level: 1 });
const LANDINGS: SimLanding[] = [SMALL_MEADOW];
const sizes: [1 | 2, Parameters<typeof LandingFor>[1]["size"]][] = [
  [1, "small"],
  [1, "medium"],
  [1, "large"],
  [2, "small"],
  [2, "medium"],
  [2, "large"],
];
for (const [city, size] of sizes)
  for (const [k, biome] of BIOMES.entries())
    for (const seed of [11, 4242])
      LANDINGS.push(landingFor(city, { seed: seed + k, size, biome, level: 1 + k * 7 }));

const terrainOf = (sim: SimLanding, x: number, y: number): string =>
  TERRAINS[sim.tiles[Math.floor(y) * sim.width + Math.floor(x)] as number] as string;

function recordingSurface(overrides: Partial<Surface>): Surface {
  return {
    kind: "canvas",
    vertices: 0,
    begin() {},
    anchor() {},
    poly() {},
    strip() {},
    brush() {},
    hatch() {},
    text() {},
    layer(_name, _key, paint) {
      paint();
    },
    keep(_name, _key, paint) {
      paint();
    },
    paper() {},
    end() {},
    finish() {},
    ...overrides,
  };
}

/** Record the fill polygons the pen actually sends to the viewer's surface. */
function groundFills(sim: SimLanding): Map<number, number[][]> {
  const fills = new Map<number, number[][]>();
  const surface = recordingSurface({
    poly(xy, n, rgb, alpha) {
      if (alpha !== 1) return;
      const polys = fills.get(rgb) ?? [];
      polys.push(Array.from(xy).slice(0, n * 2));
      fills.set(rgb, polys);
    },
  });
  const L = siteLanding(sim);
  drawGround(new Draw(surface), L, viewOf(L));
  return fills;
}

describe("a landing drawn from the sim's", () => {
  it("lays the same broken runs of ridge flicks each time the landing is built", () => {
    const land = siteLanding(SMALL_MEADOW);
    const strips = (landing: typeof land): number[][] => {
      const drawn: number[][] = [];
      const surface = recordingSurface({
        strip(xy, n, _rgb, alpha, wash) {
          if (!wash && alpha === 0.45) drawn.push(Array.from(xy).slice(0, n * 4));
        },
      });
      drawGround(new Draw(surface), landing, viewOf(landing));
      return drawn;
    };
    expect(land.ridges.length).toBeGreaterThan(0);
    expect(land.masses.some(({ kind }) => kind === "crag")).toBe(false);
    const drawn = strips(land);
    const ridgeStrokes = land.ridges.reduce(
      (count, ridge) => count + 1 + ridge.runs.reduce((flicks, run) => flicks + run.length, 0),
      0,
    );
    expect(drawn.length - strips({ ...land, ridges: [] }).length).toBe(ridgeStrokes);
    expect(strips(siteLanding({ ...SMALL_MEADOW }))).toEqual(drawn);

    const spacings = new Set<number>();
    let gaps = 0;
    for (const { runs } of land.ridges) {
      let end: number | undefined;
      for (const run of runs) {
        expect(run.length).toBeGreaterThanOrEqual(5);
        expect(run.length).toBeLessThanOrEqual(12);
        const start = run[0]?.distance as number;
        if (end !== undefined) {
          expect(start - end).toBeGreaterThanOrEqual(1);
          expect(start - end).toBeLessThanOrEqual(3);
          gaps++;
        }
        end = start;
        for (const [i, { distance, stroke }] of run.entries()) {
          const [x, y, , , tipX, tipY] = stroke;
          const length = Math.hypot(tipX - x, tipY - y);
          expect(length).toBeGreaterThanOrEqual(1);
          expect(length).toBeLessThanOrEqual(1.5);
          if (i > 0) {
            const spacing = (distance - end) * land.T;
            expect(spacing).toBeGreaterThanOrEqual(3);
            expect(spacing).toBeLessThanOrEqual(7);
            spacings.add(Math.round(spacing));
          }
          end = distance;
        }
      }
    }
    expect(gaps).toBeGreaterThan(0);
    expect(spacings.size).toBeGreaterThan(1);
  });

  it("draws the revealed crest and flicks without inking ahead of the reveal", () => {
    const ridge: RidgeInk = {
      crest: [0, 0, 8, 0, 20, 0],
      runs: [
        [
          { distance: 3, stroke: [3, 0, 3, 1, 3, 2] },
          { distance: 9, stroke: [9, 0, 10, 1, 11, 2] },
          { distance: 12, stroke: [12, 0, 12, 1, 12, 2] },
        ],
      ],
      seed: 1,
    };
    const strips: { xy: number[]; alpha: number }[] = [];
    const d = new Draw(
      recordingSurface({
        strip(xy, n, _rgb, alpha) {
          strips.push({ xy: Array.from(xy).slice(0, n * 4), alpha });
        },
      }),
    );
    d.move(20, 30).scale(20);
    const ink = (x: number): number => Math.max(0, Math.min(1, (10 - x) / 4));
    drawRidgeInk(d, ridge, { ink, flood: () => 0 }, 1);
    expect(
      strips.some(({ alpha, xy }) => alpha === 0.45 && xy.some((x, i) => i % 2 === 0 && x < 60)),
    ).toBe(true);
    expect(strips.some(({ xy }) => xy.some((y, i) => i % 2 === 1 && y > 60))).toBe(true);
    expect(strips.some(({ alpha }) => alpha > 0 && alpha < 0.45)).toBe(true);
    for (const { xy, alpha } of strips) {
      for (let i = 0; i < xy.length; i += 2) {
        const visible = ink(((xy[i] as number) - 20) / 20);
        expect(visible).toBeGreaterThan(0);
        expect(alpha).toBeLessThanOrEqual(0.45 * visible + 1e-9);
      }
    }
  });

  it("has a pocket on the tile of every den, cache, scrap pile and seam, and the dens' letters and levels", () => {
    for (const sim of LANDINGS) {
      const L = siteLanding(sim);
      const near = (kind: string, x: number, y: number) =>
        L.pockets.filter((p) => p.kind === kind && Math.floor(p.x) === x && Math.floor(p.y) === y);
      for (const d of sim.dens) {
        const [p] = near("den", d.x, d.y);
        expect(p?.letter).toBe(d.letter);
        expect(p?.level).toBe(d.level);
      }
      for (const c of sim.caches) expect(near("chest", c.x, c.y)).toHaveLength(1);
      for (const s of sim.seams) expect(near("seam", s.x, s.y)).toHaveLength(1);
      for (const s of sim.piles) expect(near("scrap", s.x, s.y)).toHaveLength(1);
      const places = sim.dens.length + sim.caches.length + sim.seams.length + sim.piles.length;
      expect(L.pockets).toHaveLength(places);
      // Shrines are standing stones and wrecks a fallen leg, on their tiles.
      for (const s of sim.shrines)
        expect(
          L.things.some(
            ([x, y, kind]) => kind === 8 && Math.floor(x) === s.x && Math.floor(y) === s.y,
          ),
        ).toBe(true);
      for (const w of sim.wrecks)
        expect(
          L.things.some(
            ([x, y, kind]) => kind === 11 && Math.floor(x) === w.x && Math.floor(y) === w.y,
          ),
        ).toBe(true);
    }
  });

  it("holds the whole map inside the rule, with the landing's size and level range", () => {
    for (const sim of LANDINGS) {
      const L = siteLanding(sim);
      expect(L.ox).toBeGreaterThanOrEqual(FRAME.x0 - 1e-9);
      expect(L.oy).toBeGreaterThanOrEqual(FRAME.y0 - 1e-9);
      expect(L.ox + L.cols * L.T).toBeLessThanOrEqual(FRAME.x1 + 1e-9);
      expect(L.oy + L.rows * L.T).toBeLessThanOrEqual(FRAME.y1 + 1e-9);
      // It fills the frame one way or the other.
      expect(
        Math.max(L.cols * L.T - (FRAME.x1 - FRAME.x0), L.rows * L.T - (FRAME.y1 - FRAME.y0)),
      ).toBeCloseTo(0, 6);
      expect(L.size.toLowerCase()).toBe(sim.size);
      const levels = sim.districts.map((d) => d.level);
      expect(L.levels).toEqual([Math.min(...levels), Math.max(...levels)]);
      expect(L.city).toEqual({
        x: sim.city.x + sim.city.width / 2,
        y: sim.city.y + sim.city.height / 2,
      });
      expect(L.sizes.citizen).toBeCloseTo(citizenAt(L.T), 9);
    }
  });

  it("lays woods and crags along the sim's walls", () => {
    for (const sim of LANDINGS) {
      const L = siteLanding(sim);
      const wall = (x: number, y: number): boolean =>
        ["tree", "dark_tree", "rock"].includes(terrainOf(sim, x, y));
      const nearWall = (x: number, y: number): boolean => {
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const tx = Math.floor(x) + dx;
            const ty = Math.floor(y) + dy;
            if (tx >= 0 && ty >= 0 && tx < sim.width && ty < sim.height && wall(tx, ty))
              return true;
          }
        return false;
      };
      expect(L.masses.length).toBeGreaterThan(0);
      for (const m of L.masses) {
        const mid = Math.floor(m.base.length / 4) * 2;
        expect(nearWall(m.base[mid] as number, (m.base[mid + 1] as number) - 0.5)).toBe(true);
      }
    }
  });

  it("covers water and real crossings with the wash and leaves dry tiles outside it", () => {
    for (const sim of LANDINGS) {
      const { water } = siteLanding(sim);
      const passages = sim.passages.filter(({ kind }) => kind === "ford" || kind === "bridge");
      const gates = new Set(
        passages.flatMap(({ tiles }) => tiles.map(({ x, y }) => y * sim.width + x)),
      );
      const wet = (x: number, y: number): boolean =>
        water.bodies.reduce(
          (covered, { bank }) => (inside(bank, x, y) ? !covered : covered),
          false,
        );
      const mismatch: [number, string][] = [];
      for (const [i, terrain] of sim.tiles.entries()) {
        const expected = TERRAINS[terrain] === "water" || gates.has(i);
        if (wet((i % sim.width) + 0.5, Math.floor(i / sim.width) + 0.5) !== expected)
          mismatch.push([i, TERRAINS[terrain] as string]);
      }
      expect(mismatch, `${sim.size} ${sim.biome} ${sim.seed}`).toEqual([]);
      expect(water.crossings.map(({ kind }) => kind)).toEqual(passages.map(({ kind }) => kind));
      for (const [i, { span, kind }] of water.crossings.entries()) {
        const { tiles } = passages[i] as (typeof passages)[number];
        const [x0, y0, x1, y1] = span;
        const dx = Math.sign(x1 - x0);
        const dy = Math.sign(y1 - y0);
        expect(wet(x0 - dx / 2, y0 - dy / 2)).toBe(false);
        expect(wet(x1 + dx / 2, y1 + dy / 2)).toBe(false);
        expect(
          tiles.some(({ x, y }) => x === Math.floor(x0 + dx / 2) && y === Math.floor(y0 + dy / 2)),
        ).toBe(true);
        expect(water.shallows.some((bank) => inside(bank, (x0 + x1) / 2, (y0 + y1) / 2))).toBe(
          kind === "ford",
        );
      }
    }
  });

  it.each([
    ["bridge", mix(TIMBER, PAPER, 0.48)],
    ["ford", mix(PAPER, VALE_COLOURS.WATER, 0.325)],
  ] as const)("draws the %s fill over every walkable passage tile centre", (kind, colour) => {
    expect(SMALL_MEADOW.passages.some((pass) => pass.kind === kind)).toBe(true);
    for (const sim of LANDINGS) {
      const L = siteLanding(sim);
      const polygons = groundFills(sim).get(colour) ?? [];
      const expected = new Set(
        sim.passages
          .filter((pass) => pass.kind === kind)
          .flatMap(({ tiles }) =>
            tiles.filter(({ x, y }) => isWalkable(sim, x, y)).map(({ x, y }) => y * sim.width + x),
          ),
      );
      const covered = new Set<number>();
      for (let i = 0; i < sim.tiles.length; i++) {
        const x = L.ox + ((i % sim.width) + 0.5) * L.T;
        const y = L.oy + (Math.floor(i / sim.width) + 0.5) * L.T;
        if (polygons.some((poly) => inside(poly, x, y))) covered.add(i);
      }
      expect(covered, `${sim.citySize} ${sim.size} ${sim.biome} ${sim.seed}`).toEqual(expected);
    }
  });

  it("is made once for each landing the sim makes", () => {
    const [first, second] = LANDINGS as [SimLanding, SimLanding];
    expect(siteLanding(first)).toBe(siteLanding(first));
    expect(siteLanding(first)).not.toBe(siteLanding(second));
  });

  it("keeps grass out of groups that would fill a quiet 100 px square", () => {
    for (const sim of LANDINGS) {
      const map = siteLanding(sim);
      for (const [i, c] of map.clumps.entries()) {
        expect(c.ink).toBeGreaterThanOrEqual(0.25);
        expect(c.ink).toBeLessThanOrEqual(0.35);
        const neighbours = map.clumps
          .slice(i + 1)
          .some(({ x, y }) => Math.max(Math.abs(x - c.x), Math.abs(y - c.y)) * map.T < 100);
        expect(neighbours).toBe(false);
      }
    }
  });
});
