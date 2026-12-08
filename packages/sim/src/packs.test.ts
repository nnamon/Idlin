// The monsters on a landing once laid (docs/slice.md, section 1; piece 5 of
// section 11): dens' clocks, the turns they owe and the post a pack let out
// comes up at, the plate kept full, nothing coming out of the ground, keeping
// to the pocket, leaving a strong citizen alone, `pack_*` and `den_*`,
// outrunning, what the plate letters, and saving.
import { describe, expect, it } from "vitest";
import { linked, terrainOf, tileAt, walkable } from "./atlas.ts";
import { BACK_STEPS, wayToRoom } from "./brain.ts";
import { LEGS_PLANT, liftAt, MARCH, RAMP_DOWN, SIGHTING } from "./cycle.ts";
import { deckMap, landingFor } from "./deck.ts";
import { blackAt, blackClock, blackNear } from "./front.ts";
import { holdGrid, putAt, releaseGrid } from "./grid.ts";
import { FULL } from "./hit.ts";
import type { Landing } from "./landing.ts";
import { AROUND, BRUTE_SLOTS, monstersOf, PACK_KINDS, plateGround, walkFrom } from "./laying.ts";
import { ABOARD, NEIGHBOURS, type Point, placeConstants } from "./map.ts";
import {
  capOf,
  closesOn,
  ELITE,
  gateOfWorld,
  inPocket,
  KEEP,
  monstersOnPlate,
  NO_PACK,
  owedAtMost,
  type PackState,
  plateLetters,
  pocketsAt,
  pocketWay,
  roomOfWorld,
  SIGHT,
  standsOff,
  struckBy,
} from "./packs.ts";
import { killXp, splitByDamage, XP_TABLE } from "./skills.ts";
import { compileBots } from "./tactics.ts";
import { CROWDS, crewCity, packTargets } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  armsOf,
  blockerAt,
  blowTiles,
  hashWorld,
  laidKind,
  mending,
  type Programs,
  restore,
  STEP_TICKS,
  snapshot,
  step,
  strike,
  tooClose,
  type World,
  type WorldEvent,
} from "./world.ts";

const TEST_PROGRAMS = compileBots(
  {
    still: 'otherwise as "stand" -> wait(100)',
    home: 'otherwise as "home" -> walk_to(hold)',
    probe: `otherwise -> set near = pack_distance(-9); set den = den_distance(-9); wait(5)`,
    // Stands until its count is up, then strikes whatever is nearest.
    late: `when count < 40 -> set count = count + 1; wait(5)
when threat_distance <= weapon_reach -> attack(threat_x, threat_y)
otherwise -> wait(5)`,
  },
  placeConstants(deckMap(1)),
);

const SWARM = PACK_KINDS.indexOf("swarm");

const runTo = (world: World, tick: number, events: WorldEvent[] = []): WorldEvent[] => {
  while (world.tick < tick) events.push(...step(world));
  return events;
};
const landingOf = (world: World): Landing => {
  const cycle = world.cycle as NonNullable<World["cycle"]>;
  return landingFor(cycle.city, cycle.landing);
};
const citizensOf = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);
const membersOf = (world: World, pack: PackState): Actor[] =>
  world.actors.filter((a) => a.pack === pack.id);
const tileOf = (landing: Landing, p: Point): number =>
  (p.y + landing.city.y) * landing.width + p.x + landing.city.x;
const pointOf = (landing: Landing, t: number): Point => ({
  x: (t % landing.width) - landing.city.x,
  y: Math.floor(t / landing.width) - landing.city.y,
});
/** The turns a den's clock has owed by its next one, from legs-plant. */
const clockTurns = (den: NonNullable<World["plate"]>["dens"][number] | undefined): number =>
  !den || den.every === 0 ? 0 : (den.next - LEGS_PLANT) / den.every - 1;
/** A world's saved state, as a snapshot holds it. */
type Saved = Record<string, unknown>;
/** A snapshot, and whether it is restored once `change` is made to its state and its hash recomputed. */
interface SavedAt {
  readonly state: Saved;
  accepts(change: (s: Saved) => void): boolean;
}
function savedAt(world: World): SavedAt {
  const text = snapshot(world);
  const { atlas, programs, kinds } = world;
  return {
    state: JSON.parse(text).state,
    accepts(change) {
      const data = JSON.parse(text);
      change(data.state);
      data.hash = hashWorld({ ...data.state, atlas, programs, kinds });
      try {
        restore(JSON.stringify(data), null, programs, kinds);
        return true;
      } catch {
        return false;
      }
    },
  };
}
/** Puts a citizen down on (x, y), standing, with `program`. */
function place(actor: Actor, at: Point, program: string): void {
  Object.assign(actor, { x: at.x, y: at.y, fromX: at.x, fromY: at.y, path: [], program, wait: 0 });
  Object.assign(actor, { moveTicksLeft: 0, rule: -1, memory: actor.memory.map(() => 0) });
}

/** What a run of a landing's dens did, tick by tick, and what it broke. */
interface DenRecord {
  turns: WorldEvent[];
  problems: string[];
  everyAtPlant: number[];
  insideAtPlant: number[];
  firstTwo: number[];
  laid: WorldEvent | undefined;
  /** The most monsters on the plate at once, and the fewest laid monsters from 4:00 to the sighting, counted every tick. */
  highest: number;
  least: number;
  leastAt: number;
  /** The most turns any den owed at once. */
  mostOwed: number;
  /** Packs let out at a post clear of every citizen's wake. */
  clearPicks: number;
}

/**
 * Steps from each landing tile to the nearest citizen out on the plate (not
 * mending, not aboard, on open ground), or from the ramp while nobody is out.
 */
function walkFromCitizens(world: World): readonly number[] {
  const landing = landingOf(world);
  const ground = plateGround(landing);
  const out = citizensOf(world)
    .filter((c) => !mending(c) && !ABOARD.has(terrainOf(world.atlas, c.x, c.y) as never))
    .map((c) => tileOf(landing, c))
    .filter((t) => ground.open[t]);
  return out.length === 0 ? ground.walk : walkFrom(landing.width, landing.height, ground.open, out);
}

/**
 * Where a pack's monster `slot` stands from its post (slice.md, section 1):
 * a brute pack's three on the post's set of BRUTE_SLOTS, anything else's
 * leader on the post and the rest round it.
 */
function placeOf(world: World, pack: PackState, slot: number): readonly [number, number] {
  if (PACK_KINDS[pack.kind] === "brutes") {
    const landing = landingOf(world);
    // Every brute pack's post has a set (laying.test.ts); bruteSpacing checks where they stand.
    const set = plateGround(landing).brute.get(tileOf(landing, pack)) ?? 0;
    return (BRUTE_SLOTS[set] as readonly (readonly [number, number])[])[slot] ?? [0, 0];
  }
  return slot === 0 ? [0, 0] : (AROUND[(slot - 1) % AROUND.length] as [number, number]);
}

/**
 * What is wrong with the brute packs on the plate now: two brutes of a pack
 * under 3 tiles apart, a diagonal counting one, or one more than 2 from its post.
 */
function bruteSpacing(world: World): string[] {
  const plate = world.plate as NonNullable<World["plate"]>;
  const problems: string[] = [];
  for (const pack of plate.packs) {
    if (PACK_KINDS[pack.kind] !== "brutes") continue;
    const brutes = membersOf(world, pack);
    for (const [k, a] of brutes.entries()) {
      if (chebyshevOf(a, pack) > 2)
        problems.push(
          `tick ${world.tick}: a brute ${chebyshevOf(a, pack)} from its post ${pack.x},${pack.y}`,
        );
      for (const b of brutes.slice(k + 1))
        if (chebyshevOf(a, b) < 3)
          problems.push(
            `tick ${world.tick}: brutes ${chebyshevOf(a, b)} apart by ${pack.x},${pack.y}`,
          );
    }
  }
  return problems;
}

const chebyshevOf = (p: Point, q: Point): number =>
  Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));

/** Steps from den `n`'s mouth over open ground, the yard left out. */
function fromMouth(landing: Landing, n: number): readonly number[] {
  const den = landing.dens[n] as Landing["dens"][number];
  const open = plateGround(landing).open.map((o, i) => o && landing.districtAt[i] !== 0);
  return walkFrom(landing.width, landing.height, open, [den.y * landing.width + den.x]);
}

/** 4:00, from 0:00: the bar counts the plate from here to the sighting. */
const FOUR = 2_400;

/**
 * The fewest open tiles between two packs on posts at rest, and where: a
 * swarm, pack or brute pack, a den's among them, going for nobody, with
 * every monster on its place round its post or on the post. Guards and
 * elites are left out (#492).
 */
function restingGap(world: World): { gap: number; where: string } {
  const plate = world.plate as NonNullable<World["plate"]>;
  const byId = new Map(plate.packs.map((p) => [p.id, p]));
  const members = new Map<number, Point[]>();
  const off = new Set<number>();
  for (const a of world.actors) {
    const pack = a.pack > 0 ? byId.get(a.pack) : undefined;
    if (!pack) continue;
    const kind = PACK_KINDS[pack.kind];
    if (kind === "guard" || kind === "elite") continue;
    const [dx, dy] = placeOf(world, pack, a.id - pack.leader);
    const home = (a.x === pack.x + dx && a.y === pack.y + dy) || (a.x === pack.x && a.y === pack.y);
    if (!home || a.path.length > 0 || a.moveTicksLeft > 0) off.add(pack.id);
    members.set(pack.id, [...(members.get(pack.id) ?? []), { x: a.x, y: a.y }]);
  }
  const resting = plate.packs.filter((p) => p.target === 0 && members.has(p.id) && !off.has(p.id));
  let gap = Number.POSITIVE_INFINITY;
  let where = "";
  for (const [n, p] of resting.entries())
    for (const q of resting.slice(n + 1)) {
      // Two posts more than 4 apart can't have monsters within a tile of each other.
      if (Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) > 4) continue;
      for (const m of members.get(p.id) as Point[])
        for (const o of members.get(q.id) as Point[]) {
          const open = Math.max(Math.abs(m.x - o.x), Math.abs(m.y - o.y)) - 1;
          if (open < gap) [gap, where] = [open, `packs ${p.id} and ${q.id}, tick ${world.tick}`];
        }
    }
  return { gap, where };
}

/**
 * Runs a crewed city from legs-plant to `until`, checking every tick what
 * section 1 asks of the dens. `then` runs after each tick.
 */
function watchDens(world: World, until: number, then?: () => void): DenRecord {
  const record: DenRecord = {
    turns: [],
    problems: [],
    everyAtPlant: [],
    insideAtPlant: [],
    firstTwo: [],
    laid: undefined,
    highest: 0,
    least: Number.POSITIVE_INFINITY,
    leastAt: 0,
    mostOwed: 0,
    clearPicks: 0,
  };
  const { problems } = record;
  for (const e of runTo(world, LEGS_PLANT)) if (e.type === "laid") record.laid = e;
  const plate = world.plate;
  if (!plate) throw new Error("a plate at legs-plant");
  const landing = landingOf(world);
  const ground = plateGround(landing);
  problems.push(...bruteSpacing(world));
  record.everyAtPlant = plate.dens.map((d) => d.every);
  record.insideAtPlant = plate.dens.map((d) => d.queue.length);
  record.firstTwo = plate.dens.map(
    (_, n) => plate.packs.filter((p) => p.den === n && p.kind !== ELITE).length,
  );
  const seen = new Set<number>(world.actors.map((a) => a.id));
  const last = plate.dens.map(() => LEGS_PLANT);
  const outs = plate.dens.map(() => 0);
  const mouths = landing.dens.map((_, n) => fromMouth(landing, n));
  while (world.tick < until) {
    // The dens take their turn after the black removes monsters for this tick.
    // An emptied pack no longer holds a post, and its tiles are open again.
    const gate = gateOfWorld(world);
    const turn = world.tick + 1;
    const black = blackClock({ ...world, tick: turn });
    const present = world.actors.filter(
      (a) => a.kind === ADVENTURER || black === null || black(a.x, a.y) > turn,
    );
    const alive = new Set(present.filter((a) => a.pack > 0).map((a) => a.pack));
    const standing = plate.packs.filter((p) => alive.has(p.id));
    const held = standing.map((p) => tileOf(landing, p));
    const onPosts = standing
      .filter((p) => PACK_KINDS[p.kind] !== "guard" && p.kind !== ELITE)
      .map((p) => ({ x: p.x, y: p.y, brutes: PACK_KINDS[p.kind] === "brutes" }));
    const stood = citizensOf(world).map((c) => ({ x: c.x, y: c.y }));
    const out = citizensOf(world)
      .filter(
        (c) =>
          !mending(c) &&
          !ABOARD.has(terrainOf(world.atlas, c.x, c.y) as never) &&
          plateGround(landing).open[tileOf(landing, c)],
      )
      .map((c) => ({ x: c.x, y: c.y }));
    const walk = walkFromCitizens(world);
    const taken = new Set(present.map((a) => `${a.x},${a.y}`));
    const known = new Set(plate.packs.map((p) => p.id));
    const before = present.filter((a) => a.kind !== ADVENTURER).length;
    const events = step(world);
    const tick = world.tick;
    const dens = events.flatMap((e) => (e.type === "den" ? [e] : []));
    record.turns.push(...dens);
    // The dens go in order of the longest since a pack came out, then den number.
    const order = dens.map((e) => e.den);
    const sorted = [...order].sort((p, q) => (last[p] as number) - (last[q] as number) || p - q);
    if (order.join() !== sorted.join()) problems.push(`tick ${tick}: turns ${order}`);
    if (dens[0] && dens[0].monsters !== before)
      problems.push(`tick ${tick}: counted ${dens[0].monsters}, held ${before}`);
    const made = plate.packs.filter((p) => !known.has(p.id));
    const let_ = dens.filter((e) => e.out);
    if (made.length !== let_.length) problems.push(`tick ${tick}: ${made.length} new packs`);
    if (new Set(let_.map((e) => e.den)).size !== let_.length)
      problems.push(`tick ${tick}: a den let two packs out`);
    for (const e of dens) {
      if (e.out && e.monsters >= gate) problems.push(`tick ${tick}: out at ${e.monsters}`);
      if (e.why === "cap" && e.monsters < gate) problems.push(`tick ${tick}: cap at ${e.monsters}`);
    }
    let_.forEach((e, k) => {
      last[e.den] = tick;
      outs[e.den] = (outs[e.den] as number) + 1;
      // Never more than its clock has owed by now.
      const every = record.everyAtPlant[e.den] as number;
      const owed = every === 0 ? 0 : Math.floor((tick - LEGS_PLANT) / every);
      if ((outs[e.den] as number) > owed)
        problems.push(`tick ${tick}: den ${e.den} ahead of its clock`);
      const pack = made[k];
      if (!pack || pack.den !== e.den) {
        problems.push(`tick ${tick}: den ${e.den} let out no pack of its own`);
        return;
      }
      // The free posts of its reach: any pocket, ground within 5 of the
      // pack, no pack on it, nobody within 2 tiles, and for a brute pack no
      // pack on a post within 8 and its three places free (a set of
      // BRUTE_SLOTS, nobody on them or beside them), for any pack no brute
      // pack within 8. Of those with no citizen out within the wake of
      // where it will stand, the one nearest the den's mouth; with none,
      // the one farthest from the citizens.
      const post = tileOf(landing, pack);
      const brutes = PACK_KINDS[pack.kind] === "brutes";
      const placesFree = (t: number, p: Point): boolean => {
        const set = ground.brute.get(t);
        if (set === undefined) return false;
        return (BRUTE_SLOTS[set] as readonly (readonly [number, number])[]).every(([dx, dy]) => {
          const s = { x: p.x + dx, y: p.y + dy };
          return !taken.has(`${s.x},${s.y}`) && !stood.some((c) => chebyshevOf(c, s) <= 1);
        });
      };
      const free = ground.posts.filter((t) => {
        const p = pointOf(landing, t);
        return (
          Math.abs((ground.level[t] as number) - pack.level) <= 5 &&
          !held.includes(t) &&
          !blackNear(world, p.x, p.y) &&
          !stood.some((c) => chebyshevOf(c, p) <= 2) &&
          !onPosts.some((q) => (brutes || q.brutes) && chebyshevOf(q, p) <= 8) &&
          (!brutes || placesFree(t, p))
        );
      });
      const reach = SIGHT + (brutes ? 2 : 1);
      const clear = free.filter(
        (t) => !out.some((c) => chebyshevOf(c, pointOf(landing, t)) <= reach),
      );
      const mouth = mouths[e.den] as readonly number[];
      const steps = (t: number): number =>
        (mouth[t] as number) < 0 ? Number.MAX_SAFE_INTEGER : (mouth[t] as number);
      const pick =
        clear.length > 0
          ? [...clear].sort((p, q) => steps(p) - steps(q) || p - q)[0]
          : [...free].sort((p, q) => (walk[q] as number) - (walk[p] as number) || p - q)[0];
      if (pick !== post) problems.push(`tick ${tick}: den ${e.den} to ${post}, not ${pick}`);
      if (clear.length > 0) record.clearPicks++;
      if (pack.pocket !== landing.districtAt[post])
        problems.push(`tick ${tick}: den ${e.den}'s pack keeps to another pocket than its post's`);
      held.push(post);
      onPosts.push({ x: pack.x, y: pack.y, brutes });
      // Its monsters on their places round the post, or, where a place was
      // taken, on another tile of the pocket; never on or beside a citizen.
      // A brute pack's places are free, so its brutes are always on them.
      for (const m of membersOf(world, pack)) {
        const slot = m.id - pack.leader;
        const [dx, dy] = placeOf(world, pack, slot);
        const place = { x: pack.x + dx, y: pack.y + dy };
        const onPlace = m.x === place.x && m.y === place.y;
        const placeTaken =
          !brutes &&
          (taken.has(`${place.x},${place.y}`) ||
            !walkable(world.atlas, place.x, place.y) ||
            !inPocket(world, pack.pocket, place.x, place.y) ||
            stood.some((c) => Math.max(Math.abs(c.x - place.x), Math.abs(c.y - place.y)) <= 1));
        if (!onPlace && !placeTaken)
          problems.push(
            `tick ${tick}: a monster of den ${e.den}'s pack off its place: ${m.kind} ${slot} at ${m.x},${m.y}, not ${place.x},${place.y}, by ${pack.x},${pack.y}`,
          );
        // Put down in turn: one put off its place may take a later one's.
        taken.add(`${m.x},${m.y}`);
        if (!inPocket(world, pack.pocket, m.x, m.y))
          problems.push(`tick ${tick}: a monster of den ${e.den}'s pack outside its pocket`);
        if (stood.some((c) => Math.max(Math.abs(c.x - m.x), Math.abs(c.y - m.y)) <= 1))
          problems.push(`tick ${tick}: a monster of den ${e.den}'s pack beside a citizen`);
      }
    });
    plate.dens.forEach((d, n) => {
      if (d.every !== record.everyAtPlant[n]) problems.push(`den ${n}'s turn changed`);
      if (d.owed > d.queue.length) problems.push(`tick ${tick}: den ${n} owes past what it holds`);
      // What readPlate takes as the most it can owe holds on every tick.
      if (d.every > 0 && d.owed > owedAtMost(d.every, clockTurns(d), d.queue.length))
        problems.push(`tick ${tick}: den ${n} owes past what its clock and its outs allow`);
      record.mostOwed = Math.max(record.mostOwed, d.owed);
    });
    // No citizen and monster share a tile.
    const tiles = new Set(citizensOf(world).map((c) => `${c.x},${c.y}`));
    if (world.actors.some((a) => a.kind !== ADVENTURER && tiles.has(`${a.x},${a.y}`)))
      problems.push(`tick ${tick}: a citizen and a monster on one tile`);
    // Nothing else appears: every new monster is one of the packs let out this tick.
    for (const a of world.actors) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      if (!made.some((p) => p.id === a.pack)) problems.push(`tick ${tick}: ${a.kind} from nowhere`);
    }
    // No two packs hold one post, and every laid monster stands in its pocket.
    const posts = plate.packs.map((p) => `${p.x},${p.y}`);
    if (new Set(posts).size !== posts.length) problems.push(`tick ${tick}: two packs on one post`);
    let laid = 0;
    for (const a of world.actors) {
      if (a.pack === 0) continue;
      laid++;
      const pack = plate.packs.find((p) => p.id === a.pack);
      if (!pack || !inPocket(world, pack.pocket, a.x, a.y))
        problems.push(`tick ${tick}: monster ${a.id} out of its pocket`);
    }
    if (tick >= FOUR && tick <= SIGHTING && laid < record.least) {
      record.least = laid;
      record.leastAt = tick;
    }
    record.highest = Math.max(record.highest, monstersOnPlate(world));
    then?.();
  }
  return record;
}

describe("a landing of 150 awake, from legs-plant to the march", () => {
  // The first city's medium landing: its dens fill and its room is small. With this rule its plate
  // stays under its room and 50 (279 at most, against 339), so no turn here waits on the cap.
  const world = crewCity({ seed: 5, city: 1, size: "medium", level: 8, tiers: CROWDS[1][150] });
  // A snapshot taken from 5:00 on the first tick a den owes turns, resumed
  // beside the run.
  let saved = 0;
  let owedAtSave = 0;
  let copy: World | undefined;
  const hashes: [string, string][] = [];
  const owedNow = (): number =>
    (world.plate as NonNullable<World["plate"]>).dens.reduce((s, d) => s + d.owed, 0);
  // Snapshots for the forgeries below: every 200 ticks of the peace, with
  // packs out of dens standing at their posts, and at 8:20, when a den's
  // clock has had more turns than it held at legs-plant.
  const peace: SavedAt[] = [];
  let late: SavedAt | undefined;
  const record = watchDens(world, MARCH, () => {
    if (world.tick >= 2_400 && world.tick < SIGHTING && world.tick % 200 === 0)
      peace.push(savedAt(world));
    if (world.tick === 5_000) late = savedAt(world);
    if (!copy && world.tick >= 3_000 && owedNow() > 0) {
      saved = world.tick;
      owedAtSave = owedNow();
      copy = restore(snapshot(world), null, world.programs, world.kinds);
      hashes.push([hashWorld(copy), hashWorld(world)]);
    } else if (copy && world.tick <= saved + 300) {
      step(copy);
      if (world.tick === saved + 300) hashes.push([hashWorld(copy), hashWorld(world)]);
    }
  });
  const { turns, problems, everyAtPlant, insideAtPlant } = record;

  it("stands no more than the room at legs-plant, and never holds more than the cap", () => {
    expect(record.laid?.type === "laid" && record.laid.monsters).toBeLessThanOrEqual(
      roomOfWorld(world),
    );
    expect(record.highest).toBeLessThanOrEqual(capOf(world));
    expect(problems.filter((p) => p.includes("counted"))).toEqual([]);
  });

  it("a den lets its first two packs out at legs-plant, and owes the rest on its clock, the last by the sighting", () => {
    expect(insideAtPlant.some((n) => n > 0)).toBe(true);
    for (const n of record.firstTwo) expect(n).toBeLessThanOrEqual(2);
    insideAtPlant.forEach((inside, n) => {
      const every = everyAtPlant[n] as number;
      expect(every).toBe(inside === 0 ? 0 : Math.floor(3_000 / inside));
      if (inside > 0) expect(LEGS_PLANT + every * inside).toBeLessThanOrEqual(SIGHTING);
      // The clock owes a turn on its ticks and no other: none on a kill.
      const ticks = turns.flatMap((e) =>
        e.type === "den" && e.den === n && e.due ? [e.tick] : [],
      );
      ticks.forEach((t, k) => {
        expect(t).toBe(LEGS_PLANT + every * (k + 1));
      });
    });
    expect(problems.filter((p) => p.includes("changed") || p.includes("clock"))).toEqual([]);
  });

  it("lets nothing out while the plate holds 50 over its room, and owes a turn it cannot take", () => {
    const outs = turns.filter((e) => e.type === "den" && e.out);
    expect(outs.length).toBeGreaterThan(0);
    // Packs come out on ticks the clock did not fall on: turns owed and taken late.
    expect(outs.some((e) => e.type === "den" && !e.due)).toBe(true);
    expect(record.mostOwed).toBeGreaterThan(1);
    expect(problems.filter((p) => p.includes(" at ") || p.includes("owes"))).toEqual([]);
  });

  it("dens with a pack to let out on one tick go in turn, one pack each at most", () => {
    const ticks = turns.map((e) => e.tick);
    expect(ticks.some((t, i) => ticks.indexOf(t) !== i)).toBe(true);
    expect(problems.filter((p) => p.includes("turns") || p.includes("two packs out"))).toEqual([]);
  });

  it("a pack let out comes up on the free post of its reach farthest from the citizens", () => {
    expect(problems.filter((p) => p.includes(" to ") || p.includes("no pack"))).toEqual([]);
  });

  it("no monster appears after legs-plant but a den's, on its post, and none leaves its pocket", () => {
    expect(problems.filter((p) => p.includes("nowhere") || p.includes("pocket"))).toEqual([]);
    expect(problems.filter((p) => p.includes("place") || p.includes("citizen"))).toEqual([]);
    expect(problems).toEqual([]);
  });

  it("saves a landing whose dens owe turns and resumes it to the same hash", () => {
    expect(owedAtSave).toBeGreaterThan(0);
    expect(hashes).toHaveLength(2);
    for (const [resumed, straight] of hashes) expect(resumed).toBe(straight);
  });

  it("refuses a den owing more than it holds, where its clock would allow it", () => {
    const at = late as SavedAt;
    const dens = (at.state.plate as NonNullable<World["plate"]>).dens;
    // A den whose clock and outs would let it owe one past what it holds.
    const n = dens.findIndex(
      (d) =>
        d.every > 0 &&
        d.queue.length > 0 &&
        d.queue.length + 1 <= owedAtMost(d.every, clockTurns(d), d.queue.length),
    );
    expect(n).toBeGreaterThan(-1);
    const owe = (owed: number) => (s: Saved) => {
      Object.assign((s.plate as NonNullable<World["plate"]>).dens[n] as object, { owed });
    };
    const inside = (dens[n] as (typeof dens)[number]).queue.length;
    expect(at.accepts(owe(inside))).toBe(true);
    expect(at.accepts(owe(inside + 1))).toBe(false);
  });

  it("refuses a den owing more than its clock's turns less the packs it has let out", () => {
    // At 6:40 (tick 4,000) a den holds more packs than its clock's turns
    // less what it has let out since legs-plant, so that count, and not the
    // packs inside or the turns, is the most it can owe.
    const at = peace.find((s) => s.state.tick === 4_000) as SavedAt;
    const dens = (at.state.plate as NonNullable<World["plate"]>).dens;
    const most = (d: (typeof dens)[number]): number =>
      owedAtMost(d.every, clockTurns(d), d.queue.length);
    const n = dens.findIndex(
      (d) => d.every > 0 && most(d) < Math.min(d.queue.length, clockTurns(d)),
    );
    expect(n).toBeGreaterThan(-1);
    const den = dens[n] as (typeof dens)[number];
    const owe = (owed: number) => (s: Saved) => {
      Object.assign((s.plate as NonNullable<World["plate"]>).dens[n] as object, { owed });
    };
    expect(den.owed).toBeLessThanOrEqual(most(den));
    expect(at.accepts(owe(most(den)))).toBe(true);
    expect(at.accepts(owe(most(den) + 1))).toBe(false);
  });

  it("takes a den's pack on a post of another pocket within 5 levels of it, and refuses one on ground further off", () => {
    const landing = landingOf(world);
    const ground = plateGround(landing);
    // The posts a standing pack out of a den could be moved to, with every
    // one of its monsters on an open tile of the post's pocket that nobody
    // stands on and nobody on the post's nine tiles: one in another pocket on
    // ground within 5 of the pack, and one on ground further off.
    const movesOf = (
      at: SavedAt,
      pack: PackState,
    ): { near?: number | undefined; far?: number | undefined } => {
      const plate = at.state.plate as NonNullable<World["plate"]>;
      const actors = at.state.actors as Actor[];
      if (pack.den < 0 || pack.kind === ELITE || pack.target !== 0) return {};
      const held = new Set(plate.packs.map((p) => tileOf(landing, p)));
      const standing = new Set(actors.map((a) => tileOf(landing, a)));
      const members = actors.filter((a) => a.pack === pack.id);
      const from = tileOf(landing, pack);
      const fits = ground.posts.filter((t) => {
        if (held.has(t)) return false;
        const to = pointOf(landing, t);
        const nine = [-1, 0, 1].flatMap((dy) =>
          [-1, 0, 1].map((dx) => tileOf(landing, { x: to.x + dx, y: to.y + dy })),
        );
        if (nine.some((n) => standing.has(n))) return false;
        return members.every((m) => {
          const tile = tileOf(landing, { x: m.x - pack.x + to.x, y: m.y - pack.y + to.y });
          return (
            m.x === m.fromX &&
            m.y === m.fromY &&
            !!ground.open[tile] &&
            landing.districtAt[tile] === landing.districtAt[t] &&
            !standing.has(tile)
          );
        });
      });
      const off = (t: number): number => Math.abs((ground.level[t] as number) - pack.level);
      return {
        near: fits.find((t) => off(t) <= 5 && landing.districtAt[t] !== landing.districtAt[from]),
        far: fits.find((t) => off(t) > 5),
      };
    };
    // The first snapshot of the peace with a pack that has both.
    const found = peace.flatMap((at) =>
      (at.state.plate as NonNullable<World["plate"]>).packs.flatMap((pack) => {
        const { near, far } = movesOf(at, pack);
        return near === undefined || far === undefined ? [] : [{ at, pack, near, far }];
      }),
    )[0];
    expect(found).toBeDefined();
    const { at, pack, near, far } = found as NonNullable<typeof found>;
    const moveTo = (t: number) => (s: Saved) => {
      const to = pointOf(landing, t);
      const [dx, dy] = [to.x - pack.x, to.y - pack.y];
      const p = (s.plate as NonNullable<World["plate"]>).packs.find((q) => q.id === pack.id);
      Object.assign(p as object, { x: to.x, y: to.y, pocket: landing.districtAt[t] });
      for (const m of s.actors as Actor[])
        if (m.pack === pack.id)
          Object.assign(m, { x: m.x + dx, y: m.y + dy, fromX: m.fromX + dx, fromY: m.fromY + dy });
    };
    expect(at.accepts(() => {})).toBe(true);
    expect(at.accepts(moveTo(near))).toBe(true);
    expect(at.accepts(moveTo(far))).toBe(false);
  });
});

describe("a landing of 150 awake on 160 by 90, from legs-plant to the sighting", () => {
  // Seed 1. On 80 by 45, before #523 resized the landings, #455's rule had
  // its lowest at 64 laid monsters, at tick 3,549, counted every tick from
  // 4:00, and the dens' rule of #470 read 135.
  const world = crewCity({ seed: 1, city: 2, size: "medium", level: 23, tiers: CROWDS[2][150] });
  let resting = { gap: Number.POSITIVE_INFINITY, where: "" };
  let restingAt = 0;
  const record = watchDens(world, SIGHTING, () => {
    if ((world.tick - LEGS_PLANT) % 60 !== 0) return;
    const now = restingGap(world);
    if (now.gap < resting.gap) resting = now;
    restingAt++;
  });

  it("keeps a sixth of the room on the plate every tick from 4:00 to the sighting", () => {
    // Decision 0045 asked a quarter of the room. On 80 by 45 this seed read
    // 135 of 600 and seeds 1 to 10 read 92 to 165; a sixth there still failed
    // #455's rule (64) and a reach cut to the den's own pocket (58). With 150
    // awake the gate here is 650, so the dens refill far past the room.
    const room = roomOfWorld(world);
    expect(room).toBe(360);
    console.log(`fewest laid from 4:00 to the sighting: ${record.least} at ${record.leastAt}`);
    expect(record.least, `at tick ${record.leastAt}`).toBeGreaterThanOrEqual(room / 6);
  });

  it("keeps a tile of open ground between two packs on posts at rest, through the peace", () => {
    // Section 1: posts 4 apart, so two packs' squares have a tile between
    // them. Checked every 60 ticks from legs-plant, dens' packs coming up included.
    expect(restingAt).toBeGreaterThan(40);
    expect(Number.isFinite(resting.gap), "a close pair at rest was compared").toBe(true);
    expect(resting.gap, resting.where).toBeGreaterThanOrEqual(1);
  });

  it("lets its dens' packs out as section 1 has it, every tick", () => {
    // The ramp spaces departures, so fights begin later and leave room for
    // fewer packs by the sighting.
    expect(record.turns.filter((e) => e.type === "den" && e.out).length).toBeGreaterThan(250);
    expect(record.mostOwed).toBeGreaterThan(1);
    expect(record.problems).toEqual([]);
  });
});

describe("a brute pack's three brutes, at legs-plant", () => {
  // Every landing, 15 and 150 awake. One seed of each in the gate, twenty
  // in the long run (IDLIN_LONG=1). Before brute packs kept to posts with
  // room for them, seeds 1 to 6 had 152 of their 247 brute packs with two
  // brutes under 3 apart, on every landing; now they have 241 and none does.
  const seeds = process.env.IDLIN_LONG === "1" ? 20 : 1;
  // Twenty seeds of a larger landing take over two minutes on CI.
  const timeout = seeds > 1 ? 300_000 : 120_000;
  const landings = [
    [1, "small"],
    [1, "medium"],
    [1, "large"],
    [2, "small"],
    [2, "medium"],
    [2, "large"],
  ] as const;
  for (const [city, size] of landings)
    it(
      `stand 3 or more apart, each within 2 of its post, on city ${city}'s ${size} landing`,
      () => {
        let packs = 0;
        const problems: string[] = [];
        for (const awake of [15, 150] as const)
          for (let seed = 1; seed <= seeds; seed++) {
            const tiers = CROWDS[city][awake];
            const world = crewCity({ seed, city, size, level: CROWDS[city].level, tiers });
            runTo(world, LEGS_PLANT);
            const plate = world.plate as NonNullable<World["plate"]>;
            packs += plate.packs.filter((p) => PACK_KINDS[p.kind] === "brutes").length;
            problems.push(...bruteSpacing(world).map((p) => `${awake} awake, seed ${seed}: ${p}`));
          }
        expect(packs).toBeGreaterThan(seeds);
        expect(problems).toEqual([]);
      },
      timeout,
    );
});

/** Takes every laid monster off the plate, so a test can lay out the posts itself. */
function clearPlate(world: World): void {
  world.actors = world.actors.filter((a) => a.pack === 0);
  (world.plate as NonNullable<World["plate"]>).packs = [];
}

/** The landing's posts in world tiles whose ground is within 5 of `level`. */
function reachOf(world: World, level: number): (Point & { tile: number })[] {
  const landing = landingOf(world);
  const ground = plateGround(landing);
  return ground.posts
    .filter((t) => Math.abs((ground.level[t] as number) - level) <= 5)
    .map((t) => ({ ...pointOf(landing, t), tile: t }));
}

describe("a den's owed turns and the post it picks", () => {
  it("lets none of three owed packs out with no post free, then one a tick as posts free, and no fourth", () => {
    // The citizen at Arms 58 fills the dens of ring 3, whose packs reach a
    // pocket or two: the dens at the landing's level reach more posts than
    // there are citizens to stand on them.
    const world = landed([
      [23, 40],
      [58, 1],
    ]);
    clearPlate(world);
    const plate = world.plate as NonNullable<World["plate"]>;
    const citizens = citizensOf(world);
    const landing = landingOf(world);
    const ramp = { x: landing.ramp.x - landing.city.x, y: landing.ramp.y - landing.city.y };
    // The den whose next pack has the fewest posts in reach, so a citizen can stand on each.
    const reaches = plate.dens.map((d) => (d.queue[0] ? reachOf(world, d.queue[0].level) : []));
    const n = reaches.reduce(
      (best, r, i) =>
        r.length >= 4 &&
        r.length <= citizens.length &&
        (best < 0 || r.length < (reaches[best] as []).length)
          ? i
          : best,
      -1,
    );
    expect(n).toBeGreaterThan(-1);
    const reach = reaches[n] as (Point & { tile: number })[];
    plate.dens.forEach((d, i) => {
      if (i !== n) Object.assign(d, { queue: [], owed: 0 });
    });
    const den = plate.dens[n] as NonNullable<World["plate"]>["dens"][number];
    // Swarms, which may come up on posts 6 apart where brute packs keep 8.
    const first = { ...(den.queue[0] as (typeof den.queue)[number]), kind: SWARM };
    den.queue = [first, first, first, first, first];
    // Three owed, and no more until the march.
    Object.assign(den, { owed: 3, next: MARCH });
    citizens.forEach((c, i) => {
      place(c, reach[i] ?? ramp, "still");
    });
    const outs = (): PackState[] => plate.packs.filter((p) => p.den === n);
    runTo(world, world.tick + 20);
    expect(outs()).toEqual([]);
    expect(den.owed).toBe(3);
    // One post frees: one pack comes up on it that tick.
    place(citizens[0] as Actor, ramp, "still");
    runTo(world, world.tick + 1);
    expect(outs().map((p) => tileOf(landing, p))).toEqual([reach[0]?.tile]);
    // Three more free at once: one a tick, two of them, and no fourth.
    for (const i of [1, 2, 3]) place(citizens[i] as Actor, ramp, "still");
    runTo(world, world.tick + 1);
    expect(outs()).toHaveLength(2);
    runTo(world, world.tick + 1);
    expect(outs()).toHaveLength(3);
    runTo(world, world.tick + 20);
    expect(outs()).toHaveLength(3);
    expect(den.owed).toBe(0);
    expect(den.queue).toHaveLength(2);
  });

  it("comes up at the free post nearest the den's mouth with no citizen out within the wake of where it will stand, else at the one farthest from the citizens, and never with a citizen beside it", () => {
    const world = landed([
      [23, 60],
      [58, 1],
    ]);
    clearPlate(world);
    const plate = world.plate as NonNullable<World["plate"]>;
    const landing = landingOf(world);
    const ground = plateGround(landing);
    const [stay, near, ...rest] = citizensOf(world) as [Actor, Actor, ...Actor[]];
    const ramp = { x: landing.ramp.x - landing.city.x, y: landing.ramp.y - landing.city.y };
    for (const c of citizensOf(world)) place(c, ramp, "still");
    // A swarm stands within a tile of its post, so the wake is SIGHT and one.
    const wake = SIGHT + 1;
    // A den whose next pack's post nearest the mouth is in the wake of a
    // citizen waiting at the mouth, as Deckhand does, and which has posts
    // clear of it.
    let n = -1;
    let reach: (Point & { tile: number })[] = [];
    for (const [i, d] of plate.dens.entries()) {
      if (!d.queue[0]) continue;
      const r = reachOf(world, d.queue[0].level);
      if (r.length < 3 || r.length > rest.length + 2) continue;
      const mouth = fromMouth(landing, i);
      const nearest = [...r].sort(
        (p, q) => (mouth[p.tile] as number) - (mouth[q.tile] as number) || p.tile - q.tile,
      )[0] as Point;
      if (chebyshevOf(nearest, d) > wake || r.every((p) => chebyshevOf(p, d) <= wake)) continue;
      [n, reach] = [i, r];
      break;
    }
    expect(n).toBeGreaterThan(-1);
    plate.dens.forEach((d, i) => {
      if (i !== n) Object.assign(d, { queue: [], owed: 0 });
    });
    const den = plate.dens[n] as NonNullable<World["plate"]>["dens"][number];
    const first = { ...(den.queue[0] as (typeof den.queue)[number]), kind: SWARM };
    den.queue = [first, first, first, first];
    Object.assign(den, { owed: 1, next: MARCH });
    place(stay, { x: den.x, y: den.y }, "still");
    const ups = (): number[] =>
      plate.packs.filter((p) => p.den === n).map((p) => tileOf(landing, p));
    // Free: no pack on it and no citizen within 2. Clear: no citizen out within the wake.
    const free = (): (Point & { tile: number })[] =>
      reach.filter(
        (p) => !ups().includes(p.tile) && !citizensOf(world).some((c) => chebyshevOf(c, p) <= 2),
      );
    const out = (): Point[] =>
      citizensOf(world).filter(
        (c) =>
          !ABOARD.has(terrainOf(world.atlas, c.x, c.y) as never) && ground.open[tileOf(landing, c)],
      );
    // The citizen at the mouth counts as out on the plate.
    expect(out()).toHaveLength(1);
    const mouth = fromMouth(landing, n);
    const clear = free().filter((p) => !out().some((c) => chebyshevOf(c, p) <= wake));
    const nearestClear = [...clear].sort(
      (p, q) => (mouth[p.tile] as number) - (mouth[q.tile] as number) || p.tile - q.tile,
    )[0] as Point & { tile: number };
    runTo(world, world.tick + 1);
    expect(ups()).toEqual([nearestClear.tile]);
    expect(Math.abs((ground.level[nearestClear.tile] as number) - first.level)).toBeLessThanOrEqual(
      5,
    );
    expect((plate.packs.find((p) => p.den === n) as PackState).pocket).toBe(
      landing.districtAt[nearestClear.tile],
    );
    // With a citizen three tiles from every free post, none is clear: the
    // pack comes up at the one farthest from the citizens by the walk. Where
    // no tile three off is clear of the other posts, a citizen stands on it.
    const left = free();
    const others = rest.slice();
    let spaced = 0;
    for (const p of left) {
      const c = others.shift() as Actor;
      const off = [];
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++)
          if (Math.max(Math.abs(dx), Math.abs(dy)) === 3) off.push({ x: p.x + dx, y: p.y + dy });
      const spot = off.find(
        (q) =>
          ground.open[tileOf(landing, q)] &&
          reach.every((r) => r === p || chebyshevOf(r, q) > 2) &&
          !citizensOf(world).some((o) => o.x === q.x && o.y === q.y),
      );
      if (spot) spaced++;
      place(c, spot ?? p, "still");
    }
    expect(spaced).toBeGreaterThan(0);
    const stillFree = free();
    expect(stillFree.length).toBe(spaced);
    expect(stillFree.every((p) => out().some((c) => chebyshevOf(c, p) <= wake))).toBe(true);
    const walk = walkFromCitizens(world);
    const farthest = [...stillFree].sort(
      (p, q) => (walk[q.tile] as number) - (walk[p.tile] as number) || p.tile - q.tile,
    )[0] as Point & { tile: number };
    den.owed = 1;
    runTo(world, world.tick + 1);
    expect(ups()).toEqual([nearestClear.tile, farthest.tile]);
    // Every post of its reach left has a citizen on it but one, which has a
    // citizen two tiles off, beside its nine tiles: nothing comes up.
    for (const c of rest) place(c, ramp, "still");
    const [last, ...covered] = free() as [
      Point & { tile: number },
      ...(Point & { tile: number })[],
    ];
    covered.forEach((p, i) => {
      place(rest[i] as Actor, p, "still");
    });
    const beside = [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
      [2, 2],
      [-2, 2],
      [2, -2],
      [-2, -2],
    ]
      .map(([dx, dy]) => ({ x: last.x + (dx as number), y: last.y + (dy as number) }))
      .find((p) => ground.open[tileOf(landing, p)]) as Point;
    place(near, beside, "still");
    den.owed = 1;
    runTo(world, world.tick + 3);
    expect(ups()).toHaveLength(2);
    expect(den.owed).toBe(1);
    // The citizen steps away, and the pack comes up there.
    place(near, ramp, "still");
    runTo(world, world.tick + 1);
    expect(ups()).toEqual([nearestClear.tile, farthest.tile, last.tile]);
    // The simulation has no front yet, so no tile is under the black and
    // the reach has nothing of it to leave out (the front is a later piece).
  });
});

describe("a landing of 15 awake on 80 by 45, to lift-off", () => {
  // The review's seed 1: before a citizen's threat left out what it could not
  // damage, a citizen stood on `strike` for 2,945 ticks without a hit.
  const world = crewCity({ seed: 1, city: 2, size: "medium", level: 23, tiers: CROWDS[2][15] });
  const deckhand = (c: Actor): string | undefined => world.programs[c.program]?.rules[c.rule];
  /** Each citizen's ticks on `strike` since its last hit, and the longest of those runs. */
  const since = new Map<number, number>();
  let longest = 0;
  let worst = "";
  let hits = 0;
  /** Monsters there one tick and gone the next, and the plate's count of kills at each tick. */
  let gone = 0;
  const kills: number[] = [];
  const lift = liftAt(world.cycle as NonNullable<World["cycle"]>);
  let resting = { gap: Number.POSITIVE_INFINITY, where: "" };
  let restingAt = 0;
  runTo(world, LEGS_PLANT);
  while (world.tick < lift - 1) {
    if (world.tick < SIGHTING && (world.tick - LEGS_PLANT) % 60 === 0) {
      const now = restingGap(world);
      if (now.gap < resting.gap) resting = now;
      restingAt++;
    }
    const hitters = new Set<number>();
    const before = world.actors.filter((a) => a.kind !== ADVENTURER);
    const at = new Map(before.map((a) => [a.id, { x: a.x, y: a.y }]));
    const events = step(world);
    const after = new Set(world.actors.map((a) => a.id));
    // One the black took is not a kill (front.ts, `runFront`).
    gone += before.filter((a) => {
      const p = at.get(a.id) as Point;
      return !after.has(a.id) && !blackAt(world, p.x, p.y);
    }).length;
    kills.push(world.plate?.kills ?? -1);
    for (const e of events)
      if (e.type === "hit" && e.damage > 0) {
        hitters.add(e.actor);
        hits++;
      }
    for (const c of citizensOf(world)) {
      const run = hitters.has(c.id) || deckhand(c) !== "strike" ? 0 : (since.get(c.id) ?? 0) + 1;
      since.set(c.id, run);
      if (run > longest) {
        longest = run;
        worst = `citizen ${c.id} at Arms ${armsOf(c)}, tick ${world.tick}`;
      }
    }
  }

  it("keeps a tile of open ground between two packs on posts at rest, through the peace", () => {
    expect(restingAt).toBeGreaterThan(40);
    expect(Number.isFinite(resting.gap), "a close pair at rest was compared").toBe(true);
    expect(resting.gap, resting.where).toBeGreaterThanOrEqual(1);
  });

  it("no citizen stands on `strike` more than 24 ticks without landing a blow", () => {
    // A bare blow is 12 ticks, so 24 is two that miss. The longest run is 9.
    expect(hits).toBeGreaterThan(100);
    expect(longest, worst).toBeLessThanOrEqual(24);
  });

  it("counts every monster killed on the landing, from legs-plant to lift-off", () => {
    expect(gone).toBeGreaterThan(20);
    expect(kills.at(-1)).toBe(gone);
    // It never goes down while the city stands on the landing.
    expect(kills.every((n, i) => n >= 0 && (i === 0 || n >= (kills[i - 1] as number)))).toBe(true);
  });
});

/** A crewed city on its landing with the ramp down, citizens of `tiers` aboard, and the test programs and `more`. */
function landed(tiers: [number, number][], seed = 3, more: Programs = {}): World {
  const world = crewCity({
    seed,
    city: 2,
    size: "medium",
    level: 23,
    tiers,
    programs: { ...TEST_PROGRAMS, ...more },
  });
  for (const c of citizensOf(world)) place(c, c, "still");
  runTo(world, RAMP_DOWN + 1);
  return world;
}

/** A pack standing on its post, of a level `fits` takes, and a tile of its pocket `steps` from its nearest monster. */
function packAndTile(
  world: World,
  fits: (pack: PackState) => boolean,
  steps: number,
  { lone = true, homeward = 0 } = {},
): { pack: PackState; at: Point } {
  const landing = landingOf(world);
  const ground = plateGround(landing);
  const plate = world.plate as NonNullable<World["plate"]>;
  for (const pack of [...plate.packs]) {
    if (!fits(pack) || pack.kind === ELITE || PACK_KINDS[pack.kind] === "guard") continue;
    if (lone) {
      // Every pocket has several packs, so the others in this one are taken
      // off the plate, and nothing else joins in.
      const others = new Set(
        plate.packs.filter((p) => p.pocket === pack.pocket && p !== pack).map((p) => p.id),
      );
      world.actors = world.actors.filter((a) => !others.has(a.pack));
      plate.packs = plate.packs.filter((p) => !others.has(p.id));
    }
    const members = membersOf(world, pack);
    const theirWalk = Math.min(...members.map((m) => ground.walk[tileOf(landing, m)] as number));
    for (let t = 0; t < landing.width * landing.height; t++) {
      if (landing.districtAt[t] !== pack.pocket || !ground.open[t]) continue;
      // Nearer the ramp than any of the pack, by `homeward` steps or more.
      if ((ground.walk[t] as number) + homeward > theirWalk) continue;
      const at = pointOf(landing, t);
      if (world.actors.some((a) => a.x === at.x && a.y === at.y)) continue;
      const near = Math.min(
        ...members.map((m) => Math.max(Math.abs(m.x - at.x), Math.abs(m.y - at.y))),
      );
      if (near === steps) return { pack, at };
    }
  }
  throw new Error("no pack with such a tile");
}

describe("a laid monster's kill", () => {
  it("pays its pack's pay, split by damage, with a quarter to a citizen ten levels over it", () => {
    const world = landed([[23, 2]]);
    const [young, veteran] = citizensOf(world) as [Actor, Actor];
    const monster = world.actors.find((a) => a.pack > 0 && a.kind === "pack") as Actor;
    const pack = world.plate?.packs.find((p) => p.id === monster.pack) as PackState;
    Object.assign(pack, { pay: 3, per: 2 });
    young.xp[0] = XP_TABLE[pack.level] as number;
    veteran.xp[0] = XP_TABLE[pack.level + 10] as number;
    for (const c of [young, veteran]) place(c, { x: monster.x, y: monster.y }, "still");
    // A pack monster has no armour, so each blow takes what it is.
    const events: WorldEvent[] = [];
    const share = monster.hp - 10;
    strike(world, young, monster, { blow: share, family: FULL }, false, events, new Map());
    strike(world, veteran, monster, { blow: 10, family: FULL }, false, events, new Map());
    expect(monster.dealt).toEqual([
      [young.id, share],
      [veteran.id, 10],
    ]);
    // In hundredths of a point.
    const total = Math.floor((killXp(3, pack.level) * 100 * 3) / 2);
    const parts = splitByDamage(total, monster.dealt);
    const gained = step(world).flatMap((e) =>
      e.type === "experience" && e.monster === monster.id ? [[e.actor, e.hundredths]] : [],
    );
    // The quarter is the veteran's alone: the young citizen's part is whole.
    expect(gained).toEqual(
      [
        [young.id, parts[0] as number],
        [veteran.id, Math.floor((parts[1] as number) / 4)],
      ].filter(([, part]) => (part as number) > 0),
    );
    expect(parts[0]).toBeGreaterThan(0);
  });

  it("pays a den's elite whole, however strong the citizen", () => {
    const world = landed([[23, 1]]);
    const [veteran] = citizensOf(world) as [Actor];
    const elite = world.actors.find((a) => a.pack > 0 && a.kind === "elite") as Actor;
    const pack = world.plate?.packs.find((p) => p.id === elite.pack) as PackState;
    expect(pack.kind).toBe(ELITE);
    veteran.xp[0] = XP_TABLE[Math.min(99, pack.level + 20)] as number;
    place(veteran, { x: elite.x, y: elite.y }, "still");
    const swinger = { blow: 10 * elite.hp, family: FULL };
    strike(world, veteran, elite, swinger, false, [], new Map());
    const gained = step(world).find((e) => e.type === "experience" && e.monster === elite.id);
    const total = Math.floor((killXp(40, pack.level) * pack.pay) / pack.per);
    expect(gained).toMatchObject({ actor: veteran.id, xp: total });
  });
});

describe("keeping to the pocket", () => {
  it("takes no damage from a citizen outside its pocket, and some from one inside it", () => {
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const monster = world.actors.find((a) => a.pack > 0 && a.kind === "fodder") as Actor;
    const pack = world.plate?.packs.find((p) => p.id === monster.pack) as PackState;
    const swinger = { blow: 30, family: FULL };
    // Beside it, but just outside its pocket: some tile next to the monster that is not the pocket's.
    const landing = landingOf(world);
    const outside = { x: landing.ramp.x - landing.city.x, y: landing.ramp.y - landing.city.y };
    place(citizen, outside, "still");
    expect(inPocket(world, pack.pocket, citizen.x, citizen.y)).toBe(false);
    const hp = monster.hp;
    const events: WorldEvent[] = [];
    strike(world, citizen, monster, swinger, false, events, new Map());
    expect(monster.hp).toBe(hp);
    expect(events.some((e) => e.type === "hit")).toBe(false);
    expect(pack.struck).toEqual([]);
    place(citizen, { x: monster.x, y: monster.y }, "still");
    strike(world, citizen, monster, swinger, false, events, new Map());
    expect(monster.hp).toBeLessThan(hp);
    expect(pack.struck).toEqual([citizen.id]);
  });

  it("breaks off a chase at the pocket's edge, and a citizen walking away is never caught", () => {
    // A citizen three tiles from a pack it is not too strong for, in a pocket
    // beside the yard, on the pack's homeward side, walking home.
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const { districts } = landingOf(world);
    const { pack, at } = packAndTile(
      world,
      (p) => p.level < 33 && districts[p.pocket]?.steps === 1,
      3,
      { lone: false, homeward: 3 },
    );
    place(citizen, at, "home");
    const hits: WorldEvent[] = [];
    let chased = false;
    let left = -1;
    for (let t = 0; t < 600; t++) {
      for (const e of step(world))
        if (
          e.type === "hit" &&
          e.target === citizen.id &&
          membersOf(world, pack).some((m) => m.id === e.actor)
        )
          hits.push(e);
      if (pack.target === citizen.id) chased = true;
      if (left < 0 && !inPocket(world, pack.pocket, citizen.x, citizen.y)) left = world.tick;
      for (const m of membersOf(world, pack))
        expect(inPocket(world, pack.pocket, m.x, m.y)).toBe(true);
    }
    expect(chased).toBe(true);
    expect(left).toBeGreaterThan(0);
    expect(pack.target).toBe(0);
    expect(hits).toEqual([]);
    // Monsters and citizens step a tile in 4 ticks.
    expect(laidKind("fodder", 23).step).toBe(STEP_TICKS);
    expect(STEP_TICKS).toBe(4);
  });

  /** Where each of a pack's monsters stands now. */
  const homes = (world: World, pack: PackState): Point[] =>
    membersOf(world, pack).map((m) => ({ x: m.x, y: m.y }));
  /**
   * An open tile off the deck, at the pocket of no pack (or, with `only`, not
   * at that pack's), where nobody else would go for a citizen, `fits` tiles
   * from the nearest of `home`.
   */
  const outside = (
    world: World,
    home: readonly Point[],
    fits: (steps: number) => boolean,
    only?: PackState,
  ): Point | undefined => {
    const landing = landingOf(world);
    const ground = plateGround(landing);
    const { packs } = world.plate as NonNullable<World["plate"]>;
    for (let t = 0; t < landing.width * landing.height; t++) {
      if (!ground.open[t]) continue;
      const p = pointOf(landing, t);
      const terrain = terrainOf(world.atlas, p.x, p.y);
      if (terrain === undefined || ABOARD.has(terrain)) continue;
      const at = pocketsAt(world, p.x, p.y);
      if ((only ? [only] : packs).some((q) => at.includes(q.pocket))) continue;
      if (world.actors.some((a) => a.x === p.x && a.y === p.y)) continue;
      const near = Math.min(...home.map((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y))));
      if (fits(near)) return p;
    }
    return undefined;
  };
  const watch = (n: number): boolean => n >= 2 && n <= KEEP;
  /**
   * One the citizens at Arms 23 are not too strong for, at rest on its
   * places (`home`), with a tile two to nine tiles from them out of its
   * pocket, and a tile of its pocket three tiles off. Every pocket holds
   * packs, so every other pack is then taken off the plate, and nothing
   * else goes for the citizen.
   */
  const watcher = (world: World) => {
    const found = packAndTile(
      world,
      (p) =>
        p.level > 13 && p.level < 33 && outside(world, homes(world, p), watch, p) !== undefined,
      3,
    );
    const plate = world.plate as NonNullable<World["plate"]>;
    world.actors = world.actors.filter((a) => a.pack === 0 || a.pack === found.pack.id);
    plate.packs = [found.pack];
    return { ...found, home: homes(world, found.pack) };
  };

  it("keeps a citizen a few tiles out of its pocket, walking back to its places, and lets it go past 9 tiles", () => {
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const { pack, at, home } = watcher(world);
    const leader = world.actors.find((a) => a.id === pack.leader) as Actor;
    // Taken in the pocket, three tiles off, and chased until the leader is off its post.
    place(citizen, at, "still");
    step(world);
    expect(pack.target).toBe(citizen.id);
    while (leader.x === pack.x && leader.y === pack.y) step(world);
    // Two to nine tiles off, out of the pocket: it keeps the citizen and stays
    // in its pocket, and its monsters go back to their places meanwhile.
    place(citizen, outside(world, home, watch) as Point, "still");
    for (let t = 0; t < 100; t++) {
      step(world);
      expect(pack.target).toBe(citizen.id);
      for (const m of membersOf(world, pack))
        expect(inPocket(world, pack.pocket, m.x, m.y)).toBe(true);
    }
    expect({ x: leader.x, y: leader.y }).toEqual({ x: pack.x, y: pack.y });
    // Further off than that, it lets go, and stays on its post.
    place(citizen, outside(world, home, (n) => n > KEEP + 2) as Point, "still");
    step(world);
    expect(pack.target).toBe(0);
    runTo(world, world.tick + 300);
    expect(pack.target).toBe(0);
    expect({ x: leader.x, y: leader.y }).toEqual({ x: pack.x, y: pack.y });
    expect(KEEP).toBe(9);
  });

  it("gives up a citizen it only watches for one that strikes it or comes into its pocket", () => {
    const world = landed([[23, 2]]);
    const [watched, other] = citizensOf(world) as [Actor, Actor];
    const { pack, at, home } = watcher(world);
    place(watched, at, "still");
    step(world);
    expect(pack.target).toBe(watched.id);
    place(watched, outside(world, home, watch) as Point, "still");
    step(world);
    expect(pack.target).toBe(watched.id);
    // A blow from the other, which only counts from inside the pocket, turns it.
    const [monster] = membersOf(world, pack) as [Actor];
    struckBy(world, monster, other);
    expect(pack.target).toBe(other.id);
    // One it goes for at its pocket it keeps, whoever else strikes it.
    place(other, at, "still");
    struckBy(world, monster, watched);
    expect(pack.target).toBe(other.id);
    // Watching again, the other walks in three tiles off: it turns on the other and strikes it.
    place(other, outside(world, home, (n) => n > KEEP + 2) as Point, "still");
    pack.target = watched.id;
    step(world);
    expect(pack.target).toBe(watched.id);
    place(other, at, "still");
    step(world);
    expect(pack.target).toBe(other.id);
    const ids = new Set(membersOf(world, pack).map((m) => m.id));
    let struck = false;
    for (let t = 0; t < 200 && !struck; t++)
      struck = step(world).some(
        (e) => e.type === "hit" && e.target === other.id && ids.has(e.actor),
      );
    expect(struck).toBe(true);
  });
});

describe("body distances out on a landing (#534)", () => {
  const PROGRAMS = compileBots(
    {
      // A walk at the nearest monster, all the way, and one a step at a time.
      walker: 'otherwise as "go" -> walk_to(threat_x, threat_y)',
      stepper: 'otherwise as "go" -> step_to(threat_x, threat_y)',
      // Hostile ones: a walk onto the tile beside a monster, and a blow at
      // range 1 with step_to onto the monster's own tile.
      beside: "otherwise -> walk_to(threat_x + 1, threat_y)",
      poke: `when threat_distance <= 1 -> attack(threat_x, threat_y)
otherwise -> step_to(threat_x, threat_y)`,
      // The other moves, each tried up against a pack: a flee, a step out
      // of a blow, and a wander from one.
      runs: `when threat_distance <= 3 -> flee(threat_x, threat_y)
otherwise -> step_to(threat_x, threat_y)`,
      clears: `when threat_distance <= 3 -> step_clear
otherwise -> step_to(threat_x, threat_y)`,
      roams: `when threat_distance <= 3 -> wander
otherwise -> step_to(threat_x, threat_y)`,
    },
    placeConstants(deckMap(1)),
  );
  const chebyshev = (a: Point, b: Point): number =>
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  /** The monsters within a king's move of a point. */
  const besideOf = (world: World, at: Point): Actor[] =>
    world.actors.filter((m) => m.kind !== ADVENTURER && m.hp > 0 && chebyshev(m, at) <= 1);
  const fits = (p: PackState): boolean => p.level > 13 && p.level < 33;
  /** Holds every monster of `pack` where it stands, as long as nobody comes beside it. */
  const freeze = (world: World, pack: PackState): void => {
    for (const m of membersOf(world, pack)) Object.assign(m, { wait: 1_000_000, path: [] });
  };

  it("wakes a pack at 9 tiles from its nearest monster and not at 10", () => {
    expect(SIGHT).toBe(9);
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const far = packAndTile(world, fits, SIGHT + 1);
    const near = packAndTile(world, (p) => p === far.pack, SIGHT, { lone: false });
    place(citizen, far.at, "still");
    runTo(world, world.tick + 5);
    expect(far.pack.target).toBe(0);
    place(citizen, near.at, "still");
    step(world);
    expect(far.pack.target).toBe(citizen.id);
  });

  it("has a laid monster strike two tiles along its line, and close in from three", () => {
    expect(laidKind("fodder", 23).reach).toBe(2);
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const landing = landingOf(world);
    const plate = world.plate as NonNullable<World["plate"]>;
    // A monster with open ground three tiles east of it, all in its pocket.
    let found: { m: Actor; pack: PackState } | undefined;
    for (const pack of plate.packs) {
      if (!fits(pack) || pack.kind === ELITE) continue;
      const m = membersOf(world, pack).find((a) =>
        [1, 2, 3].every(
          (k) =>
            walkable(world.atlas, a.x + k, a.y) &&
            landing.districtAt[tileOf(landing, { x: a.x + k, y: a.y })] === pack.pocket &&
            !world.actors.some((o) => o.x === a.x + k && o.y === a.y),
        ),
      );
      if (m) {
        found = { m, pack };
        break;
      }
    }
    const { m, pack } = found as { m: Actor; pack: PackState };
    world.actors = world.actors.filter((a) => a.pack === 0 || a.id === m.id);
    plate.packs = [pack];
    const home = { x: m.x, y: m.y };
    // Its blow east lands on the two tiles east of it.
    expect(blowTiles(world, m, 0)).toEqual([
      { x: home.x + 1, y: home.y },
      { x: home.x + 2, y: home.y },
    ]);
    /** What the monster does first with the citizen `steps` east of it: strike, or step, and from where. */
    const firstMove = (steps: number) => {
      while (m.windup > 0 || m.recover > 0) step(world);
      Object.assign(m, { x: home.x, y: home.y, fromX: home.x, fromY: home.y, wait: 0, path: [] });
      place(citizen, { x: home.x + steps, y: home.y }, "still");
      pack.target = citizen.id;
      for (let t = 0; t < 20; t++) {
        const events = step(world);
        if (events.some((e) => e.type === "attack" && e.actor === m.id))
          return { struck: true, from: { x: m.x, y: m.y } };
        if (m.x !== home.x || m.y !== home.y) return { struck: false, from: { x: m.x, y: m.y } };
      }
      return { struck: false, from: home };
    };
    expect(firstMove(2)).toEqual({ struck: true, from: home });
    expect(firstMove(3)).toEqual({ struck: false, from: { x: home.x + 1, y: home.y } });
  });

  for (const program of ["walker", "stepper"])
    it(`stops a citizen sent at a monster with ${program === "walker" ? "walk_to" : "step_to"} two steps off it, where its blade reaches it`, () => {
      const world = landed([[23, 1]], 3, PROGRAMS);
      const [citizen] = citizensOf(world) as [Actor];
      const { pack, at } = packAndTile(world, fits, 6);
      freeze(world, pack);
      place(citizen, at, program);
      let stopped = 0;
      for (let t = 0; t < 300 && stopped < 20; t++) {
        step(world);
        stopped = citizen.path.length === 0 && citizen.moveTicksLeft === 0 ? stopped + 1 : 0;
      }
      expect(stopped).toBe(20);
      expect(standsOff(world, citizen.x, citizen.y)).toBe(true);
      const nearest = Math.min(...membersOf(world, pack).map((m) => chebyshev(m, citizen)));
      expect(nearest).toBe(2);
      expect(besideOf(world, citizen)).toEqual([]);
    });

  it("steps a citizen put beside a monster back before its program decides", () => {
    const world = landed([[23, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    const { pack, at } = packAndTile(world, fits, 1);
    freeze(world, pack);
    expect(standsOff(world, at.x, at.y)).toBe(true);
    place(citizen, at, "still");
    const first = step(world);
    expect(first.some((e) => e.type === "decide" && e.actor === citizen.id)).toBe(false);
    expect(citizen.path.length).toBeGreaterThan(0);
    expect(citizen.path.length).toBeLessThanOrEqual(BACK_STEPS);
    runTo(world, world.tick + 20);
    expect(besideOf(world, citizen)).toEqual([]);
    expect(chebyshev(citizen, at)).toBeLessThanOrEqual(BACK_STEPS);
  });

  it("lets a third on a tile shut in by monsters go to one that a single citizen stands on (#617)", () => {
    const world = landed([[23, 5]]);
    const [a, b, c, d, e] = citizensOf(world) as [Actor, Actor, Actor, Actor, Actor];
    const landing = landingOf(world);
    // Open ground out on the landing, three tiles round a pair of tiles T and
    // E (E east of T), with nobody on it.
    const box = (t: Point): boolean => {
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 4; dx++) {
          const x = t.x + dx;
          const y = t.y + dy;
          if (!walkable(world.atlas, x, y) || !standsOff(world, x, y)) return false;
          if (world.actors.some((o) => o.x === x && o.y === y)) return false;
        }
      return true;
    };
    let T: Point | undefined;
    for (let t = 0; t < landing.width * landing.height && !T; t++)
      if (box(pointOf(landing, t))) T = pointOf(landing, t);
    if (!T) throw new Error("no open ground");
    const E = { x: T.x + 1, y: T.y };
    // Six monsters two off the pair, so every tile beside T or E is beside
    // one of them and T and E are not. Every other monster leaves the plate.
    const ring = [
      [-2, 0],
      [3, 0],
      [0, -2],
      [1, -2],
      [0, 2],
      [1, 2],
    ] as const;
    const monsters = world.actors.filter((m) => m.pack > 0).slice(0, ring.length);
    expect(monsters).toHaveLength(ring.length);
    world.actors = world.actors.filter((m) => m.pack === 0 || monsters.includes(m));
    monsters.forEach((m, i) => {
      const [dx, dy] = ring[i] as readonly [number, number];
      Object.assign(m, { x: T.x + dx, y: T.y + dy, fromX: T.x + dx, fromY: T.y + dy, path: [] });
    });
    for (const p of [a, b, c]) place(p, T, "still");
    place(d, E, "still");
    place(e, { x: T.x - 3, y: T.y - 3 }, "still");
    expect(besideOf(world, T)).toEqual([]);
    expect(besideOf(world, E)).toEqual([]);
    // E has one on it, so it is not a tile nobody stands on, but fewer than
    // two stop there: the third goes there.
    expect(wayToRoom(world, a)).toEqual([E]);
    // With two on E there is nowhere it may stand.
    place(e, E, "still");
    expect(wayToRoom(world, a)).toEqual([]);
  });

  it("keeps hostile programs from standing a citizen beside a monster, crashes nothing, and resumes to the same hash", () => {
    // A world of the first city, the one a snapshot can be taken of.
    const world = crewCity({
      seed: 9,
      city: 1,
      size: "large",
      level: CROWDS[1].level,
      tiers: CROWDS[1][15],
      programs: PROGRAMS,
    });
    const citizens = citizensOf(world);
    const names = ["beside", "poke", "walker", "stepper", "runs", "clears", "roams"];
    // Each put in a pocket five tiles from a pack of its own, as the ramp
    // comes down. None of these programs has params, and a snapshot holds a
    // citizen to its program's.
    runTo(world, RAMP_DOWN + 1);
    const used = new Set<number>();
    citizens.forEach((c, i) => {
      const { pack, at } = packAndTile(world, (p) => !used.has(p.id), 5, { lone: false });
      used.add(pack.id);
      place(c, at, names[i % names.length] as string);
      c.params = [];
    });
    // Ticks each citizen has stood beside a monster out on the landing, in a
    // row; citizen-ticks there two steps from one; and blows struck.
    const run = new Map<number, number>();
    let longest = 0;
    let twoOff = 0;
    let theirs = 0;
    let mine = 0;
    let text = "";
    const ids = new Set(citizens.map((c) => c.id));
    const SAVE = RAMP_DOWN + 1_500;
    while (world.tick < RAMP_DOWN + 3_000) {
      for (const e of step(world)) {
        if (e.type !== "attack") continue;
        if (ids.has(e.actor)) mine++;
        else theirs++;
      }
      if (world.tick === SAVE) text = snapshot(world);
      for (const c of citizens) {
        const out = c.moveTicksLeft === 0 && !mending(c) && standsOff(world, c.x, c.y);
        const near = out && besideOf(world, c).length > 0;
        const monsters = world.actors.filter((m) => m.kind !== ADVENTURER);
        if (out && !near && monsters.some((m) => chebyshev(m, c) === 2)) twoOff++;
        const n = near ? (run.get(c.id) ?? 0) + 1 : 0;
        run.set(c.id, n);
        longest = Math.max(longest, n);
      }
    }
    // They go at the packs and the packs strike them, two steps off. The
    // blow at range 1 never comes, and the odd tick one is beside a monster
    // (a monster's step and its own step back crossing) lasts one tick.
    expect(twoOff).toBeGreaterThan(1_000);
    expect(theirs).toBeGreaterThan(100);
    expect(mine).toBe(0);
    expect(longest).toBeLessThanOrEqual(1);
    const resumed = restore(text, null, world.programs, world.kinds);
    expect(resumed.tick).toBe(SAVE);
    while (resumed.tick < world.tick) step(resumed);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });

  it("does not hold on the strip: a citizen walks up beside a monster there", () => {
    const world = landed([[23, 1]], 3, PROGRAMS);
    const [citizen] = citizensOf(world) as [Actor];
    const landing = landingOf(world);
    const plate = world.plate as NonNullable<World["plate"]>;
    // A strip tile off the city's ground, with a walkable tile of the ground beside it.
    let strip: Point | undefined;
    let yard: Point | undefined;
    for (let t = 0; t < landing.width * landing.height && !strip; t++) {
      if (landing.districtAt[t] === 0) continue;
      const p = pointOf(landing, t);
      const terrain = terrainOf(world.atlas, p.x, p.y);
      if (!walkable(world.atlas, p.x, p.y) || terrain === undefined || ABOARD.has(terrain))
        continue;
      if (standsOff(world, p.x, p.y) || world.actors.some((a) => a.x === p.x && a.y === p.y))
        continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const q = { x: p.x + 2 * dx, y: p.y + 2 * dy };
        const lt = tileOf(landing, q);
        if (landing.districtAt[lt] !== 0 || !walkable(world.atlas, q.x, q.y)) continue;
        const qt = terrainOf(world.atlas, q.x, q.y);
        if (qt === undefined || ABOARD.has(qt)) continue;
        if (!walkable(world.atlas, p.x + dx, p.y + dy)) continue;
        [strip, yard] = [p, q];
        break;
      }
    }
    const s = strip as Point;
    // Its pack taken off the plate, so the citizen's blows count on it anywhere.
    const monster = world.actors.find((a) => a.pack > 0 && a.kind === "fodder") as Actor;
    world.actors = world.actors.filter((a) => a.pack === 0 || a.id === monster.id);
    plate.packs = [];
    Object.assign(monster, { x: s.x, y: s.y, fromX: s.x, fromY: s.y, path: [], wait: 1_000_000 });
    expect(standsOff(world, s.x, s.y)).toBe(false);
    place(citizen, yard as Point, "walker");
    runTo(world, world.tick + 60);
    expect(chebyshev(citizen, monster)).toBe(1);
  });

  /**
   * Strip tiles where a pack closing on a citizen can't stand beside it: in
   * reach of the pack's pocket, but every walkable tile of that pocket beside
   * it is out on the landing. Each with the pack, nearest a monster first.
   */
  const outerTiles = (world: World): { at: Point; pack: PackState; near: number }[] => {
    const landing = landingOf(world);
    const plate = world.plate as NonNullable<World["plate"]>;
    const found: { at: Point; pack: PackState; near: number }[] = [];
    for (let t = 0; t < landing.width * landing.height; t++) {
      if (landing.districtAt[t] === 0) continue;
      const at = pointOf(landing, t);
      const terrain = terrainOf(world.atlas, at.x, at.y);
      if (!walkable(world.atlas, at.x, at.y) || terrain === undefined || ABOARD.has(terrain))
        continue;
      if (standsOff(world, at.x, at.y) || world.actors.some((a) => a.x === at.x && a.y === at.y))
        continue;
      const pockets = pocketsAt(world, at.x, at.y);
      for (const pack of plate.packs) {
        if (pack.kind === ELITE || !pockets.includes(pack.pocket)) continue;
        const lines = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const;
        const beside = lines
          .map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy }))
          .filter((p) => walkable(world.atlas, p.x, p.y) && inPocket(world, pack.pocket, p.x, p.y));
        if (beside.length === 0 || beside.some((p) => !standsOff(world, p.x, p.y))) continue;
        const near = Math.min(...membersOf(world, pack).map((m) => chebyshev(m, at)));
        if (near <= SIGHT) found.push({ at, pack, near });
      }
    }
    return found.sort((a, b) => a.near - b.near);
  };

  it("closes on a citizen on the strip's outer tile, from two out where the tile beside it is out on the landing", () => {
    // Before packThink chose how far out to close per grid line, a still
    // citizen on five of these nine tiles went 600 ticks without a blow.
    for (const seed of [3, 4, 5]) {
      const tiles = outerTiles(landed([[12, 1]], seed));
      expect(tiles.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      for (const { at } of tiles.slice(0, 3)) {
        const world = landed([[12, 1]], seed);
        const [citizen] = citizensOf(world) as [Actor];
        place(citizen, at, "still");
        let struck = 0;
        for (let t = 0; t < 600 && struck === 0; t++)
          for (const e of step(world))
            if (e.type === "hit" && e.target === citizen.id && struck === 0) struck = t + 1;
        expect(struck, `seed ${seed}, ${at.x},${at.y}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("a pack's hold on its target, from the ramp coming down to the march", () => {
  // Issue #508: packs dropped a citizen a step past the pocket's edge and took
  // it again on the step back. Before that was fixed, seed 1 of the large
  // landing gave 82 stand-downs after holding under 2 s and 68 re-takes
  // within 1 s of standing down at 15, and 97 and 41 at 150; 99 and 110
  // stand-downs had a monster of the pack within 6 tiles of the citizen. Now:
  // 17 and 8 at 15, 62 and 27 at 150, and none in sight. A pack that kept
  // watching such a citizen while others in its pocket cut it down had 29 and
  // 479 monsters killed while watching; now 5 and 16, as before (4 and 13).
  const at15 = packTargets(1, "large", 15);
  const at150 = packTargets(1, "large", 150);

  it("holds its target over 2 s at most stand-downs, and seldom stands down to wake within 1 s", () => {
    expect(at15.short).toBeLessThan(40);
    expect(at15.quick).toBeLessThan(20);
    expect(at150.short).toBeLessThan(80);
    expect(at150.quick).toBeLessThan(35);
  });

  it("stands down only from a citizen downed, gone aboard or out of reach beyond its pocket", () => {
    for (const r of [at15, at150]) {
      expect(Object.keys(r.why).sort()).toEqual(["down", "out of the pocket"]);
      expect(r.dropsInSight).toBeLessThanOrEqual(2);
    }
  });

  it("is seldom killed while it watches a citizen out of its pocket", () => {
    expect(at15.idleKills).toBeLessThan(15);
    expect(at150.idleKills).toBeLessThan(60);
  });
});

describe("leaving a strong citizen alone", () => {
  it("a pack does not go for a citizen ten levels over it until that citizen strikes it", () => {
    const world = landed([[40, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    expect(armsOf(citizen)).toBe(40);
    // Beside a monster of a pack of 30 or under.
    const { pack } = packAndTile(world, (p) => p.level <= 30, 1);
    // A monster of it with a free tile of the pocket beside it, in a straight line.
    const besideOf = (monster: Actor): Point | undefined =>
      [
        { x: monster.x + 1, y: monster.y },
        { x: monster.x - 1, y: monster.y },
        { x: monster.x, y: monster.y + 1 },
        { x: monster.x, y: monster.y - 1 },
      ].find(
        (p) =>
          inPocket(world, pack.pocket, p.x, p.y) &&
          walkable(world.atlas, p.x, p.y) &&
          !world.actors.some((a) => a.x === p.x && a.y === p.y),
      );
    const beside = membersOf(world, pack)
      .map(besideOf)
      .find((p) => p !== undefined) as Point;
    place(citizen, beside, "late");
    let quiet = true;
    let struck = 0;
    for (let t = 0; t < 400; t++) {
      for (const e of step(world)) {
        if (e.type === "hit" && e.actor === citizen.id && struck === 0) struck = world.tick;
        if (e.type === "hit" && e.target === citizen.id && struck === 0) quiet = false;
      }
      if (struck === 0 && pack.target !== 0) quiet = false;
    }
    expect(quiet).toBe(true);
    expect(struck).toBeGreaterThan(0);
    expect(pack.struck).toContain(citizen.id);
    // Struck, it went for the citizen (and may since be dead or have broken off).
    expect(pack.target === citizen.id || membersOf(world, pack).length < monstersOf("swarm")).toBe(
      true,
    );
  });
});

describe("pack_* and den_*", () => {
  it("pack_distance(-9) finds a pack in range, and reads 9999 once nothing of that range stands", () => {
    // After the march the dens let nothing more out.
    const world = landed([[23, 1]]);
    runTo(world, MARCH + 1);
    const [citizen] = citizensOf(world) as [Actor];
    const landing = landingOf(world);
    place(
      citizen,
      { x: landing.ramp.x - landing.city.x, y: landing.ramp.y - landing.city.y },
      "probe",
    );
    runTo(world, world.tick + 6);
    // Deckhand's `over` is 10, but the probe has none: the range is 14 to 23.
    const inRange = world.actors.filter((a) => a.pack > 0 && a.level >= 14 && a.level <= 23);
    expect(inRange.length).toBeGreaterThan(0);
    const nearest = Math.min(
      ...inRange.map((a) => Math.abs(a.x - citizen.x) + Math.abs(a.y - citizen.y)),
    );
    expect(citizen.memory[0]).toBe(nearest);
    for (const a of inRange) a.hp = 0;
    runTo(world, world.tick + 6);
    expect(world.actors.some((a) => a.pack > 0 && a.level >= 14 && a.level <= 23)).toBe(false);
    expect(citizen.memory[0]).toBe(NO_PACK);
  });

  it("den_distance finds the nearest den with packs inside in range, and 9999 when none has", () => {
    const world = landed([[23, 15]]);
    const [citizen] = citizensOf(world) as [Actor];
    const landing = landingOf(world);
    place(
      citizen,
      { x: landing.ramp.x - landing.city.x, y: landing.ramp.y - landing.city.y },
      "probe",
    );
    runTo(world, world.tick + 6);
    const plate = world.plate as NonNullable<World["plate"]>;
    const dens = plate.dens.filter((d) => d.queue.length > 0 && d.level >= 14 && d.level <= 23);
    const want =
      dens.length === 0
        ? NO_PACK
        : Math.min(...dens.map((d) => Math.abs(d.x - citizen.x) + Math.abs(d.y - citizen.y)));
    expect(citizen.memory[1]).toBe(want);
    for (const d of plate.dens) d.queue = [];
    runTo(world, world.tick + 6);
    expect(citizen.memory[1]).toBe(NO_PACK);
  });
});

describe("what the plate letters", () => {
  it("each den as `den`, its letter and its level, and each pocket's level once, at a gate on the city's side", () => {
    const world = landed([[23, 15]]);
    const landing = landingOf(world);
    const letters = plateLetters(landing);
    for (const d of landing.dens)
      expect(letters).toContainEqual({ x: d.x, y: d.y, text: `den ${d.letter} ${d.level}` });
    const levels = letters.filter((l) => !l.text.startsWith("den"));
    expect(levels).toHaveLength(landing.districts.length - 1);
    for (const l of levels) {
      const passage = landing.passages.find((p) => p.x === l.x && p.y === l.y);
      expect(passage).toBeDefined();
      const [a, b] = [landing.districts[passage?.a ?? 0], landing.districts[passage?.b ?? 0]];
      const pocket = (a?.steps ?? 0) > (b?.steps ?? 0) ? a : b;
      expect(l.text).toBe(`${pocket?.level}`);
    }
  });
});

describe("saving a landing", () => {
  it("a snapshot at legs-plant and one mid-landing resume to the same hash", () => {
    const make = (): World =>
      crewCity({ seed: 9, city: 1, size: "large", level: 8, tiers: CROWDS[1][15] });
    const straight = make();
    runTo(straight, LEGS_PLANT + 900);
    for (const at of [LEGS_PLANT - 1, LEGS_PLANT, RAMP_DOWN + 300]) {
      const half = make();
      runTo(half, at);
      const resumed = restore(snapshot(half), null, half.programs, half.kinds);
      expect(hashWorld(resumed)).toBe(hashWorld(half));
      runTo(resumed, LEGS_PLANT + 900);
      expect(hashWorld(resumed), `resumed at ${at}`).toBe(hashWorld(straight));
    }
  });

  it("keeps who damaged a monster for how much, and refuses a record no world could hold", () => {
    const world = crewCity({ seed: 9, city: 1, size: "large", level: 8, tiers: CROWDS[1][15] });
    runTo(world, RAMP_DOWN + 10);
    const [a, b] = citizensOf(world) as [Actor, Actor];
    const index = world.actors.findIndex((m) => m.pack > 0 && m.hp > 2);
    const monster = world.actors[index] as Actor;
    monster.dealt = [
      [a.id, 1],
      [b.id, 1],
    ];
    monster.hp -= 2;
    const copy = restore(snapshot(world), null, world.programs, world.kinds);
    expect(copy.actors[index]?.dealt).toEqual(monster.dealt);
    expect(hashWorld(copy)).toBe(hashWorld(world));
    const resave = (dealt: unknown, at = index): string => {
      const data = JSON.parse(snapshot(world));
      (data.state.actors[at] as Record<string, unknown>).dealt = dealt;
      try {
        data.hash = hashWorld({
          ...data.state,
          atlas: world.atlas,
          programs: world.programs,
          kinds: world.kinds,
        });
      } catch {
        // Not a list at all cannot be hashed; it is refused before the hash is read.
      }
      return JSON.stringify(data);
    };
    const reload = (text: string) => () => restore(text, null, world.programs, world.kinds);
    expect(reload(resave(monster.dealt))).not.toThrow();
    const citizenAt = world.actors.indexOf(a);
    for (const [why, text] of [
      [
        "out of id order",
        resave([
          [b.id, 1],
          [a.id, 1],
        ]),
      ],
      [
        "one id twice",
        resave([
          [a.id, 1],
          [a.id, 1],
        ]),
      ],
      ["no damage", resave([[a.id, 0]])],
      ["a monster's id", resave([[monster.id, 1]])],
      ["an id never given", resave([[world.nextActorId, 1]])],
      ["not a pair", resave([[a.id, 1, 2]])],
      ["a number as text", resave([[a.id, "1"]])],
      ["not a list", resave({})],
      ["on a citizen", resave([[b.id, 1]], citizenAt)],
    ] as const)
      expect(reload(text), why).toThrow(/damaged/);
  });

  it("refuses a laid monster outside its pocket, a pack that is not on the plate, and a plate in transit", () => {
    const world = crewCity({ seed: 9, city: 1, size: "large", level: 8, tiers: CROWDS[1][15] });
    runTo(world, RAMP_DOWN + 10);
    const resave = (change: (data: Record<string, unknown>) => void): string => {
      const data = JSON.parse(snapshot(world));
      change(data.state);
      data.hash = hashWorld({
        ...data.state,
        atlas: world.atlas,
        programs: world.programs,
        kinds: world.kinds,
      });
      return JSON.stringify(data);
    };
    const reload = (text: string) => () => restore(text, null, world.programs, world.kinds);
    expect(reload(resave(() => {}))).not.toThrow();
    const index = world.actors.findIndex((a) => a.pack > 0);
    const yard = landingOf(world).districtAt.indexOf(0);
    const there = pointOf(landingOf(world), yard);
    expect(
      reload(
        resave((s) => {
          const a = (s.actors as Record<string, unknown>[])[index] as Record<string, unknown>;
          Object.assign(a, { x: there.x, y: there.y, fromX: there.x, fromY: there.y, path: [] });
        }),
      ),
    ).toThrow(/damaged/);
    expect(
      reload(
        resave((s) => {
          ((s.actors as Record<string, unknown>[])[index] as Record<string, unknown>).pack =
            999_999;
        }),
      ),
    ).toThrow(/damaged/);
    expect(reload(resave((s) => Object.assign(s, { plate: null })))).toThrow(/damaged/);
  });

  it("refuses posts, levels, ranks, clocks and names no world could hold", () => {
    const make = (): World =>
      crewCity({ seed: 9, city: 1, size: "large", level: 8, tiers: CROWDS[1][15] });
    const world = make();
    runTo(world, RAMP_DOWN + 10);
    const inTransit = make();
    runTo(inTransit, LEGS_PLANT - 10);
    type State = Record<string, unknown>;
    type Rec = Record<string, unknown>;
    const resave = (from: World, change: (s: State) => void): string => {
      const data = JSON.parse(snapshot(from));
      change(data.state);
      data.hash = hashWorld({
        ...data.state,
        atlas: from.atlas,
        programs: from.programs,
        kinds: from.kinds,
      });
      return JSON.stringify(data);
    };
    const accepted = (from: World, text: string): boolean => {
      try {
        restore(text, null, from.programs, from.kinds);
        return true;
      } catch {
        return false;
      }
    };
    const plate = world.plate as NonNullable<World["plate"]>;
    const packs = (s: State): Rec[] => (s.plate as Rec).packs as Rec[];
    const dens = (s: State): Rec[] => (s.plate as Rec).dens as Rec[];
    const actors = (s: State): Rec[] => s.actors as Rec[];
    // A pack standing on a post, and a second in the same pocket.
    const onPost = plate.packs.findIndex(
      (p) => p.kind !== ELITE && PACK_KINDS[p.kind] !== "guard" && p.den === -1,
    );
    const first = plate.packs[onPost] as PackState;
    const second = plate.packs.findIndex(
      (p, i) => i !== onPost && p.pocket === first.pocket && p.kind !== ELITE,
    );
    expect(second).toBeGreaterThan(-1);
    const swarm = plate.packs.find((p) => PACK_KINDS[p.kind] === "swarm") as PackState;
    const leaderAt = world.actors.findIndex((a) => a.id === swarm.leader);
    const monster = world.actors.find((a) => a.pack > 0) as Actor;
    const full = plate.dens.findIndex((d) => d.queue.length > 0);
    expect(full).toBeGreaterThan(-1);
    // Each change sets fields on the record `pick` finds in the saved state.
    const set =
      (pick: (s: State) => Rec, fields: Rec) =>
      (s: State): void => {
        Object.assign(pick(s), fields);
      };
    const pack = (s: State): Rec => packs(s)[onPost] as Rec;
    const den = (s: State): Rec => dens(s)[full] as Rec;
    const forged: [string, World, (s: State) => void][] = [
      ["a post moved a tile", world, set(pack, { x: first.x + 1 })],
      ["a post at (0, 0)", world, set(pack, { x: 0, y: 0 })],
      [
        "two packs on one post",
        world,
        set((s) => packs(s)[second] as Rec, { x: first.x, y: first.y, pocket: first.pocket }),
      ],
      [
        "a monster at level 99 in a pack of another level",
        world,
        set((s) => actors(s).find((a) => a.pack === monster.pack) as Rec, { level: 99 }),
      ],
      ["a swarm led by a brute", world, set((s) => actors(s)[leaderAt] as Rec, { kind: "brute" })],
      ["a den with packs inside and no clock", world, set(den, { every: 0 })],
      ["a den with a turn every tick", world, set(den, { every: 1 })],
      ["a den's next turn at 0", world, set(den, { next: 0 })],
      ["a den's last pack out in the future", world, set(den, { last: world.tick + 100 })],
      // Its clock has had (next - legs-plant) / every - 1 turns by the snapshot.
      [
        "a den owing a turn more than its clock has had",
        world,
        set(den, { owed: clockTurns(plate.dens[full]) + 1 }),
      ],
      [
        "a den owing more than it holds",
        world,
        set(den, { owed: (plate.dens[full]?.queue.length ?? 0) + 1 }),
      ],
      ["a den owing less than nothing", world, set(den, { owed: -1 })],
      ["a den owing half a turn", world, set(den, { owed: 0.5 })],
      ["a den with no count of what it owes", world, set(den, { owed: undefined })],
      [
        "a pack in a den 40 levels from it",
        world,
        set((s) => (den(s).queue as Rec[])[0] as Rec, {
          level: (plate.dens[full]?.level ?? 0) + 40,
        }),
      ],
      ["a pack's leader 0", world, set(pack, { leader: 0 })],
      ["a landing's kills below 0", world, set((s) => s.plate as Rec, { kills: -1 })],
      ["a landing's kills not counted", world, set((s) => s.plate as Rec, { kills: undefined })],
      [
        "more kills than ids given",
        world,
        set((s) => s.plate as Rec, { kills: world.nextActorId }),
      ],
      ["a pack going for a monster", world, set(pack, { target: monster.id })],
      ["a pack struck by a monster", world, set(pack, { struck: [monster.id] })],
      [
        "the crew's landing fields in transit",
        inTransit,
        set((s) => (s.cycle as Rec).landing as Rec, { far: 20, extraDens: 1, extraCaches: 1 }),
      ],
    ];
    const unchanged = (): void => {};
    expect(accepted(world, resave(world, unchanged))).toBe(true);
    expect(accepted(inTransit, resave(inTransit, unchanged))).toBe(true);
    // A den may owe every turn its clock has had, if it holds that many; one
    // more is past the clock, and not past what it holds.
    const owing = plate.dens[full] as NonNullable<World["plate"]>["dens"][number];
    expect(clockTurns(owing) + 1).toBeLessThanOrEqual(owing.queue.length);
    expect(accepted(world, resave(world, set(den, { owed: clockTurns(owing) })))).toBe(true);
    expect(
      forged.filter(([, from, change]) => accepted(from, resave(from, change))).map(([n]) => n),
    ).toEqual([]);
  });
});

/**
 * `pocketWay` as it was before it was made fast (#645): a breadth-first
 * search over points, asking the world's own tests of each tile.
 */
function plainWay(
  world: World,
  actor: Actor,
  pack: PackState,
  goal: (x: number, y: number) => boolean,
): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  const from = new Map<number, number>([[start, -1]]);
  const queue: Point[] = [{ x: actor.x, y: actor.y }];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as Point;
    if (head > 0 && goal(here.x, here.y)) {
      const path: Point[] = [];
      for (let t = tileAt(atlas, here.x, here.y); t !== start; t = from.get(t) as number)
        path.push({
          x: (t % atlas.width) + atlas.left,
          y: Math.floor(t / atlas.width) + atlas.top,
        });
      return path.reverse();
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = here.x + dx;
      const y = here.y + dy;
      if (!linked(atlas, here.x, here.y, x, y)) continue;
      const t = tileAt(atlas, x, y);
      if (from.has(t) || !inPocket(world, pack.pocket, x, y)) continue;
      if (blockerAt(world, x, y, actor) || tooClose(world, actor, x, y)) continue;
      from.set(t, tileAt(atlas, here.x, here.y));
      queue.push({ x, y });
    }
  }
  return [];
}

describe("a pack's search over its pocket (#645)", () => {
  it("finds the walk a plain search finds, packmate after packmate, and after someone steps aside", () => {
    const world = crewCity({ seed: 1, city: 2, size: "medium", level: 23, tiers: CROWDS[2][15] });
    runTo(world, LEGS_PLANT);
    let compared = 0;
    let wrong = "";
    /** Searches after a packmate's that found no way, with nobody moved since; and after a move. */
    let afterMiss = 0;
    let afterMissFound = 0;
    let afterMove = 0;
    let moves = 0;
    while (world.tick < LEGS_PLANT + 900) {
      step(world);
      if (world.tick % 2 !== 0) continue;
      holdGrid(world);
      try {
        for (const pack of (world.plate as NonNullable<World["plate"]>).packs) {
          const target = world.actors.find((a) => a.id === pack.target);
          if (!target || !pocketsAt(world, target.x, target.y).includes(pack.pocket)) continue;
          const { closes } = closesOn(world, target);
          let missed = false;
          let moved = false;
          const members = membersOf(world, pack).filter((m) => m.hp > 0);
          for (const m of members) {
            const plain = plainWay(world, m, pack, closes);
            const way = pocketWay(world, m, pack, closes, undefined, target);
            compared++;
            if (missed && !moved) {
              afterMiss++;
              if (plain.length > 0) afterMissFound++;
            }
            if (moved) afterMove++;
            if (!wrong && JSON.stringify(way) !== JSON.stringify(plain))
              wrong = `tick ${world.tick}, pack ${pack.id}, monster ${m.id}: ${JSON.stringify(way)} for ${JSON.stringify(plain)}`;
            missed = plain.length === 0;
            moved = false;
            // After every other miss someone who may stand in the next one's way steps aside,
            // onto an empty tile: the pack's last monster, or the citizen nearest the one
            // that missed. Moving the one that missed would open no way: every tile beside
            // its own was searched.
            if (missed && compared % 2 === 0) {
              const last = members.at(-1) as Actor;
              const steps = (c: Actor): number => Math.abs(c.x - m.x) + Math.abs(c.y - m.y);
              const citizen = world.actors
                .filter((a) => a.kind === ADVENTURER && a !== target && a.hp > 0)
                .sort((p, q) => steps(p) - steps(q) || p.id - q.id)[0];
              const who = compared % 4 === 0 && last !== m ? last : citizen;
              for (const [dx, dy] of NEIGHBOURS) {
                if (!who) break;
                const x = who.x + dx;
                const y = who.y + dy;
                if (!linked(world.atlas, who.x, who.y, x, y) || tooClose(world, who, x, y))
                  continue;
                if (who.pack !== 0 && !inPocket(world, pack.pocket, x, y)) continue;
                if (world.actors.some((a) => a.x === x && a.y === y)) continue;
                putAt(world, who, x, y);
                moved = true;
                moves++;
                break;
              }
            }
          }
        }
      } finally {
        releaseGrid(world);
      }
    }
    expect(wrong).toBe("");
    // 12,281 searches compared: 2,696 after a packmate's miss (99 of which find a way), and
    // 2,247 after 3,023 steps aside.
    expect(compared).toBeGreaterThan(1000);
    expect(afterMiss).toBeGreaterThan(100);
    expect(afterMissFound).toBeGreaterThan(0);
    expect(moves).toBeGreaterThan(20);
    expect(afterMove).toBeGreaterThan(20);
  });
});
