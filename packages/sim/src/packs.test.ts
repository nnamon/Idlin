// The monsters on a landing once laid (docs/slice.md, section 1; piece 5 of
// section 11): dens' clocks and the post a pack let out takes, nothing coming
// out of the ground, keeping to the pocket, leaving a strong citizen alone,
// `pack_*` and `den_*`, outrunning, what the plate letters, and saving.
import { describe, expect, it } from "vitest";
import { linked, terrainOf } from "./atlas.ts";
import { LEGS_PLANT, liftAt, MARCH, RAMP_DOWN, SIGHTING } from "./cycle.ts";
import { deckMap, landingFor } from "./deck.ts";
import { FULL } from "./hit.ts";
import type { Landing } from "./landing.ts";
import { DEN_GATE, monstersOf, PACK_KINDS, plateGround, walkFrom } from "./laying.ts";
import { ABOARD, NEIGHBOURS, type Point, placeConstants } from "./map.ts";
import {
  capOf,
  ELITE,
  inPocket,
  MOUTH_STEPS,
  monstersOnPlate,
  NO_PACK,
  type PackState,
  plateLetters,
  roomOfWorld,
} from "./packs.ts";
import { killXp, splitByDamage, XP_TABLE } from "./skills.ts";
import { compileBots } from "./tactics.ts";
import { CROWDS, crewCity } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  armsOf,
  hashWorld,
  laidKind,
  mending,
  restore,
  STEP_TICKS,
  snapshot,
  step,
  strike,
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
/** Puts a citizen down on (x, y), standing, with `program`. */
function place(actor: Actor, at: Point, program: string): void {
  Object.assign(actor, { x: at.x, y: at.y, fromX: at.x, fromY: at.y, path: [], program, wait: 0 });
  Object.assign(actor, { moveTicksLeft: 0, rule: -1, memory: actor.memory.map(() => 0) });
}

describe("a landing of 150 awake, from legs-plant to the march", () => {
  // The first city's medium landing: its dens fill, its room is small, and the plate meets its cap.
  const world = crewCity({ seed: 5, city: 1, size: "medium", level: 8, tiers: CROWDS[1][150] });
  const turns: WorldEvent[] = [];
  const problems: string[] = [];
  let laid: WorldEvent | undefined;
  let everyAtPlant: number[] = [];
  let insideAtPlant: number[] = [];
  let firstTwo: number[] = [];
  let highest = 0;
  const seen = new Set<number>();
  // Run once; each test reads what it needs from the record.
  const record = (): void => {
    for (const e of runTo(world, LEGS_PLANT)) if (e.type === "laid") laid = e;
    const plate = world.plate;
    if (!plate) throw new Error("a plate at legs-plant");
    const lettered = landingFor(1, (world.cycle as NonNullable<World["cycle"]>).landing);
    everyAtPlant = plate.dens.map((d) => d.every);
    insideAtPlant = plate.dens.map((d) => d.queue.length);
    firstTwo = plate.dens.map(
      (_, n) => plate.packs.filter((p) => p.den === n && p.kind !== ELITE).length,
    );
    for (const a of world.actors) seen.add(a.id);
    const last = plate.dens.map(() => LEGS_PLANT);
    const ground = plateGround(lettered);
    while (world.tick < MARCH) {
      // The world as the tick will find it: the packs that still have monsters, and the citizens out.
      const before = monstersOnPlate(world);
      const alive = new Set(world.actors.filter((a) => a.pack > 0).map((a) => a.pack));
      const held = plate.packs
        .filter((p) => alive.has(p.id) && p.kind !== ELITE && PACK_KINDS[p.kind] !== "guard")
        .map((p) => tileOf(lettered, p));
      const out = citizensOf(world)
        .filter((c) => !mending(c) && !ABOARD.has(terrainOf(world.atlas, c.x, c.y) as never))
        .map((c) => tileOf(lettered, c))
        .filter((t) => ground.open[t]);
      const known = new Set(plate.packs.map((p) => p.id));
      // Where the citizens stand as the dens take their turns, before anyone steps.
      const stood = citizensOf(world).map((c) => ({ x: c.x, y: c.y }));
      const events = step(world);
      const dens = events.filter((e) => e.type === "den");
      turns.push(...dens);
      // Turns on one tick go in order of the longest since a pack came out, then den number.
      const order = dens.map((e) => (e.type === "den" ? e.den : -1));
      const sorted = [...order].sort((p, q) => (last[p] as number) - (last[q] as number) || p - q);
      if (order.join() !== sorted.join()) problems.push(`tick ${world.tick}: turns ${order}`);
      if (dens[0]?.type === "den" && dens[0].monsters !== before)
        problems.push(`tick ${world.tick}: counted ${dens[0].monsters}, held ${before}`);
      const made = plate.packs.filter((p) => !known.has(p.id));
      const outs = dens.filter((e) => e.type === "den" && e.out);
      if (made.length !== outs.length)
        problems.push(`tick ${world.tick}: ${made.length} new packs`);
      const walk =
        out.length === 0
          ? ground.walk
          : walkFrom(lettered.width, lettered.height, ground.open, out);
      outs.forEach((e, k) => {
        if (e.type !== "den") return;
        last[e.den] = world.tick;
        const pack = made[k];
        if (!pack || pack.den !== e.den) {
          problems.push(`tick ${world.tick}: den ${e.den} let out no pack of its own`);
          return;
        }
        // The free post of its pocket with the longest walk to the nearest citizen out, then the lower tile.
        const den = lettered.dens[e.den] as Landing["dens"][number];
        const free = plateGround(lettered)
          .posts.filter((t) => lettered.districtAt[t] === den.district && !held.includes(t))
          .sort((p, q) => (walk[q] as number) - (walk[p] as number) || p - q);
        if (free[0] !== tileOf(lettered, pack))
          problems.push(
            `tick ${world.tick}: den ${e.den} to ${tileOf(lettered, pack)}, not ${free[0]}`,
          );
        held.push(tileOf(lettered, pack));
        // Its monsters came out by the den's mouth, MOUTH_STEPS from it by
        // the walk over its pocket, or round its post; in its pocket, and
        // never on or beside a citizen.
        const mouth = { x: den.x - lettered.city.x, y: den.y - lettered.city.y };
        const byMouth = walkOver(world, den.district, mouth, MOUTH_STEPS);
        for (const m of membersOf(world, pack)) {
          if (!inPocket(world, den.district, m.x, m.y))
            problems.push(`tick ${world.tick}: a monster out of den ${e.den} outside its pocket`);
          const roundPost = Math.max(Math.abs(m.x - pack.x), Math.abs(m.y - pack.y)) <= 1;
          if (!byMouth.has(`${m.x},${m.y}`) && !roundPost)
            problems.push(`tick ${world.tick}: a monster out of den ${e.den} away from its mouth`);
          if (stood.some((c) => Math.max(Math.abs(c.x - m.x), Math.abs(c.y - m.y)) <= 1))
            problems.push(`tick ${world.tick}: a monster out of den ${e.den} beside a citizen`);
        }
      });
      // No citizen and monster share a tile.
      const tiles = new Set(citizensOf(world).map((c) => `${c.x},${c.y}`));
      if (world.actors.some((a) => a.kind !== ADVENTURER && tiles.has(`${a.x},${a.y}`)))
        problems.push(`tick ${world.tick}: a citizen and a monster on one tile`);
      // The tick a den put a fodder on a citizen before it kept clear of them,
      // and the world's own snapshot was refused (5328 in the review of #455,
      // 5272 once #438 changed how citizens wander).
      if (world.tick === 5272 || world.tick === 5328) {
        try {
          restore(snapshot(world), null, world.programs, world.kinds);
        } catch (error) {
          problems.push(`tick ${world.tick}: its snapshot refused: ${error}`);
        }
      }
      // Nothing else appears: every new monster is one of the packs let out this tick.
      for (const a of world.actors) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        if (!made.some((p) => p.id === a.pack))
          problems.push(`tick ${world.tick}: ${a.kind} from nowhere`);
      }
      // Every laid monster stands in its pocket.
      for (const a of world.actors) {
        if (a.pack === 0) continue;
        const pack = plate.packs.find((p) => p.id === a.pack);
        if (!pack || !inPocket(world, pack.pocket, a.x, a.y))
          problems.push(`tick ${world.tick}: monster ${a.id} out of its pocket`);
      }
      highest = Math.max(highest, monstersOnPlate(world));
      plate.dens.forEach((d, n) => {
        if (d.every !== everyAtPlant[n]) problems.push(`den ${n}'s turn changed`);
      });
    }
  };
  record();

  it("stands no more than the room at legs-plant, and never holds more than the cap", () => {
    expect(laid?.type === "laid" && laid.monsters).toBeLessThanOrEqual(roomOfWorld(world));
    expect(highest).toBeLessThanOrEqual(capOf(world));
    expect(problems.filter((p) => p.includes("counted"))).toEqual([]);
  });

  it("a den lets its first two packs out at legs-plant, and the rest on its turns, the last by the sighting", () => {
    expect(insideAtPlant.some((n) => n > 0)).toBe(true);
    for (const n of firstTwo) expect(n).toBeLessThanOrEqual(2);
    insideAtPlant.forEach((inside, n) => {
      const every = everyAtPlant[n] as number;
      expect(every).toBe(inside === 0 ? 0 : Math.floor(3_000 / inside));
      if (inside > 0) expect(LEGS_PLANT + every * inside).toBeLessThanOrEqual(SIGHTING);
      // Each turn falls on the clock and no other tick: none on a kill.
      const ticks = turns.flatMap((e) => (e.type === "den" && e.den === n ? [e.tick] : []));
      ticks.forEach((t, k) => {
        expect(t).toBe(LEGS_PLANT + every * (k + 1));
      });
    });
    expect(problems.filter((p) => p.includes("changed"))).toEqual([]);
  });

  it("lets nothing out while the plate holds 50 over its room, and passes turns for want of a post", () => {
    const gate = roomOfWorld(world) + DEN_GATE;
    const byWhy = (why: string) => turns.filter((e) => e.type === "den" && e.why === why);
    for (const e of turns) {
      if (e.type !== "den") continue;
      if (e.out) expect(e.monsters).toBeLessThan(gate);
      if (e.why === "cap") expect(e.monsters).toBeGreaterThanOrEqual(gate);
    }
    expect(turns.filter((e) => e.type === "den" && e.out).length).toBeGreaterThan(0);
    expect(byWhy("cap").length + byWhy("post").length).toBeGreaterThan(0);
  });

  it("two dens with a turn on one tick go in turn", () => {
    const ticks = turns.map((e) => e.tick);
    expect(ticks.some((t, i) => ticks.indexOf(t) !== i)).toBe(true);
    expect(problems.filter((p) => p.includes("turns"))).toEqual([]);
  });

  it("a pack let out stands on the free post of its pocket whose walk to the nearest citizen is longest", () => {
    expect(problems.filter((p) => p.includes(" to ") || p.includes("no pack"))).toEqual([]);
  });

  it("no monster appears after legs-plant but out of a den, and no laid monster leaves its pocket", () => {
    expect(problems.filter((p) => p.includes("nowhere") || p.includes("pocket"))).toEqual([]);
    expect(problems).toEqual([]);
  });

  it("a den's pack comes out by its mouth or round its post, never on or beside a citizen, and the world saves", () => {
    expect(problems.filter((p) => p.includes("mouth") || p.includes("citizen"))).toEqual([]);
    expect(problems.filter((p) => p.includes("snapshot"))).toEqual([]);
    // At 150 awake citizens wait at the dens, and some turns pass for it.
    expect(turns.some((e) => e.type === "den" && e.why === "crowd")).toBe(true);
  });
});

/** The tiles of `pocket` `most` steps from `from` at most, by the walk over it, as "x,y". */
function walkOver(world: World, pocket: number, from: Point, most: number): Set<string> {
  const seen = new Set<string>([`${from.x},${from.y}`]);
  let ring: Point[] = [from];
  for (let k = 0; k < most; k++) {
    const next: Point[] = [];
    for (const p of ring)
      for (const [dx, dy] of NEIGHBOURS) {
        const q = { x: p.x + dx, y: p.y + dy };
        const name = `${q.x},${q.y}`;
        if (seen.has(name) || !linked(world.atlas, p.x, p.y, q.x, q.y)) continue;
        if (!inPocket(world, pocket, q.x, q.y)) continue;
        seen.add(name);
        next.push(q);
      }
    ring = next;
  }
  return seen;
}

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
  const lift = liftAt(world.cycle as NonNullable<World["cycle"]>);
  runTo(world, LEGS_PLANT);
  while (world.tick < lift - 1) {
    const hitters = new Set<number>();
    for (const e of step(world))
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

  it("no citizen stands on `strike` more than 24 ticks without landing a blow", () => {
    // A bare blow is 12 ticks, so 24 is two that miss. The longest run is 9.
    expect(hits).toBeGreaterThan(100);
    expect(longest, worst).toBeLessThanOrEqual(24);
  });
});

/** A crewed city on its landing with the ramp down, citizens of `tiers` aboard, and the test programs. */
function landed(tiers: [number, number][], seed = 3): World {
  const world = crewCity({
    seed,
    city: 2,
    size: "medium",
    level: 23,
    tiers,
    programs: TEST_PROGRAMS,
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
  for (const pack of (world.plate as NonNullable<World["plate"]>).packs) {
    if (!fits(pack) || pack.kind === ELITE || PACK_KINDS[pack.kind] === "guard") continue;
    // Only this pack in its pocket, so nothing else joins in.
    const others = (world.plate as NonNullable<World["plate"]>).packs.filter(
      (p) => p.pocket === pack.pocket && p !== pack,
    );
    if (lone && others.length > 0) continue;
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
    const total = Math.floor((killXp(3, pack.level) * 3) / 2);
    const parts = splitByDamage(total, monster.dealt);
    const gained = step(world).flatMap((e) =>
      e.type === "experience" && e.monster === monster.id ? [[e.actor, e.xp]] : [],
    );
    // The quarter is the veteran's alone: the young citizen's part is whole.
    expect(gained).toEqual(
      [
        [young.id, parts[0] as number],
        [veteran.id, Math.floor((parts[1] as number) / 4)],
      ].filter(([, xp]) => (xp as number) > 0),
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
});

describe("leaving a strong citizen alone", () => {
  it("a pack does not go for a citizen ten levels over it until that citizen strikes it", () => {
    const world = landed([[40, 1]]);
    const [citizen] = citizensOf(world) as [Actor];
    expect(armsOf(citizen)).toBe(40);
    // Beside a monster of a pack of 30 or under.
    const { pack } = packAndTile(world, (p) => p.level <= 30, 1);
    const monster = membersOf(world, pack)[0] as Actor;
    const beside = [
      { x: monster.x + 1, y: monster.y },
      { x: monster.x - 1, y: monster.y },
      { x: monster.x, y: monster.y + 1 },
      { x: monster.x, y: monster.y - 1 },
    ].find(
      (p) =>
        inPocket(world, pack.pocket, p.x, p.y) &&
        !world.actors.some((a) => a.x === p.x && a.y === p.y) &&
        terrainOf(world.atlas, p.x, p.y) !== undefined,
    ) as Point;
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
      [
        "a pack in a den 40 levels from it",
        world,
        set((s) => (den(s).queue as Rec[])[0] as Rec, {
          level: (plate.dens[full]?.level ?? 0) + 40,
        }),
      ],
      ["a pack's leader 0", world, set(pack, { leader: 0 })],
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
    expect(
      forged.filter(([, from, change]) => accepted(from, resave(from, change))).map(([n]) => n),
    ).toEqual([]);
  });
});
