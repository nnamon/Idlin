import { BIOMES, type Biome, type CitySize, isWalkable, landingFor } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { planGround } from "../landing/ground.ts";
import type { Stand3 } from "./frame.ts";
import { type Field, fieldOf, groundZ, sample, WATER_LEVEL } from "./ground.ts";
import {
  BOULDER_REACH,
  layCountry,
  NEIGHBOUR,
  onPath,
  PATH_STONE,
  polySamples,
  ROCK_TALL,
} from "./layout.ts";

function standFor(size: CitySize, seed: number, biome: Biome = "crags") {
  const landing = landingFor(size, { seed, size: "large", biome, level: 5 });
  const plan = planGround(landing);
  const f: Field = fieldOf({ landing, grid: plan.grid } as unknown as Stand3);
  return { landing, plan, f };
}

const across = (pts: readonly (readonly [number, number])[]): number => {
  let most = 0;
  for (const [ax, ay] of pts)
    for (const [bx, by] of pts) most = Math.max(most, Math.hypot(ax - bx, ay - by));
  return most;
};

describe("the 3D country's layout", () => {
  const { landing, plan, f } = standFor(1, 1);
  const c = layCountry(f, plan.places);

  it("stands every tree on a wood and gives no tree a neighbour's build", () => {
    expect(c.trees.length).toBeGreaterThan(500);
    for (const t of c.trees) {
      const k = (Math.floor(t.y) - f.y0) * f.w + Math.floor(t.x) - f.x0;
      expect(["tree", "dark_tree"]).toContain(f.terrain[k]);
    }
    let pairs = 0;
    for (const a of c.trees)
      for (const b of c.trees) {
        if (a === b || a.pine !== b.pine || Math.hypot(a.x - b.x, a.y - b.y) >= NEIGHBOUR) continue;
        pairs++;
        expect(a.build === b.build).toBe(false);
      }
    expect(pairs).toBeGreaterThan(100);
  });

  it("fills the map's woods, leaving at most a quarter of their tiles bare", () => {
    // The wood tiles on the map with no tree within a tile of their middle.
    let wood = 0;
    let bare = 0;
    for (let j = 0; j < f.h; j++)
      for (let i = 0; i < f.w; i++) {
        const k = j * f.w + i;
        if (f.out[k] || (f.terrain[k] !== "tree" && f.terrain[k] !== "dark_tree")) continue;
        wood++;
        const x = i + f.x0 + 0.5;
        const y = j + f.y0 + 0.5;
        if (!c.trees.some((t) => Math.abs(t.x - x) < 1 && Math.abs(t.y - y) < 1)) bare++;
      }
    expect(wood).toBeGreaterThan(200);
    expect(bare / wood).toBeLessThan(0.25);
    // Still a clearing here and there.
    expect(bare).toBeGreaterThan(0);
  });

  it("stands more trees in each of the map's woods than the 2D frame draws there", () => {
    const tileOf = (x: number, y: number): number =>
      (Math.floor(y) - f.y0) * f.w + Math.floor(x) - f.x0;
    // Each wood on the map, as its tiles.
    const mass = new Int32Array(f.w * f.h).fill(-1);
    let masses = 0;
    for (let start = 0; start < mass.length; start++) {
      const t = f.terrain[start];
      if (mass[start] !== -1 || f.out[start] || (t !== "tree" && t !== "dark_tree")) continue;
      const queue = [start];
      mass[start] = masses;
      for (let q = 0; q < queue.length; q++) {
        const k = queue[q] as number;
        for (const n of [k - 1, k + 1, k - f.w, k + f.w]) {
          const tn = f.terrain[n];
          if (n < 0 || n >= mass.length || mass[n] !== -1 || f.out[n]) continue;
          if (tn !== "tree" && tn !== "dark_tree") continue;
          mass[n] = masses;
          queue.push(n);
        }
      }
      masses++;
    }
    const three = new Array(masses).fill(0);
    const two = new Array(masses).fill(0);
    for (const t of c.trees) {
      const m = mass[tileOf(t.x, t.y)] as number;
      if (m >= 0) three[m]++;
    }
    for (const s of plan.scenery) {
      if (s.kind !== "tree" && s.kind !== "dark_tree") continue;
      const m = mass[tileOf(s.x, s.y)] as number;
      if (m >= 0) two[m]++;
    }
    expect(masses).toBeGreaterThan(3);
    for (let m = 0; m < masses; m++) expect(three[m]).toBeGreaterThanOrEqual(two[m]);
  });

  it("builds each outcrop as one large mass and up to three smaller ones", () => {
    const per = new Map<number, typeof c.bodies>();
    for (const b of c.bodies) per.set(b.outcrop, [...(per.get(b.outcrop) ?? []), b]);
    expect(per.size).toBeGreaterThan(10);
    let rock = 0;
    for (let k = 0; k < f.w * f.h; k++) if (f.terrain[k] === "rock") rock++;
    // Outcrops of thirty to sixty tiles, give or take the ones too thin for a mass.
    expect(rock / per.size).toBeGreaterThan(25);
    expect(rock / per.size).toBeLessThan(90);
    let several = 0;
    for (const list of per.values()) {
      expect(list.length).toBeLessThanOrEqual(4);
      const [main, ...rest] = list;
      expect(main?.main).toBe(true);
      for (const b of rest) {
        expect(b.main).toBe(false);
        expect(across(b.outline)).toBeLessThan(across(main?.outline ?? []));
      }
      if (rest.length) several++;
    }
    expect(several).toBeGreaterThan(per.size / 3);
    for (const b of c.bodies) {
      // A broken outline, and a large mass at least half as tall as it is wide.
      expect(b.outline.length).toBeGreaterThanOrEqual(6);
      expect(b.outline.length).toBeLessThanOrEqual(9);
      expect(b.tall).toBeLessThanOrEqual(ROCK_TALL);
      if (b.main)
        expect(b.tall).toBeGreaterThanOrEqual(Math.min(ROCK_TALL, across(b.outline) * 0.5));
    }
    // Some masses as tall as a citizen twice over.
    expect(c.bodies.some((b) => b.tall > 2.5)).toBe(true);
    // Scree and boulder groups of mixed size between them.
    const groups = new Map<number, number[]>();
    for (const b of c.boulders) groups.set(b.group, [...(groups.get(b.group) ?? []), b.size]);
    expect(c.boulders.length).toBeGreaterThan(c.bodies.length * 3);
  });

  it("puts no boulder or grass on a path, only a few small stones", () => {
    let stones = 0;
    for (const p of c.boulders)
      if (onPath(f, p.x, p.y)) {
        stones++;
        expect(p.size).toBeLessThanOrEqual(PATH_STONE);
      }
    expect(stones).toBeGreaterThan(0);
    for (const p of c.tufts) expect(onPath(f, p.x, p.y)).toBe(false);
  });

  it("keeps the ground above the water's surface away from water, so no puddle shows", () => {
    let dry = 0;
    for (let y = f.y0; y < f.y0 + f.h; y += 0.7)
      for (let x = f.x0; x < f.x0 + f.w; x += 0.7) {
        if (sample(f, f.water, 1, 0, x, y) > 0.015) continue;
        dry++;
        expect(groundZ(f, x, y)).toBeGreaterThan(WATER_LEVEL);
      }
    expect(dry).toBeGreaterThan(10000);
  });

  it("carries the country's water past the map's edge", () => {
    let past = 0;
    for (let k = 0; k < f.w * f.h; k++) if (f.out[k] && f.terrain[k] === "water") past++;
    expect(past).toBeGreaterThan(50);
  });

  it("is the same every time", () => {
    const again = standFor(1, 1);
    expect(layCountry(again.f, again.plan.places)).toEqual(c);
    expect(again.landing.seed).toBe(landing.seed);
  });
});

// Both city sizes, every biome, seeds 1 to 3 of the large landing: thirty landings.
const LANDINGS: [CitySize, Biome, number][] = [];
for (const size of [1, 2] as const)
  for (const biome of BIOMES) for (const seed of [1, 2, 3]) LANDINGS.push([size, biome, seed]);

describe("rock on the 3D landing never covers ground a figure stands on", () => {
  it.each(LANDINGS)("city %i, %s, seed %i", (size, biome, seed) => {
    const { landing, plan, f } = standFor(size, seed, biome);
    const c = layCountry(f, plan.places);
    const placeTiles = new Set(plan.places.map((p) => `${Math.floor(p.x)},${Math.floor(p.y)}`));
    // A point on the map where a figure can stand, or on a place's tile.
    const standing = (x: number, y: number): boolean => {
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (placeTiles.has(`${tx},${ty}`)) return true;
      return (
        tx >= 0 &&
        ty >= 0 &&
        tx < landing.width &&
        ty < landing.height &&
        isWalkable(landing, tx, ty)
      );
    };
    const covered: string[] = [];
    for (const b of c.bodies)
      for (const [x, y] of polySamples(b.outline, 0.1))
        if (standing(x, y)) {
          covered.push(`mass at ${b.x},${b.y} over ${Math.floor(x)},${Math.floor(y)}`);
          break;
        }
    for (const s of c.boulders) {
      if (placeTiles.has(`${Math.floor(s.x)},${Math.floor(s.y)}`))
        covered.push(`stone on a place at ${s.x},${s.y}`);
      if (s.size <= PATH_STONE) continue;
      const r = s.size * BOULDER_REACH;
      for (let a = 0; a < 16; a++)
        if (
          standing(s.x + Math.cos((a * Math.PI) / 8) * r, s.y + Math.sin((a * Math.PI) / 8) * r)
        ) {
          covered.push(`boulder at ${s.x},${s.y}`);
          break;
        }
    }
    expect(covered).toEqual([]);
  });
});
