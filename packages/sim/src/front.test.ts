// The front and the march (docs/slice.md, section 1; piece 16 of section 11,
// #599): the gather and the march worked out again here from the rule and
// compared tile by tile, what the black does to what stands on it,
// `horde_distance`, a snapshot taken mid-march, and the citizens of the
// shipped program going home ahead of it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { linked, walkable } from "./atlas.ts";
import { CLOSED, gatherCosts, STEP_LEAST, STEP_MOST, stepCosts } from "./band.ts";
import { wayTo } from "./brain.ts";
import { MARCH, MARCH_TICKS, SIGHTING } from "./cycle.ts";
import {
  BLACK_GRACE,
  BLACK_SHARE,
  blackAt,
  blackClock,
  cutOff,
  frontOf,
  GATHER,
  gatherOf,
  HORDE_SIGHT,
  hordeDistance,
  NEVER,
  NO_HORDE,
  nearerHome,
  ROW,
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
import { noStatus } from "./status.ts";
import { compileBots } from "./tactics.ts";
import {
  CROWDS,
  crewCity,
  frontCrowd,
  homeAhead,
  homeAheadSweep,
  markFrontAway,
  shippedPrograms,
} from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  hashWorld,
  homeOf,
  kindOf,
  mending,
  restore,
  STEP_TICKS,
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
  // The least cost from the ground on the rim and the row inside it, at 0, and from the land's
  // edge, a step costing what `gatherCosts` gives for the tile stepped onto and CLOSED times that
  // onto closed ground, relaxed until nothing changes.
  const cost = gatherCosts(landing);
  const depthOf = (i: number): number => {
    const x = i % W;
    const y = (i - x) / W;
    return Math.min(x, y, W - 1 - x, H - 1 - y);
  };
  const least = new Float64Array(N).fill(Number.POSITIVE_INFINITY);
  for (let i = 0; i < N; i++) {
    if (!ground(i)) continue;
    if (depthOf(i) <= RIM) least[i] = 0;
    else if (
      NEIGHBOURS.some(([dx, dy]) => {
        const x = (i % W) + dx;
        const y = Math.floor(i / W) + dy;
        return landing.outside[y * W + x] === true;
      })
    )
      least[i] = cost[i] as number;
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < N; i++) {
      const step = (cost[i] as number) * (open[i] ? 1 : CLOSED);
      const x = i % W;
      const y = (i - x) / W;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const via = (least[ny * W + nx] as number) + step;
        if (via < (least[i] as number)) {
          least[i] = via;
          changed = true;
        }
      }
    }
  }
  const gather = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    if (!ground(i)) continue;
    const d = least[i] as number;
    gather[i] = !Number.isFinite(d) ? 0x7fff : d === 0 ? 0 : d + ROW - 1;
  }
  const strip: number[] = [];
  for (let i = 0; i < N; i++)
    if (open[i] && (fromYard[i] as number) > 0 && (fromYard[i] as number) <= STRIP) strip.push(i);
  return { W, H, N, ground, gather, fromYard, strip, open };
}

/** How deep the black has gathered at tick t for a march at `march`, in tenths of a row, as section 1 gives it. */
const g = (G: number, march: number, t: number): number =>
  ROW + Math.floor((ROW * (G - 1) * (t - SIGHTING)) / (march - SIGHTING));

describe("the front", () => {
  // Twenty landings of each size in the long run, one in the gate.
  const seeds = LONG ? 20 : 1;
  // A landing takes about 0.5 s here, alone in the dev container: 150 to 180 ms to generate,
  // some 40 ms for the front's three marches, and the rest checking every tile. Twenty of
  // them took 8 to 11 s a size, and up to 31 s on CI's runner beside the long run's other
  // files. The limit only catches a hang.
  for (const [city, size] of SIZES)
    it(`gathers and marches by section 1's rule on ${seeds} landings, city ${city} ${size}`, {
      timeout: LONG ? 120_000 : 30_000,
    }, () => {
      for (let seed = 1; seed <= seeds; seed++) {
        const landing = landingFor(city, size, seed);
        const { W, H, N, ground, gather, fromYard, strip, open } = groundOf(landing);
        expect(Array.from(gatherOf(landing))).toEqual(Array.from(gather));
        const G = GATHER[city];
        for (const march of MARCHES) {
          const { taken } = frontOf(landing, march);
          // The gather: from the sighting to the march the black holds exactly
          // the ground whose gather is under g, which is ROW * G at the march.
          // The first tick g passes k:
          const first: number[] = [];
          for (let t = SIGHTING; t <= march; t++) {
            const now = g(G, march, t);
            for (let k = 0; k < now; k++) first[k] ??= t;
          }
          for (let i = 0; i < N; i++) {
            const k = gather[i] as number;
            const at = taken[i] as number;
            if (k >= 0 && k < ROW * G) expect(at, `tile ${i}, gather ${k}`).toBe(first[k]);
            else expect(at > march, `tile ${i} held by the march`).toBe(true);
          }
          // The ground alone at the march, where every side holds rows enough to compare: no side
          // holds more than 1.8 times another's for its length (1.79 at worst on seeds 1 to 20).
          // This is the count `gatherCosts` evens. The land past the edge is left out: the live
          // landing draws it at dusk, not as the black, and its depth along a side is the bays'
          // and not the gather's.
          const walked = [0, 0, 0, 0];
          for (let i = 0; i < N; i++) {
            const k = gather[i] as number;
            if (k < 0 || k >= G * ROW) continue;
            const x = i % W;
            const y = (i - x) / W;
            const d = [y, W - 1 - x, H - 1 - y, x];
            const side = d.indexOf(Math.min(...d));
            walked[side] = (walked[side] as number) + 1;
          }
          const alone = walked.map((n, side) => n / (side % 2 === 0 ? W : H));
          expect(Math.max(...alone)).toBeLessThanOrEqual(1.8 * Math.min(...alone));
          // The march: h from the black at the march over the ground, d to the strip.
          const atMarch: number[] = [];
          for (let i = 0; i < N; i++) {
            const k = gather[i] as number;
            if (k >= 0 && k < ROW * G) atMarch.push(i);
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
    expect(at).toBeGreaterThan(world.tick - cycle.start + 1);
    while (world.tick < cycle.start + at - 1) step(world);
    // Packs still inside on the tick before, whatever the den let out before.
    den.queue = [{ kind: 0, level: den.level, pay: 1, per: 1, owner: 0 }, ...den.queue];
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

  it("a world snapshotted in the gather and restored goes on through the march to the same hash", () => {
    const world = cityAt(4, SIGHTING + 250, shippedPrograms());
    const copy = restore(snapshot(world), null, shippedPrograms(), {});
    expect(hashWorld(copy)).toBe(hashWorld(world));
    const cycle = world.cycle as NonNullable<World["cycle"]>;
    while (world.tick < cycle.start + MARCH + 100) {
      step(world);
      step(copy);
    }
    expect(hashWorld(copy)).toBe(hashWorld(world));
  });
});

describe("the gather's edge", () => {
  it("costs every step from STEP_LEAST to STEP_MOST tenths of a row, spread evenly along each side", () => {
    for (const [city, size] of SIZES) {
      const landing = landingFor(city, size, 1);
      const costs = stepCosts(landing);
      expect(Math.min(...costs)).toBeGreaterThanOrEqual(STEP_LEAST);
      expect(Math.max(...costs)).toBeLessThanOrEqual(STEP_MOST);
      // Along the north side's first row inside the rim, the cheap half and the dear half of the
      // range each take between a third and two thirds of the places.
      const { width: W } = landing;
      const row = Array.from(costs.subarray((RIM + 1) * W, (RIM + 2) * W)).slice(RIM + 1, -RIM - 1);
      const cheap = row.filter((c) => c * 2 < STEP_LEAST + STEP_MOST).length;
      expect(cheap * 3, `city ${city} ${size}`).toBeGreaterThan(row.length);
      expect(cheap * 3, `city ${city} ${size}`).toBeLessThan(row.length * 2);
      // The scaled costs the gather walks by never go under STEP_LEAST, and within three rows past
      // the sighting's band never under a row, so the sighting's band stays the rim and the row
      // inside it, and the black gathers there no faster than the rows did.
      const walked = gatherCosts(landing);
      const H = landing.height;
      walked.forEach((c, i) => {
        const x = i % W;
        const y = (i - x) / W;
        const near = Math.min(x, y, W - 1 - x, H - 1 - y) <= RIM + 3;
        expect(c, `tile ${i}`).toBeGreaterThanOrEqual(near ? ROW : STEP_LEAST);
      });
      // Those rows are not all a row's cost: along the north side's first row past the band some
      // steps cost about a row and some near three, so the edge is uneven from the sighting on.
      const first = Array.from(walked.subarray((RIM + 1) * W, (RIM + 2) * W)).slice(
        RIM + 1,
        -RIM - 1,
      );
      expect(Math.min(...first), `city ${city} ${size}`).toBeLessThanOrEqual(ROW + 2);
      expect(Math.max(...first), `city ${city} ${size}`).toBeGreaterThanOrEqual(ROW * 2 + 5);
    }
  });

  // The rule this replaced held ground by its rows in from the rim, so on a run of open ground the
  // black's edge at the march was a straight line along every side.
  it("runs in further on some stretches of each side than on others by the march", () => {
    for (const [city, size] of SIZES) {
      const landing = landingFor(city, size, 1);
      const { width: W, height: H } = landing;
      const gather = gatherOf(landing);
      const G = GATHER[city];
      const reach = 2 * G + 2;
      // For each side, down each line in from it that is ground for `reach` rows past the land's
      // edge, how many of those rows the black holds at the march: never the same on every line,
      // and four rows or more apart on some side.
      const spreads: number[] = [];
      for (const side of [0, 1, 2, 3]) {
        const across = side % 2 === 0 ? W : H;
        const depths: number[] = [];
        const tileOf = (a: number, r: number): number => {
          const [x, y] = [
            [a, r],
            [W - 1 - r, a],
            [a, H - 1 - r],
            [r, a],
          ][side] as [number, number];
          return y * W + x;
        };
        for (let a = reach; a < across - reach; a++) {
          // The first row past the rim and the land's edge.
          let first = RIM;
          while (first < across && landing.outside[tileOf(a, first)]) first++;
          let held = 0;
          let ground = true;
          for (let r = first + 1; r <= first + reach && ground; r++) {
            const k = gather[tileOf(a, r)] as number;
            if (k < 0) ground = false;
            else if (k < ROW * G) held++;
          }
          if (ground) depths.push(held);
        }
        const what = `city ${city} ${size}, side ${side}: ${depths.join(" ")}`;
        // A side that is mostly woods, water and rock has too few such lines to say.
        if (depths.length < 4) continue;
        const spread = Math.max(...depths) - Math.min(...depths);
        expect(spread, what).toBeGreaterThanOrEqual(2);
        spreads.push(spread);
      }
      expect(spreads.length, `city ${city} ${size}`).toBeGreaterThanOrEqual(2);
      expect(Math.max(...spreads), `city ${city} ${size}`).toBeGreaterThanOrEqual(4);
    }
  });
});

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

  // A pocket whose mouth the black took lately: the citizen in it is cut off
  // but not on the black, and its way out crosses ground the black took less
  // than BLACK_GRACE before. `wayTo` gives that way and the step check lets
  // it walk it (world.ts, `dash`), so it is off the black before the black
  // has held any tile it stands on for BLACK_GRACE (#831).
  it("dashes out of a pocket whose mouth the black took lately, across the black", () => {
    // City 1 large, seed 4, with the 15 crowd: at (16, -38) 300 ticks
    // after the sighting the gather has lately taken the pocket's mouth, and
    // the tile itself stays open for 100 ticks more. The citizen walks out
    // with an empty bag and no status, at the unladen pace: which citizen
    // the fights leave carrying what by then is not what this tests, and at
    // a laden 6 ticks a step the black's tiles take longer than BLACK_GRACE
    // to cross. (Before the land's edge, #891, this was seed 23 at the
    // sighting, whose band then shut a pocket.)
    const world = frontCrowd(4, 1, "large", 15);
    const cycle = world.cycle as NonNullable<World["cycle"]>;
    while (world.tick < cycle.start + SIGHTING + 300) step(world);
    const clock = blackClock(world) as (x: number, y: number) => number;
    const citizen = world.actors.find(
      (a) => a.kind === ADVENTURER && !mending(a) && world.tick - a.heard < 12_000,
    ) as Actor;
    const from = { x: 16, y: -38 };
    putAt(world, citizen, from.x, from.y);
    Object.assign(citizen, { path: [], moveTicksLeft: 0, recover: 0, windup: 0, wait: 0 });
    Object.assign(citizen, { rule: -1, stalled: 0, heard: world.tick });
    Object.assign(citizen, { haul: [], status: noStatus() });
    expect(stepTicks(world, citizen)).toBe(STEP_TICKS);
    expect(clock(from.x, from.y)).toBeGreaterThan(world.tick + 100);
    expect(cutOff(world, from, stepTicks(world, citizen))).toBeLessThan(world.tick);
    let crossed = false;
    let longest = 0;
    while (world.tick < cycle.start + SIGHTING + 355) {
      step(world);
      if (blackAt(world, citizen.x, citizen.y)) {
        crossed = true;
        longest = Math.max(longest, world.tick - clock(citizen.x, citizen.y));
      }
    }
    // It took the way across the black, rather than standing until the black
    // took its own tile, and is off the black with none of it held long
    // enough to cost it life.
    expect(crossed).toBe(true);
    expect(clock(citizen.x, citizen.y)).toBeGreaterThan(world.tick);
    expect(longest).toBeLessThan(BLACK_GRACE);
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
    for (let i = 0; i < taken.length && checked < 40; i += 3) {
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

  // Every Deckhand with a walk decides again at the sighting, the one walking
  // home too: a walk home chosen before it, such as a "bank" walk, can run by
  // ground the black then cuts off first (honk_honk_, city 2 large, seed 47,
  // on #794). One whose way home is still open keeps walking home.
  it("at the sighting, a Deckhand walking out decides again, and one walking home still walks home", () => {
    // The seed matters: the first two citizens up must re-decide "nothing
    // left" walking out and "bank" walking home. Seed 2 does (seed 1 did
    // before the land's edge, #891).
    const world = cityAt(2, SIGHTING - 1);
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
    // At a margin of 120 neither has time for the drop that lies between
    // them; at 30 both went for it.
    const margin = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
    out.params[margin] = back.params[margin] = 120;
    for (const [citizen, to] of [
      [out, far],
      [back, home],
    ] as const) {
      // Set down mid-swing from a fight where it stood, it would not decide
      // on the sighting's tick.
      Object.assign(citizen, {
        moveTicksLeft: 0,
        wait: 0,
        blocked: 0,
        windup: 0,
        recover: 0,
        heard: world.tick,
      });
      setPath(world, citizen, wayTo(world, citizen, to));
    }
    const outEnd = out.path.at(-1) as Point;
    const homeEnd = back.path.at(-1) as Point;
    expect(out.path.length).toBeGreaterThan(10);
    expect(nearerHome(world, out, outEnd)).toBe(false);
    expect(aboard(world.atlas, homeEnd.x, homeEnd.y)).toBe(true);
    step(world);
    expect(out.path.at(-1)).not.toEqual(outEnd);
    const backEnd = back.path.at(-1) as Point;
    expect(aboard(world.atlas, backEnd.x, backEnd.y)).toBe(true);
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

  it("brings SirNapsAlot home past the monster that shadows it on city 1 small, seed 36", () => {
    // Away, it takes the way home a step at a time. A monster of a pack
    // closed on it from the tile beside it on that way, and each step round
    // the monster had it close again: the two went aside and back from the
    // sighting until the black came. Stepping round a monster closing in
    // from beside now gets nowhere, so it strikes ("cut a way home").
    const world = frontCrowd(36, 1, "small", 15);
    const sighted = (world.cycle as NonNullable<World["cycle"]>).start + SIGHTING;
    let home = 0;
    const { awayOnBlack, awayOut } = homeAhead(world, (w) => {
      const naps = w.actors.find((a) => a.name === "SirNapsAlot") as Actor;
      if (home === 0 && w.tick >= sighted && aboard(w.atlas, naps.x, naps.y)) home = w.tick;
    });
    expect(awayOnBlack).not.toContain("SirNapsAlot");
    expect(awayOut).not.toContain("SirNapsAlot");
    // It is aboard 278 ticks after the sighting. Shadowed, it stood on one
    // tile for some 1,150 ticks and came aboard 1,512 after it, still ahead
    // of the front, so the two lines above pass either way.
    expect(home - sighted).toBeLessThan(600);
  });

  it("turns the away crowd off its pack routes at the sighting on city 2 medium, seed 4", () => {
    const { awayOnBlack, awayOut } = homeAhead(frontCrowd(4, 2, "medium", 15));
    expect(awayOnBlack).toEqual([]);
    expect(awayOut).toEqual([]);
  });
});

// In the gate one landing at 15. The long run's 100 landings at each crowd,
// round the six sizes, are in home-ahead-*.test.ts, a file a size, so that
// they run side by side.
describe.skipIf(LONG)("home ahead of the front", () => {
  homeAheadSweep([[1, "medium", 15, [1]]]);
});
