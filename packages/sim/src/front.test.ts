// The front and the march (docs/slice.md, section 1; piece 16 of section 11,
// #599): the gather and the march worked out again here from the rule and
// compared tile by tile, what the black does to what stands on it,
// `horde_distance`, a snapshot taken mid-march, and the citizens of the
// shipped program going home ahead of it.
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { linked, walkable } from "./atlas.ts";
import { wayTo } from "./brain.ts";
import { MARCH, MARCH_TICKS, SIGHTING, siegeAt } from "./cycle.ts";
import {
  BLACK_GRACE,
  BLACK_SHARE,
  blackAt,
  blackClock,
  frontOf,
  GATHER,
  gatherOf,
  HORDE_SIGHT,
  hordeDistance,
  NEVER,
  NO_HORDE,
  nearerHome,
  PRESS,
  passesBy,
  wayOut,
} from "./front.ts";
import { putAt, setPath } from "./grid.ts";
import {
  BIOMES,
  type CitySize,
  FAR_STEP,
  generateLanding,
  type Landing,
  RIM,
  type SizeClass,
  STRIP,
} from "./landing.ts";
import { plateGround } from "./laying.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { landingOf } from "./packs.ts";
import { compileBots } from "./tactics.ts";
import { CROWDS, crewCity, frontCrowd, markFrontAway, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  hashWorld,
  homeOf,
  kindOf,
  mending,
  restore,
  snapshot,
  step,
  stepTicks,
  type World,
} from "./world.ts";

const LONG = process.env.IDLIN_LONG === "1";
const SIZES: readonly (readonly [CitySize, SizeClass])[] = [
  [1, "small"],
  [1, "medium"],
  [1, "large"],
  [2, "small"],
  [2, "medium"],
  [2, "large"],
];
// The marches of 8:30, 9:00 and 9:30.
const MARCHES = [5100, 5400, 5700];

/** A landing as the world makes it for the 15 crowd of its city. */
function landingFor(city: CitySize, size: SizeClass, seed: number): Landing {
  const level = CROWDS[city].level;
  return generateLanding({
    seed,
    city,
    size,
    biome: BIOMES[seed % BIOMES.length],
    level,
    far: Math.min(99, level + 7 + FAR_STEP[size]),
    extraDens: 1,
    extraCaches: 1,
  });
}

/** A walk over the tiles `open` lets through from `starts`, 4-connected: the steps to each, -1 where it does not reach. */
function walkFrom(
  W: number,
  H: number,
  open: (i: number) => boolean,
  starts: number[],
): Int32Array {
  const dist = new Int32Array(W * H).fill(-1);
  for (const s of starts) dist[s] = 0;
  const queue = [...starts];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (dist[j] !== -1 || !open(j)) continue;
      dist[j] = (dist[i] as number) + 1;
      queue.push(j);
    }
  }
  return dist;
}

/** The ground the black takes, the strip, the yard, and each tile's gather, worked out from the rule. */
function groundOf(landing: Landing) {
  const W = landing.width;
  const H = landing.height;
  const N = W * H;
  const { open, walk } = plateGround(landing);
  const yardTiles: number[] = [];
  for (let i = 0; i < N; i++) if (landing.districtAt[i] === 0) yardTiles.push(i);
  // The strip: within STRIP steps of the yard, counted over every tile.
  const fromYard = walkFrom(W, H, () => true, yardTiles);
  const ground = (i: number): boolean =>
    open[i] === true && (walk[i] as number) >= 0 && (fromYard[i] as number) > STRIP;
  const gaps = landing.entries.map((e) => e.y * W + e.x).filter((i) => (walk[i] as number) >= 0);
  const fromGap = walkFrom(W, H, (i) => open[i] === true, gaps);
  const gather = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    if (!ground(i)) continue;
    const x = i % W;
    const y = (i - x) / W;
    // Ground in the rim, the way in at a gap, counts as its first row.
    const rows = Math.max(0, Math.min(x, y, W - 1 - x, H - 1 - y) - RIM);
    const g = fromGap[i] as number;
    gather[i] = g < 0 ? rows : Math.min(rows, g);
  }
  const strip: number[] = [];
  for (let i = 0; i < N; i++)
    if (open[i] && (fromYard[i] as number) > 0 && (fromYard[i] as number) <= STRIP) strip.push(i);
  return { W, H, N, ground, gather, fromYard, strip, open };
}

/** g at tick t for a march at `march`, as section 1 gives it. */
const g = (G: number, march: number, t: number): number =>
  1 + Math.floor(((G - 1) * (t - SIGHTING)) / (march - SIGHTING));

describe("the front", () => {
  // Twenty landings of each size in the long run, one in the gate.
  const seeds = LONG ? 20 : 1;
  for (const [city, size] of SIZES)
    it(`gathers and marches by section 1's rule on ${seeds} landings, city ${city} ${size}`, () => {
      for (let seed = 1; seed <= seeds; seed++) {
        const landing = landingFor(city, size, seed);
        const { W, H, N, ground, gather, fromYard, strip, open } = groundOf(landing);
        expect(Array.from(gatherOf(landing))).toEqual(Array.from(gather));
        const G = GATHER[city];
        for (const march of MARCHES) {
          const { taken } = frontOf(landing, march);
          // The gather: from the sighting to the march the black holds exactly
          // the ground whose gather is under g, which is G at the march. The
          // first tick g passes k:
          const first: number[] = [];
          for (let t = SIGHTING; t <= march; t++) {
            const now = g(G, march, t);
            for (let k = 0; k < now; k++) first[k] ??= t;
          }
          for (let i = 0; i < N; i++) {
            const k = gather[i] as number;
            const at = taken[i] as number;
            if (k >= 0 && k < G) expect(at, `tile ${i}, gather ${k}`).toBe(first[k]);
            else expect(at > march, `tile ${i} held by the march`).toBe(true);
          }
          // No side has more than half again another's black, for its length.
          for (let depth = 1; depth <= G; depth++) {
            const sides = [0, 0, 0, 0];
            for (let i = 0; i < N; i++) {
              const k = gather[i] as number;
              if (k < 0 || k >= depth) continue;
              const x = i % W;
              const y = (i - x) / W;
              const d = [y, W - 1 - x, H - 1 - y, x];
              const side = d.indexOf(Math.min(...d));
              sides[side] = (sides[side] as number) + 1;
            }
            const per = sides.map((n, side) => n / (side % 2 === 0 ? W : H));
            expect(Math.max(...per)).toBeLessThanOrEqual(1.5 * Math.min(...per));
          }
          // The march: h from the black at the march over the ground, d to the strip.
          const atMarch: number[] = [];
          for (let i = 0; i < N; i++) {
            const k = gather[i] as number;
            if (k >= 0 && k < G) atMarch.push(i);
          }
          const h = walkFrom(W, H, (i) => gather[i] !== -1, atMarch);
          const d = walkFrom(W, H, (i) => open[i] === true, strip);
          for (let i = 0; i < N; i++) {
            if (gather[i] === -1) {
              // The strip and the yard, and what is not ground, are never taken.
              if ((fromYard[i] as number) <= STRIP) expect(taken[i]).toBe(NEVER);
              continue;
            }
            const at = taken[i] as number;
            // Every tile of ground is taken by the time the front is at the strip.
            expect(at).toBeLessThanOrEqual(march + MARCH_TICKS);
            const hi = h[i] as number;
            if (hi === 0) continue;
            if (hi < 0) {
              expect(at).toBe(march + MARCH_TICKS);
              continue;
            }
            const x = i % W;
            const y = (i - x) / W;
            let back = Number.POSITIVE_INFINITY;
            for (const [dx, dy] of NEIGHBOURS) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
              const j = ny * W + nx;
              if (h[j] === hi - 1) back = Math.min(back, taken[j] as number);
            }
            const di = Math.max(1, d[i] as number);
            const rule = march + Math.ceil((MARCH_TICKS * hi) / (hi + di));
            expect(at, `tile ${i}`).toBe(Math.max(rule, back));
            // Never cut off: the tile before it on its way is taken no later.
            expect(back).toBeLessThanOrEqual(at);
          }
          expect(atMarch.every(ground)).toBe(true);
        }
      }
    });
});

const STILL = compileBots({ still: 'otherwise as "stand" -> wait(100)' });

/** A city of the first city's 15 crowd on a small landing, `tick` into its first cycle. */
function cityAt(seed: number, tick: number, programs = STILL): World {
  const world = crewCity({
    seed,
    city: 1,
    size: "small",
    level: CROWDS[1].level,
    tiers: CROWDS[1][15],
    programs,
  });
  const cycle = world.cycle as NonNullable<World["cycle"]>;
  while (world.tick < cycle.start + tick) step(world);
  return world;
}

/** A tile of the landing's ground, in world coordinates, whose tick `pick` accepts, with nobody on it. */
function tileTakenAt(world: World, pick: (taken: number) => boolean): Point {
  const on = landingOf(world);
  if (!on) throw new Error("not on a landing");
  const { taken, width } = frontOf(on.landing, MARCH);
  for (let i = 0; i < taken.length; i++) {
    const t = taken[i] as number;
    if (t === NEVER || !pick(t)) continue;
    const x = (i % width) - on.ox;
    const y = Math.floor(i / width) - on.oy;
    if (!world.actors.some((a) => a.x === x && a.y === y)) return { x, y };
  }
  throw new Error("no such tile");
}

describe("what the black takes", () => {
  it("a monster on it is removed and not counted, a drop there is lost, and a citizen loses a tenth of its life a second from the third", () => {
    const world = cityAt(
      1,
      SIGHTING - 1,
      compileBots({ deckhand: "otherwise -> wait(100)", still: "otherwise -> wait(100)" }),
    );
    const plate = world.plate as NonNullable<World["plate"]>;
    const monster = world.actors.find((a) => a.kind !== ADVENTURER) as Actor;
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    const rim = tileTakenAt(world, (t) => t === SIGHTING);
    putAt(world, monster, rim.x, rim.y);
    Object.assign(monster, { path: [], moveTicksLeft: 0 });
    const kills = plate.kills;
    world.drops.push({
      id: world.nextDrop++,
      x: rim.x,
      y: rim.y,
      tick: world.tick,
      owner: citizen.id,
      kind: "salvage",
      item: null,
    });
    const events = step(world);
    // Nobody is paid for it, and nothing drops.
    expect(events.some((e) => e.type === "experience" || e.type === "drop")).toBe(false);
    expect(world.actors.includes(monster)).toBe(false);
    expect(plate.kills).toBe(kills);
    expect(world.drops.some((d) => d.x === rim.x && d.y === rim.y)).toBe(false);
    // The citizen, made to stand still on ground the black took at the sighting.
    Object.assign(citizen, { program: "still", path: [], moveTicksLeft: 0, wait: 0, rule: -1 });
    const other = tileTakenAt(world, (t) => t === SIGHTING);
    putAt(world, citizen, other.x, other.y);
    citizen.hp = kindOf(world, citizen).hp;
    const full = citizen.hp;
    const share = Math.max(1, Math.floor(full / BLACK_SHARE));
    const cycle = world.cycle as NonNullable<World["cycle"]>;
    const lost: number[] = [];
    while (world.tick < cycle.start + SIGHTING + 60) {
      const before = citizen.hp;
      step(world);
      if (citizen.hp < before) lost.push(world.tick - cycle.start - SIGHTING);
    }
    expect(lost).toEqual([BLACK_GRACE, BLACK_GRACE + 10, BLACK_GRACE + 20, BLACK_GRACE + 30]);
    expect(citizen.hp).toBe(full - 4 * share);
  });

  it("a den whose mouth the black takes loses the packs still in it, with no pack let out and no roll", () => {
    const world = cityAt(2, SIGHTING);
    const plate = world.plate as NonNullable<World["plate"]>;
    const on = landingOf(world);
    if (!on) throw new Error("not on a landing");
    const front = frontOf(on.landing, MARCH);
    const cycle = world.cycle as NonNullable<World["cycle"]>;
    const takenAt = (p: Point): number =>
      front.taken[(p.y + on.oy) * front.width + p.x + on.ox] as number;
    const den = [...plate.dens].sort((a, b) => takenAt(a) - takenAt(b))[0];
    if (!den) throw new Error("no den");
    const at = takenAt(den);
    expect(at).toBeLessThan(MARCH + MARCH_TICKS);
    // Packs still inside, whatever the den let out before.
    den.queue = [{ kind: 0, level: den.level, pay: 1, per: 1, owner: 0 }, ...den.queue];
    while (world.tick < cycle.start + at - 1) step(world);
    expect(den.queue.length).toBeGreaterThan(0);
    const nextPack = plate.nextPack;
    const nextDrop = world.nextDrop;
    step(world);
    expect(den.queue).toEqual([]);
    expect(den.owed).toBe(0);
    // No pack came out of it, and nothing dropped by its mouth.
    expect(plate.nextPack).toBe(nextPack);
    const byMouth = world.drops.filter(
      (d) => d.id >= nextDrop && Math.max(Math.abs(d.x - den.x), Math.abs(d.y - den.y)) <= 2,
    );
    expect(byMouth).toEqual([]);
    for (let i = 0; i < 100; i++) step(world);
    expect(den.queue).toEqual([]);
  });
});

describe("horde_distance", () => {
  it("is the steps in a straight grid line to the nearest tile the black holds, 9999 past 24 and before the sighting", () => {
    const world = cityAt(3, SIGHTING - 1);
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    expect(hordeDistance(world, citizen)).toBe(NO_HORDE);
    const on = landingOf(world);
    if (!on) throw new Error("not on a landing");
    const { taken, width, height, out } = frontOf(on.landing, MARCH);
    const cycle = world.cycle as NonNullable<World["cycle"]>;
    for (const t of [SIGHTING, SIGHTING + 333, MARCH, MARCH + 400, MARCH + MARCH_TICKS]) {
      while (world.tick < cycle.start + t) step(world);
      for (let n = 0; n < 400; n++) {
        const lx = (n * 7919) % width;
        const ly = (n * 104_729) % height;
        let best = NO_HORDE;
        for (let i = 0; i < taken.length; i++) {
          if ((taken[i] as number) > t) continue;
          const d = Math.abs((i % width) - lx) + Math.abs(Math.floor(i / width) - ly);
          if (d <= HORDE_SIGHT && d < best) best = d;
        }
        const p = { x: lx - on.ox, y: ly - on.oy };
        const safe = t >= MARCH + MARCH_TICKS && out[ly * width + lx] === 0;
        expect(hordeDistance(world, p), `(${lx}, ${ly}) at ${t}`).toBe(safe ? NO_HORDE : best);
        expect(blackAt(world, p.x, p.y)).toBe(best === 0);
      }
    }
  });
});

describe("the black and a snapshot", () => {
  it("a world snapshotted mid-march and restored goes on to the same hash", () => {
    const world = cityAt(4, MARCH + 200);
    const copy = restore(snapshot(world), null, { ...shippedPrograms(), ...STILL }, {});
    expect(hashWorld(copy)).toBe(hashWorld(world));
    for (let i = 0; i < 300; i++) {
      step(world);
      step(copy);
    }
    expect(hashWorld(copy)).toBe(hashWorld(world));
  });
});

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
function homeAhead(world: World, inspect?: (world: World) => void) {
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

function pressedCrowd(seed: number, size: SizeClass): World {
  if (LONG) return frontCrowd(seed, 2, size, 150);
  // The snapshots stop one tick before the first possible exposure to the black.
  // Refresh with: docker compose run --rm dev node packages/sim/scripts/front-fixtures.ts
  const fixture = new URL(`./fixtures/front-${seed}.snapshot`, import.meta.url);
  const world = restore(readFileSync(fixture, "utf8"), null, shippedPrograms(), {});
  expect(world.tick).toBe(SIGHTING - 1);
  expect(world.actors.filter((a) => a.kind === ADVENTURER)).toHaveLength(150);
  markFrontAway(world);
  return world;
}

describe("pressed citizens", () => {
  it("leaves a dead end whose only exit was taken earlier", () => {
    const world = cityAt(1, MARCH);
    const on = landingOf(world);
    if (!on || !world.cycle) throw new Error("not on a landing");
    const { taken, width } = frontOf(on.landing, MARCH);
    const clock = blackClock(world);
    if (!clock) throw new Error("no front");
    let pocket: Point | undefined;
    let exit: Point | undefined;
    for (let i = 0; i < taken.length; i++) {
      const t = taken[i] as number;
      if (t <= MARCH || t >= MARCH + MARCH_TICKS) continue;
      const x = (i % width) - on.ox;
      const y = Math.floor(i / width) - on.oy;
      if (!walkable(world.atlas, x, y)) continue;
      const neighbours = NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((p) =>
        walkable(world.atlas, p.x, p.y),
      );
      const [only] = neighbours;
      if (neighbours.length !== 1 || !only || clock(only.x, only.y) >= clock(x, y)) continue;
      pocket = { x, y };
      exit = only;
      break;
    }
    if (!pocket || !exit) throw new Error("no dead end");
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    while (world.tick < clock(pocket.x, pocket.y)) step(world);
    putAt(world, citizen, pocket.x, pocket.y);
    expect(blackAt(world, citizen.x, citizen.y)).toBe(true);
    Object.assign(citizen, { moveTicksLeft: 0, recover: 0, windup: 0 });
    const path = wayTo(world, citizen, exit);
    expect(path[0]).toEqual(exit);
    setPath(world, citizen, path);
    step(world);
    expect({ x: citizen.x, y: citizen.y }).toEqual(exit);
  });

  it("leaves the black by the shortest way out when no tile beside it is one, whatever its walk is for", () => {
    const world = cityAt(5, SIGHTING);
    const on = landingOf(world);
    const clock = blackClock(world);
    if (!on || !clock) throw new Error("not on a landing");
    const { atlas } = world;
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    const pace = stepTicks(world, citizen);
    const monster = (x: number, y: number): boolean =>
      world.actors.some((a) => a.kind !== ADVENTURER && a.hp > 0 && a.x === x && a.y === y);
    // The fewest steps from (x, y) to a way out (front.ts, `wayOut`), stepping on no monster.
    const stepsOut = (x: number, y: number): number => {
      const seen = new Set([`${x},${y}`]);
      let ring = [{ x, y }];
      for (let n = 1; ring.length > 0 && n <= 40; n++) {
        const next: Point[] = [];
        for (const p of ring)
          for (const [dx, dy] of NEIGHBOURS) {
            const q = { x: p.x + dx, y: p.y + dy };
            const key = `${q.x},${q.y}`;
            if (seen.has(key) || !linked(atlas, p.x, p.y, q.x, q.y) || monster(q.x, q.y)) continue;
            if (wayOut(world, clock, q.x, q.y, world.tick + n * pace, pace)) return n;
            seen.add(key);
            next.push(q);
          }
        ring = next;
      }
      return -1;
    };
    const { taken, width } = frontOf(on.landing, MARCH);
    const home = homeOf(world);
    let checked = 0;
    for (let i = 0; i < taken.length && checked < 40; i += 7) {
      if (taken[i] !== SIGHTING) continue;
      const x = (i % width) - on.ox;
      const y = Math.floor(i / width) - on.oy;
      if (!walkable(atlas, x, y) || world.actors.some((a) => a.x === x && a.y === y)) continue;
      putAt(world, citizen, x, y);
      Object.assign(citizen, { path: [], moveTicksLeft: 0 });
      const k = stepsOut(x, y);
      // Next to an open exit the walk takes it (`keepsOff`).
      if (k < 2) continue;
      const at = wayTo(world, citizen, home)[k - 1];
      expect(
        at !== undefined && wayOut(world, clock, at.x, at.y, world.tick + k * pace, pace),
        `from (${x}, ${y}), ${k} steps`,
      ).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("from the sighting, passes beside monsters on a step nearer home, and not on one further away", () => {
    const before = cityAt(6, SIGHTING - 1);
    const after = cityAt(6, SIGHTING);
    const { atlas } = after;
    const home = homeOf(after);
    // Steps from home by the walk, out to 40.
    const fromHome = new Map([[`${home.x},${home.y}`, 0]]);
    const out: Point[] = [];
    let ring = [home];
    for (let n = 1; n <= 40; n++) {
      const next: Point[] = [];
      for (const p of ring)
        for (const [dx, dy] of NEIGHBOURS) {
          const q = { x: p.x + dx, y: p.y + dy };
          if (fromHome.has(`${q.x},${q.y}`) || !linked(atlas, p.x, p.y, q.x, q.y)) continue;
          fromHome.set(`${q.x},${q.y}`, n);
          next.push(q);
          if (n === 30 && !aboard(atlas, q.x, q.y)) out.push(q);
        }
      ring = next;
    }
    const steps = (p: Point): number => fromHome.get(`${p.x},${p.y}`) ?? -1;
    let checked = 0;
    for (const p of out) {
      if (hordeDistance(after, p) < PRESS) continue;
      const around = NEIGHBOURS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })).filter((q) =>
        linked(atlas, p.x, p.y, q.x, q.y),
      );
      const nearer = around.find((q) => steps(q) === 29);
      const further = around.find((q) => steps(q) === 31);
      if (!nearer || !further) continue;
      expect(passesBy(before, p, nearer), `(${p.x}, ${p.y}) before the sighting`).toBe(false);
      expect(passesBy(after, p, nearer), `(${p.x}, ${p.y}) to (${nearer.x}, ${nearer.y})`).toBe(
        true,
      );
      expect(passesBy(after, p, further), `(${p.x}, ${p.y}) to (${further.x}, ${further.y})`).toBe(
        false,
      );
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("at the sighting, a Deckhand walking out decides again, and one walking home walks on", () => {
    const world = cityAt(7, SIGHTING - 1);
    const [out, back] = world.actors.filter((a) => a.kind === ADVENTURER && !mending(a)) as [
      Actor,
      Actor,
    ];
    const home = homeOf(world);
    // Ground the black takes late in the march, near the strip, and a tile further out.
    const ground: Point[] = [];
    const on = landingOf(world);
    if (!on) throw new Error("not on a landing");
    const { taken, width } = frontOf(on.landing, MARCH);
    for (let i = 0; i < taken.length; i++) {
      const t = taken[i] as number;
      if (t === NEVER || t < MARCH + MARCH_TICKS / 2) continue;
      const x = (i % width) - on.ox;
      const y = Math.floor(i / width) - on.oy;
      if (walkable(world.atlas, x, y) && !world.actors.some((a) => a.x === x && a.y === y))
        ground.push({ x, y });
    }
    const [from, beside] = ground as [Point, Point];
    putAt(world, out, from.x, from.y);
    putAt(world, back, beside.x, beside.y);
    const far = tileTakenAt(world, (t) => t >= MARCH && t < MARCH + MARCH_TICKS / 4);
    for (const [citizen, to] of [
      [out, far],
      [back, home],
    ] as const) {
      Object.assign(citizen, { moveTicksLeft: 0, wait: 0, blocked: 0, heard: world.tick });
      setPath(world, citizen, wayTo(world, citizen, to));
    }
    const outEnd = out.path.at(-1) as Point;
    const homeEnd = back.path.at(-1) as Point;
    expect(out.path.length).toBeGreaterThan(10);
    expect(nearerHome(world, out, outEnd)).toBe(false);
    expect(aboard(world.atlas, homeEnd.x, homeEnd.y)).toBe(true);
    step(world);
    expect(out.path.at(-1)).not.toEqual(outEnd);
    expect(back.path.at(-1)).toEqual(homeEnd);
  });

  it(
    "brings Minnow_Max out without retracing the retreat on city 2 large, seed 53",
    () => {
      const trail: Point[] = [];
      const { blackLoss } = homeAhead(pressedCrowd(53, "large"), (world) => {
        const tick = world.tick - (world.cycle?.start ?? 0);
        if (tick < 5589 || tick > 5808) return;
        const citizen = world.actors.find((a) => a.name === "Minnow_Max");
        if (!citizen) throw new Error("Minnow_Max is missing");
        const last = trail.at(-1);
        if (last?.x !== citizen.x || last.y !== citizen.y)
          trail.push({ x: citizen.x, y: citizen.y });
      });
      const bouncing = trail.some((p, i) => {
        const back = trail[i + 2];
        const again = trail[i + 4];
        return back?.x === p.x && back.y === p.y && again?.x === p.x && again.y === p.y;
      });
      expect(bouncing).toBe(false);
      expect(blackLoss).not.toContain("Minnow_Max");
    },
    LONG ? 300_000 : undefined,
  );

  it(
    "gets the away crowd home on city 2 small, seed 81",
    () => {
      const { awayOnBlack, awayOut } = homeAhead(pressedCrowd(81, "small"));
      expect(awayOnBlack).toEqual([]);
      expect(awayOut).toEqual([]);
    },
    LONG ? 300_000 : undefined,
  );

  it("turns the away crowd off its pack routes at the sighting on city 2 medium, seed 4", () => {
    const { awayOnBlack, awayOut } = homeAhead(frontCrowd(4, 2, "medium", 15));
    expect(awayOnBlack).toEqual([]);
    expect(awayOut).toEqual([]);
  });
});

describe("home ahead of the front", () => {
  // In the long run 100 landings at each crowd, round the six sizes, seeds 1
  // to 100; in the gate one landing at 15.
  const sets: [CitySize, SizeClass, 15 | 150, number[]][] = LONG
    ? ([15, 150] as const).flatMap((crowd) =>
        SIZES.map(([city, size], s): [CitySize, SizeClass, 15 | 150, number[]] => [
          city,
          size,
          crowd,
          Array.from({ length: 100 }, (_, n) => n + 1).filter((n) => n % SIZES.length === s),
        ]),
      )
    : [[1, "medium", 15, [1]]];
  const missed: string[] = [];
  let citizens = 0;
  afterAll(() => {
    // No landing misses (#669 traced and fixed the last eight). A ceiling
    // here counts the citizens as well as the landings, so that one landing
    // going from one citizen missing to ten fails it.
    if (LONG && missed.length > 0) console.info(missed.join("\n"));
    expect({ landings: missed.length, citizens }, missed.join("\n")).toEqual({
      landings: 0,
      citizens: 0,
    });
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
});
