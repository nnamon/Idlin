import { describe, expect, it } from "vitest";
import { linked, terrainOf } from "./atlas.ts";
import {
  breakAfter,
  breakAt,
  type Cycle,
  GUARD_LAST,
  hold,
  LIFT_TICKS,
  liftAt,
  RAMP_DOWN,
  siegeAt,
} from "./cycle.ts";
import { deckMap } from "./deck.ts";
import { LIFT_TALLY } from "./downs.ts";
import { blackAt, blackClock, frontOf, NEVER } from "./front.ts";
import { putAt, setPath } from "./grid.ts";
import { familyBase, itemName, rollItem } from "./items.ts";
import { workSites } from "./landing-work.ts";
import { NEIGHBOURS, placeConstants } from "./map.ts";
import { landingOf } from "./packs.ts";
import { onDeck } from "./posts.ts";
import { guardGround, guardPosts, rampBlocker, rampFoot, rampPhase } from "./ramp.ts";
import { createRng } from "./rng.ts";
import { compileBots } from "./tactics.ts";
import { shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  createCity,
  hashWorld,
  type Input,
  readMessage,
  restore,
  snapshot,
  step,
  tickMessage,
  type World,
  type WorldEvent,
} from "./world.ts";

const programs = {
  ...shippedPrograms(),
  ...compileBots({ still: "otherwise -> wait(100)" }),
  ...compileBots(
    {
      miner:
        "otherwise -> set away = node_distance(seam); set x = node_x(seam); set y = node_y(seam); work",
    },
    placeConstants(deckMap(1)),
  ),
};

const kinds = {
  blocker: {
    name: "Blocker",
    hp: 1000,
    damage: 1,
    reach: 1,
    windup: 1,
    recovery: 5,
    step: 4,
    program: "still",
  },
};

function until(world: World, tick: number): WorldEvent[] {
  const events: WorldEvent[] = [];
  while (world.tick < tick) events.push(...step(world));
  return events;
}

/** The names of those among `actors` that boarded more than once in `events`. */
function boardedTwice(actors: readonly Actor[], events: readonly WorldEvent[]): string[] {
  return actors
    .filter((a) => events.filter((e) => e.type === "boarded" && e.actor === a.id).length > 1)
    .map((a) => a.name);
}

function besieged() {
  const world = createCity(1, programs, kinds);
  const cycle = world.cycle as Cycle;
  until(world, siegeAt(cycle));
  return { world, cycle };
}

/**
 * A city on `seed` with `total` citizens joined on the deck one tick before
 * the siege, and every `every`th of them set to guard the ramp.
 */
function guarding(seed: number, total: number, every: number) {
  const world = createCity(seed, programs, kinds);
  const cycle = world.cycle as Cycle;
  breakAfter(cycle);
  until(world, siegeAt(cycle) - 1);
  const joins: Input[] = [];
  for (let i = 0; i < total; i++)
    joins.push({ type: "join", name: `crew${i}`, account: String(1000 + i), role: "viewer" });
  step(world, joins);
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  expect(citizens).toHaveLength(total);
  const guards = citizens.filter((_, i) => i % every === 0);
  step(
    world,
    guards.map((g) => ({
      type: "param" as const,
      account: g.account,
      name: "ramp",
      value: "guard",
    })),
  );
  return { world, cycle, citizens, guards };
}

describe("the break and the ramp", () => {
  it("sounds one horn on the first zero-pool tick and advances the black until lift-off", () => {
    const world = createCity(1, programs, kinds);
    const cycle = world.cycle as Cycle;
    until(world, siegeAt(cycle) + 99);
    const broke = world.tick + 1;
    expect(world.shield?.pool).toBeGreaterThan(0);
    expect(cycle.broke).toBe(0);
    const on = landingOf(world);
    const foot = rampFoot(world);
    if (!on || !foot) throw new Error("expected a landing and ramp");
    const front = frontOf(on.landing);
    const tileAt = (advance: number) => {
      const tile = front.advance.indexOf(advance);
      if (tile < 0) throw new Error("expected an advancing tile");
      return { x: (tile % front.width) - on.ox, y: Math.floor(tile / front.width) - on.oy };
    };
    const edgeTime = Math.min(...front.advance.filter((t) => t !== NEVER));
    expect(edgeTime).toBeLessThan(LIFT_TICKS);
    const edge = tileAt(edgeTime);
    const hull = tileAt(LIFT_TICKS);
    expect(blackClock(world)?.(edge.x, edge.y)).toBe(Infinity);
    const horn = step(world, [{ type: "break" }]);
    expect(horn.filter((e) => e.type === "horn")).toEqual([{ type: "horn", tick: broke }]);
    expect(breakAt(cycle)).toBe(broke);
    expect(world.shield?.pool).toBe(0);
    expect(readMessage(tickMessage(world, horn), null, programs, kinds).ramp).toMatchObject({
      breakAt: broke,
      liftAt: broke + LIFT_TICKS,
      horn: true,
    });
    const after = until(world, broke + edgeTime - 1);
    expect(after.some((e) => e.type === "horn")).toBe(false);
    expect(blackAt(world, edge.x, edge.y)).toBe(false);
    step(world);
    expect(blackAt(world, edge.x, edge.y)).toBe(true);
    expect(blackAt(world, hull.x, hull.y)).toBe(false);
    expect(blackClock(world)?.(hull.x, hull.y)).toBe(broke + LIFT_TICKS);
    expect(blackClock(world)?.(foot.x, foot.y)).toBe(Infinity);
    until(world, broke + LIFT_TICKS - 1);
    expect(world.plate).not.toBeNull();
    step(world);
    expect(world.plate).toBeNull();
  });

  it("rushes a surviving monster onto the ramp, blocks boarding, and resumes a mid-break save", () => {
    const { world, cycle } = besieged();
    const foot = rampFoot(world);
    if (!foot) throw new Error("expected a ramp");
    const { x, y, dx, dy } = foot;
    const approach = { x: x + 4 * dx, y: y + 4 * dy };
    const events = step(world, [
      {
        type: "spawn",
        name: "blocker",
        program: "still",
        kind: "blocker",
        siege: true,
        ...approach,
      },
      { type: "break" },
    ]);
    const lift = liftAt(cycle);
    expect(events).toContainEqual({ type: "horn", tick: cycle.broke });
    while (!rampBlocker(world) && world.tick < cycle.broke + 100) step(world);
    const blocker = rampBlocker(world);
    if (!blocker) throw new Error("the survivor did not reach the ramp");
    expect(terrainOf(world.atlas, blocker.x, blocker.y)).toBe("ramp");
    const eventsAtJoin = step(world, [
      { type: "join", name: "runner", account: "101", role: "viewer" },
    ]);
    const runner = world.actors.find((a) => a.account === "101");
    if (!runner) throw new Error("expected a citizen");
    putAt(world, runner, x + dx + dy, y + dy - dx);
    runner.wait = 0;
    setPath(world, runner, [{ x: x + dy, y: y - dx }]);
    const blocked = until(world, world.tick + 12);
    expect(blocked.some((e) => e.type === "boarded")).toBe(false);
    expect(terrainOf(world.atlas, runner.x, runner.y)).not.toBe("ramp");
    expect(onDeck(world, runner.x, runner.y)).toBe(false);
    expect(readMessage(tickMessage(world, eventsAtJoin), null, programs, kinds).ramp?.blocker).toBe(
      blocker.id,
    );
    const resumed = restore(snapshot(world), null, programs, kinds);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
    blocker.hp = 0;
    const savedBlocker = rampBlocker(resumed);
    if (!savedBlocker) throw new Error("expected the saved blocker");
    savedBlocker.hp = 0;
    let boarded = false;
    while (world.tick < lift + 10) {
      const events = step(world);
      expect(step(resumed)).toEqual(events);
      if (events.some((e) => e.type === "boarded" && e.actor === runner.id)) {
        boarded = true;
        expect(readMessage(tickMessage(world, events), null, programs, kinds).boarded).toContain(
          runner.id,
        );
      }
    }
    expect(boarded).toBe(true);
    expect(runner.winch).toBeUndefined();
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });

  it("puts guards at the foot until five seconds remain while board stays on deck", () => {
    const world = createCity(1, programs, kinds);
    const cycle = world.cycle as Cycle;
    breakAfter(cycle, 200);
    until(world, siegeAt(cycle));
    step(world, [
      { type: "join", name: "guard", account: "101", role: "viewer" },
      { type: "join", name: "board", account: "102", role: "viewer" },
      { type: "param", account: "101", name: "ramp", value: "guard" },
      { type: "param", account: "102", name: "ramp", value: "board" },
    ]);
    const [guard, board] = world.actors.filter((a) => a.kind === ADVENTURER);
    if (!guard || !board) throw new Error("expected both citizens");
    until(world, world.tick + 100);
    const foot = rampFoot(world);
    if (!foot) throw new Error("expected a ramp");
    // A guard fights at the wall while the shield holds, and leaves it to
    // stand at the foot from the break. A siege monster can be put down up to
    // the tick before it.
    until(world, breakAt(cycle) - 2);
    const posted = () => guardPosts(world).some((p) => p.x === guard.x && p.y === guard.y);
    expect(posted()).toBe(true);
    const killed = guard.landingRecord?.kills ?? 0;
    step(world, [
      {
        type: "spawn",
        name: "siege",
        kind: "blocker",
        program: "still",
        siege: true,
        x: guard.x + foot.dx,
        y: guard.y + foot.dy,
      },
    ]);
    const enemy = world.actors.find((actor) => actor.kind === "blocker");
    if (!enemy) throw new Error("expected a siege survivor");
    enemy.hp = 1;
    until(world, liftAt(cycle) - GUARD_LAST - 1);
    expect(rampPhase(world)).toBe(1);
    expect(world.actors).not.toContain(enemy);
    expect(guard.landingRecord?.kills).toBeGreaterThan(killed);
    expect(board.landingRecord?.kills).toBeUndefined();
    expect(guardPosts(world)).toContainEqual({ x: guard.x, y: guard.y });
    expect(onDeck(world, board.x, board.y)).toBe(true);
    step(world);
    expect(rampPhase(world)).toBe(2);
    const events = until(world, liftAt(cycle));
    expect(events).toContainEqual(expect.objectContaining({ type: "boarded", actor: guard.id }));
    expect([guard.winch, board.winch]).toEqual([undefined, undefined]);
  });

  it("tallies the last haul banked on the ramp and strips haul and gear from those outside", () => {
    const { world, cycle } = besieged();
    const foot = rampFoot(world);
    if (!foot) throw new Error("expected a ramp");
    const { x, y, dx, dy } = foot;
    step(world, [
      { type: "spawn", name: "late", program: "still", x: x + dx, y: y + dy },
      { type: "spawn", name: "home", program: "still", x, y },
      { type: "break" },
    ]);
    const [late, home] = world.actors.filter((a) => a.kind === ADVENTURER);
    if (!late || !home) throw new Error("expected both citizens");
    const gear = rollItem(createRng(1), familyBase("blade", 2), 2, "rare");
    until(world, liftAt(cycle) - 1);
    late.haul = [{ kind: "salvage", count: 7, owner: late.id, item: null }];
    late.equipped.weapon = gear;
    home.haul = [{ kind: "ore", count: 6, owner: home.id, item: null }];
    const events = step(world);
    expect(late.haul).toEqual([]);
    expect(late.equipped.weapon).toBeNull();
    expect(world.lost).toContainEqual({ owner: late.id, item: gear });
    expect(onDeck(world, late.x, late.y)).toBe(true);
    expect(home.banked.ore).toBe(6);
    const message = readMessage(tickMessage(world, events), null, programs, kinds);
    expect(message.tally).toEqual({
      at: world.tick,
      lines: [
        { actor: home.id, kind: "brought", count: 6 },
        { actor: late.id, kind: "loss", item: `lost 7 salvage, ${itemName(gear)}` },
      ],
    });
    until(world, world.tick + LIFT_TALLY);
    expect(readMessage(tickMessage(world, []), null, programs, kinds).tally).toBeUndefined();
  });

  it("credits ore to the citizen who dug it when it is lost at lift-off", () => {
    const world = createCity(1, programs, kinds);
    const cycle = world.cycle as Cycle;
    breakAfter(cycle);
    until(world, RAMP_DOWN + 1);
    // Nothing on the landing gets in the miner's way.
    world.actors = world.actors.filter((a) => a.kind === ADVENTURER);
    for (const den of world.plate?.dens ?? []) den.queue.length = den.owed = 0;
    const on = landingOf(world);
    if (!on) throw new Error("expected a landing");
    // A new citizen works ground up to 10 levels over its Arms of 1.
    const seam = workSites(on.landing).find((s) => s.kind === "seam" && s.level === 1);
    if (!seam) throw new Error("expected a seam");
    const side = NEIGHBOURS.map(([dx, dy]) => ({ x: seam.x + dx, y: seam.y + dy })).find((p) =>
      linked(world.atlas, p.x, p.y, seam.x, seam.y),
    );
    if (!side) throw new Error("expected a side to work the seam from");
    step(world, [{ type: "spawn", name: "miner", program: "miner", ...side }]);
    const miner = world.actors.find((a) => a.name === "miner");
    if (!miner) throw new Error("expected the miner");
    until(world, world.tick + 70);
    expect(miner.haul).toEqual([{ kind: "ore", count: 5, owner: miner.id, item: null }]);
    expect(miner.landingRecord?.ore).toBe(5);
    // It stays out on the yard's ground by the ramp with its bag until the lift.
    const spot = guardGround(world)[3];
    if (!spot) throw new Error("expected ground by the ramp");
    putAt(world, miner, spot.x, spot.y);
    setPath(world, miner, []);
    Object.assign(miner, { program: "still", params: [], work: null, wait: 0 });
    until(world, liftAt(cycle) - 1);
    expect(miner.haul).toEqual([{ kind: "ore", count: 5, owner: miner.id, item: null }]);
    const events = step(world);
    expect(miner.haul).toEqual([]);
    expect(readMessage(tickMessage(world, events), null, programs, kinds).tally).toEqual({
      at: world.tick,
      lines: [
        { actor: miner.id, kind: "ore", count: 5 },
        { actor: miner.id, kind: "loss", item: "lost 5 ore" },
      ],
    });
  });

  it.each([1, 4])(
    "puts 50 guards of 150 on the ground round the ramp, clear of the way in, on seed %i",
    (seed) => {
      const { world, cycle, citizens, guards } = guarding(seed, 150, 3);
      const foot = rampFoot(world);
      if (!foot) throw new Error("expected a ramp");
      // Along: steps out from the foot. Lane: steps across it.
      const along = (a: Actor) => (a.x - foot.x) * foot.dx + (a.y - foot.y) * foot.dy;
      const lane = (a: Actor) => (a.x - foot.x) * foot.dy - (a.y - foot.y) * foot.dx;
      const still = (g: Actor) => g.path.length === 0 && g.moveTicksLeft === 0;
      const out = () => guards.filter((g) => still(g) && !aboard(world.atlas, g.x, g.y));
      const events: WorldEvent[] = [];
      // Two standing guards can share a tile for a while: the second moves on
      // at its next decision if it finds free ground it can reach, and waits for
      // the decision after that if not. Over seeds 1 to 16 with 15 to 150
      // guards the longest was 24 ticks.
      const shared = new Map<string, number>();
      const run = (to: number): void => {
        while (world.tick < to) {
          events.push(...step(world));
          const now = out();
          const pairs = new Set<string>();
          for (const g of now)
            for (const o of now)
              if (o.id > g.id && o.x === g.x && o.y === g.y) pairs.add(`${g.name} and ${o.name}`);
          for (const pair of [...shared.keys()]) if (!pairs.has(pair)) shared.delete(pair);
          for (const pair of pairs) {
            const ticks = (shared.get(pair) ?? 0) + 1;
            shared.set(pair, ticks);
            expect(ticks, `${pair} share a tile`).toBeLessThanOrEqual(30);
          }
        }
      };
      // Guards standing still: each on guard ground, or aboard. None stands in
      // the three lanes out from the ramp or anywhere else outside.
      const holding = (): number => {
        const ground = guardGround(world);
        const standing = out();
        for (const g of standing) {
          expect(ground, `${g.name} off guard ground`).toContainEqual({ x: g.x, y: g.y });
          expect(along(g) > 1 && Math.abs(lane(g)) <= 1, `${g.name} in the way in`).toBe(false);
        }
        return standing.length;
      };
      // Guards leave the wall so that their walks end about the break, and
      // the crowd at the ramp slows the last of them: on seeds 1 and 4, 10
      // and 12 stood on guard ground at the break, 34 and 33 fifty ticks on.
      until(world, breakAt(cycle) - 1);
      expect(holding()).toBeGreaterThanOrEqual(5);
      run(breakAt(cycle) + 50);
      expect(holding()).toBeGreaterThanOrEqual(30);
      // The black has taken the outer ground by now. The guards it pushed off
      // have gone aboard, and the rest hold what it leaves.
      run(liftAt(cycle) - GUARD_LAST - 1);
      expect(rampPhase(world)).toBe(1);
      expect(holding()).toBeGreaterThanOrEqual(10);
      for (const c of citizens.filter((c) => !guards.includes(c)))
        expect(onDeck(world, c.x, c.y)).toBe(true);
      run(liftAt(cycle));
      for (const g of guards) {
        expect(g.winch, `${g.name} left outside`).toBeUndefined();
        expect(onDeck(world, g.x, g.y)).toBe(true);
      }
      expect(boardedTwice(guards, events)).toEqual([]);
    },
  );

  // Where the ramp is on a short side of the deck, the ground runs on along
  // the hull past the ramp's top row. Guards held it, came home in single
  // file to the ramp's side in the last five seconds, and the last of them
  // were stripped at lift-off. With every citizen of 150 guarding, the deck
  // read as full to those still outside while the crowd walked on it, and
  // their walks home came back empty (#766).
  it.each([
    [4, "west", 50, 3],
    [9, "east", 50, 3],
    [2, "east", 150, 1],
    [11, "south", 150, 1],
  ])(
    "gets every guard standing aboard by lift-off on seed %i, ramp on the %s, %i guarding",
    (seed, side, count, every) => {
      const { world, cycle, guards } = guarding(seed, 150, every);
      expect(landingOf(world)?.landing.rampSide).toBe(side);
      expect(guards).toHaveLength(count);
      const events = until(world, liftAt(cycle));
      const down = new Set(events.flatMap((e) => (e.type === "down" ? [e.actor] : [])));
      const stripped = guards.filter(
        (g) => !down.has(g.id) && events.some((e) => e.type === "winch" && e.actor === g.id),
      );
      expect(stripped.map((g) => g.name)).toEqual([]);
    },
  );

  it.each([1, 13])("boards each of 15 guards once before lift-off on seed %i", (seed) => {
    const { world, cycle, guards } = guarding(seed, 15, 1);
    until(world, breakAt(cycle) - 1);
    // Boarding is logged from the horn on. Guards leave the wall so as to
    // reach the ramp about the break, and some are up it before the horn.
    const out = guards.filter((g) => !aboard(world.atlas, g.x, g.y)).length;
    expect(out).toBeGreaterThan(0);
    const events = until(world, liftAt(cycle));
    for (const g of guards) expect(onDeck(world, g.x, g.y), g.name).toBe(true);
    // None walks over the ramp's foot to ground on the far side, and none
    // steps off the ramp to make way on its way home.
    expect(boardedTwice(guards, events)).toEqual([]);
    expect(events.filter((e) => e.type === "boarded")).toHaveLength(out);
  });

  it("keeps saves and viewer messages readable when the next cycle starts during the tally", () => {
    const world = createCity(1, programs, kinds);
    const cycle = world.cycle as Cycle;
    hold(cycle);
    step(world, [
      { type: "join", name: "aboard", account: "101", role: "viewer" },
      { type: "join", name: "guard", account: "102", role: "viewer" },
    ]);
    step(world, [{ type: "param", account: "102", name: "ramp", value: "guard" }]);
    until(world, 7419);
    const open = guardGround(world).find(
      (p) => !world.actors.some((a) => a.x === p.x && a.y === p.y),
    );
    if (!open) throw new Error("expected open ground by the ramp");
    step(world, [{ type: "spawn", name: "late", program: "still", ...open }, { type: "break" }]);
    expect(cycle.broke).toBe(7420);
    expect(liftAt(cycle)).toBe(7720);
    const late = world.actors.find((a) => a.name === "late");
    if (!late) throw new Error("expected the late citizen");
    late.haul = [{ kind: "salvage", count: 3, owner: late.id, item: null }];
    let resumed: World | undefined;
    let events = until(world, 7720);
    while (world.tick < 7940) {
      const saved = snapshot(world);
      const back = restore(saved, null, programs, kinds);
      expect(hashWorld(back), `tick ${world.tick}`).toBe(hashWorld(world));
      const message = readMessage(tickMessage(world, events), null, programs, kinds);
      if (world.tick < 7920) expect(message.tally?.at, `tick ${world.tick}`).toBe(7720);
      else expect(message.tally).toBeUndefined();
      if (world.tick === 7850) resumed = back;
      events = step(world);
      if (resumed) expect(step(resumed)).toEqual(events);
    }
    expect(cycle.start).toBe(7800);
    expect(resumed && hashWorld(resumed)).toBe(hashWorld(world));
  });
});
