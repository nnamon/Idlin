import { BIOMES, type Biome, type CitySize, isWalkable, landingFor } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { planGround } from "../landing/ground.ts";
import type { Stand3 } from "./frame.ts";
import { type Field, fieldOf, groundZ, sample, WATER_LEVEL } from "./ground.ts";
import {
  BODY_LIFT,
  BOULDER_REACH,
  layCountry,
  liftAt,
  NEIGHBOUR,
  OFF_ROCK,
  onPath,
  PATH_STONE,
  PIECE_NEAR,
  polySamples,
  ROCK_BUILDS,
  ROCK_TALL,
  type RockPiece,
  reachOf,
} from "./layout.ts";
import { rockTop } from "./rock.ts";

function standFor(size: CitySize, seed: number, biome: Biome = "crags") {
  const landing = landingFor(size, { seed, size: "large", biome, level: 5 });
  const plan = planGround(landing);
  const f: Field = fieldOf({ landing, grid: plan.grid } as unknown as Stand3);
  return { landing, plan, f };
}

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

  it("stands pieces of all five builds, and no piece shares a build with one in reach of it", () => {
    expect(new Set(c.pieces.map((p) => p.build))).toEqual(new Set(ROCK_BUILDS));
    let pairs = 0;
    for (const a of c.pieces)
      for (const b of c.pieces) {
        if (a === b) continue;
        const reach = reachOf(a.outline, a.x, a.y) + reachOf(b.outline, b.x, b.y) + PIECE_NEAR;
        if (Math.hypot(a.x - b.x, a.y - b.y) >= reach) continue;
        pairs++;
        expect(a.build === b.build, `${a.build} at ${a.x},${a.y} and ${b.x},${b.y}`).toBe(false);
      }
    expect(pairs).toBeGreaterThan(40);
  });

  it("stands each outcrop's first piece on its high point, some in touching clusters", () => {
    const per = new Map<number, typeof c.pieces>();
    for (const p of c.pieces) per.set(p.outcrop, [...(per.get(p.outcrop) ?? []), p]);
    expect(per.size).toBeGreaterThan(10);
    let rock = 0;
    for (let k = 0; k < f.w * f.h; k++) if (f.terrain[k] === "rock") rock++;
    // Outcrops of thirty to sixty tiles, give or take the ones too thin for a piece.
    expect(rock / per.size).toBeGreaterThan(25);
    expect(rock / per.size).toBeLessThan(90);
    const liftOf = (x: number, y: number): number =>
      c.bodies.lift[(Math.floor(y) - f.y0) * f.w + Math.floor(x) - f.x0] as number;
    let touching = 0;
    for (const list of per.values()) {
      const [main, ...rest] = list as [RockPiece, ...RockPiece[]];
      expect(main.main).toBe(true);
      let high = 0;
      for (const p of list) high = Math.max(high, liftOf(p.x, p.y));
      // On high ground: the body's lift and the room round it both count (layout.ts).
      expect(liftOf(main.x, main.y)).toBeGreaterThanOrEqual(high * 0.6);
      if (
        rest.some(
          (p) =>
            !p.main &&
            Math.hypot(p.x - main.x, p.y - main.y) < reachOf(main.outline, main.x, main.y) + 0.3,
        )
      )
        touching++;
      for (const p of rest) expect(p.main).toBe(false);
    }
    expect(touching, `${touching} of ${per.size}`).toBeGreaterThan(per.size / 4);
    for (const p of c.pieces) {
      expect(p.outline.length).toBeGreaterThanOrEqual(6);
      expect(p.outline.length).toBeLessThanOrEqual(9);
      expect(p.tall).toBeLessThanOrEqual(ROCK_TALL);
      expect(p.tall).toBeGreaterThan(0);
    }
    // Some pieces as tall as a citizen and more.
    expect(c.pieces.some((p) => p.tall > 2)).toBe(true);
    // Scree and boulder groups of mixed size between them.
    expect(c.boulders.length).toBeGreaterThan(c.pieces.length * 3);
  });

  it("leaves no high ground of an outcrop bare for more than about four tiles", () => {
    // Rock tiles on a body's upper half with no piece within four and a half tiles.
    let high = 0;
    let bare = 0;
    const top = new Map<number, number>();
    for (let k = 0; k < f.w * f.h; k++) {
      const r = c.bodies.run[k] as number;
      if (r >= 0) top.set(r, Math.max(top.get(r) ?? 0, c.bodies.lift[k] as number));
    }
    for (let k = 0; k < f.w * f.h; k++) {
      const r = c.bodies.run[k] as number;
      if (r < 0 || (c.bodies.lift[k] as number) < (top.get(r) ?? 0) * 0.5) continue;
      high++;
      const x = (k % f.w) + f.x0 + 0.5;
      const y = Math.floor(k / f.w) + f.y0 + 0.5;
      if (!c.pieces.some((p) => Math.hypot(p.x - x, p.y - y) < 4.5)) bare++;
    }
    expect(high).toBeGreaterThan(300);
    expect(bare / high).toBeLessThan(0.1);
  });

  it("raises each body from nothing on its edge to at most its highest", () => {
    let most = 0;
    for (let k = 0; k < f.w * f.h; k++) {
      const r = c.bodies.run[k] as number;
      const l = c.bodies.lift[k] as number;
      if (r < 0) expect(l).toBe(OFF_ROCK);
      else most = Math.max(most, l);
    }
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThanOrEqual(BODY_LIFT * 1.5);
    // Smooth: no step of more than a fifth of a tile between points a tenth of a tile apart.
    let worst = 0;
    for (let y = f.y0; y < f.y0 + f.h; y += 0.1) {
      let last = liftAt(f, c.bodies, f.x0, y);
      for (let x = f.x0 + 0.1; x < f.x0 + f.w; x += 0.1) {
        const l = liftAt(f, c.bodies, x, y);
        if (l > 0 && last > 0) worst = Math.max(worst, Math.abs(l - last));
        last = l;
      }
    }
    expect(worst).toBeLessThan(0.2);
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
    for (const b of c.pieces)
      for (const [x, y] of polySamples(b.outline, 0.1))
        if (standing(x, y)) {
          covered.push(`${b.build} at ${b.x},${b.y} over ${Math.floor(x)},${Math.floor(y)}`);
          break;
        }
    // The body of rock stays under the ground everywhere a figure stands.
    for (let ty = 0; ty < landing.height; ty++)
      for (let tx = 0; tx < landing.width; tx++) {
        if (!standing(tx + 0.5, ty + 0.5)) continue;
        for (const [dx, dy] of [
          [0.02, 0.02],
          [0.5, 0.5],
          [0.98, 0.02],
          [0.02, 0.98],
          [0.98, 0.98],
        ] as const)
          if (rockTop(f, c.bodies, tx + dx, ty + dy) > groundZ(f, tx + dx, ty + dy)) {
            covered.push(`body over ${tx},${ty}`);
            break;
          }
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
