// The shield and the siege (docs/slice.md, section 1, and section 11 row 31).
import { describe, expect, it } from "vitest";
import { attackAt } from "./brain.ts";
import { type Cycle, LIFT_TICKS, MARCH, siegeAt } from "./cycle.ts";
import { putAt } from "./grid.ts";
import { liftEta, wayHome, wayTicks } from "./orders.ts";
import type { PackState } from "./packs.ts";
import { landingOf } from "./packs.ts";
import { rampFoot } from "./ramp.ts";
import { createRng, nextInt } from "./rng.ts";
import {
  arcLoss,
  arcWeights,
  drawOrder,
  forwardBreak,
  fullShield,
  groundOf,
  inBubble,
  isSiegePack,
  MILLI,
  paySiege,
  poolLoss,
  postsOf,
  roomOf,
  type Shield,
  shareWeight,
  shieldPoints,
  shieldPosts,
  siegePays,
  siegePeriod,
  siegeTarget,
  siegeWeight,
  slams,
  swarmFodder,
  swarmLevel,
  swarmWeight,
} from "./siege.ts";
import { CROWDS, crewCity, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  addMonster,
  armsOf,
  hashWorld,
  restore,
  snapshot,
  step,
  type World,
  type WorldEvent,
} from "./world.ts";

const LONG = process.env.IDLIN_LONG === "1";
const PROGRAMS = shippedPrograms();

const cycleOf = (world: World): Cycle => world.cycle as Cycle;
const shieldOf = (world: World): Shield => world.shield as Shield;

function runTo(world: World, tick: number, events: WorldEvent[] = []): WorldEvent[] {
  while (world.tick < tick) events.push(...step(world));
  return events;
}

/**
 * A second city's level-23 landing with nobody aboard, run to its march,
 * where the siege is then set to count `count` citizens: a siege nobody
 * fights.
 */
function emptySiege(seed: number, count = 15, level = 0): World {
  const world = crewCity({ seed, city: 2, size: "medium", level: 23, tiers: [] });
  const cycle = cycleOf(world);
  runTo(world, cycle.start + MARCH);
  const shield = shieldOf(world);
  if (level > 0) {
    const full = fullShield(level);
    world.shield = { ...full, order: drawOrder(cycle, full.cond.length).order, owed: shield.owed };
  }
  shieldOf(world).count = count;
  return world;
}

/** Each post's swarms sent so far, with nothing killed: those waiting and those at a station of its arc. */
function sentByPost(world: World): number[] {
  const shield = shieldOf(world);
  const on = landingOf(world);
  if (!on || !world.plate) throw new Error("expected a landing");
  const posts = postsOf(on.landing, shield.cond.length);
  const sent = new Array<number>(shield.cond.length).fill(0);
  for (const w of shield.waiting) sent[w.post] = (sent[w.post] as number) + 1;
  for (const pack of world.plate.packs) {
    if (!isSiegePack(pack)) continue;
    const s = on.landing.stations.findIndex(
      (st) => st.x - on.ox === pack.x && st.y - on.oy === pack.y,
    );
    const p = posts.arcOf[s] as number;
    sent[p] = (sent[p] as number) + 1;
  }
  return sent;
}

describe("the siege's numbers", () => {
  it("weighs a level-23 share at 135.75 and 15 awake at 2,036.25", () => {
    expect(shareWeight(23)).toBe(13_575);
    expect(siegeWeight(15, 23)).toBe(203_625);
  });

  it("owes 150 awake their W over 6,150 ticks and 15 over 4,800", () => {
    expect(siegePeriod(15)).toBe(4800);
    expect(siegePeriod(150)).toBe(6150);
    expect(siegePeriod(1)).toBe(4800);
  });

  it("sends swarms of 10 fodder and one more each 300 ticks, a level over their place each 60, to 99", () => {
    expect([0, 299, 300, 2399].map(swarmFodder)).toEqual([10, 10, 11, 17]);
    expect(swarmWeight(10)).toBe(13);
    expect(swarmLevel(23, 0, 0)).toBe(23);
    expect(swarmLevel(23, 5, 0)).toBe(28);
    expect(swarmLevel(23, 9, 59)).toBe(33);
    expect(swarmLevel(23, 19, 60)).toBe(34);
    expect(swarmLevel(89, 0, 600)).toBe(99);
    expect(swarmLevel(89, 0, 6000)).toBe(99);
  });

  it("gives a station room for one swarm at 15 awake and ten at 150", () => {
    expect(roomOf(15)).toBe(1);
    expect(roomOf(16)).toBe(2);
    expect(roomOf(150)).toBe(10);
  });

  it("takes three times from the pool on a dark post's arc, and a lit post's condition loses what its arc takes", () => {
    const W = siegeWeight(15, 23);
    for (const w of [13, 14, 27, 90]) {
      const lit = poolLoss([w], () => false, W);
      const dark = poolLoss([w], () => true, W);
      expect(dark).toBe(poolLoss([3 * w], () => false, W));
      expect(dark).toBeGreaterThanOrEqual(3 * lit);
      expect(dark).toBeLessThanOrEqual(3 * lit + 2);
      expect(arcLoss(w, false, W)).toBe(lit);
    }
  });

  it("raises the pool, the posts and their condition by the shield's level", () => {
    expect(shieldPoints(0)).toBe(450);
    expect(shieldPoints(10)).toBe(1350);
    expect(shieldPosts(0)).toBe(10);
    expect(shieldPosts(10)).toBe(30);
    expect(fullShield(10).cond).toEqual(new Array(30).fill(30 * MILLI));
  });
});

describe("the forward run", () => {
  // The tick into the siege the shield breaks with nothing killed at 15
  // awake on a level-23 landing, from the posts' order and first part owed
  // `plate.ts --siege` draws for seeds 1 to 5. plate.ts slams on the tick a
  // swarm is sent, after the fight; in the world the fight is the actors'
  // part of a tick, after the shield's, so the slam is the next tick's first
  // act and the break comes a tick after plate.ts's count.
  const lasts = (level: number): number[] =>
    [1, 2, 3, 4, 5].map((seed) => {
      const full = fullShield(level);
      const rng = createRng((seed * 613 + level * 31 + 15) | 0);
      const order = full.cond.map((_, p) => p);
      for (let i = order.length - 1; i > 0; i--) {
        const j = nextInt(rng, i + 1);
        [order[i], order[j]] = [order[j] as number, order[i] as number];
      }
      const first = nextInt(rng, 1300);
      return forwardBreak(
        { ...full, owed: first, rest: 0, sent: 0, onArc: new Array(full.cond.length).fill(0) },
        order,
        15,
        23,
        0,
      );
    });

  it("breaks a new shield of 450 a tick after plate.ts's 399 to 408", () => {
    expect(lasts(0)).toEqual([404, 405, 401, 409, 400]);
  });

  it("breaks one of 1,350 within two ticks after plate.ts's 684 to 698", () => {
    const got = lasts(10);
    expect(Math.min(...got)).toBe(686);
    expect(Math.max(...got)).toBe(700);
  });

  it("draws the posts' order and the first part owed from the landing's seed alone", () => {
    const a = drawOrder({ landing: { seed: 41 } } as Cycle, 10);
    expect(drawOrder({ landing: { seed: 41 } } as Cycle, 10)).toEqual(a);
    expect([...a.order].sort((p, q) => p - q)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(a.first).toBeLessThan(1300);
  });
});

describe("a siege nobody fights", () => {
  it("is owed 2,544.67 over its first 2,400 ticks on top of the part drawn from the seed", () => {
    const world = emptySiege(3);
    // Held, so the shield stands as long as the count needs.
    cycleOf(world).held = true;
    const shield = shieldOf(world);
    const siege = siegeAt(cycleOf(world));
    runTo(world, siege - 1);
    const first = shield.owed;
    let sent = 0;
    while (world.tick < siege + 2399) {
      const before = shield.sent;
      step(world);
      const t = world.tick - siege;
      sent += (shield.sent - before) * swarmWeight(swarmFodder(t)) * 100;
    }
    // W × (2,400 × 800 + 2,399 × 1,200) / 3,840,000, in hundredths, rounded down.
    expect(Math.floor((203_625 * (2400 * 800 + 2399 * 1200)) / 3_840_000)).toBe(254_467);
    expect(sent + shield.owed - first).toBe(254_467);
  });

  it("breaks on the tick the pool is 0 and no other, darkens posts for good, sends to every post in turn, and lift_eta reads the real lift-off", () => {
    const seeds = LONG ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2];
    for (const seed of seeds) {
      const world = emptySiege(seed);
      const cycle = cycleOf(world);
      const shield = shieldOf(world);
      const siege = siegeAt(cycle);
      const readings: [number, number][] = [];
      const darkened: number[] = new Array(shield.cond.length).fill(0);
      let saved: string | null = null;
      while (cycle.broke === 0 && world.tick < siege + 4000) {
        readings.push([world.tick, liftEta(world)]);
        const pool = shield.pool;
        const events = step(world);
        if (cycle.broke > 0) {
          expect(cycle.broke).toBe(world.tick);
          expect(pool).toBeGreaterThan(0);
          expect(shield.pool).toBe(0);
          expect(shield.dark.some((d) => d === 0)).toBe(true);
        } else if (world.tick >= siege) expect(shield.pool).toBeGreaterThan(0);
        for (const e of events) if (e.type === "dark") darkened[e.post] = e.tick;
        shield.dark.forEach((d, p) => {
          if (d > 0) expect([p, d]).toEqual([p, darkened[p]]);
          else expect([p, darkened[p]]).toEqual([p, 0]);
        });
        const sent = sentByPost(world);
        expect(Math.max(...sent) - Math.min(...sent)).toBeLessThanOrEqual(1);
        // No monster stands in the bubble.
        for (const a of world.actors)
          if (a.kind !== ADVENTURER) expect(inBubble(world, a.x, a.y)).toBe(false);
        if (world.tick === siege + 150) saved = snapshot(world);
      }
      expect(cycle.broke).toBeGreaterThan(siege + 300);
      // With nobody fighting, the reading is the lift-off exactly.
      for (const [tick, eta] of readings)
        expect([tick, tick + eta]).toEqual([tick, cycle.broke + LIFT_TICKS]);
      // A snapshot taken mid-siege and resumed breaks on the same tick with the same posts dark.
      const resumed = restore(saved as string, null, PROGRAMS, {});
      runTo(resumed, world.tick);
      expect(cycleOf(resumed).broke).toBe(cycle.broke);
      expect(shieldOf(resumed).dark).toEqual(shield.dark);
      expect(hashWorld(resumed)).toBe(hashWorld(world));
    }
  });

  it("loses nothing when every swarm is killed the tick it is sent", () => {
    const world = emptySiege(5);
    const shield = shieldOf(world);
    const siege = siegeAt(cycleOf(world));
    const full = shield.pool;
    const until = siege + (LONG ? 20_000 : 2_000);
    while (world.tick < until) {
      step(world);
      for (const a of world.actors) if (a.siege) a.hp = 0;
    }
    expect(cycleOf(world).broke).toBe(0);
    expect(shield.pool).toBe(full);
    expect(shield.dark.every((d) => d === 0)).toBe(true);
    expect(shield.sent).toBeGreaterThan(100);
  });
});

describe("swarms at the wall", () => {
  const pack = (target: number): PackState =>
    ({ id: 1, x: 10, y: 10, target, pocket: -1 }) as unknown as PackState;
  const at = (x: number, y: number): Actor => ({ x, y }) as Actor;

  it("slams with nobody to go for and all of it back by its station", () => {
    expect(slams(pack(0), [at(10, 10), at(14, 6)])).toBe(true);
    expect(slams(pack(7), [at(10, 10)])).toBe(false);
    expect(slams(pack(0), [at(10, 10), at(15, 10)])).toBe(false);
  });

  it("waiting in the black, slams on its arc", () => {
    const world = emptySiege(2);
    const siege = siegeAt(cycleOf(world));
    const shield = shieldOf(world);
    // Room for one swarm a station at 15: once the arcs fill, swarms wait in the black.
    while (shield.waiting.length === 0 && world.tick < siege + 400) step(world);
    const on = landingOf(world);
    if (!on || !world.plate) throw new Error("expected a landing");
    expect(shield.waiting.length).toBeGreaterThan(0);
    const posts = postsOf(on.landing, shield.cond.length);
    const slamming = arcWeights(world, world.plate, shield, posts, true);
    for (const w of shield.waiting)
      expect(slamming[w.post]).toBeGreaterThanOrEqual(swarmWeight(w.fodder));
  });
});

describe("the bubble", () => {
  it("lets no blow cross its edge either way while it holds", () => {
    const world = emptySiege(4);
    runTo(world, siegeAt(cycleOf(world)) + 5);
    const on = landingOf(world);
    if (!on) throw new Error("expected a landing");
    const { foot } = groundOf(on.landing);
    const W = on.landing.width;
    // A foot tile with open ground outside beside it.
    let inside = { x: 0, y: 0 };
    let outside = { x: 0, y: 0 };
    for (const t of foot) {
      const x = (t % W) - on.ox;
      const y = Math.floor(t / W) - on.oy;
      const out = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]
        .map(([dx, dy]) => ({ x: x + (dx as number), y: y + (dy as number) }))
        .find(
          (p) =>
            !inBubble(world, p.x, p.y) && world.actors.every((a) => a.x !== p.x || a.y !== p.y),
        );
      if (out && world.actors.every((a) => a.x !== x || a.y !== y)) {
        inside = { x, y };
        outside = out;
        break;
      }
    }
    step(world, [{ type: "join", name: "inner", account: "1", role: "viewer" }]);
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    addMonster(world, "pack", 1, 0, outside.x, outside.y);
    const monster = world.actors[world.actors.length - 1] as Actor;
    putAt(world, citizen, inside.x, inside.y);
    const hp = [citizen.hp, monster.hp];
    for (let i = 0; i < 30; i++) {
      citizen.wait = 1;
      monster.wait = 1;
      citizen.path = [];
      monster.path = [];
      const events: WorldEvent[] = [];
      if (citizen.windup === 0 && citizen.recover === 0)
        attackAt(world, citizen, monster.x, monster.y, events);
      if (monster.windup === 0 && monster.recover === 0)
        attackAt(world, monster, citizen.x, citizen.y, events);
      step(world);
    }
    expect([citizen.hp, monster.hp]).toEqual(hp);
    // Both outside, the same blows land.
    putAt(world, citizen, outside.x + (outside.x - inside.x), outside.y + (outside.y - inside.y));
    let landed = false;
    for (let i = 0; i < 30 && !landed; i++) {
      citizen.wait = 1;
      citizen.path = [];
      if (citizen.windup === 0 && citizen.recover === 0)
        attackAt(world, citizen, monster.x, monster.y, []);
      step(world);
      landed = monster.hp < (hp[1] as number);
    }
    expect(landed).toBe(true);
  });
});

describe("the siege's pay", () => {
  it("pays a citizen up to its share's weight a landing and no further", () => {
    const world = emptySiege(6);
    step(world, [{ type: "join", name: "payee", account: "1", role: "viewer" }]);
    const citizen = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    const cap = shareWeight(armsOf(citizen));
    const fodder = { kind: "fodder" } as Actor;
    let kills = 0;
    while (siegePays(world, citizen)) {
      paySiege(world, citizen, fodder);
      kills++;
    }
    expect(kills).toBe(Math.ceil(cap / 100));
    expect(siegePays(world, citizen)).toBe(false);
  });
});

describe("a crowd at the wall", () => {
  const seeds = LONG ? [1, 2, 3, 4, 5] : [1];
  for (const seed of seeds) {
    it(`holds its side, goes aboard before the break, and lift_eta never reads past the lift-off (seed ${seed})`, () => {
      const world = crewCity({
        seed,
        city: 2,
        size: "medium",
        level: CROWDS[2].level,
        tiers: CROWDS[2][15],
      });
      const cycle = cycleOf(world);
      runTo(world, cycle.start + MARCH + 1);
      const shield = shieldOf(world);
      expect(shield.count).toBe(15);
      const order = shield.order.slice();
      // 40 who join after the march change neither the count nor a station's room.
      step(
        world,
        Array.from({ length: 40 }, (_, i) => ({
          type: "join" as const,
          name: `late${i}`,
          account: String(9000 + i),
          role: "viewer" as const,
        })),
      );
      expect(shield.count).toBe(15);
      expect(shield.order).toEqual(order);
      const siege = siegeAt(cycle);
      runTo(world, siege + 1);
      const foot = rampFoot(world);
      if (!foot) throw new Error("expected a ramp");
      const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
      for (const c of citizens.slice(0, 5))
        expect(wayHome(world, c)).toBe(wayTicks(world, c, foot));
      const readings: [number, number][] = [];
      let atWall = 0;
      let outside: string[] = [];
      while (cycle.broke === 0 && world.tick < siege + 6000) {
        readings.push([world.tick, liftEta(world)]);
        outside = world.actors
          .filter((a) => a.kind === ADVENTURER && !aboard(world.atlas, a.x, a.y))
          .map((a) => a.name);
        const pool = shield.pool;
        step(world);
        if (cycle.broke > 0) {
          expect(pool).toBeGreaterThan(0);
          expect(shield.pool).toBe(0);
        }
        for (const c of citizens) if (siegeTarget(world, c) && !inBubble(world, c.x, c.y)) atWall++;
      }
      expect(cycle.broke).toBeGreaterThan(0);
      for (const [tick, eta] of readings)
        expect(tick + eta).toBeLessThanOrEqual(cycle.broke + LIFT_TICKS);
      // Citizens fought at the wall, and every present citizen on untouched
      // settings was aboard on the tick before the break.
      expect(atWall).toBeGreaterThan(0);
      expect(outside).toEqual([]);
    });
  }
});

describe("the posts", () => {
  it("are spread evenly round the foot, the ramp's way out midway between the last and the first", () => {
    const world = emptySiege(7);
    const on = landingOf(world);
    if (!on) throw new Error("expected a landing");
    const { foot } = groundOf(on.landing);
    const posts = postsOf(on.landing, 10);
    expect(posts.places[0]).toBe(Math.floor(foot.length / 20));
    expect(posts.places[9]).toBe(Math.floor((19 * foot.length) / 20));
    // Every station is on some post's arc.
    expect(posts.stations.flat().length).toBe(on.landing.stations.length);
  });
});
