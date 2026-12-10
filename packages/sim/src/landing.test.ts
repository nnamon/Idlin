import { describe, expect, it } from "vitest";
import { hashInts } from "./hash.ts";
import {
  BIOMES,
  type Biome,
  BOONS,
  CITIES,
  type CitySize,
  cachesOf,
  DEN_NEAR,
  DISTRICT_KINDS,
  densOf,
  EDGE_MOST,
  EDGES,
  FAR_STEP,
  GROUP,
  generateLanding,
  hashLanding,
  type Landing,
  LandingError,
  landingGraphText,
  landingLevels,
  landingText,
  MAX_EXTRA,
  MAX_LEVEL,
  PASSAGE_KINDS,
  pilesOf,
  RAMP_CLEAR,
  RAMP_WIDTH,
  RIM,
  SIZES,
  type SizeClass,
  type SizeSpec,
  STRIP,
  type Stand,
  seamsOf,
  shrinesOf,
  wrecksOf,
  YARD_CORNER,
  YARD_LEVEL,
  yardOf,
} from "./landing.ts";
import { POST_GAP, plateGround } from "./laying.ts";
import { isWalkable, NEIGHBOURS, type Point, TERRAINS, terrainAt } from "./map.ts";
import { CROWDS } from "./testing.ts";

// The gate checks three seeds of each biome per size. The long sweep checks 200 seeds per size:
// every landing of the sweep is held at once, and 200 of each of the six is what fits in the
// dev container's 2 GB.
const LONG = process.env.IDLIN_LONG === "1";
const SEEDS = LONG ? 200 : 15;
const SWEEP_TIMEOUT = LONG ? 300_000 : 30_000;
/** How many places along a side the edge's depth is averaged over to find its bays (#891). */
const BAY_MEAN = 15;

/** The slice's six landings, by city size and class (docs/slice.md, section 1). */
const KEYS = ["1s", "1m", "1l", "2s", "2m", "2l"] as const;
type Key = (typeof KEYS)[number];
const OF: Record<Key, { city: CitySize; size: SizeClass }> = {
  "1s": { city: 1, size: "small" },
  "1m": { city: 1, size: "medium" },
  "1l": { city: 1, size: "large" },
  "2s": { city: 2, size: "small" },
  "2m": { city: 2, size: "medium" },
  "2l": { city: 2, size: "large" },
};
const specOf = (key: Key): SizeSpec => SIZES[OF[key].city][OF[key].size] as SizeSpec;
/** Pockets besides the city's district, a fact of each size (docs/slice.md, section 1). */
const POCKETS: Record<Key, number> = { "1s": 17, "1m": 21, "1l": 24, "2s": 18, "2m": 25, "2l": 28 };
/** Section 1's worked crowds: the landing's level, and the far level its strongest citizen sets. */
const WORKED: Record<Key, { level: number; far: number }> = {
  "1s": { level: 8, far: 22 },
  "1m": { level: 8, far: 25 },
  "1l": { level: 8, far: 30 },
  "2s": { level: 23, far: 65 },
  "2m": { level: 23, far: 68 },
  "2l": { level: 23, far: 73 },
};

/**
 * The n-th input of a sweep: seeds spread over the 32-bit range, every biome,
 * levels and far levels across their ranges, and now and then more dens and
 * caches.
 */
const input = (key: Key, n: number) => {
  const level = 1 + ((n * 7) % MAX_LEVEL);
  return {
    seed: Math.imul(n + 1, 0x9e3779b1) | 0,
    ...OF[key],
    biome: BIOMES[n % BIOMES.length] as Biome,
    level,
    far: level + ((n * 13) % (MAX_LEVEL - level + 1)),
    ...(n % 4 === 3 ? { extraDens: n % 7, extraCaches: n % 6 } : {}),
  };
};
const extraOf = (key: Key, n: number): { dens: number; caches: number } => {
  const given: { extraDens?: number; extraCaches?: number } = input(key, n);
  return { dens: given.extraDens ?? 0, caches: given.extraCaches ?? 0 };
};

const sweep = (key: Key): Landing[] =>
  Array.from({ length: SEEDS }, (_, n) => generateLanding(input(key, n)));
const landings = Object.fromEntries(KEYS.map((key) => [key, sweep(key)])) as Record<Key, Landing[]>;
/** Landings at section 1's worked levels. The den counts use all twenty on 2m. */
const worked = Object.fromEntries(
  KEYS.map((key) => [
    key,
    Array.from({ length: LONG || key === "2m" ? 20 : BIOMES.length }, (_, n) =>
      generateLanding({
        seed: n + 1,
        ...OF[key],
        biome: BIOMES[n % BIOMES.length] as Biome,
        ...WORKED[key],
      }),
    ),
  ]),
) as Record<Key, Landing[]>;

const index = (landing: Landing, p: Point): number => p.y * landing.width + p.x;
const pointAt = (landing: Landing, i: number): Point => ({
  x: i % landing.width,
  y: Math.floor(i / landing.width),
});
const cheb = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * Steps of the shortest walk from some tiles to each tile it can reach, by the
 * map's own rules. Without camp ground, the walk steps off camp and never onto
 * it again, as a monster's must.
 */
function walksFrom(landing: Landing, starts: readonly Point[], camp: boolean): Map<number, number> {
  const steps = new Map(starts.map((p) => [index(landing, p), 0]));
  const queue = [...starts];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as Point;
    for (const [dx, dy] of NEIGHBOURS) {
      const next = { x: here.x + dx, y: here.y + dy };
      if (!isWalkable(landing, next.x, next.y) || steps.has(index(landing, next))) continue;
      if (!camp && terrainAt(landing, next.x, next.y) === "camp") continue;
      steps.set(index(landing, next), (steps.get(index(landing, here)) as number) + 1);
      queue.push(next);
    }
  }
  return steps;
}
const walks = (landing: Landing, camp = true): Map<number, number> =>
  walksFrom(landing, [landing.ramp], camp);
/** The walk out of the yard, the city's district, over the ground off the camp. */
const walkOut = (landing: Landing): Map<number, number> =>
  walksFrom(
    landing,
    landing.tiles.flatMap((_, i) => {
      const p = pointAt(landing, i);
      return landing.districtAt[i] === 0 &&
        isWalkable(landing, p.x, p.y) &&
        terrainAt(landing, p.x, p.y) !== "camp"
        ? [p]
        : [];
    }),
    false,
  );

/** How many of a landing's tiles can be walked on. */
const walkableCount = (landing: Landing): number =>
  landing.tiles.filter((_, i) => {
    const { x, y } = pointAt(landing, i);
    return isWalkable(landing, x, y);
  }).length;

/** Passages from the city to each district, counted over the passages themselves. */
function stepsFromCity(landing: Landing, without: (kind: string) => boolean = () => false) {
  const steps: number[] = landing.districts.map((d) => (d.id === 0 ? 0 : -1));
  const queue = [0];
  for (let head = 0; head < queue.length; head++) {
    const d = queue[head] as number;
    for (const p of landing.passages) {
      if (without(p.kind) || (p.a !== d && p.b !== d)) continue;
      const next = p.a === d ? p.b : p.a;
      if (steps[next] !== -1) continue;
      steps[next] = (steps[d] as number) + 1;
      queue.push(next);
    }
  }
  return steps;
}

/**
 * The groups of walkable tiles that are in no district (gates and opened
 * borders), each with the districts it touches.
 */
function crossings(landing: Landing): { tiles: number[]; touches: number[] }[] {
  const groups: { tiles: number[]; touches: number[] }[] = [];
  const seen = new Set<number>();
  for (let start = 0; start < landing.tiles.length; start++) {
    const at = pointAt(landing, start);
    if (seen.has(start) || landing.districtAt[start] !== -1 || !isWalkable(landing, at.x, at.y))
      continue;
    const tiles = [start];
    const touches = new Set<number>();
    seen.add(start);
    for (let head = 0; head < tiles.length; head++) {
      const { x, y } = pointAt(landing, tiles[head] as number);
      for (const [dx, dy] of NEIGHBOURS) {
        const next = { x: x + dx, y: y + dy };
        if (!isWalkable(landing, next.x, next.y)) continue;
        const j = index(landing, next);
        const district = landing.districtAt[j] as number;
        if (district !== -1) touches.add(district);
        else if (!seen.has(j)) {
          seen.add(j);
          tiles.push(j);
        }
      }
    }
    groups.push({ tiles, touches: [...touches].sort((a, b) => a - b) });
  }
  return groups;
}

const nearYard = new WeakMap<Landing, number[]>();
/** Steps from the yard, the city's district, to each tile, 4-connected over every tile whatever it is. */
function fromYard(landing: Landing): number[] {
  const known = nearYard.get(landing);
  if (known !== undefined) return known;
  const steps: number[] = landing.districtAt.map((d) => (d === 0 ? 0 : -1));
  const queue = steps.flatMap((s, i) => (s === 0 ? [i] : []));
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const { x, y } = pointAt(landing, i);
    for (const [dx, dy] of NEIGHBOURS) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= landing.width || ny >= landing.height) continue;
      const j = index(landing, { x: nx, y: ny });
      if (steps[j] !== -1) continue;
      steps[j] = (steps[i] as number) + 1;
      queue.push(j);
    }
  }
  nearYard.set(landing, steps);
  return steps;
}

/** The pockets with a passage to the city's district, lowest first. */
const yardPockets = (landing: Landing): number[] =>
  landing.passages
    .flatMap((p) => (p.a === 0 ? [p.b] : p.b === 0 ? [p.a] : []))
    .sort((a, b) => a - b);

/** Everything a landing stands in its pockets. */
const standing = (landing: Landing): Stand[] => [
  ...landing.dens,
  ...landing.caches,
  ...landing.piles,
  ...landing.seams,
  ...landing.shrines,
  ...landing.wrecks,
];

/** A tile whose eight neighbours are walkable tiles of its own pocket. */
const inner = (landing: Landing, p: Point): boolean => {
  const d = landing.districtAt[index(landing, p)] as number;
  if (d < 1 || !isWalkable(landing, p.x, p.y)) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const q = { x: p.x + dx, y: p.y + dy };
      if (q.x < 0 || q.y < 0 || q.x >= landing.width || q.y >= landing.height) return false;
      if (landing.districtAt[index(landing, q)] !== d || !isWalkable(landing, q.x, q.y))
        return false;
    }
  }
  return true;
};

/**
 * The pockets with room for a den or a cache beside what already stands: a
 * tile whose eight neighbours are its pocket's ground, more than RAMP_CLEAR
 * tiles from the ramp, with nothing of `stood` within a tile.
 */
function roomIn(landing: Landing, stood: readonly Point[]): Set<number> {
  const found = new Set<number>();
  for (let i = 0; i < landing.tiles.length; i++) {
    const p = pointAt(landing, i);
    if (!inner(landing, p) || stood.some((s) => cheb(s, p) <= 1)) continue;
    if (Math.abs(p.x - landing.ramp.x) + Math.abs(p.y - landing.ramp.y) <= RAMP_CLEAR) continue;
    found.add(landing.districtAt[i] as number);
  }
  return found;
}

/**
 * Where a den at the landing's level could go, with `stood` standing: the
 * pockets without a den of `dens`, each with the tiles that have room for a
 * den (as roomIn) and leave an inner tile with nothing of `stood`, nor the
 * den, within a tile of it, which is room for a post.
 */
function levelDenRoom(
  landing: Landing,
  stood: readonly Point[],
  dens: readonly Stand[],
): Map<number, Point[]> {
  const denned = new Set(dens.map((d) => d.district));
  const free: Point[] = [];
  for (let i = 0; i < landing.tiles.length; i++) {
    const p = pointAt(landing, i);
    if (inner(landing, p) && !stood.some((s) => cheb(s, p) <= 1)) free.push(p);
  }
  const found = new Map<number, Point[]>();
  for (const p of free) {
    const d = landing.districtAt[index(landing, p)] as number;
    if (denned.has(d)) continue;
    if (Math.abs(p.x - landing.ramp.x) + Math.abs(p.y - landing.ramp.y) <= RAMP_CLEAR) continue;
    const left = free.some((q) => landing.districtAt[index(landing, q)] === d && cheb(p, q) > 1);
    if (left) found.set(d, [...(found.get(d) ?? []), p]);
  }
  return found;
}

/**
 * Section 1's posts on the generator's map alone: inner tiles with nothing
 * that stands on them or beside them, taken row by row, each more than
 * POST_GAP tiles from every post of its pocket before it.
 */
function posts(landing: Landing): Point[] {
  const stands = standing(landing);
  const found: Point[] = [];
  for (let i = 0; i < landing.tiles.length; i++) {
    const p = pointAt(landing, i);
    if (!inner(landing, p) || stands.some((s) => cheb(s, p) <= 1)) continue;
    const d = landing.districtAt[i];
    if (found.some((q) => landing.districtAt[index(landing, q)] === d && cheb(q, p) <= POST_GAP))
      continue;
    found.push(p);
  }
  return found;
}

/** The pockets in the order of the walk out of the yard: to their gate, then their centre, then number. */
function walkOrder(landing: Landing, out: Map<number, number>): number[] {
  return landing.districts
    .slice(1)
    .sort(
      (p, q) =>
        p.gate - q.gate ||
        (out.get(index(landing, p)) as number) - (out.get(index(landing, q)) as number) ||
        p.id - q.id,
    )
    .map((d) => d.id);
}

const median = (list: readonly number[]): number =>
  [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)] as number;

describe("generateLanding: the layout graph", { timeout: SWEEP_TIMEOUT }, () => {
  for (const key of KEYS) {
    const spec = specOf(key);

    it(`${key}: the ramp's district is the root, and the pockets are ${POCKETS[key]}`, () => {
      for (const landing of landings[key]) {
        const { districts } = landing;
        expect(districts.length - 1).toBe(POCKETS[key]);
        expect(districts[0]).toMatchObject({
          ...landing.ramp,
          id: 0,
          ring: 0,
          kind: "city",
          gate: 0,
          steps: 0,
          distance: 0,
          depth: 0,
        });
        const steps = stepsFromCity(landing);
        const longest = Math.max(...districts.map((d) => d.distance));
        districts.forEach((d, id) => {
          expect(d.id).toBe(id);
          expect(DISTRICT_KINDS).toContain(d.kind);
          expect(d.steps).toBe(steps[id]);
          expect(d.depth).toBe(Math.floor((d.distance * 1000) / longest));
          expect(d.passages).toEqual(
            landing.passages.filter((p) => p.a === id || p.b === id).map((p) => p.id),
          );
          // Its centre is on its own ground.
          expect(isWalkable(landing, d.x, d.y)).toBe(true);
          expect(landing.districtAt[index(landing, d)]).toBe(id);
          if (id === 0) return;
          expect(d.kind).not.toBe("city");
          expect(d.steps).toBeGreaterThan(0);
          expect(d.distance).toBeGreaterThan(0);
          expect(d.bounds.width).toBeGreaterThanOrEqual(4);
          expect(d.bounds.height).toBeGreaterThanOrEqual(4);
        });
      }
    });

    it(`${key}: rings are thirds of the pockets in the order of the walk out of the yard, recomputed from the map`, () => {
      for (const landing of landings[key]) {
        const out = walkOut(landing);
        // Each pocket's gate is the walk to its nearest tile on the finished map.
        for (const d of landing.districts.slice(1)) {
          let gate = -1;
          landing.districtAt.forEach((owner, i) => {
            const steps = out.get(i);
            if (owner === d.id && steps !== undefined && (gate === -1 || steps < gate))
              gate = steps;
          });
          expect(d.gate, `${landing.name} district ${d.id}`).toBe(gate);
        }
        const order = walkOrder(landing, out);
        order.forEach((d, k) => {
          expect(landing.districts[d]?.ring).toBe(1 + Math.floor((3 * k) / order.length));
        });
      }
    });

    it(`${key}: passages are a spanning tree and loops, with gates of walkable tiles`, () => {
      let loops = 0;
      for (const landing of landings[key]) {
        const { districts, passages } = landing;
        const tree = passages.filter((p) => p.tree);
        expect(tree).toHaveLength(districts.length - 1);
        // The tree alone joins every district: merge along it and count what is left.
        const group = districts.map((d) => d.id);
        const find = (d: number): number => (group[d] === d ? d : find(group[d] as number));
        for (const p of tree) group[find(p.a)] = find(p.b);
        expect(new Set(districts.map((d) => find(d.id))).size).toBe(1);
        const spare = passages.length - tree.length;
        loops += spare;
        expect(spare).toBeLessThanOrEqual(Math.ceil((districts.length * spec.loops) / 100));
        expect(
          new Set(passages.map((p) => `${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`)).size,
        ).toBe(passages.length);
        passages.forEach((p, id) => {
          expect(p.id).toBe(id);
          expect(p.a).not.toBe(p.b);
          expect(PASSAGE_KINDS).toContain(p.kind);
          const wide = p.tiles.length / 2;
          expect([1, 2, 3].slice(0, spec.gate)).toContain(wide);
          expect(p.tiles).toContainEqual({ x: p.x, y: p.y });
          for (const t of p.tiles) {
            expect(isWalkable(landing, t.x, t.y)).toBe(true);
            expect(landing.districtAt[index(landing, t)]).toBe(-1);
          }
        });
      }
      // More than one way home, in most landings of any size.
      expect(loops).toBeGreaterThan(SEEDS);
    });

    it(`${key}: the passages are the only ways between districts`, () => {
      for (const landing of landings[key]) {
        // No two districts' tiles are side by side, or corner to corner.
        for (let i = 0; i < landing.tiles.length; i++) {
          const here = landing.districtAt[i] as number;
          const { x, y } = pointAt(landing, i);
          if (here === -1) continue;
          for (const [dx, dy] of [
            [1, 0],
            [0, 1],
            [1, 1],
            [-1, 1],
          ] as const) {
            if (x + dx < 0 || x + dx >= landing.width || y + dy >= landing.height) continue;
            const there = landing.districtAt[index(landing, { x: x + dx, y: y + dy })] as number;
            if (there !== -1 && there !== here)
              throw new Error(
                `${landing.name}: districts ${here} and ${there} touch at (${x}, ${y})`,
              );
          }
        }
        // The strip round the yard is one crossing: its tiles one and two steps
        // from the yard, touching the yard and the pockets with a passage to
        // it, each of which has its gate in the strip.
        const near = fromYard(landing);
        const groups = crossings(landing);
        const strip = groups.filter((g) => g.touches.includes(0));
        expect(strip, landing.name).toHaveLength(1);
        const { tiles: stripTiles, touches: stripTouches } = strip[0] as (typeof groups)[0];
        // Less the strip closed with the lee, between the tall things.
        const inRing = (i: number): boolean =>
          (near[i] as number) >= 1 &&
          (near[i] as number) <= STRIP &&
          TERRAINS[landing.tiles[i] as number] !== "lee";
        expect(
          stripTiles.filter((i) => !inRing(i)),
          landing.name,
        ).toEqual([]);
        expect(stripTiles.length).toBe(near.filter((_, i) => inRing(i)).length);
        expect(stripTouches).toEqual([0, ...yardPockets(landing)]);
        const inStrip = new Set(stripTiles);
        for (const p of landing.passages.filter((q) => q.a === 0 || q.b === 0))
          for (const t of p.tiles) expect(inStrip.has(index(landing, t))).toBe(true);
        // Every other walkable tile outside a district joins the two districts of one passage.
        const joinedBy = new Set<string>();
        const pairs = new Set(
          landing.passages
            .filter((p) => p.a !== 0 && p.b !== 0)
            .map((p) => `${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`),
        );
        for (const { tiles, touches } of groups) {
          if (touches.includes(0)) continue;
          const where = pointAt(landing, tiles[0] as number);
          expect(touches.length, `${landing.name} (${where.x}, ${where.y})`).toBeGreaterThan(0);
          expect(touches.length, `${landing.name} (${where.x}, ${where.y})`).toBeLessThan(3);
          if (touches.length === 2) joinedBy.add(touches.join("-"));
          else
            expect(
              landing.passages.some(
                (p) => p.kind === "open" && (p.a === touches[0] || p.b === touches[0]),
              ),
            ).toBe(true);
        }
        expect([...joinedBy].sort()).toEqual([...pairs].sort());
        // And each gate between two pockets does join its two.
        for (const p of landing.passages.filter((q) => q.a !== 0 && q.b !== 0)) {
          const gate = groups.find((g) => g.tiles.includes(index(landing, p)));
          expect(gate?.touches).toEqual([Math.min(p.a, p.b), Math.max(p.a, p.b)]);
        }
      }
    });

    it(`${key}: a river is crossed only by its bridge and its fords, and an ash waste has none`, () => {
      let rivers = 0;
      let wet = 0;
      for (const landing of landings[key]) {
        const over = landing.passages.filter((p) => p.kind === "bridge" || p.kind === "ford");
        if (landing.biome === "ash_waste") {
          expect(over).toHaveLength(0);
          expect(landing.tiles.some((t) => TERRAINS[t] === "water")).toBe(false);
          continue;
        }
        wet++;
        if (over.length === 0) {
          // No river only where every pocket opens onto the yard: the strip
          // joins them all, so no branch of the tree can be the far bank.
          const yard = new Set(yardPockets(landing));
          expect(
            landing.districts.slice(1).every((d) => yard.has(d.id)),
            landing.name,
          ).toBe(true);
          continue;
        }
        rivers++;
        expect(over.filter((p) => p.kind === "bridge")).toHaveLength(1);
        expect(over.filter((p) => p.kind === "bridge")[0]?.tree).toBe(true);
        expect(over.filter((p) => p.kind === "ford").length).toBeLessThanOrEqual(spec.fords);
        for (const p of over.filter((q) => q.kind === "ford")) expect(p.tree).toBe(false);
        expect(landing.tiles.some((t) => TERRAINS[t] === "water")).toBe(true);
        // Without them, some districts cannot be reached at all.
        const dry = stepsFromCity(landing, (kind) => kind === "bridge" || kind === "ford");
        expect(dry.some((steps) => steps === -1)).toBe(true);
        expect(dry.filter((steps) => steps !== -1).length).toBeGreaterThan(1);
      }
      // Every wet landing of the long run's 300 a size has its river.
      console.log(`rivers ${key}: ${rivers} of ${wet} wet landings`);
      expect(rivers * 100).toBeGreaterThanOrEqual(wet * 99);
    });

    it(`${key}: the rim is two tiles of barrier, broken by one gap on each side`, () => {
      for (const landing of landings[key]) {
        const { width, height } = landing;
        const depth = (x: number, y: number): number =>
          Math.min(x, y, width - 1 - x, height - 1 - y);
        const gapTiles = new Set(
          landing.entries.flatMap((e) => e.gap.map((t) => index(landing, t))),
        );
        expect(gapTiles.size).toBe(landing.entries.reduce((n, e) => n + e.gap.length, 0));
        for (let i = 0; i < landing.tiles.length; i++) {
          const { x, y } = pointAt(landing, i);
          if (depth(x, y) >= RIM) continue;
          if (isWalkable(landing, x, y) !== gapTiles.has(i))
            throw new Error(`${landing.name}: rim tile (${x}, ${y}) is wrong`);
        }
        expect(landing.entries.map((e) => e.edge)).toEqual([...EDGES]);
        for (const entry of landing.entries) {
          const side = EDGES.indexOf(entry.edge);
          /** How far in from the entry's own side, and how far along it. */
          const inward = (t: Point): number =>
            [t.y, width - 1 - t.x, height - 1 - t.y, t.x][side] as number;
          const along = (t: Point): number => (side % 2 === 0 ? t.x : t.y);
          expect(inward(entry)).toBe(0);
          // Two deep and two or three wide, centred on the entry.
          const wide = entry.gap.length / 2;
          expect([2, 3]).toContain(wide);
          for (const t of entry.gap) {
            expect(inward(t)).toBeLessThan(RIM);
            expect(Math.abs(along(t) - along(entry))).toBeLessThanOrEqual(1);
            expect(landing.districtAt[index(landing, t)]).toBe(entry.district);
          }
          expect(new Set(entry.gap.map(along)).size).toBe(wide);
          // It opens into its district's ground, not into a border, and never
          // straight onto the city's.
          const inner = entry.path[RIM] as Point;
          expect(inward(inner)).toBe(RIM);
          expect(landing.districtAt[index(landing, inner)]).toBe(entry.district);
          expect(entry.district).not.toBe(0);
        }
        // The four gaps lead into the ground of at least two districts.
        expect(new Set(landing.entries.map((e) => e.district)).size).toBeGreaterThan(1);
      }
    });

    it(`${key}: open ground ends in a land-shaped edge, in bays that swing a long side's whole depth`, () => {
      for (const landing of landings[key]) {
        const { width: W, height: H } = landing;
        // Past the land's edge is the rim and the woods, water and rock in from it, and nothing
        // anyone walks on; every rim tile but the gaps is past it.
        for (let i = 0; i < landing.tiles.length; i++) {
          const { x, y } = pointAt(landing, i);
          if (landing.outside[i]) expect(isWalkable(landing, x, y)).toBe(false);
          else if (Math.min(x, y, W - 1 - x, H - 1 - y) < RIM)
            expect(isWalkable(landing, x, y)).toBe(true);
        }
        for (const side of [0, 1, 2, 3]) {
          const across = side % 2 === 0 ? W : H;
          const deep = side % 2 === 0 ? H : W;
          /** How far in from the side the first tile short of the land's edge is down the line at `a`; -1 if none is within half the map. */
          const firstIn = (a: number): number => {
            for (let k = 0; k < deep / 2; k++) {
              const [x, y] = [
                [a, k],
                [W - 1 - k, a],
                [a, H - 1 - k],
                [k, a],
              ][side] as [number, number];
              if (!landing.outside[y * W + x]) return k;
            }
            return -1;
          };
          // Away from the corners, where the next side's edge runs in across this one's.
          const depths: number[] = [];
          for (let a = RIM + EDGE_MOST + 1; a < across - RIM - EDGE_MOST - 1; a++) {
            const k = firstIn(a);
            if (k !== -1) depths.push(k - RIM);
          }
          const what = `${landing.name}, side ${side}`;
          // It runs in and out by several tiles, not a tile either way of a line.
          const deepest = Math.max(...depths);
          expect(deepest - Math.min(...depths), what).toBeGreaterThanOrEqual(6);
          // A long side has bays as wide as BAY_MEAN or wider: averaged over that many places,
          // its depth still swings three fifths of the deepest it reaches. A short side holds a
          // bay or two and its gap's, which take most of it, so it is not held to this.
          if (side % 2 === 1) continue;
          const means: number[] = [];
          for (let a = 0; a + BAY_MEAN <= depths.length; a++)
            means.push(depths.slice(a, a + BAY_MEAN).reduce((s, k) => s + k, 0) / BAY_MEAN);
          expect(5 * (Math.max(...means) - Math.min(...means)), what).toBeGreaterThanOrEqual(
            3 * deepest,
          );
        }
      }
    });

    it(`${key}: the horde's front comes in at each gap and has a known way to the hull`, () => {
      for (const landing of landings[key]) {
        expect(landing.entries).toHaveLength(4);
        expect(new Set(landing.entries.map((e) => index(landing, e))).size).toBe(4);
        for (const entry of landing.entries) {
          expect(entry.route[0]).toBe(entry.district);
          expect(entry.route.at(-1)).toBe(0);
          expect(entry.passages).toHaveLength(entry.route.length - 1);
          entry.passages.forEach((id, n) => {
            const p = landing.passages[id] as (typeof landing.passages)[0];
            expect([p.a, p.b].sort()).toEqual([entry.route[n], entry.route[n + 1]].sort());
          });
          // The path: from the entry to the ramp, a step at a time, on ground a monster may stand on.
          expect(entry.path[0]).toEqual({ x: entry.x, y: entry.y });
          expect(entry.path.at(-1)).toEqual(landing.ramp);
          entry.path.forEach((t, n) => {
            expect(isWalkable(landing, t.x, t.y)).toBe(true);
            const district = landing.districtAt[index(landing, t)] as number;
            if (district !== -1) expect(entry.route).toContain(district);
            if (n === 0) return;
            const before = entry.path[n - 1] as Point;
            expect(Math.abs(t.x - before.x) + Math.abs(t.y - before.y)).toBe(1);
            if (n < entry.path.length - 1) expect(terrainAt(landing, t.x, t.y)).not.toBe("camp");
          });
        }
      }
    });
  }
});

describe("generateLanding: every landing in the sweep", { timeout: SWEEP_TIMEOUT }, () => {
  it("has the sizes, cities and counts of the slice's spec", () => {
    expect(KEYS.map((key) => [specOf(key).width, specOf(key).height])).toEqual([
      [148, 83],
      [160, 90],
      [176, 99],
      [160, 90],
      [176, 99],
      [184, 104],
    ]);
    expect(CITIES[1]).toEqual({
      hull: [26, 8],
      feet: [34, 18],
      clear: 2,
      lee: 16,
      tall: [
        [0, 3],
        [12, 3],
      ],
      tallRows: 30,
    });
    expect(CITIES[2]).toEqual({
      hull: [30, 8],
      feet: [38, 18],
      clear: 4,
      lee: 16,
      tall: [
        [0, 3],
        [14, 3],
      ],
      tallRows: 30,
    });
    expect([yardOf(CITIES[1]), yardOf(CITIES[2])]).toEqual([
      [38, 33],
      [46, 37],
    ]);
    // Dens by 3,000 tiles to the nearest; caches by 5,000, one at least.
    expect(KEYS.map((key) => [densOf(specOf(key)), cachesOf(specOf(key))])).toEqual([
      [4, 2],
      [5, 3],
      [6, 3],
      [5, 3],
      [6, 3],
      [6, 4],
    ]);
    expect([RAMP_WIDTH, RIM, RAMP_CLEAR, YARD_LEVEL, STRIP, YARD_CORNER]).toEqual([
      3, 2, 12, 5, 2, 3,
    ]);
    expect(FAR_STEP).toEqual({ small: 7, medium: 10, large: 15 });
    // Scrap piles by 500 tiles and seams by 700, rounded down; shrines by 9,000
    // to the nearest, one at least, and wrecks by 9,000 rounded down.
    expect(
      KEYS.map((key) => [
        pilesOf(specOf(key)),
        seamsOf(specOf(key)),
        shrinesOf(specOf(key)),
        wrecksOf(specOf(key)),
      ]),
    ).toEqual([
      [24, 17, 1, 1],
      [28, 20, 2, 1],
      [34, 24, 2, 1],
      [28, 20, 2, 1],
      [34, 24, 2, 1],
      [38, 27, 2, 2],
    ]);
  });

  it("has the levels landingLevels gives for its input, from the yard's to the far level", () => {
    for (const key of KEYS)
      landings[key].forEach((landing, n) => {
        const levels = landing.districts.map((d) => d.level);
        const { far: _, ...open } = input(key, n);
        expect([Math.min(...levels), Math.max(...levels)]).toEqual(landingLevels(input(key, n)));
        // Without a far level, the class's step over the level.
        expect(landingLevels(open)[1]).toBe(
          Math.min(MAX_LEVEL, open.level + FAR_STEP[OF[key].size]),
        );
      });
    for (const landing of Object.values(worked).flat()) {
      const levels = landing.districts.map((d) => d.level);
      const { seed, size, biome, level, far } = landing;
      expect([Math.min(...levels), Math.max(...levels)]).toEqual(
        landingLevels({ seed, size, biome, level, far }),
      );
    }
  });

  // The layout is connected by construction (the proof sketch at the top of
  // landing.ts), so this is a small guard against a change that breaks it,
  // not a search for the cases where it fails.
  it("can reach every walkable tile from the ramp, and every one but camp without camp ground", () => {
    for (const key of KEYS) {
      for (const landing of landings[key].slice(0, 4)) {
        const walkable = walkableCount(landing);
        expect(walks(landing).size, landing.name).toBe(walkable);
        const camp = landing.tiles.filter((t) => TERRAINS[t] === "camp").length;
        // Without camp: everything else, and the ramp the walk starts on.
        expect(walks(landing, false).size, landing.name).toBe(walkable - camp + 1);
        // A landing is mostly ground to walk on.
        expect(walkable * 100).toBeGreaterThan(landing.tiles.length * 50);
      }
    }
  });

  for (const key of KEYS) {
    const spec = specOf(key);
    const shape = CITIES[OF[key].city];
    const [yardW, yardH] = yardOf(shape);

    it(`${key}: is ${spec.width} by ${spec.height} with known terrain only`, () => {
      for (const landing of landings[key]) {
        expect([landing.width, landing.height]).toEqual([spec.width, spec.height]);
        expect(landing.citySize).toBe(OF[key].city);
        expect(landing.size).toBe(OF[key].size);
        expect(landing.tiles).toHaveLength(spec.width * spec.height);
        expect(landing.districtAt).toHaveLength(spec.width * spec.height);
        expect(landing.ground).toHaveLength(spec.width * spec.height);
        expect(landing.tiles.findIndex((t) => TERRAINS[t] === undefined)).toBe(-1);
      }
    });

    it(`${key}: the city's ground is the bubble's footprint in the middle, the hull on camp in its middle, its ramp three wide`, () => {
      for (const landing of landings[key]) {
        const { city, ramp, width, height } = landing;
        expect([city.width, city.height]).toEqual(shape.hull);
        for (let y = city.y; y < city.y + city.height; y++) {
          for (let x = city.x; x < city.x + city.width; x++) {
            expect(terrainAt(landing, x, y)).toBe("camp");
            expect(landing.districtAt[index(landing, { x, y })]).toBe(0);
          }
        }
        const side = EDGES.indexOf(landing.rampSide);
        const [toX, toY] = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ][side] as [number, number];
        // The city's district is the hull, the lee and the feet, and 2 or 4
        // tiles round them: 38 by 33 or 46 by 37.
        const home = (landing.districts[0] as Landing["districts"][0]).bounds;
        expect([home.width, home.height]).toEqual([yardW, yardH]);
        // It is centred on the map; to half a tile where one of the two lengths
        // is odd and the other even. The hull is centred across it, with the
        // lee's 16 rows and the clearance north of it and the feet's 5 south.
        const centred = (x: number, y: number, w: number, h: number): void => {
          expect(Math.abs(2 * x + w - width), landing.name).toBeLessThanOrEqual((width + w) % 2);
          expect(Math.abs(2 * y + h - height), landing.name).toBeLessThanOrEqual((height + h) % 2);
        };
        centred(home.x, home.y, home.width, home.height);
        expect(2 * (city.x - home.x) + city.width).toBe(home.width);
        expect(city.y - home.y).toBe(shape.lee + shape.clear);
        expect(home.y + home.height - city.y - city.height).toBe(5 + shape.clear);
        // All of it but its outermost tiles is the city's own, and open but for the lee.
        for (let y = home.y + 1; y < home.y + home.height - 1; y++) {
          for (let x = home.x + 1; x < home.x + home.width - 1; x++) {
            expect(landing.districtAt[index(landing, { x, y })]).toBe(0);
            expect(isWalkable(landing, x, y) || terrainAt(landing, x, y) === "lee").toBe(true);
          }
        }
        // Two tiles out from the middle of its side of the hull.
        if (toX !== 0) expect(ramp.y).toBe(city.y + (city.height >> 1));
        if (toY !== 0) expect(ramp.x).toBe(city.x + (city.width >> 1));
        if (toX > 0) expect(ramp.x).toBe(city.x + city.width + 1);
        if (toX < 0) expect(ramp.x).toBe(city.x - 2);
        if (toY > 0) expect(ramp.y).toBe(city.y + city.height + 1);
        if (toY < 0) expect(ramp.y).toBe(city.y - 2);
        // The ramp: its foot and the tile behind it, and the same on either side.
        for (const along of [-1, 0, 1]) {
          for (const back of [0, 1]) {
            const x = ramp.x - back * toX + along * Math.abs(toY);
            const y = ramp.y - back * toY + along * Math.abs(toX);
            expect(terrainAt(landing, x, y)).toBe("camp");
          }
        }
        // Open ground of the city's in front of the ramp, short of the city's
        // outermost tile: two tiles at the least.
        expect(landing.rampSide).not.toBe("north");
        const apron =
          toX !== 0 ? (yardW - city.width) >> 1 : home.y + home.height - city.y - city.height;
        expect(apron - 3).toBeGreaterThanOrEqual(2);
        for (let k = 1; k <= apron - 3; k++) {
          const [x, y] = [ramp.x + k * toX, ramp.y + k * toY];
          expect(terrainAt(landing, x, y)).not.toBe("camp");
          expect(isWalkable(landing, x, y)).toBe(true);
          expect(landing.districtAt[index(landing, { x, y })]).toBe(0);
        }
      }
    });

    it(`${key}: the yard is the bubble's footprint to the tile, its corners rounded on a radius of ${YARD_CORNER}`, () => {
      // In half tiles: a tile's centre is at 2u + 1, and it is in the yard when
      // it is within the radius of the box shrunk by the radius.
      const r = 2 * YARD_CORNER;
      for (const landing of landings[key]) {
        const home = (landing.districts[0] as Landing["districts"][0]).bounds;
        let count = 0;
        for (let i = 0; i < landing.tiles.length; i++) {
          const { x, y } = pointAt(landing, i);
          const [u, v] = [x - home.x, y - home.y];
          const [px, py] = [2 * u + 1, 2 * v + 1];
          const dx = Math.max(0, r - px, px - (2 * yardW - r));
          const dy = Math.max(0, r - py, py - (2 * yardH - r));
          const inside = u >= 0 && v >= 0 && u < yardW && v < yardH && dx * dx + dy * dy <= r * r;
          if (inside !== (landing.districtAt[i] === 0))
            throw new Error(`${landing.name}: (${x}, ${y}) is wrong for the yard`);
          if (inside) count++;
        }
        // A tile off each corner.
        expect(count).toBe(yardW * yardH - 4);
      }
    });

    it(`${key}: the strip round the yard is open ground all round, and every pocket beside it opens onto it`, () => {
      const edges: number[] = [];
      for (const landing of landings[key]) {
        const near = fromYard(landing);
        const yardLevel = landing.districts[0]?.level;
        const beside = new Set(yardPockets(landing));
        const touching = new Set<number>();
        const lee = (i: number): boolean => TERRAINS[landing.tiles[i] as number] === "lee";
        for (let i = 0; i < landing.tiles.length; i++) {
          const { x, y } = pointAt(landing, i);
          const steps = near[i] as number;
          const d = landing.districtAt[i] as number;
          // The strip between the tall things is closed with the lee, and what
          // lies beside it there is no yard pocket's.
          const besideOpen = NEIGHBOURS.some(([dx, dy]) => {
            const j = index(landing, { x: x + dx, y: y + dy });
            return near[j] === STRIP && !lee(j);
          });
          if (lee(i)) continue;
          if (steps >= 1 && steps <= STRIP) {
            // Walkable, off the camp, in no district, at the yard's level.
            if (
              !isWalkable(landing, x, y) ||
              terrainAt(landing, x, y) === "camp" ||
              d !== -1 ||
              landing.ground[i] !== yardLevel
            )
              throw new Error(`${landing.name}: strip tile (${x}, ${y}) is not open ground`);
          } else if (steps === STRIP + 1 && d !== -1 && besideOpen) {
            // Beside the strip: a border, or ground of a pocket with a passage to the yard.
            if (!beside.has(d))
              throw new Error(`${landing.name}: pocket ${d} reaches the strip at (${x}, ${y})`);
            touching.add(d);
          }
        }
        expect([...touching].sort((a, b) => a - b)).toEqual([...beside]);
        // Each of those passages is open and on the tree, with its gate in the strip.
        for (const p of landing.passages.filter((q) => q.a === 0 || q.b === 0)) {
          expect(p.kind).toBe("open");
          expect(p.tree).toBe(true);
          for (const t of p.tiles) expect(near[index(landing, t)]).toBeLessThanOrEqual(STRIP);
        }
        // The bubble's edge: every open tile of the yard beside ground that is
        // not the yard's has walkable ground outside it, or the lee.
        let edge = 0;
        for (let i = 0; i < landing.tiles.length; i++) {
          if (landing.districtAt[i] !== 0 || lee(i)) continue;
          const { x, y } = pointAt(landing, i);
          const out = NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter(
            (q) => landing.districtAt[index(landing, q)] !== 0,
          );
          if (out.length === 0) continue;
          for (const q of out)
            expect(isWalkable(landing, q.x, q.y) || lee(index(landing, q))).toBe(true);
          if (out.some((q) => isWalkable(landing, q.x, q.y))) edge++;
        }
        edges.push(edge);
      }
      console.log(`the bubble's edge ${key}: ${median(edges)} tiles with ground outside them`);
      expect(Math.min(...edges)).toBeGreaterThanOrEqual(60);
    });

    it(`${key}: the wall's stations are the tiles two steps' walk out of the yard, in tile order, each more than a tile from the ones before`, () => {
      const counts: number[] = [];
      for (const landing of landings[key]) {
        const walk = walksFrom(
          landing,
          landing.districtAt.flatMap((d, i) =>
            d === 0 && TERRAINS[landing.tiles[i] as number] !== "lee" ? [pointAt(landing, i)] : [],
          ),
          false,
        );
        const near = fromYard(landing);
        const stations: Point[] = [];
        for (let i = 0; i < landing.tiles.length; i++) {
          if (walk.get(i) !== STRIP) continue;
          const p = pointAt(landing, i);
          if (stations.every((s) => cheb(s, p) > 1)) stations.push(p);
        }
        expect(landing.stations, landing.name).toEqual(stations);
        // On the strip's outer row, and no two within a tile of each other.
        expect(landing.stations.filter((s) => near[index(landing, s)] !== STRIP)).toEqual([]);
        for (const s of landing.stations)
          for (const t of landing.stations)
            if (s !== t && cheb(s, t) <= 1)
              throw new Error(`${landing.name}: stations at (${s.x}, ${s.y}) and (${t.x}, ${t.y})`);
        counts.push(stations.length);
      }
      console.log(
        `stations ${key}: median ${median(counts)}, ${Math.min(...counts)} to ${Math.max(...counts)}`,
      );
      expect(Math.min(...counts)).toBeGreaterThanOrEqual(OF[key].city === 1 ? 30 : 38);
    });

    it(`${key}: every pocket is bounded on two sides or more`, () => {
      // A side of a pocket, by EDGES, is its tiles whose next tile that way is
      // not the pocket's. It is bounded when at least half of those next tiles
      // are barrier, the map's edge or the gate of a passage between two
      // pockets that is not open. Counting every gate as open gives the
      // stricter count, which is printed.
      let strict = 0;
      let pockets = 0;
      for (const landing of landings[key]) {
        const n = landing.districts.length;
        const gates = new Set(
          landing.passages
            .filter((p) => p.a !== 0 && p.b !== 0 && p.kind !== "open")
            .flatMap((p) => p.tiles.map((t) => index(landing, t))),
        );
        const all: number[] = new Array(4 * n).fill(0);
        const shut: number[] = new Array(4 * n).fill(0);
        const blocked: number[] = new Array(4 * n).fill(0);
        const bump = (list: number[], at: number): void => {
          list[at] = (list[at] as number) + 1;
        };
        for (let i = 0; i < landing.tiles.length; i++) {
          const d = landing.districtAt[i] as number;
          if (d < 1) continue;
          const { x, y } = pointAt(landing, i);
          NEIGHBOURS.forEach(([dx, dy], k) => {
            const [nx, ny] = [x + dx, y + dy];
            const onMap = nx >= 0 && ny >= 0 && nx < landing.width && ny < landing.height;
            const j = onMap ? index(landing, { x: nx, y: ny }) : -1;
            if (onMap && landing.districtAt[j] === d) return;
            bump(all, 4 * d + k);
            const walkable = onMap && isWalkable(landing, nx, ny);
            if (!walkable || gates.has(j)) bump(shut, 4 * d + k);
            if (!walkable) bump(blocked, 4 * d + k);
          });
        }
        for (let d = 1; d < n; d++) {
          const sides = (count: number[]): number =>
            [0, 1, 2, 3].filter(
              (k) => 2 * (count[4 * d + k] as number) >= (all[4 * d + k] as number),
            ).length;
          if (sides(shut) < 2)
            throw new Error(`${landing.name}: pocket ${d} is bounded on ${sides(shut)} sides`);
          pockets++;
          if (sides(blocked) >= 2) strict++;
        }
      }
      console.log(
        `edging ${key}: every pocket bounded on two sides; ${strict} of ${pockets} with gates counted open`,
      );
    });

    it(`${key}: nothing but the city's open ground, camp and ramp lies under the drawn legs`, () => {
      for (const landing of landings[key]) {
        const { city, legs } = landing;
        // Centred on the hull: 19 by 12 or 21 by 14.
        expect(legs).toEqual({
          x: city.x - ((shape.feet[0] - shape.hull[0]) >> 1),
          y: city.y - ((shape.feet[1] - shape.hull[1]) >> 1),
          width: shape.feet[0],
          height: shape.feet[1],
        });
        const under = (p: Point): boolean =>
          p.x >= legs.x && p.y >= legs.y && p.x < legs.x + legs.width && p.y < legs.y + legs.height;
        // The far feet stand in the lee.
        for (let y = legs.y; y < legs.y + legs.height; y++) {
          for (let x = legs.x; x < legs.x + legs.width; x++) {
            const where = `${landing.name} (${x}, ${y})`;
            expect(landing.districtAt[index(landing, { x, y })], where).toBe(0);
            expect(isWalkable(landing, x, y) || terrainAt(landing, x, y) === "lee", where).toBe(
              true,
            );
          }
        }
        const things = [
          ...standing(landing),
          ...landing.entries.flatMap((e) => e.gap),
          ...landing.passages.flatMap((p) => p.tiles),
        ];
        expect(things.filter(under), landing.name).toEqual([]);
      }
    });

    it(`${key}: has pockets on every side of the city's ground`, () => {
      for (const landing of landings[key]) {
        const { width, height } = landing;
        const home = (landing.districts[0] as Landing["districts"][0]).bounds;
        // The strip straight across each side, from the city's ground to the rim, in EDGES order.
        const strips = [
          [home.x, RIM, home.x + home.width, home.y],
          [home.x + home.width, home.y, width - RIM, home.y + home.height],
          [home.x, home.y + home.height, home.x + home.width, height - RIM],
          [RIM, home.y, home.x, home.y + home.height],
        ] as const;
        strips.forEach(([x0, y0, x1, y1], side) => {
          const where = `${landing.name} ${EDGES[side]}`;
          // At least a block deep.
          expect(Math.min(x1 - x0, y1 - y0), where).toBeGreaterThanOrEqual(4);
          // Ground of another district there, more than a block's worth.
          let open = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const district = landing.districtAt[index(landing, { x, y })] as number;
              if (district > 0 && isWalkable(landing, x, y)) open++;
            }
          }
          expect(open, where).toBeGreaterThanOrEqual(16);
        });
      }
    });

    it(`${key}: each pocket has one level, which never falls along the walk out of the yard`, () => {
      for (const [n, landing] of landings[key].entries()) {
        const given = input(key, n);
        const { level, far } = given;
        expect([landing.level, landing.far]).toEqual([level, far]);
        const third = Math.max(1, Math.floor(level / 3));
        const levelOf = landing.districts.map((d) => d.level);
        // The yard is a third of the level, and 5 at most.
        expect(levelOf[0]).toBe(Math.min(YARD_LEVEL, third));
        // Every tile of a district has its level; a barrier and the lee have none.
        landing.ground.forEach((g, i) => {
          const d = landing.districtAt[i] as number;
          const { x, y } = pointAt(landing, i);
          if (TERRAINS[landing.tiles[i] as number] === "lee") expect(g).toBe(-1);
          else if (d !== -1) expect(g).toBe(levelOf[d]);
          else if (!isWalkable(landing, x, y)) expect(g).toBe(-1);
        });
        // A gate or an opened border has the lower level of the districts beside it.
        for (const p of landing.passages) {
          for (const t of p.tiles)
            expect(landing.ground[index(landing, t)]).toBe(
              Math.min(levelOf[p.a] as number, levelOf[p.b] as number),
            );
        }
        for (const { tiles, touches } of crossings(landing)) {
          if (touches.length !== 2) continue;
          const low = Math.min(...touches.map((d) => levelOf[d] as number));
          for (const t of tiles) expect(landing.ground[t]).toBe(low);
        }
        // By the order of the walk: ring 1 steps up from a third of the level,
        // ring 2 is at it, ring 3 steps up to the far level and the rest are at it.
        const order = walkOrder(landing, walkOut(landing));
        const ring = (r: number): number[] => order.filter((d) => landing.districts[d]?.ring === r);
        ring(1).forEach((d, k, list) => {
          expect(levelOf[d]).toBe(third + Math.floor(((level - third) * k) / list.length));
        });
        for (const d of ring(2)) expect(levelOf[d]).toBe(level);
        const outmost = ring(3);
        const climb = Math.min(
          outmost.length,
          Math.max(Math.ceil(outmost.length / 2), Math.ceil((far - level) / 10)),
        );
        outmost.forEach((d, k) => {
          expect(levelOf[d]).toBe(
            k < climb ? level + Math.floor(((far - level) * (k + 1)) / climb) : far,
          );
        });
        expect(levelOf[order.at(-1) as number]).toBe(far);
        order.forEach((d, k) => {
          if (k > 0)
            expect(levelOf[d]).toBeGreaterThanOrEqual(levelOf[order[k - 1] as number] as number);
        });
      }
    });

    it(`${key}: at section 1's worked levels, the yard is 5 or less and ring 3 steps 10 levels or less`, () => {
      const { level, far } = WORKED[key];
      for (const landing of worked[key]) {
        expect(landing.districts[0]?.level).toBeLessThanOrEqual(5);
        const order = walkOrder(landing, walkOut(landing));
        const levels = order.map((d) => landing.districts[d]?.level as number);
        const third = levels.filter((_, k) => landing.districts[order[k] as number]?.ring === 3);
        [level, ...third].forEach((v, k, list) => {
          if (k > 0) expect(v - (list[k - 1] as number)).toBeLessThanOrEqual(10);
        });
        expect(third.at(-1)).toBe(far);
        // The first den is at the far level, and no pocket holds two.
        expect(landing.dens[0]?.level).toBe(far);
        expect(new Set(landing.dens.map((d) => d.district)).size).toBe(landing.dens.length);
      }
    });

    it(`${key}: dens are aimed at ring 3's levels from the far level down, one a pocket, lettered by the walk from the ramp`, () => {
      const own = densOf(spec);
      let aimed = 0;
      let aimedExactly = 0;
      for (const [n, landing] of landings[key].entries()) {
        const extra = extraOf(key, n).dens;
        // The pockets a den could stand in: those with a clear tile once the
        // piles and seams stood. Another pocket's den is never within a tile of one.
        const room = roomIn(landing, [...landing.piles, ...landing.seams]);
        // The size's own and the caller's, one a pocket at most.
        const asked = Math.min(own + extra, room.size);
        expect(new Set(landing.dens.map((d) => d.district)).size).toBe(landing.dens.length);
        // Then one at the landing's level if no den within DEN_NEAR of it has
        // room for a post in its pocket: at the level nearest the landing's of
        // a pocket with no den that keeps room for a post beside it.
        const before = landing.dens.slice(0, asked);
        const stoodThen = [...landing.piles, ...landing.seams, ...before];
        const posted = new Set(
          landing.tiles.flatMap((_, i) => {
            const p = pointAt(landing, i);
            return inner(landing, p) && !stoodThen.some((s) => cheb(s, p) <= 1)
              ? [landing.districtAt[i] as number]
              : [];
          }),
        );
        const near = before.some(
          (d) => Math.abs(d.level - landing.level) <= DEN_NEAR && posted.has(d.district),
        );
        const could = near ? new Map<number, Point[]>() : levelDenRoom(landing, stoodThen, before);
        expect(landing.dens, landing.name).toHaveLength(asked + (could.size > 0 ? 1 : 0));
        if (could.size > 0) {
          const added = landing.dens[asked] as Stand & { level: number };
          const gap = (d: number): number =>
            Math.abs((landing.districts[d]?.level as number) - landing.level);
          expect(gap(added.district), landing.name).toBe(Math.min(...[...could.keys()].map(gap)));
          expect(could.get(added.district)?.some((p) => cheb(p, added) === 0)).toBe(true);
        }
        // The own dens aimed at ring 3's levels, from the far level down, one a
        // level: each at the level nearest its aim of a pocket with room and no den.
        const aims = [
          ...new Set(landing.districts.filter((d) => d.ring === 3).map((d) => d.level)),
        ].sort((p, q) => q - p);
        aims.slice(0, own).forEach((aim, k) => {
          const before = new Set(landing.dens.slice(0, k).map((d) => d.district));
          const nearest = Math.min(
            ...[...room]
              .filter((d) => !before.has(d))
              .map((d) => Math.abs((landing.districts[d]?.level as number) - aim)),
          );
          expect(Math.abs((landing.dens[k]?.level as number) - aim), landing.name).toBe(nearest);
          if (nearest === 0) aimedExactly++;
          aimed++;
        });
        // The caller's first den: in the first pocket by the walk with room and no own den.
        if (extra > 0 && asked > own) {
          const order = walkOrder(landing, walkOut(landing));
          const owned = new Set(landing.dens.slice(0, own).map((d) => d.district));
          expect(landing.dens[own]?.district).toBe(order.find((d) => !owned.has(d) && room.has(d)));
        }
        for (const d of landing.dens) {
          expect(d.level).toBe(landing.districts[d.district]?.level);
          expect(d.elite).toBe(Math.min(landing.far, d.level + 5));
          expect(terrainAt(landing, d.x, d.y)).toBe("den");
        }
        // A to the count, by the walk from the ramp, then the lower tile.
        const walk = walks(landing, false);
        const byWalk = [...landing.dens].sort(
          (p, q) =>
            (walk.get(index(landing, p)) as number) - (walk.get(index(landing, q)) as number) ||
            index(landing, p) - index(landing, q),
        );
        expect(byWalk.map((d) => d.letter)).toEqual(
          byWalk.map((_, k) => String.fromCharCode(65 + k)),
        );
        for (const d of landing.dens) expect(d.name).toBe(`den_${d.letter.toLowerCase()}`);
        // The places a program can name: the ramp, the city and the dens.
        expect(landing.places.map((p) => p.name)).toEqual(
          ["city", "ramp", ...landing.dens.map((d) => d.name)].sort(),
        );
        for (const p of landing.places) expect(p.name).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
      }
      // Nearly always a pocket at the aim itself has room.
      console.log(`aimed dens ${key}: ${aimedExactly} of ${aimed} at their aim`);
      expect(aimedExactly * 100).toBeGreaterThanOrEqual(aimed * 90);
    });

    it(`${key}: everything a pocket holds stands on its own tile, nothing within a tile of another, the first cache at the far level`, () => {
      const densIn = [0, 0, 0, 0];
      let farCaches = 0;
      const boons = new Set<string>();
      for (const [n, landing] of landings[key].entries()) {
        const extra = extraOf(key, n);
        expect(landing.caches).toHaveLength(cachesOf(spec) + extra.caches);
        // Section 1's counts, by the landing's tiles.
        expect(landing.piles).toHaveLength(pilesOf(spec));
        expect(landing.seams).toHaveLength(seamsOf(spec));
        expect(landing.shrines, landing.name).toHaveLength(shrinesOf(spec));
        expect(landing.wrecks, landing.name).toHaveLength(wrecksOf(spec));
        // A pocket's piles stand within GROUP tiles of its first pile, and its
        // seams within GROUP of its first seam.
        for (const list of [landing.piles, landing.seams]) {
          const first = new Map<number, Point>();
          for (const s of list) {
            const a = first.get(s.district);
            if (a === undefined) first.set(s.district, s);
            else expect(cheb(a, s), `${landing.name} (${s.x}, ${s.y})`).toBeLessThanOrEqual(GROUP);
          }
        }
        // The first cache: at the level nearest the far level of a pocket with room.
        const room = roomIn(landing, [...landing.piles, ...landing.seams, ...landing.dens]);
        const nearest = Math.min(
          ...[...room].map((d) => landing.far - (landing.districts[d]?.level as number)),
        );
        expect(landing.far - (landing.caches[0]?.level as number), landing.name).toBe(nearest);
        if (nearest === 0) farCaches++;
        const all = standing(landing);
        for (const s of all) {
          const where = `${landing.name} (${s.x}, ${s.y})`;
          expect(isWalkable(landing, s.x, s.y), where).toBe(true);
          expect(s.district).not.toBe(0);
          expect(landing.districtAt[index(landing, s)], where).toBe(s.district);
          expect(s.ring).toBe(landing.districts[s.district]?.ring);
          expect([1, 2, 3]).toContain(s.ring);
          // More than RAMP_CLEAR tiles from the ramp, and nothing else within a tile.
          expect(
            Math.abs(s.x - landing.ramp.x) + Math.abs(s.y - landing.ramp.y),
            where,
          ).toBeGreaterThan(RAMP_CLEAR);
          for (const t of all)
            if (t !== s && cheb(s, t) <= 1) throw new Error(`${where} is crowded`);
        }
        // A den, a cache, a shrine or a wreck: on a tile whose eight neighbours
        // are its pocket's ground, which is room for its guard.
        const guarded = [...landing.dens, ...landing.caches, ...landing.shrines, ...landing.wrecks];
        for (const s of guarded)
          expect(inner(landing, s), `${landing.name} (${s.x}, ${s.y})`).toBe(true);
        // Shrines, then wrecks, go to a pocket that holds no den, cache, shrine
        // or wreck yet while one has room.
        const before: Point[] = [...landing.dens, ...landing.caches];
        for (const s of [...landing.shrines, ...landing.wrecks]) {
          const held = new Set(before.map((t) => landing.districtAt[index(landing, t)]));
          if (held.has(s.district)) {
            const free = roomIn(landing, [...landing.piles, ...landing.seams, ...before]);
            expect(
              [...free].filter((d) => !held.has(d)),
              landing.name,
            ).toEqual([]);
          }
          before.push(s);
        }
        for (const s of landing.shrines) {
          expect(BOONS).toContain(s.boon);
          boons.add(s.boon);
        }
        for (const c of landing.caches) expect(c.level).toBe(landing.districts[c.district]?.level);
        for (const d of landing.dens) densIn[d.ring] = (densIn[d.ring] as number) + 1;
      }
      // Every boon turns up.
      expect([...boons].sort()).toEqual([...BOONS].sort());
      // More dens the farther out.
      expect(densIn[3]).toBeGreaterThan(densIn[2] as number);
      // Nearly always a pocket at the far level has room for the first cache.
      console.log(`first caches ${key}: ${farCaches} of ${landings[key].length} at the far level`);
      expect(farCaches * 100).toBeGreaterThanOrEqual(landings[key].length * 90);
    });

    it(`${key}: has masses, not scattered single tiles, and worn paths`, () => {
      let blocked = 0;
      let alone = 0;
      for (const landing of landings[key]) {
        for (let y = 0; y < landing.height; y++) {
          for (let x = 0; x < landing.width; x++) {
            if (isWalkable(landing, x, y)) continue;
            blocked++;
            const touching = NEIGHBOURS.some(([dx, dy]) => {
              const [nx, ny] = [x + dx, y + dy];
              return (
                nx >= 0 &&
                ny >= 0 &&
                nx < landing.width &&
                ny < landing.height &&
                !isWalkable(landing, nx, ny)
              );
            });
            if (!touching) alone++;
          }
        }
        expect(landing.tiles.some((t) => TERRAINS[t] === "path")).toBe(true);
      }
      // A noise field would leave about half its blocked tiles alone.
      expect(alone * 100).toBeLessThan(blocked * 8);
    });
  }

  // Section 1's posts on the generator's map, at the worked levels with no
  // extra dens or caches, round everything that stands (the den at the
  // landing's level among it): medians of 179, 215, 265, 210, 257 and 286
  // over the 20 landings, the land's edge (#891) having taken a fifth to a
  // quarter of the room there was. The floors are a tenth under them.
  const POSTS: Record<Key, number> = {
    "1s": 161,
    "1m": 193,
    "1l": 238,
    "2s": 189,
    "2m": 231,
    "2l": 257,
  };
  for (const key of KEYS) {
    it(`${key}: has room for ${POSTS[key]} posts or more at the median`, () => {
      const counts = worked[key].map((l) => posts(l).length);
      console.log(
        `posts ${key}: median ${median(counts)}, ${Math.min(...counts)} to ${Math.max(...counts)}`,
      );
      expect(median(counts)).toBeGreaterThanOrEqual(POSTS[key]);
    });
  }

  it("1s: at 15 awake, every landing has a post north of the yard and one south, within its columns", () => {
    // 15 awake bring one den and one chest more, and a den at the landing's
    // level.
    for (let seed = 1; seed <= (LONG ? 20 : BIOMES.length); seed++) {
      const landing = generateLanding({
        seed,
        ...OF["1s"],
        biome: BIOMES[(seed - 1) % BIOMES.length] as Biome,
        ...WORKED["1s"],
        extraDens: 1,
        extraCaches: 1,
      });
      const yard = landing.tiles.flatMap((_, i) =>
        landing.districtAt[i] === 0 ? [pointAt(landing, i)] : [],
      );
      const [left, right] = [Math.min(...yard.map((p) => p.x)), Math.max(...yard.map((p) => p.x))];
      const [top, bottom] = [Math.min(...yard.map((p) => p.y)), Math.max(...yard.map((p) => p.y))];
      const beside = posts(landing).filter((p) => p.x >= left && p.x <= right);
      expect(beside.filter((p) => p.y < top).length, `${landing.name} north`).toBeGreaterThan(0);
      expect(beside.filter((p) => p.y > bottom).length, `${landing.name} south`).toBeGreaterThan(0);
    }
  });
});

describe("generateLanding: biomes", () => {
  it("each biome carries its element", () => {
    const elements = Object.fromEntries(
      BIOMES.map((biome) => [
        biome,
        generateLanding({ seed: 5, size: "small", biome, level: 5 }).element,
      ]),
    );
    expect(elements).toEqual({
      meadow: "none",
      pinewood: "none",
      fen: "cold",
      crags: "lightning",
      ash_waste: "fire",
    });
  });

  it("the biome picks the barriers and the cover", () => {
    /** Tiles of each terrain over the landings of one biome, out of 1000. */
    const share = (biome: Biome): Record<string, number> => {
      const counts: Record<string, number> = {};
      let total = 0;
      for (const landing of landings["2m"].filter((l) => l.biome === biome)) {
        for (const t of landing.tiles) {
          counts[TERRAINS[t] as string] = (counts[TERRAINS[t] as string] ?? 0) + 1;
          total++;
        }
      }
      return Object.fromEntries(
        Object.entries(counts).map(([terrain, n]) => [terrain, Math.round((n * 1000) / total)]),
      );
    };
    const of = (biome: Biome, terrain: string): number => share(biome)[terrain] ?? 0;
    // Round trees on a meadow, dark ones in a pinewood and a fen.
    expect(of("meadow", "tree")).toBeGreaterThan(2 * of("meadow", "dark_tree"));
    expect(of("pinewood", "dark_tree")).toBeGreaterThan(2 * of("pinewood", "tree"));
    expect(of("fen", "dark_tree")).toBeGreaterThan(of("fen", "tree"));
    // A fen is the wettest; crags and an ash waste are mostly rock; an ash waste is dry.
    // Most water is the river, whose length goes by the seed, so the fen and
    // the meadow are compared on the same seeds, where the river is the same.
    const water = (biome: Biome): number => {
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { tiles } = generateLanding({ seed, city: 2, size: "medium", biome, level: 23 });
        n += tiles.filter((t) => TERRAINS[t] === "water").length;
      }
      return n;
    };
    expect(water("fen")).toBeGreaterThan(water("meadow"));
    expect(of("crags", "rock")).toBeGreaterThan(3 * of("meadow", "rock"));
    expect(of("ash_waste", "rock")).toBeGreaterThan(3 * of("meadow", "rock"));
    expect(of("ash_waste", "water")).toBe(0);
  });

  it("a biome changes the dressing and not where the districts and gates are", () => {
    const meadow = generateLanding({ seed: 11, size: "large", biome: "meadow", level: 9 });
    const crags = generateLanding({ seed: 11, size: "large", biome: "crags", level: 9 });
    expect(crags.districts.map((d) => [d.x, d.y, d.bounds])).toEqual(
      meadow.districts.map((d) => [d.x, d.y, d.bounds]),
    );
    expect(crags.passages.map((p) => [p.a, p.b, p.tiles])).toEqual(
      meadow.passages.map((p) => [p.a, p.b, p.tiles]),
    );
    expect(crags.tiles).not.toEqual(meadow.tiles);
  });
});

describe("generateLanding: what the caller sets", () => {
  it("adds a den and a cache for each one asked for, and moves nothing in the graph or the levels", () => {
    const plain = { seed: 99, city: 2, size: "medium", biome: "pinewood", level: 20 } as const;
    const base = generateLanding(plain);
    const more = generateLanding({ ...plain, extraDens: 4, extraCaches: 3 });
    expect(more.dens).toHaveLength(base.dens.length + 4);
    expect(more.caches).toHaveLength(base.caches.length + 3);
    // The size's own dens stand where they did; their letters may move.
    expect(more.dens.slice(0, base.dens.length).map((d) => [d.x, d.y, d.level])).toEqual(
      base.dens.map((d) => [d.x, d.y, d.level]),
    );
    expect(more.districts).toEqual(base.districts);
    expect(more.passages).toEqual(base.passages);
    expect(more.ground).toEqual(base.ground);
    expect(more.piles).toEqual(base.piles);
    expect(more.seams).toEqual(base.seams);
    expect(more.stations).toEqual(base.stations);
  });

  it("stands one den a pocket and every cache asked for, at the most that may be asked, on the smallest landing", () => {
    for (let seed = 0; seed < 20; seed++) {
      const landing = generateLanding({
        seed,
        size: "small",
        biome: BIOMES[seed % BIOMES.length] as Biome,
        level: 40,
        extraDens: MAX_EXTRA,
        extraCaches: MAX_EXTRA,
      });
      // One in every pocket with room for one, or all but one where a pile or
      // a seam takes the last pocket's room.
      const room = roomIn(landing, [...landing.piles, ...landing.seams]).size;
      expect(room).toBeGreaterThanOrEqual(landing.districts.length - 2);
      expect(landing.dens).toHaveLength(room);
      expect(landing.caches).toHaveLength(cachesOf(SIZES[1].small as SizeSpec) + MAX_EXTRA);
      const stands = standing(landing).map((s) => index(landing, s));
      expect(new Set(stands).size).toBe(stands.length);
    }
  });

  it("takes the far level, and without one sets it by the class over the level", () => {
    const at = (far?: number) =>
      generateLanding({
        seed: 4,
        city: 2,
        size: "small",
        biome: "fen",
        level: 23,
        ...(far === undefined ? {} : { far }),
      });
    expect(at().far).toBe(23 + FAR_STEP.small);
    expect(at(65).far).toBe(65);
    // At the far level of the level itself, every pocket past ring 1 is at it.
    const flat = at(23);
    for (const d of flat.districts.filter((e) => e.ring >= 2)) expect(d.level).toBe(23);
    expect(generateLanding({ seed: 1, size: "large", biome: "meadow", level: 95 }).far).toBe(99);
    // The far level moves the levels and the dens, and not the graph.
    expect(at(65).districts.map((d) => [d.x, d.y, d.bounds])).toEqual(
      at(40).districts.map((d) => [d.x, d.y, d.bounds]),
    );
    expect(at(65).districts.map((d) => d.level)).not.toEqual(at(40).districts.map((d) => d.level));
  });

  it("matches section 1's worked levels on a level-23 medium landing of the second city", () => {
    // Ring 1's nine pockets at 7, 8, 10, 12, 14, 15, 17, 19 and 21, ring 2's
    // eight at 23, ring 3's eight at 32, 41, 50, 59 and 68, and 68 for the
    // last three.
    let exact = 0;
    for (const landing of worked["2m"]) {
      const order = walkOrder(landing, walkOut(landing));
      expect(order.map((d) => landing.districts[d]?.level)).toEqual([
        7, 8, 10, 12, 14, 15, 17, 19, 21, 23, 23, 23, 23, 23, 23, 23, 23, 32, 41, 50, 59, 68, 68,
        68, 68,
      ]);
      expect(landing.dens[0]?.level).toBe(68);
      exact += Number(landing.dens.map((d) => d.level).join() === "68,59,50,41,32,68,23");
    }
    // Five of the six dens at 68, 59, 50, 41 and 32 unless a pocket at one of
    // them has no room (the sweep checks the nearest is taken then), the sixth
    // spread to ring 3, and none within 5 of 23, so one more at the
    // landing's level.
    expect(exact).toBeGreaterThanOrEqual(18);
  });
});

describe("generateLanding: a den at the landing's level", { timeout: SWEEP_TIMEOUT }, () => {
  /** The landing the cycle draws for a crowd of CROWDS: its far level and its dens and chests more. */
  const crowdLanding = (key: Key, awake: 15 | 150, seed: number): Landing => {
    const { city } = OF[key];
    const crowd = CROWDS[city];
    const tiers = crowd[awake];
    const extra = Math.ceil(tiers.reduce((n, [, k]) => n + k, 0) / 15);
    const strongest = Math.max(crowd.level, ...tiers.map(([arms]) => arms));
    return generateLanding({
      seed,
      ...OF[key],
      biome: BIOMES[seed % BIOMES.length] as Biome,
      level: crowd.level,
      far: Math.min(MAX_LEVEL, strongest + FAR_STEP[OF[key].size]),
      extraDens: extra,
      extraCaches: extra,
    });
  };
  /** Whether a den within DEN_NEAR of the landing's level has a post in its pocket on the finished map. */
  const denAtLevel = (landing: Landing): boolean => {
    const posted = new Set(plateGround(landing).posts.map((p) => landing.districtAt[p]));
    return landing.dens.some(
      (d) => Math.abs(d.level - landing.level) <= DEN_NEAR && posted.has(d.district),
    );
  };

  // The gate takes seeds 1 to 3 of each size, the long run 1 to 100. The pinned
  // dens at 150 cover seeds 1 to 3 in the gate and 1 to 15 in the long run.
  const DEN_SEEDS = LONG ? 100 : 3;
  const PIN_SEEDS = LONG ? 15 : 3;
  it(`stands on seeds 1 to ${DEN_SEEDS} of every size at 15 and at 150 awake, and at 150 adds none`, () => {
    let added = 0;
    let added150 = 0;
    const at150: number[] = [];
    for (const key of KEYS) {
      for (let seed = 1; seed <= DEN_SEEDS; seed++) {
        const few = crowdLanding(key, 15, seed);
        expect(denAtLevel(few), few.name).toBe(true);
        if (few.dens.length > densOf(specOf(key)) + 1) added++;
        const many = crowdLanding(key, 150, seed);
        expect(denAtLevel(many), many.name).toBe(true);
        // At 150 the roster's ten dens more stand one a pocket; the den at
        // the landing's level would be one past them.
        if (many.dens.length > densOf(specOf(key)) + 10) added150++;
        if (seed > PIN_SEEDS) continue;
        for (const d of many.dens) at150.push(d.x, d.y, d.level, d.letter.charCodeAt(0));
        at150.push(-1);
      }
    }
    // With 15 awake it is added on the second city's landings and none of the
    // first's: the size's own dens are aimed at ring 3 and the roster's first
    // at ring 1. On the first city, at level 8, ring 3 has three or four
    // levels against four to six dens, so the rest are spread to ring 2,
    // which is at the landing's level, and ring 1, whose last pockets are
    // within 5 of it. On the second, ring 3 has five levels against five or
    // six dens, and a sixth goes back to ring 3.
    const total = KEYS.length * DEN_SEEDS;
    console.log(`den at the landing's level: added on ${added} of ${total} landings at 15`);
    expect(added).toBe(3 * DEN_SEEDS);
    expect(added150).toBe(0);
    // The dens at 150 awake on seeds 1 to 3 (gate) or 1 to 15 (long). Moved by
    // #532: the landings are four to five times larger and have a fifth of the
    // dens a tile, and again by #840's larger landings and #891's land's edge.
    // A change meant to move the dens at 150 re-pins both.
    expect(hashInts(at150)).toBe(LONG ? "834778f6cad950ef" : "e46e99f67662e4c7");
  });
});

describe("generateLanding: determinism", () => {
  it("gives the same landing for the same input, whatever was generated in between", () => {
    for (const key of KEYS) {
      const first = generateLanding(input(key, 7));
      generateLanding(input(key, 8));
      const again = generateLanding(input(key, 7));
      expect(again).toEqual(first);
      expect(hashLanding(again)).toBe(hashLanding(first));
    }
  });

  it("gives the same landings on every machine", () => {
    // Pinned. A change here without an intended reason is a determinism bug;
    // a change to the generator that is meant to move them updates them.
    // The third has no den within 5 of its level otherwise, so it gets a den
    // at the landing's level; the first and second have one already. Moved
    // by #532: the six landings of 112 by 63 to 176 by 99 in place of 52 by
    // 30 to 80 by 45, with their cuts, a fifth of the counts a tile, piles
    // and seams in groups, and nothing within 12 tiles of the ramp. Moved
    // by #840: the 26 by 8 and 30 by 8 hulls with their lee, the landings
    // of 148 by 83 to 184 by 104, and no ramp on the north. Moved by #891:
    // the land's edge of woods, water or rock in from the rim, and `outside`.
    expect(
      hashLanding(generateLanding({ seed: 1, size: "small", biome: "meadow", level: 5 })),
    ).toBe("f5bc5df84818c0dd");
    expect(
      hashLanding(generateLanding({ seed: 2, size: "large", biome: "fen", level: 12, far: 30 })),
    ).toBe("9f40365ad8c4ed8b");
    expect(
      hashLanding(
        generateLanding({
          seed: 3,
          city: 2,
          size: "medium",
          biome: "ash_waste",
          level: 30,
          far: 68,
          extraDens: 2,
        }),
      ),
    ).toBe("a75a1f54f3d0a391");
  });

  it("gives different landings for different seeds", () => {
    for (const key of KEYS) {
      expect(new Set(landings[key].map(hashLanding)).size).toBe(SEEDS);
      // The graph differs too, not only the dressing.
      const graphs = landings[key].map((l) =>
        l.passages.map((p) => `${p.a}-${p.b}-${p.x}-${p.y}`).join(" "),
      );
      expect(new Set(graphs).size).toBeGreaterThan((SEEDS * 9) / 10);
    }
  });

  it("puts the ramp on the east, south and west of the hull across seeds, and never the north", () => {
    for (const key of KEYS) {
      const sides = landings[key].map((l) => l.rampSide);
      for (const side of EDGES) {
        const count = sides.filter((s) => s === side).length;
        if (side === "north") expect(count).toBe(0);
        else expect(count).toBeGreaterThan(SEEDS * 0.1);
      }
    }
  });
});

describe("generateLanding: cost", { timeout: SWEEP_TIMEOUT }, () => {
  // Wall time depends on what else the machine is doing. Beside the other
  // test files, CI's runner has given the 1s mean 118 and 122 ms on two
  // runs, against 85 to 91 ms alone, with the generator unchanged, every size
  // moving together. So the gate and
  // the long run only print the times, and the capture workflow checks them in
  // a step of its own, with nothing else running (IDLIN_TIMED=1).
  const TIMED = process.env.IDLIN_TIMED === "1";
  it("takes a bounded time whatever the seed", { timeout: TIMED ? 300_000 : SWEEP_TIMEOUT }, () => {
    // About 1.7 times the means expected from the capture workflow's timed
    // step. It gave 85, 95, 157, 91, 144 and 166 ms on the landings of #859;
    // timed alone on one machine, the generator before #880 took 55, 59, 96,
    // 54, 107 and 113 ms and the split one (#880) 15, 19, 28, 19, 28 and 31 ms,
    // which is 23 to 46 ms at the workflow's pace. A landing is made once and
    // cached (deck.ts), and during transit a stage a tick (`landingAhead`).
    const budget: Record<Key, number> = {
      "1s": 40,
      "1m": 50,
      "1l": 70,
      "2s": 50,
      "2m": 70,
      "2l": 80,
    };
    const count = TIMED ? 100 : LONG ? 10 : 2;
    const warmup = TIMED || LONG ? 5 : 1;
    for (const key of KEYS) {
      for (let n = 0; n < warmup; n++) generateLanding(input(key, n));
      const times: number[] = [];
      for (let n = 0; n < count; n++) {
        const before = performance.now();
        generateLanding(input(key, 1000 + n));
        times.push(performance.now() - before);
      }
      const mean = times.reduce((a, b) => a + b) / count;
      const middle = median(times);
      const worst = Math.max(...times);
      console.log(
        `landing ${key}: mean ${mean.toFixed(1)} ms, median ${middle.toFixed(1)} ms, worst ${worst.toFixed(1)} ms`,
      );
      if (!TIMED) continue;
      // Soft, so that every size is timed and printed when one is over.
      expect.soft(mean, `${key} mean ms`).toBeLessThan(budget[key]);
      // No seed is far slower than the rest. A pause for garbage collection or
      // for another process falls on one run of a seed and not the next, so the
      // five slowest are timed again, and each is judged by its fastest of three.
      const slowest = times
        .map((t, n) => [t, n] as const)
        .sort((p, q) => q[0] - p[0])
        .slice(0, 5);
      for (const [, n] of slowest) {
        let fastest = Number.POSITIVE_INFINITY;
        for (let k = 0; k < 3; k++) {
          const before = performance.now();
          generateLanding(input(key, 1000 + n));
          fastest = Math.min(fastest, performance.now() - before);
        }
        expect
          .soft(fastest, `${key} seed ${1000 + n}, median ${middle.toFixed(1)}`)
          .toBeLessThan(middle * 5 + 30);
      }
    }
  });

  it("cuts 184 by 104, the largest landing planned (#418), and refuses more tiles than the growth's heap keys hold", () => {
    // The growth packs a tile index into 15 bits, so 32,768 tiles at most.
    // The sizes are fixed, so the test resizes the largest one for a moment.
    const spec = SIZES[2].large as { width: number; height: number };
    const [width, height] = [spec.width, spec.height];
    const make = (seed: number, biome: Biome) =>
      generateLanding({ seed, city: 2, size: "large", biome, level: 23, far: 73 });
    try {
      [spec.width, spec.height] = [184, 104];
      for (let seed = 1; seed <= 10; seed++) {
        const landing = make(seed, BIOMES[seed % BIOMES.length] as Biome);
        expect([landing.width, landing.height]).toEqual([184, 104]);
        // Every walkable tile can be walked to from the ramp.
        expect(walks(landing).size, landing.name).toBe(walkableCount(landing));
        // Pockets on all four sides of the city's ground.
        const sides = new Set<string>();
        for (const d of landing.districts.slice(1)) {
          const dx = d.x - landing.ramp.x;
          const dy = d.y - landing.ramp.y;
          sides.add(
            Math.abs(dx) * 104 > Math.abs(dy) * 184 ? (dx > 0 ? "e" : "w") : dy > 0 ? "s" : "n",
          );
        }
        expect(sides.size, landing.name).toBe(4);
        expect(landing.districts.length - 1, landing.name).toBeGreaterThanOrEqual(25);
      }
      [spec.width, spec.height] = [256, 128]; // 32,768 tiles
      expect(make(1, "meadow").width).toBe(256);
      [spec.width, spec.height] = [257, 128]; // 32,896 tiles
      expect(() => make(1, "meadow")).toThrow("more tiles than its growth can order");
    } finally {
      [spec.width, spec.height] = [width, height];
    }
  });

  it("refuses a size with no room for a strip of blocks on every side of the city, on every seed or none", () => {
    // The least room across: rim, block, the bubble's footprint, block, rim.
    // Up and down, the tall things' lee runs 12 rows past the yard, and a
    // block more lies between it and the rim, and the yard is centred. For the
    // first city's 38 by 33 that is 50 by 69. One tile less either way leaves
    // a strip three deep on that axis.
    const spec = SIZES[1].small as { width: number; height: number };
    const [width, height] = [spec.width, spec.height];
    const shape = CITIES[1];
    const [yardW, yardH] = yardOf(shape);
    const past = shape.tallRows - shape.lee - shape.clear;
    const [w, h] = [2 * RIM + 2 * 4 + yardW, 2 * (RIM + 4 + past) + yardH];
    expect([w, h]).toEqual([50, 69]);
    /** The ramp sides of 40 seeds on a map this size, or the refusals. */
    const sides = (x: number, y: number): string[] => {
      [spec.width, spec.height] = [x, y];
      return Array.from({ length: 40 }, (_, seed) => {
        try {
          return generateLanding({ seed, size: "small", biome: "meadow", level: 5 }).rampSide;
        } catch (error) {
          expect(String(error)).toMatch(
            /no room for blocks (on every side of the city|round the lee)/,
          );
          return "refused";
        }
      });
    };
    try {
      // At the least, every seed fits, with the ramp on each side but the north.
      expect(new Set(sides(w, h))).toEqual(new Set(["east", "south", "west"]));
      // A column short, or a row short, every seed is refused.
      expect(new Set(sides(w - 1, h))).toEqual(new Set(["refused"]));
      expect(new Set(sides(w, h - 1))).toEqual(new Set(["refused"]));
    } finally {
      [spec.width, spec.height] = [width, height];
    }
  });
});

describe("generateLanding: refuses what is not an input", () => {
  const ok = { seed: 1, size: "small", biome: "meadow", level: 5 };
  const trap = new Proxy(
    {},
    {
      get: () => {
        throw new Error("trap");
      },
      ownKeys: () => {
        throw new Error("trap");
      },
    },
  );
  const getter = Object.defineProperty({ ...ok }, "seed", {
    enumerable: true,
    get: () => {
      throw new Error("trap");
    },
  });
  const cases: [string, unknown][] = [
    ["nothing", undefined],
    ["null", null],
    ["a number", 7],
    ["a list", [1, "small", "meadow", 5]],
    ["a seed with a fraction", { ...ok, seed: 1.5 }],
    ["a seed that is not a number", { ...ok, seed: "1" }],
    ["a seed past 32 bits", { ...ok, seed: 2 ** 31 }],
    ["a seed that is NaN", { ...ok, seed: Number.NaN }],
    ["a seed that is infinite", { ...ok, seed: Number.POSITIVE_INFINITY }],
    ["a missing seed", { size: "small", biome: "meadow", level: 5 }],
    [
      "a seed only on the prototype",
      Object.assign(Object.create({ seed: 1 }), { size: "medium", biome: "fen", level: 5 }),
    ],
    ["a city of 0", { ...ok, city: 0 }],
    ["a city the slice does not build", { ...ok, city: 3 }],
    ["a city as text", { ...ok, city: "1" }],
    ["half a city", { ...ok, city: 1.5 }],
    ["an unknown size", { ...ok, size: "mountain" }],
    ["a size in capitals", { ...ok, size: "MEDIUM" }],
    ["a size named after the prototype", { ...ok, size: "__proto__" }],
    ["a size named after a method", { ...ok, size: "toString" }],
    ["a size that is not text", { ...ok, size: { toString: () => "medium" } }],
    ["a missing biome", { seed: 1, size: "small", level: 5 }],
    ["an unknown biome", { ...ok, biome: "tundra" }],
    ["a biome named after the prototype", { ...ok, biome: "constructor" }],
    ["a biome that is not text", { ...ok, biome: 2 }],
    ["a level of 0", { ...ok, level: 0 }],
    ["a level past the highest", { ...ok, level: MAX_LEVEL + 1 }],
    ["a level with a fraction", { ...ok, level: 0.5 }],
    ["a level as text", { ...ok, level: "5" }],
    ["a missing level", { seed: 1, size: "small", biome: "meadow" }],
    ["a far level under the level", { ...ok, far: 4 }],
    ["a far level past the highest", { ...ok, far: MAX_LEVEL + 1 }],
    ["a far level with a fraction", { ...ok, far: 20.5 }],
    ["a far level as text", { ...ok, far: "20" }],
    ["fewer dens than none", { ...ok, extraDens: -1 }],
    ["more dens than may be asked", { ...ok, extraDens: MAX_EXTRA + 1 }],
    ["half a den", { ...ok, extraDens: 0.5 }],
    ["dens as text", { ...ok, extraDens: "2" }],
    ["more caches than may be asked", { ...ok, extraCaches: MAX_EXTRA + 1 }],
    ["caches as a list", { ...ok, extraCaches: [1] }],
    ["an unknown field", { ...ok, colour: "red" }],
    ["a field the generator no longer takes", { ...ok, tier: 1 }],
    ["a getter that throws", getter],
    ["an object that throws on every read", trap],
  ];
  for (const [what, raw] of cases) {
    it(`refuses ${what}`, () => {
      expect(() => generateLanding(raw)).toThrow(LandingError);
    });
  }

  it("takes the seeds and the levels at the ends of their ranges", () => {
    for (const key of KEYS) {
      for (const seed of [0, -1, 2 ** 31 - 1, -(2 ** 31)]) {
        for (const [level, far] of [
          [1, 1],
          [1, MAX_LEVEL],
          [MAX_LEVEL, MAX_LEVEL],
        ] as const) {
          const landing = generateLanding({ seed, ...OF[key], biome: "crags", level, far });
          expect(Math.max(...landing.districts.map((d) => d.level))).toBe(far);
        }
      }
    }
  });
});

describe("landingText", () => {
  it("prints the header and one line a row, with the gates and the gaps marked", () => {
    for (const key of KEYS) {
      const landing = landings[key][0] as Landing;
      for (const view of ["terrain", "districts", "rings"] as const) {
        const lines = landingText(landing, view).split("\n");
        const grid = lines.slice(5);
        expect(grid).toHaveLength(landing.height);
        for (const row of grid) expect(row).toHaveLength(landing.width);
        expect(lines[0]).toContain(
          `city ${landing.citySize} ${landing.size} ${landing.width}x${landing.height}, ${landing.biome}`,
        );
        expect(lines[1]).toContain(`ramp on the ${landing.rampSide}`);
        const drawn = grid.join("");
        expect(drawn).toContain("R");
        expect(drawn.split("H")).toHaveLength(5);
        for (const e of landing.entries) expect(grid[e.y]?.[e.x]).toBe("H");
        expect(drawn).toMatch(/[+=%]/);
        if (view !== "districts") {
          expect(drawn.split("D")).toHaveLength(landing.dens.length + 1);
          expect(drawn.split("C")).toHaveLength(landing.caches.length + 1);
          expect(drawn.split("S")).toHaveLength(landing.shrines.length + 1);
          expect(drawn.split("W")).toHaveLength(landing.wrecks.length + 1);
          expect(drawn.split("e")).toHaveLength(landing.seams.length + 1);
          expect(drawn.split("o")).toHaveLength(landing.piles.length + 1);
          expect(drawn).toContain("*");
        }
        expect(lines[1]).toContain(
          `${landing.shrines.length} shrines, ${landing.wrecks.length} wrecks, ${landing.piles.length} piles, ${landing.seams.length} seams, ${landing.stations.length} stations`,
        );
      }
    }
  });

  it("prints the graph, a line a district, passage and entry", () => {
    const landing = landings["2m"][0] as Landing;
    const lines = landingGraphText(landing).split("\n");
    expect(lines).toHaveLength(
      landing.districts.length + landing.passages.length + landing.entries.length,
    );
    expect(lines[0]).toMatch(/^district 0: ring 0 level \d+ city at/);
  });
});
