// Shared by tests only: loads the shipped programs from content/,
// the camp world's programs, monsters and map that the older mechanics tests
// are written on (fixtures/), the large crowded map the tick is timed on, and
// the home-ahead sweep, which is split over several test files.
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, expect, it } from "vitest";
import { linked, tileAt, walkable } from "./atlas.ts";
import { emptyBag, emptyBank } from "./bag.ts";
import { type Cycle, liftAt, MARCH, RAID, RAMP_DOWN, SIGHTING, siegeAt } from "./cycle.ts";
import { deckMap } from "./deck.ts";
import { fieldsMade } from "./field.ts";
import { BLACK_GRACE, blackClock } from "./front.ts";
import { emptyBanked, emptyEquipped } from "./haul.ts";
import type { Rank } from "./hit.ts";
import type { Biome, CitySize, SizeClass } from "./landing.ts";
import {
  NEIGHBOURS,
  type Point,
  parseMap,
  placeConstants,
  TERRAINS,
  type Terrain,
  type TileMap,
} from "./map.ts";
import { loadMonsters, type Monsters } from "./monsters.ts";
import { NODE_KINDS } from "./nodes.ts";
import { freshOrders } from "./orders.ts";
import { inPocket, LEAVE_ALONE, landingOf, type PackState, pocketsAt, SIGHT } from "./packs.ts";
import { createRng, nextInt, type Rng } from "./rng.ts";
import { noXp, SKILLS, XP_TABLE } from "./skills.ts";
import { noStatus } from "./status.ts";
import { compileBots } from "./tactics.ts";
import { MEMORY_SLOTS, type Program } from "./vm.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  addMonster,
  armsOf,
  createCity,
  createWorld,
  type Input,
  kindOf,
  mending,
  type Programs,
  step,
  TICKS_PER_SECOND,
  type World,
  type WorldEvent,
} from "./world.ts";

const content = (path: string): URL => new URL(`../../../content/${path}`, import.meta.url);
const fixture = (path: string): URL => new URL(`fixtures/${path}`, import.meta.url);

/**
 * The map the world was before it had regions, kept as a fixture: a world of
 * one map, with every place the camp's programs and monsters name, and a
 * `hold` on the camp's tile for the shipped Deckhand.
 */
export const rawFirstLight = (): Record<string, unknown> =>
  JSON.parse(readFileSync(fixture("first-light.json"), "utf8"));

export const firstLight = (): TileMap => parseMap(rawFirstLight());

/**
 * The camp: the shipped world's first region when it had regions, kept as a
 * fixture for the tests written on it. It has the camp's fire, bank and
 * trees, every place the camp's programs and monsters name, and a `hold` on
 * the camp's tile for the shipped Deckhand.
 */
export const rawCamp = (): Record<string, unknown> =>
  JSON.parse(readFileSync(fixture("camp.json"), "utf8"));

export const campMap = (): TileMap => parseMap(rawCamp());

/** Every file in a folder with the given extension, by name without it. */
const files = (folder: URL, extension: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(folder)
      .filter((file) => file.endsWith(extension))
      .map((file) => [
        file.slice(0, -extension.length),
        readFileSync(new URL(file, folder), "utf8"),
      ]),
  );

/** Every shipped program's source, by file name without the extension. */
export const botSources = (): Record<string, string> => files(content("bots/"), ".tac");

/**
 * The camp world's programs (homebody, riverwalker, wanderer, and the
 * Deckhand as the camp ran it), which only tests run now.
 */
export const campBotSources = (): Record<string, string> => files(fixture("bots/"), ".tac");

/** The shipped programs, compiled with the places of `ground`: the first city's deck unless told otherwise. */
export const shippedPrograms = (ground: Pick<TileMap, "places"> = deckMap(1)): Programs =>
  compileBots(botSources(), placeConstants(ground));

/** Drives fixtures that pin a quiet crossing or exact landing actors and positions. */
export function stepWithoutRaid(world: World, inputs: readonly Input[] = []): WorldEvent[] {
  const events = step(world, inputs);
  if (world.cycle && world.tick === world.cycle.start + RAID) world.raid = null;
  return events;
}

/** The camp world's programs, its Deckhand in place of the shipped one, compiled with the places of `ground`. */
export const campPrograms = (ground: Pick<TileMap, "places">): Programs =>
  compileBots({ ...botSources(), ...campBotSources() }, placeConstants(ground));

/** Every camp monster file, parsed, by kind. */
export const monsterStats = (): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(files(fixture("monsters/"), ".json")).map(([kind, text]) => [
      kind,
      JSON.parse(text),
    ]),
  );

/** Every camp monster program's source, by file name without the extension. */
export const monsterSources = (): Record<string, string> => files(fixture("monsters/"), ".tac");

/**
 * The camp world's monsters, the wolf and the goblin, with their programs
 * compiled with the places of `ground`. No landing has monsters until slice
 * piece 5, so only the fight tests use these.
 */
export const campMonsters = (ground: Pick<TileMap, "places"> = { places: [] }): Monsters =>
  loadMonsters(monsterStats(), monsterSources(), ground);
const BIG_WIDTH = 120;
const BIG_HEIGHT = 80;
const terrain = (name: Terrain): number => TERRAINS.indexOf(name);
const nodeId = (name: string): number => NODE_KINDS.findIndex((k) => k.name === name) + 1;
const OPEN = new Set<string>(["grass", "path", "camp", "shore", "deep_grass", "den", "bridge"]);

/**
 * A 120 by 80 map drawn from a fixed seed: grass inside a rock border, rock
 * outcrops, a river across the south with three bridges and fishing spots,
 * trees and old trees, and the camp in the middle with its fire and bank. It
 * has every place the camp's programs and monsters name, and a `hold` for the
 * Deckhand. Built in code, as the largest map file is 30 by 21. Given another
 * size, everything is placed at the same share of the width and height and
 * the outcrops and trees are counted by the area, so the tick can be timed
 * on maps the size of a landing (#532); at 120 by 80 it is the same map.
 */
export function bigMap(width = BIG_WIDTH, height = BIG_HEIGHT): TileMap {
  const rng = createRng(1);
  const sx = (x: number): number => Math.floor((x * width) / BIG_WIDTH);
  const sy = (y: number): number => Math.floor((y * height) / BIG_HEIGHT);
  const byArea = (n: number): number => Math.floor((n * width * height) / (BIG_WIDTH * BIG_HEIGHT));
  const tiles = new Array<number>(width * height).fill(terrain("grass"));
  const set = (x: number, y: number, name: Terrain): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = terrain(name);
  };
  const at = (x: number, y: number): number => tiles[y * width + x] as number;
  const walk = (i: number): boolean => OPEN.has(TERRAINS[tiles[i] as number] as string);
  for (let x = 0; x < width; x++) {
    set(x, 0, "rock");
    set(x, height - 1, "rock");
  }
  for (let y = 0; y < height; y++) {
    set(0, y, "rock");
    set(width - 1, y, "rock");
  }
  // The river, with a shore on each side and three bridges.
  const river = sy(54);
  const bridges = [sx(30), sx(60), sx(90)];
  for (let x = 1; x < width - 1; x++) {
    set(x, river, "shore");
    for (let y = river + 1; y <= river + 3; y++)
      set(x, y, bridges.includes(x) ? "bridge" : "water");
    set(x, river + 4, "shore");
  }
  const camp = { x: sx(60), y: sy(30) };
  const nearCamp = (x: number, y: number): boolean =>
    Math.abs(x - camp.x) <= 8 && Math.abs(y - camp.y) <= 8;
  for (let i = 0; i < byArea(50); i++) {
    const cx = 2 + nextInt(rng, width - 4);
    const cy = 2 + nextInt(rng, sy(50));
    const r = 1 + nextInt(rng, 3);
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++)
        if (Math.abs(x - cx) + Math.abs(y - cy) <= r && !nearCamp(x, y)) set(x, y, "rock");
  }
  for (let y = camp.y - 5; y <= camp.y + 5; y++)
    for (let x = camp.x - 6; x <= camp.x + 6; x++) set(x, y, "camp");
  set(camp.x, camp.y, "campfire");
  set(camp.x + 4, camp.y - 3, "bank");
  const nodes: { kind: number; x: number; y: number }[] = [];
  for (let x = 4; x < width - 4; x += 6)
    nodes.push({ kind: nodeId("fishing_spot"), x, y: river + 1 });
  const plant = (count: number, name: Terrain, kind: number): void => {
    for (let placed = 0; placed < count; ) {
      const x = 2 + nextInt(rng, width - 4);
      const y = 2 + nextInt(rng, sy(50));
      if (at(x, y) !== terrain("grass") || nearCamp(x, y)) continue;
      set(x, y, name);
      nodes.push({ kind, x, y });
      placed++;
    }
  };
  plant(byArea(80), "tree", nodeId("tree"));
  plant(byArea(30), "dark_tree", nodeId("old_tree"));
  const places = [
    { name: "bank", x: camp.x + 4, y: camp.y - 2 },
    { name: "camp", x: camp.x, y: camp.y + 2 },
    { name: "deep_wood", x: sx(20), y: sy(20) },
    { name: "den", x: sx(20), y: sy(45) },
    { name: "fire", x: camp.x, y: camp.y + 1 },
    { name: "hold", x: camp.x, y: camp.y + 2 },
    { name: "lower_river", x: sx(60), y: sy(66) },
    { name: "meadow", x: sx(95), y: sy(20) },
    { name: "near_wood", x: sx(45), y: sy(25) },
    { name: "pinewood", x: sx(100), y: sy(45) },
    { name: "river", x: sx(61), y: river },
  ];
  for (const p of places) if (!walk(p.y * width + p.x)) set(p.x, p.y, "grass");
  // Ground the rocks and trees close off from camp becomes rock, as a world
  // with ground nobody can reach does not load.
  const start = (camp.y + 2) * width + camp.x;
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % width;
    for (const j of [i - width, i + width, x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1]) {
      if (j < 0 || j >= tiles.length || seen.has(j) || !walk(j)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  for (let i = 0; i < tiles.length; i++) if (walk(i) && !seen.has(i)) tiles[i] = terrain("rock");
  return { name: "scale", width, height, tiles, places, nodes };
}

/**
 * A world on bigMap with `residents` adventurers running the camp's programs
 * in turn and `monsters` wolves and goblins, half each, every one on a tile of
 * its own drawn from `seed`. No more come unless `refill` puts them in.
 * `size` makes bigMap that size.
 */
export function crowd(
  residents: number,
  monsters: number,
  seed = 1,
  size: readonly [number, number] = [BIG_WIDTH, BIG_HEIGHT],
): World {
  const map = bigMap(...size);
  const beasts = campMonsters(map);
  const programs = { ...campPrograms(map), ...beasts.programs };
  const world = createWorld(map, seed, programs, beasts.kinds);
  world.tick = 2400;
  const rng = createRng(seed + 1000);
  const taken = new Set<number>();
  const bots = ["homebody", "riverwalker", "wanderer"];
  const inputs: Input[] = [];
  for (let i = 0; i < residents; i++)
    inputs.push({
      type: "spawn",
      name: `R${i}`,
      program: bots[i % 3] as string,
      ...freeTile(world, rng, taken),
    });
  step(world, inputs);
  for (let i = 0; i < monsters; i++)
    putMonster(world, i % 2 === 0 ? "wolf" : "goblin", freeTile(world, rng, taken));
  return world;
}

/**
 * Puts monsters onto tiles nobody stands on, drawn from `rng`, until the
 * world has `monsters` of them, wolves and goblins as near half each as they
 * can be.
 */
export function refill(world: World, monsters: number, rng: Rng): void {
  const taken = new Set(world.actors.map((a) => tileAt(world.atlas, a.x, a.y)));
  const wolves = world.actors.filter((a) => a.kind === "wolf").length;
  const goblins = world.actors.filter((a) => a.kind === "goblin").length;
  for (let w = wolves, g = goblins; w + g < monsters; ) {
    const kind = w <= g ? "wolf" : "goblin";
    putMonster(world, kind, freeTile(world, rng, taken));
    if (kind === "wolf") w++;
    else g++;
  }
}

/**
 * How long a tick took, in milliseconds, and what the distance fields took:
 * the most alive at once, at 8 bytes a tile of the atlas's `tiles`.
 */
export interface Timing {
  readonly mean: number;
  readonly worst: number;
  readonly fields: number;
  readonly tiles: number;
}

/**
 * Times `ticks` ticks of a crowd of `residents` and `monsters`, after `warm`
 * untimed ones, on bigMap or on bigMap made `size`. Monsters that go down are
 * replaced between ticks, outside the timing, so the crowd stays the size it
 * was.
 */
export function timeCrowd(
  residents: number,
  monsters: number,
  warm: number,
  ticks: number,
  size: readonly [number, number] = [BIG_WIDTH, BIG_HEIGHT],
): Timing {
  const world = crowd(residents, monsters, 1, size);
  const rng = createRng(99);
  let total = 0;
  let worst = 0;
  for (let i = 0; i < warm + ticks; i++) {
    refill(world, monsters, rng);
    const start = performance.now();
    step(world);
    const took = performance.now() - start;
    if (i < warm) continue;
    total += took;
    worst = Math.max(worst, took);
  }
  return {
    mean: total / ticks,
    worst,
    fields: fieldsMade(world),
    tiles: world.atlas.open.length,
  };
}

/** A landing's tick timed: as Timing, with the fewest and most monsters on the plate while it ran. */
export interface LandingTiming extends Timing {
  readonly fewest: number;
  readonly most: number;
}

/**
 * Times `ticks` ticks of a landing, the second city's medium (160 by 90)
 * unless told otherwise, with the 150 crowd of CROWDS on Deckhand, from
 * `warm` ticks after the ramp comes down, while the citizens go for the
 * packs. 150 kill faster than the dens' clocks let packs out, so with `full`
 * the plate is held as it was when the ramp came down, as timeCrowd holds
 * its crowd: between timed ticks every den with packs inside has its next
 * turn brought to the coming tick, and a laid monster killed is put back on
 * the tile it stood on then, if nobody is there and its pack still stands.
 */
export function timeLanding(
  warm: number,
  ticks: number,
  full = false,
  seed = 2,
  city: CitySize = 2,
  size: SizeClass = "medium",
): LandingTiming {
  const world = crewCity({ seed, city, size, level: CROWDS[city].level, tiers: CROWDS[city][150] });
  const held = new Map<number, Actor>();
  const topUp = (): void => {
    if (!full || !world.plate) return;
    for (const den of world.plate.dens) if (den.queue.length > 0) den.next = world.tick + 1;
    const standing = new Set(world.actors.map((a) => a.id));
    const taken = new Set(world.actors.map((a) => `${a.x},${a.y}`));
    for (const [id, was] of [...held]) {
      if (standing.has(id)) continue;
      // Gone with its pack, or its tile and those round it in its pocket taken for now: it waits.
      const pack = world.plate.packs.find((p) => p.id === was.pack);
      if (!pack) held.delete(id);
      const spot = [[0, 0], ...NEIGHBOURS]
        .map(([dx, dy]) => ({ x: was.x + (dx as number), y: was.y + (dy as number) }))
        .find(
          (p) =>
            !taken.has(`${p.x},${p.y}`) &&
            pack !== undefined &&
            inPocket(world, pack.pocket, p.x, p.y) &&
            walkable(world.atlas, p.x, p.y),
        );
      if (!held.has(id) || !spot) continue;
      held.delete(id);
      addMonster(world, was.kind as Rank, was.level, was.pack, spot.x, spot.y);
      const back = world.actors[world.actors.length - 1] as Actor;
      held.set(back.id, { ...back, x: was.x, y: was.y });
      taken.add(`${spot.x},${spot.y}`);
    }
  };
  while (world.tick < RAMP_DOWN + warm) {
    topUp();
    step(world);
  }
  for (const a of world.actors) if (a.pack > 0) held.set(a.id, { ...a });
  let total = 0;
  let worst = 0;
  let fewest = Number.MAX_SAFE_INTEGER;
  let most = 0;
  for (let i = 0; i < ticks; i++) {
    topUp();
    // What the tick starts with; its blows take some of them.
    const monsters = world.actors.filter((a) => a.kind !== ADVENTURER).length;
    fewest = Math.min(fewest, monsters);
    most = Math.max(most, monsters);
    const start = performance.now();
    step(world);
    const took = performance.now() - start;
    total += took;
    worst = Math.max(worst, took);
  }
  return {
    mean: total / ticks,
    worst,
    fewest,
    most,
    fields: fieldsMade(world),
    tiles: world.atlas.open.length,
  };
}

/** A tile of bigMap a crowd may be put on, not in `taken`, drawn from `rng`; it is added to `taken`. */
function freeTile(world: World, rng: Rng, taken: Set<number>): Point {
  const { map } = world.atlas;
  for (;;) {
    const x = 1 + nextInt(rng, map.width - 2);
    const y = 1 + nextInt(rng, map.height - 2);
    const i = y * map.width + x;
    const name = TERRAINS[map.tiles[i] as number] as string;
    if (taken.has(i) || !["grass", "shore", "bridge", "camp"].includes(name)) continue;
    taken.add(i);
    return { x, y };
  }
}

/** The usernames of a crowd file in content/chat/, in the order its `names` lines give them. */
export const crowdNames = (file: "crowd-15" | "crowd-150"): string[] =>
  readFileSync(content(`chat/${file}.txt`), "utf8")
    .split("\n")
    .filter((line) => line.startsWith("names "))
    .flatMap((line) => line.slice("names ".length).trim().split(/\s+/));

/** A tier of a scripted crowd: its citizens' Arms, and how many of them. */
export type Tier = readonly [arms: number, citizens: number];

/**
 * The crowds plate.ts lays (docs/slice.md, section 1): for the second city a
 * level-23 landing with the worked tiers, for the first a level-8 landing
 * with a young crowd.
 */
export const CROWDS: Readonly<Record<CitySize, { level: number; 15: Tier[]; 150: Tier[] }>> = {
  1: {
    level: 8,
    15: [
      [3, 3],
      [8, 9],
      [15, 3],
    ],
    150: [
      [3, 30],
      [8, 90],
      [15, 30],
    ],
  },
  2: {
    level: 23,
    15: [
      [6, 2],
      [23, 10],
      [40, 2],
      [58, 1],
    ],
    150: [
      [6, 30],
      [23, 90],
      [40, 20],
      [58, 10],
    ],
  },
};

/**
 * A city of size `city` with citizens of the tiers given, at Arms and
 * Hitpoints of their tier, running the shipped programs, whose next landing
 * is the one asked for. It stands at tick 1, in transit; its legs plant at
 * LEGS_PLANT. Each citizen is named from the 150 crowd's usernames.
 */
export function crewCity(options: {
  readonly seed: number;
  readonly city: CitySize;
  readonly size: SizeClass;
  readonly level: number;
  readonly tiers: readonly Tier[];
  readonly biome?: Biome;
  /** Programs beside the shipped ones, for a test to give a citizen. */
  readonly programs?: Programs;
}): World {
  const { seed, city, size, level, tiers, biome = "meadow" } = options;
  const world = createCity(seed, { ...shippedPrograms(), ...options.programs }, {}, city);
  (world.cycle as Cycle).landing = { seed: (seed * 7919) | 0, size, biome, level };
  const names = crowdNames("crowd-150");
  const levels = tiers.flatMap(([arms, n]) => new Array<number>(n).fill(arms));
  step(
    world,
    levels.map((_, i) => ({
      type: "join",
      account: String(100_000 + i),
      name: names[i] ?? `citizen${1000 + i}`,
      role: "viewer",
    })),
  );
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  citizens.forEach((c, i) => {
    const xp = XP_TABLE[levels[i] as number] as number;
    c.xp[SKILLS.indexOf("melee")] = xp;
    c.xp[SKILLS.indexOf("hitpoints")] = xp;
    c.hp = kindOf(world, c).hp;
  });
  return world;
}

/** A crowd with every third citizen already away when the horde comes into sight. */
export function frontCrowd(seed: number, city: CitySize, size: SizeClass, crowd: 15 | 150): World {
  const world = crewCity({
    seed,
    city,
    size,
    level: CROWDS[city].level,
    tiers: CROWDS[city][crowd],
  });
  markFrontAway(world);
  return world;
}

/** Nobody types after joining. These citizens last typed 20 minutes before the sighting. */
export function markFrontAway(world: World): void {
  const cycle = world.cycle as Cycle;
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  for (let i = 2; i < citizens.length; i += 3) {
    const citizen = citizens[i] as Actor;
    citizen.heard = cycle.start + SIGHTING - 12_000;
  }
}

/** Whether `a` is inside the bubble: aboard, or on the yard, the landing's district 0. */
function inside(world: World, a: Actor): boolean {
  if (aboard(world.atlas, a.x, a.y)) return true;
  const { landing, ox, oy } = landingOf(world) as NonNullable<ReturnType<typeof landingOf>>;
  const lx = a.x + ox;
  const ly = a.y + oy;
  if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return false;
  return landing.districtAt[ly * landing.width + lx] === 0;
}

/**
 * Runs a city of the crowd to the front at the bubble, with a third of its
 * chatters away from before the sighting, and says who was where: the
 * present citizens out of the bubble 30 seconds before the front, those
 * that reached damaging black, and the away citizens not aboard at the front.
 */
export function homeAhead(world: World, inspect?: (world: World) => void) {
  const cycle = world.cycle as NonNullable<World["cycle"]>;
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  const away = new Set(
    citizens.filter((a) => cycle.start + SIGHTING - a.heard >= 12_000).map((a) => a.id),
  );
  expect(away.size).toBe(Math.floor(citizens.length / 3));
  // Citizens the black could harm: on ground it has held for BLACK_GRACE or more.
  const blackLoss = new Set<string>();
  const awayOnBlack = new Set<string>();
  const outLate: string[] = [];
  const end = siegeAt(cycle);
  while (world.tick < end) {
    step(world);
    inspect?.(world);
    const clock = blackClock(world);
    if (clock)
      for (const a of citizens)
        if (world.tick - clock(a.x, a.y) >= BLACK_GRACE && !mending(a))
          (away.has(a.id) ? awayOnBlack : blackLoss).add(a.name);
    if (world.tick === end - 300)
      for (const a of citizens) if (!away.has(a.id) && !inside(world, a)) outLate.push(a.name);
  }
  const awayOut = citizens.filter((a) => away.has(a.id) && !aboard(world.atlas, a.x, a.y));
  return {
    outLate,
    blackLoss: [...blackLoss],
    awayOnBlack: [...awayOnBlack],
    awayOut: awayOut.map((a) => a.name),
  };
}

/** One set of the home-ahead sweep: a city size, a crowd and the seeds of its landings. */
export type HomeAheadSet = [CitySize, SizeClass, 15 | 150, number[]];

/** The six sizes in the order the long home-ahead sweep deals its seeds out. */
const HOME_AHEAD_SIZES: readonly (readonly [CitySize, SizeClass])[] = [
  [1, "small"],
  [1, "medium"],
  [1, "large"],
  [2, "small"],
  [2, "medium"],
  [2, "large"],
];

/**
 * The long home-ahead sweep's two sets for one size, at 15 and at 150: of
 * seeds 1 to 100, those whose remainder by six is the size's place in the
 * list. Over the six sizes that is 100 landings at each crowd.
 */
export function longHomeAheadSets(city: CitySize, size: SizeClass): HomeAheadSet[] {
  const s = HOME_AHEAD_SIZES.findIndex(([c, z]) => c === city && z === size);
  if (s < 0) throw new Error(`no home-ahead size city ${city} ${size}`);
  const seeds = () =>
    Array.from({ length: 100 }, (_, n) => n + 1).filter((n) => n % HOME_AHEAD_SIZES.length === s);
  return [
    [city, size, 15, seeds()],
    [city, size, 150, seeds()],
  ];
}

/**
 * The home-ahead sweep's tests for `sets`, to be called inside a describe:
 * one test a set, and, after them, a ceiling on the landings and citizens
 * missed over all of `sets`, none unless `ceiling` says otherwise. The long
 * sweep is split over several files so that they run side by side; each
 * checks its own sets against its ceiling, and since neither count can go
 * below zero, every file passing is the same as the counts over every set
 * being no more than the ceilings' sum.
 */
export function homeAheadSweep(
  sets: readonly HomeAheadSet[],
  ceiling = { landings: 0, citizens: 0 },
): void {
  const missed: string[] = [];
  let citizens = 0;
  afterAll(() => {
    // A ceiling here counts the citizens as well as the landings, so that
    // one landing going from one citizen missing to ten fails it.
    if (process.env.IDLIN_LONG === "1" && missed.length > 0) console.info(missed.join("\n"));
    expect({ landings: missed.length, citizens }, missed.join("\n")).toEqual(ceiling);
  });
  for (const [city, size, crowd, seeds] of sets)
    it(
      `present citizens on untouched settings are inside 30 s before the front and lose no life to the black, and away ones are aboard: city ${city} ${size}, ${crowd}, ${seeds.length} landings`,
      () => {
        for (const seed of seeds) {
          const { outLate, blackLoss, awayOnBlack, awayOut } = homeAhead(
            frontCrowd(seed, city, size, crowd),
          );
          const misses: string[] = [];
          for (const [what, names] of [
            ["out late", outLate],
            ["on the black", blackLoss],
            ["away on the black", awayOnBlack],
            ["away and out", awayOut],
          ] as const)
            if (names.length > 0) misses.push(`${what}: ${names.join(", ")}`);
          if (misses.length > 0)
            missed.push(
              `city ${city} ${size}, ${crowd} citizens, seed ${seed}: ${misses.join("; ")}`,
            );
          citizens += new Set([...outLate, ...blackLoss, ...awayOnBlack, ...awayOut]).size;
        }
      },
      crowd === 150 ? 600_000 : 300_000,
    );
}

/**
 * Puts a monster of `kind` at (x, y), running `program`, the kind's own by
 * default, where a `spawn` input might be turned away.
 */
export function putMonster(world: World, kind: string, { x, y }: Point, program = kind): void {
  world.actors.push({
    ...freshOrders(world.programs[program] as Program, "", world.tick),
    id: world.nextActorId++,
    name: kind === "wolf" ? "Wolf" : "Goblin",
    x,
    y,
    fromX: x,
    fromY: y,
    moveTicksLeft: 0,
    path: [],
    wait: 0,
    blocked: 0,
    program,
    memory: new Array<number>(MEMORY_SLOTS).fill(0),
    rule: -1,
    fault: 0,
    kind,
    hp: world.kinds[kind]?.hp as number,
    windup: 0,
    recover: 0,
    stalled: 0,
    xp: noXp(),
    bag: emptyBag(),
    bank: emptyBank(),
    deaths: 0,
    weapon: "",
    aim: 0,
    knockX: 0,
    knockY: 0,
    flask: 0,
    kills: 0,
    status: noStatus(),
    level: 0,
    pack: 0,
    carry: 0,
    place: 0,
    xpRest: 0,
    dealt: [],
    rolls: 0,
    haul: [],
    work: null,
    worked: [],
    banked: emptyBanked(),
    equipped: emptyEquipped(),
    paid: 0,
    post: -1,
    spot: -1,
    watch: 0,
  });
}

/**
 * Spawn inputs that put the given actors on the free walkable tiles nearest
 * the map's `camp`, in order, for tests on the camp's maps. The city has no
 * camp: its citizens join aboard (`join`).
 */
export function spawnsNearCamp(
  world: World,
  cast: readonly { readonly name: string; readonly program: string }[],
): Input[] {
  const { atlas } = world;
  const camp = atlas.places.find((p) => p.name === "camp") as Point;
  const seen = new Set<number>([tileAt(atlas, camp.x, camp.y)]);
  const queue: Point[] = [camp];
  const inputs: Input[] = [];
  for (let head = 0; head < queue.length && inputs.length < cast.length; head++) {
    const at = queue[head] as Point;
    if (!world.actors.some((a) => a.x === at.x && a.y === at.y)) {
      const { name, program } = cast[inputs.length] as (typeof cast)[number];
      inputs.push({ type: "spawn", name, x: at.x, y: at.y, program });
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (!linked(atlas, at.x, at.y, x, y) || seen.has(tileAt(atlas, x, y))) continue;
      seen.add(tileAt(atlas, x, y));
      queue.push({ x, y });
    }
  }
  return inputs;
}

/** How a landing's packs took and dropped their targets: see `packTargets`. */
export interface PackTargets {
  takes: number;
  drops: number;
  /** Stand-downs (drops with no other citizen taken) after holding the target under two seconds, and under one. */
  short: number;
  underOne: number;
  /** Drops where the pack took another citizen on the same tick. */
  switches: number;
  /** Takes by a pack that had stood down since its last drop, and those within a second of it. */
  retakes: number;
  quick: number;
  /** Drops by the reason the dropped citizen no longer held the pack. */
  why: Record<string, number>;
  /** Stand-downs with a monster of the pack within `inSight` tiles of the citizen. */
  inSight: number;
  dropsInSight: number;
  /** Citizens down, and winched aboard stripped at lift-off. */
  downs: number;
  stripped: number;
  /**
   * Monsters killed on a tick their pack began with its target out of its pocket. Nearly all
   * fall on the tick after the target stepped out, when the pack has already turned on a
   * citizen at its pocket, so on its own this does not count packs killed without answering.
   */
  idleKills: number;
  /**
   * Citizens that stood on one tile for 10 s or more on "a pack here" or "to
   * a pack", the ticks they stood so, and the longest.
   */
  stalls: number;
  stallTicks: number;
  longestStall: number;
}

/**
 * Runs a first-city landing of `size` with the scripted crowd of `awake`,
 * and counts, from the ramp coming down to the march, how its packs took and
 * dropped their targets (issue #508); with `toLift`, it runs on to lift-off
 * for the downs, strips, idle kills and stalls, which are counted from the
 * ramp on.
 */
export function packTargets(
  seed: number,
  size: SizeClass,
  awake: 15 | 150,
  toLift = false,
): PackTargets {
  const crowd = CROWDS[1];
  const world = crewCity({ seed, city: 1, size, level: crowd.level, tiers: crowd[awake] });
  const cycle = world.cycle as Cycle;
  while (world.tick < cycle.start + RAMP_DOWN) step(world);
  const r: PackTargets = {
    takes: 0,
    drops: 0,
    short: 0,
    underOne: 0,
    switches: 0,
    retakes: 0,
    quick: 0,
    why: {},
    inSight: SIGHT,
    dropsInSight: 0,
    downs: 0,
    stripped: 0,
    idleKills: 0,
    stalls: 0,
    stallTicks: 0,
    longestStall: 0,
  };
  const held = new Map<number, { target: number; since: number }>();
  const stoodDown = new Map<number, number>();
  const standing = new Map<number, { x: number; y: number; since: number }>();
  const stalled = (since: number): void => {
    const ticks = world.tick - since;
    if (ticks < 10 * TICKS_PER_SECOND) return;
    r.stalls++;
    r.stallTicks += ticks;
    r.longestStall = Math.max(r.longestStall, ticks);
  };
  // To the lift, which is known once the shield breaks, or to the march.
  while (
    toLift ? cycle.broke === 0 || world.tick < liftAt(cycle) : world.tick < cycle.start + MARCH
  ) {
    const counting = world.tick < cycle.start + MARCH;
    const before = new Map<number, Actor>();
    const spots = new Map<number, Point[]>();
    for (const a of world.actors) {
      if (a.kind === ADVENTURER) before.set(a.id, { ...a });
      else if (a.pack > 0) spots.set(a.pack, [...(spots.get(a.pack) ?? []), { x: a.x, y: a.y }]);
    }
    const packs = new Map((world.plate?.packs ?? []).map((p) => [p.id, { ...p }]));
    const watching = new Set<number>();
    for (const p of packs.values()) {
      const c = before.get(p.target);
      if (c && !pocketsAt(world, c.x, c.y).includes(p.pocket)) watching.add(p.id);
    }
    const events = step(world);
    for (const e of events) {
      if (e.type === "down" && e.kind === ADVENTURER) r.downs++;
      if (e.type === "down" && e.kind !== ADVENTURER && watching.has(e.pack)) r.idleKills++;
      if (e.type === "winch") r.stripped++;
    }
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      const rule = world.programs[a.program]?.rules[a.rule];
      const was = standing.get(a.id);
      const still = a.hp > 0 && (rule === "a pack here" || rule === "to a pack");
      if (was && (!still || was.x !== a.x || was.y !== a.y)) {
        stalled(was.since);
        standing.delete(a.id);
      }
      if (still && !standing.has(a.id)) standing.set(a.id, { x: a.x, y: a.y, since: world.tick });
    }
    if (!counting) continue;
    const { tick } = world;
    for (const pack of world.plate?.packs ?? []) {
      const was = held.get(pack.id);
      if (was && pack.target !== was.target) {
        r.drops++;
        const down = pack.target === 0;
        if (down && tick - was.since < 2 * TICKS_PER_SECOND) r.short++;
        if (down && tick - was.since < TICKS_PER_SECOND) r.underOne++;
        if (!down) r.switches++;
        else stoodDown.set(pack.id, tick);
        const c = before.get(was.target);
        const p = packs.get(pack.id) as PackState;
        // Downed in this very step, before the pack looked out, counts as down.
        const after = world.actors.find((a) => a.id === was.target);
        const why = !c
          ? "gone"
          : c.hp <= 0 || (after !== undefined && after.hp <= 0)
            ? "down"
            : mending(c)
              ? "mending"
              : !pocketsAt(world, c.x, c.y).includes(p.pocket)
                ? "out of the pocket"
                : armsOf(c) >= p.level + LEAVE_ALONE && !p.struck.includes(c.id)
                  ? "too strong"
                  : "other";
        r.why[why] = (r.why[why] ?? 0) + 1;
        if (
          down &&
          c &&
          !mending(c) &&
          !aboard(world.atlas, c.x, c.y) &&
          (spots.get(pack.id) ?? []).some(
            (m) => Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y)) <= SIGHT,
          )
        )
          r.dropsInSight++;
        held.delete(pack.id);
      }
      if (pack.target !== 0 && !held.has(pack.id)) {
        r.takes++;
        const down = stoodDown.get(pack.id);
        if (down !== undefined) {
          r.retakes++;
          if (tick - down < TICKS_PER_SECOND) r.quick++;
          stoodDown.delete(pack.id);
        }
        held.set(pack.id, { target: pack.target, since: tick });
      }
    }
  }
  for (const s of standing.values()) stalled(s.since);
  return r;
}
