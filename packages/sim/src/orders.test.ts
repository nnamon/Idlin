// What chat changes on a citizen: params, the flag, tokens, and whether its
// program followed the flag (docs/chat.md, sections 3 and 8; pieces C5 and
// C6). The worlds here are the camp's map, with its monsters, and citizens
// who joined from chat on the Deckhand as the camp ran it (testing.ts); the
// ones that need the horde's timing are the city, on the shipped Deckhand.

import { describe, expect, it } from "vitest";
import { adopt } from "./adopt.ts";
import { MARCH, MARCH_TICKS, SIGHTING } from "./cycle.ts";
import { GATHER_TICKS } from "./gather.ts";
import { type Point, parseMap, place, placeConstants } from "./map.ts";
import {
  FLAG_CITIZEN,
  FLAG_HOME,
  FLAG_NONE,
  FLAG_TILE,
  HEED_FOLLOWED,
  HEED_HELD,
  HEED_NONE,
  HEED_UNREAD,
  MAX_TOKENS,
  resolveGo,
  TOKEN_TICKS,
  unsentOrders,
} from "./orders.ts";
import { compileBots } from "./tactics.ts";
import { campBotSources, campMap, campMonsters, campPrograms, shippedPrograms } from "./testing.ts";
import type { Program } from "./vm.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  createCity,
  createWorld,
  freeTileNear,
  hashWorld,
  type Input,
  type Programs,
  readMessage,
  restore,
  snapshot,
  step,
  viewerMessage,
  type World,
  type WorldEvent,
} from "./world.ts";

const ATLAS = campMap();
const MONSTERS = campMonsters(ATLAS);
const PROGRAMS = { ...campPrograms(ATLAS), ...MONSTERS.programs };

const join = (account: string, name: string): Input => ({
  type: "join",
  account,
  name,
  role: "viewer",
});
const go = (account: string, words: string): Input => ({ type: "go", account, words });
const set = (account: string, name: string, value: string): Input => ({
  type: "param",
  account,
  name,
  value,
});

/** A world with the given chatters joined on its first tick, starting at `tick`. */
function newWorld(names: readonly string[], tick = 0, programs: Programs = PROGRAMS): World {
  const world = createWorld(ATLAS, 405, programs, MONSTERS.kinds);
  world.tick = tick;
  step(
    world,
    names.map((name, i) => join(`${1001 + i}`, name)),
  );
  return world;
}

const citizen = (world: World, name: string): Actor =>
  world.actors.find((actor) => actor.name === name) as Actor;
const labelOf = (world: World, actor: Actor): string =>
  (world.programs[actor.program] as Program).rules[actor.rule] ?? "";

/** Steps the world `ticks` times, giving `inputs` on the first, and returns every event. */
function run(world: World, ticks: number, inputs: readonly Input[] = []): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...step(world, i === 0 ? inputs : []));
  return events;
}

describe("params from chat", () => {
  it("sets a number and a named value, refuses what the program does not allow, and costs a token", () => {
    const world = newWorld(["goofguy"]);
    const tim = citizen(world, "goofguy");
    expect(tim.params).toEqual([0, 120, 0, 10, 6, 0]);
    run(world, 1, [set("1001", "margin", "150"), set("1001", "stance", "fight")]);
    expect(tim.params).toEqual([1, 150, 0, 10, 6, 0]);
    expect(tim.tokens).toBe(0);
    // Refused, and so free: out of range, a name for a number, a number for a
    // name, a value the param does not have, a param the program does not declare.
    const before = hashWorld(world);
    const refused = newWorld(["goofguy"]);
    run(refused, 1, [
      set("1001", "margin", "241"),
      set("1001", "margin", "fight"),
      set("1001", "stance", "1"),
      set("1001", "stance", "run"),
      set("1001", "speed", "3"),
      set("1001", "margin", "-1"),
    ]);
    expect(citizen(refused, "goofguy")).toMatchObject({
      params: [0, 120, 0, 10, 6, 0],
      tokens: MAX_TOKENS,
    });
    expect(hashWorld(world)).toBe(before);
  });

  it("holds two tokens and gives one back every 200 ticks; a repeat costs nothing", () => {
    const world = newWorld(["goofguy"]);
    const tim = citizen(world, "goofguy");
    run(world, 1, [set("1001", "margin", "10"), set("1001", "margin", "20")]);
    run(world, 1, [set("1001", "margin", "30")]);
    expect(tim.params[1]).toBe(20);
    // The value it has already: nothing happens, and nothing is spent.
    run(world, TOKEN_TICKS - 3, [set("1001", "margin", "20")]);
    run(world, 1, [set("1001", "margin", "30")]);
    expect(tim.params[1]).toBe(20);
    run(world, 1, [set("1001", "margin", "30")]);
    expect(tim.params[1]).toBe(30);
    expect(tim.tokens).toBe(0);
    // Two come back after 400 ticks idle, and no more.
    run(world, 2 * TOKEN_TICKS + 50, [set("1001", "margin", "30")]);
    run(world, 1, [
      set("1001", "margin", "40"),
      set("1001", "margin", "50"),
      set("1001", "margin", "60"),
    ]);
    expect(tim.params[1]).toBe(50);
  });

  it("stance fight and stance careful differ in kills and in downs over a landing's length", () => {
    const names = ["joshyboy88", "goofguy", "pixel_pete", "moss_and_mud", "tinytoaster", "zzz_jen"];
    // The camp has no spawn table now, so its monsters are put in by hand.
    const beasts: Input[] = [
      ...["near_wood", "deep_wood", "den"].map((at) => ({
        type: "spawn" as const,
        name: "Goblin",
        program: "goblin",
        kind: "goblin",
        ...place(ATLAS, at),
      })),
      { type: "spawn", name: "Wolf", program: "wolf", kind: "wolf", ...place(ATLAS, "meadow") },
    ];
    const outcome = (stance: string) => {
      const world = newWorld(names);
      const inputs = [...names.map((_, i) => set(`${1001 + i}`, "stance", stance)), ...beasts];
      const events = run(world, 6000, inputs);
      const ours = new Set(names.map((name) => citizen(world, name).id));
      const downs = events.filter((e) => e.type === "down");
      return {
        kills: downs.filter((e) => e.kind !== ADVENTURER && ours.has(e.by)).length,
        downs: downs.filter((e) => ours.has(e.actor)).length,
      };
    };
    const fight = outcome("fight");
    const careful = outcome("careful");
    expect(fight.kills).not.toBe(careful.kills);
    expect(fight.downs).not.toBe(careful.downs);
    expect(fight.kills).toBeGreaterThan(careful.kills);
  });

  it("takes a number below 0 for a param whose range goes there", () => {
    const source = (campBotSources().deckhand as string).replace(
      "param ramp = board of board, guard",
      "param ramp = board of board, guard\nparam lean = -2 from -5 to 5",
    );
    const leaning = {
      ...PROGRAMS,
      deckhand: compileBots({ deckhand: source }, placeConstants(ATLAS)).deckhand as Program,
    };
    const world = newWorld(["goofguy"], 0, leaning);
    const tim = citizen(world, "goofguy");
    expect(tim.params[6]).toBe(-2);
    run(world, 1, [
      set("1001", "lean", "-6"),
      set("1001", "lean", "--4"),
      set("1001", "lean", "-4"),
    ]);
    expect(tim.params[6]).toBe(-4);
    // -0 is a 0, and saves and hashes as one.
    run(world, 1, [set("1001", "lean", "-0")]);
    expect(Object.is(tim.params[6], 0)).toBe(true);
    expect(tim.tokens).toBe(0);
  });

  it("margin 0 and margin 240 differ in when a citizen comes home", () => {
    const home = (margin: string): number => {
      const world = createCity(405, shippedPrograms());
      step(world, [join("1001", "goofguy")]);
      run(world, 1, [set("1001", "margin", margin)]);
      const tim = citizen(world, "goofguy");
      let last = 0;
      // Up to the siege: from then on it goes out again to hold the wall.
      while (world.tick < MARCH + MARCH_TICKS) {
        step(world);
        if (!aboard(world.atlas, tim.x, tim.y)) last = world.tick;
      }
      return last;
    };
    const early = home("240");
    const late = home("0");
    // From the sighting `way_home` counts against when the black cuts the way
    // home off, not against the lift. 240 seconds is more than that leaves, so
    // the citizen turns back at the sighting and is home within its walk; 0
    // keeps it out until the black is about to cut its way off, some 1,000 to
    // 1,500 ticks later. The last tick out is counted, not the ticks out, which
    // the rests after a down take from too.
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(SIGHTING + 400);
    expect(late - early).toBeGreaterThan(1000);
  });
});

describe("the flag", () => {
  it("is decided on within 6 ticks of the order, whatever the citizen was doing", () => {
    const world = newWorld(["goofguy"]);
    run(world, 20);
    let longest = 0;
    for (let t = 0; t < 120; t++) {
      run(world, 1);
      const copy = restore(snapshot(world), ATLAS, PROGRAMS, MONSTERS.kinds);
      const tim = citizen(copy, "goofguy");
      const ordered = copy.tick;
      const events = run(copy, 12, [go("1001", "meadow")]);
      const decided = events.find((e) => e.type === "decide" && e.actor === tim.id);
      if (decided?.type !== "decide") throw new Error(`no decision after the order at ${ordered}`);
      longest = Math.max(longest, decided.tick - ordered);
      expect((copy.programs.deckhand as Program).rules[decided.rule]).toBe("to the flag");
    }
    expect(longest).toBeLessThanOrEqual(6);
  });

  it("is reported as held under a winning turn back, and as unread by a program that never reads it", () => {
    const world = createCity(405, shippedPrograms());
    step(world, [join("1001", "goofguy")]);
    // Late in the march, inside the default margin of 30 seconds of the front.
    while (world.tick < MARCH + MARCH_TICKS - 150) step(world);
    const tim = citizen(world, "goofguy");
    run(world, 10, [go("1001", "north")]);
    expect(tim.flag).toBe(FLAG_TILE);
    // Home already, it stands its post under the rule beside "turn back", above the flag's.
    expect(labelOf(world, tim)).toBe("home for the march");
    expect(tim.heed).toBe(HEED_HELD);
    const wanderers = { ...PROGRAMS, deckhand: campPrograms(ATLAS).wanderer as Program };
    const other = newWorld(["goofguy"], 0, wanderers);
    // A program that never reads the flag is not interrupted for it, so this is after its next decision.
    run(other, 40, [go("1001", "meadow")]);
    expect(citizen(other, "goofguy").heed).toBe(HEED_UNREAD);
  });

  it("is reported as followed by a citizen chopping within 6 tiles of it", () => {
    const world = newWorld(["goofguy"]);
    const tim = citizen(world, "goofguy");
    const flag = place(ATLAS, "near_wood");
    let chops = 0;
    for (let t = 0; t < 1500; t++) {
      const events = step(world, t === 0 ? [go("1001", "near wood")] : []);
      for (const e of events) {
        if (e.type !== "decide" || e.actor !== tim.id || labelOf(world, tim) !== "chop") continue;
        chops++;
        expect(Math.abs(tim.x - flag.x) + Math.abs(tim.y - flag.y)).toBeLessThanOrEqual(6);
        expect(tim.heed).toBe(HEED_FOLLOWED);
      }
    }
    expect(chops).toBeGreaterThan(10);
  });

  it("gives two programs that are sent to the same place different hauls", () => {
    const haul = (programs: Programs): number => {
      const world = newWorld(["goofguy"], 0, programs);
      run(world, 4000, [go("1001", "meadow")]);
      const tim = citizen(world, "goofguy");
      // What it carries, a good a slot, and what it has banked.
      return tim.bag.filter((good) => good !== 0).length + tim.bank.reduce((sum, n) => sum + n, 0);
    };
    const wanderers = { ...PROGRAMS, deckhand: campPrograms(ATLAS).wanderer as Program };
    const deckhand = haul(PROGRAMS);
    expect(deckhand).toBeGreaterThan(0);
    expect(haul(wanderers)).not.toBe(deckhand);
  });

  it("follows a citizen, and comes down with !free; home is the camp", () => {
    const world = newWorld(["goofguy", "brax_"]);
    const tim = citizen(world, "goofguy");
    const brax = citizen(world, "brax_");
    run(world, 1, [go("1001", "@bra")]);
    expect(tim).toMatchObject({ flag: FLAG_CITIZEN, flagOn: brax.id, flagX: 0, flagY: 0 });
    run(world, 300);
    expect(Math.abs(tim.x - brax.x) + Math.abs(tim.y - brax.y)).toBeLessThanOrEqual(8);
    run(world, 1, [{ type: "free", account: "1001" }]);
    expect(tim).toMatchObject({ flag: FLAG_NONE, heed: HEED_NONE, flagOn: 0, flagAt: 0 });
    run(world, TOKEN_TICKS, [go("1001", "home")]);
    const camp = place(ATLAS, "camp");
    expect(tim).toMatchObject({ flag: FLAG_HOME, flagX: camp.x, flagY: camp.y });
    // A citizen cannot be sent to itself; another chatter's order cannot move this one.
    run(world, 1, [go("1001", "goofguy"), go("1002", "home")]);
    expect(tim.flag).toBe(FLAG_HOME);
    expect(brax.flag).toBe(FLAG_HOME);
  });
});

describe("what an accepted order interrupts", () => {
  /** A world whose goofguy has just decided to chop beside its flag, and so stands for GATHER_TICKS. */
  const chopping = (): World => {
    const world = newWorld(["goofguy"]);
    const tim = citizen(world, "goofguy");
    for (let t = 0; t < 1500; t++) {
      const events = step(world, t === 0 ? [go("1001", "near wood")] : []);
      const chop = events.some(
        (e) => e.type === "decide" && e.actor === tim.id && labelOf(world, tim) === "chop",
      );
      if (chop && t > TOKEN_TICKS) return world;
    }
    throw new Error("goofguy never chopped");
  };

  it("ends a chop's pause for a param a rule reads, and not for one no rule reads", () => {
    const world = chopping();
    expect(citizen(world, "goofguy").wait).toBe(GATHER_TICKS);
    /** The next tick, with one input, and whether goofguy decided in it. */
    const after = (input: Input) => {
      const copy = restore(snapshot(world), ATLAS, PROGRAMS, MONSTERS.kinds);
      const tim = citizen(copy, "goofguy");
      const decided = step(copy, [input]).some((e) => e.type === "decide" && e.actor === tim.id);
      return { tim, decided };
    };
    const quiet = after({ type: "heard", account: "1001" });
    expect(quiet.decided).toBe(false);
    // Deckhand reads margin in "turn back", and keep in no rule at all.
    const margin = after(set("1001", "margin", "150"));
    expect(margin.decided).toBe(true);
    const keep = after(set("1001", "keep", "magic"));
    expect(keep.tim.params[2]).toBe(1);
    expect(keep.tim.tokens).toBe(MAX_TOKENS - 1);
    expect(keep.decided).toBe(false);
    expect(keep.tim).toMatchObject({ wait: quiet.tim.wait, path: quiet.tim.path });
  });

  it("does not end a walk for a flag the program never reads", () => {
    const wanderers = { ...PROGRAMS, deckhand: campPrograms(ATLAS).wanderer as Program };
    const world = newWorld(["goofguy"], 0, wanderers);
    while (citizen(world, "goofguy").path.length < 3) step(world);
    const after = (input: Input) => {
      const copy = restore(snapshot(world), ATLAS, wanderers, MONSTERS.kinds);
      step(copy, [input]);
      return citizen(copy, "goofguy");
    };
    const quiet = after({ type: "heard", account: "1001" });
    const sent = after(go("1001", "meadow"));
    expect(sent.flag).toBe(FLAG_TILE);
    expect(sent.path.length).toBeGreaterThan(0);
    expect(sent).toMatchObject({ x: quiet.x, y: quiet.y, path: quiet.path, wait: quiet.wait });
  });
});

describe("the viewer message", () => {
  it("leaves out what a viewer draws nothing from, and reads back to the world without it", () => {
    const names = Array.from({ length: 150 }, (_, i) => `chatter_${i}`);
    const world = newWorld(names);
    run(world, 600, [
      go("1001", "near wood"),
      go("1002", "@chatter_0"),
      set("1003", "margin", "9"),
    ]);
    // Monsters about, put in by hand as the camp has no spawn table, on
    // tiles near these that no citizen stands on.
    const wolf = freeTileNear(world, { x: 27, y: 4 }) as Point;
    const goblin = freeTileNear(world, { x: 2, y: 17 }) as Point;
    step(world, [
      { type: "spawn", name: "Wolf", program: "wolf", kind: "wolf", ...wolf },
      { type: "spawn", name: "Goblin", program: "goblin", kind: "goblin", ...goblin },
    ]);
    const text = viewerMessage(world, []);
    const sent = JSON.parse(text).state.actors as Record<string, unknown>[];
    const monsters = sent.filter((a) => a.kind !== ADVENTURER);
    expect(monsters.length).toBeGreaterThan(0);
    const orders = Object.keys(unsentOrders(false, false, undefined));
    expect(orders).toHaveLength(11);
    for (const a of monsters) for (const key of orders) expect(a).not.toHaveProperty(key);
    for (const a of sent.filter((each) => each.kind === ADVENTURER)) {
      for (const key of ["account", "tokens", "tokenAt"]) expect(a).not.toHaveProperty(key);
      expect(a).toHaveProperty("params");
      expect(a).toHaveProperty("heard");
      expect(Object.hasOwn(a, "flag")).toBe(a.name === "chatter_0" || a.name === "chatter_1");
    }
    // Some 74 bytes a citizen; the whole message was the snapshot before.
    expect(snapshot(world).length - text.length).toBeGreaterThan(10_000);
    const { world: seen } = readMessage(text, ATLAS, PROGRAMS, MONSTERS.kinds);
    const program = (a: Actor) => world.programs[a.program];
    expect(seen).toEqual({
      ...world,
      actors: world.actors.map((a) => ({
        ...a,
        ...unsentOrders(a.kind === ADVENTURER, true, program(a)),
      })),
    });
    expect(citizen(seen, "chatter_0")).toMatchObject({
      flag: FLAG_TILE,
      heed: citizen(world, "chatter_0").heed,
    });
    expect(citizen(seen, "chatter_2").params[1]).toBe(9);
    // A snapshot is read as it is; a message is no snapshot.
    expect(readMessage(snapshot(world), ATLAS, PROGRAMS, MONSTERS.kinds).world).toEqual(world);
    expect(() => restore(text, ATLAS, PROGRAMS, MONSTERS.kinds)).toThrow(/damaged/);
    // A message whose actors were changed after it was hashed is refused.
    const data = JSON.parse(text);
    data.state.actors[0].tokens = 0;
    expect(() => readMessage(JSON.stringify(data), ATLAS, PROGRAMS, MONSTERS.kinds)).toThrow(
      /damaged/,
    );
  });
});

describe("names typed in !go", () => {
  const map = parseMap({
    name: "names",
    width: 12,
    height: 5,
    legend: { ".": "grass", c: "camp" },
    rows: ["............", "............", ".....c......", "............", "............"],
    places: {
      camp: { x: 5, y: 2 },
      bank: { x: 6, y: 2 },
      hill: { x: 1, y: 1 },
      hills: { x: 10, y: 1 },
      brackwater: { x: 1, y: 3 },
      waist_hatch: { x: 10, y: 3 },
    },
  });
  const world = createWorld(
    map,
    1,
    compileBots({ deckhand: campBotSources().deckhand as string }, placeConstants(map)),
  );
  step(world, [join("1", "brax"), join("2", "Bryony"), join("3", "goofguy")]);
  const self = citizen(world, "goofguy");
  const at = (words: string) => resolveGo(world, self, words);

  it("refuses a prefix two places share, and takes an exact name", () => {
    expect(at("hil")).toBeNull();
    expect(at("hill")).toEqual({ flag: FLAG_TILE, x: 1, y: 1 });
    expect(at("HILLS")).toEqual({ flag: FLAG_TILE, x: 10, y: 1 });
    // Places before citizens: bra is Brackwater, though brax is aboard.
    expect(at("bra")).toEqual({ flag: FLAG_TILE, x: 1, y: 3 });
    expect(at("@bra")).toEqual({ flag: FLAG_CITIZEN, on: citizen(world, "brax").id });
    expect(at("@br")).toBeNull();
    expect(at("BRAX")).toEqual({ flag: FLAG_CITIZEN, on: citizen(world, "brax").id });
    expect(at("@bry")).toEqual({ flag: FLAG_CITIZEN, on: citizen(world, "Bryony").id });
    expect(at("waist  hatch")).toEqual({ flag: FLAG_TILE, x: 10, y: 3 });
    expect(at("wa")).toBeNull();
    expect(at("nowhere")).toBeNull();
    expect(at("@goofguy")).toBeNull();
    expect(at("home")).toEqual({ flag: FLAG_HOME, x: 5, y: 2 });
    expect(at("e")).toEqual({ flag: FLAG_TILE, x: 11, y: 2 });
    expect(at("northwest")).toEqual({ flag: FLAG_TILE, x: 0, y: 0 });
  });

  it("a refused order costs nothing and changes nothing but when its chatter was heard", () => {
    const copy = restore(snapshot(world), map, world.programs);
    const same = restore(snapshot(world), map, world.programs);
    step(copy, [go("3", "hil"), go("3", "nowhere"), go("3", "@goofguy")]);
    step(same, [{ type: "heard", account: "3" }]);
    expect(hashWorld(copy)).toBe(hashWorld(same));
  });
});

describe("saving orders", () => {
  it("a world with flags, params and spent tokens snapshots and resumes to the same hash", () => {
    const world = newWorld(["goofguy", "brax_", "zzz_jen"]);
    run(world, 30, [
      go("1001", "@brax_"),
      set("1001", "stance", "fight"),
      go("1002", "river"),
      { type: "say", account: "1003", id: "m1", text: "hello" },
    ]);
    const saved = snapshot(world);
    const resumed = restore(saved, ATLAS, PROGRAMS, MONSTERS.kinds);
    expect(resumed).toEqual(world);
    run(world, 500);
    run(resumed, 500);
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });

  it("refuses saved orders no world could hold", () => {
    const world = newWorld(["goofguy", "brax_"]);
    run(world, 5, [go("1001", "@brax_")]);
    const text = snapshot(world);
    const reload = (t: string) => restore(t, ATLAS, PROGRAMS, MONSTERS.kinds);
    // Each is changed on a world and saved again, so its hash matches and only
    // readState stands between it and a running world.
    const forged = (change: (tim: Actor, brax: Actor) => void): string => {
      const copy = reload(text);
      change(citizen(copy, "goofguy"), citizen(copy, "brax_"));
      return snapshot(copy);
    };
    expect(() => reload(forged(() => {}))).not.toThrow();
    for (const change of [
      (tim: Actor) => Object.assign(tim, { flagOn: 999 }),
      (tim: Actor) => Object.assign(tim, { flagOn: tim.id }),
      (tim: Actor) => Object.assign(tim, { params: [0, 120] }),
      (tim: Actor) => Object.assign(tim, { params: [0, 241, 0, 10, 6, 0] }),
      (tim: Actor) => Object.assign(tim, { tokens: 3 }),
      (tim: Actor) => Object.assign(tim, { tokenAt: 0 }),
      (tim: Actor) => Object.assign(tim, { heard: 1e9 }),
      (tim: Actor) => Object.assign(tim, { account: "has space" }),
      (tim: Actor) => Object.assign(tim, { account: "" }),
      (tim: Actor, brax: Actor) => Object.assign(tim, { account: brax.account }),
      (tim: Actor) => Object.assign(tim, { flag: 4 }),
      (tim: Actor) => Object.assign(tim, { flag: FLAG_TILE, flagOn: 0, flagX: -50 }),
    ]) {
      expect(() => reload(forged(change))).toThrow(/damaged/);
    }
  });

  it("is carried over to a changed program: params back to the defaults, a flag on a removed citizen down", () => {
    const world = newWorld(["goofguy", "brax_"]);
    const camp = place(ATLAS, "camp");
    step(world, [{ type: "spawn", name: "Ash", program: "homebody", x: camp.x, y: camp.y + 2 }]);
    run(world, 5, [go("1001", "ash"), go("1002", "@goofguy"), set("1002", "margin", "30")]);
    expect(citizen(world, "goofguy").flag).toBe(FLAG_CITIZEN);
    const edited = (campBotSources().deckhand as string).replace("wait(20)", "wait(21)");
    const { homebody: _, ...rest } = PROGRAMS;
    const programs = {
      ...rest,
      deckhand: compileBots({ deckhand: edited }, placeConstants(ATLAS)).deckhand as Program,
    };
    const { world: kept, changes } = adopt(snapshot(world), ATLAS, programs, MONSTERS.kinds);
    // Deckhand changed, so brax_'s margin is the default again; its flag on goofguy stands.
    expect(citizen(kept, "brax_")).toMatchObject({
      flag: FLAG_CITIZEN,
      params: [0, 120, 0, 10, 6, 0],
    });
    // Ash ran a program that is gone, so it went, and goofguy's flag on it came down.
    expect(kept.actors.some((a) => a.name === "Ash")).toBe(false);
    expect(citizen(kept, "goofguy")).toMatchObject({ flag: FLAG_NONE, heed: HEED_NONE });
    expect(changes).toContain(
      "1 flag(s) came down: the ground or the citizen they were on is gone",
    );
  });
});
