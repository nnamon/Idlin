// The sim's generated landings as the renderer's map: every place the sim
// puts on a landing is drawn where it is, and the drawing keeps to the tiles.
import { type landingFor as LandingFor, landingFor, TERRAINS } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { BIOMES } from "../../../sim/src/landing.ts";
import { citizenAt, type SimLanding, siteLanding } from "./sitemap.ts";
import { FRAME } from "./stage.ts";

/** Every size of landing the slice's cities have, in each biome, on two seeds. */
const LANDINGS: SimLanding[] = [];
const sizes: [1 | 2, Parameters<typeof LandingFor>[1]["size"]][] = [
  [1, "small"],
  [1, "medium"],
  [1, "large"],
  [2, "small"],
  [2, "medium"],
];
for (const [city, size] of sizes)
  for (const [k, biome] of BIOMES.entries())
    for (const seed of [11, 4242])
      LANDINGS.push(landingFor(city, { seed: seed + k, size, biome, level: 1 + k * 7 }));

const terrainOf = (sim: SimLanding, x: number, y: number): string =>
  TERRAINS[sim.tiles[Math.floor(y) * sim.width + Math.floor(x)] as number] as string;

describe("a landing drawn from the sim's", () => {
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

  it("lays woods and crags along the sim's walls, and the river over its water", () => {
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
      const water = sim.tiles.filter((t) => TERRAINS[t] === "water").length;
      if (water < 6) continue;
      // Its middle runs over water, apart from where it runs on past the map's edge.
      const n = L.river.length / 2;
      expect(n).toBeGreaterThan(4);
      let wet = 0;
      let inside = 0;
      for (let i = 0; i < n; i++) {
        const x = L.river[i * 2] as number;
        const y = L.river[i * 2 + 1] as number;
        if (x < 0 || y < 0 || x >= sim.width || y >= sim.height) continue;
        inside++;
        let found = false;
        for (let dy = -1; dy <= 1 && !found; dy++)
          for (let dx = -1; dx <= 1 && !found; dx++) {
            const tx = Math.floor(x) + dx;
            const ty = Math.floor(y) + dy;
            found =
              tx >= 0 &&
              ty >= 0 &&
              tx < sim.width &&
              ty < sim.height &&
              terrainOf(sim, tx, ty) === "water";
          }
        if (found) wet++;
      }
      expect(wet / inside).toBeGreaterThan(0.9);
    }
  });

  it("is made once for each landing the sim makes", () => {
    const [first, second] = LANDINGS as [SimLanding, SimLanding];
    expect(siteLanding(first)).toBe(siteLanding(first));
    expect(siteLanding(first)).not.toBe(siteLanding(second));
  });
});
