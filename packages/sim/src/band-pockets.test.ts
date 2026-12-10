// No pack is laid where the way home crosses the sighting's band (#830): every
// post, and every pack laid at legs-plant, stands on ground a walk from the
// yard reaches without setting foot on a tile the black takes at the sighting.
// The gate checks the landings that had posts in such pockets; IDLIN_LONG=1
// checks seeds 1 to 200 of every size, which take in the long home-ahead
// sweep's landings and seeds 101 to 200.
import { describe, expect, it } from "vitest";
import { gatherOf } from "./band.ts";
import { landingFor } from "./deck.ts";
import type { CitySize, Landing, SizeClass } from "./landing.ts";
import { layPlate, plateGround, type Sharer } from "./laying.ts";
import { NEIGHBOURS } from "./map.ts";
import { CROWDS } from "./testing.ts";

const LONG = process.env.IDLIN_LONG === "1";

const SIZES: readonly (readonly [CitySize, SizeClass])[] = [
  [1, "small"],
  [1, "medium"],
  [1, "large"],
  [2, "small"],
  [2, "medium"],
  [2, "large"],
];

/** The landing a home-ahead world of `seed` lands on (testing.ts, `crewCity`). */
const landingOfSeed = (city: CitySize, size: SizeClass, seed: number): Landing =>
  landingFor(city, {
    seed: (seed * 7919) | 0,
    size,
    biome: "meadow",
    level: CROWDS[city].level,
  });

/** The walk from the yard over open ground off the band, worked out here apart from laying.ts. */
function reached(landing: Landing): Uint8Array {
  const { width: W, height: H } = landing;
  const { open } = plateGround(landing);
  const band = gatherOf(landing);
  const seen = new Uint8Array(W * H);
  const queue: number[] = [];
  landing.districtAt.forEach((d, i) => {
    if (d === 0 && open[i]) {
      seen[i] = 1;
      queue.push(i);
    }
  });
  while (queue.length > 0) {
    const i = queue.pop() as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (seen[j] || !open[j] || band[j] === 0) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

const sharersOf = (city: CitySize): Sharer[] =>
  CROWDS[city][150].flatMap(([arms, n]) =>
    Array.from({ length: n }, (_, k) => ({ arms, carry: 0, place: k % 10 })),
  );

/** What stands off the walk on one landing: posts, and packs laid at legs-plant other than guards. */
function offTheWalk(city: CitySize, size: SizeClass, seed: number): string[] {
  const landing = landingOfSeed(city, size, seed);
  const seen = reached(landing);
  const W = landing.width;
  const where = (t: number) =>
    `(${(t % W) - landing.city.x}, ${Math.floor(t / W) - landing.city.y})`;
  const off: string[] = [];
  for (const t of plateGround(landing).posts) if (!seen[t]) off.push(`post ${where(t)}`);
  for (const p of layPlate(landing, sharersOf(city)).standing) {
    if (p.kind === "guard") continue;
    // An elite stands on its den's mouth, which the walk may reach only beside it.
    const x = p.tile % W;
    const y = (p.tile - x) / W;
    const near =
      seen[p.tile] === 1 ||
      (p.kind === "elite" && NEIGHBOURS.some(([dx, dy]) => seen[(y + dy) * W + x + dx] === 1));
    if (!near) off.push(`${p.kind} ${where(p.tile)}`);
  }
  return off.map((o) => `city ${city} ${size}, seed ${seed}: ${o}`);
}

describe("packs off the sighting's band", () => {
  // Seed 89 shut 10 tiles at the sighting before the land's edge (#891). The band is the rim and
  // the row inside it, not the ground along the land's edge, so a neck the edge leaves between
  // its woods and a pocket's walls shuts nothing behind it.
  it("shuts no ground off the walk from the yard at the sighting, seeds 80 to 99", () => {
    for (let seed = 80; seed < 100; seed++) {
      const landing = landingOfSeed(1, "small", seed);
      const ground = plateGround(landing);
      const band = gatherOf(landing);
      const seen = reached(landing);
      // Open ground off the band that the walk from the yard cannot reach.
      const cut = ground.open.flatMap((open, t) => (open && band[t] !== 0 && !seen[t] ? [t] : []));
      expect(cut, `seed ${seed}`).toEqual([]);
    }
  });

  // The landings whose posts stood in shut pockets before #830, and one of
  // each other size; LONG takes seeds 1 to 200 of every size.
  const sample: readonly (readonly [CitySize, SizeClass, number])[] = [
    [1, "small", 75],
    [1, "small", 90],
    [1, "medium", 124],
    [1, "large", 121],
    [2, "small", 69],
    [2, "medium", 32],
    [2, "large", 1],
  ];
  const sets: readonly (readonly [CitySize, SizeClass, number])[] = LONG
    ? SIZES.flatMap(([city, size]) =>
        Array.from({ length: 200 }, (_, n) => [city, size, n + 1] as const),
      )
    : sample;

  it(
    `lays no post, pack or elite where the walk home crosses the band: ${sets.length} landings`,
    () => {
      const off = sets.flatMap(([city, size, seed]) => offTheWalk(city, size, seed));
      expect(off, off.join("\n")).toEqual([]);
    },
    LONG ? 1_200_000 : 60_000,
  );
});
