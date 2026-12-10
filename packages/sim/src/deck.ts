// The city's deck, and the ground the city stands on: the deck alone in
// transit, and a landing with the hull set into it once the legs plant
// (docs/slice.md, section 1). The deck's tiles keep the same world
// coordinates on both, so nobody aboard moves when the ground changes, and a
// place on the deck is in the same spot either way.

import { type Atlas, groundAt } from "./atlas.ts";
import {
  BaseWork,
  CITIES,
  type CitySize,
  type Edge,
  finishLanding,
  generateLanding,
  type Landing,
  type LandingBase,
  type LandingInput,
  RAMP_WIDTH,
} from "./landing.ts";
import { type Point, TERRAINS, type Terrain, type TileMap } from "./map.ts";

/**
 * A city size of section 1's growth table, of which the slice builds the
 * first two. The hull's size is the generator's (`CITIES` in landing.ts),
 * which also has its feet and bubble; this adds what only the deck needs.
 */
export interface City {
  /** The hull, in tiles: the deck citizens stand on. */
  readonly width: number;
  readonly height: number;
  /** How many legs it walks on. */
  readonly legs: number;
  /** Its hatches, which citizens come up through, by place name and deck tile. */
  readonly hatches: readonly (Point & { readonly name: string })[];
}

/**
 * The deck's own numbers for section 1's first two cities, by city size. The
 * hatches, like the posts below, stand where they stood on the 13 by 6 and
 * 15 by 6 decks, scaled to the length and breadth of the 26 by 8 and 30 by 8
 * ones (#840).
 */
const DECKS: Readonly<Record<CitySize, Omit<City, "width" | "height">>> = {
  1: {
    legs: 6,
    hatches: [
      { name: "aft_hatch", x: 4, y: 4 },
      { name: "fore_hatch", x: 21, y: 4 },
    ],
  },
  2: {
    legs: 8,
    hatches: [
      { name: "aft_hatch", x: 4, y: 4 },
      { name: "waist_hatch", x: 15, y: 6 },
      { name: "fore_hatch", x: 25, y: 4 },
    ],
  },
};

/** Citizens the city has berths for (docs/chat.md, section 2), at two to a deck tile. */
export const BERTHS = 150;
export const PER_TILE = 2;

/** The city of size `size`, 1 or 2. The world starts as the first; the works build the second (piece 32). */
export const cityOf = (size: CitySize): City => {
  const [width, height] = CITIES[size].hull;
  return { width, height, ...DECKS[size] };
};

/** The raid takes these hatches in order as the rig puts out more lines. */
export function raidHatches(size: CitySize): City["hatches"] {
  const { width, height, hatches } = cityOf(size);
  const middle = width >> 1;
  return [
    hatches[0] as City["hatches"][number],
    hatches.find((hatch) => hatch.name === "waist_hatch") ?? {
      name: "waist_hatch",
      x: middle,
      y: 0,
    },
    hatches[hatches.length - 1] as City["hatches"][number],
    { name: "keel_hatch", x: middle, y: height - 1 },
    { name: "aft_port_hatch", x: 1, y: 0 },
    { name: "fore_port_hatch", x: width - 2, y: 0 },
    { name: "aft_starboard_hatch", x: 1, y: height - 1 },
    { name: "fore_starboard_hatch", x: width - 2, y: height - 1 },
  ];
}

const T = (terrain: Terrain): number => TERRAINS.indexOf(terrain);

const decks = new Map<number, TileMap>();

/**
 * The deck of city `size` as a map: deck tiles with the hatches in them. Its
 * places are the hatches, the `hold` amidships and the `guns` at the bow,
 * which is east. Programs are compiled against these places.
 */
export function deckMap(size: CitySize): TileMap {
  const cached = decks.get(size);
  if (cached) return cached;
  const city = cityOf(size);
  const { width, height } = city;
  const tiles = new Array<number>(width * height).fill(T("deck"));
  for (const hatch of city.hatches) tiles[hatch.y * width + hatch.x] = T("hatch");
  const middle = width >> 1;
  const places = [
    ...raidHatches(size),
    { name: "hold", x: middle, y: 2 },
    { name: "guns", x: width - 1, y: 2 },
  ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const map: TileMap = { name: `deck_${size}`, width, height, tiles, places, nodes: [] };
  decks.set(size, map);
  return map;
}

/**
 * The work done at a duty post, one per district's station on the drawn deck
 * (docs/art.md, section 7): the guns fore and aft, the engine, the forge and
 * its bellows, the benches, the crane, the hold (whose citizen carries
 * between the hold and the forge or the galley), the galley, the chart table,
 * the wheel and the lookout.
 */
export const DUTIES = [
  "aft_gun",
  "engine",
  "forge",
  "bellows",
  "bench",
  "crane",
  "hold",
  "galley",
  "chart",
  "wheel",
  "fore_gun",
  "lookout",
] as const;
export type Duty = (typeof DUTIES)[number];

/** Where a citizen off watch is: in the bunk room, along the far wall, at the rail, or on the open deck. */
export const OFF_WATCH = ["bunk", "wall", "rail", "deck"] as const;
export type OffWatch = (typeof OFF_WATCH)[number];

/**
 * One of the two places a deck tile has for a citizen. A citizen's post and
 * spot (posts.ts) are indexes into its city's seats: tile (x, y) has seats
 * `(y * width + x) * 2` and the one after it.
 */
export interface Seat extends Point {
  /** 0 or 1: which of the tile's two it is. */
  readonly k: number;
  /** The duty done here, or what kind of place off watch it is. */
  readonly name: Duty | OffWatch;
  /** Whether it is a duty post. */
  readonly duty: boolean;
  /** For a place off watch, the order it is given out in, lowest first; 0 for a duty post. */
  readonly rank: number;
}

/** A city's seats, and the ends of the carrier's walk. */
export interface Posts {
  readonly seats: readonly Seat[];
  /** The duty posts' seats, in seat order. */
  readonly duties: readonly number[];
  /** The places off watch, in the order they are given out. */
  readonly offWatch: readonly number[];
  /** The tiles at the forge and the galley that the hold's carrier walks to and from. */
  readonly carry: readonly [Point, Point];
}

/** What a city's seats are made from (`postsOf`). */
interface PostTable {
  /**
   * The duty posts: the deck tile under the look target's station for that
   * work, and how many of the tile's seats it takes. The guns take both.
   */
  readonly at: readonly (readonly [Duty, number, number, number])[];
  /** The bunk room's tiles: x and y of its first tile, then of its last. */
  readonly bunks: readonly [number, number, number, number];
  /** The carrier's tiles at the forge and the galley. */
  readonly carry: readonly [Point, Point];
}

const POSTS: Readonly<Record<CitySize, PostTable>> = {
  1: {
    at: [
      ["aft_gun", 0, 4, 2],
      ["engine", 2, 6, 1],
      ["forge", 8, 1, 1],
      ["bellows", 6, 0, 1],
      ["bench", 10, 0, 1],
      ["bench", 15, 0, 1],
      ["crane", 15, 7, 1],
      ["hold", 15, 6, 1],
      ["galley", 17, 1, 1],
      ["chart", 17, 6, 1],
      ["wheel", 23, 4, 1],
      ["fore_gun", 25, 4, 2],
      ["lookout", 13, 4, 1],
    ],
    bunks: [6, 4, 8, 7],
    carry: [
      { x: 8, y: 3 },
      { x: 19, y: 3 },
    ],
  },
  2: {
    at: [
      ["aft_gun", 0, 4, 2],
      ["engine", 4, 6, 1],
      ["forge", 8, 1, 1],
      ["bellows", 8, 0, 1],
      ["bench", 12, 0, 1],
      ["bench", 17, 0, 1],
      ["crane", 17, 7, 1],
      ["hold", 17, 6, 1],
      ["galley", 21, 1, 1],
      ["chart", 21, 6, 1],
      ["wheel", 25, 4, 1],
      ["fore_gun", 29, 4, 2],
      ["lookout", 15, 4, 1],
    ],
    bunks: [8, 4, 10, 7],
    carry: [
      { x: 8, y: 3 },
      { x: 21, y: 3 },
    ],
  },
};

/** A small fixed scatter of a tile, so places off watch fill in broken groups and not in rows. */
const scatter = (x: number, y: number): number =>
  (Math.imul(x * 73 + y * 151 + 17, 2654435761) >>> 8) & 0xffff;

const posts = new Map<number, Posts>();

/** City `size`'s seats: two to each deck tile, fifteen of them duty posts and the rest places off watch. */
export function postsOf(size: CitySize): Posts {
  const kept = posts.get(size);
  if (kept) return kept;
  const { width, height } = cityOf(size);
  const table = POSTS[size];
  const named = new Map<number, Duty>();
  for (const [duty, x, y, seats] of table.at)
    for (let k = 0; k < seats; k++) named.set((y * width + x) * 2 + k, duty);
  const dutyTiles = new Set(table.at.map(([, x, y]) => y * width + x));
  // The carrier's ends are kept clear, so it can always set its load down.
  const clear = new Set(table.carry.map((p) => p.y * width + p.x));
  const [bx0, by0, bx1, by1] = table.bunks;
  const seats: Seat[] = [];
  const off: { seat: number; key: number }[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (let k = 0; k < PER_TILE; k++) {
        const index = seats.length;
        const duty = named.get(index);
        if (duty) {
          seats.push({ x, y, k, name: duty, duty: true, rank: 0 });
          continue;
        }
        const name: OffWatch =
          x >= bx0 && x <= bx1 && y >= by0 && y <= by1
            ? "bunk"
            : y === 0
              ? "wall"
              : y === height - 1 || x === 0 || x === width - 1
                ? "rail"
                : "deck";
        seats.push({ x, y, k, name, duty: false, rank: 0 });
        if (clear.has(y * width + x)) continue;
        // Bunks first, then the wall and the rail, then the open deck, and
        // last the spare seat beside someone at work. Within each, tiles in a
        // fixed scatter with both of a tile's seats together.
        const group = dutyTiles.has(y * width + x)
          ? 3
          : name === "bunk"
            ? 0
            : name === "deck"
              ? 2
              : 1;
        off.push({ seat: index, key: (group * 0x10000 + scatter(x, y)) * PER_TILE + k });
      }
  off.sort((a, b) => a.key - b.key || a.seat - b.seat);
  off.forEach(({ seat }, rank) => {
    seats[seat] = { ...(seats[seat] as Seat), rank: rank + 1 };
  });
  const made: Posts = {
    seats,
    duties: seats.flatMap((s, i) => (s.duty ? [i] : [])),
    offWatch: off.map((o) => o.seat),
    carry: table.carry,
  };
  posts.set(size, made);
  return made;
}

/** The ground of city `size` in transit: its deck at world (0, 0). */
export function deckGround(size: CitySize): Atlas {
  return cached(`deck:${size}`, () => groundAt(deckMap(size), 0, 0));
}

/**
 * The ground of city `size` just after lift-off while citizens are still on
 * its ramp: the deck at world (0, 0), as `deckGround` has it, with the ramp's
 * tiles on side `side` where a landing put them (`rampTiles`), and nothing
 * else to walk on. Its places and nodes are the deck's.
 */
export function boardingGround(size: CitySize, side: Edge): Atlas {
  return cached(`deck:${size}:${side}`, () => {
    const deck = deckMap(size);
    const { width, height } = deck;
    const left = side === "west" ? -2 : 0;
    const top = side === "north" ? -2 : 0;
    const across = side === "east" || side === "west";
    const w = width + (across ? 2 : 0);
    const h = height + (across ? 0 : 2);
    const tiles = new Array<number>(w * h).fill(T("hull"));
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        tiles[(y - top) * w + x - left] = deck.tiles[y * width + x] as number;
    for (const p of rampBeside({ x: 0, y: 0, width, height }, side))
      tiles[(p.y - top) * w + p.x - left] = T("ramp");
    const places = deck.places.map((p) => ({ name: p.name, x: p.x - left, y: p.y - top }));
    const map: TileMap = {
      name: `${deck.name}_${side}`,
      width: w,
      height: h,
      tiles,
      places,
      nodes: [],
    };
    return groundAt(map, left, top);
  });
}

/**
 * Where the deck's top-left tile is on a landing's map. A landing made for
 * the city (`landingFor`) has a footprint the hull's own size, so the deck
 * fills it exactly.
 */
export const deckOnLanding = (landing: Landing): Point => ({
  x: landing.city.x,
  y: landing.city.y,
});

/**
 * The ramp's tiles on a landing's map: RAMP_WIDTH wide, out from the middle
 * of the footprint's side the generator drew, over the two tiles the
 * generator laid for it.
 */
export const rampTiles = (landing: Landing): Point[] => rampBeside(landing.city, landing.rampSide);

/** The ramp's tiles beside a hull standing on `city`, out from the middle of its side `rampSide`. */
function rampBeside(
  city: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  rampSide: Edge,
): Point[] {
  const half = RAMP_WIDTH >> 1;
  const cx = city.x + (city.width >> 1);
  const cy = city.y + (city.height >> 1);
  const tiles: Point[] = [];
  const along = (side: Edge): [number, number] => {
    if (side === "east") return [city.x + city.width, city.x + city.width + 1];
    if (side === "west") return [city.x - 2, city.x - 1];
    if (side === "south") return [city.y + city.height, city.y + city.height + 1];
    return [city.y - 2, city.y - 1];
  };
  const [from, to] = along(rampSide);
  for (let k = from; k <= to; k++)
    for (let w = -half; w <= half; w++)
      tiles.push(
        rampSide === "east" || rampSide === "west" ? { x: k, y: cy + w } : { x: cx + w, y: k },
      );
  return tiles;
}

/**
 * A landing's map with city `size` standing on it: the deck over the
 * footprint, and the ramp, walkable only once it is down.
 */
function landingMap(size: CitySize, landing: Landing, rampDown: boolean): TileMap {
  const deck = deckMap(size);
  const { city } = landing;
  if (city.width !== deck.width || city.height !== deck.height)
    throw new Error(`landing ${landing.name} was not cut for city ${size}`);
  const tiles = [...landing.tiles];
  for (let dy = 0; dy < deck.height; dy++)
    for (let dx = 0; dx < deck.width; dx++)
      tiles[(city.y + dy) * landing.width + city.x + dx] = deck.tiles[
        dy * deck.width + dx
      ] as number;
  for (const p of rampTiles(landing))
    tiles[p.y * landing.width + p.x] = T(rampDown ? "ramp" : "hull");
  const places = [
    ...landing.places,
    ...deck.places.map((p) => ({ name: p.name, x: city.x + p.x, y: city.y + p.y })),
  ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    name: landing.name,
    width: landing.width,
    height: landing.height,
    tiles,
    places,
    nodes: [],
    element: landing.element,
  };
}

/** Every field of a landing's input, for a cache key. */
const inputKey = (input: LandingInput): string =>
  [
    input.seed,
    input.size,
    input.biome,
    input.level,
    input.far ?? "",
    input.extraDens ?? "",
    input.extraCaches ?? "",
  ].join(":");

/** A base's cache key: the fields of an input that the base depends on, all but the crew's. */
const baseKey = (size: CitySize, input: LandingInput): string =>
  `base:${size}:${input.seed}:${input.size}:${input.biome}:${input.level}`;

/**
 * The landing `input` makes, cut for city `size`, made once and kept while it
 * is in use. From its base when `landingAhead` has made that, which gives the
 * same landing in less time.
 */
export function landingFor(size: CitySize, input: LandingInput): Landing {
  return cached(`landing:${size}:${inputKey(input)}`, () => {
    const base = made.get(baseKey(size, input)) as LandingBase | undefined;
    return base
      ? finishLanding(base, { ...input, city: size })
      : generateLanding({ ...input, city: size });
  });
}

/** The base `landingAhead` is making, by its cache key. */
let making: { key: string; work: BaseWork } | null = null;
/** The last base key the generator refused; left for the tick that asks to refuse. */
let refused: string | null = null;

/**
 * Makes the next piece of the landing `input` makes for city `size`, and of
 * its two grounds, ramp up and ramp down, and says whether all of it is made:
 * a stage of the base (a few milliseconds each), then the landing, then each
 * ground. Called once a tick in the ticks before legs-plant, it spreads over
 * those ticks the work the legs-plant tick and the ramp's would otherwise do
 * at once. What it makes goes into the cache `landingFor` and `landingGround`
 * read, under the key they would make it under, and each is the pure
 * function of its key that they would make, so making it ahead changes when
 * the time is spent and nothing else. An input the generator refuses is left
 * for `landingFor` to refuse.
 */
export function landingAhead(size: CitySize, input: LandingInput): boolean {
  const key = `${size}:${inputKey(input)}`;
  const at = baseKey(size, input);
  if (refused === at) return true;
  try {
    if (!made.has(`landing:${key}`)) {
      if (!made.has(at)) {
        if (making?.key !== at) {
          const { seed, size: sizeClass, biome, level } = input;
          making = {
            key: at,
            work: new BaseWork({ seed, city: size, size: sizeClass, biome, level }),
          };
        }
        const work = making.work;
        if (work.step()) {
          cached(at, () => work.base);
          making = null;
        }
        return false;
      }
      landingFor(size, input);
      return false;
    }
    for (const ramp of [false, true]) {
      if (made.has(`ground:${key}:${ramp}`)) continue;
      landingGround(size, input, ramp);
      return false;
    }
    return true;
  } catch {
    refused = at;
    making = null;
    return true;
  }
}

/**
 * The ground of city `size` set down on the landing `input` makes, offset so
 * the deck's tiles are where they are in transit.
 */
export function landingGround(size: CitySize, input: LandingInput, rampDown: boolean): Atlas {
  return cached(`ground:${size}:${inputKey(input)}:${rampDown}`, () => {
    const landing = landingFor(size, input);
    const at = deckOnLanding(landing);
    return groundAt(landingMap(size, landing, rampDown), -at.x, -at.y);
  });
}

/**
 * What the ground functions have made, by key, the newest last: landings,
 * grounds, the deck's ground and the landing bases `landingAhead` makes.
 * Generating a landing takes a while, and a world in a landing asks for its
 * ground at each restore and each viewer message, so the last few are kept.
 * What is kept is a pure function of its key, so keeping it changes nothing
 * but the time.
 */
const made = new Map<string, unknown>();
const KEEP = 12;

function cached<T>(key: string, make: () => T): T {
  if (made.has(key)) {
    const value = made.get(key) as T;
    made.delete(key);
    made.set(key, value);
    return value;
  }
  const value = make();
  made.set(key, value);
  if (made.size > KEEP) made.delete(made.keys().next().value as string);
  return value;
}

/**
 * Drops what is kept except the deck's ground, which a running world asks for
 * every cycle and so keeps for good, and says how many entries were kept.
 * Lets a test weigh the heap without the landings.
 */
export function forgetGrounds(): number {
  const kept = made.size;
  for (const key of made.keys()) if (!key.startsWith("deck:")) made.delete(key);
  return kept;
}
