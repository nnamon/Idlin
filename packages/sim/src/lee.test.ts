// The lee: the ground behind a parked city that its drawing covers (#840).
// Nobody stands there and nothing is laid on it, the ramp never comes down
// on the north, and the landing keeps 25 tiles of ground beyond the yard on
// every side. The gate takes seeds 1 to 10 of every size; IDLIN_LONG=1 takes
// 1 to 200.
import { describe, expect, it } from "vitest";
import {
  BIOMES,
  CITIES,
  CITY_SIZES,
  generateLanding,
  type Landing,
  leeAt,
  leeShift,
  SIZE_CLASSES,
  SIZES,
} from "./landing.ts";
import { plateGround } from "./laying.ts";
import { isWalkable, TERRAINS } from "./map.ts";

const LONG = process.env.IDLIN_LONG === "1";
const SEEDS = LONG ? 200 : 10;

const sizes = CITY_SIZES.flatMap((city) => SIZE_CLASSES.map((size) => ({ city, size })));

const lee = (landing: Landing, x: number, y: number): boolean =>
  leeAt(CITIES[landing.citySize], x - landing.city.x, y - landing.city.y);

describe("the lee's shape", () => {
  it("leans west a tile for about every five and a half rows, at the row's centre", () => {
    expect([1, 2, 3, 4, 8, 9, 14, 15, 16, 17, 30].map(leeShift)).toEqual([
      0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 5,
    ]);
  });

  it("is the hull's width and two tiles west of it for 16 rows, and each tall thing's three or four columns on to row 30", () => {
    for (const city of CITY_SIZES) {
      const shape = CITIES[city];
      const [w] = shape.hull;
      const row = (k: number): number[] => {
        const xs: number[] = [];
        for (let dx = -10; dx < w + 10; dx++) if (leeAt(shape, dx, -k)) xs.push(dx);
        return xs;
      };
      const span = (from: number, to: number): number[] =>
        Array.from({ length: to - from }, (_, i) => from + i);
      expect(row(0)).toEqual([]);
      // The hull's stern end is drawn over two tiles west of it; the corner
      // tile east of it is covered all but a sliver and closed with the rest.
      expect(row(1)).toEqual(span(-2, w));
      expect(row(8)).toEqual(span(-2, w - 1));
      expect(row(10)).toEqual(span(-2, w - 2));
      expect(row(11)).toEqual(span(-3, w - 2));
      expect(row(16)).toEqual(span(-3, w - 3));
      expect(row(17)).toEqual(shape.tall.flatMap(([a]) => span(a - 3, a)));
      expect(row(18)).toEqual(shape.tall.flatMap(([a]) => span(a - 4, a)));
      expect(row(30)).toEqual(shape.tall.flatMap(([a]) => span(a - 5, a - 2)));
      expect(row(31)).toEqual([]);
    }
  });
});

/** The lee's tiles, counted over a box that holds all of it. */
const leeTiles = (city: (typeof CITY_SIZES)[number]): number => {
  const shape = CITIES[city];
  let n = 0;
  for (let k = 0; k <= 40; k++)
    for (let dx = -20; dx < shape.hull[0] + 20; dx++) if (leeAt(shape, dx, -k)) n++;
  return n;
};

describe(`the lee on seeds 1 to ${SEEDS} of every size`, {
  timeout: LONG ? 900_000 : 60_000,
}, () => {
  for (const { city, size } of sizes) {
    it(`city ${city} ${size}: nothing walks, stands or is laid in it, the ramp is not on the north, and 25 tiles lie beyond the yard`, () => {
      const spec = SIZES[city][size];
      if (!spec) return;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const landing = generateLanding({
          seed,
          city,
          size,
          biome: BIOMES[seed % BIOMES.length],
          level: 1 + ((seed * 7) % 60),
        });
        const { width: W, height: H } = landing;
        expect(landing.rampSide, landing.name).not.toBe("north");
        let tiles = 0;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (!lee(landing, x, y)) continue;
            tiles++;
            const where = `${landing.name} (${x}, ${y})`;
            expect(TERRAINS[landing.tiles[y * W + x] as number], where).toBe("lee");
            expect(isWalkable(landing, x, y), where).toBe(false);
            expect(landing.ground[y * W + x], where).toBe(-1);
          }
        }
        // Every lee tile is on the map.
        expect(tiles).toBe(leeTiles(city));
        // No place, thing that stands, gate, gap, entry path or post is on lee ground.
        const plate = plateGround(landing);
        const points = [
          ...landing.places,
          ...landing.dens,
          ...landing.caches,
          ...landing.piles,
          ...landing.seams,
          ...landing.shrines,
          ...landing.wrecks,
          ...landing.stations,
          ...landing.passages.flatMap((p) => p.tiles),
          ...landing.entries.flatMap((e) => [...e.gap, ...e.path]),
          ...plate.posts.map((i) => ({ x: i % W, y: Math.floor(i / W) })),
        ];
        for (const p of points)
          expect(
            TERRAINS[landing.tiles[p.y * W + p.x] as number],
            `${landing.name} (${p.x}, ${p.y})`,
          ).not.toBe("lee");
        // 25 tiles of ground or more between the yard and the map's edge on every side.
        const home = (landing.districts[0] as Landing["districts"][0]).bounds;
        expect(
          Math.min(home.x, home.y, W - home.x - home.width, H - home.y - home.height),
          landing.name,
        ).toBeGreaterThanOrEqual(25);
        // Pockets on all four sides of the city: a district's centre past each side of the yard.
        const sides = new Set<string>();
        for (const d of landing.districts.slice(1)) {
          if (d.y < home.y) sides.add("north");
          if (d.y >= home.y + home.height) sides.add("south");
          if (d.x < home.x) sides.add("west");
          if (d.x >= home.x + home.width) sides.add("east");
        }
        expect(sides.size, landing.name).toBe(4);
      }
    });
  }
});
