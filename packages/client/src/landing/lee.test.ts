// The lee against the drawing (#840, docs/art.md sections 4 and 7). The
// parked city is drawn on this bearing as solids of the bible's sizes: the
// hull from its belly 1.5 above the ground to the deck at 4, the houses on
// the deck's far half to 7.5, and the lantern tower and the stacks, 3 wide on
// 3 rows of that half, to 14. No ground a citizen can stand on may have its
// centre behind any of them. The projection is the viewer's own, SHEAR and
// DEPTH in floating point, so the simulation's whole-number lee is checked
// against what the screen does. The gate takes seeds 1 to 3 of every size;
// IDLIN_LONG=1 takes 1 to 40.
import {
  BIOMES,
  CITIES,
  type CitySize,
  isWalkable,
  landingFor,
  leeAt,
  SIZE_CLASSES,
  SIZES,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { DEPTH, SHEAR } from "../citizen/mesh.ts";

const SEEDS = process.env.IDLIN_LONG === "1" ? 40 : 3;

interface Solid {
  /** West edge and width, in hull columns. */
  readonly x: number;
  readonly w: number;
  /** Rows south of the hull's north face. */
  readonly rows: number;
  /** Low and high edges above the ground. */
  readonly z0: number;
  readonly z1: number;
  readonly name: string;
}

const solids = (size: CitySize): Solid[] => {
  const city = CITIES[size];
  const [w, h] = city.hull;
  return [
    { x: 0, w, rows: h, z0: 1.5, z1: 4, name: "hull" },
    { x: 0, w, rows: h / 2, z0: 4, z1: 7.5, name: "houses" },
    ...city.tall.map(([a, tw], i) => ({
      x: a,
      w: tw,
      rows: 3,
      z0: 4,
      z1: 14,
      name: i === 0 ? "stacks" : "tower",
    })),
  ];
};

/**
 * Whether a solid is drawn over the ground point `x` east and `n` north of
 * the hull's north-west corner. A point of the solid s north of the ground
 * point's row less and z high lands on the screen where the ground point does
 * when z = DEPTH·(n − its north) and its x = x + SHEAR·(n − its north).
 */
function behind(s: Solid, x: number, n: number): boolean {
  const lo = Math.max(n, s.z0 / DEPTH);
  const hi = Math.min(n + s.rows, s.z1 / DEPTH);
  if (lo > hi) return false;
  return x + SHEAR * hi >= s.x && x + SHEAR * lo <= s.x + s.w;
}

describe("the lee covers everything the city is drawn over", () => {
  it("leaves every houses-high, tower-high and stack-high solid in front of closed ground only, on the shape alone", () => {
    for (const size of [1, 2] as const) {
      const city = CITIES[size];
      let behindAny = 0;
      for (let k = 1; k <= 40; k++)
        for (let dx = -20; dx < city.hull[0] + 20; dx++)
          for (const s of solids(size))
            if (behind(s, dx + 0.5, k - 0.5)) {
              behindAny++;
              expect(leeAt(city, dx, -k), `city ${size} ${s.name} over (${dx}, ${-k})`).toBe(true);
            }
      expect(behindAny).toBeGreaterThan(0);
    }
  });

  it(`has no walkable tile behind the hull, the houses, the tower or the stacks on seeds 1 to ${SEEDS} of every size`, () => {
    for (const size of [1, 2] as const)
      for (const cls of SIZE_CLASSES) {
        if (!SIZES[size][cls]) continue;
        for (let seed = 1; seed <= SEEDS; seed++) {
          const landing = landingFor(size, {
            seed,
            size: cls,
            biome: BIOMES[seed % BIOMES.length] ?? "meadow",
            level: 5,
          });
          const { x: cx, y: cy } = landing.city;
          let checked = 0;
          for (let y = 0; y < cy; y++)
            for (let x = 0; x < landing.width; x++) {
              const covered = solids(size).find((s) => behind(s, x - cx + 0.5, cy - y - 0.5));
              if (!covered) continue;
              checked++;
              expect(
                isWalkable(landing, x, y),
                `${landing.name}: (${x}, ${y}) behind the ${covered.name}`,
              ).toBe(false);
            }
          expect(checked, landing.name).toBeGreaterThan(400);
        }
      }
  }, 300_000);
});
